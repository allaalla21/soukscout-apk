/*
 * SoukScout content script for facebook.com/ads/library
 * - reads ads from the data the page already loaded (hook.js) and from the visible cards
 * - adds a score badge to every card
 * - shows the SoukScout panel: filters, auto-scroll, results, supplier search, AI
 */
(() => {
  'use strict';
  if (window.__soukScoutContent) return;
  window.__soukScoutContent = true;

  const api = globalThis.browser || globalThis.chrome;
  const C = globalThis.SSCore;
  const D = globalThis.SSDefaults;
  const I = globalThis.SSI18n;
  const lang = () => I.resolve(state.settings.language);
  const TAG = '__soukscout_v1__';

  const state = {
    settings: D.mergeSettings(null),
    filters: Object.assign({}, D.DEFAULT_SETTINGS.filters),
    ads: new Map(), // id -> record (this page)
    stored: new Map(), // id -> {saved, tags, note}
    watch: {},
    pending: new Map(),
    cards: new Map(), // id -> element
    scroll: null,
    url: location.href,
    open: true,
    aiAnswer: '',
    message: '',
    supId: null,
    supKw: '',
  };

  // ------------------------------------------------------------ utils
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // promise style works in Chrome, Edge (MV3) and Firefox
  const send = (msg) => {
    try {
      const r = api.runtime.sendMessage(msg);
      return r && typeof r.then === 'function' ? r.catch(() => null) : Promise.resolve(null);
    } catch (e) {
      return Promise.resolve(null);
    }
  };

  function pageContext() {
    const u = new URL(location.href);
    return {
      country: (u.searchParams.get('country') || '').toUpperCase(),
      query: u.searchParams.get('q') || '',
      pageId: u.searchParams.get('view_all_page_id') || '',
    };
  }

  // ------------------------------------------------------------ collecting
  function ingestNodes(nodes, source) {
    if (!nodes.length) return;
    const ctx = Object.assign(pageContext(), { now: Date.now() });
    let added = 0;
    for (const n of nodes) {
      try {
        const rec = C.normalizeNetworkAd(n, ctx);
        if (!rec.id) continue;
        const prev = state.ads.get(rec.id);
        if (!prev) added++;
        const merged = C.mergeAd(prev, rec);
        state.ads.set(rec.id, merged);
        state.pending.set(rec.id, merged);
      } catch (e) {
        /* skip bad node */
      }
    }
    if (added) scheduleFlush();
    scheduleRender();
  }

  function ingestText(text) {
    for (const doc of C.parsePayloadText(text)) ingestNodes(C.extractAdNodes(doc), 'network');
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data[TAG] !== true || ev.data.kind !== 'payload') return;
    ingestText(ev.data.text);
  });

  function scanEmbedded() {
    for (const s of document.querySelectorAll('script[type="application/json"]')) {
      if (s.__ssDone) continue;
      s.__ssDone = true;
      const t = s.textContent || '';
      if (t.indexOf('ad_archive_id') !== -1) ingestText(t);
    }
  }

  let flushTimer = null;
  function scheduleFlush() {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, 1200);
  }
  async function flush() {
    if (!state.pending.size) return;
    const batch = [...state.pending.values()];
    state.pending.clear();
    const res = await send({ type: 'ads:upsert', ads: batch });
    if (res && res.records) {
      for (const r of res.records) {
        state.stored.set(r.id, { saved: r.saved, tags: r.tags, note: r.note });
        const cur = state.ads.get(r.id);
        if (cur) Object.assign(cur, { score: r.score, scoreLabel: r.scoreLabel, saved: r.saved, tags: r.tags, note: r.note, firstSeen: r.firstSeen, seenCount: r.seenCount });
      }
      scheduleRender();
    }
  }

  // ------------------------------------------------------------ cards on the page
  const ID_NODE_RE = /\b\d{13,20}\b/;
  const ID_LABEL_RE = /(?:\bID\b|معر|رقم)/i;
  const multi = new WeakSet();

  function countIds(el) {
    const t = el.textContent || '';
    const m = t.match(/(?:\bID\b|معرّ?ف|رقم)[^\d\n]{0,40}\d{13,20}/gi);
    return m ? m.length : 0;
  }

  function findCards() {
    const found = new Map();
    const root = document.querySelector('[role="main"]') || document.body;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const v = n.nodeValue;
        return v && v.length < 120 && ID_NODE_RE.test(v) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    let n;
    while ((n = walker.nextNode())) {
      const host = n.parentElement;
      if (!host || host.closest('#soukscout-root')) continue;
      const label = (host.parentElement ? host.parentElement.textContent : host.textContent) || '';
      if (!ID_LABEL_RE.test(label.slice(0, 200))) continue;
      const id = n.nodeValue.match(ID_NODE_RE)[0];
      if (found.has(id)) continue;
      let el = host;
      let guard = 0;
      while (el.parentElement && el.parentElement !== document.body && guard++ < 25) {
        const p = el.parentElement;
        if (multi.has(p)) break;
        if (countIds(p) > 1) {
          multi.add(p);
          break;
        }
        el = p;
      }
      if (el && el !== document.body && !el.closest('[role="dialog"]')) found.set(id, el);
    }
    return found;
  }

  function textLines(el) {
    const out = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (n.parentElement && n.parentElement.closest('.ss-badge, script, style')) continue;
      const t = (n.nodeValue || '').trim();
      if (t) out.push(t);
    }
    return out;
  }

  function domRecord(id, el) {
    const lines = textLines(el);
    const text = lines.join('\n');
    const p = C.parseCardText(text);
    const ctx = pageContext();
    const img = [...el.querySelectorAll('img')].find((i) => (i.naturalWidth || i.width) >= 120);
    const video = el.querySelector('video');
    const link = [...el.querySelectorAll('a[href]')].find((a) => /l\.facebook\.com\/l\.php|^https?:\/\/(?!www\.facebook\.com)/.test(a.href));
    const pageLink = [...el.querySelectorAll('a[href*="facebook.com/"]')].find((a) => !/ads\/library|l\.php/.test(a.href) && (a.textContent || '').trim());
    const sponsoredIdx = lines.findIndex((l) => /^(sponsored|sponsorisé|publicidad|مُموَّل|ممول)$/i.test(l));
    const bodyText = sponsoredIdx > 0 ? lines.slice(sponsoredIdx + 1, sponsoredIdx + 8).join('\n') : '';
    const linkUrl = link ? C.unshimUrl(link.href) : '';
    return {
      id,
      pageId: '',
      pageName: sponsoredIdx > 0 ? lines[sponsoredIdx - 1] : pageLink ? pageLink.textContent.trim() : '',
      pageUrl: pageLink ? pageLink.href : '',
      country: ctx.country,
      query: ctx.query,
      isActive: p.isActive,
      startDate: C.isoDate(p.startMs),
      endDate: C.isoDate(p.endMs),
      daysRunning: p.daysRunning,
      duplicates: p.duplicates,
      platforms: [],
      mediaType: video ? 'video' : img ? 'image' : 'other',
      text: bodyText,
      title: '',
      linkUrl,
      domain: C.domainOf(linkUrl),
      imageUrl: img ? img.currentSrc || img.src : video && video.poster ? video.poster : '',
      videoUrl: video ? video.currentSrc || video.src || '' : '',
      price: C.extractPrice(bodyText),
      source: 'dom',
    };
  }

  function matches(ad) {
    const f = Object.assign({}, state.filters, {
      hideElectronics: state.settings.hideElectronics,
      electronicsWords: String(state.settings.electronicsWords || '').split(',').map((w) => w.trim()).filter(Boolean),
    });
    return C.filterAds([ad], f).length === 1;
  }

  function filteredAds() {
    const f = Object.assign({}, state.filters, {
      hideElectronics: state.settings.hideElectronics,
      electronicsWords: String(state.settings.electronicsWords || '').split(',').map((w) => w.trim()).filter(Boolean),
    });
    const list = [...state.ads.values()];
    C.rescoreAll(list);
    return C.sortAds(C.filterAds(list, f), state.filters.sort || 'score');
  }

  function badgeHtml(ad, ok) {
    const lbl = { winning: 'Winning', promising: 'Promising', testing: 'Testing', new: 'New' }[ad.scoreLabel] || '';
    return (
      `<span class="ss-b-score ss-${esc(ad.scoreLabel)}">${esc(ad.score)} ${lbl}</span>` +
      `<span class="ss-b-chip">${esc(ad.daysRunning)} days</span>` +
      `<span class="ss-b-chip">${esc(ad.duplicates)}× creative</span>` +
      (ad.price ? `<span class="ss-b-chip">${esc(ad.price.amount)} ${esc(ad.price.currency)}</span>` : '') +
      (ad.saved ? '<span class="ss-b-chip ss-b-saved">★ saved</span>' : '') +
      (ok ? '' : '<span class="ss-b-chip ss-b-off">filtered out</span>') +
      `<button class="ss-b-btn" data-ss-save="${esc(ad.id)}">${ad.saved ? 'Unsave' : '★ Save'}</button>`
    );
  }

  function decorate() {
    const cards = findCards();
    let newDom = false;
    for (const [id, el] of cards) {
      state.cards.set(id, el);
      if (!state.ads.has(id)) {
        const rec = C.mergeAd(null, domRecord(id, el));
        state.ads.set(id, rec);
        state.pending.set(id, rec);
        newDom = true;
      }
    }
    if (newDom) scheduleFlush();
    const list = [...state.ads.values()];
    C.rescoreAll(list);
    for (const [id, el] of state.cards) {
      if (!el.isConnected) {
        state.cards.delete(id);
        continue;
      }
      const ad = state.ads.get(id);
      if (!ad) continue;
      const ok = matches(ad);
      if (state.settings.decorateCards) {
        let b = el.querySelector(':scope > .ss-badge');
        if (!b) {
          b = document.createElement('div');
          b.className = 'ss-badge';
          el.prepend(b);
        }
        const html = badgeHtml(ad, ok);
        if (b.__ssHtml !== html) {
          b.innerHTML = html;
          b.__ssHtml = html;
          b.dir = lang() === 'ar' ? 'rtl' : 'ltr';
          I.translateDom(b, lang());
        }
      }
      el.classList.toggle('ss-hidden', !!(state.settings.hideNonMatching && !ok));
      el.classList.toggle('ss-glow', ad.scoreLabel === 'winning' && ok);
    }
  }

  document.addEventListener(
    'click',
    (e) => {
      const b = e.target.closest && e.target.closest('[data-ss-save]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      toggleSave(b.getAttribute('data-ss-save'));
    },
    true
  );

  function injectPageStyle() {
    if (document.getElementById('ss-page-style')) return;
    const st = document.createElement('style');
    st.id = 'ss-page-style';
    st.textContent = `
      .ss-badge{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 8px;margin:0 0 6px;border-radius:8px;background:#f4f1ea;font:600 12px/1.3 system-ui,sans-serif;color:#1d2433;position:relative;z-index:1}
      .ss-b-score{padding:2px 8px;border-radius:999px;color:#fff;background:#8a94a6}
      .ss-b-score.ss-winning{background:#d9480f}.ss-b-score.ss-promising{background:#e8890c}.ss-b-score.ss-testing{background:#2f7d6d}
      .ss-b-chip{padding:2px 7px;border-radius:999px;background:#fff;border:1px solid #e2ddd2;font-weight:500}
      .ss-b-saved{border-color:#e8890c;color:#a2510a}.ss-b-off{color:#8a94a6}
      .ss-b-btn{margin-inline-start:auto;border:1px solid #1d2433;background:#fff;border-radius:6px;padding:2px 8px;font:600 12px system-ui;cursor:pointer}
      .ss-hidden{display:none !important}
      .ss-glow{outline:2px solid #d9480f;outline-offset:2px;border-radius:10px}
    `;
    (document.head || document.documentElement).appendChild(st);
  }

  // ------------------------------------------------------------ user actions
  async function toggleSave(id) {
    const ad = state.ads.get(id);
    if (!ad) return;
    const saved = !ad.saved;
    const res = await send({ type: 'ad:update', id, patch: { saved }, record: ad });
    ad.saved = res && res.record ? res.record.saved : saved;
    scheduleRender();
  }

  async function toggleWatch(ad) {
    const res = await send({ type: 'watch:toggle', advertiser: { pageId: ad.pageId, pageName: ad.pageName, pageUrl: ad.pageUrl, country: ad.country } });
    if (res && res.watch) state.watch = res.watch;
    scheduleRender();
  }

  function openUrl(url) {
    send({ type: 'open', url });
  }

  function download(ad) {
    const url = ad.videoUrl || ad.imageUrl;
    if (!url) return flash('This ad has no creative file to save.');
    const ext = ad.videoUrl ? 'mp4' : 'jpg';
    const name = ('soukscout/' + (ad.pageName || 'ad').replace(/[^\w\u0600-\u06ff-]+/g, '_').slice(0, 40) + '_' + ad.id + '.' + ext);
    send({ type: 'download', url, filename: name, id: ad.id }).then((r) => flash(r && r.ok ? 'Creative saved to your Downloads folder.' : 'Could not save the creative.'));
  }

  function exportCsv() {
    const rows = filteredAds();
    const blob = new Blob([C.toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'soukscout-' + (pageContext().query || 'ads').replace(/\W+/g, '_') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.documentElement.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  }

  async function saveSearch() {
    const ctx = pageContext();
    const name = (ctx.query || ctx.pageId || 'search') + ' · ' + (ctx.country || 'ALL');
    await send({ type: 'search:save', search: { name, url: location.href, filters: state.filters, country: ctx.country, query: ctx.query } });
    flash('Search saved. Open it again from the dashboard.');
  }

  function flash(msg) {
    state.message = msg;
    scheduleRender();
    setTimeout(() => {
      if (state.message === msg) {
        state.message = '';
        scheduleRender();
      }
    }, 5000);
  }

  // ------------------------------------------------------------ auto-scroll (polite)
  function blockedReason() {
    if (/checkpoint|login/.test(location.pathname)) return 'Facebook is asking for a check or a login.';
    if (document.querySelector('iframe[src*="captcha" i], iframe[src*="recaptcha" i], iframe[src*="hcaptcha" i], iframe[src*="arkoselabs" i], [id*="captcha" i]')) return 'Facebook is showing a security check.';
    for (const d of document.querySelectorAll('[role="dialog"], [role="alertdialog"]')) {
      const t = (d.innerText || '').toLowerCase();
      if (/temporarily blocked|bloqué temporairement|security check|captcha|vérification de sécurité|rate limit|try again later|réessayer plus tard/.test(t)) return 'Facebook says to slow down or do a check.';
      if (d.querySelector('input[type="password"]')) return 'Facebook is asking you to log in.';
    }
    return '';
  }

  async function startScroll(opts) {
    opts = opts || {};
    if (state.scroll && state.scroll.running) return;
    const delay = Math.max(2000, Number(state.settings.scrollDelayMs) || 3000);
    const maxAds = Math.max(10, Number(opts.maxAds || state.settings.maxAdsPerRun) || 400);
    const maxMs = Math.max(1, Number(opts.minutes || state.settings.maxMinutesPerRun) || 15) * 60000;
    const s = (state.scroll = { running: true, started: Date.now(), startCount: state.ads.size, idle: 0, status: 'Loading more ads…', commandId: opts.commandId || null });
    scheduleRender();
    let reason = '';
    while (s.running) {
      const blocked = blockedReason();
      if (blocked) {
        reason = I.tr(blocked, lang()) + ' ' + I.tr('Please finish it yourself, then start again.', lang());
        break;
      }
      if (document.hidden) {
        s.status = 'Paused while this tab is hidden.';
        scheduleRender();
        await sleep(1500);
        continue;
      }
      const before = state.ads.size;
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
      await sleep(delay + Math.floor(Math.random() * 900));
      scanEmbedded();
      decorate();
      const got = state.ads.size - s.startCount;
      if (state.ads.size === before) s.idle++;
      else s.idle = 0;
      s.status = `Loading… ${got} new ads`;
      scheduleRender();
      if (s.idle >= 6) {
        reason = 'No more new ads on this page.';
        break;
      }
      if (got >= maxAds) {
        reason = `Stopped at your limit of ${maxAds} ads.`;
        break;
      }
      if (Date.now() - s.started > maxMs) {
        reason = 'Stopped at your time limit.';
        break;
      }
    }
    if (!reason) reason = 'Stopped.';
    s.running = false;
    s.status = reason;
    await flush();
    const result = { collected: state.ads.size - s.startCount, totalOnPage: state.ads.size, reason, url: location.href, ids: [...state.ads.keys()].slice(-500) };
    send({ type: 'autoscroll:done', commandId: s.commandId, result });
    scheduleRender();
    return result;
  }

  function stopScroll() {
    if (state.scroll) state.scroll.running = false;
  }

  // ------------------------------------------------------------ AI
  async function askAi(kind) {
    const ads = filteredAds().slice(0, 25).map((a) => C.compactAd(a, 250));
    if (!ads.length) return flash('No ads to send yet. Search or scroll first.');
    state.aiAnswer = 'Thinking…';
    scheduleRender();
    const res = await send({ type: 'ai:quick', kind, ads, lang: lang() });
    const L = lang();
    state.aiAnswer = res && res.ok ? res.text : I.tr('AI error:', L) + ' ' + I.tr((res && res.error) || 'no answer', L) + '\n' + I.tr('Set your AI key in the dashboard (Settings).', L);
    scheduleRender();
  }

  async function supplierWords(ad) {
    state.supKw = 'Asking AI…';
    render.force = true;
    scheduleRender();
    const res = await send({ type: 'ai:keywords', ad: C.compactAd(ad, 400) });
    state.supKw = res && res.ok ? res.text : C.guessKeyword(ad);
    if (!res || !res.ok) flash('AI is not set up. Add your key in the dashboard (Settings). Using words from the ad.');
    render.force = true;
    scheduleRender();
  }

  // ------------------------------------------------------------ panel
  let shadow = null;
  let renderTimer = null;
  function scheduleRender() {
    if (renderTimer) return;
    renderTimer = setTimeout(() => {
      renderTimer = null;
      try {
        decorate();
      } catch (e) {
        /* page changed */
      }
      render();
    }, 400);
  }

  const PANEL_CSS = `
    :host{all:initial}
    *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
    .fab{position:fixed;right:16px;bottom:16px;z-index:2147483646;background:#1d2433;color:#f4f1ea;border:none;border-radius:999px;padding:10px 16px;font:700 14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer}
    .panel{position:fixed;top:72px;right:12px;width:360px;max-height:calc(100vh - 90px);overflow:auto;z-index:2147483646;background:#fbfaf7;color:#1d2433;border:1px solid #e2ddd2;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.18);font-size:13px}
    header{position:sticky;top:0;background:#1d2433;color:#f4f1ea;padding:10px 12px;display:flex;align-items:center;gap:8px;border-radius:14px 14px 0 0;z-index:2}
    header b{font-size:15px;letter-spacing:.3px} header .c{margin-inline-start:auto;font-size:12px;opacity:.85}
    header button{background:transparent;color:#f4f1ea;border:1px solid rgba(255,255,255,.3);border-radius:6px;padding:2px 8px;cursor:pointer}
    section{padding:10px 12px;border-bottom:1px solid #ece7dc}
    h4{margin:0 0 6px;font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:#6b7280}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    label{display:flex;flex-direction:column;gap:2px;font-size:12px;color:#4b5563}
    label.ck{flex-direction:row;align-items:center;gap:6px}
    input,select{font:13px system-ui;padding:5px 7px;border:1px solid #d6d0c3;border-radius:7px;background:#fff;color:#1d2433;width:100%}
    input[type=checkbox]{width:auto}
    .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
    button.b{border:1px solid #1d2433;background:#fff;color:#1d2433;border-radius:7px;padding:5px 9px;font:600 12px system-ui;cursor:pointer}
    button.p{background:#d9480f;border-color:#d9480f;color:#fff}
    button.s{padding:3px 7px;font-size:11px}
    .msg{background:#fff4e0;border:1px solid #f3c77a;border-radius:8px;padding:6px 8px;margin-top:6px}
    .item{display:flex;gap:8px;padding:8px 0;border-bottom:1px dashed #e2ddd2}
    .item img{width:58px;height:58px;object-fit:cover;border-radius:8px;background:#eee;flex:none}
    .item .t{font-weight:600;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .item .d{color:#4b5563;font-size:12px;margin:2px 0 4px;max-height:34px;overflow:hidden}
    .chips{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:4px}
    .chip{padding:1px 6px;border-radius:999px;background:#fff;border:1px solid #e2ddd2;font-size:11px}
    .sc{color:#fff;border:none}.winning{background:#d9480f}.promising{background:#e8890c}.testing{background:#2f7d6d}.new{background:#8a94a6}
    .sup{margin-top:6px;padding:6px;background:#fff;border:1px solid #e2ddd2;border-radius:8px}
    .ai{white-space:pre-wrap;background:#fff;border:1px solid #e2ddd2;border-radius:8px;padding:8px;max-height:280px;overflow:auto;font-size:12px}
    .muted{color:#6b7280;font-size:12px}
  `;

  function ensurePanel() {
    if (shadow && document.getElementById('soukscout-root')) return;
    const host = document.createElement('div');
    host.id = 'soukscout-root';
    document.documentElement.appendChild(host);
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `<style>${PANEL_CSS}</style><div id="w"></div>`;
    shadow.addEventListener('input', onInput);
    shadow.addEventListener('change', onInput);
    shadow.addEventListener('click', onClick);
  }

  function countryOptions(sel) {
    return C.COUNTRIES.map(([c, n]) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }

  function supBox(ad) {
    return `<div class="sup"><div class="row"><input class="ss-kw" data-kw="1" data-raw style="flex:1" value="${esc(state.supKw)}"><button class="b s" data-a="aiwords">AI words</button></div>
      <div class="row" style="margin-top:6px"><button class="b s" data-a="s1688">1688</button><button class="b s" data-a="salibaba">Alibaba</button>${ad.imageUrl ? '<button class="b s" data-a="slens">Image search</button>' : ''}</div>
      <div class="muted" style="margin-top:4px">1688 works best with Chinese words. Click "AI words" to get them.</div></div>`;
  }

  let lastHtml = '';
  function render() {
    ensurePanel();
    const w = shadow.getElementById('w');
    const active = shadow.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'SELECT') && active.type !== 'checkbox' && !render.force) {
      // don't rebuild while the user is typing; refresh only counters and list
      const c = shadow.getElementById('cnt');
      const list = filteredAds();
      if (c) c.textContent = I.tr(`${list.length} match / ${state.ads.size} found`, lang());
      return;
    }
    render.force = false;
    if (!state.open) {
      const html = `<button class="fab" data-a="open">SoukScout · ${state.ads.size}</button>`;
      if (html !== lastHtml) w.innerHTML = lastHtml = html;
      return;
    }
    const f = state.filters;
    const list = filteredAds();
    const ctx = pageContext();
    const sc = state.scroll;
    const items = list
      .slice(0, 40)
      .map((a) => {
        const watched = !!state.watch[a.pageId || a.pageName];
        return `<div class="item" data-id="${esc(a.id)}">
          ${a.imageUrl ? `<img src="${esc(a.imageUrl)}" alt="" referrerpolicy="no-referrer">` : '<img alt="">'}
          <div style="min-width:0;flex:1">
            <div class="t" data-raw title="${esc(a.pageName)}">${esc(a.pageName || 'Unknown advertiser')}</div>
            <div class="chips"><span class="chip sc ${esc(a.scoreLabel)}">${esc(a.score)}</span><span class="chip">${esc(a.daysRunning)}d</span><span class="chip">${esc(a.duplicates)}×</span>${a.price ? `<span class="chip">${esc(a.price.amount)} ${esc(a.price.currency)}</span>` : ''}${a.isActive ? '' : '<span class="chip">stopped</span>'}<span class="chip">${esc(a.mediaType)}</span></div>
            <div class="d" data-raw>${esc((a.title ? a.title + ' — ' : '') + (a.text || ''))}</div>
            <div class="row">
              <button class="b s" data-a="save">${a.saved ? '★ Saved' : '☆ Save'}</button>
              <button class="b s" data-a="adv">${watched ? '👁 Watching' : 'Advertiser'}</button>
              <button class="b s" data-a="sup">Supplier</button>
              <button class="b s" data-a="home">Check ${esc(state.settings.homeCountry)}</button>
              <button class="b s" data-a="dl">⬇</button>
              ${a.linkUrl ? '<button class="b s" data-a="link">Shop</button>' : ''}
            </div>
            ${state.supId === a.id ? supBox(a) : ''}
          </div></div>`;
      })
      .join('');
    const html = `
      <div class="panel" dir="${lang() === 'ar' ? 'rtl' : 'ltr'}" lang="${lang()}">
        <header><b>SoukScout</b><span class="c" id="cnt">${list.length} match / ${state.ads.size} found</span>
          <button data-a="lang" title="Language">${lang() === 'ar' ? 'EN' : 'ع'}</button><button data-a="dash" title="Open dashboard">⌂</button><button data-a="close" title="Hide">–</button></header>
        <section>
          <h4>Winning filters</h4>
          <div class="grid">
            <label>Min days running<input type="number" min="0" data-f="minDays" value="${esc(f.minDays)}"></label>
            <label>Min ads with same creative<input type="number" min="1" data-f="minDuplicates" value="${esc(f.minDuplicates)}"></label>
            <label>Min score (0-100)<input type="number" min="0" max="100" data-f="minScore" value="${esc(f.minScore)}"></label>
            <label>Max days<input type="number" min="0" data-f="maxDays" value="${esc(f.maxDays)}"></label>
            <label>Must have words<input data-f="keyword" placeholder="e.g. cuisine, مطبخ" value="${esc(f.keyword)}"></label>
            <label>Hide words<input data-f="exclude" placeholder="e.g. formation" value="${esc(f.exclude)}"></label>
            <label>Advertiser<input data-f="advertiser" value="${esc(f.advertiser)}"></label>
            <label>Media<select data-f="mediaType">${['all', 'video', 'image', 'carousel'].map((m) => `<option ${f.mediaType === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
            <label>Started after<input type="date" data-f="startedAfter" value="${esc(f.startedAfter)}"></label>
            <label>Started before<input type="date" data-f="startedBefore" value="${esc(f.startedBefore)}"></label>
            <label>Sort by<select data-f="sort">${[['score', 'Winning score'], ['days', 'Days running'], ['duplicates', 'Same creative count'], ['newest', 'Newest'], ['oldest', 'Oldest']].map(([v, n]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          </div>
          <div class="row" style="margin-top:6px">
            <label class="ck"><input type="checkbox" data-f="activeOnly" ${f.activeOnly ? 'checked' : ''}>Active only</label>
            <label class="ck"><input type="checkbox" data-f="hasPrice" ${f.hasPrice ? 'checked' : ''}>Has price</label>
            <label class="ck"><input type="checkbox" data-s="hideElectronics" ${state.settings.hideElectronics ? 'checked' : ''}>No electronics / battery</label>
            <label class="ck"><input type="checkbox" data-s="hideNonMatching" ${state.settings.hideNonMatching ? 'checked' : ''}>Hide other ads on page</label>
          </div>
        </section>
        <section>
          <div class="row">
            ${sc && sc.running ? '<button class="b p" data-a="stop">⏸ Stop auto-scroll</button>' : '<button class="b p" data-a="scroll">▶ Auto-scroll & collect</button>'}
            <button class="b" data-a="savesearch">Save search</button>
            <button class="b" data-a="csv">Export CSV</button>
          </div>
          ${sc ? `<div class="muted" style="margin-top:4px">${esc(sc.status)}</div>` : ''}
          ${state.message ? `<div class="msg">${esc(state.message)}</div>` : ''}
        </section>
        <section>
          <h4>New search</h4>
          <div class="row"><input id="q" style="flex:1" placeholder="Product word" value="${esc(ctx.query)}">
            <select id="cty" style="width:120px">${countryOptions(ctx.country || state.settings.homeCountry)}</select>
            <button class="b" data-a="go">Go</button></div>
          <div class="row" style="margin-top:6px"><span class="muted">Same word in:</span>
            ${[state.settings.homeCountry].concat(state.settings.compareCountries || []).filter((c, i, a) => a.indexOf(c) === i).map((c) => `<button class="b s" data-a="geo" data-c="${esc(c)}">${esc(c)}</button>`).join('')}
          </div>
        </section>
        <section>
          <h4>Ask AI about these results</h4>
          <div class="row">
            <button class="b s" data-a="ai" data-k="winners">Best products</button>
            <button class="b s" data-a="ai" data-k="angles">Ad angles</button>
            <button class="b s" data-a="ai" data-k="competition">Competition</button>
            <button class="b s" data-a="ai" data-k="supplier">Supplier words</button>
          </div>
          ${state.aiAnswer ? `<div class="ai" data-raw style="margin-top:6px">${esc(state.aiAnswer)}</div>` : ''}
        </section>
        <section>
          <h4>Top results (${Math.min(40, list.length)} of ${list.length})</h4>
          ${items || '<div class="muted">No ads match yet. Search for a product, or click Auto-scroll. Try lower filters.</div>'}
        </section>
      </div>`;
    if (html !== lastHtml) {
      const scrollTop = shadow.querySelector('.panel') ? shadow.querySelector('.panel').scrollTop : 0;
      w.innerHTML = lastHtml = html;
      I.translateDom(w, lang());
      const p = shadow.querySelector('.panel');
      if (p) p.scrollTop = scrollTop;
    }
  }

  let saveFiltersTimer = null;
  function onInput(e) {
    const t = e.target;
    if (t.dataset.kw) {
      state.supKw = t.value;
      return;
    }
    if (t.dataset.f) {
      state.filters[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
      clearTimeout(saveFiltersTimer);
      saveFiltersTimer = setTimeout(() => send({ type: 'settings:set', patch: { filters: state.filters } }), 800);
      if (e.type === 'change' || t.type === 'checkbox') {
        render.force = true;
      }
      scheduleRender();
    } else if (t.dataset.s && e.type === 'change') {
      state.settings[t.dataset.s] = t.checked;
      send({ type: 'settings:set', patch: { [t.dataset.s]: t.checked } });
      render.force = true;
      scheduleRender();
    }
  }

  function onClick(e) {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    const item = b.closest('.item');
    const ad = item ? state.ads.get(item.dataset.id) : null;
    render.force = true;
    switch (a) {
      case 'open':
        state.open = true;
        break;
      case 'close':
        state.open = false;
        break;
      case 'dash':
        send({ type: 'open:dashboard' });
        break;
      case 'lang': {
        const next = lang() === 'ar' ? 'en' : 'ar';
        state.settings.language = next;
        send({ type: 'settings:set', patch: { language: next } });
        lastHtml = '';
        for (const el of document.querySelectorAll('.ss-badge')) el.__ssHtml = '';
        break;
      }
      case 'scroll':
        startScroll();
        break;
      case 'stop':
        stopScroll();
        break;
      case 'csv':
        exportCsv();
        break;
      case 'savesearch':
        saveSearch();
        break;
      case 'go': {
        const q = shadow.getElementById('q').value.trim();
        const c = shadow.getElementById('cty').value;
        location.href = C.adLibrarySearchUrl({ query: q, country: c });
        return;
      }
      case 'geo': {
        const q = shadow.getElementById('q').value.trim() || pageContext().query;
        openUrl(C.adLibrarySearchUrl({ query: q, country: b.dataset.c }));
        break;
      }
      case 'ai':
        askAi(b.dataset.k);
        break;
      case 'save':
        toggleSave(ad.id);
        break;
      case 'adv':
        toggleWatch(ad);
        openUrl(ad.pageId ? C.advertiserUrl(ad.pageId, 'ALL') : C.adLibrarySearchUrl({ query: ad.pageName, country: ad.country || 'ALL', activeStatus: 'all' }));
        break;
      case 'home':
        openUrl(C.adLibrarySearchUrl({ query: C.guessKeyword(ad), country: state.settings.homeCountry }));
        break;
      case 'dl':
        download(ad);
        break;
      case 'link':
        openUrl(ad.linkUrl);
        break;
      case 'sup':
        if (state.supId === ad.id) state.supId = null;
        else {
          state.supId = ad.id;
          state.supKw = C.guessKeyword(ad);
        }
        break;
      case 'aiwords':
        supplierWords(ad);
        return;
      case 's1688':
      case 'salibaba':
      case 'slens': {
        const kw = (b.closest('.sup').querySelector('.ss-kw').value || state.supKw).trim();
        const links = C.sourcingLinks(kw, ad.imageUrl);
        openUrl(a === 's1688' ? links['1688'] : a === 'salibaba' ? links.alibaba : links.googleLens);
        return;
      }
    }
    scheduleRender();
  }

  // ------------------------------------------------------------ messages from background
  api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'ping') {
      sendResponse({ ok: true, ads: state.ads.size, url: location.href, scrolling: !!(state.scroll && state.scroll.running) });
    } else if (msg.type === 'autoscroll:start') {
      startScroll(msg);
      sendResponse({ ok: true });
    } else if (msg.type === 'autoscroll:stop') {
      stopScroll();
      sendResponse({ ok: true });
    } else if (msg.type === 'settings:changed') {
      state.settings = D.mergeSettings(msg.settings);
      lastHtml = '';
      for (const el of document.querySelectorAll('.ss-badge')) el.__ssHtml = '';
      render.force = true;
      scheduleRender();
    } else if (msg.type === 'panel:toggle') {
      state.open = !state.open;
      render.force = true;
      scheduleRender();
      sendResponse({ ok: true });
    }
  });

  // keep the background awake while this tab is open (needed for the AI app connection)
  function keepAlive() {
    try {
      const port = api.runtime.connect({ name: 'ss-keepalive' });
      const t = setInterval(() => {
        try {
          port.postMessage({ t: Date.now() });
        } catch (e) {
          clearInterval(t);
        }
      }, 20000);
      port.onDisconnect.addListener(() => {
        clearInterval(t);
        setTimeout(keepAlive, 5000);
      });
    } catch (e) {
      /* extension reloaded */
    }
  }

  // ------------------------------------------------------------ start
  async function init() {
    injectPageStyle();
    const res = await send({ type: 'settings:get' });
    if (res && res.settings) {
      state.settings = D.mergeSettings(res.settings);
      state.filters = Object.assign({}, state.settings.filters);
      state.watch = res.watch || {};
    }
    scanEmbedded();
    render.force = true;
    scheduleRender();
    keepAlive();
    let moTimer = null;
    const mo = new MutationObserver(() => {
      if (moTimer) return;
      moTimer = setTimeout(() => {
        moTimer = null;
        scheduleRender();
      }, 1200);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    setInterval(() => {
      if (location.href !== state.url) {
        state.url = location.href;
        scanEmbedded();
        render.force = true;
        scheduleRender();
      }
    }, 1000);
    send({ type: 'tab:ready', url: location.href });
  }

  if (document.body) init();
  else document.addEventListener('DOMContentLoaded', init);
})();
