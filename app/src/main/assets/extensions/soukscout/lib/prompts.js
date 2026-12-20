/* SoukScout AI prompts (used by the "Ask AI" buttons). */
(function (root) {
  const SYSTEM = [
    'You are a product research assistant for an online seller.',
    'The seller sells online in Algeria with cash on delivery, imports from China by air cargo (about 6000 DZD per kg), and has a starting budget of 1000 to 2000 USD (1 USD is about 275 DZD).',
    'The seller does NOT sell electronics or anything with a battery, charger or power cable.',
    'You receive Meta Ad Library ads collected by the SoukScout browser extension.',
    'Signals: "days" = how many days the ad has been running (long = probably profitable), "duplicates" = how many ads use the same creative (many = the advertiser is scaling it), "score" = SoukScout winning score from 0 to 100.',
    'Answer in simple English with short sentences. Be honest when the data is thin. Never invent numbers that are not in the data; when you estimate, say it is an estimate.',
  ].join(' ');

  const QUICK = {
    winners: 'Look at these ads. Pick the 5 best product ideas for the seller. For each: what the product is, why the ad looks like a winner (use days and duplicates), if it fits Algeria cash on delivery, a selling price idea in DZD, and 2 search words in Chinese and English to find it on 1688 or Alibaba. Skip electronics and battery products.',
    angles: 'For the best 3 ads, explain the marketing angle (problem, promise, offer, proof) and write 2 new ad hooks in Algerian Darija and 2 in French for the same product.',
    competition: 'Group these ads by product. For each product say how many advertisers sell it, how long the oldest ad runs, and if the market looks open, crowded, or tired.',
    supplier: 'For each ad, give a short product name, then search words for 1688 in Chinese, and for Alibaba in English. Format as a list.',
  };

  function system(lang) {
    return lang === 'ar' ? SYSTEM + ' Always answer in simple Arabic (Modern Standard Arabic). Keep product names and Chinese search words as they are.' : SYSTEM;
  }

  function buildMessages(question, ads, lang) {
    const data = JSON.stringify(ads, null, 0);
    return [
      { role: 'system', content: system(lang) },
      { role: 'user', content: question + '\n\nADS (JSON):\n' + data },
    ];
  }

  root.SSPrompts = { SYSTEM, QUICK, buildMessages, system };
})(typeof globalThis !== 'undefined' ? globalThis : this);
