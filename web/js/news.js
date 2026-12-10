// ===== HSE news strip follows the client's sector =====
const SECTOR_OPTS = [['general', 'General (all HSE news)'], ['motor', 'Motor trade (garages, bodyshops, tyres)'], ['health', 'Health and care'], ['construction', 'Construction and utilities'], ['hospitality', 'Hospitality (pubs, hotels, catering)'], ['manufacturing', 'Manufacturing']];
const SECTOR_FALLBACK = {
  motor: [{ tag: 'Guidance', title: 'Motor vehicle repair: HSE guidance for garages and bodyshops', link: 'https://www.hse.gov.uk/mvr/' }],
  health: [{ tag: 'Guidance', title: 'Health and social care services: HSE guidance', link: 'https://www.hse.gov.uk/healthservices/' }],
  construction: [{ tag: 'Guidance', title: 'Construction: HSE guidance and the CDM regulations', link: 'https://www.hse.gov.uk/construction/' }],
  hospitality: [{ tag: 'Guidance', title: 'Catering and hospitality: HSE guidance', link: 'https://www.hse.gov.uk/catering/' }],
  manufacturing: [{ tag: 'Guidance', title: 'Textiles industry: HSE guidance', link: 'https://www.hse.gov.uk/textiles/' }],
  general: [{ tag: 'Guidance', title: 'HSE: health and safety made simple', link: 'https://www.hse.gov.uk/simple-health-safety/' }],
};
let NEWS_FOR = null;
loadNews = async function () {
  const sec = client()?.sector || 'general'; if (NEWS_FOR === sec && $('#tk').innerHTML) return; NEWS_FOR = sec;
  let items = SECTOR_FALLBACK[sec] || SECTOR_FALLBACK.general;
  try { const { data } = await sb.functions.invoke('hse-feed?sector=' + encodeURIComponent(sec), { method: 'GET' }); if (data?.items?.length) items = data.items; } catch (_) {}
  if ((client()?.sector || 'general') !== sec) return;   // switched client while loading
  const one = items.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener"><b>${esc(n.tag)}</b>${esc(n.title)}</a>`).join('');
  $('#tk').innerHTML = one + one.replace(/<a /g, '<a aria-hidden="true" tabindex="-1" ');
};
{ const _lc = loadClient; loadClient = async function () { await _lc(); if (!$('#app').classList.contains('hide')) loadNews(); }; }

// site drop-down (clients with more than three sites)
document.addEventListener('change', e => {
  const sel = e.target.closest('[data-sitesel]'); if (!sel) return;
  S.site = sel.value; store.set('portal-site-' + S.client, S.site);
  toast(S.site === 'all' ? 'Showing all sites' : 'Showing ' + siteName(S.site)); render();
});
