// ===== One "Risk assessments" folder on screen, with Office, Workshop and Work activity inside =====
const RA_ALL = [['off', 'Office'], ['wks', 'Workshop'], ['act', 'Work activity'], ['mh', 'Manual handling'], ['coshh', 'COSHH'], ['havs', 'HAVS']];
const RA_IDS = RA_ALL.map(x => x[0]);
// only the sub-folders this client uses (or that already hold documents)
const RA_SUBS_FN = () => RA_ALL.filter(([id]) => FOLDERS.some(f => f.id === id));
let ALL_FOLDERS = [];
{ const _lb = loadBase; loadBase = async function () { await _lb(); ALL_FOLDERS = FOLDERS.slice(); }; }
{ const _lc = loadClient; loadClient = async function () {
    await _lc(); const c = client(); if (!c) return;
    if (!ALL_FOLDERS.length) ALL_FOLDERS = FOLDERS.slice();
    const hid = c.hidden_folders || [];
    FOLDERS = ALL_FOLDERS.filter(f => !hid.includes(f.id) || DB.docs.some(d => d.folder_id === f.id));
  }; }
const raDocs = () => mine().filter(d => RA_IDS.includes(d.folder_id));

// sidebar: one link instead of three
{ const _folderLinks = folderLinks;
  folderLinks = function () {
    const html = _folderLinks(), box = document.createElement('div'); box.innerHTML = html;
    const links = [...box.querySelectorAll('a.ni')], first = links.find(a => RA_IDS.some(id => a.getAttribute('href') === '#f-' + id));
    if (first) {
      const ds = raDocs(), st = ds.map(d => status(d)[0]), dot = st.includes('over') ? 'over' : st.includes('soon') ? 'soon' : '';
      first.outerHTML = `<a class="ni" href="#f-ra" ${S.view === 'folder' && (S.cat === 'ra' || RA_IDS.includes(S.cat)) ? 'aria-current="page"' : ''}><span class="dot ${dot}"></span>Risk assessments<span class="c">${ds.length}</span></a>`;
      [...box.querySelectorAll('a.ni')].filter(a => RA_IDS.some(id => a.getAttribute('href') === '#f-' + id) && !a.getAttribute('href').endsWith('-ra')).forEach(a => a.remove());
    }
    return box.innerHTML;
  }; }

// home page: one folder card instead of three
function mergeShelf() {
  const shelf = $('#shelf'); if (!shelf) return;
  const cards = RA_IDS.map(id => shelf.querySelector(`.fcard[data-cat="${id}"]`)).filter(Boolean); if (!cards.length) return;
  const ds = raDocs(), st = ds.map(d => status(d)[0]), o = st.filter(x => x === 'over').length, s2 = st.filter(x => x === 'soon').length;
  const line = !ds.length ? 'Empty' : o ? `<em>${o} overdue</em>` : s2 ? `<em>${s2} due soon</em>` : 'All current';
  const card = document.createElement('button'); card.className = 'fcard'; card.setAttribute('role', 'listitem'); card.dataset.cat = 'ra';
  card.setAttribute('aria-label', `Open Risk assessments, ${ds.length} files`);
  card.innerHTML = `<span class="fic">${ic('fold')}</span><b>Risk assessments</b><span class="fsubs">${RA_SUBS_FN().map(([id, n]) => `${n} ${mine().filter(d => d.folder_id === id).length}`).join(' · ')}</span><small><i class="${o ? 'over' : s2 ? 'soon' : ''}"></i>${ds.length} ${ds.length === 1 ? 'file' : 'files'} · ${line}</small>`;
  cards[0].replaceWith(card); cards.slice(1).forEach(c => c.remove());
}
{ const _rh = renderHome; renderHome = function () { _rh(); if (client()) mergeShelf(); }; }

// the combined folder page, with the three sub-folders as tabs
{ const _route = route;
  route = function () {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === 'f-ra') { S.view = 'folder'; S.cat = 'ra'; S.st = 'all'; S.rasub = S.rasub || 'all'; close(); render(); window.scrollTo(0, 0); return; }
    return _route();
  }; }
{ const _renderList = renderList;
  renderList = function () {
    if (!(S.view === 'folder' && S.cat === 'ra')) return _renderList();
    renderCU();
    const all = raDocs(), sub = S.rasub || 'all', vis = sub === 'all' ? all : all.filter(d => d.folder_id === sub);
    $('#crumbs').innerHTML = `<a href="#home">Home</a><span aria-hidden="true">›</span><span>Risk assessments</span>`;
    $('#list-title').textContent = 'Risk assessments';
    $('#list-desc').textContent = 'Every risk assessment in one place. Choose a type to narrow it down.';
    $('#chips').innerHTML = [['all', 'All', all.length], ...RA_SUBS_FN().map(([id, n]) => [id, n, all.filter(d => d.folder_id === id).length])].map(([k, l, n]) => `<button class="chip" data-rasub="${k}" aria-pressed="${sub === k}">${esc(l)} · ${n}</button>`).join('');
    const groups = (sub === 'all' ? RA_SUBS_FN() : RA_SUBS_FN().filter(x => x[0] === sub));
    $('#list').innerHTML = vis.length ? groups.filter(([id]) => vis.some(d => d.folder_id === id)).map(([id, n]) => { const g = vis.filter(d => d.folder_id === id); return `<div class="grp">${esc(n)}<span>${g.length}</span></div>` + g.map(d => rowHTML(d)).join(''); }).join('')
      : `<div class="empty">${isAdv() ? 'No risk assessments here yet. Use “Add a document” above, then choose the type of risk assessment.' : 'No risk assessments here yet.'}</div>`;
  }; }
document.addEventListener('click', e => { const b = e.target.closest('[data-rasub]'); if (!b) return; e.stopPropagation(); S.rasub = b.dataset.rasub; renderList(); }, true);

// ---------- header: show which client and site you are looking at ----------
{ const _rn = renderNav;
  renderNav = function () {
    _rn(); const c = client(), b = $('header.top .brand'); if (!b) return;
    const site = DB.sites.length > 1 ? (S.site === 'all' ? 'All sites' : siteName(S.site)) : '';
    b.innerHTML = `<span class="wm"><b>Bluejai</b> Client Portal</span>${c ? `<span class="ctx"><span class="ctx-c">${esc(c.name)}</span>${site ? `<span class="ctx-s ${S.site === 'all' ? 'all' : ''}">${esc(site)}</span>` : ''}</span>` : ''}`;
    b.setAttribute('aria-label', `Portal home${c ? ': ' + c.name + (site ? ', ' + site : '') : ''}`);
    document.title = c ? `${c.name}${site && S.site !== 'all' ? ' · ' + site : ''} | Bluejai` : 'Health & Safety File | Bluejai';
  }; }

// ---------- H&S management system: Statement of intent, Arrangements, Procedures as sub-folders ----------
const MS_SUBS = [['Policy', 'Statement of intent'], ['Arrangements', 'Safety arrangements'], ['Procedures', 'Safety procedures'], ['Forms', 'H&S forms'], ['Templates', 'Risk assessment templates']];
const msDocs = () => mine().filter(d => d.folder_id === 'pol');
const msSub = d => d.sub_group || 'Policy';
{ const _renderList2 = renderList;
  renderList = function () {
    if (!(S.view === 'folder' && S.cat === 'pol')) return _renderList2();
    renderCU();
    const all = msDocs(), sub = S.mssub || 'all', vis = sub === 'all' ? all : all.filter(d => msSub(d) === sub);
    const byRef = (a, b) => (a.ref || a.title).localeCompare(b.ref || b.title, 'en', { numeric: true });
    $('#crumbs').innerHTML = `<a href="#home">Home</a><span aria-hidden="true">›</span><span>H&amp;S management system</span>`;
    $('#list-title').textContent = 'H&S management system';
    $('#list-desc').textContent = 'Your statement of intent, safety arrangements, safety procedures, H&S forms and risk assessment templates. Choose one to narrow it down.';
    $('#chips').innerHTML = [['all', 'All', all.length], ...MS_SUBS.map(([k, n]) => [k, n, all.filter(d => msSub(d) === k).length])].map(([k, l, n]) => `<button class="chip" data-mssub="${k}" aria-pressed="${sub === k}">${esc(l)} · ${n}</button>`).join('');
    const groups = sub === 'all' ? MS_SUBS : MS_SUBS.filter(x => x[0] === sub);
    $('#list').innerHTML = vis.length ? groups.filter(([k]) => vis.some(d => msSub(d) === k)).map(([k, n]) => { const g = vis.filter(d => msSub(d) === k).sort(byRef); return `<div class="grp">${esc(n)}<span>${g.length}</span></div>` + g.map(d => rowHTML(d)).join(''); }).join('')
      : `<div class="empty">${isAdv() ? 'Nothing here yet. Use “Add a document” above, then pick the section: statement of intent, arrangements, procedures, H&S forms or risk assessment templates.' : `${esc(SET.adviser_name || 'Amie')} is preparing these.`}</div>`;
  }; }
// ---------- Building file: sections for asbestos, legionella, electrical and so on ----------
const BLD_SUBS = [['Asbestos', 'Asbestos', 'Management survey, register, refurbishment and demolition surveys'], ['Legionella', 'Legionella and water', 'Risk assessment, temperature logs, water treatment'],
  ['Electrical', 'Electrical', 'EICR (fixed wiring) and PAT records'], ['Gas', 'Gas safety', 'Gas safety certificates and servicing'],
  ['Fire systems', 'Fire systems', 'Fire alarm, emergency lighting and extinguisher servicing'], ['Lifting', 'Lifts and lifting equipment', 'LOLER thorough examinations'],
  ['Other', 'Other building safety', 'Plans, building insurance and anything else']];
const bldSub = d => BLD_SUBS.some(([k]) => k === d.sub_group) ? d.sub_group : 'Other';
const bldDocs = () => mine().filter(d => d.folder_id === 'bld');
{ const _renderList3 = renderList;
  renderList = function () {
    if (!(S.view === 'folder' && S.cat === 'bld')) return _renderList3();
    renderCU();
    const all = bldDocs(), sub = S.bldsub || 'all', vis = sub === 'all' ? all : all.filter(d => bldSub(d) === sub);
    const byRef = (a, b) => (a.ref || a.title).localeCompare(b.ref || b.title, 'en', { numeric: true });
    const name = folder('bld')?.name || 'Building file';
    $('#crumbs').innerHTML = `<a href="#home">Home</a><span aria-hidden="true">›</span><span>${esc(name)}</span>`;
    $('#list-title').textContent = name;
    $('#list-desc').textContent = 'Health and safety records for the building: asbestos, legionella, electrical, gas, fire systems and lifts. Choose one to narrow it down.';
    const used = BLD_SUBS.filter(([k]) => all.some(d => bldSub(d) === k));
    $('#chips').innerHTML = [['all', 'All', all.length], ...(isAdv() ? BLD_SUBS : used).map(([k, n]) => [k, n, all.filter(d => bldSub(d) === k).length])].map(([k, l, n]) => `<button class="chip" data-bldsub="${k}" aria-pressed="${sub === k}">${esc(l)} · ${n}</button>`).join('');
    const groups = sub === 'all' ? BLD_SUBS : BLD_SUBS.filter(x => x[0] === sub);
    $('#list').innerHTML = vis.length ? groups.filter(([k]) => vis.some(d => bldSub(d) === k)).map(([k, n]) => { const g = vis.filter(d => bldSub(d) === k).sort(byRef); return `<div class="grp">${esc(n)}<span>${g.length}</span></div>` + g.map(d => rowHTML(d)).join(''); }).join('')
      : `<div class="empty">${isAdv() ? (sub === 'all' ? 'Nothing here yet. Use “Add a document” above, then pick the section.' : `Nothing in ${esc(BLD_SUBS.find(x => x[0] === sub)[1])} yet. ${esc(BLD_SUBS.find(x => x[0] === sub)[2])}.`) : `${esc(SET.adviser_name || 'Amie')} is adding these.`}</div>`;
  }; }
document.addEventListener('click', e => { const b = e.target.closest('[data-bldsub]'); if (!b) return; e.stopPropagation(); S.bldsub = b.dataset.bldsub; renderList(); }, true);
{ const _rh3 = renderHome; renderHome = function () { _rh3(); const card = client() && $('#shelf .fcard[data-cat="bld"]'); if (!card || card.querySelector('.fsubs')) return;
    const ds = bldDocs(); if (!ds.length) return; const s = document.createElement('span'); s.className = 'fsubs';
    s.textContent = BLD_SUBS.filter(([k]) => ds.some(d => bldSub(d) === k)).map(([k, n]) => `${n.replace(' and lifting equipment', '').replace(' building safety', '')} ${ds.filter(d => bldSub(d) === k).length}`).join(' · ');
    card.querySelector('b')?.after(s); }; }
// sections offered when publishing or editing a document
const SECTION_SETS = { pol: [['Policy', 'Statement of intent (policy)'], ['Arrangements', 'Safety arrangements'], ['Procedures', 'Safety procedures'], ['Forms', 'H&S forms'], ['Templates', 'Risk assessment templates']], bld: BLD_SUBS.map(([k, n]) => [k, n]) };
const sectionOpts = (f, cur) => (SECTION_SETS[f] || []).map(([k, n]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(n)}</option>`).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-mssub]'); if (!b) return; e.stopPropagation(); S.mssub = b.dataset.mssub; renderList(); }, true);
// show the three sections on the home-page folder card too
{ const _rh2 = renderHome; renderHome = function () { _rh2(); const card = client() && $('#shelf .fcard[data-cat="pol"]'); if (!card || card.querySelector('.fsubs')) return;
    const ds = msDocs(), s = document.createElement('span'); s.className = 'fsubs';
    s.textContent = MS_SUBS.map(([k, n]) => `${n.replace('Safety ', '').replace(/^./, c => c.toUpperCase())} ${ds.filter(d => msSub(d) === k).length}`).join(' · ');
    card.querySelector('b')?.after(s); }; }
