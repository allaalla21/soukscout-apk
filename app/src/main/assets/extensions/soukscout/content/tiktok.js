/*
 * SoukScout on TikTok pages: saves the ads the page shows (TikTok Ad Library and
 * Creative Center Top Ads). Small panel, no scrolling by itself, nothing is clicked for you.
 */
(() => {
  'use strict';
  if (window.__soukScoutTikTokUi) return;
  window.__soukScoutTikTokUi = true;
  const api = globalThis.browser || globalThis.chrome;
  const X = globalThis.SSExtras;
  const I = globalThis.SSI18n;
  const TAG = '__soukscout_tt_v1__';
  let lang = 'en';
  let saved = 0;
  const seen = new Set();

  const T = (s) => (I ? I.tr(s, lang) : s);
  const send = (m) => {
    try {
      return Promise.resolve(api.runtime.sendMessage(m)).catch(() => null);
    } catch (e) {
      return Promise.resolve(null);
    }
  };

  function region() {
    try {
      const u = new URL(location.href);
      return String(u.searchParams.get('region') || u.searchParams.get('country') || '').toUpperCase().slice(0, 2);
    } catch (e) {
      return '';
    }
  }

  function source() {
    return location.hostname === 'library.tiktok.com' ? 'tiktok-library' : 'tiktok-cc';
  }

  async function store(records) {
    const fresh = records.filter((r) => r && r.id && !seen.has(r.id));
    if (!fresh.length) return;
    fresh.forEach((r) => seen.add(r.id));
    const r = await send({ type: 'ads:upsert', ads: fresh });
    if (r && r.ok) saved += (r.records || []).length;
    paint();
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || !e.data[TAG] || e.data.kind !== 'payload') return;
    let json = null;
    try {
      json = JSON.parse(e.data.text);
    } catch (err) {
      return;
    }
    const found = X.findTikTokAds(json);
    if (found.length) store(found.map((o) => X.normalizeTikTokAd(o, { country: region(), source: source() })));
  });

  // Creative Center cards link to /business/creativecenter/topads/<id>; read what the card shows.
  function readCards() {
    const out = [];
    for (const a of document.querySelectorAll('a[href*="/topads/"]')) {
      const m = String(a.getAttribute('href')).match(/\/topads\/(\d{6,25})/);
      if (!m) continue;
      let card = a;
      for (let i = 0; i < 6 && card.parentElement; i++) {
        card = card.parentElement;
        if (/Likes/.test(card.textContent || '') && /Budget/.test(card.textContent || '')) break;
      }
      const info = X.parseTikTokCard(card.innerText || card.textContent || '', { country: region() });
      const img = card.querySelector('img');
      const labels = [...card.querySelectorAll('span,div')].map((x) => (x.children.length ? '' : (x.textContent || '').trim())).filter(Boolean);
      out.push(
        Object.assign(X.normalizeTikTokAd({ id: m[1], objective_key: labels[0] || '', industry_key: labels[1] || '', like: info.likes }, { country: region(), source: source() }), {
          ctrLabel: info.ctrLabel,
          budgetLevel: info.budgetLevel,
          imageUrl: img && /^https:/.test(img.src) ? img.src : '',
          sourceUrl: new URL(a.getAttribute('href'), location.href).href,
        })
      );
    }
    return out;
  }

  let box = null;
  function paint() {
    if (!box) return;
    const r = region();
    box.querySelector('.n').textContent = T('TikTok ads saved') + ': ' + saved;
    box.querySelector('.r').textContent = r ? T('Country') + ': ' + r : '';
  }

  async function init() {
    const s = await send({ type: 'settings:get' });
    lang = I ? I.resolve(s && s.settings && s.settings.language) : 'en';
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;bottom:16px;' + (lang === 'ar' ? 'left' : 'right') + ':16px;z-index:2147483646';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .b{font:13px system-ui,Arial;background:#0f172a;color:#fff;border-radius:12px;padding:10px 12px;box-shadow:0 6px 24px rgba(0,0,0,.3);min-width:210px}
      .t{font-weight:700;margin-bottom:4px}.r,.h{opacity:.75;font-size:12px}
      button{margin-top:8px;margin-inline-end:6px;background:#1e7d4f;color:#fff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}
      button.g{background:#334155}</style>
      <div class="b" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><div class="t">SoukScout</div><div class="n"></div><div class="r"></div>
      <div class="h">${T('Scroll the page yourself. SoukScout saves the ads TikTok shows you.')}</div>
      <button class="save">${T('Save visible ads')}</button><button class="g dash">${T('Open dashboard')}</button></div>`;
    root.querySelector('.save').addEventListener('click', () => store(readCards()));
    root.querySelector('.dash').addEventListener('click', () => send({ type: 'open:dashboard', hash: 'ads' }));
    box = root;
    document.documentElement.appendChild(host);
    paint();
    // cards that load later
    setInterval(() => {
      if (!document.hidden) store(readCards());
    }, 8000);
  }

  init();
})();
