/* SoukScout default settings (shared by all extension pages). */
(function (root) {
  const core = root.SSCore;
  const DEFAULT_SETTINGS = {
    language: 'auto', // auto | en | ar
    homeCountry: 'DZ',
    compareCountries: ['FR', 'MA', 'TN', 'SA', 'US', 'BE'],
    hideElectronics: true,
    electronicsWords: core.ELECTRONICS_WORDS.join(', '),
    decorateCards: true,
    hideNonMatching: false,
    scrollDelayMs: 3000,
    maxAdsPerRun: 400,
    maxMinutesPerRun: 15,
    bridgeEnabled: true,
    bridgePort: 7341,
    ai: { preset: 'deepseek', baseUrl: 'https://api.deepseek.com', apiKey: '', model: 'deepseek-chat' },
    calc: Object.assign({}, core.CALC_DEFAULTS),
    filters: {
      minDays: 7,
      maxDays: '',
      minDuplicates: 1,
      minScore: '',
      keyword: '',
      exclude: '',
      advertiser: '',
      activeOnly: true,
      hasPrice: false,
      mediaType: 'all',
      startedAfter: '',
      startedBefore: '',
      sort: 'score',
    },
  };

  const AI_PRESETS = {
    deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
    openai: { label: 'OpenAI (ChatGPT API)', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    openrouter: { label: 'OpenRouter (many models)', baseUrl: 'https://openrouter.ai/api/v1', model: '' },
    ollama: { label: 'Ollama on this computer', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1' },
    custom: { label: 'Other (OpenAI-compatible)', baseUrl: '', model: '' },
  };

  function mergeSettings(saved) {
    const s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!saved) return s;
    for (const [k, v] of Object.entries(saved)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) s[k] = Object.assign(s[k], v);
      else if (v !== undefined) s[k] = v;
    }
    return s;
  }

  root.SSDefaults = { DEFAULT_SETTINGS, AI_PRESETS, mergeSettings };
})(typeof globalThis !== 'undefined' ? globalThis : this);
