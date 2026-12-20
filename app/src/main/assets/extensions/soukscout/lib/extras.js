/*
 * SoukScout extras: delivery by wilaya, tracking alerts, market check, landing pages, TikTok.
 * Shared by the extension, the desktop app and the MCP server. Pure functions only.
 */
(function (root, factory) {
  const lib = factory(root.SSCore || (typeof require === 'function' ? require('./core.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.SSExtras = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  // ---------------------------------------------------------------- wilayas
  // The 58 wilayas. Zone letters only pick the EXAMPLE prices below.
  // A = Algiers area, B = north, C = high plains, D = south, E = far south.
  const WILAYAS = [
    [1, 'Adrar', 'أدرار', 'D'], [2, 'Chlef', 'الشلف', 'B'], [3, 'Laghouat', 'الأغواط', 'C'], [4, 'Oum El Bouaghi', 'أم البواقي', 'C'],
    [5, 'Batna', 'باتنة', 'C'], [6, 'Béjaïa', 'بجاية', 'B'], [7, 'Biskra', 'بسكرة', 'C'], [8, 'Béchar', 'بشار', 'D'],
    [9, 'Blida', 'البليدة', 'A'], [10, 'Bouira', 'البويرة', 'B'], [11, 'Tamanrasset', 'تمنراست', 'E'], [12, 'Tébessa', 'تبسة', 'C'],
    [13, 'Tlemcen', 'تلمسان', 'B'], [14, 'Tiaret', 'تيارت', 'C'], [15, 'Tizi Ouzou', 'تيزي وزو', 'B'], [16, 'Alger', 'الجزائر', 'A'],
    [17, 'Djelfa', 'الجلفة', 'C'], [18, 'Jijel', 'جيجل', 'B'], [19, 'Sétif', 'سطيف', 'B'], [20, 'Saïda', 'سعيدة', 'C'],
    [21, 'Skikda', 'سكيكدة', 'B'], [22, 'Sidi Bel Abbès', 'سيدي بلعباس', 'B'], [23, 'Annaba', 'عنابة', 'B'], [24, 'Guelma', 'قالمة', 'B'],
    [25, 'Constantine', 'قسنطينة', 'B'], [26, 'Médéa', 'المدية', 'B'], [27, 'Mostaganem', 'مستغانم', 'B'], [28, "M'Sila", 'المسيلة', 'C'],
    [29, 'Mascara', 'معسكر', 'B'], [30, 'Ouargla', 'ورقلة', 'D'], [31, 'Oran', 'وهران', 'B'], [32, 'El Bayadh', 'البيض', 'C'],
    [33, 'Illizi', 'إليزي', 'E'], [34, 'Bordj Bou Arréridj', 'برج بوعريريج', 'B'], [35, 'Boumerdès', 'بومرداس', 'A'], [36, 'El Tarf', 'الطارف', 'B'],
    [37, 'Tindouf', 'تندوف', 'E'], [38, 'Tissemsilt', 'تيسمسيلت', 'C'], [39, 'El Oued', 'الوادي', 'D'], [40, 'Khenchela', 'خنشلة', 'C'],
    [41, 'Souk Ahras', 'سوق أهراس', 'B'], [42, 'Tipaza', 'تيبازة', 'A'], [43, 'Mila', 'ميلة', 'B'], [44, 'Aïn Defla', 'عين الدفلى', 'B'],
    [45, 'Naâma', 'النعامة', 'C'], [46, 'Aïn Témouchent', 'عين تموشنت', 'B'], [47, 'Ghardaïa', 'غرداية', 'D'], [48, 'Relizane', 'غليزان', 'B'],
    [49, 'Timimoun', 'تيميمون', 'D'], [50, 'Bordj Badji Mokhtar', 'برج باجي مختار', 'E'], [51, 'Ouled Djellal', 'أولاد جلال', 'C'], [52, 'Béni Abbès', 'بني عباس', 'D'],
    [53, 'In Salah', 'عين صالح', 'E'], [54, 'In Guezzam', 'عين قزام', 'E'], [55, 'Touggourt', 'تقرت', 'D'], [56, 'Djanet', 'جانت', 'E'],
    [57, "El M'Ghair", 'المغير', 'D'], [58, 'El Meniaa', 'المنيعة', 'D'],
  ];

  // EXAMPLE numbers only. They are not any delivery company's prices.
  // Put your own carrier's price list and your real rates in the table.
  const ZONE_EXAMPLES = {
    A: { home: 400, desk: 300, ret: 200, confirm: 70, deliver: 80, share: 6 },
    B: { home: 600, desk: 400, ret: 250, confirm: 70, deliver: 75, share: 2.5 },
    C: { home: 750, desk: 500, ret: 300, confirm: 65, deliver: 72, share: 1.5 },
    D: { home: 900, desk: 600, ret: 350, confirm: 60, deliver: 68, share: 0.8 },
    E: { home: 1400, desk: 900, ret: 500, confirm: 55, deliver: 60, share: 0.3 },
  };

  function defaultWilayaRows() {
    const rows = {};
    for (const [code, , , zone] of WILAYAS) rows[code] = Object.assign({}, ZONE_EXAMPLES[zone], code === 16 ? { share: 12 } : {});
    return rows;
  }

  function wilayaRows(saved) {
    const rows = defaultWilayaRows();
    for (const [k, v] of Object.entries((saved && saved.rows) || {})) if (rows[k] && v && typeof v === 'object') Object.assign(rows[k], v);
    return rows;
  }

  /**
   * Profit for each wilaya. base = calculator inputs. del = { mode: 'home'|'desk', customerPays: bool, rows }.
   * Returns rows sorted by profit, plus the order-weighted average.
   */
  function profitByWilaya(base, del) {
    del = del || {};
    const rows = wilayaRows(del);
    const mode = del.mode === 'desk' ? 'desk' : 'home';
    const out = [];
    let wSum = 0;
    let netSum = 0;
    let shareSum = 0;
    let successSum = 0;
    for (const [code, fr, ar, zone] of WILAYAS) {
      const r = rows[code];
      const fee = Number(r[mode]) || 0;
      const confirmRate = Math.min(1, Math.max(0, (Number(r.confirm) || 0) / 100));
      const deliveryRate = Math.min(1, Math.max(0, (Number(r.deliver) || 0) / 100));
      const res = C.computeLandedCost(Object.assign({}, base, { deliveryCostDzd: del.customerPays ? 0 : fee, returnCostDzd: Number(r.ret) || 0, confirmRate, deliveryRate }));
      const share = Math.max(0, Number(r.share) || 0);
      const weight = share * confirmRate * deliveryRate;
      wSum += weight;
      netSum += weight * res.netProfitPerDeliveredDzd;
      shareSum += share;
      successSum += share * confirmRate * deliveryRate;
      out.push({ code, fr, ar, zone, fee, ret: Number(r.ret) || 0, confirm: Math.round(confirmRate * 100), deliver: Math.round(deliveryRate * 100), share, net: res.netProfitPerDeliveredDzd, margin: res.netMarginPercent, verdict: res.verdict, maxCpl: res.breakEvenCostPerLeadUsd });
    }
    out.sort((a, b) => b.net - a.net);
    return {
      mode,
      customerPays: !!del.customerPays,
      rows: out,
      averageNet: wSum ? Math.round(netSum / wSum) : 0,
      averageSuccess: shareSum ? Math.round((successSum / shareSum) * 1000) / 10 : 0,
      losing: out.filter((x) => x.net <= 0).map((x) => x.code),
    };
  }

  // ---------------------------------------------------------------- tracking alerts
  function watchKeyOf(ad, watch) {
    if (!watch) return '';
    if (ad.pageId && watch[ad.pageId]) return ad.pageId;
    if (ad.pageName && watch[ad.pageName]) return ad.pageName;
    return '';
  }

  /**
   * Alerts for one incoming ad. prev = what we had before (or undefined), inc = merged record.
   * ctx: { watch, knownAdvertisers: Set of pageId/pageName that already had ads before this batch, now }
   */
  function alertsFor(prev, inc, ctx) {
    ctx = ctx || {};
    const out = [];
    const wk = watchKeyOf(inc, ctx.watch);
    const base = { adId: String(inc.id), pageId: inc.pageId || '', pageName: inc.pageName || '', at: ctx.now || Date.now(), text: String(inc.title || inc.text || '').slice(0, 140), imageUrl: inc.imageUrl || '' };
    if (!prev && wk && ctx.knownAdvertisers && ctx.knownAdvertisers.has(wk)) out.push(Object.assign({ type: 'new_ad' }, base));
    if (prev && prev.isActive && inc.isActive === false && (wk || prev.saved || prev.stage)) out.push(Object.assign({ type: 'stopped' }, base));
    if (prev && wk && (inc.duplicates || 1) >= (prev.duplicates || 1) + 3) out.push(Object.assign({ type: 'scaling', from: prev.duplicates || 1, to: inc.duplicates }, base));
    return out;
  }

  function knownAdvertisers(adsList) {
    const s = new Set();
    for (const a of adsList) {
      if (a.pageId) s.add(a.pageId);
      if (a.pageName) s.add(a.pageName);
    }
    return s;
  }

  function addAlerts(list, fresh, max) {
    const out = Array.isArray(list) ? list.slice() : [];
    for (const a of fresh) {
      // one alert per ad and type per day is enough
      const day = String(new Date(a.at).toISOString()).slice(0, 10);
      if (out.some((x) => x.adId === a.adId && x.type === a.type && String(new Date(x.at).toISOString()).slice(0, 10) === day)) continue;
      out.unshift(Object.assign({ id: 'al' + a.at.toString(36) + Math.random().toString(36).slice(2, 6), read: false }, a));
    }
    return out.slice(0, max || 500);
  }

  // ---------------------------------------------------------------- market check (geo-arbitrage helper)
  function marketCheck(adsList, words, country) {
    const list = [...new Set((words || []).map((w) => String(w || '').trim()).filter(Boolean))];
    const cc = String(country || 'DZ').toUpperCase();
    const hits = new Map();
    for (const w of list) {
      const found = C.filterAds(adsList, { keyword: w, country: cc });
      for (const a of found) hits.set(a.id, a);
    }
    const found = [...hits.values()];
    const sellers = C.advertiserSummary(found).sort((a, b) => b.ads - a.ads);
    const maxDays = found.reduce((m, a) => Math.max(m, a.daysRunning || 0), 0);
    const active = found.filter((a) => a.isActive).length;
    const n = sellers.length;
    const verdict = n === 0 ? 'open' : n <= 3 ? 'some' : 'crowded';
    return {
      country: cc,
      words: list,
      ads: found.length,
      active,
      advertisers: n,
      maxDays,
      verdict,
      topAdvertisers: sellers.slice(0, 5).map((s) => ({ pageName: s.pageName, pageId: s.pageId, ads: s.ads, maxDays: s.maxDays })),
      adIds: found.slice(0, 200).map((a) => a.id),
    };
  }

  const TRANSLATE_PROMPT =
    'You help an Algerian e-commerce seller. Translate the product search words into the words that Algerian sellers and buyers use in ads. ' +
    'Answer with JSON only, no other text, in this form: {"ar":"Modern Standard Arabic words","fr":"French words","darija":"Algerian Darija words in Arabic letters","en":"English words"}. ' +
    'Keep each value short (1 to 4 words), the way people search.';

  function parseJsonLoose(text) {
    const s = String(text || '');
    const m = s.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch (e) {
      return null;
    }
  }

  function parseTranslation(text, fallback) {
    const j = parseJsonLoose(text) || {};
    const pick = (k) => String(j[k] || '').trim().slice(0, 80);
    return { ar: pick('ar'), fr: pick('fr'), darija: pick('darija'), en: pick('en') || String(fallback || '').trim() };
  }

  // ---------------------------------------------------------------- landing page (for nqder or any store)
  const LANDING_PROMPT =
    'You write landing pages for cash-on-delivery stores in Algeria. Write honest, simple text. Do not invent certificates, medical claims, fake reviews or fake numbers. ' +
    'Answer with JSON only, in this form: {"ar":{"headline":"","subheadline":"","benefits":["","",""],"howToUse":["",""],"offer":"","cta":"","guarantee":"","faq":[{"q":"","a":""}]},' +
    '"fr":{same keys in French},"images":["short description of each photo or video the seller should prepare"]}. ' +
    'Arabic should be easy Arabic that Algerians read; you may use a few Darija words. Give 4 to 6 benefits, 3 to 5 FAQ items and 5 to 8 image ideas.';

  function landingRequest(ad, opts) {
    opts = opts || {};
    const info = {
      product: opts.productName || C.guessKeyword(ad || {}),
      priceDzd: opts.priceDzd || '',
      delivery: opts.delivery || 'Cash on delivery to the 58 wilayas',
      adText: String((ad && (ad.title ? ad.title + '\n' : '') + (ad.text || '')) || '').slice(0, 1500),
      notes: opts.notes || '',
    };
    return [
      { role: 'system', content: LANDING_PROMPT },
      { role: 'user', content: 'Product information (the ad text is from a competitor, use it only to understand the product, do not copy it):\n' + JSON.stringify(info) },
    ];
  }

  function emptyLang() {
    return { headline: '', subheadline: '', benefits: [], howToUse: [], offer: '', cta: '', guarantee: '', faq: [] };
  }

  function cleanLang(x) {
    const o = emptyLang();
    if (!x || typeof x !== 'object') return o;
    const str = (v, n) => String(v || '').trim().slice(0, n || 400);
    o.headline = str(x.headline, 160);
    o.subheadline = str(x.subheadline, 300);
    o.benefits = (Array.isArray(x.benefits) ? x.benefits : []).map((v) => str(v, 200)).filter(Boolean).slice(0, 8);
    o.howToUse = (Array.isArray(x.howToUse) ? x.howToUse : []).map((v) => str(v, 200)).filter(Boolean).slice(0, 6);
    o.offer = str(x.offer, 300);
    o.cta = str(x.cta, 60);
    o.guarantee = str(x.guarantee, 300);
    o.faq = (Array.isArray(x.faq) ? x.faq : []).map((f) => ({ q: str(f && f.q, 200), a: str(f && f.a, 400) })).filter((f) => f.q && f.a).slice(0, 8);
    return o;
  }

  function parseLanding(text) {
    const j = parseJsonLoose(text);
    if (!j) return null;
    return { ar: cleanLang(j.ar), fr: cleanLang(j.fr), images: (Array.isArray(j.images) ? j.images : []).map((v) => String(v || '').trim().slice(0, 200)).filter(Boolean).slice(0, 10) };
  }

  /** A simple draft without AI, so the seller always has something to start from. */
  function landingTemplate(ad, opts) {
    opts = opts || {};
    const name = opts.productName || C.guessKeyword(ad || {}) || 'Product';
    const price = opts.priceDzd ? Number(opts.priceDzd).toLocaleString('en-US') + ' DA' : '';
    return {
      ar: {
        headline: name,
        subheadline: 'الدفع عند الاستلام والتوصيل إلى 58 ولاية',
        benefits: ['جودة مضمونة', 'سهل الاستعمال', 'توصيل سريع', 'الدفع عند الاستلام'],
        howToUse: ['اطلب الآن واترك رقم هاتفك', 'نتصل بك لتأكيد الطلب', 'استلم وادفع عند الباب'],
        offer: price ? 'السعر: ' + price : '',
        cta: 'اطلب الآن',
        guarantee: 'تفحص المنتج قبل الدفع',
        faq: [
          { q: 'كيف أدفع؟', a: 'الدفع نقدا عند الاستلام.' },
          { q: 'كم يستغرق التوصيل؟', a: 'من يوم إلى 5 أيام حسب الولاية.' },
        ],
      },
      fr: {
        headline: name,
        subheadline: 'Paiement à la livraison, livraison 58 wilayas',
        benefits: ['Bonne qualité', 'Facile à utiliser', 'Livraison rapide', 'Paiement à la livraison'],
        howToUse: ['Commandez et laissez votre numéro', 'Nous vous appelons pour confirmer', 'Recevez et payez à la porte'],
        offer: price ? 'Prix : ' + price : '',
        cta: 'Commander maintenant',
        guarantee: 'Vérifiez le produit avant de payer',
        faq: [
          { q: 'Comment payer ?', a: 'En espèces à la livraison.' },
          { q: 'Délai de livraison ?', a: 'De 1 à 5 jours selon la wilaya.' },
        ],
      },
      images: ['Photo principale du produit sur fond blanc', 'Le produit utilisé à la maison', 'Gros plan sur les détails', 'Avant / après', 'Le contenu du colis', 'Courte vidéo de démonstration (15 s)'],
      fromTemplate: true,
    };
  }

  function landingText(page, lang) {
    const x = page && page[lang];
    if (!x) return '';
    const lines = [x.headline, x.subheadline, ''];
    if (x.benefits.length) lines.push(...x.benefits.map((b) => '✅ ' + b), '');
    if (x.howToUse.length) lines.push(...x.howToUse.map((b, i) => i + 1 + '. ' + b), '');
    if (x.offer) lines.push(x.offer);
    if (x.guarantee) lines.push(x.guarantee);
    if (x.cta) lines.push('👉 ' + x.cta);
    if (x.faq.length) lines.push('', ...x.faq.map((f) => '❓ ' + f.q + '\n' + f.a));
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function landingHtml(page) {
    const sec = (lang) => {
      const x = page[lang];
      if (!x || !x.headline) return '';
      const dir = lang === 'ar' ? 'rtl' : 'ltr';
      return `<section dir="${dir}" lang="${lang}">
<h1>${escHtml(x.headline)}</h1>
<p class="sub">${escHtml(x.subheadline)}</p>
${x.benefits.length ? `<ul>${x.benefits.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>` : ''}
${x.howToUse.length ? `<ol>${x.howToUse.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ol>` : ''}
${x.offer ? `<p class="offer">${escHtml(x.offer)}</p>` : ''}
${x.guarantee ? `<p>${escHtml(x.guarantee)}</p>` : ''}
${x.cta ? `<p class="cta">${escHtml(x.cta)}</p>` : ''}
${x.faq.length ? `<dl>${x.faq.map((f) => `<dt>${escHtml(f.q)}</dt><dd>${escHtml(f.a)}</dd>`).join('')}</dl>` : ''}
</section>`;
    };
    return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml((page.ar && page.ar.headline) || (page.fr && page.fr.headline) || 'Landing page')}</title>
<style>body{font-family:system-ui,Arial,sans-serif;max-width:720px;margin:auto;padding:16px;line-height:1.6}section{border-bottom:1px solid #ddd;padding:16px 0}.sub{color:#555}.offer{font-size:1.3em;font-weight:bold}.cta{display:inline-block;background:#1e7d4f;color:#fff;padding:10px 18px;border-radius:8px}dt{font-weight:bold;margin-top:8px}</style></head><body>
${sec('ar')}
${sec('fr')}
${page.images && page.images.length ? `<section><h2>Photos to prepare / الصور</h2><ul>${page.images.map((i) => `<li>${escHtml(i)}</li>`).join('')}</ul></section>` : ''}
</body></html>`;
  }

  // ---------------------------------------------------------------- TikTok
  // TikTok Ad Library (library.tiktok.com) shows ads shown in the EU, EEA, Switzerland, the UK and Turkey only.
  // TikTok Creative Center "Top Ads" shows a list of countries (France, Saudi Arabia, UAE, Turkey, ...), not Algeria.
  const TIKTOK_LIMITS = 'TikTok does not list ads shown in Algeria. SoukScout can read TikTok ads from countries TikTok covers (for example France, Belgium, Saudi Arabia, the UAE or Turkey), which is useful to find products to bring to Algeria.';

  function pick(o, keys) {
    for (const k of keys) {
      const v = k.split('.').reduce((x, p) => (x && x[p] !== undefined ? x[p] : undefined), o);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return undefined;
  }

  function looksTikTokAd(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    const id = pick(o, ['id', 'ad_id', 'material_id', 'adId']);
    if (id === undefined || !/^\d{6,25}$/.test(String(id))) return false;
    const hits = ['ad_title', 'brand_name', 'advertiser_name', 'advertiser', 'first_shown_date', 'last_shown_date', 'like', 'ctr', 'cost', 'video_info', 'videos', 'objective_key', 'industry_key', 'landing_page', 'estimated_audience', 'name'].filter((k) => o[k] !== undefined);
    return hits.length >= 2;
  }

  function findTikTokAds(json, out, depth) {
    out = out || [];
    depth = depth || 0;
    if (!json || typeof json !== 'object' || depth > 8 || out.length > 2000) return out;
    if (Array.isArray(json)) {
      for (const x of json) findTikTokAds(x, out, depth + 1);
      return out;
    }
    if (looksTikTokAd(json)) {
      out.push(json);
      return out;
    }
    for (const v of Object.values(json)) if (v && typeof v === 'object') findTikTokAds(v, out, depth + 1);
    return out;
  }

  const BUDGET = { 1: 'Low', 2: 'Medium', 3: 'High' };

  function tiktokDate(v) {
    const ms = C.toMs(v);
    return ms ? C.isoDate(ms) : '';
  }

  /** Turn one TikTok JSON object into a SoukScout record. source: 'tiktok-cc' or 'tiktok-library'. */
  function normalizeTikTokAd(o, ctx) {
    ctx = ctx || {};
    const now = ctx.now || Date.now();
    const rawId = String(pick(o, ['id', 'ad_id', 'material_id', 'adId']));
    const video = pick(o, ['video_info.video_url.720p', 'video_info.video_url.540p', 'video_info.video_url.480p', 'videos.0.video_url', 'video_url']);
    const cover = pick(o, ['video_info.cover', 'videos.0.cover_img', 'cover', 'image_url', 'images.0.url']);
    const first = tiktokDate(pick(o, ['first_shown_date', 'start_time', 'first_show_time']));
    const last = tiktokDate(pick(o, ['last_shown_date', 'end_time', 'last_show_time']));
    const startMs = first ? Date.parse(first) : null;
    const lastMs = last ? Date.parse(last) : null;
    const isActive = lastMs ? now - lastMs < 3 * 86400000 : true;
    const likes = Number(pick(o, ['like', 'likes', 'digg_count'])) || 0;
    const ctr = pick(o, ['ctr']);
    const ctrLabel = ctr === undefined ? '' : typeof ctr === 'number' ? (ctr <= 1 ? 'CTR ' + Math.round(ctr * 1000) / 10 + '%' : 'Top ' + ctr + '%') : String(ctr);
    const cost = pick(o, ['cost', 'budget']);
    const landing = pick(o, ['landing_page', 'landing_page_url', 'url']);
    const title = pick(o, ['ad_title', 'title', 'name']);
    const brand = pick(o, ['brand_name', 'advertiser_name', 'advertiser.name', 'advertiser', 'business_name']);
    const rec = {
      id: 'tt' + rawId,
      network: 'tiktok',
      source: ctx.source || 'tiktok',
      pageId: String(pick(o, ['advertiser_id', 'advertiser.id', 'brand_id']) || ''),
      pageName: typeof brand === 'string' ? brand : '',
      country: String(ctx.country || pick(o, ['country_code', 'region']) || '').toUpperCase().slice(0, 2),
      title: typeof title === 'string' ? title.slice(0, 500) : '',
      text: String(pick(o, ['ad_text', 'description', 'caption']) || '').slice(0, 4000),
      startDate: first,
      endDate: isActive ? '' : last,
      daysRunning: startMs ? C.daysBetween(startMs, isActive ? now : lastMs) : 0,
      isActive,
      duplicates: 1,
      platforms: ['tiktok'],
      mediaType: video ? 'video' : cover ? 'image' : '',
      imageUrl: typeof cover === 'string' && /^https:/.test(cover) ? cover : '',
      videoUrl: typeof video === 'string' && /^https:/.test(video) ? video : '',
      linkUrl: typeof landing === 'string' && /^https?:/.test(landing) ? landing : '',
      likes,
      ctrLabel,
      budgetLevel: BUDGET[cost] || (typeof cost === 'string' ? cost : ''),
      industry: String(pick(o, ['industry_key', 'industry']) || ''),
      objective: String(pick(o, ['objective_key', 'objective']) || ''),
      audience: String(pick(o, ['estimated_audience', 'audience']) || ''),
    };
    if (rec.source === 'tiktok-cc') rec.sourceUrl = 'https://ads.tiktok.com/business/creativecenter/topads/' + rawId;
    rec.domain = rec.linkUrl ? C.domainOf(rec.linkUrl) : '';
    rec.price = C.extractPrice([rec.title, rec.text].join(' '));
    return rec;
  }

  /** Cards on a TikTok page when the data was not caught from the network (Creative Center shows Likes, CTR, Budget). */
  function parseTikTokCard(text, ctx) {
    const t = String(text || '');
    const likes = (t.match(/([\d.,]+\s*[KkMm]?)\s*\n?\s*Likes/) || [])[1];
    const ctr = (t.match(/(Top\s*\d+\s*%)\s*\n?\s*CTR/i) || [])[1];
    const budget = (t.match(/\b(Low|Medium|High)\s*\n?\s*Budget/i) || [])[1];
    const toNum = (s) => {
      if (!s) return 0;
      const m = String(s).replace(/,/g, '').match(/([\d.]+)\s*([KkMm]?)/);
      if (!m) return 0;
      return Math.round(Number(m[1]) * (/k/i.test(m[2]) ? 1000 : /m/i.test(m[2]) ? 1e6 : 1));
    };
    return { likes: toNum(likes), ctrLabel: ctr ? ctr.replace(/\s+/g, ' ') : '', budgetLevel: budget || '', country: (ctx && ctx.country) || '' };
  }

  return {
    WILAYAS,
    ZONE_EXAMPLES,
    defaultWilayaRows,
    wilayaRows,
    profitByWilaya,
    alertsFor,
    knownAdvertisers,
    addAlerts,
    watchKeyOf,
    marketCheck,
    TRANSLATE_PROMPT,
    parseJsonLoose,
    parseTranslation,
    LANDING_PROMPT,
    landingRequest,
    parseLanding,
    landingTemplate,
    landingText,
    landingHtml,
    TIKTOK_LIMITS,
    looksTikTokAd,
    findTikTokAds,
    normalizeTikTokAd,
    parseTikTokCard,
  };
});
