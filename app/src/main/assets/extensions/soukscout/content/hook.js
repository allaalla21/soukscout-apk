/*
 * SoukScout page hook (runs in the page's own world on facebook.com/ads/library).
 * It only READS responses the Ad Library page already asked for, and passes the ones
 * that contain ads to the SoukScout content script. It sends nothing anywhere else.
 */
(() => {
  if (window.__soukScoutHooked) return;
  window.__soukScoutHooked = true;
  const TAG = '__soukscout_v1__';
  const MAX = 15 * 1024 * 1024;

  function pass(text, url) {
    try {
      if (typeof text !== 'string' || text.length > MAX || text.indexOf('ad_archive_id') === -1) return;
      window.postMessage({ [TAG]: true, kind: 'payload', url: String(url || ''), text }, location.origin);
    } catch (e) {
      /* ignore */
    }
  }

  function interesting(url) {
    return /graphql|ads\/library|\/ajax\//i.test(String(url || ''));
  }

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const url = args[0] && typeof args[0] === 'object' ? args[0].url : args[0];
        if (interesting(url)) {
          p.then((res) => res.clone().text().then((t) => pass(t, url))).catch(() => {});
        }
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
