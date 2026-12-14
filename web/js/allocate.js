// ===== Allocating documents to read and sign, and training courses, to a person (e.g. a new starter).
// Directors (Level 3) and Amie can allocate. The person gets one email, and a to-do list on their home page.
Object.assign(ICO, { pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>' });
const RA_FIRST = ['act', 'off', 'mh', 'pol'];
const addDaysISO = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

// the "What do they need to do?" part, used in the invite form and the Allocate dialog
function allocFields(u) {
  const docs = DB.docs.filter(d => d.folder_id !== 'up' && !d.hidden);
  const fname = id => folder(id)?.name || id;
  const order = [...new Set([...RA_FIRST.filter(f => docs.some(d => d.folder_id === f)), ...docs.map(d => d.folder_id)])];
  const done = new Set((DB.signpeople || []).filter(p => u && p.user_id === u.id).map(p => DB.signoffs.find(s => s.id === p.signoff_id)?.document_id));
  const codes = myCourseCodes();
  const have = new Set((DB.cassign || []).filter(a => u && a.user_id === u.id).map(a => a.course_code));
  const grp = f => { const ds = docs.filter(d => d.folder_id === f).sort((a, b) => a.title.localeCompare(b.title)); const open = ds.filter(d => !done.has(d.id)).length;
    return `<details class="al-fold"><summary><label class="chk al-fall" onclick="event.stopPropagation()"><input type="checkbox" data-alfold="${esc(f)}" ${open ? '' : 'disabled'}> <b>${esc(fname(f))}</b></label><span class="muted al-cnt" data-alcnt="${esc(f)}">${ds.length} document${ds.length === 1 ? '' : 's'}</span></summary>${ds.map(d => `<label class="chk"><input type="checkbox" data-aldoc="${d.id}" data-alf="${esc(f)}" ${done.has(d.id) ? 'disabled' : ''}> ${esc(d.title)}${done.has(d.id) ? ' <small class="muted">(already sent)</small>' : ''}</label>`).join('')}</details>`; };
  return `<details class="al-box" ${u ? 'open' : ''}><summary><h4>Anything to read and sign, or training? <span class="muted" style="font-weight:400">(optional)</span></h4></summary>
    <p class="muted">This doesn't control what they can see: their level does that, and Level 3 already sees every document. Only tick what you want them to formally read and sign, or a course to complete. They get one email listing it, and it shows on their home page.</p>
    <label>Read and sign</label>${docs.length ? `<p class="muted" style="margin-top:0">Tick a folder to send all of it, or open it to pick single documents.</p><div class="al-list">${order.map(grp).join('')}</div>` : '<p class="muted">No documents published yet.</p>'}
    ${codes.length ? `<label>Training courses</label><div class="al-list short">${codes.map(c => `<label class="chk"><input type="checkbox" data-alcrs="${c}" ${have.has(c) ? 'checked disabled' : ''}> ${esc(CRS.json[c]?.title || c)}${have.has(c) ? ' <small class="muted">(already allocated)</small>' : ''}</label>`).join('')}</div>` : ''}
    <label for="al-due">Complete by</label><input id="al-due" type="date" value="${addDaysISO(14)}"></details>`;
}
// folder tick = every document in it; a document tick updates its folder's tick and count
document.addEventListener('change', e => {
  const fb = e.target.closest && e.target.closest('[data-alfold]');
  if (fb) { $$(`[data-alf="${CSS.escape(fb.dataset.alfold)}"]`).filter(x => !x.disabled).forEach(x => x.checked = fb.checked); alCount(fb.dataset.alfold); return; }
  const db = e.target.closest && e.target.closest('[data-aldoc]'); if (db) alCount(db.dataset.alf);
});
function alCount(f) {
  const all = $$(`[data-alf="${CSS.escape(f)}"]`), on = all.filter(x => x.checked && !x.disabled).length, free = all.filter(x => !x.disabled).length;
  const fb = $(`[data-alfold="${CSS.escape(f)}"]`); if (fb) { fb.checked = free > 0 && on === free; fb.indeterminate = on > 0 && on < free; }
  const c = $(`[data-alcnt="${CSS.escape(f)}"]`); if (c) c.textContent = on ? `${on} of ${all.length} ticked` : `${all.length} document${all.length === 1 ? '' : 's'}`;
}
const allocPicked = () => ({ docs: $$('[data-aldoc]').filter(x => x.checked && !x.disabled).map(x => x.dataset.aldoc), codes: $$('[data-alcrs]').filter(x => x.checked && !x.disabled).map(x => x.dataset.alcrs), due: $('#al-due')?.value || null });

async function allocate(uid, name, { docs, codes, due }) {
  if (!docs.length && !codes.length) return 0;
  const sids = [];
  for (const id of docs) {
    const so = must(await sb.from('signoffs').insert({ client_id: S.client, document_id: id, sent_by: S.me.id }).select().single());
    must(await sb.from('signoff_people').insert({ signoff_id: so.id, user_id: uid, name }));
    sids.push(so.id);
  }
  if (codes.length) must(await sb.from('course_assignments').upsert(codes.map(c => ({ client_id: S.client, user_id: uid, course_code: c, due_on: due, assigned_by: S.me.id })), { onConflict: 'user_id,course_code' }));
  const titles = Object.fromEntries(codes.map(c => [c, CRS.json[c]?.title || c]));
  const r = await sb.functions.invoke('notify', { body: { type: 'starter', user_id: uid, signoff_ids: sids, courses: codes, course_titles: titles, due } });
  log(`${meName()} allocated ${[docs.length && plural(docs.length, 'document'), codes.length && plural(codes.length, 'course')].filter(Boolean).join(' and ')} to ${name}`);
  return r.data?.sent ?? 0;
}

function allocDialog(u) {
  const name = u.full_name || u.email;
  dialog(`Allocate to ${name}`, allocFields(u), 'Allocate', async () => {
    const pick = allocPicked();
    if (!pick.docs.length && !pick.codes.length) throw new Error('Tick at least one document or course');
    await allocate(u.id, name, pick); toast(`Allocated. ${name} has been emailed`); await reload();
  });
}
// load the course titles before a dialog needs them
async function warmCourses() { await Promise.all(myCourseCodes().map(c => courseJson(c).catch(() => null))); }

// ---------- data: allocations, and my own read-and-sign requests ----------
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    DB.cassign = []; DB.mysign = [];
    if (!S.client) return;
    const [a, m] = await Promise.all([
      sb.from('course_assignments').select('*').eq('client_id', S.client),
      isAdv() ? Promise.resolve({ data: [] }) : sb.from('signoff_people').select('id, token, signed_at, signoff_id, signoffs(document_id, documents(title))').eq('user_id', S.me.id).is('signed_at', null)]);
    DB.cassign = a.error ? [] : a.data || []; DB.mysign = m.error ? [] : m.data || [];
    if (DB.cassign.some(x => x.user_id === S.me?.id)) warmCourses().then(() => { if (S.view === 'home') renderHome(); });
  }; }

// ---------- home page: my to-do list ----------
function todoCard() {
  if (isAdv()) return '';
  const signs = DB.mysign || [];
  const mine = (DB.cassign || []).filter(a => a.user_id === S.me.id && !(DB.cresults || []).some(r => r.user_id === S.me.id && r.course_code === a.course_code && r.passed));
  if (!signs.length && !mine.length) return '';
  const due = d => d ? (days(d) < 0 ? `<span class="st over">Overdue since ${fmtS(d)}</span>` : `<span class="st soon">By ${fmtS(d)}</span>`) : '';
  return `<div class="card td-card"><h3>Your to-do list</h3><p class="muted">Asked of you by ${esc(client()?.name || 'your company')}.</p>
    ${signs.map(p => `<div class="td-row"><span class="td-ic">${ic('pen', 18)}</span><div><b>Read and sign</b><span>${esc(p.signoffs?.documents?.title || 'Document')}</span></div><button class="btn pri" data-signgo="${p.token}">Read and sign</button></div>`).join('')}
    ${mine.map(a => `<div class="td-row"><span class="td-ic">${ic('grad', 18)}</span><div><b>Training course</b><span>${esc(CRS.json[a.course_code]?.title || a.course_code)} ${due(a.due_on)}</span></div><button class="btn pri" data-crgo2="${a.course_code}">Start</button></div>`).join('')}</div>`;
}
document.addEventListener('click', e => { const g = e.target.closest('[data-signgo]'); if (!g) return; e.preventDefault(); location.hash = 'sign-' + g.dataset.signgo; location.reload(); }, true);
document.addEventListener('click', e => { const b = e.target.closest('[data-crgo2]'); if (!b) return; e.preventDefault(); coursePlayer(b.dataset.crgo2); }, true);
{ const _rh = renderHome; renderHome = function () {
    _rh();
    let box = $('#td-home'); if (!box) { box = document.createElement('div'); box.id = 'td-home'; ($('#rd-home') || $('#quick'))?.after(box); }
    if (box) box.innerHTML = todoCard();
  }; }

// ---------- courses page: allocations show for the person and for managers ----------
{ const _cs = crStatus; crStatus = function (r, c) {
    if (!r && c) { const a = (DB.cassign || []).find(x => x.user_id === S.me?.id && x.course_code === c.code); if (a) return { cls: a.due_on && days(a.due_on) < 0 ? 'bad' : 'warn', t: `Allocated to you${a.due_on ? `, complete by ${fmtS(a.due_on)}` : ''}` }; }
    return _cs(r, c);
  }; }
// managers: people allocated a course but not started yet appear in "Who has completed"
{ const _rc = renderCourses; renderCourses = async function () {
    const extra = (DB.cassign || []).filter(a => !(DB.cresults || []).some(r => r.user_id === a.user_id && r.course_code === a.course_code));
    const saved = DB.cresults;
    if (canSeeResults() && extra.length) DB.cresults = [...(DB.cresults || []), ...extra.map(a => ({ id: 'as-' + a.id, user_id: a.user_id, course_code: a.course_code, name: personName(a.user_id), course_title: CRS.json[a.course_code]?.title || a.course_code, modules_done: 0, score: null, passed: false, _alloc: a }))];
    try { await _rc(); } finally { DB.cresults = saved; }
  }; }
{ const _cs2 = crStatus; crStatus = function (r, c) {
    if (r && r._alloc) { const a = r._alloc; return { cls: a.due_on && days(a.due_on) < 0 ? 'bad' : '', t: `Not started${a.due_on ? `, due ${fmtS(a.due_on)}` : ''}` }; }
    return _cs2(r, c);
  }; }
