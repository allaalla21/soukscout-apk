(async () => {
  const api = globalThis.browser || globalThis.chrome;
  const C = globalThis.SSCore;
  const I = globalThis.SSI18n;
  const send = (m) => api.runtime.sendMessage(m);
  const [list, s, b] = await Promise.all([send({ type: 'ads:list' }), send({ type: 'settings:get' }), send({ type: 'bridge:status' })]);
  const L = I.resolve(s && s.settings && s.settings.language);
  const T = (x) => I.tr(x, L);
  document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = L;
  I.translateDom(document.body, L);
  const ads = (list && list.ads) || [];
  document.getElementById('n').textContent = ads.length;
  document.getElementById('s').textContent = ads.filter((a) => a.saved).length;
  const br = b && b.bridge;
  document.getElementById('bridge').textContent = T(br && br.enabled ? (br.ok ? 'AI apps (MCP): connected' : 'AI apps (MCP): server not running') : 'AI apps (MCP): off');
  const home = (s && s.settings && s.settings.homeCountry) || 'DZ';
  document.getElementById('open-lib').onclick = () => send({ type: 'open', url: C.adLibrarySearchUrl({ query: '', country: home }) }).then(() => window.close());
  document.getElementById('dash').onclick = () => send({ type: 'open:dashboard' }).then(() => window.close());
  document.getElementById('toggle').onclick = async () => {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (!tab || !/facebook\.com\/ads\/library/.test(tab.url || '')) {
      document.getElementById('bridge').textContent = T('Open the Meta Ad Library first.');
      return;
    }
    await api.tabs.sendMessage(tab.id, { type: 'panel:toggle' }).catch(() => {});
    window.close();
  };
})();
