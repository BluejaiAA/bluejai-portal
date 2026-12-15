// ===== Responder flags (first aiders, fire wardens, spill responders, mental health first aiders) and job role packs =====
// Flags: set by Amie, directors (Level 3) and managers (Level 2); seen by everyone on Emergency information.
// Each flag is backed by matrix certificates chosen once per client; amber 90 days before expiry, red once expired.
// Job roles: packs of documents to read and sign, online courses and matrix courses. Amie and directors build them;
// drafts need approving before use. Giving someone a role pre-ticks the pack for review; nothing is sent automatically.
const RESP = [['faw', 'First aider (FAW)', 'First aider', 'FAW'], ['efaw', 'First aider (EFAW)', 'First aider', 'EFAW'], ['fire', 'Fire warden', 'Fire warden', 'FW'], ['spill', 'Spill responder', 'Spill responder', 'SR'], ['mhfa', 'Mental health first aider', 'Mental health first aider', 'MHFA']];
const respName = f => (RESP.find(r => r[0] === f) || [])[1] || f;
const RESP_WARN = 90;
Object.assign(ICO, { badge: '<circle cx="12" cy="8" r="5"/><path d="M8.5 12.5L7 22l5-3 5 3-1.5-9.5"/>' });

// ---------- data ----------
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    DB.jobroles = []; DB.responders = [];
    if (!S.client) return;
    const [j, r] = await Promise.all([
      (isAdv() || ['admin', 'download'].includes(S.me?.access)) ? sb.from('job_roles').select('*').eq('client_id', S.client).order('sort').order('name') : Promise.resolve({ data: [] }),
      sb.rpc('responders', { c: S.client })]);
    DB.jobroles = j.error ? [] : j.data || []; DB.responders = !r.error && Array.isArray(r.data) ? r.data : [];
  }; }
const liveRoles = () => (DB.jobroles || []).filter(r => r.status === 'live');
const mapOf = () => client()?.responder_courses || {};
// status of one person's flag: ok / soon / over / none (no certificate recorded) / unset (no certificate chosen for this flag yet)
function respStatus(staffId, flag) {
  if (!(mapOf()[flag] || []).length) return ['unset', 'Certificate not set up'];
  const r = (DB.responders || []).find(x => x.staff_id === staffId && x.flag === flag);
  if (!r || !r.recorded) return ['none', 'No certificate recorded'];
  if (!r.expires_on) return ['ok', `${r.course}, no expiry`];
  const n = days(r.expires_on);
  return n < 0 ? ['over', `${r.course} expired ${fmtS(r.expires_on)}`] : n <= RESP_WARN ? ['soon', `${r.course} expires ${fmtS(r.expires_on)}`] : ['ok', `${r.course} until ${fmtS(r.expires_on)}`];
}
const respBadges = s => (s.responder || []).map(f => { const [st, t] = respStatus(s.id, f); return `<span class="rbadge ${st}" title="${esc(respName(f))}: ${esc(t)}">${ic('badge', 13)} ${esc((RESP.find(r => r[0] === f) || [])[3] || f)}</span>`; }).join('');
const canFlag = () => isAdv() || ['admin', 'download'].includes(S.me?.access);
const staffByEmail = em => em ? DB.staff.find(s => s.email && s.email.toLowerCase() === String(em).toLowerCase()) : null;
const hasLogin = s => s?.email && (DB.people || []).some(p => p.email && p.email.toLowerCase() === s.email.toLowerCase());

// ---------- the pack a set of roles adds up to ----------
function packOf(ids) {
  const rs = (DB.jobroles || []).filter(r => ids.includes(r.id));
  return { docs: [...new Set(rs.flatMap(r => r.docs || []))], courses: [...new Set(rs.flatMap(r => r.courses || []))], matrix: [...new Set(rs.flatMap(r => r.matrix_courses || []))] };
}
const respChecks = (cur = []) => `<div class="rp-grid">${RESP.map(([k, l]) => `<label class="chk"><input type="checkbox" data-resp="${k}" ${cur.includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>`;
const roleChecks = (cur = [], attr = 'data-jr') => { const rs = liveRoles(); return rs.length ? `<div class="rp-grid">${rs.map(r => `<label class="chk"><input type="checkbox" ${attr}="${r.id}" ${cur.includes(r.id) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('')}</div>` : `<p class="muted" style="margin:4px 0">No job roles ready yet.${canManage() ? ' Set them up in <a href="#roles">Job roles</a>.' : ''}</p>`; };
const jrPicked = attr => $$(`[${attr}]`).filter(x => x.checked).map(x => x.getAttribute(attr));

// ---------- training matrix: person dialog with flags and job roles ----------
personDialog = function (p = {}) {
  dialog(p.id ? 'Edit person' : 'Add a person', `<label for="pp-n">Name</label><input id="pp-n" value="${esc(p.name || '')}"><label for="pp-r">Job title</label><input id="pp-r" value="${esc(p.job_role || '')}" placeholder="e.g. Sprayer"><label for="pp-e">Email (for read-and-sign links)</label><input id="pp-e" type="email" value="${esc(p.email || '')}">${siteSelect('pp-site', p.site_id ?? defSite())}
    <label style="margin-top:14px">Job roles</label><p class="muted" style="margin:0 0 4px;font-size:13px">The risk assessments and training their job needs. Matrix courses in the role show as Needed until recorded.</p>${roleChecks(p.job_roles || [])}
    <label style="margin-top:14px">Responder roles</label>${respChecks(p.responder || [])}
    <label class="chk"><input type="checkbox" id="pp-rp" ${p.responsible ? 'checked' : ''}> Responsible person (can be given actions)</label>${p.id ? '<label class="chk"><input type="checkbox" id="pp-left"> They have left (hide them)</label>' : ''}`, 'Save', async () => {
    const n = $('#pp-n').value.trim(); if (!n) throw new Error('Enter a name');
    const roles = jrPicked('data-jr'), flags = jrPicked('data-resp');
    const row = { client_id: S.client, name: n, job_role: $('#pp-r').value.trim() || null, email: $('#pp-e').value.trim() || null, site_id: siteVal('pp-site'), active: !$('#pp-left')?.checked, responsible: !!$('#pp-rp')?.checked, job_roles: roles };
    const saved = p.id ? must(await sb.from('staff').update(row).eq('id', p.id).select().single()) : must(await sb.from('staff').insert(row).select().single());
    must(await sb.rpc('set_responder', { s: saved.id, flags }));
    const before = p.job_roles || [], added = roles.filter(r => !before.includes(r)), pk = packOf(added);
    toast('Saved'); await reload();
    if (added.length && (pk.docs.length || pk.courses.length)) {
      const u = (DB.people || []).find(x => x.email && saved.email && x.email.toLowerCase() === saved.email.toLowerCase());
      if (u && canManage()) setTimeout(() => dialog(`Send ${n} their role pack?`, `<p>${esc(n)} has a portal login. Their new job role includes ${[pk.docs.length && plural(pk.docs.length, 'document'), pk.courses.length && plural(pk.courses.length, 'course')].filter(Boolean).join(' and ')}. I'll open the allocate form with these ticked so you can check them first.</p>`, 'Review and send', async () => { setTimeout(() => { warmCourses().then(() => allocDialog(u, added)); }, 50); }), 200);
      else if (!u && canManage()) setTimeout(() => dialog(`Invite ${n} to the portal?`, `<p>${esc(n)} doesn't have a portal login, so they can't read and sign or take courses online. Invite them now and their role pack will be ticked ready for you to check.</p>`, 'Invite them', async () => { setTimeout(() => jrInvite(saved, added), 50); }), 200);
    }
  });
};
// Level 2: flags only
function respDialog(p) {
  dialog(`Responder roles: ${p.name}`, `${respChecks(p.responder || [])}<p class="muted" style="font-size:13px">Shown on Emergency information so everyone knows who to go to. Each one turns amber ${RESP_WARN} days before their certificate runs out, and red once it has.</p>`, 'Save', async () => {
    must(await sb.rpc('set_responder', { s: p.id, flags: jrPicked('data-resp') })); toast('Saved'); await reload();
  });
}
// open the invite form for a matrix person, with their roles ticked
function jrInvite(st, roles) {
  warmCourses().then(() => { userDialog(); setTimeout(() => {
    if ($('#us-n')) $('#us-n').value = st.name || ''; if ($('#us-j')) $('#us-j').value = st.job_role || ''; if ($('#us-e')) $('#us-e').value = st.email || '';
    if ($('#us-a')) $('#us-a').value = 'level1';
    roles.forEach(id => { const c = $(`[data-jri="${id}"]`); if (c) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } });
  }, 150); });
}

// ---------- matrix: badges, Needed cells, and links to set up ----------
{ const _rt = renderTool; renderTool = async function () {
    await _rt();
    if (S.view !== 'tool') return;
    if (S.tool === 'training') matrixExtras();
    if (S.tool === 'roles') renderRoles();
  }; }
function matrixExtras() {
  const ps = people(), cs = DB.courses, rows = $$('#tl-body table.mx tr').slice(1);
  rows.forEach((tr, i) => {
    const p = ps[i]; if (!p) return;
    const td = tr.cells[0], b = respBadges(p), rl = (p.job_roles || []).map(id => DB.jobroles.find(r => r.id === id)?.name).filter(Boolean);
    if (b || rl.length) td.insertAdjacentHTML('beforeend', `<div class="rb-row">${b}${rl.length ? `<small class="muted">${esc(rl.join(', '))}</small>` : ''}</div>`);
    if (canFlag() && !canManage()) td.insertAdjacentHTML('beforeend', `<button class="linkbtn" data-respset="${p.id}">Responder roles</button>`);
    const need = packOf(p.job_roles || []).matrix;
    cs.forEach((c, j) => { if (!need.includes(c.id) || DB.training.some(r => r.staff_id === p.id && r.course_id === c.id)) return; const cell = tr.cells[j + 1]; if (!cell) return;
      const el = cell.querySelector('.cl') || cell; el.textContent = 'Needed'; el.classList.add('needed'); cell.title = `Needed for ${rl.join(', ')}`; });
  });
  const tb = $('#tl-btns');
  if (canManage() && tb && !$('#t-rmap')) tb.insertAdjacentHTML('beforeend', `<button class="btn" id="t-rmap">Responder certificates</button><a class="btn" href="#roles">Job roles</a>`);
  if ($('#t-rmap')) $('#t-rmap').onclick = respMapDialog;
  const unset = RESP.filter(([k]) => DB.staff.some(s => (s.responder || []).includes(k)) && !(mapOf()[k] || []).length);
  if (canManage() && unset.length) $('#tl-body').insertAdjacentHTML('afterbegin', `<div class="note-amber">Choose which certificate backs ${unset.map(r => r[1]).join(', ')} so the portal can warn before it runs out. <button class="linkbtn" id="t-rmap2">Set up now</button></div>`);
  if ($('#t-rmap2')) $('#t-rmap2').onclick = respMapDialog;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-respset]'); if (!b) return; e.preventDefault(); const p = DB.staff.find(s => s.id === b.dataset.respset); if (p) respDialog(p); });
function respMapDialog() {
  const m = mapOf();
  dialog('Responder certificates', `<p class="muted">For each responder role, tick the training matrix courses that count. A person's flag turns amber ${RESP_WARN} days before that certificate runs out, and red once it has.</p>${RESP.map(([k, l]) => `<details class="al-fold" ${(m[k] || []).length ? '' : 'open'}><summary><b>${esc(l)}</b><span class="muted al-cnt">${(m[k] || []).length ? (m[k] || []).map(id => DB.courses.find(c => c.id === id)?.name).filter(Boolean).join(', ') : 'Not set'}</span></summary>${DB.courses.map(c => `<label class="chk"><input type="checkbox" data-rmap="${k}" value="${c.id}" ${(m[k] || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</details>`).join('')}<p class="muted" style="font-size:13px">Course missing? Add it in the training matrix with Add a training record, then come back.</p>`, 'Save', async () => {
    const out = {}; RESP.forEach(([k]) => { out[k] = $$(`[data-rmap="${k}"]`).filter(x => x.checked).map(x => x.value); });
    must(await sb.rpc('set_responder_courses', { c: S.client, m: out })); const cl = client(); if (cl) cl.responder_courses = out; toast('Saved'); await reload();
  });
}

// ---------- Emergency information: who the responders are ----------
{ const _re = renderEmergency; renderEmergency = function () {
    _re();
    const sid = emSite(); if (!sid) return;
    const mine = DB.staff.length ? DB.staff.filter(s => s.active && (s.responder || []).length && (!s.site_id || s.site_id === sid))
      : [...new Map((DB.responders || []).filter(r => !r.site_id || r.site_id === sid).map(r => [r.staff_id, { id: r.staff_id, name: r.name, responder: (DB.responders || []).filter(x => x.staff_id === r.staff_id).map(x => x.flag) }])).values()];
    const groups = [['First aiders', ['faw', 'efaw']], ['Fire wardens', ['fire']], ['Spill responders', ['spill']], ['Mental health first aiders', ['mhfa']]];
    const html = groups.map(([h, fl]) => { const ps = mine.filter(s => (s.responder || []).some(f => fl.includes(f))); if (!ps.length) return '';
      return `<div class="rsp-g"><small>${h}</small>${ps.map(s => { const f = (s.responder || []).find(x => fl.includes(x)), [st, t] = respStatus(s.id, f);
        return `<div class="rsp ${st}"><b>${esc(s.name)}</b><span>${fl.length > 1 ? esc((RESP.find(r => r[0] === f) || [])[3]) + ' · ' : ''}${st === 'over' ? 'Certificate expired' : st === 'soon' ? 'Certificate due for renewal' : st === 'ok' ? 'In date' : ''}</span></div>`; }).join('')}</div>`; }).join('');
    const anchor = [...$$('#tl-body h3.em-h')].find(h => /Key contacts/.test(h.textContent));
    const box = `<h3 class="em-h">Your responders</h3>${html ? `<div class="rsp-grid">${html}</div>` : `<div class="empty">${canFlag() ? 'Mark first aiders, fire wardens and spill responders in the training matrix and they show here.' : 'No responders listed yet. Ask your manager.'}</div>`}`;
    if (anchor) anchor.insertAdjacentHTML('beforebegin', box);
  }; }

// ---------- Job roles tool ----------
TOOLS.roles = { n: 'Job roles', d: 'Packs of the risk assessments and training each job needs, like an induction pack. Give someone a job role and their pack is ticked ready to send.', stat: () => { const d = (DB.jobroles || []).filter(r => r.status === 'draft').length, l = liveRoles().length; return d ? [`${d} to check · ${l} in use`, 'w'] : [l ? `${l} in use` : 'Set up job roles']; } };
TOOL_ICONS.roles = 'badge';
function renderRoles() {
  const B = $('#tl-btns'), Y = $('#tl-body'), man = canManage(), rs = DB.jobroles || [];
  B.innerHTML = man ? `<button class="btn pri" id="jr-add">Add a job role</button><button class="btn" id="jr-map">Responder certificates</button>` : '';
  const cnt = r => [plural((r.docs || []).length, 'document'), plural((r.courses || []).length, 'online course'), plural((r.matrix_courses || []).length, 'matrix course')].join(' · ');
  const who = r => DB.staff.filter(s => s.active && (s.job_roles || []).includes(r.id)).length;
  Y.innerHTML = rs.length ? rs.map(r => `<div class="card jr-card"><div class="ch"><h3 style="margin:0">${esc(r.name)}</h3><span class="st ${r.status === 'live' ? 'ok' : 'soon'}">${r.status === 'live' ? 'In use' : 'Draft: check before use'}</span></div>${r.description ? `<p class="muted" style="margin:4px 0">${esc(r.description)}</p>` : ''}<p class="sample" style="margin:6px 0">${cnt(r)} · ${(who(r) === 1 ? '1 person' : `${who(r)} people`)}</p>${man ? `<div class="calbtns"><button class="btn" data-jredit="${r.id}">${r.status === 'live' ? 'Edit' : 'Check and edit'}</button>${r.status === 'draft' ? `<button class="btn pri" data-jrok="${r.id}">Approve for use</button>` : ''}</div>` : ''}</div>`).join('')
    : `<div class="empty-big"><b>No job roles yet</b>${man ? 'Add one for each kind of job, e.g. Office staff or Sprayer, and tick the risk assessments and training it needs.' : 'Your director or Amie sets these up.'}</div>`;
  if (!man) return;
  $('#jr-add').onclick = () => roleDialog(); $('#jr-map').onclick = respMapDialog;
  $$('[data-jredit]').forEach(b => b.onclick = () => roleDialog(rs.find(r => r.id === b.dataset.jredit)));
  $$('[data-jrok]').forEach(b => b.onclick = async () => { try { must(await sb.from('job_roles').update({ status: 'live', updated_by: S.me.id, updated_at: new Date().toISOString() }).eq('id', b.dataset.jrok)); log(`${meName()} approved the ${rs.find(r => r.id === b.dataset.jrok)?.name} job role`); toast('Approved. It can now be given to people'); await reload(); } catch (e) { fail(e); } });
}
async function roleDialog(r = {}) {
  await warmCourses();
  const docs = DB.docs.filter(d => d.folder_id !== 'up' && !d.hidden), order = [...new Set([...RA_FIRST.filter(f => docs.some(d => d.folder_id === f)), ...docs.map(d => d.folder_id)])];
  const sel = new Set(r.docs || []), codes = myCourseCodes();
  const grp = f => { const ds = docs.filter(d => d.folder_id === f).sort((a, b) => a.title.localeCompare(b.title)), on = ds.filter(d => sel.has(d.id)).length;
    return `<details class="al-fold" ${on ? 'open' : ''}><summary><label class="chk al-fall" onclick="event.stopPropagation()"><input type="checkbox" data-jrf="${esc(f)}" ${on && on === ds.length ? 'checked' : ''}> <b>${esc(folder(f)?.name || f)}</b></label><span class="muted al-cnt" data-jrc="${esc(f)}">${on ? `${on} of ${ds.length} ticked` : plural(ds.length, 'document')}</span></summary>${ds.map(d => `<label class="chk"><input type="checkbox" data-jrd="${d.id}" data-jrdf="${esc(f)}" ${sel.has(d.id) ? 'checked' : ''}> ${esc(d.title)}</label>`).join('')}</details>`; };
  dialog(r.id ? `Job role: ${r.name}` : 'Add a job role', `<label for="jr-n">Name</label><input id="jr-n" value="${esc(r.name || '')}" placeholder="e.g. Sprayer / painter"><label for="jr-d">Description (optional)</label><input id="jr-d" value="${esc(r.description || '')}" placeholder="e.g. Prepares and sprays vehicles in the booth">
    <label style="margin-top:14px">Risk assessments and documents to read and sign</label><div class="al-list">${order.map(grp).join('')}</div>
    ${codes.length ? `<label>Bluejai online courses</label><div class="al-list short">${codes.map(c => `<label class="chk"><input type="checkbox" data-jro="${c}" ${(r.courses || []).includes(c) ? 'checked' : ''}> ${esc(CRS.json[c]?.title || c)}</label>`).join('')}</div>` : ''}
    <label>Training matrix courses (shown as Needed until recorded)</label><div class="al-list short">${DB.courses.map(c => `<label class="chk"><input type="checkbox" data-jrm="${c.id}" ${(r.matrix_courses || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</div>
    ${r.id ? '<label class="chk" style="margin-top:12px"><input type="checkbox" id="jr-del"> Delete this job role</label>' : ''}`, r.status === 'draft' ? 'Save and approve' : 'Save', async () => {
    if (r.id && $('#jr-del')?.checked) { must(await sb.from('job_roles').delete().eq('id', r.id)); log(`${meName()} deleted the ${r.name} job role`); toast('Deleted'); return reload(); }
    const n = $('#jr-n').value.trim(); if (!n) throw new Error('Give the job role a name');
    const row = { client_id: S.client, name: n, description: $('#jr-d').value.trim() || null, docs: jrPicked('data-jrd'), courses: jrPicked('data-jro'), matrix_courses: jrPicked('data-jrm'), status: 'live', updated_by: S.me.id, updated_at: new Date().toISOString() };
    if (r.id) must(await sb.from('job_roles').update(row).eq('id', r.id)); else must(await sb.from('job_roles').insert(row));
    log(`${meName()} ${r.id ? 'updated' : 'added'} the ${n} job role`); toast('Saved'); await reload();
  });
}
document.addEventListener('change', e => {
  const f = e.target.closest && e.target.closest('[data-jrf]');
  if (f) { $$(`[data-jrdf="${CSS.escape(f.dataset.jrf)}"]`).forEach(x => x.checked = f.checked); jrCount(f.dataset.jrf); return; }
  const d = e.target.closest && e.target.closest('[data-jrd]'); if (d) jrCount(d.dataset.jrdf);
});
function jrCount(f) { const all = $$(`[data-jrdf="${CSS.escape(f)}"]`), on = all.filter(x => x.checked).length, fb = $(`[data-jrf="${CSS.escape(f)}"]`);
  if (fb) { fb.checked = on > 0 && on === all.length; fb.indeterminate = on > 0 && on < all.length; } const c = $(`[data-jrc="${CSS.escape(f)}"]`); if (c) c.textContent = on ? `${on} of ${all.length} ticked` : plural(all.length, 'document'); }

// ---------- invite form and Allocate: choose job roles, which pre-tick their pack ----------
{ const _af = allocFields; allocFields = function (u) {
    const base = _af(u), st = u ? staffByEmail(u.email) : null, cur = st?.job_roles || [];
    if (!liveRoles().length && !canManage()) return base;
    return `<div class="jr-box"><h4>Job roles</h4><p class="muted" style="margin:0 0 6px;font-size:13px">Ticking a role ticks its risk assessments and courses below, ready for you to check before sending.</p>${roleChecks(cur, 'data-jri')}<p class="muted jr-matrix" id="jr-mx"></p></div>` + base;
  }; }
document.addEventListener('change', e => {
  const c = e.target.closest && e.target.closest('[data-jri]'); if (!c) return;
  const on = jrPicked('data-jri'), now = packOf(on), was = packOf([c.dataset.jri]);
  const box = $('details.al-box'); if (box && c.checked) box.open = true;
  // tick: add this role's items; untick: remove its items unless another ticked role still needs them
  $$('[data-aldoc]').filter(x => !x.disabled).forEach(x => { const id = x.dataset.aldoc; if (c.checked && was.docs.includes(id)) x.checked = true; else if (!c.checked && was.docs.includes(id) && !now.docs.includes(id)) x.checked = false; });
  $$('[data-alcrs]').filter(x => !x.disabled).forEach(x => { const id = x.dataset.alcrs; if (c.checked && was.courses.includes(id)) x.checked = true; else if (!c.checked && was.courses.includes(id) && !now.courses.includes(id)) x.checked = false; });
  new Set($$('[data-aldoc]').map(x => x.dataset.alf)).forEach(f => { alCount(f); if (c.checked && $$(`[data-alf="${CSS.escape(f)}"]`).some(x => x.checked && was.docs.includes(x.dataset.aldoc))) { const d = $(`[data-alfold="${CSS.escape(f)}"]`)?.closest('details'); if (d) d.open = true; } });
  const mx = now.matrix.map(id => DB.courses.find(x => x.id === id)?.name).filter(Boolean), el = $('#jr-mx');
  if (el) el.innerHTML = mx.length ? `Also needs, recorded in the training matrix: <b>${mx.map(esc).join(', ')}</b>` : '';
});
// save the job roles onto their matrix record (made if they don't have one yet)
async function jrSave(email, name, title, siteIds) {
  if (!$$('[data-jri]').length || !email) return;
  const roles = jrPicked('data-jri'); let st = staffByEmail(email);
  if (!st && !roles.length) return;
  if (st) must(await sb.from('staff').update({ job_roles: roles }).eq('id', st.id));
  else must(await sb.from('staff').insert({ client_id: S.client, name: name || email, email, job_role: title || null, job_roles: roles, site_id: Array.isArray(siteIds) && siteIds.length === 1 ? siteIds[0] : null }));
}
allocDialog = function (u, preRoles) {
  const name = u.full_name || u.email;
  dialog(`Allocate to ${name}`, allocFields(u), 'Allocate', async () => {
    const pick = allocPicked(), st = staffByEmail(u.email), roles = $$('[data-jri]').length ? jrPicked('data-jri') : null;
    const rolesChanged = roles && JSON.stringify([...roles].sort()) !== JSON.stringify([...(st?.job_roles || [])].sort());
    if (!pick.docs.length && !pick.codes.length && !rolesChanged) throw new Error('Tick at least one job role, document or course');
    if (rolesChanged) await jrSave(u.email, name, u.job_title, u.site_ids);
    if (pick.docs.length || pick.codes.length) { await allocate(u.id, name, pick); toast(`Allocated. ${name} has been emailed`); } else toast('Job roles saved');
    await reload();
  });
  if (preRoles?.length) setTimeout(() => preRoles.forEach(id => { const c = $(`[data-jri="${id}"]`); if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } }), 80);
};
