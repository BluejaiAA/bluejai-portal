// ===== Level 1 access: only the folders Amie chose for this client, plus hazard and accident
// reporting and emergency information. The database enforces this; this file tidies the screens.
const isL1 = () => !isAdv() && S.me?.access === 'level1';
const L1_VIEWS = ['home', 'all', 'folder', 'search', 'tool'];
const L1_TOOLS = ['emergency'];

// only the chosen folders in menus and on the home page
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    if (isL1()) { const ok = client()?.level1_folders || []; FOLDERS = FOLDERS.filter(f => ok.includes(f.id)); DB.docs = DB.docs.filter(d => ok.includes(d.folder_id)); }
  }; }

// menu: Home, All documents, their folders and Emergency information only
{ const _tl = toolLinks; toolLinks = function () {
    if (!isL1()) return _tl();
    return L1_TOOLS.filter(k => TOOLS[k]).map(k => `<a class="ni" href="#${k}" ${S.view === 'tool' && S.tool === k ? 'aria-current="page"' : ''}>${ic(TOOL_ICONS[k] || 'siren')}${TOOLS[k].n}</a>`).join('');
  }; }
{ const _rn = renderNav; renderNav = function () {
    _rn(); if (!isL1()) return;
    for (const box of [$('#snav'), $('#fs-list')]) {
      if (!box) continue;
      box.querySelectorAll('a.ni[href="#attention"], a.ni[href="#requests"], a.ni[href="#visits"]').forEach(a => a.remove());
      const help = box.querySelector('.help'); if (help) help.innerHTML = '<b>Questions?</b>Speak to your manager, or report a hazard from the home page.';
    }
    $$('.tabbar [data-tab="week"], .tabbar [data-tab="visits"]').forEach(t => t.classList.add('hide'));
  }; }

// home page: hide the parts that aren't for Level 1
{ const _rh = renderHome; renderHome = function () {
    _rh(); if (!isL1()) return;
    // only ever hide here, so other users' screens are untouched
    ['#wk-card', '#figs', '#adv-card', '#usr-card', '#nv-home', '.tools-card'].forEach(s => $(s)?.classList.add('hide'));
    $('#dues')?.closest('.card')?.classList.add('hide'); $('#acts')?.closest('.card')?.classList.add('hide');
    if (!FOLDERS.some(f => f.id === 'pol')) $('#ms-card')?.classList.add('hide');
    const b = $('#att-btn'); if (b) { b.textContent = 'Browse documents'; b.onclick = () => { location.hash = 'all'; }; }
    const ds = mine().filter(d => d.folder_id !== 'up').length;
    $('#greet-sub').textContent = `Your health and safety documents for ${client()?.name || 'your workplace'}.${ds ? '' : ' Your manager is adding them.'}`;
  }; }
{ const _rq = renderQuick; renderQuick = function () {
    if (!isL1()) return _rq();
    const box = $('#quick'); if (!box) return;
    const it = [['q-haz', 'haz', 'Report a hazard'], ['q-acc', 'acc', 'Report an accident'], ['q-em', 'siren', 'Emergency info']];
    box.innerHTML = it.map(([id, i, l]) => `<button class="qa" id="${id}">${ic(i, 22)}<span>${esc(l)}</span></button>`).join('');
    $('#q-haz').onclick = () => hazardDialog(); $('#q-acc').onclick = () => incidentDialog(); $('#q-em').onclick = () => { location.hash = 'emergency'; };
  }; }

// pages that aren't for Level 1 go back home (checked from the address, before the page opens)
const l1Allowed = h => !h || ['home', 'all', 'search'].includes(h) || h.startsWith('doc-') || L1_TOOLS.includes(h)
  || (h === 'f-ra' && FOLDERS.some(f => RA_IDS.includes(f.id))) || (h.startsWith('f-') && FOLDERS.some(f => f.id === h.slice(2)));
{ const _route = route; route = function () {
    if (isL1()) { const h = decodeURIComponent(location.hash.slice(1)); if (!l1Allowed(h)) { history.replaceState(null, '', '#home'); } }
    return _route();
  }; }

// a friendlier thank-you after a hazard report (Level 1 users can't see the action list)
{ const _t = toast; toast = function (m, ...a) { if (isL1() && /an action has been added/.test(m)) m = m.replace(/ and an action has been added to put it right/, '. Your manager will deal with it'); return _t(m, ...a); }; }
