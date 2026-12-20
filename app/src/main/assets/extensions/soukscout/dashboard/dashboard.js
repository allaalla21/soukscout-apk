/* SoukScout dashboard — used by the browser extension and by the Windows app */
(() => {
  'use strict';
  const api = globalThis.browser || globalThis.chrome;
  const C = globalThis.SSCore;
  const D = globalThis.SSDefaults;
  const P = globalThis.SSPrompts;
  const I = globalThis.SSI18n;
  const X = globalThis.SSExtras;
  const APP = globalThis.SSApp || null; // set when running inside the SoukScout desktop app
  let appInfo = null;

  const st = {
    tab: 'home',
    ads: [],
    watch: {},
    searches: [],
    settings: D.mergeSettings(null),
    f: { minDays: '', minDuplicates: '', minScore: '', keyword: '', exclude: '', advertiser: '', country: 'ALL', mediaType: 'all', activeOnly: false, savedOnly: false, hasPrice: false, startedAfter: '', startedBefore: '', sort: 'score', hideElectronics: true, tag: '', newDays: '', network: '' },
    preset: 'all',
    showFilters: false,
    view: localStore('ss-view') || 'grid',
    page: 0,
    selected: new Set(),
    drawerId: null,
    supKw: '',
    calcAd: null,
    calcInputs: {},
    chat: [],
    bridge: null,
    msg: '',
    alerts: [],
    alertF: 'all',
    removedCount: 0,
    tracking: null,
    calcWilaya: { pick: '', edit: false, rows: null },
    geo: { word: '', tr: null, busy: false },
    landing: { adId: '', page: null, busy: false, name: '', price: '', tab: 'ar' },
  };
  const lang = () => I.resolve(st.settings.language);
  const T = (x) => I.tr(x, lang());
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = (m) => api.runtime.sendMessage(m);
  const num = (n) => Number(n || 0).toLocaleString('en-US');

  function localStore(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {
      return null;
    }
  }

  // ------------------------------------------------------------ icons
  const ICONS = {
    home: '<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>',
    ads: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
    advertisers: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    products: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
    geo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 12h2M14 12h2M8 16h2M14 16h2"/>',
    ai: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6 6 2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    searches: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    connect: '<path d="M9 7V3M15 7V3"/><path d="M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    ext: '<path d="M14 3h7v7"/><path d="M10 14 21 3"/><path d="M21 14v7H3V3h7"/>',
    down: '<path d="M12 3v13"/><path d="m6 11 6 6 6-6"/><path d="M4 21h16"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    alerts: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    landing: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  };
  const icon = (n) => `<svg class="i" viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;

  const TABS = [
    ['home', 'Home'],
    ['ads', 'Ads'],
    ['board', 'Product board'],
    ['alerts', 'Tracking & alerts'],
    ['advertisers', 'Advertisers'],
    ['products', 'Same product'],
    ['geo', 'Other countries'],
    '-',
    ['calc', 'Profit calculator'],
    ['landing', 'Landing page'],
    ['ai', 'Ask AI'],
    ['searches', 'Saved searches'],
    '-',
    ['connect', 'Connect AI apps'],
    ['settings', 'Settings'],
  ];
  const STAGES = [
    ['idea', 'Ideas', '#8a94a6'],
    ['testing', 'Testing', '#e8890c'],
    ['winner', 'Winners', '#1e7d4f'],
    ['dropped', 'Dropped', '#b91c1c'],
  ];

  // ------------------------------------------------------------ data
  async function load() {
    if (APP && !appInfo) appInfo = await APP.getInfo();
    const [list, s] = await Promise.all([send({ type: 'ads:list' }), send({ type: 'settings:get' })]);
    st.ads = (list && list.ads) || [];
    st.watch = (list && list.watch) || {};
    st.searches = (list && list.searches) || [];
    st.alerts = (list && list.alerts) || [];
    st.removedCount = (list && list.removedCount) || 0;
    st.tracking = (list && list.tracking) || null;
    st.settings = D.mergeSettings(s && s.settings);
    if (st.settings.startWithWindows !== undefined) Object.assign(st.settings, { startWithWindows: s.settings.startWithWindows, keepInTray: s.settings.keepInTray });
    $('#totals').textContent = T(`${st.ads.length} ads · ${st.ads.filter((a) => a.saved).length} saved · ${Object.keys(st.watch).length} advertisers watched`);
    paintBell();
  }

  function unread() {
    return st.alerts.filter((a) => !a.read).length;
  }

  function paintBell() {
    const b = $('#bell');
    if (!b) return;
    const n = unread();
    b.innerHTML = icon('alerts') + (n ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : '');
    b.title = T('Tracking & alerts');
  }

  function electronicsWords() {
    return String(st.settings.electronicsWords || '').split(',').map((w) => w.trim()).filter(Boolean);
  }

  function filtered() {
    const f = Object.assign({}, st.f, { electronicsWords: electronicsWords() });
    return C.sortAds(C.filterAds(st.ads, f), st.f.sort);
  }

  const adById = (id) => st.ads.find((a) => a.id === id);

  // ------------------------------------------------------------ small parts
  function flash(m, undo) {
    const box = $('#toasts');
    if (!box) return;
    const t = document.createElement('div');
    t.className = 'toast';
    const span = document.createElement('span');
    span.textContent = T(m);
    t.appendChild(span);
    if (undo) {
      const b = document.createElement('button');
      b.className = 'undo';
      b.textContent = T('Undo');
      b.addEventListener('click', async () => {
        t.remove();
        await undo();
      });
      t.appendChild(b);
    }
    box.appendChild(t);
    setTimeout(() => t.remove(), undo ? 10000 : 4500);
  }

  // ------------------------------------------------------------ delete with undo
  /** Delete ads (and optionally watched advertisers / saved searches) and offer Undo for 10 seconds. */
  async function deleteWithUndo(ids, message, extra) {
    extra = extra || {};
    const set = new Set(ids.map(String));
    const backup = { ads: st.ads.filter((a) => set.has(String(a.id))).map((a) => JSON.parse(JSON.stringify(a))), watch: {}, searches: [] };
    if (set.size) await send({ type: 'ads:delete', ids: [...set] });
    st.ads = st.ads.filter((a) => !set.has(String(a.id)));
    set.forEach((id) => st.selected.delete(id));
    for (const k of extra.watchKeys || []) {
      if (!st.watch[k]) continue;
      backup.watch[k] = st.watch[k];
      const r = await send({ type: 'watch:set', key: k, on: false, advertiser: st.watch[k] });
      if (r && r.watch) st.watch = r.watch;
      else delete st.watch[k];
    }
    for (const sid of extra.searchIds || []) {
      const sr = st.searches.find((x) => x.id === sid);
      if (!sr) continue;
      backup.searches.push(sr);
      await send({ type: 'search:delete', id: sid });
      st.searches = st.searches.filter((x) => x.id !== sid);
    }
    if (st.drawerId && set.has(String(st.drawerId))) closeDrawer();
    st.removedCount += set.size;
    render();
    flash(message, async () => {
      await send({ type: 'ads:restore', data: backup });
      await load();
      render();
      flash('Brought back.');
    });
  }

  /** Undo for a full clean-up: the background already deleted and gave us the backup. */
  function undoBackup(message, backup) {
    flash(message, async () => {
      await send({ type: 'ads:restore', data: backup });
      await load();
      render();
      flash('Brought back.');
    });
  }

  function countrySelect(id, val, withAll, dataF) {
    return `<select id="${id}" ${dataF ? `data-f="${dataF}"` : ''}>${C.COUNTRIES.filter(([c]) => withAll || c !== 'ALL')
      .map(([c, n]) => `<option value="${c}" ${c === val ? 'selected' : ''}>${esc(n)} (${c})</option>`)
      .join('')}</select>`;
  }

  function scoreChip(a) {
    return `<span class="sc ${esc(a.scoreLabel || C.scoreLabel(a.score || 0))}">${esc(a.score || 0)}</span>`;
  }

  function adCard(a) {
    const sel = st.selected.has(a.id);
    return `<div class="adcard ${sel ? 'sel' : ''}" data-open="${esc(a.id)}">
      <div class="media" ${a.imageUrl ? `style="background-image:url('${esc(a.imageUrl).replace(/'/g, '%27')}')"` : ''}>${a.imageUrl ? '' : icon('ads')}
        ${scoreChip(a)}${a.mediaType === 'video' ? '<span class="vid">▶ video</span>' : ''}
        <input type="checkbox" class="pick" data-sel="${esc(a.id)}" ${sel ? 'checked' : ''} title="Select">
      </div>
      <div class="body">
        <div class="adv" data-raw title="${esc(a.pageName)}">${esc(a.pageName || '—')}</div>
        <div class="txt" data-raw>${esc((a.title ? a.title + ' — ' : '') + (a.text || ''))}</div>
        <div class="chips">${netChips(a)}${a.price ? `<span class="chip">${esc(a.price.amount)} ${esc(a.price.currency)}</span>` : ''}${a.country ? `<span class="chip">${esc(a.country)}</span>` : ''}</div>
        <div class="foot"><button class="star ${a.saved ? 'on' : ''}" data-a="save" data-id="${esc(a.id)}" title="Save">${a.saved ? '★' : '☆'}</button>
          ${a.stage ? `<span class="chip">${esc(stageName(a.stage))}</span>` : ''}${a.isActive ? '' : '<span class="chip">stopped</span>'}
          <span class="spacer"></span><span class="muted small">${esc(a.startDate || '')}</span><button class="icon-btn" data-a="del" data-id="${esc(a.id)}" title="Delete">${icon('trash')}</button></div>
      </div></div>`;
  }

  function netChips(a) {
    if (a.network === 'tiktok') {
      return `<span class="chip tt">TikTok</span>${a.likes ? `<span class="chip">${num(a.likes)} likes</span>` : ''}${a.ctrLabel ? `<span class="chip" data-raw>${esc(a.ctrLabel)}</span>` : ''}${a.budgetLevel ? `<span class="chip">${esc(a.budgetLevel)} budget</span>` : ''}${a.daysRunning ? `<span class="chip">${esc(a.daysRunning)} days</span>` : ''}`;
    }
    return `<span class="chip">${esc(a.daysRunning)} days</span><span class="chip">${esc(a.duplicates)}× creative</span>`;
  }

  function stageName(s) {
    const x = STAGES.find((z) => z[0] === s);
    return x ? x[1] : s;
  }

  function empty(title, text, button) {
    return `<div class="card empty"><div class="ico">🔎</div><b>${esc(title)}</b><div>${esc(text)}</div>${button ? `<div style="margin-top:14px">${button}</div>` : ''}</div>`;
  }

  // ------------------------------------------------------------ views
  function viewHome() {
    const ads = C.filterAds(st.ads, { hideElectronics: st.f.hideElectronics, electronicsWords: electronicsWords() });
    const winning = ads.filter((a) => (a.score || 0) >= 70);
    const onBoard = st.ads.filter((a) => a.stage);
    const advertisers = C.advertiserSummary(st.ads);
    const byCountry = {};
    for (const a of st.ads) byCountry[a.country || '?'] = (byCountry[a.country || '?'] || 0) + 1;
    const countries = Object.entries(byCountry).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxC = Math.max(1, ...countries.map((c) => c[1]));
    const spread = [
      ['w', 'Winning', ads.filter((a) => a.scoreLabel === 'winning').length],
      ['p', 'Promising', ads.filter((a) => a.scoreLabel === 'promising').length],
      ['te', 'Testing', ads.filter((a) => a.scoreLabel === 'testing').length],
      ['', 'New', ads.filter((a) => a.scoreLabel === 'new').length],
    ];
    const maxS = Math.max(1, ...spread.map((s) => s[2]));
    const b = st.bridge || {};
    const connected = !!b.ok;
    const top = C.sortAds(ads, 'score').slice(0, 8);
    const kpi = (k, v, sub, hl) => `<div class="kpi ${hl ? 'hl' : ''}"><div class="k">${k}</div><b>${v}</b>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
    if (!st.ads.length) {
      return `<div class="page-head"><div><h2>Welcome to SoukScout</h2><div class="muted">Find products that already sell, before you import.</div></div></div>
        <div class="grid2">
          <div class="card"><h3>Get started in 4 steps</h3><ol class="steps">
            <li class="${APP ? '' : 'done'}">Install the SoukScout browser extension in Chrome, Edge or Firefox.</li>
            <li>Open the Meta Ad Library and search a product word.</li>
            <li>Click "Auto-scroll & collect" in the SoukScout panel. Ads appear here.</li>
            <li>Save the best ones, put them on the product board, and check the profit.</li>
          </ol>
          <div class="row" style="margin-top:14px"><button class="b p" data-a="openLib">${icon('ext')}<span>Open Ad Library</span></button>${APP ? '<button class="b" data-tab-go="searches">Collect with the browser extension</button>' : ''}</div></div>
          <div class="card"><h3>What makes a winning ad?</h3><div class="bars">
            <div class="bar"><span>Days running</span><div class="t"><i style="width:90%"></i></div><b>45</b></div>
            <div class="bar"><span>Same creative</span><div class="t"><i style="width:70%"></i></div><b>35</b></div>
            <div class="bar"><span>Still active</span><div class="t"><i style="width:20%"></i></div><b>10</b></div>
            <div class="bar"><span>Platforms</span><div class="t"><i style="width:10%"></i></div><b>5</b></div>
            <div class="bar"><span>Advertiser size</span><div class="t"><i style="width:10%"></i></div><b>5</b></div>
          </div><div class="muted" style="margin-top:10px">An ad that runs for months and uses the same creative many times usually makes money. Score 70+ is winning.</div></div>
        </div>`;
    }
    return `<div class="kpis">
        ${kpi('Ads collected', num(st.ads.length), num(st.ads.filter((a) => a.isActive).length) + ' active')}
        ${kpi('Winning ads', num(winning.length), 'score 70+', true)}
        ${kpi('Saved', num(st.ads.filter((a) => a.saved).length))}
        ${kpi('On product board', num(onBoard.length), num(onBoard.filter((a) => a.stage === 'winner').length) + ' winners')}
        ${kpi('Advertisers', num(advertisers.length), num(Object.keys(st.watch).length) + ' watched')}
        ${kpi('Countries', num(Object.keys(byCountry).length))}
      </div>
      <div class="page-head"><div><h2>Top winning products now</h2><div class="muted">Best score first. Electronics hidden.</div></div><button class="b" data-a="presetGo" data-p="winning">See all winning ads</button></div>
      <div class="adgrid" style="margin-bottom:18px">${top.map(adCard).join('')}</div>
      <div class="grid3">
        <div class="card"><h3>Ads by country</h3><div class="hbars">${countries.map(([c, n]) => `<div class="hbar"><span>${esc(c)}</span><div class="t"><i style="width:${Math.round((n / maxC) * 100)}%"></i></div><b>${num(n)}</b></div>`).join('')}</div></div>
        <div class="card"><h3>Score spread</h3><div class="hbars">${spread.map(([cls, n, v]) => `<div class="hbar ${cls}"><span>${n}</span><div class="t"><i style="width:${Math.round((v / maxS) * 100)}%"></i></div><b>${num(v)}</b></div>`).join('')}</div></div>
        <div class="card"><h3>Connection</h3>
          <div style="margin-bottom:8px">${connected ? '<span class="ok-dot"></span>' : '<span class="bad-dot"></span>'}${APP ? (connected ? 'Browser extension connected.' : 'Browser extension not connected.') : connected ? 'MCP server connected.' : 'MCP server not running.'}</div>
          <div class="muted">${b.lastSync ? T('Last sync') + ': ' + esc(new Date(b.lastSync).toLocaleString()) : ''}</div>
          <div class="row" style="margin-top:12px"><button class="b s" data-tab-go="connect">Connect AI apps</button><button class="b s" data-tab-go="board">Product board</button></div></div>
      </div>`;
  }

  const PRESETS = [
    ['all', 'All'],
    ['winning', 'Winning'],
    ['scaling', 'Scaling'],
    ['long', 'Long running'],
    ['fresh', 'New this week'],
    ['saved', 'Saved'],
    ['price', 'Has price'],
  ];

  function applyPreset(p) {
    st.preset = p;
    Object.assign(st.f, { minScore: '', minDuplicates: '', minDays: '', savedOnly: false, hasPrice: false, newDays: '', activeOnly: false });
    if (p === 'winning') st.f.minScore = 70;
    if (p === 'scaling') Object.assign(st.f, { minDuplicates: 5, activeOnly: true });
    if (p === 'long') st.f.minDays = 30;
    if (p === 'fresh') st.f.newDays = 7;
    if (p === 'saved') st.f.savedOnly = true;
    if (p === 'price') st.f.hasPrice = true;
    st.page = 0;
  }

  function viewAds() {
    const f = st.f;
    const list = filtered();
    const per = st.view === 'grid' ? 60 : 100;
    const pages = Math.max(1, Math.ceil(list.length / per));
    st.page = Math.min(st.page, pages - 1);
    const slice = list.slice(st.page * per, st.page * per + per);
    const tags = [...new Set(st.ads.flatMap((a) => a.tags || []))].slice(0, 30);
    const body = !list.length
      ? empty(st.ads.length ? 'No ads match these filters' : 'No ads yet', st.ads.length ? 'Try another preset or reset the filters.' : 'Open the Meta Ad Library, search a product, and SoukScout saves what it sees.', st.ads.length ? '<button class="b" data-a="resetF">Reset filters</button>' : '<button class="b p" data-a="openLib">Open Ad Library</button>')
      : st.view === 'grid'
        ? `<div class="adgrid">${slice.map(adCard).join('')}</div>`
        : `<table><thead><tr><th><input type="checkbox" data-a="selAll"></th><th></th><th>Score</th><th>Days</th><th>Same creative</th><th>Country</th><th>Advertiser & text</th><th>Price</th><th></th></tr></thead><tbody>${slice
            .map(
              (a) => `<tr class="click" data-open="${esc(a.id)}"><td><input type="checkbox" data-sel="${esc(a.id)}" ${st.selected.has(a.id) ? 'checked' : ''}></td>
              <td>${a.imageUrl ? `<img class="th" src="${esc(a.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</td>
              <td>${scoreChip(a)}</td><td>${esc(a.daysRunning)}</td><td>${esc(a.duplicates)}</td><td>${esc(a.country)}</td>
              <td><b data-raw>${esc(a.pageName)}</b><div class="txt" data-raw>${esc((a.title ? a.title + ' — ' : '') + (a.text || ''))}</div></td>
              <td>${a.price ? esc(a.price.amount + ' ' + a.price.currency) : ''}</td>
              <td><div class="row" style="flex-wrap:nowrap"><button class="star ${a.saved ? 'on' : ''}" data-a="save" data-id="${esc(a.id)}">${a.saved ? '★' : '☆'}</button><button class="icon-btn" data-a="del" data-id="${esc(a.id)}" title="Delete">${icon('trash')}</button></div></td></tr>`
            )
            .join('')}</tbody></table>`;
    return `<div class="page-head"><div><h2>Ads</h2><div class="muted">${num(list.length)} ads match</div></div>
        <div class="row">
          <select data-f="sort" title="Sort by">${[['score', 'Winning score'], ['days', 'Days running'], ['duplicates', 'Same creative'], ['newest', 'Newest'], ['oldest', 'Oldest'], ['lastSeen', 'Last seen']].map(([v, n]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <button class="b ${st.showFilters ? 'on' : ''}" data-a="toggleF">${icon('filter')}<span>Filters</span></button>
          <div class="seg"><button class="${st.view === 'grid' ? 'on' : ''}" data-a="viewGrid" title="Cards">${icon('grid')}</button><button class="${st.view === 'table' ? 'on' : ''}" data-a="viewTable" title="Table">${icon('list')}</button></div>
          <button class="b" data-a="exportcsv">${icon('down')}<span>CSV</span></button><button class="b" data-a="exportjson">${icon('down')}<span>JSON</span></button>
        </div></div>
      <div class="row" style="margin-bottom:12px">${PRESETS.map(([k, n]) => `<span class="chip btn ${st.preset === k ? 'on' : ''}" data-a="preset" data-p="${k}">${n}</span>`).join('')}
        ${st.ads.some((x) => x.network === 'tiktok') ? `<span class="muted small" style="margin-inline-start:8px">Source:</span>${[['', 'All'], ['meta', 'Meta'], ['tiktok', 'TikTok']].map(([k, n]) => `<span class="chip btn ${(f.network || '') === k ? 'on' : ''}" data-a="netF" data-n="${k}">${n}</span>`).join('')}` : ''}
        ${tags.length ? `<span class="muted small" style="margin-inline-start:8px">Tags:</span>${tags.map((t) => `<span class="chip btn ${f.tag === t ? 'on' : ''}" data-a="tagF" data-t="${esc(t)}" data-raw>#${esc(t)}</span>`).join('')}` : ''}</div>
      ${st.showFilters ? `<div class="card"><div class="filters">
          <label>Min days<input type="number" data-f="minDays" value="${esc(f.minDays)}"></label>
          <label>Min same creative<input type="number" data-f="minDuplicates" value="${esc(f.minDuplicates)}"></label>
          <label>Min score<input type="number" data-f="minScore" value="${esc(f.minScore)}"></label>
          <label>Hide words<input data-f="exclude" value="${esc(f.exclude)}"></label>
          <label>Advertiser<input data-f="advertiser" value="${esc(f.advertiser)}"></label>
          <label>Country${countrySelect('f-country', f.country, true, 'country')}</label>
          <label>Media<select data-f="mediaType">${['all', 'video', 'image', 'carousel'].map((m) => `<option value="${m}" ${f.mediaType === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
          <label>Started after<input type="date" data-f="startedAfter" value="${esc(f.startedAfter)}"></label>
          <label>Started before<input type="date" data-f="startedBefore" value="${esc(f.startedBefore)}"></label>
        </div>
        <div class="row" style="margin-top:10px">
          <label class="ck"><input type="checkbox" data-f="activeOnly" ${f.activeOnly ? 'checked' : ''}>Active only</label>
          <label class="ck"><input type="checkbox" data-f="savedOnly" ${f.savedOnly ? 'checked' : ''}>Saved only</label>
          <label class="ck"><input type="checkbox" data-f="hasPrice" ${f.hasPrice ? 'checked' : ''}>Has price</label>
          <label class="ck"><input type="checkbox" data-f="hideElectronics" ${f.hideElectronics ? 'checked' : ''}>No electronics / battery</label>
          <span class="spacer"></span><button class="b s" data-a="resetF">Reset filters</button></div></div>` : ''}
      ${st.selected.size ? `<div class="bulk"><b>${st.selected.size} selected</b><span class="spacer"></span><button class="b s" data-a="bulkBoard">Add to board</button><button class="b s" data-a="bulkSave">Save</button><button class="b s" data-a="aiSel">Ask AI</button><button class="b s" data-a="exportcsv">Export CSV</button><button class="b s danger" data-a="delSel">${icon('trash')}<span>Delete</span></button><button class="b s" data-a="clearSel">Clear</button></div>` : ''}
      ${body}
      ${pages > 1 ? `<div class="pager"><button class="b s" data-a="prev">‹ Prev</button><span>Page ${st.page + 1} of ${pages}</span><button class="b s" data-a="next">Next ›</button></div>` : ''}`;
  }

  function viewBoard() {
    const onBoard = st.ads.filter((a) => a.stage);
    const candidates = C.sortAds(st.ads.filter((a) => a.saved && !a.stage), 'score').slice(0, 12);
    const cols = STAGES.map(([k, n, color]) => {
      const items = C.sortAds(onBoard.filter((a) => a.stage === k), 'score');
      return `<div class="col" data-col="${k}"><h4><span class="dot" style="background:${color}"></span>${n}<span class="spacer"></span><span class="chip">${items.length}</span>${items.length ? `<button class="icon-btn" data-a="colClear" data-col="${k}" title="${k === 'dropped' ? 'Delete all in this column' : 'Take all off the board'}">${icon(k === 'dropped' ? 'trash' : 'close')}</button>` : ''}</h4>
        ${items.map((a) => `<div class="bcard" draggable="true" data-drag="${esc(a.id)}" data-open="${esc(a.id)}">${a.imageUrl ? `<img src="${esc(a.imageUrl)}" alt="" referrerpolicy="no-referrer">` : '<img alt="">'}<div style="min-width:0;flex:1"><div class="adv" data-raw>${esc(a.pageName)}</div><div class="txt" data-raw>${esc(a.note || a.title || a.text || '')}</div><div class="chips" style="margin-top:4px">${scoreChip(a)}<span class="chip">${esc(a.daysRunning)} days</span></div></div>
          <div class="bacts"><button class="icon-btn" data-a="unboard" data-id="${esc(a.id)}" title="Take off the board">${icon('close')}</button><button class="icon-btn" data-a="del" data-id="${esc(a.id)}" title="Delete">${icon('trash')}</button></div></div>`).join('') || '<div class="muted small" style="padding:8px">Drag products here.</div>'}</div>`;
    }).join('');
    return `<div class="page-head"><div><h2>Product board</h2><div class="muted">Follow each product from idea to winner. Drag the cards between columns, or open an ad and choose its column.</div></div></div>
      <div class="board">${cols}</div>
      ${candidates.length ? `<div class="card" style="margin-top:16px"><h3>Saved ads not on the board yet</h3><div class="adgrid">${candidates.map((a) => adCard(a).replace('<div class="foot">', `<div class="foot"><button class="b s" data-a="boardAdd" data-id="${esc(a.id)}">Add to ideas</button>`)).join('')}</div></div>` : ''}`;
  }

  function viewAdvertisers() {
    const q = String(st.f.keyword || '').toLowerCase();
    const list = C.advertiserSummary(st.ads).filter((r) => !q || String(r.pageName || '').toLowerCase().includes(q) || r.domains.join(' ').includes(q));
    const rows = list
      .slice(0, 300)
      .map((r) => {
        const k = r.pageId || r.pageName;
        const w = st.watch[k];
        return `<tr data-adv="${esc(k)}"><td><b data-raw>${esc(r.pageName || r.pageId)}</b><div class="muted small" data-raw>${esc(r.domains.slice(0, 3).join(', '))}</div>${w && w.note ? `<div class="muted small" data-raw>📝 ${esc(w.note)}</div>` : ''}</td>
        <td>${r.ads}</td><td>${r.activeAds}</td><td>${r.maxDays}</td><td>${r.avgDays}</td><td><span class="sc ${C.scoreLabel(r.bestScore)}">${r.bestScore}</span></td><td>${esc(r.countries.join(' '))}</td>
        <td><div class="row"><button class="b s ${w ? 'on' : ''}" data-a="watch">${w ? '👁 Watching' : 'Watch'}</button><button class="b s" data-a="advfilter">Show ads</button><button class="b s" data-a="advlib">All their ads</button>${w ? '<button class="b s" data-a="wnote">Note</button>' : ''}<button class="icon-btn" data-a="advdel" title="Delete this advertiser and all its ads">${icon('trash')}</button></div></td></tr>`;
      })
      .join('');
    return `<div class="page-head"><div><h2>Advertisers</h2><div class="muted">Big sellers have many active ads and some ads that run for months. Click "All their ads" to see every ad they run in the Ad Library.</div></div></div>
      ${list.length ? `<table><thead><tr><th>Advertiser</th><th>Ads seen</th><th>Active</th><th>Longest (days)</th><th>Average days</th><th>Best score</th><th>Countries</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : empty('No data yet.', 'Collect ads first.')}`;
  }

  function viewProducts() {
    const list = C.productClusters(C.filterAds(st.ads, { hideElectronics: st.f.hideElectronics, electronicsWords: electronicsWords() }), 2);
    return `<div class="page-head"><div><h2>Same product, many sellers</h2><div class="muted">When several advertisers sell the same thing for a long time, the product sells. Many sellers can also mean strong competition.</div></div></div>
      ${list.length ? `<div class="adgrid">${list.slice(0, 120).map((c) => `<div class="adcard" data-cluster="${esc(c.ids.join(','))}"><div class="media" ${c.imageUrl ? `style="background-image:url('${esc(c.imageUrl).replace(/'/g, '%27')}')"` : ''}><span class="sc ${C.scoreLabel(c.bestScore)}">${c.bestScore}</span></div>
        <div class="body"><div class="adv" data-raw>${esc(c.label)}</div><div class="chips"><span class="chip">${c.advertisers} sellers</span><span class="chip">${c.ads} ads</span><span class="chip">${c.maxDays} days</span>${c.countries.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>
        <div class="foot"><span class="muted small">${esc(c.type)}</span><span class="spacer"></span><button class="b s" data-a="clusterShow">Show ads</button><button class="icon-btn" data-a="clusterDel" title="Delete these ads">${icon('trash')}</button></div></div></div>`).join('')}</div>` : empty('Not enough data yet.', 'Collect more ads first.')}`;
  }

  function viewGeo() {
    const home = st.settings.homeCountry;
    const gaps = C.geoGaps(C.filterAds(st.ads, { hideElectronics: st.f.hideElectronics, electronicsWords: electronicsWords() }), home, 50).slice(0, 120);
    return `<div class="page-head"><div><h2>Winning in other countries, not seen in ${esc(home)} yet</h2><div class="muted">Find products that already win in France or the Gulf, then check if anyone sells them at home.</div></div></div>
      ${geoHelper(home)}
      <div class="card row"><span>Collect ads in another country:</span><input id="geo-q" placeholder="Product word" style="max-width:240px">${countrySelect('geo-c', 'FR', false)}<button class="b p" data-a="geoGo">Open Ad Library</button>${APP ? '<button class="b" data-a="geoCollect">Collect with the browser extension</button>' : ''}</div>
      ${gaps.length ? `<div class="adgrid">${gaps.map(adCard).join('')}</div>` : empty('No gaps found yet', 'Collect some ads in other countries first (score 50+).')}`;
  }

  const VERDICT = { open: 'Open: no seller seen in your data yet', some: 'Some competition: 1 to 3 sellers', crowded: 'Crowded: 4 or more sellers' };

  function geoHelper(home) {
    const g = st.geo;
    const tr = g.tr;
    const words = tr ? [['ar', 'Arabic word', tr.ar], ['fr', 'French word', tr.fr], ['darija', 'Darija word', tr.darija], ['en', 'English word', tr.en]].filter((x) => x[2]) : [];
    const mc = tr ? X.marketCheck(st.ads, words.map((x) => x[2]), home) : null;
    return `<div class="card"><h3>Check a product for ${esc(home)}</h3>
      <div class="row"><input id="geo-word" data-raw value="${esc(g.word)}" placeholder="Product word in any language, e.g. kitchen organizer" style="flex:1;min-width:220px">
        <button class="b p" data-a="geoTr" ${g.busy ? 'disabled' : ''}>${g.busy ? 'Translating…' : 'Translate with AI'}</button><button class="b" data-a="geoNoAi">Use my word only</button></div>
      ${tr ? `<table style="margin-top:12px"><tbody>${words.map(([k, n, w]) => `<tr data-w="${esc(w)}"><td class="muted">${n}</td><td><input class="tiny wide" data-raw data-gw="${k}" value="${esc(w)}"></td><td>${num(X.marketCheck(st.ads, [w], home).advertisers)} sellers</td><td><div class="row"><button class="b s" data-a="geoOpen">Open ${esc(home)} search</button>${APP ? '<button class="b s" data-a="geoCollectW">Collect</button>' : ''}</div></td></tr>`).join('')}</tbody></table>
        <div class="verdict-line ${mc.verdict}"><b>${VERDICT[mc.verdict]}</b> · ${num(mc.ads)} ads · ${num(mc.active)} active · longest ${num(mc.maxDays)} days</div>
        ${mc.topAdvertisers.length ? `<div class="muted small" data-raw>${mc.topAdvertisers.map((x) => esc(x.pageName) + ' (' + x.ads + ')').join(' · ')}</div>` : ''}
        <div class="muted small" style="margin-top:6px">This only counts ads SoukScout has collected. Open or collect each search first for a fair answer.</div>${mc.ads ? '<button class="b s" style="margin-top:8px" data-a="geoShow">Show these ads</button>' : ''}` : ''}</div>`;
  }

  function calcInputs() {
    return Object.assign({}, C.CALC_DEFAULTS, st.settings.calc || {}, st.calcInputs || {});
  }

  function viewCalc() {
    const p = calcInputs();
    const r = C.computeLandedCost(p);
    const ad = st.calcAd;
    const field = (k, label, step, help) => `<label>${label}<input type="number" step="${step || 'any'}" data-c="${k}" value="${esc(p[k])}">${help ? `<span class="muted small">${help}</span>` : ''}</label>`;
    const pct = (k, label, help) => `<label>${label}<input type="number" step="1" min="0" max="100" data-cp="${k}" value="${esc(Math.round(p[k] * 100))}"><span class="muted small">${help}</span></label>`;
    const verdictText = { good: 'Good margin', ok: 'OK margin', thin: 'Thin margin, be careful', loss: 'You lose money' }[r.verdict];
    const pickable = C.sortAds(st.ads.filter((a) => a.saved || a.stage), 'score').slice(0, 100);
    return `<div class="page-head"><div><h2>Profit calculator (cash on delivery)</h2><div class="muted">These are estimates. Change the confirm and delivery rates to your real numbers from past orders.</div></div>
        <div class="row"><select id="calc-pick" data-raw style="max-width:300px"><option value="">${esc(T('— Pick a saved product —'))}</option>${pickable.map((a) => `<option value="${esc(a.id)}" ${ad && ad.id === a.id ? 'selected' : ''}>${esc((a.pageName || '') + ': ' + (a.title || a.text || '').slice(0, 50))}</option>`).join('')}</select></div></div>
      ${ad ? `<div class="card row">${ad.imageUrl ? `<img src="${esc(ad.imageUrl)}" width="56" height="56" style="object-fit:cover;border-radius:10px" referrerpolicy="no-referrer">` : ''}<div style="flex:1"><b data-raw>${esc(ad.pageName)}</b><div class="muted small" data-raw>${esc((ad.title || ad.text || '').slice(0, 160))}</div></div>${ad.price ? `<span class="chip">${esc(ad.price.amount)} ${esc(ad.price.currency)}</span>` : ''}</div>` : ''}
      <div class="grid2">
        <div>
          <div class="card"><h3>Product and shipping</h3><div class="filters">
            ${field('unitPrice', 'Price at supplier', '0.01')}
            <label>Currency<select data-c="unitCurrency">${['CNY', 'USD', 'DZD'].map((c) => `<option ${p.unitCurrency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
            ${field('weightKg', 'Weight per piece (kg)', '0.01', 'with packaging')}
            ${field('shippingPerKgDzd', 'Shipping per kg (DZD)', '1')}
            ${field('usdToDzd', '1 USD in DZD', '0.1')}
            ${field('cnyToDzd', '1 CNY in DZD', '0.1')}
            ${field('extraPerUnitDzd', 'Other cost per piece (DZD)', '1', 'packaging, customs…')}
          </div></div>
          <div class="card"><h3>Selling and ads</h3><div class="filters">
            ${field('sellPriceDzd', 'Selling price (DZD)', '1')}
            ${field('deliveryCostDzd', 'Delivery you pay per order (DZD)', '1', '0 if the customer pays')}
            ${field('returnCostDzd', 'Cost of a refused order (DZD)', '1')}
            ${field('costPerLeadUsd', 'Ad cost per order request (USD)', '0.01')}
            ${pct('confirmRate', 'Confirmed on phone (%)', 'example, use your real number')}
            ${pct('deliveryRate', 'Delivered and paid (%)', 'example, use your real number')}
            ${field('budgetUsd', 'Ad budget (USD)', '1')}
          </div></div>
        </div>
        <div>
          ${!p.unitPrice || !p.sellPriceDzd ? '<div class="card verdict"><div><div class="n">—</div><div class="muted">Enter the supplier price and your selling price to see your profit.</div></div></div>' : `<div class="card verdict ${r.verdict}"><div><div class="muted">${verdictText}</div><div class="n ${r.verdict}">${num(r.netProfitPerDeliveredDzd)} DZD</div><div class="muted">profit per delivered order (${r.netMarginPercent}%)</div></div></div>`}
          <div class="kpis">
            <div class="kpi"><div class="k">Landed cost per piece</div><b>${num(r.landedCostDzd)} DZD</b><div class="sub">product ${num(r.unitCostDzd)} + shipping ${num(r.shippingPerUnitDzd)}</div></div>
            <div class="kpi"><div class="k">Profit before ads</div><b>${num(r.grossProfitPerDeliveredDzd)} DZD</b></div>
            <div class="kpi"><div class="k">Ad cost per delivered order</div><b>${num(r.adCostPerDeliveredDzd)} DZD</b></div>
            <div class="kpi hl"><div class="k">Max ad cost per order request</div><b>${r.breakEvenCostPerLeadUsd} USD</b><div class="sub">above this you lose money</div></div>
            <div class="kpi"><div class="k">Price ÷ landed cost</div><b>×${r.priceToLandedRatio}</b><div class="sub">aim for ×2.5 or more</div></div>
          </div>
          <div class="card"><h3>With a ${r.budget.budgetUsd} USD ad budget</h3><div class="facts">
            <div><span>Order requests</span><b>${num(r.budget.leads)}</b></div>
            <div><span>Confirmed</span><b>${num(r.budget.confirmedOrders)}</b></div>
            <div><span>Delivered</span><b>${num(r.budget.deliveredOrders)}</b></div>
            <div><span>Stock to import</span><b>${num(r.budget.stockToImport)} pcs</b></div>
            <div><span>Stock cost</span><b>${num(r.budget.stockCostDzd)} DZD</b></div>
            <div><span>Total profit</span><b class="${r.verdict}">${num(r.budget.totalProfitDzd)} DZD</b></div>
          </div></div>
          <div class="row"><button class="b" data-a="calcDefault">Save these numbers as my defaults</button>${ad ? '<button class="b" data-a="calcNote">Save result in the ad note</button>' : ''}${ad ? '<button class="b" data-a="calcLanding">Make a landing page</button>' : ''}<button class="b ghost" data-a="calcReset">Reset</button></div>
        </div>
      </div>
      ${wilayaCard(p)}`;
  }

  function deliverySettings() {
    const d = Object.assign({ mode: 'home', customerPays: false, rows: {} }, st.settings.delivery || {});
    if (st.calcWilaya.rows) d.rows = st.calcWilaya.rows;
    return d;
  }

  function wilayaCard(p) {
    const del = deliverySettings();
    const ready = p.unitPrice && p.sellPriceDzd;
    const r = X.profitByWilaya(p, del);
    const ar = lang() === 'ar';
    const name = (x) => (ar ? x.ar : x.fr);
    const custom = st.settings.delivery && st.settings.delivery.rows && Object.keys(st.settings.delivery.rows).length;
    const pick = st.calcWilaya.pick ? r.rows.find((x) => String(x.code) === String(st.calcWilaya.pick)) : null;
    const head = `<div class="row"><h3 style="margin:0">Delivery by wilaya</h3><span class="spacer"></span>
        <label class="inline">Delivery<select id="w-mode"><option value="home" ${del.mode !== 'desk' ? 'selected' : ''}>To the home</option><option value="desk" ${del.mode === 'desk' ? 'selected' : ''}>To the office (stop desk)</option></select></label>
        <label class="ck"><input type="checkbox" id="w-cust" ${del.customerPays ? 'checked' : ''}>The customer pays delivery</label>
        <select id="w-pick" data-raw><option value="">${esc(T('All wilayas (average)'))}</option>${X.WILAYAS.map(([c, fr, a]) => `<option value="${c}" ${String(st.calcWilaya.pick) === String(c) ? 'selected' : ''}>${String(c).padStart(2, '0')} ${esc(ar ? a : fr)}</option>`).join('')}</select>
        <button class="b s" data-a="wEdit">${st.calcWilaya.edit ? 'Close the price table' : 'Edit prices and rates'}</button></div>
      <div class="${custom ? 'muted' : 'msg'} small" style="margin-top:8px">${custom ? 'Using your own wilaya prices.' : 'The prices and rates in this table are examples, not a delivery company\'s prices. Put in your carrier\'s price list and your real rates.'}</div>`;
    if (st.calcWilaya.edit) {
      const rows = X.wilayaRows(del);
      const cell = (code, k, v) => `<td><input type="number" class="tiny" data-w="${code}:${k}" value="${esc(v)}"></td>`;
      return `<div class="card">${head}
        <div class="row" style="margin:10px 0"><button class="b p" data-a="wSave">Save wilaya prices</button><button class="b ghost" data-a="wReset">Back to the examples</button></div>
        <div class="tablewrap"><table class="wtable"><thead><tr><th>Wilaya</th><th>Home (DZD)</th><th>Office (DZD)</th><th>Return (DZD)</th><th>Confirmed %</th><th>Delivered %</th><th>Order share</th></tr></thead><tbody>
        ${X.WILAYAS.map(([c, fr, a]) => { const w = rows[c]; return `<tr><td>${String(c).padStart(2, '0')} <span data-raw>${esc(ar ? a : fr)}</span></td>${cell(c, 'home', w.home)}${cell(c, 'desk', w.desk)}${cell(c, 'ret', w.ret)}${cell(c, 'confirm', w.confirm)}${cell(c, 'deliver', w.deliver)}${cell(c, 'share', w.share)}</tr>`; }).join('')}
        </tbody></table></div></div>`;
    }
    if (!ready) return `<div class="card">${head}<div class="muted" style="margin-top:10px">Enter the supplier price and your selling price above to see the profit in each wilaya.</div></div>`;
    const top = pick
      ? `<div class="kpis" style="margin-top:12px"><div class="kpi ${pick.net > 0 ? 'hl' : ''}"><div class="k" data-raw>${esc(name(pick))}</div><b class="${pick.verdict}">${num(pick.net)} DZD</b><div class="sub">profit per delivered order</div></div><div class="kpi"><div class="k">Delivery fee</div><b>${num(pick.fee)} DZD</b></div><div class="kpi"><div class="k">Confirmed / delivered</div><b>${pick.confirm}% / ${pick.deliver}%</b></div><div class="kpi"><div class="k">Max ad cost per order request</div><b>${pick.maxCpl} USD</b></div></div>`
      : `<div class="kpis" style="margin-top:12px"><div class="kpi hl"><div class="k">Average profit per delivered order</div><b class="${r.averageNet > 0 ? 'good' : 'loss'}">${num(r.averageNet)} DZD</b><div class="sub">weighted by your order share</div></div><div class="kpi"><div class="k">Orders that end paid</div><b>${r.averageSuccess}%</b></div><div class="kpi"><div class="k">Wilayas where you lose money</div><b class="${r.losing.length ? 'loss' : 'good'}">${r.losing.length}</b></div></div>`;
    const list = r.rows.map((x) => `<tr class="${x.net <= 0 ? 'lossrow' : ''}"><td>${String(x.code).padStart(2, '0')} <span data-raw>${esc(name(x))}</span></td><td>${num(x.fee)}</td><td>${x.confirm}% / ${x.deliver}%</td><td><b class="${x.verdict}">${num(x.net)}</b></td><td>${x.margin}%</td></tr>`).join('');
    return `<div class="card">${head}${top}
      <details style="margin-top:10px"><summary>Profit in each wilaya</summary><div class="tablewrap"><table><thead><tr><th>Wilaya</th><th>Delivery fee</th><th>Confirmed / delivered</th><th>Profit per order (DZD)</th><th>Margin</th></tr></thead><tbody>${list}</tbody></table></div></details>
      ${r.losing.length ? `<div class="muted small" style="margin-top:8px">Think about not selling to the red wilayas, asking for a higher price there, or office delivery only.</div>` : ''}</div>`;
  }

  function viewAi() {
    const ai = st.settings.ai || {};
    const ready = ai.baseUrl && ai.model && (ai.apiKey || /localhost|127\.0\.0\.1/.test(ai.baseUrl));
    const chat = st.chat.map((m) => `<div class="bubble ${m.role === 'user' ? 'me' : ''}" data-raw>${esc(m.shown || m.content)}</div>`).join('');
    return `<div class="page-head"><div><h2>Ask AI about your ads</h2>${ready ? `<div class="muted">Using ${esc(ai.model)} at ${esc(ai.baseUrl)}. Your key stays in this browser.</div>` : ''}</div>${st.chat.length ? '<button class="b ghost" data-a="clearChat">Clear chat</button>' : ''}</div>
      ${ready ? '' : '<div class="msg">Add your AI key in Settings first (DeepSeek, OpenAI or any OpenAI-compatible service). Or connect Claude / OpenCode through MCP (see "Connect AI apps").</div>'}
      <div class="row" style="margin-bottom:12px">
        <span class="chip btn" data-a="q" data-k="winners">Best 5 products</span>
        <span class="chip btn" data-a="q" data-k="angles">Ad angles & hooks</span>
        <span class="chip btn" data-a="q" data-k="competition">Competition</span>
        <span class="chip btn" data-a="q" data-k="supplier">Supplier words</span>
      </div>
      <div class="chat" style="margin-bottom:14px">${chat || '<div class="muted">Ask a question, or click one of the ideas above.</div>'}</div>
      <div class="card">
        <textarea id="ai-q" placeholder="Ask anything, e.g. Which of these products can I sell for under 4000 DZD with a good margin?"></textarea>
        <div class="row" style="margin-top:8px"><label class="ck"><input type="checkbox" id="ai-ctx" checked>Send my top 30 filtered ads with the question</label><span class="spacer"></span><button class="b p" data-a="ask">Ask</button></div>
      </div>`;
  }

  function viewSearches() {
    const rows = st.searches
      .map((s) => `<tr data-sid="${esc(s.id)}"><td><b data-raw>${esc(s.name)}</b><div class="muted small">${esc(new Date(s.createdAt).toLocaleString())}</div></td><td class="muted small" data-raw dir="ltr" style="max-width:520px;word-break:break-all">${esc(s.url)}</td><td><div class="row"><button class="b s" data-a="sopen">Open</button><button class="b s danger" data-a="sdel">Delete</button></div></td></tr>`)
      .join('');
    return `<div class="page-head"><div><h2>Saved searches</h2></div></div>
      <div class="card"><h3>Quick search</h3><div class="filters">
        <label>Product word<input id="qs-q" placeholder="e.g. organisateur cuisine"></label>
        <label>Country${countrySelect('qs-c', st.settings.homeCountry, true)}</label>
        <label>Status<select id="qs-s"><option value="active">Active ads</option><option value="all">Active and stopped</option></select></label>
        <label>Media<select id="qs-m"><option value="all">All media</option><option value="video">Video</option><option value="image">Image</option></select></label>
        <label>Order<select id="qs-o"><option value="">Normal order</option><option value="impressions">Most impressions</option><option value="recent">Most recent</option></select></label>
      </div>
      <div class="row" style="margin-top:12px"><button class="b p" data-a="qsGo">Open Ad Library</button>${APP ? '<button class="b" data-a="qsCollect">Collect with the browser extension</button>' : ''}</div>
      ${APP ? '<div class="muted" style="margin-top:8px">"Collect" asks the SoukScout extension in your browser to open this search, scroll slowly and send the ads here. The browser must be open.</div>' : ''}</div>
      ${rows ? `<table><thead><tr><th>Name</th><th>Address</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : empty('No saved searches yet', 'Use "Save search" in the panel on the Ad Library page.')}`;
  }

  function viewConnectApp() {
    const i = appInfo || {};
    const b = st.bridge || {};
    const port = i.port || 7341;
    const status =
      i.serverOk === false
        ? `<span class="bad-dot"></span>${esc(i.serverError || 'The MCP server could not start.')}`
        : b.ok
          ? `<span class="ok-dot"></span>Browser extension connected (last sync ${b.lastSync ? new Date(b.lastSync).toLocaleTimeString() : '—'}).`
          : '<span class="bad-dot"></span>Browser extension not connected. Open your browser with the SoukScout extension.';
    const cfg = JSON.stringify({ mcpServers: { soukscout: { command: i.exePath || 'C:\\Users\\YOU\\SoukScout\\SoukScout.exe', args: [i.serverScript || 'C:\\Users\\YOU\\SoukScout\\resources\\app\\mcp-server\\server.js', '--stdio'], env: { ELECTRON_RUN_AS_NODE: '1' } } } }, null, 2);
    const oc = JSON.stringify({ mcp: { soukscout: { type: 'remote', url: `http://127.0.0.1:${port}/mcp`, enabled: true } } }, null, 2);
    return `<div class="page-head"><div><h2>Connect AI apps (MCP)</h2><div class="muted">While SoukScout is open (or in the tray), AI apps can use this address: http://127.0.0.1:${port}/mcp</div></div></div>
      <div class="card">${status} <button class="b s" data-a="btest">Test again</button></div>
      <div class="grid2">
        <div class="card"><h3>Claude Desktop</h3><div class="muted">Settings → Developer → Edit config. Paste this, save, and restart Claude. The paths are already right for this computer.</div>
          <pre id="cfg-claude">${esc(cfg)}</pre><button class="b s" data-a="copy" data-from="cfg-claude">Copy</button></div>
        <div>
          <div class="card"><h3>Claude Code</h3><pre id="cfg-cc">claude mcp add --transport http soukscout http://127.0.0.1:${port}/mcp</pre><button class="b s" data-a="copy" data-from="cfg-cc">Copy</button></div>
          <div class="card"><h3>4. OpenCode (works with DeepSeek, GPT and others)</h3><div class="muted">In opencode.json:</div><pre id="cfg-oc">${esc(oc)}</pre><button class="b s" data-a="copy" data-from="cfg-oc">Copy</button></div>
        </div>
      </div>
      <div class="card"><h3>5. ChatGPT and DeepSeek</h3>
        <div>ChatGPT can only use MCP in <b>developer mode</b>, and it needs a public https address (a tunnel). DeepSeek's own chat website has no MCP. Use DeepSeek inside OpenCode or another MCP app, or put your DeepSeek key in Settings and use "Ask AI" here. The README has the full steps.</div></div>`;
  }

  function viewConnect() {
    if (APP) return viewConnectApp();
    const port = st.settings.bridgePort;
    const b = st.bridge;
    const status = b && b.ok ? `<span class="ok-dot"></span>Connected to the SoukScout MCP server (last sync ${b.lastSync ? new Date(b.lastSync).toLocaleTimeString() : '—'}).` : `<span class="bad-dot"></span>The SoukScout MCP server is not running${b && b.lastError ? ' (' + esc(b.lastError) + ')' : ''}. Start it to let AI apps read your data.`;
    const path = 'C:\\\\SoukScout\\\\mcp-server\\\\server.js';
    return `<div class="page-head"><div><h2>Connect AI apps (MCP)</h2></div></div>
      <div class="card">${status} <button class="b s" data-a="btest">Test again</button></div>
      <div class="card"><h3>Easiest on Windows: the SoukScout app</h3><div class="muted">Install the SoukScout desktop app. It runs the server for you, keeps your data, and shows the setup for Claude. No Node.js needed.</div></div>
      <div class="grid2">
      <div class="card"><h3>1. Start the server (needs Node.js 18 or newer)</h3>
        <pre>node server.js</pre><div class="muted">Keep the window open. The server only listens on your own computer: http://127.0.0.1:${port}</div></div>
      <div class="card"><h3>2. Claude Desktop</h3><div class="muted">Settings → Developer → Edit config. Put the real path to server.js. Restart Claude.</div>
        <pre>{
  "mcpServers": {
    "soukscout": { "command": "node", "args": ["${path}", "--stdio"] }
  }
}</pre></div>
      <div class="card"><h3>3. Claude Code</h3><pre>claude mcp add --transport http soukscout http://127.0.0.1:${port}/mcp</pre></div>
      <div class="card"><h3>4. OpenCode (works with DeepSeek, GPT and others)</h3><div class="muted">In opencode.json:</div>
        <pre>{
  "mcp": {
    "soukscout": { "type": "remote", "url": "http://127.0.0.1:${port}/mcp", "enabled": true }
  }
}</pre></div></div>
      <div class="card"><h3>5. ChatGPT and DeepSeek</h3>
        <div>ChatGPT can only use MCP in <b>developer mode</b>, and it needs a public https address (a tunnel). DeepSeek's own chat website has no MCP. Use DeepSeek inside OpenCode or another MCP app, or put your DeepSeek key in Settings and use "Ask AI" here. The README has the full steps.</div></div>`;
  }

  function viewSettings() {
    const s = st.settings;
    const ai = s.ai || {};
    return `<div class="page-head"><div><h2>Settings</h2></div><button class="b p" data-a="saveSettings">Save settings</button></div>
      <div class="grid2">
        <div>
        <div class="card"><h3>Language</h3><div class="filters">
          <label>Language<select id="set-lang"><option value="auto" ${s.language === 'auto' ? 'selected' : ''}>Auto</option><option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option><option value="ar" ${s.language === 'ar' ? 'selected' : ''}>العربية</option></select></label>
        </div></div>
        <div class="card"><h3>Market</h3><div class="filters">
          <label>My country${countrySelect('set-home', s.homeCountry, false)}</label>
          <label>Compare with (codes)<input id="set-compare" value="${esc((s.compareCountries || []).join(', '))}"></label>
        </div>
        <label class="ck" style="margin-top:10px"><input type="checkbox" id="set-elec" ${s.hideElectronics ? 'checked' : ''}>Hide electronics and battery products</label>
        <label style="margin-top:8px">Words that mean electronics<textarea id="set-words">${esc(s.electronicsWords)}</textarea></label></div>
        ${APP ? '' : `<div class="card"><h3>Auto-scroll (be gentle with Facebook)</h3><div class="filters">
          <label>Wait between scrolls (seconds)<input type="number" min="2" id="set-delay" value="${esc(s.scrollDelayMs / 1000)}"></label>
          <label>Max new ads per run<input type="number" min="10" max="3000" id="set-max" value="${esc(s.maxAdsPerRun)}"></label>
          <label>Max minutes per run<input type="number" min="1" max="60" id="set-min" value="${esc(s.maxMinutesPerRun)}"></label>
        </div>
        <label class="ck" style="margin-top:10px"><input type="checkbox" id="set-dec" ${s.decorateCards ? 'checked' : ''}>Show score badges on ads</label>
        <div class="muted" style="margin-top:6px">Auto-scroll stops by itself if Facebook shows a check, a login or a "slow down" message. SoukScout never solves checks for you.</div></div>`}
        </div>
        <div>
        <div class="card"><h3>AI key (optional)</h3><div class="filters">
          <label>Service<select id="ai-preset">${Object.entries(D.AI_PRESETS).map(([k, v]) => `<option value="${k}" ${ai.preset === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></label>
          <label>Address (base URL)<input id="ai-url" value="${esc(ai.baseUrl)}"></label>
          <label>Model<input id="ai-model" value="${esc(ai.model)}"></label>
          <label>API key<input id="ai-key" type="password" value="${esc(ai.apiKey)}" autocomplete="off"></label>
        </div>
        <div class="row" style="margin-top:10px"><button class="b p" data-a="saveAi">Save AI settings</button><button class="b" data-a="testAi">Test</button></div>
        <div class="muted" style="margin-top:6px">${APP ? 'The key is saved only on this computer and sent only to the address above.' : 'The key is saved only in this browser and sent only to the address above.'}</div></div>
        ${APP ? `<div class="card"><h3>App</h3>
          <label class="ck"><input type="checkbox" id="set-login" ${s.startWithWindows ? 'checked' : ''}>Start SoukScout when Windows starts</label>
          <label class="ck" style="margin-top:6px"><input type="checkbox" id="set-tray" ${s.keepInTray !== false ? 'checked' : ''}>Keep running in the tray when I close the window</label>
          <label style="margin-top:10px;max-width:200px">Port<input type="number" id="set-port" value="${esc(s.bridgePort)}"></label>
          <div class="muted" style="margin-top:6px">If you change the port, use the same port in the extension settings and restart the app.</div></div>` : `<div class="card"><h3>MCP bridge</h3>
          <label class="ck"><input type="checkbox" id="set-bridge" ${s.bridgeEnabled ? 'checked' : ''}>Share my SoukScout data with the local MCP server on this computer</label>
          <label style="margin-top:10px;max-width:200px">Port<input type="number" id="set-port" value="${esc(s.bridgePort)}"></label></div>`}
        <div class="card"><h3>My data</h3><div class="row">
          <button class="b" data-a="backup">Download backup (JSON)</button>
          <label class="b" style="display:inline-flex;cursor:pointer">Restore backup<input type="file" id="restore" accept=".json,application/json" style="display:none"></label></div>
          <div class="muted" style="margin-top:6px">${APP ? 'Everything stays on this computer. Nothing is sent to SoukScout or anyone else.' : 'Everything stays in your browser. Nothing is sent to SoukScout or anyone else.'}</div></div>
        ${cleanupCard()}
        </div>
      </div>`;
  }

  // what each clean-up deletes. Saved ads and ads on the product board are kept, except for "all".
  const CLEANUPS = [
    ['notKept', 'Ads I did not save and are not on the board', (a) => !a.saved && !a.stage],
    ['stopped', 'Stopped ads (not saved, not on the board)', (a) => !a.isActive && !a.saved && !a.stage],
    ['low', 'Score under 30 (not saved, not on the board)', (a) => (a.score || 0) < 30 && !a.saved && !a.stage],
    ['old', 'Not seen for 30 days (not saved, not on the board)', (a) => Date.now() - (a.lastSeen || 0) > 30 * 86400000 && !a.saved && !a.stage],
    ['tiktok', 'All TikTok ads (not saved, not on the board)', (a) => a.network === 'tiktok' && !a.saved && !a.stage],
    ['allAds', 'Every ad, also saved and board ads', () => true],
  ];

  function cleanupCard() {
    const rows = CLEANUPS.map(([k, label, fn]) => {
      const n = st.ads.filter(fn).length;
      return `<div class="clean-row"><span>${label}</span><b>${num(n)}</b><button class="b s danger" data-a="cleanup" data-k="${k}" ${n ? '' : 'disabled'}>${icon('trash')}<span>Delete</span></button></div>`;
    }).join('');
    return `<div class="card"><h3>Clean up</h3>
      <div class="muted" style="margin-bottom:8px">Keep what you need and delete the rest. You can undo for 10 seconds after each delete.</div>
      ${rows}
      <div class="clean-row"><span><b>Delete everything</b>: all ads, followed advertisers, saved searches and alerts</span><b></b><button class="b s danger" data-a="cleanup" data-k="everything">${icon('trash')}<span>Delete everything</span></button></div>
      <div class="muted small" style="margin-top:10px">Deleted ads do not come back when you visit the Ad Library again (${num(st.removedCount)} kept away).</div>
      ${st.removedCount ? '<button class="b s" style="margin-top:6px" data-a="forgetRemoved">Let deleted ads come back</button>' : ''}</div>`;
  }

  // ------------------------------------------------------------ tracking & alerts
  const ALERT_TYPES = { new_ad: 'New ad', stopped: 'Stopped', scaling: 'Scaling up' };

  function viewAlerts() {
    const t = st.tracking;
    const tset = Object.assign({ enabled: false, perDay: 8, gapMinutes: 20, advertisers: true, searches: true }, st.settings.tracking || {});
    const list = st.alerts.filter((a) => (st.alertF === 'all' ? true : st.alertF === 'unread' ? !a.read : a.type === st.alertF));
    const watched = Object.entries(st.watch);
    const trackCard = APP
      ? `<div class="card"><h3>Daily tracking</h3>
          <label class="ck"><input type="checkbox" id="tr-on" ${tset.enabled ? 'checked' : ''}>Check my followed advertisers and tracked searches every day while the app is open</label>
          <div class="filters" style="margin-top:10px">
            <label>Pages per day<input type="number" min="1" max="30" id="tr-day" value="${esc(tset.perDay)}"></label>
            <label>Minutes between pages<input type="number" min="10" max="240" id="tr-gap" value="${esc(tset.gapMinutes)}"></label>
          </div>
          <div class="row" style="margin-top:10px"><button class="b p" data-a="trSave">Save</button><button class="b" data-a="trRun">Check one now</button></div>
          ${t ? `<div class="facts" style="margin-top:12px"><div><span>Checked today</span><b>${num(t.doneToday)} / ${num(t.perDay)}</b></div><div><span>To check</span><b>${num(t.targets)}</b></div><div><span>Browser extension</span><b>${t.extensionOnline ? T('connected') : T('offline')}</b></div><div><span>Last check</span><b data-raw>${t.lastRun ? esc(new Date(t.lastRun).toLocaleTimeString()) + ' · ' + esc(t.lastLabel) : '—'}</b></div></div>` : ''}
          <div class="muted small" style="margin-top:8px">The extension opens one Ad Library page in a background tab, reads the first ads, and closes it. It does not scroll and stops if Facebook shows a check or asks you to slow down.</div></div>`
      : `<div class="card"><h3>Daily tracking</h3><div class="muted">Daily tracking runs in the SoukScout Windows app. In the browser, alerts appear when you open the Ad Library and SoukScout sees a new ad from an advertiser you follow.</div></div>`;
    const watchCard = `<div class="card"><h3>Advertisers I follow</h3>${watched.length ? `<table><tbody>${watched.map(([k, w]) => `<tr data-adv="${esc(k)}"><td><b data-raw>${esc(w.pageName || w.pageId || k)}</b>${w.note ? `<div class="muted small" data-raw>📝 ${esc(w.note)}</div>` : ''}</td><td>${num(st.ads.filter((a) => a.pageId === w.pageId && w.pageId || a.pageName === (w.pageName || k)).length)} ads</td><td><div class="row"><button class="b s" data-a="advlib">All their ads</button><button class="b s" data-a="unwatch">Stop following</button></div></td></tr>`).join('')}</tbody></table>` : '<div class="muted">Follow an advertiser from the Advertisers page.</div>'}</div>`;
    const searchCard = st.searches.length
      ? `<div class="card"><h3>Saved searches to track</h3>${st.searches.map((sr) => `<label class="ck" data-sid="${esc(sr.id)}"><input type="checkbox" data-a="strack" data-sid="${esc(sr.id)}" ${sr.track ? 'checked' : ''} ${APP ? '' : 'disabled'}><span data-raw>${esc(sr.name || sr.query || sr.url)}</span></label>`).join('')}</div>`
      : '';
    const rows = list
      .slice(0, 300)
      .map((a) => `<div class="alert ${a.read ? '' : 'unread'}" data-alert="${esc(a.id)}">${a.imageUrl ? `<img src="${esc(a.imageUrl)}" alt="" referrerpolicy="no-referrer">` : '<span class="ai">' + icon('alerts') + '</span>'}
        <div style="flex:1;min-width:0"><div><span class="chip ${esc(a.type)}">${ALERT_TYPES[a.type] || esc(a.type)}</span> <b data-raw>${esc(a.pageName || '')}</b>${a.type === 'scaling' ? ` <span class="muted small">${esc(a.from)} → ${esc(a.to)}×</span>` : ''}</div>
        <div class="txt" data-raw>${esc(a.text || '')}</div><div class="muted small">${esc(new Date(a.at).toLocaleString())}</div></div>
        <div class="row" style="flex-wrap:nowrap">${adById(a.adId) ? '<button class="b s" data-a="alertOpen">Open</button>' : ''}<button class="icon-btn" data-a="alertDel" title="Delete">${icon('trash')}</button></div></div>`)
      .join('');
    return `<div class="page-head"><div><h2>Tracking & alerts</h2><div class="muted">See when an advertiser you follow starts a new ad, copies an ad many more times, or stops an ad you saved.</div></div>
        <div class="row">${st.alerts.length ? `<button class="b" data-a="alertsRead">Mark all read</button><button class="b danger" data-a="alertsClear">${icon('trash')}<span>Delete all alerts</span></button>` : ''}</div></div>
      <div class="grid2"><div>${trackCard}${searchCard}</div><div>${watchCard}</div></div>
      <div class="row" style="margin:6px 0 12px">${[['all', 'All'], ['unread', 'Unread'], ['new_ad', 'New ad'], ['scaling', 'Scaling up'], ['stopped', 'Stopped']].map(([k, n]) => `<span class="chip btn ${st.alertF === k ? 'on' : ''}" data-a="alertF" data-k="${k}">${n}</span>`).join('')}</div>
      ${rows ? `<div class="alerts">${rows}</div>` : empty('No alerts yet', 'Follow advertisers on the Advertisers page. When they start new ads, you will see it here.')}`;
  }

  // ------------------------------------------------------------ landing page (nqder or any store)
  function landingSection(page, L) {
    const x = page[L];
    const dir = L === 'ar' ? 'rtl' : 'ltr';
    const area = (k, label, val, rows) => `<label>${label}<textarea data-raw data-lp="${L}.${k}" rows="${rows || 2}" dir="${dir}">${esc(val)}</textarea></label>`;
    return `<div class="lp" dir="${dir}">
      ${area('headline', 'Headline', x.headline, 1)}${area('subheadline', 'Sub-headline', x.subheadline)}
      ${area('benefits', 'Benefits (one per line)', x.benefits.join('\n'), 5)}${area('howToUse', 'How it works (one per line)', x.howToUse.join('\n'), 3)}
      ${area('offer', 'Offer and price', x.offer)}${area('guarantee', 'Guarantee', x.guarantee)}${area('cta', 'Button text', x.cta, 1)}
      ${area('faq', 'Questions and answers (question line, then answer line)', x.faq.map((f) => f.q + '\n' + f.a).join('\n'), 6)}</div>`;
  }

  function viewLanding() {
    const L = st.landing;
    const ad = L.adId ? adById(L.adId) : null;
    const pickable = C.sortAds(st.ads.filter((a) => a.saved || a.stage), 'score').slice(0, 100);
    const page = L.page;
    return `<div class="page-head"><div><h2>Landing page from a winning product</h2><div class="muted">Write the text of a landing page in Arabic and French, then paste it into your nqder store (or any store).</div></div></div>
      <div class="msg">nqder has no public way for other apps to send pages that we could find, so SoukScout does not post anything to your store. Copy the text or download the file, then paste it into nqder's landing page editor yourself.</div>
      <div class="card"><div class="filters">
        <label>Product<select id="lp-ad" data-raw><option value="">${esc(T('— Pick a saved product —'))}</option>${pickable.map((a) => `<option value="${esc(a.id)}" ${ad && ad.id === a.id ? 'selected' : ''}>${esc((a.pageName || '') + ': ' + (a.title || a.text || '').slice(0, 50))}</option>`).join('')}</select></label>
        <label>Product name<input id="lp-name" data-raw value="${esc(L.name)}" placeholder="e.g. Organisateur de cuisine"></label>
        <label>Price (DZD)<input id="lp-price" type="number" value="${esc(L.price)}"></label>
      </div>
      <div class="row" style="margin-top:10px"><button class="b p" data-a="lpAi" ${L.busy ? 'disabled' : ''}>${L.busy ? 'Writing…' : 'Write with AI'}</button><button class="b" data-a="lpTpl">Start from a simple draft</button></div>
      <div class="muted small" style="margin-top:6px">The AI uses the competitor ad only to understand the product. It is asked not to copy it and not to invent reviews, numbers or medical claims. Read it before you use it.</div></div>
      ${page ? `<div class="card"><div class="row" style="margin-bottom:10px"><div class="seg"><button class="${L.tab === 'ar' ? 'on' : ''}" data-a="lpTab" data-l="ar">العربية</button><button class="${L.tab === 'fr' ? 'on' : ''}" data-a="lpTab" data-l="fr">Français</button><button class="${L.tab === 'img' ? 'on' : ''}" data-a="lpTab" data-l="img">Photos</button></div><span class="spacer"></span>
          <button class="b" data-a="lpCopy" data-l="ar">Copy Arabic</button><button class="b" data-a="lpCopy" data-l="fr">Copy French</button><button class="b" data-a="lpHtml">${icon('down')}<span>HTML</span></button><button class="b" data-a="lpJson">${icon('down')}<span>JSON</span></button></div>
        ${L.tab === 'img' ? `<label>Photos and videos to prepare (one per line)<textarea data-raw data-lp="images" rows="8">${esc((page.images || []).join('\n'))}</textarea></label>` : landingSection(page, L.tab)}
        ${ad ? '<div class="row" style="margin-top:10px"><button class="b" data-a="lpNote">Save in the product note</button></div>' : ''}</div>` : ''}`;
  }

  function landingKey(id) {
    return 'ss-lp-' + (id || 'none');
  }

  function saveLandingDraft() {
    if (st.landing.page) localStore(landingKey(st.landing.adId), JSON.stringify({ page: st.landing.page, name: st.landing.name, price: st.landing.price }));
  }

  function openLanding(id) {
    const ad = adById(id);
    st.landing.adId = id || '';
    st.landing.page = null;
    st.landing.name = ad ? C.guessKeyword(ad) : '';
    const calcPrice = st.calcAd && st.calcAd.id === id ? calcInputs().sellPriceDzd : 0;
    st.landing.price = calcPrice || (ad && ad.price && ad.price.currency === 'DZD' ? ad.price.amount : '');
    try {
      const saved = JSON.parse(localStore(landingKey(id)) || 'null');
      if (saved && saved.page) Object.assign(st.landing, saved);
    } catch (e) {
      /* no draft */
    }
  }

  // ------------------------------------------------------------ ad details drawer
  function drawerHtml(a) {
    const counts = C.advertiserCounts(st.ads);
    const sc = C.computeScore(a, { advertiserAdCount: counts[a.pageId || a.pageName] || 0 });
    const bar = (label, v, max) => `<div class="bar"><span>${label}</span><div class="t"><i style="width:${Math.round((v / max) * 100)}%"></i></div><b>${v}/${max}</b></div>`;
    const media = a.videoUrl
      ? `<video src="${esc(a.videoUrl)}" ${a.imageUrl ? `poster="${esc(a.imageUrl)}"` : ''} controls preload="none"></video>`
      : a.imageUrl
        ? `<img src="${esc(a.imageUrl)}" alt="" referrerpolicy="no-referrer">`
        : '';
    return `<div class="dh"><span class="sc ${esc(sc.label)}">${sc.score}</span><h3 data-raw>${esc(a.pageName || 'Ad')}</h3>
        <button class="star ${a.saved ? 'on' : ''}" data-a="save" data-id="${esc(a.id)}" title="Save">${a.saved ? '★' : '☆'}</button>
        <button class="b ghost s" data-a="closeDrawer" title="Close">${icon('close')}</button></div>
      <div class="db">
        ${media ? `<div class="hero">${media}</div>` : ''}
        <div class="card flat" style="margin:0"><div class="big-score"><div class="n">${sc.score}</div><div class="bars" style="flex:1">
          ${bar('Days running', sc.parts.days, 45)}${bar('Same creative', sc.parts.duplicates, 35)}${bar('Still active', sc.parts.active, 10)}${bar('Platforms', sc.parts.platforms, 5)}${bar('Advertiser size', sc.parts.advertiser, 5)}
        </div></div></div>
        <div class="facts">
          <div><span>Started</span><b>${esc(a.startDate || '—')}</b></div>
          <div><span>Days running</span><b>${esc(a.daysRunning)}${a.isActive ? '' : ' (' + T('stopped') + ')'}</b></div>
          <div><span>Same creative</span><b>${esc(a.duplicates)}×</b></div>
          <div><span>Country</span><b>${esc(a.country || '—')}</b></div>
          <div><span>Media</span><b>${esc(a.mediaType || '—')}</b></div>
          <div><span>Platforms</span><b>${esc((a.platforms || []).join(', ') || '—')}</b></div>
          <div><span>Price</span><b>${a.price ? esc(a.price.amount + ' ' + a.price.currency) : '—'}</b></div>
          <div><span>Website</span><b data-raw>${esc(a.domain || '—')}</b></div>
          ${a.network === 'tiktok' ? `<div><span>TikTok likes</span><b>${num(a.likes)}</b></div><div><span>Click rate</span><b data-raw>${esc(a.ctrLabel || '—')}</b></div><div><span>Budget</span><b>${esc(a.budgetLevel || '—')}</b></div>` : ''}
        </div>
        ${historyHtml(a)}
        ${a.title || a.text ? `<div class="fulltext" data-raw>${esc((a.title ? a.title + '\n\n' : '') + (a.text || ''))}</div>` : ''}
        <div class="card flat" style="margin:0"><h3>Product board</h3><div class="row">${[['', 'Not on board']].concat(STAGES.map((s) => [s[0], s[1]])).map(([k, n]) => `<span class="chip btn ${(a.stage || '') === k ? 'on' : ''}" data-a="stage" data-stage="${k}">${n}</span>`).join('')}</div></div>
        <div class="card flat" style="margin:0"><h3>Tags and note</h3>
          <div class="tags" data-raw>${(a.tags || []).map((t) => `<span class="chip">#${esc(t)}<button data-a="rmtag" data-t="${esc(t)}">×</button></span>`).join('')}</div>
          <div class="row" style="margin-top:8px"><input id="tag-in" data-raw placeholder="Add a tag, e.g. kitchen" style="max-width:240px"><button class="b s" data-a="addtag">Add tag</button></div>
          <textarea id="note-in" data-raw style="margin-top:10px" placeholder="Your note about this product">${esc(a.note || '')}</textarea>
          <div class="row" style="margin-top:6px"><button class="b s" data-a="savenote">Save note</button></div></div>
        <div class="card flat" style="margin:0"><h3>Find a supplier</h3>
          <div class="row"><input id="sup-kw" data-raw value="${esc(st.supKw)}" style="flex:1"><button class="b s" data-a="aiwords">AI words</button></div>
          <div class="row" style="margin-top:8px"><button class="b s" data-a="s1688">1688</button><button class="b s" data-a="salibaba">Alibaba</button>${a.imageUrl ? '<button class="b s" data-a="slens">Image search</button>' : ''}</div>
          <div class="muted small" style="margin-top:6px">1688 works best with Chinese words. Click "AI words" to get them.</div></div>
        <div class="row">
          <button class="b" data-a="calc">Profit</button>
          <button class="b" data-a="landingGo">${icon('landing')}<span>Landing page</span></button>
          <button class="b" data-a="marketGo">Check ${esc(st.settings.homeCountry)} market</button>
          ${a.network === 'tiktok' ? (a.sourceUrl ? `<button class="b" data-a="adlib">${icon('ext')}<span>TikTok</span></button>` : '') : `<button class="b" data-a="adlib">${icon('ext')}<span>Ad</span></button><button class="b" data-a="advads">Advertiser</button>`}
          ${a.pageId || a.pageName ? `<button class="b" data-a="follow">${X.watchKeyOf(a, st.watch) ? 'Following' : 'Follow advertiser'}</button>` : ''}
          <button class="b" data-a="home">Ad Library ${esc(st.settings.homeCountry)}</button>
          ${a.linkUrl ? `<button class="b" data-a="link">Shop</button>` : ''}
          <button class="b" data-a="dl">${icon('down')}<span>Creative</span></button>
          <span class="spacer"></span><button class="b danger" data-a="del">${icon('trash')}<span>Delete</span></button>
        </div>
        <div class="muted small" dir="ltr">ID ${esc(a.id)} · ${esc(a.source || '')}</div>
      </div>`;
  }

  function historyHtml(a) {
    const h = (a.history || []).slice(-30);
    if (h.length < 2) return a.history && a.history.length ? `<div class="muted small">Tracking since ${esc(a.history[0].d)}. Each day SoukScout sees this ad adds a point.</div>` : '';
    const max = Math.max(1, ...h.map((x) => x.dup || 1));
    const W = 300;
    const H = 50;
    const pts = h.map((x, i) => `${Math.round((i / (h.length - 1)) * W)},${Math.round(H - ((x.dup || 1) / max) * (H - 6) - 3)}`).join(' ');
    const first = h[0];
    const last = h[h.length - 1];
    return `<div class="card flat" style="margin:0"><h3>History</h3>
      <svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/></svg>
      <div class="dots">${h.map((x) => `<i class="${x.a ? 'on' : 'off'}" title="${esc(x.d)}: ${x.a ? T('active') : T('stopped')}, ${esc(x.dup)}×"></i>`).join('')}</div>
      <div class="muted small">${esc(first.d)} → ${esc(last.d)} · same creative ${esc(first.dup)}× → ${esc(last.dup)}× · ${last.a ? T('active') : T('stopped')}</div></div>`;
  }

  function openDrawer(id) {
    const a = adById(id);
    if (!a) return;
    if (st.drawerId !== id) st.supKw = C.guessKeyword(a);
    st.drawerId = id;
    renderDrawer();
    $('#drawer').classList.add('open');
    $('#drawer-bg').classList.add('open');
    $('#drawer').setAttribute('aria-hidden', 'false');
  }

  function renderDrawer() {
    const a = st.drawerId && adById(st.drawerId);
    if (!a) return closeDrawer();
    const d = $('#drawer');
    const top = d.scrollTop;
    d.innerHTML = drawerHtml(a);
    I.translateDom(d, lang());
    d.scrollTop = top;
  }

  function closeDrawer() {
    st.drawerId = null;
    $('#drawer').classList.remove('open');
    $('#drawer-bg').classList.remove('open');
    $('#drawer').setAttribute('aria-hidden', 'true');
  }

  // ------------------------------------------------------------ render
  function renderNav() {
    const counts = { ads: st.ads.length, board: st.ads.filter((a) => a.stage).length, alerts: unread() };
    $('#tabs').innerHTML = TABS.map((t) =>
      t === '-' ? '<div class="sep"></div>' : `<button data-tab="${t[0]}" class="${st.tab === t[0] ? 'on' : ''}">${icon(t[0])}<span class="lbl">${t[1]}</span>${counts[t[0]] ? `<span class="count">${num(counts[t[0]])}</span>` : ''}</button>`
    ).join('');
    I.translateDom($('#tabs'), lang());
    const tab = TABS.find((t) => t !== '-' && t[0] === st.tab);
    $('#page-title').textContent = T(tab ? tab[1] : 'Home');
    const b = st.bridge || {};
    $('#side-status').innerHTML = `${b.ok ? '<span class="ok-dot"></span>' : '<span class="bad-dot"></span>'}<span class="txt">${APP ? (b.ok ? 'Extension connected' : 'Extension offline') : b.ok ? 'MCP connected' : 'MCP offline'}</span>`;
    I.translateDom($('#side-status'), lang());
  }

  function render() {
    renderNav();
    const views = { home: viewHome, ads: viewAds, board: viewBoard, alerts: viewAlerts, advertisers: viewAdvertisers, products: viewProducts, geo: viewGeo, calc: viewCalc, landing: viewLanding, ai: viewAi, searches: viewSearches, connect: viewConnect, settings: viewSettings };
    const keep = window.scrollY;
    $('#view').innerHTML = (views[st.tab] || viewHome)();
    I.translateDom($('#view'), lang());
    window.scrollTo(0, keep);
    if (st.drawerId) renderDrawer();
  }

  function go(tab) {
    st.tab = tab;
    location.hash = tab;
    window.scrollTo(0, 0);
    render();
    if (tab === 'connect' || tab === 'home') refreshBridge().then(() => st.tab === tab && render());
    if (tab === 'alerts' && APP) send({ type: 'tracking:status' }).then((r) => {
      if (r && r.tracking) st.tracking = r.tracking;
      if (st.tab === 'alerts') render();
    });
  }

  // small text dialog (window.prompt does not exist in the desktop app)
  function askText(label, value) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.innerHTML = `<form method="dialog"><label>${esc(label)}<textarea id="ask-v" data-raw style="margin-top:6px">${esc(value)}</textarea></label>
        <div class="row" style="margin-top:10px"><button class="b p" value="ok">${esc(T('Save'))}</button><button class="b" value="cancel">${esc(T('Cancel'))}</button></div></form>`;
      document.body.appendChild(d);
      d.addEventListener('close', () => {
        const v = d.returnValue === 'ok' ? d.querySelector('#ask-v').value : null;
        d.remove();
        resolve(v);
      });
      d.showModal();
    });
  }

  /** Yes/no question before deleting. Red button, Cancel is the default. */
  function confirmAsk(text, okLabel) {
    const d = document.createElement('dialog');
    if (typeof d.showModal !== 'function') return Promise.resolve(window.confirm(T(text)));
    return new Promise((resolve) => {
      d.className = 'confirm';
      d.innerHTML = `<form method="dialog"><div class="q">${esc(T(text))}</div>
        <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="b" value="cancel" autofocus>${esc(T('Cancel'))}</button><button class="b danger" value="ok">${esc(T(okLabel || 'Delete'))}</button></div></form>`;
      document.body.appendChild(d);
      d.addEventListener('close', () => {
        const ok = d.returnValue === 'ok';
        d.remove();
        resolve(ok);
      });
      d.showModal();
    });
  }

  function downloadFile(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function updateAd(id, patch) {
    const r = await send({ type: 'ad:update', id, patch });
    const ad = adById(id);
    if (r && r.record && ad) Object.assign(ad, r.record);
    return ad;
  }

  async function askAi(question, shown) {
    const useCtx = $('#ai-ctx') ? $('#ai-ctx').checked : true;
    const ctxAds = st.selected.size ? st.ads.filter((a) => st.selected.has(a.id)) : filtered().slice(0, 30);
    const content = useCtx ? question + '\n\nADS (JSON):\n' + JSON.stringify(ctxAds.map((a) => C.compactAd(a, 250))) : question;
    st.chat.push({ role: 'user', content, shown: shown || question });
    st.chat.push({ role: 'assistant', content: T('Thinking…'), pending: true });
    render();
    const messages = [{ role: 'system', content: P.system(lang()) }].concat(st.chat.filter((m) => !m.pending).map((m) => ({ role: m.role, content: m.content })));
    const r = await send({ type: 'ai:chat', messages, maxTokens: 2000 });
    st.chat.pop();
    st.chat.push({ role: 'assistant', content: r && r.ok ? r.text : 'Error: ' + T((r && r.error) || 'no answer') });
    render();
  }

  async function saveSettingsFromForm() {
    const newLang = $('#set-lang').value;
    const langChanged = newLang !== (st.settings.language || 'auto');
    const patch = {
      language: newLang,
      homeCountry: $('#set-home').value,
      compareCountries: $('#set-compare').value.split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x)),
      hideElectronics: $('#set-elec').checked,
      electronicsWords: $('#set-words').value,
      bridgePort: Number($('#set-port').value) || 7341,
    };
    if (APP) {
      patch.startWithWindows = $('#set-login').checked;
      patch.keepInTray = $('#set-tray').checked;
    } else {
      Object.assign(patch, {
        scrollDelayMs: Math.max(2, Number($('#set-delay').value) || 3) * 1000,
        maxAdsPerRun: Number($('#set-max').value) || 400,
        maxMinutesPerRun: Number($('#set-min').value) || 15,
        decorateCards: $('#set-dec').checked,
        bridgeEnabled: $('#set-bridge').checked,
      });
    }
    const r = await send({ type: 'settings:set', patch });
    st.settings = D.mergeSettings(r && r.settings);
    if (r && r.settings && APP) Object.assign(st.settings, { startWithWindows: r.settings.startWithWindows, keepInTray: r.settings.keepInTray });
    if (langChanged) return location.reload();
    flash('Settings saved.');
  }

  async function saveAi() {
    const ai = { preset: $('#ai-preset').value, baseUrl: $('#ai-url').value.trim(), model: $('#ai-model').value.trim(), apiKey: $('#ai-key').value.trim() };
    if (ai.baseUrl) {
      try {
        const origin = new URL(ai.baseUrl).origin + '/*';
        if (api.permissions && api.permissions.request) {
          const ok = await api.permissions.request({ origins: [origin] });
          if (!ok) return flash('SoukScout needs permission to reach ' + new URL(ai.baseUrl).host + ' to talk to your AI.');
        }
      } catch (e) {
        return flash('The address is not valid.');
      }
    }
    const r = await send({ type: 'settings:set', patch: { ai } });
    st.settings = D.mergeSettings(r && r.settings);
    flash('AI settings saved.');
  }

  // ------------------------------------------------------------ events
  async function onClick(e) {
    const tabBtn = e.target.closest('#tabs button[data-tab]');
    if (tabBtn) return go(tabBtn.dataset.tab);
    const goBtn = e.target.closest('[data-tab-go]');
    if (goBtn) return go(goBtn.dataset.tabGo);
    if (e.target.closest('#drawer-bg')) return closeDrawer();
    if (e.target.closest('#bell')) return go('alerts');
    if (e.target.closest('#open-lib')) return send({ type: 'open', url: C.adLibrarySearchUrl({ query: st.f.keyword || '', country: st.settings.homeCountry }) });
    if (e.target.closest('#theme-btn')) {
      const dark = document.documentElement.dataset.theme !== 'dark';
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      localStore('ss-theme', dark ? 'dark' : 'light');
      return;
    }
    if (e.target.closest('#lang-btn')) {
      const next = lang() === 'ar' ? 'en' : 'ar';
      await send({ type: 'settings:set', patch: { language: next } });
      return location.reload();
    }
    if (e.target.matches('input[data-sel]')) {
      e.stopPropagation();
      const id = e.target.dataset.sel;
      if (e.target.checked) st.selected.add(id);
      else st.selected.delete(id);
      return render();
    }
    const b = e.target.closest('[data-a]');
    if (!b) {
      const open = e.target.closest('[data-open]');
      if (open) openDrawer(open.dataset.open);
      return;
    }
    const a = b.dataset.a;
    const inDrawer = !!b.closest('#drawer');
    const tr = b.closest('tr');
    const id = b.dataset.id || (inDrawer ? st.drawerId : null) || (b.closest('[data-open]') && b.closest('[data-open]').dataset.open);
    const ad = id ? adById(id) : null;
    switch (a) {
      case 'save':
        await updateAd(id, { saved: !ad.saved });
        flash(ad.saved ? 'Saved.' : 'Removed from saved.');
        break;
      case 'closeDrawer':
        return closeDrawer();
      case 'stage':
        await updateAd(id, { stage: b.dataset.stage });
        flash(b.dataset.stage ? 'Moved on the product board.' : 'Removed from the product board.');
        break;
      case 'boardAdd':
        await updateAd(id, { stage: 'idea' });
        flash('Added to the product board.');
        break;
      case 'addtag': {
        const v = $('#tag-in').value.trim().replace(/^#/, '').slice(0, 30);
        if (!v) return;
        await updateAd(id, { tags: [...new Set((ad.tags || []).concat(v))] });
        break;
      }
      case 'rmtag':
        await updateAd(id, { tags: (ad.tags || []).filter((t) => t !== b.dataset.t) });
        break;
      case 'savenote':
        await updateAd(id, { note: $('#note-in').value });
        flash('Note saved.');
        break;
      case 'aiwords': {
        st.supKw = T('Asking AI…');
        renderDrawer();
        const r = await send({ type: 'ai:keywords', ad: C.compactAd(ad, 400) });
        st.supKw = r && r.ok ? r.text : C.guessKeyword(ad);
        if (!r || !r.ok) flash((r && r.error) || 'AI is not set up.');
        break;
      }
      case 's1688':
      case 'salibaba':
      case 'slens': {
        const kw = ($('#sup-kw') && $('#sup-kw').value) || C.guessKeyword(ad);
        const links = C.sourcingLinks(kw, ad.imageUrl);
        send({ type: 'open', url: a === 's1688' ? links['1688'] : a === 'salibaba' ? links.alibaba : links.googleLens });
        return;
      }
      case 'calc':
        st.calcAd = ad;
        st.calcInputs = {};
        if (ad.price && ad.price.currency === 'DZD') st.calcInputs.sellPriceDzd = ad.price.amount;
        closeDrawer();
        return go('calc');
      case 'adlib':
        send({ type: 'open', url: ad && ad.network === 'tiktok' ? ad.sourceUrl || ad.linkUrl : C.adUrl(id) });
        return;
      case 'advads':
        send({ type: 'open', url: ad.pageId ? C.advertiserUrl(ad.pageId, 'ALL') : C.adLibrarySearchUrl({ query: ad.pageName, country: 'ALL', activeStatus: 'all' }) });
        return;
      case 'home':
        send({ type: 'open', url: C.adLibrarySearchUrl({ query: C.guessKeyword(ad), country: st.settings.homeCountry }) });
        return;
      case 'link':
        send({ type: 'open', url: ad.linkUrl });
        return;
      case 'dl': {
        const url = ad.videoUrl || ad.imageUrl;
        if (!url) return flash('No creative file for this ad.');
        const r = await send({ type: 'download', url, filename: 'soukscout/' + ad.id + (ad.videoUrl ? '.mp4' : '.jpg') });
        flash(r && r.ok ? 'Saved to Downloads/soukscout. Old ads may fail because Facebook links expire.' : 'Could not download.');
        return;
      }
      case 'del':
        e.stopPropagation();
        if (!(await confirmAsk('Delete this ad from SoukScout?'))) return;
        return deleteWithUndo([id], 'Ad deleted.');
      case 'delSel':
        if (!(await confirmAsk('Delete ' + st.selected.size + ' ads from SoukScout?'))) return;
        return deleteWithUndo([...st.selected], st.selected.size + ' ads deleted.');
      case 'unboard': {
        e.stopPropagation();
        const before = JSON.parse(JSON.stringify(ad));
        await updateAd(id, { stage: '' });
        render();
        flash('Taken off the product board.', async () => {
          await updateAd(id, { stage: before.stage });
          render();
        });
        return;
      }
      case 'colClear': {
        const col = b.dataset.col;
        const items = st.ads.filter((x) => x.stage === col);
        if (col === 'dropped') {
          if (!(await confirmAsk('Delete the ' + items.length + ' dropped products from SoukScout?'))) return;
          return deleteWithUndo(items.map((x) => x.id), items.length + ' ads deleted.');
        }
        if (!(await confirmAsk('Take the ' + items.length + ' products in this column off the board? The ads stay in SoukScout.', 'Take off'))) return;
        for (const x of items) await updateAd(x.id, { stage: '' });
        render();
        flash('Taken off the product board.', async () => {
          for (const x of items) await updateAd(x.id, { stage: col });
          render();
        });
        return;
      }
      case 'advdel': {
        const k = tr.dataset.adv;
        const r0 = C.advertiserSummary(st.ads).find((x) => (x.pageId || x.pageName) === k);
        const ids = st.ads.filter((x) => (x.pageId || x.pageName) === k).map((x) => x.id);
        if (!(await confirmAsk('Delete ' + ((r0 && r0.pageName) || k) + ' and its ' + ids.length + ' ads from SoukScout? You will also stop following it.'))) return;
        return deleteWithUndo(ids, ids.length + ' ads deleted.', { watchKeys: [k, r0 && r0.pageName, r0 && r0.pageId].filter(Boolean) });
      }
      case 'clusterDel': {
        const ids = b.closest('[data-cluster]').dataset.cluster.split(',');
        if (!(await confirmAsk('Delete these ' + ids.length + ' ads from SoukScout?'))) return;
        return deleteWithUndo(ids, ids.length + ' ads deleted.');
      }
      case 'netF':
        st.f.network = b.dataset.n;
        st.page = 0;
        break;
      case 'cleanup': {
        const k = b.dataset.k;
        if (k === 'everything') {
          if (!(await confirmAsk('Delete everything in SoukScout: all ' + st.ads.length + ' ads, the advertisers you follow, saved searches and alerts? Download a backup first if you are not sure.', 'Delete everything'))) return;
          const r = await send({ type: 'db:clear', mode: 'everything' });
          await load();
          render();
          return undoBackup('Everything deleted.', r && r.backup);
        }
        const c = CLEANUPS.find((x) => x[0] === k);
        const ids = st.ads.filter(c[2]).map((x) => x.id);
        if (!ids.length) return;
        if (!(await confirmAsk(T('Delete') + ' ' + ids.length + ' ' + T('ads') + ': ' + T(c[1]) + '?'))) return;
        return deleteWithUndo(ids, ids.length + ' ads deleted.');
      }
      case 'forgetRemoved':
        if (!(await confirmAsk('Let the ' + st.removedCount + ' deleted ads come back when SoukScout sees them again?', 'Yes'))) return;
        await send({ type: 'removed:forget' });
        st.removedCount = 0;
        flash('Done.');
        break;
      case 'alertF':
        st.alertF = b.dataset.k;
        break;
      case 'alertOpen': {
        const al = st.alerts.find((x) => x.id === b.closest('[data-alert]').dataset.alert);
        if (!al) return;
        if (!al.read) {
          al.read = true;
          send({ type: 'alerts:read', ids: [al.id] });
        }
        paintBell();
        renderNav();
        openDrawer(al.adId);
        return;
      }
      case 'alertDel': {
        const al = st.alerts.find((x) => x.id === b.closest('[data-alert]').dataset.alert);
        if (!al) return;
        await send({ type: 'alerts:delete', ids: [al.id] });
        st.alerts = st.alerts.filter((x) => x.id !== al.id);
        paintBell();
        render();
        flash('Alert deleted.', async () => {
          await send({ type: 'ads:restore', data: { alerts: [al] } });
          await load();
          render();
        });
        return;
      }
      case 'alertsRead':
        await send({ type: 'alerts:read', ids: 'all' });
        st.alerts.forEach((x) => (x.read = true));
        paintBell();
        break;
      case 'alertsClear': {
        if (!(await confirmAsk('Delete all ' + st.alerts.length + ' alerts?'))) return;
        const old = st.alerts.slice();
        await send({ type: 'alerts:delete', ids: 'all' });
        st.alerts = [];
        paintBell();
        render();
        flash('Alerts deleted.', async () => {
          await send({ type: 'ads:restore', data: { alerts: old } });
          await load();
          render();
        });
        return;
      }
      case 'unwatch': {
        const k = tr.dataset.adv;
        const w = st.watch[k];
        const r = await send({ type: 'watch:set', key: k, on: false, advertiser: w });
        if (r && r.watch) st.watch = r.watch;
        render();
        flash('You stopped following this advertiser.', async () => {
          const r2 = await send({ type: 'watch:set', key: k, on: true, advertiser: w });
          if (r2 && r2.watch) st.watch = r2.watch;
          render();
        });
        return;
      }
      case 'follow': {
        const k = X.watchKeyOf(ad, st.watch);
        const r = k ? await send({ type: 'watch:set', key: k, on: false, advertiser: st.watch[k] }) : await send({ type: 'watch:set', on: true, advertiser: { pageId: ad.pageId, pageName: ad.pageName, pageUrl: ad.pageUrl } });
        if (r && r.watch) st.watch = r.watch;
        flash(k ? 'You stopped following this advertiser.' : 'You follow this advertiser now. New ads will show in Tracking & alerts.');
        break;
      }
      case 'strack': {
        const r = await send({ type: 'search:track', id: b.dataset.sid, track: b.checked });
        if (r && r.searches) st.searches = r.searches;
        return;
      }
      case 'trSave':
      case 'trRun': {
        const tracking = { enabled: $('#tr-on').checked, perDay: Number($('#tr-day').value) || 8, gapMinutes: Number($('#tr-gap').value) || 20 };
        const r = await send({ type: 'settings:set', patch: { tracking } });
        if (r && r.settings) st.settings.tracking = r.settings.tracking;
        if (a === 'trRun') {
          const x = await send({ type: 'tracking:run' });
          flash(x && x.started ? T('Checking now') + ': ' + x.target : T('Could not start') + ': ' + T((x && (x.reason || x.error)) || 'unknown'));
        } else flash('Settings saved.');
        const t = await send({ type: 'tracking:status' });
        if (t && t.tracking) st.tracking = t.tracking;
        break;
      }
      case 'wEdit':
        st.calcWilaya.edit = !st.calcWilaya.edit;
        if (st.calcWilaya.edit) st.calcWilaya.rows = X.wilayaRows(st.settings.delivery || {});
        break;
      case 'wSave': {
        const rows = st.calcWilaya.rows || X.wilayaRows(st.settings.delivery || {});
        const r = await send({ type: 'settings:set', patch: { delivery: Object.assign({}, deliverySettings(), { rows }) } });
        if (r && r.settings) st.settings.delivery = r.settings.delivery;
        st.calcWilaya.edit = false;
        st.calcWilaya.rows = null;
        flash('Wilaya prices saved.');
        break;
      }
      case 'wReset': {
        if (!(await confirmAsk('Put back the example prices and rates for all 58 wilayas?', 'Yes'))) return;
        const r = await send({ type: 'settings:set', patch: { delivery: Object.assign({}, deliverySettings(), { rows: {} }) } });
        if (r && r.settings) st.settings.delivery = r.settings.delivery;
        st.calcWilaya.rows = X.wilayaRows({});
        break;
      }
      case 'calcLanding':
        openLanding(st.calcAd.id);
        return go('landing');
      case 'landingGo':
        openLanding(id);
        closeDrawer();
        return go('landing');
      case 'marketGo':
        st.geo.word = C.guessKeyword(ad);
        st.geo.tr = { ar: '', fr: '', darija: '', en: st.geo.word };
        closeDrawer();
        return go('geo');
      case 'geoTr':
      case 'geoNoAi': {
        const w = ($('#geo-word').value || '').trim();
        if (!w) return flash('Write a product word first.');
        st.geo.word = w;
        if (a === 'geoNoAi') {
          st.geo.tr = { ar: '', fr: '', darija: '', en: w };
          break;
        }
        st.geo.busy = true;
        render();
        const r = await send({ type: 'ai:chat', messages: [{ role: 'system', content: X.TRANSLATE_PROMPT }, { role: 'user', content: w }], maxTokens: 200 });
        st.geo.busy = false;
        st.geo.tr = r && r.ok ? X.parseTranslation(r.text, w) : { ar: '', fr: '', darija: '', en: w };
        if (!r || !r.ok) flash(T((r && r.error) || 'AI is not set up.') + ' ' + T('Showing your word only.'));
        break;
      }
      case 'geoOpen':
        send({ type: 'open', url: C.adLibrarySearchUrl({ query: tr.dataset.w, country: st.settings.homeCountry }) });
        return;
      case 'geoCollectW': {
        const r = await send({ type: 'collect', args: { query: tr.dataset.w, country: st.settings.homeCountry } });
        flash(r && r.ok ? (r.online ? 'Sent to the browser extension. New ads will appear here.' : 'The browser extension is not connected now. It will start when the browser is open with SoukScout.') : (r && r.error) || 'Could not send.');
        return;
      }
      case 'geoShow': {
        const tr0 = st.geo.tr || {};
        const mc = X.marketCheck(st.ads, [tr0.ar, tr0.fr, tr0.darija, tr0.en], st.settings.homeCountry);
        st.selected = new Set(mc.adIds);
        applyPreset('all');
        flash(mc.adIds.length + ' ads selected. Use "Ask AI about selected" or "Export CSV".');
        return go('ads');
      }
      case 'lpTab':
        st.landing.tab = b.dataset.l;
        break;
      case 'lpTpl': {
        const lad = adById(st.landing.adId);
        st.landing.page = X.landingTemplate(lad, { productName: st.landing.name, priceDzd: st.landing.price });
        saveLandingDraft();
        break;
      }
      case 'lpAi': {
        const lad = adById(st.landing.adId);
        if (!lad && !st.landing.name) return flash('Pick a product or write its name first.');
        st.landing.busy = true;
        render();
        const r = await send({ type: 'ai:chat', messages: X.landingRequest(lad || {}, { productName: st.landing.name, priceDzd: st.landing.price }), maxTokens: 2500 });
        st.landing.busy = false;
        const page = r && r.ok ? X.parseLanding(r.text) : null;
        if (page) {
          st.landing.page = page;
          saveLandingDraft();
          flash('Done. Read it and change what you need.');
        } else {
          flash(r && r.ok ? 'The AI answer was not in the right form. Try again.' : T((r && r.error) || 'AI is not set up.'));
          if (!st.landing.page) st.landing.page = X.landingTemplate(lad, { productName: st.landing.name, priceDzd: st.landing.price });
        }
        break;
      }
      case 'lpCopy': {
        const text = X.landingText(st.landing.page, b.dataset.l);
        if (APP && APP.copy) APP.copy(text);
        else if (navigator.clipboard) navigator.clipboard.writeText(text);
        flash('Copied. Paste it into your nqder landing page.');
        return;
      }
      case 'lpHtml':
        downloadFile('landing-' + (st.landing.adId || 'page') + '.html', X.landingHtml(st.landing.page), 'text/html;charset=utf-8');
        return;
      case 'lpJson':
        downloadFile('landing-' + (st.landing.adId || 'page') + '.json', JSON.stringify(st.landing.page, null, 2), 'application/json');
        return;
      case 'lpNote': {
        const lad = adById(st.landing.adId);
        if (!lad) return;
        await updateAd(lad.id, { note: ((lad.note || '') + '\n' + T('Landing page') + ': ' + st.landing.page.ar.headline + ' / ' + st.landing.page.fr.headline).trim() });
        flash('Note saved.');
        return;
      }
      case 'bulkBoard':
        for (const x of st.selected) await updateAd(x, { stage: 'idea' });
        flash('Added to the product board.');
        st.selected.clear();
        break;
      case 'bulkSave':
        for (const x of st.selected) await updateAd(x, { saved: true });
        flash('Saved.');
        st.selected.clear();
        break;
      case 'clearSel':
        st.selected.clear();
        break;
      case 'selAll': {
        const per = st.view === 'grid' ? 60 : 100;
        filtered().slice(st.page * per, st.page * per + per).forEach((x) => (b.checked ? st.selected.add(x.id) : st.selected.delete(x.id)));
        break;
      }
      case 'preset':
        applyPreset(b.dataset.p);
        break;
      case 'presetGo':
        applyPreset(b.dataset.p);
        return go('ads');
      case 'tagF':
        st.f.tag = st.f.tag === b.dataset.t ? '' : b.dataset.t;
        st.page = 0;
        break;
      case 'toggleF':
        st.showFilters = !st.showFilters;
        break;
      case 'resetF':
        st.f = Object.assign(st.f, { minDays: '', minDuplicates: '', minScore: '', keyword: '', exclude: '', advertiser: '', country: 'ALL', mediaType: 'all', activeOnly: false, savedOnly: false, hasPrice: false, startedAfter: '', startedBefore: '', tag: '', newDays: '' });
        st.preset = 'all';
        $('#gsearch').value = '';
        break;
      case 'viewGrid':
      case 'viewTable':
        st.view = a === 'viewGrid' ? 'grid' : 'table';
        localStore('ss-view', st.view);
        break;
      case 'prev':
        st.page = Math.max(0, st.page - 1);
        window.scrollTo(0, 0);
        break;
      case 'next':
        st.page++;
        window.scrollTo(0, 0);
        break;
      case 'openLib':
        send({ type: 'open', url: C.adLibrarySearchUrl({ query: '', country: st.settings.homeCountry }) });
        return;
      case 'exportcsv': {
        const rows = st.selected.size ? st.ads.filter((x) => st.selected.has(x.id)) : filtered();
        downloadFile('soukscout-ads-' + new Date().toISOString().slice(0, 10) + '.csv', C.toCsv(rows), 'text/csv;charset=utf-8');
        return;
      }
      case 'exportjson': {
        const rows = st.selected.size ? st.ads.filter((x) => st.selected.has(x.id)) : filtered();
        downloadFile('soukscout-ads-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(rows, null, 2), 'application/json');
        return;
      }
      case 'aiSel':
        return go('ai');
      case 'watch': {
        const k = tr.dataset.adv;
        const r0 = C.advertiserSummary(st.ads).find((x) => (x.pageId || x.pageName) === k);
        const r = await send({ type: 'watch:toggle', advertiser: { pageId: r0 && r0.pageId, pageName: r0 && r0.pageName, pageUrl: r0 && r0.pageUrl } });
        if (r && r.watch) st.watch = r.watch;
        break;
      }
      case 'wnote': {
        const k = tr.dataset.adv;
        const note = await askText(T('Note about this advertiser:'), (st.watch[k] && st.watch[k].note) || '');
        if (note === null) return;
        const r = await send({ type: 'watch:note', key: k, note });
        if (r && r.watch) st.watch = r.watch;
        break;
      }
      case 'advlib': {
        const k = tr.dataset.adv;
        const r0 = C.advertiserSummary(st.ads).find((x) => (x.pageId || x.pageName) === k);
        const pid = (r0 && r0.pageId) || (st.watch[k] && st.watch[k].pageId);
        send({ type: 'open', url: pid ? C.advertiserUrl(pid, 'ALL') : C.adLibrarySearchUrl({ query: (st.watch[k] && st.watch[k].pageName) || k, country: 'ALL', activeStatus: 'all' }) });
        return;
      }
      case 'advfilter': {
        const k = tr.dataset.adv;
        const r0 = C.advertiserSummary(st.ads).find((x) => (x.pageId || x.pageName) === k);
        applyPreset('all');
        st.f.advertiser = (r0 && (r0.pageName || r0.pageId)) || k;
        st.f.keyword = '';
        $('#gsearch').value = '';
        st.showFilters = true;
        return go('ads');
      }
      case 'clusterShow': {
        const ids = b.closest('[data-cluster]').dataset.cluster.split(',');
        st.selected = new Set(ids);
        applyPreset('all');
        flash(ids.length + ' ads selected. Use "Ask AI about selected" or "Export CSV".');
        return go('ads');
      }
      case 'geoGo':
        send({ type: 'open', url: C.adLibrarySearchUrl({ query: $('#geo-q').value.trim(), country: $('#geo-c').value }) });
        return;
      case 'qsCollect':
      case 'geoCollect': {
        const q = (a === 'qsCollect' ? $('#qs-q') : $('#geo-q')).value.trim();
        if (!q) return flash('Write a product word first.');
        const r = await send({ type: 'collect', args: a === 'qsCollect' ? { query: q, country: $('#qs-c').value, activeStatus: $('#qs-s').value, mediaType: $('#qs-m').value, sort: $('#qs-o').value } : { query: q, country: $('#geo-c').value } });
        flash(r && r.ok ? (r.online ? 'Sent to the browser extension. New ads will appear here.' : 'The browser extension is not connected now. It will start when the browser is open with SoukScout.') : (r && r.error) || 'Could not send.');
        return;
      }
      case 'qsGo':
        send({ type: 'open', url: C.adLibrarySearchUrl({ query: $('#qs-q').value.trim(), country: $('#qs-c').value, activeStatus: $('#qs-s').value, mediaType: $('#qs-m').value, sort: $('#qs-o').value }) });
        return;
      case 'sopen': {
        const s = st.searches.find((x) => x.id === tr.dataset.sid);
        if (s) send({ type: 'open', url: s.url });
        return;
      }
      case 'sdel': {
        const sr = st.searches.find((x) => x.id === tr.dataset.sid);
        if (!(await confirmAsk('Delete the saved search "' + ((sr && sr.name) || '') + '"?'))) return;
        return deleteWithUndo([], 'Saved search deleted.', { searchIds: [tr.dataset.sid] });
      }
      case 'calcDefault': {
        const r = await send({ type: 'settings:set', patch: { calc: calcInputs() } });
        st.settings = D.mergeSettings(r && r.settings);
        st.calcInputs = {};
        flash('Saved as your default numbers.');
        return;
      }
      case 'calcNote': {
        const r = C.computeLandedCost(calcInputs());
        const line = `${T('Profit')}: ${r.netProfitPerDeliveredDzd} DZD/order (${r.netMarginPercent}%), landed ${r.landedCostDzd} DZD, max ad cost ${r.breakEvenCostPerLeadUsd} USD`;
        await updateAd(st.calcAd.id, { note: ((st.calcAd.note || '') + '\n' + line).trim() });
        flash('Note saved.');
        return;
      }
      case 'calcReset':
        st.calcInputs = {};
        st.calcAd = null;
        break;
      case 'q':
        await askAi(P.QUICK[b.dataset.k], b.textContent);
        return;
      case 'ask': {
        const q = $('#ai-q').value.trim();
        if (q) await askAi(q);
        return;
      }
      case 'clearChat':
        st.chat = [];
        break;
      case 'copy': {
        const text = document.getElementById(b.dataset.from).textContent;
        if (APP && APP.copy) APP.copy(text);
        else if (navigator.clipboard) navigator.clipboard.writeText(text);
        flash('Copied.');
        return;
      }
      case 'btest':
        await send({ type: 'bridge:test' });
        await refreshBridge();
        break;
      case 'saveSettings':
        await saveSettingsFromForm();
        return;
      case 'saveAi':
        await saveAi();
        return;
      case 'testAi': {
        await saveAi();
        const r = await send({ type: 'ai:chat', messages: [{ role: 'user', content: 'Reply with the word OK.' }], maxTokens: 10 });
        flash(r && r.ok ? 'AI works: ' + r.text : 'AI test failed: ' + ((r && r.error) || 'no answer'));
        return;
      }
      case 'backup': {
        const r = await send({ type: 'db:export' });
        downloadFile('soukscout-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(r.data), 'application/json');
        return;
      }

    }
    render();
  }

  let rt = null;
  function onInput(e) {
    const t = e.target;
    if (t.id === 'gsearch') {
      st.f.keyword = t.value;
      st.page = 0;
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (!['ads', 'advertisers'].includes(st.tab)) st.tab = 'ads';
        render();
      }, 300);
      return;
    }
    if (t.dataset.f !== undefined && t.dataset.f !== '') {
      st.f[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
      st.page = 0;
      if (e.type === 'change') render();
    } else if (t.id === 'sup-kw') {
      st.supKw = t.value;
    } else if (t.id === 'geo-word') {
      st.geo.word = t.value;
    } else if (t.dataset.gw && st.geo.tr) {
      st.geo.tr[t.dataset.gw] = t.value.trim();
      const row = t.closest('tr');
      if (row) row.dataset.w = t.value.trim();
      if (e.type === 'change') render();
    } else if (t.id === 'lp-ad' && e.type === 'change') {
      saveLandingDraft();
      openLanding(t.value);
      render();
    } else if (t.id === 'lp-name') {
      st.landing.name = t.value;
    } else if (t.id === 'lp-price') {
      st.landing.price = t.value;
    } else if (t.dataset.lp && st.landing.page) {
      const [L, k] = t.dataset.lp.split('.');
      const lines = t.value.split('\n').map((x) => x.trim()).filter(Boolean);
      if (L === 'images') st.landing.page.images = lines;
      else if (k === 'benefits' || k === 'howToUse') st.landing.page[L][k] = lines;
      else if (k === 'faq') {
        const out = [];
        for (let i = 0; i + 1 < lines.length; i += 2) out.push({ q: lines[i], a: lines[i + 1] });
        st.landing.page[L].faq = out;
      } else st.landing.page[L][k] = t.value;
      saveLandingDraft();
    } else if ((t.id === 'w-mode' || t.id === 'w-cust') && e.type === 'change') {
      const delivery = Object.assign({}, st.settings.delivery || {}, { mode: $('#w-mode').value, customerPays: $('#w-cust').checked });
      if (!delivery.rows) delivery.rows = {};
      send({ type: 'settings:set', patch: { delivery } }).then((r) => {
        if (r && r.settings) st.settings.delivery = r.settings.delivery;
        render();
      });
    } else if (t.id === 'w-pick' && e.type === 'change') {
      st.calcWilaya.pick = t.value;
      render();
    } else if (t.dataset.w && st.calcWilaya.rows) {
      const [code, k] = t.dataset.w.split(':');
      if (st.calcWilaya.rows[code]) st.calcWilaya.rows[code][k] = Math.max(0, Number(t.value) || 0);
    } else if (t.id === 'calc-pick' && e.type === 'change') {
      const ad = adById(t.value);
      st.calcAd = ad || null;
      st.calcInputs = {};
      if (ad && ad.price && ad.price.currency === 'DZD') st.calcInputs.sellPriceDzd = ad.price.amount;
      render();
    } else if (t.dataset.c) {
      st.calcInputs[t.dataset.c] = t.type === 'number' ? Number(t.value) : t.value;
      if (e.type === 'change') render();
    } else if (t.dataset.cp) {
      st.calcInputs[t.dataset.cp] = Math.min(100, Math.max(0, Number(t.value) || 0)) / 100;
      if (e.type === 'change') render();
    } else if (t.id === 'ai-preset' && e.type === 'change') {
      const p = D.AI_PRESETS[t.value];
      if (p && t.value !== 'custom') {
        $('#ai-url').value = p.baseUrl;
        $('#ai-model').value = p.model;
      }
    } else if (t.id === 'restore' && e.type === 'change' && t.files[0]) {
      t.files[0].text().then(async (txt) => {
        try {
          const data = JSON.parse(txt);
          const r = await send({ type: 'db:import', data });
          await load();
          render();
          flash('Restored. You now have ' + (r && r.total) + ' ads.');
        } catch (err) {
          flash('This file is not a SoukScout backup.');
        }
      });
    }
  }

  // drag and drop on the product board
  document.addEventListener('dragstart', (e) => {
    const c = e.target.closest && e.target.closest('[data-drag]');
    if (c) e.dataTransfer.setData('text/plain', c.dataset.drag);
  });
  document.addEventListener('dragover', (e) => {
    const col = e.target.closest && e.target.closest('[data-col]');
    if (col) {
      e.preventDefault();
      document.querySelectorAll('.col.over').forEach((x) => x !== col && x.classList.remove('over'));
      col.classList.add('over');
    }
  });
  document.addEventListener('drop', async (e) => {
    const col = e.target.closest && e.target.closest('[data-col]');
    if (!col) return;
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    if (id) {
      await updateAd(id, { stage: col.dataset.col });
      render();
    }
  });

  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
    if (e.key === 'Escape' && st.drawerId) closeDrawer();
    if (e.key === '/' && !typing) {
      e.preventDefault();
      $('#gsearch').focus();
    }
    if (e.key === 'Enter' && e.target.id === 'tag-in') $('[data-a="addtag"]').click();
    if (e.key === 'Enter' && e.target.id === 'geo-word') $('[data-a="geoTr"]').click();
  });

  async function refreshBridge() {
    const r = await send({ type: 'bridge:status' });
    st.bridge = r && r.bridge;
  }

  function applyLanguage() {
    const L = lang();
    document.documentElement.lang = L;
    document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
    document.title = T('SoukScout dashboard');
    $('#lang-btn').textContent = L === 'ar' ? 'EN' : 'ع';
    I.translateDom(document.querySelector('.topbar'), L);
    I.translateDom(document.querySelector('.brand'), L);
  }

  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);
  api.storage.onChanged.addListener((changes) => {
    if (changes.ads || changes.watch || changes.searches || changes.alerts) {
      clearTimeout(load.t);
      load.t = setTimeout(async () => {
        const active = document.activeElement;
        await load();
        if (!active || !/INPUT|TEXTAREA|SELECT/.test(active.tagName)) render();
      }, 1500);
    }
  });
  setInterval(async () => {
    if (document.hidden) return;
    const before = st.bridge && st.bridge.ok;
    await refreshBridge();
    if ((st.bridge && st.bridge.ok) !== before) renderNav();
  }, 20000);

  (async () => {
    document.documentElement.dataset.theme = localStore('ss-theme') || 'light';
    if (APP && APP.onGo) APP.onGo((tab) => go(tab));
    const h = location.hash.replace('#', '');
    if (h === 'welcome') st.tab = 'home';
    else if (h) st.tab = h;
    await load();
    st.f.hideElectronics = st.settings.hideElectronics;
    applyLanguage();
    await refreshBridge();
    render();
  })();
})();
