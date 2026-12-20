/*
 * SoukScout core library.
 * Shared by the extension (content script, background, pages) and the MCP server (Node).
 * Pure functions only: no browser APIs here.
 */
(function (root, factory) {
  const lib = factory();
  if (typeof module === 'object' && module.exports) module.exports = lib;
  else root.SSCore = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DAY = 86400000;
  const VERSION = '1.1.0';

  // ---------------------------------------------------------------- helpers
  function arabicDigitsToLatin(s) {
    return String(s || '')
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  }

  function toMs(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
    if (/^\d+$/.test(String(v))) {
      const n = Number(v);
      return n < 1e12 ? n * 1000 : n;
    }
    const t = Date.parse(v);
    return Number.isNaN(t) ? null : t;
  }

  function daysBetween(startMs, endMs) {
    if (!startMs) return 0;
    return Math.max(0, Math.floor(((endMs || Date.now()) - startMs) / DAY));
  }

  function isoDate(ms) {
    if (!ms) return '';
    return new Date(ms).toISOString().slice(0, 10);
  }

  function stripHtml(s) {
    return String(s || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  function textOf(v) {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (typeof v.text === 'string') return v.text;
    if (v.markup && v.markup.__html) return stripHtml(v.markup.__html);
    return '';
  }

  function cleanTemplate(s) {
    // Dynamic ads contain placeholders like {{product.name}}
    return String(s || '').replace(/\{\{[^}]*\}\}/g, '').trim();
  }

  function domainOf(url) {
    if (!url) return '';
    try {
      let u = new URL(url);
      // Facebook link shim: l.facebook.com/l.php?u=...
      if (/(^|\.)facebook\.com$/.test(u.hostname) && u.searchParams.get('u')) {
        u = new URL(u.searchParams.get('u'));
      }
      return u.hostname.replace(/^www\./, '');
    } catch (e) {
      return '';
    }
  }

  function unshimUrl(url) {
    if (!url) return '';
    try {
      const u = new URL(url);
      if (/(^|\.)facebook\.com$/.test(u.hostname) && u.searchParams.get('u')) return u.searchParams.get('u');
      return url;
    } catch (e) {
      return url;
    }
  }

  // ---------------------------------------------------------------- price parsing
  const CURRENCY_WORDS = [
    ['DZD', ['dzd', 'da', 'دج', 'د.ج', 'د ج', 'دينار', 'dinars', 'dinar']],
    ['EUR', ['€', 'eur', 'euro', 'euros']],
    ['USD', ['$', 'usd', 'us$']],
    ['MAD', ['mad', 'dh', 'dhs', 'درهم']],
    ['TND', ['tnd', 'dt']],
    ['SAR', ['sar', 'ر.س', 'ريال']],
    ['AED', ['aed']],
    ['GBP', ['£', 'gbp']],
  ];
  const CUR_LOOKUP = {};
  const curAlts = [];
  for (const [code, words] of CURRENCY_WORDS) {
    for (const w of words) {
      CUR_LOOKUP[w] = code;
      curAlts.push(w.replace(/[.$]/g, (c) => '\\' + c));
    }
  }
  curAlts.sort((a, b) => b.length - a.length);
  const CUR_RE = '(' + curAlts.join('|') + ')';
  const NUM_RE = '(\\d{1,3}(?:[ .,\\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
  // Number then currency, or currency then number. Boundaries keep "da" from matching inside words.
  const PRICE_RE_A = new RegExp(NUM_RE + '\\s?' + CUR_RE + '(?![a-z\\u0600-\\u06ff])', 'gi');
  const PRICE_RE_B = new RegExp('(?<![a-z\\u0600-\\u06ff])' + CUR_RE + '\\s?' + NUM_RE, 'gi');

  function parseNumber(raw) {
    let s = String(raw).replace(/[\s\u00a0\u202f]/g, '');
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    const lastSep = Math.max(lastDot, lastComma);
    if (lastSep === -1) return Number(s);
    const decimals = s.length - lastSep - 1;
    if (decimals === 3) {
      // all separators are thousands separators
      return Number(s.replace(/[.,]/g, ''));
    }
    const intPart = s.slice(0, lastSep).replace(/[.,]/g, '');
    return Number(intPart + '.' + s.slice(lastSep + 1));
  }

  function extractPrices(text) {
    const t = arabicDigitsToLatin(text);
    const found = [];
    let m;
    PRICE_RE_A.lastIndex = 0;
    while ((m = PRICE_RE_A.exec(t))) {
      const code = CUR_LOOKUP[m[2].toLowerCase()];
      const amount = parseNumber(m[1]);
      if (code && amount > 0) found.push({ amount, currency: code, raw: m[0].trim(), index: m.index });
    }
    PRICE_RE_B.lastIndex = 0;
    while ((m = PRICE_RE_B.exec(t))) {
      const code = CUR_LOOKUP[m[1].toLowerCase()];
      const amount = parseNumber(m[2]);
      if (code && amount > 0 && !found.some((f) => Math.abs(f.index - m.index) < 3)) {
        found.push({ amount, currency: code, raw: m[0].trim(), index: m.index });
      }
    }
    // Drop silly values (percent-like or phone-number-like)
    return found
      .filter((f) => f.amount >= 1 && f.amount < 10000000)
      .sort((a, b) => a.index - b.index)
      .map(({ amount, currency, raw }) => ({ amount, currency, raw }));
  }

  function extractPrice(text) {
    const all = extractPrices(text);
    return all.length ? all[0] : null;
  }

  // ---------------------------------------------------------------- date parsing (DOM fallback)
  const MONTHS = {
    jan: 0, january: 0, janv: 0, janvier: 0, ene: 0, enero: 0, januar: 0, janeiro: 0, 'يناير': 0, 'جانفي': 0, 'كانون الثاني': 0,
    feb: 1, february: 1, fév: 1, févr: 1, fevr: 1, février: 1, fevrier: 1, febrero: 1, februar: 1, fevereiro: 1, 'فبراير': 1, 'فيفري': 1, 'شباط': 1,
    mar: 2, march: 2, mars: 2, marzo: 2, 'märz': 2, março: 2, 'مارس': 2, 'آذار': 2,
    apr: 3, april: 3, avr: 3, avril: 3, abr: 3, abril: 3, 'أبريل': 3, 'ابريل': 3, 'أفريل': 3, 'افريل': 3, 'نيسان': 3,
    may: 4, mai: 4, mayo: 4, maio: 4, 'مايو': 4, 'ماي': 4, 'أيار': 4,
    jun: 5, june: 5, juin: 5, junio: 5, juni: 5, junho: 5, 'يونيو': 5, 'جوان': 5, 'حزيران': 5,
    jul: 6, july: 6, juil: 6, juillet: 6, julio: 6, juli: 6, julho: 6, 'يوليو': 6, 'جويلية': 6, 'تموز': 6,
    aug: 7, august: 7, août: 7, aout: 7, ago: 7, agosto: 7, 'أغسطس': 7, 'اغسطس': 7, 'أوت': 7, 'اوت': 7, 'آب': 7,
    sep: 8, sept: 8, september: 8, septembre: 8, septiembre: 8, setembro: 8, 'سبتمبر': 8, 'أيلول': 8,
    oct: 9, october: 9, octobre: 9, octubre: 9, oktober: 9, outubro: 9, 'أكتوبر': 9, 'اكتوبر': 9, 'تشرين الأول': 9,
    nov: 10, november: 10, novembre: 10, noviembre: 10, novembro: 10, 'نوفمبر': 10, 'تشرين الثاني': 10,
    dec: 11, december: 11, déc: 11, decembre: 11, décembre: 11, dic: 11, diciembre: 11, dezember: 11, dezembro: 11, 'ديسمبر': 11, 'كانون الأول': 11,
  };
  const monthAlts = Object.keys(MONTHS).sort((a, b) => b.length - a.length).map((m) => m.replace(/\./g, '\\.'));
  const MON = '(' + monthAlts.join('|') + ')\\.?';
  // "May 16, 2025" | "16 May 2025" | "16 mai 2025" | "16 مايو 2025"
  const DATE_RE_1 = new RegExp(MON + '\\s+(\\d{1,2}),?\\s+(\\d{4})', 'gi');
  const DATE_RE_2 = new RegExp('(\\d{1,2})\\.?\\s+(?:de\\s+)?' + MON + '\\s+(?:de\\s+)?(\\d{4})', 'gi');

  function findDates(text) {
    const t = arabicDigitsToLatin(text);
    const out = [];
    let m;
    DATE_RE_1.lastIndex = 0;
    while ((m = DATE_RE_1.exec(t))) {
      const mon = MONTHS[m[1].toLowerCase()];
      if (mon !== undefined) out.push({ ms: Date.UTC(+m[3], mon, +m[2]), index: m.index });
    }
    DATE_RE_2.lastIndex = 0;
    while ((m = DATE_RE_2.exec(t))) {
      const mon = MONTHS[m[2].toLowerCase()];
      if (mon !== undefined && !out.some((o) => Math.abs(o.index - m.index) < 4)) {
        out.push({ ms: Date.UTC(+m[3], mon, +m[1]), index: m.index });
      }
    }
    return out.sort((a, b) => a.index - b.index).map((o) => o.ms);
  }

  const LIB_ID_RE = /(?:Library ID|ID de la biblioth[eè]que|ID de biblioth[eè]que|Identificador de la biblioteca|ID da biblioteca|Bibliotheks-ID|معرّ?ف المكتبة|رقم المكتبة)\s*[:：]?\s*(\d{6,25})/i;
  const DUP_RE = /(\d+)\s*(?:ads?|annonces?|anuncios?|publicités?|إعلانات|إعلانًا|إعلانا|إعلان)\s+(?:use|utilisent|usan|utilizam|تستخدم|يستخدم)/i;
  const DUP_RE_AR = /(?:تستخدم|يستخدم)\s+(\d+)\s*(?:إعلانات|إعلان)/;

  /** Parse the visible text of one Ad Library card (fallback when no network data). */
  function parseCardText(text, now) {
    const t = arabicDigitsToLatin(text || '');
    const idm = t.match(LIB_ID_RE) || t.match(/\b(\d{13,20})\b/);
    const dates = findDates(t);
    const startMs = dates[0] || null;
    const endMs = dates[1] || null;
    let dup = 1;
    const dm = t.match(DUP_RE) || t.match(DUP_RE_AR);
    if (dm) dup = Math.max(1, parseInt(dm[1], 10));
    const lower = t.toLowerCase();
    const isActive = /\bactive\b|\bactive\s*$|\bactif\b|\bactiva\b|\bنشط\b|نشط/.test(lower) && !/\binactive\b|\binactif\b|\binactiva\b|غير نشط/.test(lower);
    const daysM = t.match(/(\d+)\s*(?:days|jours|días|dias|يوم|أيام|ايام)/i);
    let days = daysBetween(startMs, isActive ? now || Date.now() : endMs || now || Date.now());
    if (daysM && !startMs) days = parseInt(daysM[1], 10);
    return {
      id: idm ? idm[1] : null,
      startMs,
      endMs: isActive ? null : endMs,
      isActive,
      duplicates: dup,
      daysRunning: days,
    };
  }

  // ---------------------------------------------------------------- network payloads
  function parsePayloadText(text) {
    if (!text || typeof text !== 'string') return [];
    const s = text.replace(/^\s*for\s*\(;;\);\s*/, '');
    const out = [];
    try {
      out.push(JSON.parse(s));
      return out;
    } catch (e) {
      /* may be several JSON documents, one per line */
    }
    for (const line of s.split(/\n(?=\s*[\[{])/)) {
      const l = line.trim().replace(/^for\s*\(;;\);\s*/, '');
      if (!l) continue;
      try {
        out.push(JSON.parse(l));
      } catch (e) {
        /* ignore */
      }
    }
    return out;
  }

  /** Walk any JSON tree and collect objects that look like Ad Library ads. */
  function extractAdNodes(root) {
    const found = new Map();
    const stack = [[root, 0]];
    const seen = new Set();
    while (stack.length) {
      const [node, depth] = stack.pop();
      if (!node || typeof node !== 'object' || depth > 60 || seen.has(node)) continue;
      seen.add(node);
      if (!Array.isArray(node) && (node.ad_archive_id || node.adArchiveID)) {
        const id = String(node.ad_archive_id || node.adArchiveID);
        const prev = found.get(id);
        const richness = (n) => (n.snapshot ? 2 : 0) + (n.start_date ? 1 : 0) + (n.page_name ? 1 : 0);
        if (!prev || richness(node) > richness(prev)) found.set(id, node);
      }
      const vals = Array.isArray(node) ? node : Object.values(node);
      for (const v of vals) if (v && typeof v === 'object') stack.push([v, depth + 1]);
    }
    return [...found.values()];
  }

  function firstOf(arr, keys) {
    if (!Array.isArray(arr)) return '';
    for (const it of arr) {
      if (!it) continue;
      for (const k of keys) if (it[k]) return it[k];
    }
    return '';
  }

  /** Turn a raw Ad Library ad object into a SoukScout record. */
  function normalizeNetworkAd(node, ctx) {
    ctx = ctx || {};
    const now = ctx.now || Date.now();
    const s = node.snapshot || {};
    const cards = Array.isArray(s.cards) ? s.cards : [];
    const c0 = cards[0] || {};
    const text = cleanTemplate(textOf(s.body) || textOf(c0.body) || '');
    const title = cleanTemplate(textOf(s.title) || textOf(c0.title) || '');
    const linkUrl = unshimUrl(s.link_url || c0.link_url || '');
    const imageUrl =
      firstOf(s.images, ['original_image_url', 'resized_image_url']) ||
      firstOf(cards, ['original_image_url', 'resized_image_url']) ||
      firstOf(s.videos, ['video_preview_image_url']) ||
      firstOf(cards, ['video_preview_image_url']) ||
      '';
    const videoUrl = firstOf(s.videos, ['video_hd_url', 'video_sd_url']) || firstOf(cards, ['video_hd_url', 'video_sd_url']) || '';
    const startMs = toMs(node.start_date || node.startDate);
    const endMs = toMs(node.end_date || node.endDate);
    const isActive = node.is_active !== undefined ? !!node.is_active : node.isActive !== undefined ? !!node.isActive : !endMs || endMs > now;
    const platforms = (node.publisher_platform || node.publisherPlatform || [])
      .map((p) => String(p).toLowerCase())
      .filter(Boolean);
    const mediaType = videoUrl ? 'video' : cards.length > 1 ? 'carousel' : imageUrl ? 'image' : 'other';
    const pageId = String(node.page_id || s.page_id || node.pageID || '');
    const pageName = node.page_name || s.page_name || node.pageName || '';
    const fullText = [title, text, s.caption || '', s.link_description || ''].join('\n');
    const rec = {
      id: String(node.ad_archive_id || node.adArchiveID),
      pageId,
      pageName,
      pageUrl: s.page_profile_uri || (pageId ? 'https://www.facebook.com/' + pageId : ''),
      pageLikes: Number(s.page_like_count || 0) || 0,
      country: (ctx.country || '').toUpperCase(),
      query: ctx.query || '',
      isActive,
      startDate: isoDate(startMs),
      endDate: isActive ? '' : isoDate(endMs),
      daysRunning: daysBetween(startMs, isActive ? now : endMs || now),
      duplicates: Math.max(1, Number(node.collation_count || node.collationCount || 1) || 1),
      collationId: node.collation_id ? String(node.collation_id) : '',
      platforms,
      displayFormat: s.display_format || '',
      mediaType,
      text,
      title,
      cta: s.cta_text || c0.cta_text || '',
      linkUrl,
      domain: domainOf(linkUrl) || String(s.caption || '').toLowerCase(),
      imageUrl,
      videoUrl,
      price: extractPrice(fullText),
      source: 'network',
    };
    return rec;
  }

  // ---------------------------------------------------------------- scoring
  /**
   * Winning score 0..100.
   *  - days running: up to 45 points (log scale, 90+ days = full)
   *  - same creative used in many ads (scaling): up to 35 points (20+ = full)
   *  - still active: 10 points
   *  - number of platforms: up to 5 points
   *  - advertiser has many ads in your data: up to 5 points
   */
  function computeScore(ad, ctx) {
    ctx = ctx || {};
    const days = Math.max(0, ad.daysRunning || 0);
    const dup = Math.max(1, ad.duplicates || 1);
    const daysPts = Math.min(1, Math.log(1 + days) / Math.log(1 + 90)) * 45;
    let dupPts = Math.min(1, Math.log(dup) / Math.log(20)) * 35;
    if (ad.network === 'tiktok') {
      // TikTok shows no "same creative" count. Use likes and the click-rate rank instead.
      const likes = Math.max(0, Number(ad.likes) || 0);
      const top = Number(String(ad.ctrLabel || '').replace(/[^\d.]/g, '')) || 0; // "Top 23%"
      dupPts = Math.max(dupPts, Math.min(1, Math.log(1 + likes) / Math.log(1 + 100000)) * 20 + (top ? ((100 - Math.min(100, top)) / 100) * 15 : 0));
    }
    const activePts = ad.isActive ? 10 : 0;
    const platPts = (Math.min(4, (ad.platforms || []).length) / 4) * 5;
    const advN = Math.max(0, ctx.advertiserAdCount || 0);
    const advPts = Math.min(1, Math.log(1 + advN) / Math.log(1 + 30)) * 5;
    const score = Math.round(daysPts + dupPts + activePts + platPts + advPts);
    return { score, label: scoreLabel(score), parts: { days: Math.round(daysPts), duplicates: Math.round(dupPts), active: activePts, platforms: Math.round(platPts), advertiser: Math.round(advPts) } };
  }

  function scoreLabel(score) {
    if (score >= 70) return 'winning';
    if (score >= 50) return 'promising';
    if (score >= 30) return 'testing';
    return 'new';
  }

  function advertiserCounts(ads) {
    const m = {};
    for (const a of ads) {
      const k = a.pageId || a.pageName;
      if (k) m[k] = (m[k] || 0) + 1;
    }
    return m;
  }

  function rescoreAll(ads) {
    const counts = advertiserCounts(ads);
    for (const a of ads) {
      const r = computeScore(a, { advertiserAdCount: counts[a.pageId || a.pageName] || 0 });
      a.score = r.score;
      a.scoreLabel = r.label;
    }
    return ads;
  }

  // ---------------------------------------------------------------- merge
  /** Merge a freshly seen record into an existing one, keeping user data. */
  function mergeAd(prev, next, now) {
    now = now || Date.now();
    if (!prev) {
      const fresh = Object.assign({ firstSeen: now, lastSeen: now, seenCount: 1, saved: false, tags: [], note: '' }, next);
      fresh.history = addHistory(next.history, fresh, now);
      return fresh;
    }
    const out = Object.assign({}, prev);
    for (const [k, v] of Object.entries(next)) {
      if (v === '' || v === null || v === undefined) continue;
      if (Array.isArray(v) && !v.length) continue;
      if (next.source === 'dom' && prev.source === 'network' && ['text', 'title', 'imageUrl', 'linkUrl', 'pageName', 'pageId', 'platforms', 'mediaType', 'domain', 'price'].includes(k)) continue;
      out[k] = v;
    }
    if (prev.source === 'network') out.source = 'network';
    out.firstSeen = prev.firstSeen || now;
    out.lastSeen = now;
    out.seenCount = (prev.seenCount || 1) + (now - (prev.lastSeen || 0) > 3600000 ? 1 : 0);
    out.saved = !!prev.saved;
    out.tags = prev.tags || [];
    out.note = prev.note || '';
    out.stage = prev.stage || '';
    out.history = addHistory(mergeHistory(prev.history, next.history), out, now);
    return out;
  }

  // one small line per day: is the ad active, how many days, how many copies
  const HISTORY_DAYS = 120;
  function addHistory(list, ad, now) {
    const d = isoDate(now || Date.now());
    const h = Array.isArray(list) ? list.slice() : [];
    const entry = { d, a: ad.isActive === false ? 0 : 1, days: ad.daysRunning || 0, dup: ad.duplicates || 1 };
    if (h.length && h[h.length - 1].d === d) h[h.length - 1] = entry;
    else h.push(entry);
    return h.slice(-HISTORY_DAYS);
  }

  function mergeHistory(a, b) {
    const m = new Map();
    for (const e of (a || []).concat(b || [])) if (e && e.d) m.set(e.d, e);
    return [...m.values()].sort((x, y) => (x.d < y.d ? -1 : 1)).slice(-HISTORY_DAYS);
  }

  // ---------------------------------------------------------------- filters
  const ELECTRONICS_WORDS = [
    'battery', 'batteries', 'rechargeable', 'recharge', 'usb', 'charger', 'charging', 'electric', 'electronic', 'bluetooth', 'wireless', 'led', 'power bank', 'powerbank', 'solar', 'volt', 'watt', 'mah', 'cordless', 'plug',
    'batterie', 'chargeur', 'électrique', 'electrique', 'électronique', 'sans fil', 'solaire',
    'بطارية', 'بطاريه', 'شاحن', 'شحن', 'كهربائي', 'كهربائية', 'لاسلكي', 'إلكتروني', 'الكتروني', 'بلوتوث',
  ];

  function hasWord(hay, w) {
    if (/^[a-z0-9 ]+$/.test(w)) return new RegExp('(^|[^a-z0-9])' + w.replace(/ /g, '\\s') + '($|[^a-z0-9])').test(hay);
    return hay.indexOf(w) !== -1;
  }

  function looksElectronic(ad, words) {
    const hay = [ad.title, ad.text, ad.domain].join(' ').toLowerCase();
    return (words || ELECTRONICS_WORDS).some((w) => hasWord(hay, w.toLowerCase()));
  }

  function splitWords(s) {
    return String(s || '')
      .toLowerCase()
      .split(/[,\n]/)
      .map((w) => w.trim())
      .filter(Boolean);
  }

  /** f: {minDays,maxDays,minDuplicates,minScore,activeOnly,keyword,exclude,advertiser,country,mediaType,hasPrice,startedAfter,startedBefore,savedOnly,hideElectronics,electronicsWords} */
  function filterAds(ads, f) {
    f = f || {};
    const kw = splitWords(f.keyword);
    const ex = splitWords(f.exclude);
    const adv = String(f.advertiser || '').toLowerCase().trim();
    return ads.filter((a) => {
      if (f.minDays && (a.daysRunning || 0) < +f.minDays) return false;
      if (f.maxDays && (a.daysRunning || 0) > +f.maxDays) return false;
      if (f.minDuplicates && (a.duplicates || 1) < +f.minDuplicates) return false;
      if (f.minScore && (a.score || 0) < +f.minScore) return false;
      if (f.activeOnly && !a.isActive) return false;
      if (f.savedOnly && !a.saved) return false;
      if (f.network === 'tiktok' && a.network !== 'tiktok') return false;
      if (f.network === 'meta' && a.network === 'tiktok') return false;
      if (f.stage && (f.stage === 'any' ? !a.stage : a.stage !== f.stage)) return false;
      if (f.tag && !(a.tags || []).includes(f.tag)) return false;
      if (f.newDays && (!a.startDate || Date.now() - Date.parse(a.startDate) > f.newDays * DAY)) return false;
      if (f.hasPrice && !a.price) return false;
      if (f.country && f.country !== 'ALL' && (a.country || '') !== String(f.country).toUpperCase()) return false;
      if (f.mediaType && f.mediaType !== 'all' && a.mediaType !== f.mediaType) return false;
      if (f.startedAfter && (!a.startDate || a.startDate < f.startedAfter)) return false;
      if (f.startedBefore && (!a.startDate || a.startDate > f.startedBefore)) return false;
      if (adv && !String(a.pageName || '').toLowerCase().includes(adv) && String(a.pageId) !== adv) return false;
      const hay = [a.title, a.text, a.pageName, a.domain, a.note, (a.tags || []).join(' ')].join(' ').toLowerCase();
      if (kw.length && !kw.every((w) => hay.includes(w))) return false;
      if (ex.length && ex.some((w) => hay.includes(w))) return false;
      if (f.hideElectronics && looksElectronic(a, f.electronicsWords)) return false;
      return true;
    });
  }

  function sortAds(ads, by) {
    const arr = ads.slice();
    const cmp = {
      score: (a, b) => (b.score || 0) - (a.score || 0) || (b.daysRunning || 0) - (a.daysRunning || 0),
      days: (a, b) => (b.daysRunning || 0) - (a.daysRunning || 0),
      duplicates: (a, b) => (b.duplicates || 1) - (a.duplicates || 1) || (b.daysRunning || 0) - (a.daysRunning || 0),
      newest: (a, b) => String(b.startDate || '').localeCompare(String(a.startDate || '')),
      oldest: (a, b) => String(a.startDate || '9').localeCompare(String(b.startDate || '9')),
      lastSeen: (a, b) => (b.lastSeen || 0) - (a.lastSeen || 0),
    }[by || 'score'];
    return cmp ? arr.sort(cmp) : arr;
  }

  // ---------------------------------------------------------------- advertisers & products
  function advertiserSummary(ads) {
    const m = new Map();
    for (const a of ads) {
      const k = a.pageId || a.pageName;
      if (!k) continue;
      let r = m.get(k);
      if (!r) {
        r = { pageId: a.pageId, pageName: a.pageName, pageUrl: a.pageUrl, ads: 0, activeAds: 0, maxDays: 0, totalDays: 0, totalDuplicates: 0, bestScore: 0, countries: new Set(), domains: new Set() };
        m.set(k, r);
      }
      r.ads++;
      if (a.isActive) r.activeAds++;
      r.maxDays = Math.max(r.maxDays, a.daysRunning || 0);
      r.totalDays += a.daysRunning || 0;
      r.totalDuplicates += a.duplicates || 1;
      r.bestScore = Math.max(r.bestScore, a.score || 0);
      if (a.country) r.countries.add(a.country);
      if (a.domain) r.domains.add(a.domain);
    }
    return [...m.values()]
      .map((r) => Object.assign(r, { avgDays: Math.round(r.totalDays / r.ads), countries: [...r.countries], domains: [...r.domains] }))
      .sort((a, b) => b.bestScore - a.bestScore || b.ads - a.ads);
  }

  const STOP = new Set(
    ('the and for you your with this that our are now get new all only free best order shop buy price delivery offer today limited ' +
      'des les une pour avec vous votre est dans sur par plus ou et le la de du un en au aux promo prix livraison gratuite offre commande commander commandez maintenant seulement qualité qualite disponible stock wilaya wilayas toutes partout algerie algérie ' +
      'من في على مع هذا هذه عن الى إلى لكم لك هو هي ما لا او أو الان الآن التوصيل توصيل لجميع جميع الولايات ولاية السعر سعر عرض اطلب اطلبي فقط مجاني مجانا متوفر الجزائر خاص تخفيض').split(' ')
  );

  function tokens(ad) {
    const words = cleanTemplate([ad.title, ad.text].join(' '))
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[\d\p{P}\p{S}]+/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w));
    return [...new Set(words)].slice(0, 25);
  }

  function productKey(ad) {
    const t = tokens(ad).slice(0, 10).sort();
    return t.length >= 3 ? t.join(' ') : '';
  }

  function similar(a, b) {
    if (a.length < 2 || b.length < 2) return false;
    const sb = new Set(b);
    let inter = 0;
    for (const w of a) if (sb.has(w)) inter++;
    const union = a.length + b.length - inter;
    return inter >= 3 && inter / union >= 0.4;
  }

  /** Groups ads that look like the same product (similar words, or same website) sold by different advertisers. */
  function productClusters(ads, minAdvertisers) {
    minAdvertisers = minAdvertisers || 2;
    const list = sortAds(ads, 'score').slice(0, 2500);
    const toks = list.map(tokens);
    const parent = list.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const index = new Map(); // token -> ad indexes (limits comparisons)
    toks.forEach((t, i) => t.forEach((w) => (index.has(w) ? index.get(w).push(i) : index.set(w, [i]))));
    for (let i = 0; i < list.length; i++) {
      const cand = new Set();
      for (const w of toks[i]) {
        const arr = index.get(w);
        if (arr.length > 300) continue; // too common to help
        for (const j of arr) if (j > i) cand.add(j);
      }
      for (const j of cand) if (similar(toks[i], toks[j])) parent[find(i)] = find(j);
    }
    const groups = new Map();
    list.forEach((a, i) => {
      const k = 't:' + find(i);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
      if (a.domain && !/facebook|instagram|wa\.me|whatsapp|messenger|youcan|shopify|linktr/.test(a.domain)) {
        const d = 'd:' + a.domain;
        if (!groups.has(d)) groups.set(d, []);
        groups.get(d).push(a);
      }
    });
    const out = [];
    for (const [key, items] of groups) {
      const advertisers = new Set(items.map((a) => a.pageId || a.pageName));
      if (key.startsWith('t:') && advertisers.size < minAdvertisers) continue;
      if (key.startsWith('d:') && items.length < 2) continue;
      const best = items[0];
      out.push({
        key,
        type: key.startsWith('d:') ? 'same website' : 'similar text',
        label: key.startsWith('d:') ? key.slice(2) : (best.title || best.text || '').slice(0, 80),
        ads: items.length,
        advertisers: advertisers.size,
        countries: [...new Set(items.map((a) => a.country).filter(Boolean))],
        bestScore: best.score || 0,
        maxDays: Math.max(...items.map((a) => a.daysRunning || 0)),
        totalDuplicates: items.reduce((s, a) => s + (a.duplicates || 1), 0),
        sampleId: best.id,
        imageUrl: best.imageUrl,
        ids: items.map((a) => a.id),
      });
    }
    return out.sort((a, b) => b.bestScore - a.bestScore || b.advertisers - a.advertisers);
  }

  /** Geo-arbitrage: products winning in other countries that you have not seen in the home country. */
  function geoGaps(ads, home, minScore) {
    home = (home || 'DZ').toUpperCase();
    minScore = minScore || 50;
    const homeAds = ads.filter((a) => a.country === home);
    const homeToks = homeAds.map(tokens);
    const homeDomains = new Set(homeAds.map((a) => a.domain).filter(Boolean));
    return sortAds(
      ads.filter((a) => {
        if (!a.country || a.country === home || (a.score || 0) < minScore) return false;
        if (a.domain && homeDomains.has(a.domain)) return false;
        const t = tokens(a);
        return !homeToks.some((h) => similar(t, h));
      }),
      'score'
    );
  }

  // ---------------------------------------------------------------- URL builders
  function adLibrarySearchUrl(p) {
    p = p || {};
    const u = new URL('https://www.facebook.com/ads/library/');
    u.searchParams.set('active_status', p.activeStatus || 'active');
    u.searchParams.set('ad_type', 'all');
    u.searchParams.set('is_targeted_country', 'false');
    u.searchParams.set('country', (p.country || 'DZ').toUpperCase());
    u.searchParams.set('media_type', p.mediaType || 'all');
    if (p.pageId) {
      u.searchParams.set('view_all_page_id', p.pageId);
      u.searchParams.set('search_type', 'page');
    } else {
      u.searchParams.set('q', p.query || '');
      u.searchParams.set('search_type', p.exactPhrase ? 'keyword_exact_phrase' : 'keyword_unordered');
    }
    if (p.startMin) u.searchParams.set('start_date[min]', p.startMin);
    if (p.startMax) u.searchParams.set('start_date[max]', p.startMax);
    if (p.sort === 'impressions') {
      u.searchParams.set('sort_data[direction]', 'desc');
      u.searchParams.set('sort_data[mode]', 'total_impressions');
    } else if (p.sort === 'recent') {
      u.searchParams.set('sort_data[direction]', 'desc');
      u.searchParams.set('sort_data[mode]', 'relevancy_monthly_grouped');
    }
    return u.toString();
  }

  function advertiserUrl(pageId, country) {
    return adLibrarySearchUrl({ pageId, country: country || 'ALL', activeStatus: 'all' });
  }

  function adUrl(id) {
    return 'https://www.facebook.com/ads/library/?id=' + encodeURIComponent(id);
  }

  function sourcingLinks(keyword, imageUrl) {
    const k = encodeURIComponent(String(keyword || '').trim());
    const links = {
      '1688': 'https://s.1688.com/selloffer/offer_search.htm?charset=utf8&keywords=' + k,
      alibaba: 'https://www.alibaba.com/trade/search?SearchText=' + k,
      googleShopping: 'https://www.google.com/search?tbm=shop&q=' + k,
    };
    if (imageUrl) links.googleLens = 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(imageUrl);
    return links;
  }

  /** A short search phrase for suppliers, from the ad title or first line. */
  function guessKeyword(ad) {
    const base = cleanTemplate(ad.title || '') || cleanTemplate(String(ad.text || '').split('\n')[0]);
    return base
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '')
      .replace(/[!?.:;،|*#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 6)
      .join(' ');
  }

  // ---------------------------------------------------------------- landed cost / COD profit
  const CALC_DEFAULTS = {
    unitPrice: 0,
    unitCurrency: 'CNY', // CNY | USD | DZD
    usdToDzd: 275,
    cnyToDzd: 38.5,
    weightKg: 0.3,
    shippingPerKgDzd: 6000,
    extraPerUnitDzd: 0, // packaging, customs, local transport
    sellPriceDzd: 0,
    deliveryCostDzd: 0, // delivery fee you pay per delivered order (0 if the customer pays it)
    returnCostDzd: 0, // fee you pay when an order is refused / returned
    confirmRate: 0.7, // share of leads that confirm on the phone (example value)
    deliveryRate: 0.75, // share of confirmed orders that are delivered and paid (example value)
    costPerLeadUsd: 1, // ad spend for one order request (example value)
    budgetUsd: 1000,
  };

  function round(n, d) {
    const f = Math.pow(10, d || 0);
    return Math.round((Number(n) || 0) * f) / f;
  }

  function computeLandedCost(input) {
    const p = Object.assign({}, CALC_DEFAULTS);
    for (const [k, v] of Object.entries(input || {})) if (v !== undefined && v !== null && v !== '') p[k] = v;
    for (const k of Object.keys(CALC_DEFAULTS)) if (k !== 'unitCurrency') p[k] = Number(p[k]) || 0;
    const cur = String(p.unitCurrency || 'CNY').toUpperCase();
    const rate = cur === 'USD' ? p.usdToDzd : cur === 'DZD' ? 1 : p.cnyToDzd;
    const unitCostDzd = p.unitPrice * rate;
    const shippingDzd = p.weightKg * p.shippingPerKgDzd;
    const landedDzd = unitCostDzd + shippingDzd + p.extraPerUnitDzd;
    const grossPerDelivered = p.sellPriceDzd - landedDzd - p.deliveryCostDzd;
    const success = Math.max(0.0001, p.confirmRate * p.deliveryRate);
    const adPerLeadDzd = p.costPerLeadUsd * p.usdToDzd;
    const adPerDelivered = adPerLeadDzd / success;
    const failedPerDelivered = (p.confirmRate * (1 - p.deliveryRate)) / success;
    const returnPerDelivered = failedPerDelivered * p.returnCostDzd;
    const netPerDelivered = grossPerDelivered - adPerDelivered - returnPerDelivered;
    const breakEvenCplUsd = ((grossPerDelivered - returnPerDelivered) * success) / Math.max(0.0001, p.usdToDzd);
    const leads = p.costPerLeadUsd > 0 ? p.budgetUsd / p.costPerLeadUsd : 0;
    const delivered = leads * success;
    const out = {
      inputs: p,
      unitCostDzd: round(unitCostDzd),
      shippingPerUnitDzd: round(shippingDzd),
      landedCostDzd: round(landedDzd),
      landedCostUsd: round(landedDzd / p.usdToDzd, 2),
      grossProfitPerDeliveredDzd: round(grossPerDelivered),
      adCostPerDeliveredDzd: round(adPerDelivered),
      returnCostPerDeliveredDzd: round(returnPerDelivered),
      netProfitPerDeliveredDzd: round(netPerDelivered),
      netMarginPercent: p.sellPriceDzd ? round((netPerDelivered / p.sellPriceDzd) * 100, 1) : 0,
      priceToLandedRatio: landedDzd ? round(p.sellPriceDzd / landedDzd, 2) : 0,
      breakEvenCostPerLeadUsd: round(breakEvenCplUsd, 2),
      budget: {
        budgetUsd: p.budgetUsd,
        leads: Math.round(leads),
        confirmedOrders: Math.round(leads * p.confirmRate),
        deliveredOrders: Math.round(delivered),
        totalProfitDzd: round(delivered * netPerDelivered),
        totalProfitUsd: round((delivered * netPerDelivered) / p.usdToDzd, 0),
        stockToImport: Math.ceil(leads * p.confirmRate),
        stockCostDzd: round(Math.ceil(leads * p.confirmRate) * landedDzd),
      },
    };
    out.verdict = netPerDelivered <= 0 ? 'loss' : out.netMarginPercent >= 25 ? 'good' : out.netMarginPercent >= 12 ? 'ok' : 'thin';
    return out;
  }

  // ---------------------------------------------------------------- export
  const STAGES = ['idea', 'testing', 'winner', 'dropped'];
  const CSV_COLUMNS = ['id', 'network', 'stage', 'score', 'scoreLabel', 'daysRunning', 'duplicates', 'isActive', 'startDate', 'endDate', 'country', 'pageName', 'pageId', 'mediaType', 'platforms', 'title', 'text', 'cta', 'domain', 'linkUrl', 'price', 'imageUrl', 'videoUrl', 'saved', 'tags', 'note', 'query', 'firstSeen', 'lastSeen'];

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    if (Array.isArray(v)) v = v.join('|');
    else if (typeof v === 'object') v = v.amount !== undefined ? v.amount + ' ' + v.currency : JSON.stringify(v);
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formulas
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(rows, columns) {
    columns = columns || CSV_COLUMNS;
    const lines = [columns.join(',')];
    for (const r of rows) {
      lines.push(
        columns
          .map((c) => {
            let v = r[c];
            if ((c === 'firstSeen' || c === 'lastSeen') && v) v = new Date(v).toISOString();
            return csvCell(v);
          })
          .join(',')
      );
    }
    return '\ufeff' + lines.join('\r\n');
  }

  /** Short version of an ad for AI prompts and MCP answers. */
  function compactAd(a, textLen) {
    textLen = textLen || 300;
    return {
      id: a.id,
      score: a.score,
      label: a.scoreLabel,
      days: a.daysRunning,
      duplicates: a.duplicates,
      active: a.isActive,
      started: a.startDate,
      country: a.country,
      advertiser: a.pageName,
      pageId: a.pageId,
      media: a.mediaType,
      platforms: a.platforms,
      title: a.title,
      text: String(a.text || '').slice(0, textLen),
      price: a.price ? a.price.amount + ' ' + a.price.currency : '',
      domain: a.domain,
      landing: a.linkUrl,
      image: a.imageUrl,
      saved: !!a.saved,
      stage: a.stage || '',
      tags: a.tags,
      note: a.note,
      adLibraryUrl: a.network === 'tiktok' ? a.linkUrl || '' : adUrl(a.id),
      network: a.network || 'meta',
      tiktok: a.network === 'tiktok' ? { likes: a.likes, ctr: a.ctrLabel, budget: a.budgetLevel } : undefined,
    };
  }

  const COUNTRIES = [
    ['DZ', 'Algeria'], ['FR', 'France'], ['MA', 'Morocco'], ['TN', 'Tunisia'], ['EG', 'Egypt'], ['SA', 'Saudi Arabia'], ['AE', 'UAE'], ['KW', 'Kuwait'], ['QA', 'Qatar'], ['LY', 'Libya'], ['IQ', 'Iraq'], ['JO', 'Jordan'],
    ['US', 'United States'], ['GB', 'United Kingdom'], ['BE', 'Belgium'], ['DE', 'Germany'], ['ES', 'Spain'], ['IT', 'Italy'], ['CA', 'Canada'], ['TR', 'Turkey'], ['BR', 'Brazil'], ['ALL', 'All countries'],
  ];

  return {
    VERSION,
    DAY,
    COUNTRIES,
    STAGES,
    CALC_DEFAULTS,
    CSV_COLUMNS,
    ELECTRONICS_WORDS,
    arabicDigitsToLatin,
    toMs,
    daysBetween,
    isoDate,
    domainOf,
    unshimUrl,
    parseNumber,
    extractPrices,
    extractPrice,
    findDates,
    parseCardText,
    parsePayloadText,
    extractAdNodes,
    normalizeNetworkAd,
    computeScore,
    scoreLabel,
    advertiserCounts,
    rescoreAll,
    mergeAd,
    addHistory,
    mergeHistory,
    looksElectronic,
    filterAds,
    sortAds,
    advertiserSummary,
    productKey,
    tokens,
    productClusters,
    geoGaps,
    adLibrarySearchUrl,
    advertiserUrl,
    adUrl,
    sourcingLinks,
    guessKeyword,
    computeLandedCost,
    toCsv,
    compactAd,
  };
});
