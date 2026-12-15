// ===== Amie's own home page (all clients at once) and "View as client" =====
Object.assign(ICO, { chev: ICO.chev || '<path d="M9 6l6 6-6 6"/>' });
// Overview: what's waiting for Amie across every client, each client's file at a glance, upcoming visits.
// View as client: see a client's portal as their Level 1, 2 or 3 users would, from inside Amie's own sign-in.

// ---------- View as client ----------
const VA = { get: () => { try { return JSON.parse(sessionStorage.getItem('portal-viewas') || 'null'); } catch (_) { return null; } },
  set: v => { try { v ? sessionStorage.setItem('portal-viewas', JSON.stringify(v)) : sessionStorage.removeItem('portal-viewas'); } catch (_) {} } };
const LEVEL_NAMES = { level1: 'Level 1 (staff)', download: 'Level 2 (managers)', admin: 'Level 3 (directors)' };
function applyViewAs() {
  const v = VA.get();
  if (!S.realRole) { S.realRole = S.role; S.realAccess = S.me?.access ?? null; }
  if (S.realRole !== 'adviser') return;
  if (v && v.client === S.client) { S.role = 'client'; S.me.access = v.level; S.viewAs = v.level; }
  else { S.role = 'adviser'; S.me.access = S.realAccess; S.viewAs = null; if (v) VA.set(null); }
}
async function viewAs(level, clientId = S.client) {
  if ((S.realRole || S.role) !== 'adviser') return;
  if (clientId !== S.client) { S.client = clientId; store.set('portal-client', clientId); fillClientSwitch(); }
  VA.set(level ? { client: clientId, level } : null);
  await reload(); location.hash = 'home'; render(); vaBanner();
}
{ const _lc = loadClient; loadClient = async function () {
    applyViewAs();
    await _lc();
    if (!S.viewAs) return;
    // what the database would hide from that level
    const c = client() || {};
    DB.docs = DB.docs.filter(d => !d.hidden && d.kind !== 'draft' && (S.viewAs !== 'level1' || (c.level1_folders || []).includes(d.folder_id)));
    if (S.viewAs === 'level1') DB.staff = DB.staff || [];
  }; }
function vaBanner() {
  let b = $('#va-bar');
  if (!S.viewAs) { b?.remove(); document.body.classList.remove('va-on'); return; }
  if (!b) { b = document.createElement('div'); b.id = 'va-bar'; b.setAttribute('role', 'status'); document.body.prepend(b); }
  document.body.classList.add('va-on');
  b.innerHTML = `<span><b>Viewing as ${esc(LEVEL_NAMES[S.viewAs])}</b> at ${esc(client()?.name || '')}. This is what they see. Anything you add or change here is saved for real.</span>
    <span class="va-acts">${Object.entries(LEVEL_NAMES).map(([k, l]) => `<button class="btn sm ${k === S.viewAs ? 'pri' : ''}" data-va="${k}">${l.replace(/ \(.*\)/, '')}</button>`).join('')}<button class="btn sm" data-va="">Back to my view</button></span>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-va]'); if (!b) return; e.preventDefault(); viewAs(b.dataset.va || null, b.dataset.vaclient || S.client); });
{ const _r = render; render = function () { _r(); vaBanner(); vaButton(); }; }
// the "View as client" button on a client's home page, for Amie
function vaButton() {
  if (S.viewAs) $('#va-open')?.remove();
  if (S.view !== 'home' || S.viewAs || (S.realRole || S.role) !== 'adviser' || !client()) return;
  const g = $('.greet'); if (!g || $('#va-open')) return;
  g.insertAdjacentHTML('beforeend', `<div class="va-open" id="va-open"><span>See what ${esc(client().name)} sees:</span>${Object.entries(LEVEL_NAMES).map(([k, l]) => `<button class="btn sm" data-va="${k}">${l}</button>`).join('')}</div>`);
}

// ---------- Overview (Amie's home) ----------
let OV = null;
async function loadOverview() {
  const today = iso(todayD()), soon = iso(addD(30));
  const q = (t, f) => f(sb.from(t)).then(r => r.data || []);
  const [docs, reqs, incs, acts, vis, jrs] = await Promise.all([
    q('documents', x => x.select('id, client_id, review_on, kind, hidden, folder_id').neq('folder_id', 'up')),
    q('requests', x => x.select('id, client_id, about, message, created_at, status').eq('status', 'new').order('created_at', { ascending: false })),
    q('incidents', x => x.select('id, client_id, incident_type, description, created_at, status, riddor').eq('status', 'Reported').order('created_at', { ascending: false })),
    q('actions', x => x.select('id, client_id, title, due_on, status').neq('status', 'done').lt('due_on', today)),
    q('visits', x => x.select('id, client_id, visit_type, starts_at, status, site_id').eq('status', 'planned').gte('starts_at', new Date().toISOString()).lte('starts_at', soon + 'T23:59:59').order('starts_at')),
    q('job_roles', x => x.select('id, client_id, status').eq('status', 'draft'))]);
  OV = { docs, reqs, incs, acts, vis, jrs, at: Date.now() };
}
function clientSummary(c) {
  const ds = OV.docs.filter(d => d.client_id === c.id && !d.hidden), live = ds.filter(d => d.kind !== 'draft');
  const reviewable = live.filter(d => d.review_on), over = reviewable.filter(d => days(d.review_on) < 0).length, soon = reviewable.filter(d => days(d.review_on) >= 0 && days(d.review_on) <= 60).length;
  const pct = live.length ? Math.round(100 * (live.length - over) / live.length) : null;
  return { pct, docs: live.length, drafts: ds.length - live.length, over, soon,
    reqs: OV.reqs.filter(r => r.client_id === c.id).length, incs: OV.incs.filter(i => i.client_id === c.id).length,
    acts: OV.acts.filter(a => a.client_id === c.id).length, roles: OV.jrs.filter(j => j.client_id === c.id).length,
    visit: OV.vis.find(v => v.client_id === c.id) };
}
async function renderOverview() {
  const B = $('#tl-btns'), Y = $('#tl-body');
  $('#tl-crumb').textContent = 'All clients'; $('#tl-title').textContent = `${greeting()}, ${esc((SET.adviser_name || 'Amie').split(' ')[0])}`;
  $('#tl-desc').textContent = 'Everything waiting for you across all your clients. Tap a client to open their file.';
  B.innerHTML = '<button class="btn" id="ov-refresh">Refresh</button>';
  Y.innerHTML = '<div class="empty">Loading your clients…</div>';
  $('#ov-refresh').onclick = async () => { OV = null; await renderOverview(); };
  if (!OV || Date.now() - OV.at > 60000) await loadOverview();
  const cs = CLIENTS.filter(c => c.active !== false), name = id => CLIENTS.find(c => c.id === id)?.name || '';
  const waiting = [
    ...OV.incs.map(i => ({ t: new Date(i.created_at), c: i.client_id, go: 'accidents', k: i.riddor ? 'over' : i.incident_type === 'Hazard' ? 'soon' : 'over', h: `${i.incident_type === 'Hazard' ? 'Hazard reported' : i.incident_type}${i.riddor ? ' · may be RIDDOR' : ''}`, s: i.description })),
    ...OV.reqs.map(r => ({ t: new Date(r.created_at), c: r.client_id, go: 'requests', k: 'soon', h: `Request: ${r.about}`, s: r.message }))].sort((a, b) => b.t - a.t);
  const sums = cs.map(c => [c, clientSummary(c)]).sort((a, b) => (b[1].incs + b[1].reqs + b[1].over + b[1].acts) - (a[1].incs + a[1].reqs + a[1].over + a[1].acts));
  const tot = sums.reduce((t, [, s]) => ({ over: t.over + s.over, acts: t.acts + s.acts, drafts: t.drafts + s.drafts, roles: t.roles + s.roles }), { over: 0, acts: 0, drafts: 0, roles: 0 });
  Y.innerHTML = `<div class="ov-counts">
      <div class="tk-c ${waiting.length ? 'over' : ''}"><b>${waiting.length}</b><span>Waiting for you</span></div>
      <div class="tk-c ${tot.over ? 'over' : ''}"><b>${tot.over}</b><span>Documents overdue for review</span></div>
      <div class="tk-c"><b>${tot.acts}</b><span>Client actions overdue</span></div>
      <div class="tk-c"><b>${tot.drafts}</b><span>Drafts to publish</span></div>
      <div class="tk-c"><b>${OV.vis.length}</b><span>Visits in the next 30 days</span></div></div>
    <div class="ov-grid">
      <div class="card"><h3>Waiting for you</h3>${waiting.length ? waiting.slice(0, 12).map(w => `<button class="ov-row" data-ovgo="${w.c}|${w.go}"><span class="tk-dot ${w.k}"></span><span class="ov-t"><b>${esc(w.h)}</b><small>${esc(name(w.c))} · ${fmtS(iso(w.t))}${w.s ? ' · ' + esc(String(w.s).slice(0, 80)) : ''}</small></span>${ic('chev', 16)}</button>`).join('') + (waiting.length > 12 ? `<p class="muted">And ${waiting.length - 12} more.</p>` : '') : '<p class="tk-none">Nothing new from clients.</p>'}</div>
      <div class="card"><h3>Coming up</h3>${OV.vis.length ? OV.vis.map(v => `<button class="ov-row" data-ovgo="${v.client_id}|visits"><span class="ov-date"><b>${new Date(v.starts_at).getDate()}</b><small>${new Date(v.starts_at).toLocaleDateString('en-GB', { month: 'short' })}</small></span><span class="ov-t"><b>${esc(v.visit_type)}</b><small>${esc(name(v.client_id))} · ${new Date(v.starts_at).toLocaleString('en-GB', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</small></span>${ic('chev', 16)}</button>`).join('') : '<p class="muted">No visits booked in the next 30 days.</p>'}</div>
    </div>
    <h3 class="ov-h">Your clients</h3>
    <div class="ov-clients">${sums.map(([c, s]) => `<div class="card ov-c">
      <div class="ov-ch"><div><b>${esc(c.name)}</b><small>${s.docs} documents${s.visit ? ` · next visit ${fmtS(iso(new Date(s.visit.starts_at)))}` : ''}</small></div>${s.pct == null ? '' : `<span class="ov-pct ${s.pct >= 85 ? 'good' : s.pct >= 60 ? 'warn' : 'bad'}">${s.pct}%</span>`}</div>
      <div class="ov-tags">${[[s.incs, 'report', 'over'], [s.reqs, 'request', 'soon'], [s.over, 'overdue review', 'over'], [s.acts, 'action overdue', 'soon'], [s.drafts, 'draft', ''], [s.roles, 'job role to check', '']].filter(x => x[0]).map(([n, l, k]) => `<span class="ov-tag ${k}">${n} ${l}${n === 1 ? '' : l.endsWith('y') ? '' : 's'}</span>`).join('') || '<span class="ov-tag ok">All up to date</span>'}</div>
      <div class="ov-acts"><button class="btn pri sm" data-ovgo="${c.id}|home">Open file</button><button class="btn sm" data-va="download" data-vaclient="${c.id}">View as client</button></div></div>`).join('')}</div>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ovgo]'); if (!b) return; e.preventDefault();
  const [cid, go] = b.dataset.ovgo.split('|');
  VA.set(null);
  if (cid !== S.client) { S.client = cid; store.set('portal-client', cid); fillClientSwitch(); await reload(); }
  location.hash = go === 'home' ? 'home' : go;
});
// routing: #overview is Amie's home
{ const _ro = route; route = function () {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === 'overview' && (S.realRole || S.role) === 'adviser') {
      if (S.viewAs) { VA.set(null); S.viewAs = null; S.role = 'adviser'; S.me.access = S.realAccess; reload().then(() => route()); return; }
      S.view = 'overview'; close(); render(); window.scrollTo(0, 0); return;
    }
    _ro();
  }; }
{ const _ra = renderAdmin; renderAdmin = function (v) { if (v === 'overview') return renderOverview(); return _ra(v); }; }
{ const _rd = render; render = function () {
    if (S.view === 'overview') {
      renderNav();
      ['#v-home', '#v-visits', '#v-req', '#v-list'].forEach(s => $(s)?.classList.add('hide')); $('#v-tool').classList.remove('hide');
      renderOverview(); vaBanner(); return;
    }
    _rd();
  }; }
// a link at the top of Amie's menu
{ const _rn = renderNav; renderNav = function () {
    _rn();
    if ((S.realRole || S.role) !== 'adviser' || S.viewAs) return;
    for (const box of [$('#snav'), $('#fs-list')]) {
      if (!box || box.querySelector('a[href="#overview"]')) continue;
      const first = box.querySelector('a.ni'); if (!first) continue;
      first.insertAdjacentHTML('beforebegin', `<a class="ni ov-link" href="#overview" ${S.view === 'overview' ? 'aria-current="page"' : ''}>${ic('bld')}All clients</a>`);
    }
    $$('#snav a[href="#home"], #fs-list a[href="#home"]').forEach(a => { if (S.view === 'overview') a.removeAttribute('aria-current'); });
  }; }
// land on the overview when Amie signs in
{ let first = true; const _rh = renderHome; renderHome = function () {
    if (first && (S.realRole || S.role) === 'adviser' && !S.viewAs && !location.hash.slice(1)) { first = false; location.hash = 'overview'; return; }
    first = false; _rh();
  }; }
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
