// ===== Training done elsewhere (third-party training): logged with the provider, dates, notes and a certificate,
// and it goes straight onto the training matrix. Level 3 and Level 2 log it for anyone on the matrix; Level 1 for
// themselves (added to the matrix if they aren't on it). Anyone logging can add a new course. Directors are emailed.
// The database (log_training, certs bucket) enforces who can do what.

async function certUrl(path) {
  const { data, error } = await sb.storage.from('certs').createSignedUrl(path, 600);
  if (error) throw error; return data.signedUrl;
}
async function openCert(path) {
  const w = window.open('', '_blank');
  try { const u = await certUrl(path); if (w) w.location = u; else location.href = u; }
  catch (e) { w?.close(); toast('Couldn\'t open the certificate: ' + (e.message || e)); }
}
async function certUpload(staffId, f) {
  if (!f) return null;
  if (f.size > 20 * 1048576) throw new Error('That file is over 20 MB. Try a photo or a smaller PDF');
  const path = `${S.client}/${staffId}/${Date.now()}-${safeName(f.name)}`;
  const { error } = await sb.storage.from('certs').upload(path, f, { contentType: f.type || undefined });
  if (error) throw error; return path;
}

// the form, shared by the matrix (Level 2, 3, Amie) and My training (Level 1)
function trBody(r, courses, courseId, personSel) {
  return `${personSel}
    <label for="tr-c">Training</label><select id="tr-c">${courses.map(c => `<option value="${c.id}" ${c.id === (courseId || r.course_id) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new" ${courses.length ? '' : 'selected'}>+ Add a new course…</option></select>
    <input id="tr-cn" class="${courses.length ? 'hide' : ''}" placeholder="Course name, e.g. Abrasive wheels" style="margin-top:8px" aria-label="New course name">
    <label for="tr-pv">Training provider</label><input id="tr-pv" value="${esc(r.provider || '')}" placeholder="Who ran the course (leave blank if in-house)">
    <div class="two"><div><label for="tr-d">Completed</label><input id="tr-d" type="date" value="${r.completed_on || iso(todayD())}"></div><div><label for="tr-e">Runs out (leave blank if never)</label><input id="tr-e" type="date" value="${r.expires_on || ''}"></div></div>
    <label for="tr-f">Certificate (PDF or photo)</label>${r.cert_path ? `<p class="sample" style="margin:0 0 6px">A certificate is already saved. <button type="button" class="pill-btn" data-certview="${esc(r.cert_path)}">View it</button> Choose a file only to replace it.</p>` : ''}<input id="tr-f" type="file" accept="application/pdf,image/*">
    <label for="tr-nt">Notes</label><input id="tr-nt" value="${esc(r.notes || '')}" placeholder="e.g. hours, grade, licence number">`;
}
function trWire() {
  $('#tr-c').onchange = () => $('#tr-cn').classList.toggle('hide', $('#tr-c').value !== '__new');
  $$('[data-certview]').forEach(b => b.onclick = e => { e.preventDefault(); openCert(b.dataset.certview); });
}
async function trSave(staffId) {
  let cid = $('#tr-c').value, cname = null;
  if (cid === '__new') { cname = $('#tr-cn').value.trim(); if (!cname) throw new Error('Name the course'); cid = null; }
  const path = await certUpload(staffId, $('#tr-f').files[0]);
  const tid = must(await sb.rpc('log_training', { c: S.client, p_staff: isL1() ? null : staffId, p_course: cid, p_course_name: cname,
    p_completed: $('#tr-d').value || null, p_expires: $('#tr-e').value || null, p_provider: $('#tr-pv').value, p_notes: $('#tr-nt').value, p_cert: path }));
  notify('training', tid);
  return tid;
}

// Level 2, Level 3 and Amie: the matrix form (replaces the older one)
function trainingDialog(staffId, courseId) {
  const man = canManage();
  const r = DB.training.find(x => x.staff_id === staffId && x.course_id === courseId) || {};
  const sel = `<label for="tr-p">Person</label><select id="tr-p">${people().map(p => `<option value="${p.id}" ${p.id === staffId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
  dialog('Training record', trBody(r, DB.courses, courseId, sel) + (man && r.id ? '<label class="chk"><input type="checkbox" id="tr-del"> Delete this record</label>' : ''), 'Save', async () => {
    if (r.id && $('#tr-del')?.checked) { must(await sb.from('training').delete().eq('id', r.id)); toast('Deleted'); return reload(); }
    const sid = $('#tr-p').value; if (!sid) throw new Error('Choose the person');
    await trSave(sid);
    log(`${meName()} logged training for ${staffName(sid)}`); toast('Saved to the training matrix'); await reload();
  });
  trWire();
}

// ----- Level 1: My training -----
const MYTR_TOOL = { n: 'My training', d: 'Training you have done, including courses run by other providers. Add one with its certificate and it goes on your company\'s training matrix.', stat: () => [] };
if (typeof L1_TOOLS !== 'undefined' && !L1_TOOLS.includes('mytraining')) L1_TOOLS.push('mytraining');
if (typeof TOOL_ICONS !== 'undefined') TOOL_ICONS.mytraining = 'trn';
if (typeof TOOL_GROUPS !== 'undefined') { const g = TOOL_GROUPS.find(x => x[0] === 'People and training'); if (g && g[1] && !g[1].includes('mytraining')) g[1].splice(1, 0, 'mytraining'); }

{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    if (S.client && isL1()) TOOLS.mytraining = MYTR_TOOL; else delete TOOLS.mytraining;
  }; }

{ const _rt = renderTool; renderTool = function () {
    if (S.tool !== 'mytraining') { _rt(); return trMatrixExtras(); }
    const t = MYTR_TOOL; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
    $('#tl-btns').innerHTML = '<button class="btn pri" id="t-mytr">Add training I\'ve done</button>';
    $('#t-mytr').onclick = () => myTrainingDialog();
    renderMyTraining();
  }; }

async function renderMyTraining() {
  const Y = $('#tl-body'); Y.innerHTML = '<div class="empty-big">Loading…</div>';
  try {
    const rows = must(await sb.rpc('my_training', { c: S.client })) || [];
    DB.mytraining = rows;
    Y.innerHTML = rows.length ? `<div class="card">${rows.map(r => { const [s, l] = trSt(r); return `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><b>${esc(r.course)}</b><span class="st ${s}">${l}</span><span class="mt" style="grid-column:1/3">${r.provider ? esc(r.provider) + ' · ' : ''}${r.completed_on ? 'Done ' + fmtS(r.completed_on) : ''}${r.expires_on ? ' · runs out ' + fmtS(r.expires_on) : ''}${r.notes ? ' · ' + esc(r.notes) : ''}
        <span class="calbtns" style="margin-top:6px">${r.cert_path ? `<button class="pill-btn" data-certview="${esc(r.cert_path)}">Certificate</button>` : ''}<button class="pill-btn" data-mytr="${r.id}">Update</button></span></span></div>`; }).join('')}</div>`
      : `<div class="empty-big"><b>Nothing logged yet</b>Done a course with another provider, like first aid or forklift training? Tap <b>Add training I've done</b> and add the certificate.</div>`;
    $$('#tl-body [data-certview]').forEach(b => b.onclick = () => openCert(b.dataset.certview));
    $$('#tl-body [data-mytr]').forEach(b => b.onclick = () => myTrainingDialog(rows.find(x => x.id === b.dataset.mytr)));
  } catch (e) { Y.innerHTML = `<div class="empty-big"><b>Couldn't load your training</b>${esc(e.message || '')}</div>`; }
}

async function myTrainingDialog(r = {}) {
  let cs = [];
  try { cs = must(await sb.rpc('my_courses', { c: S.client })) || []; } catch (e) { cs = []; }
  dialog(r.id ? 'Update training' : 'Add training I\'ve done', trBody(r, cs, r.course_id, ''), 'Save', async () => {
    const sid = must(await sb.rpc('my_staff_id', { c: S.client, make: true }));
    if (!sid) throw new Error('Couldn\'t find you on the training matrix. Please ask your manager');
    await trSave(sid);
    toast('Saved. It\'s on your training matrix'); renderMyTraining();
  });
  trWire();
}

// matrix: a certificate mark on cells, and Level 2 can log training too
function trMatrixExtras() {
  if (S.tool !== 'training' || !S.client) return;
  $$('#tl-body [data-cell]').forEach(b => { const [p, c] = b.dataset.cell.split('|'); const r = DB.training.find(x => x.staff_id === p && x.course_id === c); if (r?.cert_path && !b.querySelector('.cdot')) b.insertAdjacentHTML('beforeend', '<i class="cdot" title="Certificate saved"></i>'); });
  if (canManage() || !canContribute()) return;
  const B = $('#tl-btns');
  if (!$('#t-tr3')) { B.insertAdjacentHTML('afterbegin', '<button class="btn pri" id="t-tr3">Add a training record</button>'); $('#t-tr3').onclick = () => trainingDialog(); }
  $$('#tl-body table.mx span.cl').forEach(sp => {
    const td = sp.closest('td'), tr = td.closest('tr'), i = [...tr.children].indexOf(td) - 1, pi = [...tr.parentNode.children].indexOf(tr) - 1;
    const p = people()[pi], c = DB.courses[i]; if (!p || !c) return;
    const r = DB.training.find(x => x.staff_id === p.id && x.course_id === c.id);
    sp.outerHTML = `<button class="${sp.className}" style="border:0;cursor:pointer;font:inherit;font-weight:700" data-cell="${p.id}|${c.id}" aria-label="${esc(p.name)}, ${esc(c.name)}">${sp.innerHTML}${r?.cert_path ? '<i class="cdot" title="Certificate saved"></i>' : ''}</button>`;
  });
  const tip = [...$$('#tl-body p.sample')].find(x => /runs out/.test(x.textContent)); if (tip && !/Tap a cell/.test(tip.textContent)) tip.textContent += ' Tap a cell to update it.';
}
