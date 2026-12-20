/*
 * SoukScout background script.
 * Keeps the local database (browser storage), talks to the optional local MCP bridge
 * (http://127.0.0.1:7341 by default, your own computer only) and calls your AI key if you set one.
 */
/* global importScripts */
if (typeof importScripts === 'function' && !globalThis.SSCore) {
  importScripts('lib/core.js', 'lib/extras.js', 'lib/defaults.js', 'lib/prompts.js', 'lib/i18n.js');
}

const api = globalThis.browser || globalThis.chrome;
const C = globalThis.SSCore;
const D = globalThis.SSDefaults;
const P = globalThis.SSPrompts;
const X = globalThis.SSExtras;

// ------------------------------------------------------------------ database
const db = { loaded: false, ads: {}, watch: {}, searches: [], removed: {}, alerts: [], settings: D.mergeSettings(null) };
let loading = null;
const dirty = new Set();
const deleted = new Set();
const removedNew = new Set(); // deleted ads to tell the app about
const unremoved = new Set(); // undo: allowed again
const watchGone = new Set(); // advertisers the user stopped watching here
const searchGone = new Set(); // saved searches deleted here
let forceFull = true;

function load() {
  if (db.loaded) return Promise.resolve();
  if (!loading) {
    loading = api.storage.local.get(['ads', 'watch', 'searches', 'settings', 'removed', 'alerts']).then((r) => {
      db.ads = r.ads || {};
      db.watch = r.watch || {};
      db.searches = r.searches || [];
      db.removed = r.removed || {};
      db.alerts = r.alerts || [];
      db.settings = D.mergeSettings(r.settings);
      db.loaded = true;
    });
  }
  return loading;
}

let saveTimer = null;
const saveKeys = new Set();
function save(...keys) {
  keys.forEach((k) => saveKeys.add(k));
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const out = {};
    for (const k of saveKeys) out[k] = db[k];
    saveKeys.clear();
    await api.storage.local.set(out);
  }, 400);
  scheduleSync();
}

function allAds() {
  return Object.values(db.ads);
}

function rescore() {
  C.rescoreAll(allAds());
}

const AD_ID = /^(tt)?\d{5,25}$/;
function upsert(records) {
  const now = Date.now();
  const ids = [];
  const known = X.knownAdvertisers(allAds());
  const fresh = [];
  for (const r of records || []) {
    if (!r || !r.id || !AD_ID.test(String(r.id))) continue;
    const id = String(r.id);
    if (db.removed[id]) continue; // the user deleted it: do not bring it back
    const prev = db.ads[id];
    db.ads[id] = C.mergeAd(prev, sanitize(r), now);
    fresh.push(...X.alertsFor(prev, db.ads[id], { watch: db.watch, knownAdvertisers: known, now }));
    dirty.add(id);
    ids.push(id);
  }
  rescore();
  if (fresh.length) {
    db.alerts = X.addAlerts(db.alerts, fresh, 500);
    save('ads', 'alerts');
  } else save('ads');
  return ids.map((id) => db.ads[id]);
}

function removeAds(ids, forget) {
  const now = Date.now();
  for (const id of ids) {
    delete db.ads[id];
    dirty.delete(id);
    deleted.add(id);
    if (forget !== false) {
      db.removed[id] = now;
      removedNew.add(id);
      unremoved.delete(id);
    }
  }
  const keys = Object.keys(db.removed);
  if (keys.length > 50000) {
    keys.sort((a, b) => db.removed[a] - db.removed[b]);
    for (const k of keys.slice(0, keys.length - 50000)) delete db.removed[k];
  }
  rescore();
  save('ads', 'removed');
}

function restoreData(d) {
  d = d || {};
  let n = 0;
  for (const a of d.ads || []) {
    if (!a || !a.id || !AD_ID.test(String(a.id))) continue;
    const id = String(a.id);
    delete db.removed[id];
    removedNew.delete(id);
    unremoved.add(id);
    deleted.delete(id);
    db.ads[id] = Object.assign({}, a, { userUpdatedAt: Date.now() });
    dirty.add(id);
    n++;
  }
  for (const [k, v] of Object.entries(d.watch || {})) {
    db.watch[k] = v;
    watchGone.delete(k);
  }
  const have = new Set(db.searches.map((x) => x.id));
  for (const sr of d.searches || []) if (sr && sr.id && !have.has(sr.id)) db.searches.push(sr);
  if (Array.isArray(d.alerts)) {
    const seen = new Set(db.alerts.map((x) => x.id));
    db.alerts = db.alerts.concat(d.alerts.filter((x) => x && x.id && !seen.has(x.id))).sort((a, b) => b.at - a.at).slice(0, 500);
  }
  rescore();
  save('ads', 'removed', 'watch', 'searches', 'alerts');
  return n;
}

// keep only known fields; content scripts send plain data
const FIELDS = ['userUpdatedAt', 'network', 'likes', 'ctrLabel', 'budgetLevel', 'industry', 'objective', 'audience', 'sourceUrl', 'id', 'pageId', 'pageName', 'pageUrl', 'pageLikes', 'country', 'query', 'isActive', 'startDate', 'endDate', 'daysRunning', 'duplicates', 'collationId', 'platforms', 'displayFormat', 'mediaType', 'text', 'title', 'cta', 'linkUrl', 'domain', 'imageUrl', 'videoUrl', 'price', 'source'];
function sanitize(r) {
  const o = {};
  for (const k of FIELDS) if (r[k] !== undefined) o[k] = r[k];
  o.id = String(o.id);
  if (typeof o.text === 'string') o.text = o.text.slice(0, 4000);
  if (typeof o.title === 'string') o.title = o.title.slice(0, 500);
  return o;
}

async function broadcastSettings() {
  try {
    const tabs = await api.tabs.query({ url: ['*://*.facebook.com/ads/library*'] });
    for (const t of tabs) api.tabs.sendMessage(t.id, { type: 'settings:changed', settings: db.settings }).catch?.(() => {});
  } catch (e) {
    /* ignore */
  }
}

function mergeSettingsPatch(patch) {
  const s = db.settings;
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) s[k] = Object.assign({}, s[k], v);
    else s[k] = v;
  }
  s.scrollDelayMs = Math.max(2000, Number(s.scrollDelayMs) || 3000);
  s.maxAdsPerRun = Math.min(3000, Math.max(10, Number(s.maxAdsPerRun) || 400));
  s.maxMinutesPerRun = Math.min(60, Math.max(1, Number(s.maxMinutesPerRun) || 15));
  s.bridgePort = Math.min(65535, Math.max(1024, Number(s.bridgePort) || 7341));
}

function isWebUrl(u) {
  try {
    return /^https?:$/.test(new URL(u).protocol);
  } catch (e) {
    return false;
  }
}

function isAdLibraryUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && /(^|\.)facebook\.com$/.test(x.hostname) && x.pathname.startsWith('/ads/library');
  } catch (e) {
    return false;
  }
}

// ------------------------------------------------------------------ AI (your own key)
async function callAi(messages, maxTokens) {
  const ai = db.settings.ai || {};
  if (!ai.baseUrl) throw new Error('Set the AI address in Settings.');
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(ai.baseUrl);
  if (!ai.apiKey && !isLocal) throw new Error('Add your AI API key in Settings.');
  if (!ai.model) throw new Error('Add the AI model name in Settings.');
  const url = ai.baseUrl.replace(/\/+$/, '') + '/chat/completions';
  const origin = new URL(url).origin + '/*';
  if (api.permissions && api.permissions.contains) {
    const ok = await api.permissions.contains({ origins: [origin] });
    if (!ok) throw new Error('Open Settings and click "Save AI settings" to allow SoukScout to reach ' + new URL(url).host + '.');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: Object.assign({ 'Content-Type': 'application/json' }, ai.apiKey ? { Authorization: 'Bearer ' + ai.apiKey } : {}),
      body: JSON.stringify({ model: ai.model, messages, temperature: 0.4, max_tokens: maxTokens || 1500 }),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (e) {
      /* not json */
    }
    if (!res.ok) throw new Error('AI said ' + res.status + ': ' + ((json && json.error && (json.error.message || json.error)) || text.slice(0, 200)));
    const out = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!out) throw new Error('The AI gave an empty answer.');
    return String(out).trim();
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ local MCP bridge
const bridge = { ok: false, lastError: '', lastSync: 0, lastPoll: 0, polling: false, serverAds: null };
let keepAliveCount = 0;
let syncTimer = null;
const readyWaiters = new Map(); // tabId -> resolve
const runningCommands = new Map(); // commandId -> {tabId}

function bridgeBase() {
  return 'http://127.0.0.1:' + (db.settings.bridgePort || 7341);
}

async function bridgeFetch(path, opts, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs || 8000);
  try {
    const res = await fetch(bridgeBase() + path, Object.assign({ signal: ctrl.signal, headers: { 'Content-Type': 'application/json', 'X-SoukScout': '1' } }, opts || {}));
    if (!res.ok) throw new Error('Bridge answered ' + res.status);
    bridge.ok = true;
    bridge.lastError = '';
    return await res.json();
  } catch (e) {
    bridge.ok = false;
    bridge.lastError = e.name === 'AbortError' ? 'timeout' : String(e.message || e);
    throw e;
  } finally {
    clearTimeout(t);
  }
}

function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncNow().catch(() => {}), 2500);
}

async function syncNow() {
  await load();
  if (!db.settings.bridgeEnabled) return;
  const total = Object.keys(db.ads).length;
  const full = forceFull;
  const body = {
    app: 'soukscout',
    version: C.VERSION,
    mode: full ? 'full' : 'delta',
    sentAt: Date.now(),
    total,
    ads: full ? allAds() : [...dirty].map((id) => db.ads[id]).filter(Boolean),
    deleted: full ? [] : [...deleted],
    removed: [...removedNew],
    removedWatch: [...watchGone],
    removedSearches: [...searchGone],
    unremoved: [...unremoved],
    watch: db.watch,
    searches: db.searches,
    settings: { homeCountry: db.settings.homeCountry, calc: db.settings.calc, delivery: db.settings.delivery },
  };
  const sentDirty = [...dirty];
  const sentDeleted = [...deleted];
  const sentRemoved = [...removedNew];
  const sentUnremoved = [...unremoved];
  const r = await bridgeFetch('/bridge/sync', { method: 'POST', body: JSON.stringify(body) }, 20000);
  sentDirty.forEach((id) => dirty.delete(id));
  sentDeleted.forEach((id) => deleted.delete(id));
  sentRemoved.forEach((id) => removedNew.delete(id));
  sentUnremoved.forEach((id) => unremoved.delete(id));
  body.removedWatch.forEach((k) => watchGone.delete(k));
  body.removedSearches.forEach((k) => searchGone.delete(k));
  // the app/server keeps ads even after the browser is cleared, so it may have more than us
  forceFull = !(r && r.ok && r.count >= total);
  bridge.serverAds = r && r.count;
  bridge.lastSync = Date.now();
}

async function pollOnce(waitSec) {
  if (!db.settings.bridgeEnabled) return;
  const r = await bridgeFetch('/bridge/commands?wait=' + (waitSec || 0), { method: 'GET' }, (waitSec || 0) * 1000 + 8000);
  bridge.lastPoll = Date.now();
  for (const cmd of (r && r.commands) || []) handleCommand(cmd).catch((e) => reportResult(cmd.id, 'error', { error: String(e.message || e) }));
}

async function pollLoop() {
  if (bridge.polling) return;
  bridge.polling = true;
  try {
    await load();
    let fails = 0;
    while (keepAliveCount > 0 && db.settings.bridgeEnabled) {
      try {
        if (dirty.size || forceFull) await syncNow();
        await pollOnce(20);
        fails = 0;
      } catch (e) {
        fails++;
        await new Promise((r) => setTimeout(r, Math.min(30000, 3000 * fails)));
      }
    }
  } finally {
    bridge.polling = false;
  }
}

async function reportResult(id, status, result) {
  try {
    await bridgeFetch('/bridge/result', { method: 'POST', body: JSON.stringify({ id, status, result }) }, 10000);
  } catch (e) {
    /* server gone */
  }
}

function waitReady(tabId, ms) {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      readyWaiters.delete(tabId);
      resolve(false);
    }, ms);
    readyWaiters.set(tabId, () => {
      clearTimeout(t);
      resolve(true);
    });
  });
}

async function handleCommand(cmd) {
  await load();
  const a = cmd.args || {};
  if (cmd.type === 'run_search') {
    const url = a.url && isAdLibraryUrl(a.url) ? a.url : C.adLibrarySearchUrl({ query: a.query, country: a.country || db.settings.homeCountry, activeStatus: a.activeStatus, mediaType: a.mediaType, pageId: a.pageId, sort: a.sort, startMin: a.startMin, startMax: a.startMax });
    if (!isAdLibraryUrl(url)) throw new Error('Only Meta Ad Library pages can be opened.');
    await reportResult(cmd.id, 'running', { url, step: 'opening tab' });
    const tab = await api.tabs.create({ url, active: !!a.focus });
    const ready = await waitReady(tab.id, 45000);
    if (!ready) throw new Error('The Ad Library page did not load in time. Is Facebook open and working in this browser?');
    if (a.autoScroll === false) {
      await new Promise((r) => setTimeout(r, 8000));
      const ping = await api.tabs.sendMessage(tab.id, { type: 'ping' }).catch(() => null);
      await syncNow().catch(() => {});
      if (a.closeAfter) await api.tabs.remove(tab.id).catch(() => {});
      await reportResult(cmd.id, 'done', { url, collected: ping ? ping.ads : 0, reason: 'Loaded first page only.' });
      return;
    }
    runningCommands.set(cmd.id, { tabId: tab.id });
    await new Promise((r) => setTimeout(r, 3000));
    await api.tabs.sendMessage(tab.id, { type: 'autoscroll:start', commandId: cmd.id, maxAds: a.maxAds, minutes: a.minutes });
    return; // result comes with autoscroll:done
  }
  if (cmd.type === 'update_ad') {
    const ad = db.ads[a.id];
    if (!ad) throw new Error('Ad ' + a.id + ' is not in your SoukScout data.');
    if (a.saved !== undefined) ad.saved = !!a.saved;
    if (Array.isArray(a.tags)) ad.tags = a.tags.map(String).slice(0, 20);
    if (typeof a.note === 'string') ad.note = a.note.slice(0, 2000);
    if (a.stage !== undefined) ad.stage = C.STAGES.includes(a.stage) ? a.stage : '';
    ad.userUpdatedAt = a.userUpdatedAt || Date.now();
    dirty.add(a.id);
    save('ads');
    await syncNow().catch(() => {});
    await reportResult(cmd.id, 'done', { id: a.id, saved: ad.saved, tags: ad.tags, note: ad.note });
    return;
  }
  if (cmd.type === 'delete_ads') {
    const ids = (a.ids || []).map(String);
    removeAds(ids, a.forget);
    ids.forEach((id) => {
      deleted.delete(id); // the app already knows
      removedNew.delete(id);
    });
    await reportResult(cmd.id, 'done', { deleted: ids.length });
    return;
  }
  if (cmd.type === 'restore_data') {
    const n = restoreData(a);
    await reportResult(cmd.id, 'done', { restored: n });
    return;
  }
  if (cmd.type === 'clear_searches') {
    const ids = new Set(a.ids || []);
    db.searches = db.searches.filter((x) => !ids.has(x.id));
    save('searches');
    await reportResult(cmd.id, 'done', {});
    return;
  }
  if (cmd.type === 'forget_removed') {
    db.removed = {};
    removedNew.clear();
    save('removed');
    await reportResult(cmd.id, 'done', {});
    return;
  }
  if (cmd.type === 'watch_advertiser') {
    const k = a.pageId || a.pageName;
    if (!k) throw new Error('Give pageId or pageName.');
    if (a.remove) delete db.watch[k];
    else db.watch[k] = { pageId: a.pageId || '', pageName: a.pageName || '', pageUrl: a.pageUrl || '', note: a.note || '', addedAt: Date.now() };
    save('watch');
    await syncNow().catch(() => {});
    await reportResult(cmd.id, 'done', { watching: !a.remove, key: k });
    return;
  }
  throw new Error('Unknown command ' + cmd.type);
}

// ------------------------------------------------------------------ messages
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender)
    .then((r) => sendResponse(r))
    .catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true;
});

async function handle(msg, sender) {
  await load();
  switch (msg && msg.type) {
    case 'settings:get':
      return { ok: true, settings: db.settings, watch: db.watch };
    case 'settings:set':
      mergeSettingsPatch(msg.patch);
      save('settings');
      broadcastSettings();
      if (db.settings.bridgeEnabled && keepAliveCount > 0) pollLoop();
      return { ok: true, settings: db.settings };
    case 'ads:upsert':
      return { ok: true, records: upsert(msg.ads), total: Object.keys(db.ads).length };
    case 'ads:list':
      return { ok: true, ads: allAds(), watch: db.watch, searches: db.searches, removedCount: Object.keys(db.removed).length, alerts: db.alerts };
    case 'ad:update': {
      let ad = db.ads[msg.id];
      if (!ad && msg.record) ad = upsert([msg.record])[0];
      if (!ad) return { ok: false, error: 'not found' };
      const p = msg.patch || {};
      if (p.saved !== undefined) ad.saved = !!p.saved;
      if (Array.isArray(p.tags)) ad.tags = p.tags.map(String).slice(0, 20);
      if (typeof p.note === 'string') ad.note = p.note.slice(0, 2000);
      if (p.stage !== undefined) ad.stage = C.STAGES.includes(p.stage) ? p.stage : '';
      ad.userUpdatedAt = Date.now();
      dirty.add(ad.id);
      save('ads');
      return { ok: true, record: ad };
    }
    case 'ads:delete':
      removeAds((msg.ids || []).map(String), msg.forget);
      return { ok: true };
    case 'ads:restore':
      return { ok: true, restored: restoreData(msg.data) };
    case 'removed:forget':
      db.removed = {};
      removedNew.clear();
      save('removed');
      return { ok: true };
    case 'alerts:read': {
      const set = msg.ids === 'all' ? null : new Set(msg.ids || []);
      for (const x of db.alerts) if (!set || set.has(x.id)) x.read = msg.read !== false;
      save('alerts');
      return { ok: true, alerts: db.alerts };
    }
    case 'alerts:delete': {
      const set = msg.ids === 'all' ? null : new Set(msg.ids || []);
      db.alerts = set ? db.alerts.filter((x) => !set.has(x.id)) : [];
      save('alerts');
      return { ok: true, alerts: db.alerts };
    }
    case 'watch:set': {
      const a = msg.advertiser || {};
      const k = msg.key || a.pageId || a.pageName;
      if (!k) return { ok: false, error: 'no advertiser' };
      if (msg.on) db.watch[k] = Object.assign({ pageId: a.pageId || '', pageName: a.pageName || '', pageUrl: a.pageUrl || '', addedAt: Date.now(), note: '' }, db.watch[k] || {});
      else {
        delete db.watch[k];
        watchGone.add(k);
      }
      save('watch');
      return { ok: true, watch: db.watch };
    }
    case 'watch:toggle': {
      const a = msg.advertiser || {};
      const k = a.pageId || a.pageName;
      if (!k) return { ok: false, error: 'no advertiser' };
      if (db.watch[k] && !msg.forceOn) {
        delete db.watch[k];
        watchGone.add(k);
      } else db.watch[k] = { pageId: a.pageId || '', pageName: a.pageName || '', pageUrl: a.pageUrl || '', country: a.country || '', addedAt: Date.now(), note: '' };
      save('watch');
      return { ok: true, watch: db.watch };
    }
    case 'watch:note':
      if (db.watch[msg.key]) db.watch[msg.key].note = String(msg.note || '').slice(0, 1000);
      save('watch');
      return { ok: true, watch: db.watch };
    case 'search:save':
      db.searches.unshift(Object.assign({ id: 's' + Date.now().toString(36), createdAt: Date.now() }, msg.search));
      db.searches = db.searches.slice(0, 200);
      save('searches');
      return { ok: true };
    case 'search:delete':
      db.searches = db.searches.filter((s) => s.id !== msg.id);
      searchGone.add(msg.id);
      save('searches');
      return { ok: true };
    case 'open':
      if (!isWebUrl(msg.url)) return { ok: false, error: 'bad url' };
      await api.tabs.create({ url: msg.url, active: msg.active !== false });
      return { ok: true };
    case 'open:dashboard': {
      // GeckoView runs a single visible session; opening a new tab needs an
      // onNewSession handler. Reuse the current tab so the dashboard is reachable.
      const dashboardUrl = api.runtime.getURL('dashboard/dashboard.html' + (msg.hash ? '#' + msg.hash : ''));
      const active = await api.tabs.query({ active: true, currentWindow: true });
      if (!active || !active[0] || active[0].id == null || !api.tabs.update) {
        throw new Error('Could not open the dashboard in this GeckoView session.');
      }
      await api.tabs.update(active[0].id, { url: dashboardUrl });
      return { ok: true };
    }
    case 'download': {
      if (!/^https:\/\//.test(msg.url || '')) return { ok: false, error: 'bad url' };
      const filename = String(msg.filename || 'soukscout/creative').replace(/[^\w\u0600-\u06ff/.-]+/g, '_');
      if (api.downloads && api.downloads.download) {
        await api.downloads.download({ url: msg.url, filename, conflictAction: 'uniquify' });
      } else if (api.tabs && api.tabs.create) {
        // GeckoView does not expose the downloads API; open the creative URL so it can be saved from the browser.
        await api.tabs.create({ url: msg.url, active: true });
      } else {
        return { ok: false, error: 'Downloads are not supported by this browser.' };
      }
      return { ok: true };
    }
    case 'ai:quick': {
      const q = P.QUICK[msg.kind] || msg.question || P.QUICK.winners;
      const lang = msg.lang || (globalThis.SSI18n ? globalThis.SSI18n.resolve(db.settings.language) : 'en');
      const text = await callAi(P.buildMessages(q, msg.ads || [], lang));
      return { ok: true, text };
    }
    case 'ai:keywords': {
      const text = await callAi(
        [
          { role: 'system', content: 'You write short supplier search words. Answer with ONE line only: the Chinese search words for 1688, then " / ", then English words for Alibaba. No other text.' },
          { role: 'user', content: 'Ad: ' + JSON.stringify(msg.ad) },
        ],
        100
      );
      return { ok: true, text: text.split('\n')[0].trim() };
    }
    case 'ai:chat': {
      const text = await callAi(msg.messages || [], msg.maxTokens);
      return { ok: true, text };
    }
    case 'db:export':
      return { ok: true, data: { app: 'soukscout', version: C.VERSION, exportedAt: new Date().toISOString(), ads: allAds(), watch: db.watch, searches: db.searches } };
    case 'db:import': {
      const d = msg.data || {};
      if (Array.isArray(d.ads)) {
        for (const a of d.ads) {
          if (!a || !a.id) continue;
          const prev = db.ads[a.id];
          db.ads[a.id] = Object.assign({}, prev || {}, a, { saved: !!((prev && prev.saved) || a.saved) });
          dirty.add(String(a.id));
        }
      }
      if (d.watch && typeof d.watch === 'object') Object.assign(db.watch, d.watch);
      if (Array.isArray(d.searches)) db.searches = d.searches.concat(db.searches).slice(0, 200);
      rescore();
      save('ads', 'watch', 'searches');
      return { ok: true, total: Object.keys(db.ads).length };
    }
    case 'db:clear': {
      // mode: 'keepSaved' (keep saved and board), 'all' (every ad), 'everything' (ads, watchlist, searches, alerts)
      const mode = msg.mode || (msg.keepSaved ? 'keepSaved' : 'all');
      const list = allAds().filter((a) => (mode === 'keepSaved' ? !a.saved && !a.stage : true));
      const backup = { ads: list.map((a) => Object.assign({}, a)), watch: {}, searches: [], alerts: [] };
      removeAds(list.map((a) => a.id), true);
      if (mode === 'everything') {
        backup.watch = Object.assign({}, db.watch);
        backup.searches = db.searches.slice();
        backup.alerts = db.alerts.slice();
        Object.keys(db.watch).forEach((k) => watchGone.add(k));
        db.searches.forEach((x) => searchGone.add(x.id));
        db.watch = {};
        db.searches = [];
        db.alerts = [];
        save('watch', 'searches', 'alerts');
      }
      return { ok: true, backup };
    }
    case 'tab:ready': {
      const tabId = sender && sender.tab && sender.tab.id;
      const w = readyWaiters.get(tabId);
      if (w) {
        readyWaiters.delete(tabId);
        w();
      }
      return { ok: true };
    }
    case 'autoscroll:done': {
      if (msg.commandId && runningCommands.has(msg.commandId)) {
        runningCommands.delete(msg.commandId);
        await syncNow().catch(() => {});
        await reportResult(msg.commandId, 'done', msg.result);
      }
      return { ok: true };
    }
    case 'bridge:status':
      return { ok: true, bridge: Object.assign({}, bridge, { enabled: db.settings.bridgeEnabled, url: bridgeBase() }) };
    case 'bridge:test':
      try {
        await syncNow();
        await pollOnce(0);
        return { ok: true, bridge };
      } catch (e) {
        return { ok: false, error: String(e.message || e), bridge };
      }
    default:
      return { ok: false, error: 'unknown message' };
  }
}

api.runtime.onConnect.addListener((port) => {
  if (port.name !== 'ss-keepalive') return;
  keepAliveCount++;
  port.onMessage.addListener(() => {});
  port.onDisconnect.addListener(() => {
    keepAliveCount = Math.max(0, keepAliveCount - 1);
  });
  pollLoop();
});

// ------------------------------------------------------------------ alarms (sync & commands when no tab is open)
api.runtime.onInstalled.addListener((details) => {
  api.alarms.create('ss-tick', { periodInMinutes: 1 });
  if (details && details.reason === 'install') api.tabs.create({ url: api.runtime.getURL('dashboard/dashboard.html#welcome') });
});
api.runtime.onStartup && api.runtime.onStartup.addListener(() => api.alarms.create('ss-tick', { periodInMinutes: 1 }));
api.alarms.onAlarm.addListener(async (al) => {
  if (al.name !== 'ss-tick') return;
  await load();
  if (!db.settings.bridgeEnabled) return;
  try {
    if (dirty.size || forceFull) await syncNow();
    await pollOnce(0);
  } catch (e) {
    /* bridge not running: fine */
  }
});
