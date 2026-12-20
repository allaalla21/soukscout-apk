/*
 * SoukScout TikTok page hook (runs in the page's own world on library.tiktok.com and
 * ads.tiktok.com/business/creativecenter). It only READS answers the page already asked for
 * and passes JSON that looks like ads to the SoukScout content script. It sends nothing elsewhere.
 */
(() => {
  if (window.__soukScoutTikTok) return;
  window.__soukScoutTikTok = true;
  const TAG = '__soukscout_tt_v1__';
  const MAX = 10 * 1024 * 1024;

  function pass(text, url) {
    try {
      if (typeof text !== 'string' || text.length > MAX || text.charAt(0) !== '{') return;
      if (!/"(ad_title|brand_name|advertiser_name|first_shown_date|materials|video_info)"/.test(text)) return;
      window.postMessage({ [TAG]: true, kind: 'payload', url: String(url || ''), text }, location.origin);
    } catch (e) {
      /* ignore */
    }
  }

  const interesting = (url) => /\/api\/|creative_radar_api|top_ads|ad_library|search/i.test(String(url || ''));

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const url = args[0] && typeof args[0] === 'object' ? args[0].url : args[0];
        if (interesting(url)) p.then((res) => res.clone().text().then((t) => pass(t, url))).catch(() => {});
      } catch (e) {
        /* ignore */
      }
      return p;
    };
  }
  const XHR = window.XMLHttpRequest && window.XMLHttpRequest.prototype;
  if (XHR) {
    const origOpen = XHR.open;
    const origSend = XHR.send;
    XHR.open = function (method, url) {
      this.__ssUrl = url;
      return origOpen.apply(this, arguments);
    };
    XHR.send = function () {
      if (interesting(this.__ssUrl)) {
        this.addEventListener('load', () => {
          try {
            if (this.responseType === '' || this.responseType === 'text') pass(this.responseText, this.__ssUrl);
          } catch (e) {
            /* ignore */
          }
        });
      }
      return origSend.apply(this, arguments);
    };
  }
})();
