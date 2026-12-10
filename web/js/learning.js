// ===== Online training: course library (Amie), courses ticked onto each login (Amie and client admins),
// My training (every user) and the course player: module videos, games, server-marked test and certificate =====
Object.assign(ICO, {
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>',
  grad: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/><path d="M22 9v6"/>',
  cert: '<rect x="3" y="4" width="18" height="13" rx="2"/><circle cx="12" cy="17" r="3"/><path d="M10.5 19.5 10 22l2-1 2 1-.5-2.5M7 8h10M7 11h6"/>'
});
Object.assign(TOOL_ICONS, { mytraining: 'play', elearn: 'grad', courses: 'cert' });
DB.el = { courses: [], addons: [], assign: [], progress: [], certs: [] };
const EL_TOOLS = {
  mytraining: { n: 'My training', d: 'The health and safety courses on your login. Each course has short videos and games, then a final test. Your certificate is ready as soon as you pass.',
    stat: () => { const l = elMine(), todo = l.filter(c => !['ok'].includes(elStatus(S.me.id, c)[0])).length; return !l.length ? ['No courses yet'] : todo ? [`${todo} to do`, 'w'] : ['All up to date']; } },
  elearn: { get n() { return 'Training courses'; },
    get d() { return isAdv() ? 'Choose which add-on courses this client has, then tick the courses each person should do. Everyone gets the Core courses.' : 'Tick the courses each person should do. They see them under My training when they sign in, and their training matrix fills in when they pass.'; },
    stat: () => { const a = DB.el.assign, p = a.filter(x => elStatus(x.user_id, elCourse(x.course_id))[0] === 'ok').length; return a.length ? [`${p} of ${a.length} passed`, p < a.length ? 'w' : ''] : ['Tick courses for your team']; } },
  courses: { n: 'Course library', d: 'Your online courses. Add a course package, check it in preview, then publish it. Core courses are offered to every client; add-ons are switched on per client.',
    stat: () => { const n = DB.el.courses.length, pub = DB.el.courses.filter(c => c.status === 'published').length; return [n ? `${pub} published · ${n - pub} draft` : 'Add your first course']; } }
};

// ---------- data ----------
const elCourse = id => DB.el.courses.find(c => c.id === id);
const elAvail = () => DB.el.courses.filter(c => c.status === 'published' && (c.tier === 'core' || DB.el.addons.some(a => a.course_id === c.id)));
const elMine = () => DB.el.assign.filter(a => a.user_id === S.me.id).map(a => elCourse(a.course_id)).filter(Boolean);
const elCert = (uid, cid) => DB.el.certs.filter(x => x.user_id === uid && x.course_id === cid).sort((a, b) => a.created_at < b.created_at ? 1 : -1)[0];
const elProg = (uid, cid) => DB.el.progress.find(p => p.user_id === uid && p.course_id === cid);
function elModsDone(p, course) { if (!p || !course) return 0; const n = course.modules_n || 0; let k = 0; for (let i = 0; i < n; i++) { const m = p.modules?.[i]; if (m?.watched && m?.game) k++; } return k; }
// [class, label] for a person and a course
function elStatus(uid, c) {
  if (!c) return ['', ''];
  const cert = elCert(uid, c.id), p = elProg(uid, c.id);
  if (cert) { const d = days(cert.refresher_on); if (d < 0) return ['over', 'Refresher overdue']; if (d <= 30) return ['soon', `Refresher due ${fmtS(cert.refresher_on)}`]; if (!p || new Date(p.updated_at) <= new Date(cert.created_at)) return ['ok', `Passed ${fmtS(cert.passed_on)}`]; }
  const fresh = p && (!cert || new Date(p.updated_at) > new Date(cert.created_at)) && p.version === c.version;
  if (fresh && Object.keys(p.modules || {}).length) return ['soon', `In progress · ${elModsDone(p, c)} of ${c.modules_n || '?'} modules`];
  if (cert) return ['ok', `Passed ${fmtS(cert.passed_on)}`];
  const a = DB.el.assign.find(x => x.user_id === uid && x.course_id === c.id);
  if (a?.due_on && days(a.due_on) < 0) return ['over', `Overdue since ${fmtS(a.due_on)}`];
  return ['new', a?.due_on ? `Not started · due ${fmtS(a.due_on)}` : 'Not started'];
}

async function elLoad() {
  const c = S.client, safe = async q => { const r = await q; return r.error ? [] : (r.data || []); };
  const cols = 'id, code, title, topic, summary, tier, sectors, version, duration_minutes, pass_mark, question_count, module_count, refresher_months, matrix_name, status, files_path, updated_at';
  const [courses, addons, assign, progress, certs] = await Promise.all([
    safe(sb.from('elearning').select(cols).order('title')),
    c ? safe(sb.from('client_elearning').select('*').eq('client_id', c)) : [],
    c ? safe(sb.from('elearning_assignments').select('*').eq('client_id', c)) : [],
    c ? safe(sb.from('elearning_progress').select('user_id, course_id, version, modules, updated_at').eq('client_id', c)) : [],
    c ? safe(sb.from('elearning_certificates').select('*').eq('client_id', c).order('created_at', { ascending: false })) : []
  ]);
  courses.forEach(x => { x.modules_n = x.module_count || 0; });
  Object.assign(DB.el, { courses, addons, assign, progress, certs });
}
// which training tools this person sees, placed after the training matrix
function elTools() {
  const want = { mytraining: !isAdv() && !!S.me?.client_id, elearn: canManage() && !!S.client, courses: isAdv() };
  const rest = Object.entries(TOOLS).filter(([k]) => !EL_TOOLS[k]);
  for (const k of Object.keys(TOOLS)) delete TOOLS[k];
  let placed = false;
  const put = () => { for (const k of ['mytraining', 'elearn', 'courses']) if (want[k]) TOOLS[k] = EL_TOOLS[k]; placed = true; };
  for (const [k, v] of rest) { TOOLS[k] = v; if (k === 'training') put(); }
  if (!placed) put();
}
{ const _lc = loadClient; loadClient = async function () { await _lc(); await elLoad(); elTools(); }; }
{ const _lb = loadBase; loadBase = async function () { await _lb(); elTools(); }; }

// Level 1 users get My training too (level1.js limits their menu to a short list)
if (typeof L1_TOOLS !== 'undefined' && !L1_TOOLS.includes('mytraining')) L1_TOOLS.push('mytraining');

// ---------- routing: #learn-<course id> opens the player ----------
{ const _route = route;
  route = function () {
    const h = decodeURIComponent(location.hash.slice(1)), m = h.match(/^learn-([0-9a-f-]{8,})$/i);
    if (m && S.me) { S.view = 'tool'; S.tool = 'learnplay'; S.course = m[1]; close(); render(); window.scrollTo(0, 0); return; }
    return _route();
  }; }

// ---------- tool screens ----------
{ const _rt = renderTool;
  renderTool = function () {
    const k = S.tool;
    if (!['mytraining', 'elearn', 'courses', 'learnplay'].includes(k)) return _rt();
    const B = $('#tl-btns'), Y = $('#tl-body'); B.innerHTML = '';
    if (k === 'learnplay') return elPlayer(S.course);
    const t = EL_TOOLS[k]; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
    if (k === 'mytraining') return elMyTraining(Y);
    if (k === 'elearn') return elManage(B, Y);
    if (k === 'courses') return elLibrary(B, Y);
  }; }

function elCard(c, uid, opts = {}) {
  const [s, l] = elStatus(uid, c), p = elProg(uid, c.id), cert = elCert(uid, c.id), n = c.modules_n || 0, dn = elModsDone(p, c);
  const pct = s === 'ok' ? 100 : n ? Math.round(dn / n * 100) : 0;
  const go = s === 'ok' ? 'Review the course' : s === 'over' || s === 'soon' && cert ? 'Start the refresher' : dn || (p && Object.keys(p.modules || {}).length) ? 'Carry on' : 'Start the course';
  return `<div class="card lr-ccard"><div class="lr-ch"><span class="lr-ci">${ic('play', 26)}</span><div><h3>${esc(c.title)}</h3><p class="muted">${esc(c.summary || c.topic || '')}</p></div></div>
   <div class="lr-meta">${c.duration_minutes ? `<span>About ${c.duration_minutes} minutes</span>` : ''}${n ? `<span>${n} modules</span>` : ''}${c.question_count ? `<span>${c.question_count}-question test</span>` : ''}<span>Refresher every ${c.refresher_months || 12} months</span></div>
   <div class="bar2" aria-hidden="true"><i style="width:${pct}%"></i></div>
   <div class="lr-cf"><span class="st ${s}">${esc(l)}</span><span class="lr-sp"></span>${cert && !opts.noCert ? `<button class="btn" data-elcert="${cert.id}">${ic('cert', 16)} Certificate</button>` : ''}<a class="btn pri" href="#learn-${c.id}">${go}</a></div></div>`;
}

function elMyTraining(Y) {
  const l = elMine();
  Y.innerHTML = l.length ? `<div class="lr-grid">${l.map(c => elCard(c, S.me.id)).join('')}</div><p class="sample">General awareness training only. It does not replace your workplace's risk assessments, procedures, instruction, supervision or task-specific training.</p>`
    : `<div class="empty-big"><b>No courses on your login yet</b>Your manager or ${esc(SET.adviser_name)} will add the courses you need. They'll show here, and you'll get an email.</div>`;
}

// ----- Amie and client admins: which courses each person does -----
const elMailQ = {};
function elQueueMail(uid, cid) {
  const q = elMailQ[uid] ||= { ids: new Set(), t: 0 }; q.ids.add(cid); clearTimeout(q.t);
  q.t = setTimeout(async () => { const ids = [...q.ids]; delete elMailQ[uid]; try { await sb.functions.invoke('training', { body: { action: 'assigned', user_id: uid, course_ids: ids } }); } catch (e) { console.warn('training email', e); } }, 6000);
}
function elManage(B, Y) {
  const adv = isAdv(), av = elAvail(), people = DB.people.filter(p => p.role !== 'adviser' && (!p.access_expires || days(p.access_expires) >= 0));
  const pubAll = DB.el.courses.filter(c => c.status === 'published');
  S.elMail ??= true;
  const head = adv ? `<div class="card" style="margin-bottom:14px"><h3 style="margin:0 0 4px">Courses for ${esc(client()?.name || 'this client')}</h3><p class="muted" style="margin:0 0 10px">Core courses are included for every client. Tick the add-ons this client has bought.</p>
     <div class="lr-ticks">${pubAll.map(c => `<label class="chk"><input type="checkbox" data-eladd="${c.id}" ${c.tier === 'core' || DB.el.addons.some(a => a.course_id === c.id) ? 'checked' : ''} ${c.tier === 'core' ? 'disabled' : ''}> ${esc(c.title)} <span class="lr-tag ${c.tier}">${c.tier === 'core' ? 'Core' : 'Add-on'}</span></label>`).join('') || '<p class="muted">No published courses yet. Add one in the Course library.</p>'}</div></div>` : '';
  if (!av.length) { Y.innerHTML = head + `<div class="empty-big"><b>No courses available yet</b>${adv ? 'Publish a course in the Course library, or switch on an add-on above.' : `${esc(SET.adviser_name)} will add courses here.`}</div>`; return; }
  if (!people.length) { Y.innerHTML = head + `<div class="empty-big"><b>No logins yet</b>${adv ? 'Invite people under Users and access, then tick their courses here.' : `Ask ${esc(SET.adviser_name)} to set up logins for your team, then tick their courses here.`}</div>`; return; }
  const has = (u, c) => DB.el.assign.some(a => a.user_id === u && a.course_id === c);
  Y.innerHTML = head + `<div class="card"><div class="lr-gh"><h3 style="margin:0">Who does which course</h3><label class="chk" style="margin:0"><input type="checkbox" id="el-mail" ${S.elMail ? 'checked' : ''}> Email people when I add a course</label></div>
    <div class="scroll"><table class="mx lr-mx"><tr><th>Person</th>${av.map(c => `<th><span>${esc(c.title)}</span><button class="lr-all" data-elall="${c.id}" title="Tick this course for everyone">Tick all</button></th>`).join('')}</tr>
    ${people.map(p => `<tr><td><b>${esc(p.full_name || p.email)}</b><br><small class="muted">${esc(p.job_title || p.email)}</small></td>${av.map(c => { const on = has(p.id, c.id), [s, l] = on ? elStatus(p.id, c) : ['', '']; const cert = on && elCert(p.id, c.id);
      return `<td><label class="lr-cell"><input type="checkbox" data-elasg="${p.id}|${c.id}" ${on ? 'checked' : ''} aria-label="${esc(c.title)} for ${esc(p.full_name || p.email)}"><span class="lr-cs st-${s}">${on ? esc(l) : 'Not added'}</span></label>${cert ? `<button class="lr-link" data-elcert="${cert.id}">Certificate</button>` : ''}</td>`; }).join('')}</tr>`).join('')}</table></div>
    <p class="sample">Ticked courses appear under My training for that person. When they pass, their training matrix entry and certificate are added automatically, with a refresher date.</p></div>`
    + (DB.el.certs.length ? `<h3 style="margin:22px 0 8px">Latest certificates</h3>${DB.el.certs.slice(0, 12).map(x => `<div class="row"><b>${esc(x.learner_name)}</b><span class="mt">${esc(x.course_title)} · Passed ${fmtS(x.passed_on)} · ${x.score}/${x.total} · Refresher by ${fmtS(x.refresher_on)} · ${esc(x.ref)}</span><span class="rb"><button class="btn" data-elcert="${x.id}">${ic('cert', 16)} View</button></span></div>`).join('')}` : '');
  $('#el-mail').onchange = e => { S.elMail = e.target.checked; };
}
async function elSetAssign(uid, cid, on) {
  if (on) { const row = must(await sb.from('elearning_assignments').insert({ client_id: S.client, user_id: uid, course_id: cid, assigned_by: S.me.id }).select().single()); DB.el.assign.push(row); if (S.elMail) elQueueMail(uid, cid); }
  else { must(await sb.from('elearning_assignments').delete().eq('user_id', uid).eq('course_id', cid)); DB.el.assign = DB.el.assign.filter(a => !(a.user_id === uid && a.course_id === cid)); }
}

// ----- Amie: the course library -----
function elLibrary(B, Y) {
  B.innerHTML = `<button class="btn pri" id="el-add">Add or update a course</button>`;
  const l = DB.el.courses;
  Y.innerHTML = l.length ? l.map(c => `<div class="row"><b>${esc(c.title)} <span class="lr-tag ${c.tier}">${c.tier === 'core' ? 'Core' : 'Add-on'}</span></b><span class="mt">${esc(c.code)} · v${esc(c.version)} · ${c.modules_n} modules · ${c.question_count}-question test, pass mark ${c.pass_mark} · refresher ${c.refresher_months} months${c.sectors?.length ? ' · ' + esc(c.sectors.join(', ')) : ''} · Updated ${fmt(new Date(c.updated_at))}</span><span class="rb"><span class="st ${c.status === 'published' ? 'ok' : 'draft'}">${c.status === 'published' ? 'Published' : 'Draft'}</span><a class="btn" href="#learn-${c.id}">Preview</a><button class="btn" data-eledit="${c.id}">Edit</button></span></div>`).join('')
    + `<p class="sample">Drafts are hidden from clients. Publish a course once its content has been signed off by a competent person.</p>`
    : `<div class="empty-big"><b>No courses yet</b>Choose <b>Add or update a course</b> and pick the course folder. It needs the course file (ending .bluejai.json) and the videos and pictures it names.</div>`;
  $('#el-add').onclick = elUploadDialog;
}

function elEditDialog(c) {
  dialog(`Edit ${c.title}`, `<div class="two"><div><label for="ce-t">Type</label><select id="ce-t"><option value="core" ${c.tier === 'core' ? 'selected' : ''}>Core: every client</option><option value="addon" ${c.tier === 'addon' ? 'selected' : ''}>Add-on: switched on per client</option></select></div>
     <div><label for="ce-s">Status</label><select id="ce-s"><option value="draft" ${c.status === 'draft' ? 'selected' : ''}>Draft (hidden from clients)</option><option value="published" ${c.status === 'published' ? 'selected' : ''}>Published</option></select></div></div>
     <label for="ce-sec">Sectors it suits <span class="muted">(optional, comma separated)</span></label><input id="ce-sec" value="${esc((c.sectors || []).join(', '))}" placeholder="e.g. motor, manufacturing">
     <div class="two"><div><label for="ce-r">Refresher every (months)</label><input id="ce-r" type="number" min="1" max="60" value="${c.refresher_months || 12}"></div><div><label for="ce-m">Name in the training matrix</label><input id="ce-m" value="${esc(c.matrix_name || c.title)}"></div></div>
     <label class="chk"><input type="checkbox" id="ce-del"> Delete this course, with everyone's progress and certificates for it</label>`, 'Save', async () => {
    if ($('#ce-del').checked) { if (!confirm(`Delete ${c.title}? People's certificates for it will be removed too (their training matrix entries stay).`)) return false; must(await sb.from('elearning').delete().eq('id', c.id)); toast('Course deleted'); return reload(); }
    must(await sb.from('elearning').update({ tier: $('#ce-t').value, status: $('#ce-s').value, sectors: $('#ce-sec').value.split(',').map(s => s.trim()).filter(Boolean), refresher_months: Math.max(1, +$('#ce-r').value || 12), matrix_name: $('#ce-m').value.trim() || null }).eq('id', c.id));
    toast('Course saved'); await reload();
  });
}

// Reads a course package: the .bluejai.json file plus the media it names
function elCheckPackage(json, files) {
  if (json.format !== 'bluejai-course/1') throw new Error('That course file is not in the portal course format (bluejai-course/1).');
  for (const k of ['code', 'title', 'version']) if (!json[k]) throw new Error(`The course file has no ${k}.`);
  if (!/^[A-Za-z0-9-]{2,30}$/.test(json.code)) throw new Error('The course code can only use letters, numbers and dashes.');
  if (!Array.isArray(json.modules) || !json.modules.length) throw new Error('The course file has no modules.');
  const qs = json.test?.questions; if (!Array.isArray(qs) || !qs.length) throw new Error('The course file has no final test questions.');
  qs.forEach((q, i) => { if (!q.q || !Array.isArray(q.o) || q.o.length < 2 || !(q.a >= 0 && q.a < q.o.length)) throw new Error(`Test question ${i + 1} is incomplete or its answer is out of range.`); });
  const need = new Set(); if (json.thumb) need.add(json.thumb);
  json.modules.forEach((m, i) => { if (!m.title) throw new Error(`Module ${i + 1} has no title.`); if (m.video) need.add(m.video); if (m.captions) need.add(m.captions); if (m.game?.type === 'hazard') Object.values(m.game.scenes || {}).forEach(s => s.img && need.add(s.img)); });
  const byName = new Map(files.map(f => [f.name, f]));
  const missing = [...need].filter(n => !byName.has(n)); if (missing.length) throw new Error('These files are missing from what you picked: ' + missing.join(', '));
  const big = [...need].map(n => byName.get(n)).filter(f => f.size > 50 * 1048576); if (big.length) throw new Error('These files are over 50 MB: ' + big.map(f => f.name).join(', '));
  return [...need].map(n => byName.get(n));
}
function elUploadDialog() {
  dialog('Add or update a course', `<p class="muted" style="margin:0">Pick the course folder. It holds the course file (ending <b>.bluejai.json</b>) with the videos and pictures it names. A course with a code you already have is updated to the new version; its type and status stay as they are.</p>
    <label for="cu-d">Course folder</label><input id="cu-d" type="file" webkitdirectory multiple>
    <label for="cu-f">Or pick the files themselves</label><input id="cu-f" type="file" multiple accept=".json,video/mp4,.vtt,image/*">
    <div id="cu-sum" class="lr-sum" role="status"></div>`, 'Upload course', async () => {
    const files = [...($('#cu-d').files || []), ...($('#cu-f').files || [])];
    const jf = files.find(f => /\.bluejai\.json$/i.test(f.name)) || files.find(f => /\.json$/i.test(f.name));
    if (!jf) throw new Error('Pick the course folder, or the course file ending .bluejai.json and its videos.');
    let json; try { json = JSON.parse(await jf.text()); } catch (_) { throw new Error('The course file could not be read. Is it valid JSON?'); }
    const media = elCheckPackage(json, files), base = `${json.code}/${json.version}`, sum = $('#cu-sum');
    for (let i = 0; i < media.length; i++) {
      const f = media[i]; sum.textContent = `Uploading ${i + 1} of ${media.length}: ${f.name} (${(f.size / 1048576).toFixed(1)} MB). Keep this window open.`;
      const { error } = await sb.storage.from('training').upload(`${base}/${f.name}`, f, { upsert: true, contentType: f.type || (f.name.endsWith('.vtt') ? 'text/vtt' : undefined) });
      if (error) throw new Error(`${f.name} did not upload: ${error.message}`);
    }
    sum.textContent = 'Saving the course…';
    const content = { ...json, test: { pass_mark: json.test.pass_mark, questions: json.test.questions.map(q => ({ q: q.q, o: q.o })) } };
    const row = { code: json.code, title: json.title, topic: json.topic || null, summary: json.summary || null, version: String(json.version), duration_minutes: json.duration_minutes || null,
      pass_mark: json.test.pass_mark || Math.ceil(json.test.questions.length * 0.8), question_count: json.test.questions.length, module_count: json.modules.length, files_path: base, content };
    const old = DB.el.courses.find(c => c.code === json.code);
    let id;
    if (old) { must(await sb.from('elearning').update(row).eq('id', old.id)); id = old.id; }
    else id = must(await sb.from('elearning').insert({ ...row, tier: json.tier === 'addon' ? 'addon' : 'core', sectors: json.sectors || [], refresher_months: json.refresher_months || 12, matrix_name: json.matrix_name || json.title, status: 'draft' }).select('id').single()).id;
    must(await sb.from('elearning_keys').upsert({ course_id: id, version: String(json.version), answers: json.test.questions.map(q => ({ a: q.a, e: q.e || '' })) }, { onConflict: 'course_id' }));
    toast(old ? `${json.title} updated to version ${json.version}` : `${json.title} added as a draft. Preview it, then publish it.`); await reload();
  });
  const show = async () => { const files = [...($('#cu-d').files || []), ...($('#cu-f').files || [])], jf = files.find(f => /\.bluejai\.json$/i.test(f.name)) || files.find(f => /\.json$/i.test(f.name)); const s = $('#cu-sum'); if (!jf) { s.textContent = files.length ? 'No course file (.bluejai.json) found in what you picked.' : ''; return; }
    try { const j = JSON.parse(await jf.text()), media = elCheckPackage(j, files), mb = media.reduce((t, f) => t + f.size, 0) / 1048576; s.innerHTML = `<b>${esc(j.title)}</b>, version ${esc(j.version)}: ${j.modules.length} modules, ${j.test.questions.length} test questions, ${media.length} files (${mb.toFixed(0)} MB).`; }
    catch (e) { s.textContent = e.message; } };
  $('#cu-d').onchange = show; $('#cu-f').onchange = show;
}

// ---------- clicks ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-elcert],[data-eledit],[data-elall]'); if (!t) return;
  e.stopPropagation(); const d = t.dataset;
  if (d.elcert) { const c = DB.el.certs.find(x => x.id === d.elcert); if (c) elPrintCert(c); return; }
  if (d.eledit) { const c = elCourse(d.eledit); if (c) elEditDialog(c); return; }
  if (d.elall) { const c = elCourse(d.elall), ppl = DB.people.filter(p => p.role !== 'adviser' && (!p.access_expires || days(p.access_expires) >= 0) && !DB.el.assign.some(a => a.user_id === p.id && a.course_id === c.id));
    if (!ppl.length) return toast('Everyone already has this course');
    dialog('Tick for everyone', `<p>Add <b>${esc(c.title)}</b> to ${(ppl.length === 1 ? '1 more person' : ppl.length + ' more people')}?</p>`, 'Add it', async () => { for (const p of ppl) await elSetAssign(p.id, c.id, true); toast(`Added for ${(ppl.length === 1 ? '1 person' : ppl.length + ' people')}`); renderTool(); }); }
}, true);
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset?.elasg) { const [u, c] = t.dataset.elasg.split('|'); t.disabled = true;
    try { await elSetAssign(u, c, t.checked); toast(t.checked ? 'Course added to their login' : 'Course taken off their login'); renderTool(); }
    catch (x) { t.checked = !t.checked; fail(x, 'Could not change that'); } finally { t.disabled = false; } }
  if (t.dataset?.eladd) { const id = t.dataset.eladd; t.disabled = true;
    try { if (t.checked) { must(await sb.from('client_elearning').insert({ client_id: S.client, course_id: id })); DB.el.addons.push({ client_id: S.client, course_id: id }); }
      else { must(await sb.from('client_elearning').delete().eq('client_id', S.client).eq('course_id', id)); DB.el.addons = DB.el.addons.filter(a => a.course_id !== id); }
      toast(t.checked ? 'Add-on switched on for this client' : 'Add-on switched off'); renderTool(); }
    catch (x) { t.checked = !t.checked; fail(x); } finally { t.disabled = false; } }
});

// ================= the course player =================
const PL = { id: null, course: null, urls: {}, mods: {}, open: -1, preview: false, saving: 0 };
async function elPlayer(id) {
  const Y = $('#tl-body'); $('#tl-crumb').textContent = 'Course'; $('#tl-title').textContent = 'Loading course…'; $('#tl-desc').textContent = '';
  Y.innerHTML = '<div class="empty">Loading…</div>';
  try {
    if (PL.id !== id || !PL.course) {
      const c = must(await sb.from('elearning').select('*').eq('id', id).single());
      const names = new Set(); (c.content.modules || []).forEach(m => { if (m.video) names.add(m.video); if (m.captions) names.add(m.captions); if (m.game?.type === 'hazard') Object.values(m.game.scenes || {}).forEach(s => s.img && names.add(s.img)); });
      const list = [...names], urls = {};
      if (list.length) { const r = await sb.storage.from('training').createSignedUrls(list.map(n => `${c.files_path}/${n}`), 4 * 3600); if (r.error) throw r.error; (r.data || []).forEach((x, i) => { if (x.signedUrl) urls[list[i]] = x.signedUrl; }); }
      Object.assign(PL, { id, course: c, urls, open: -1 });
    }
    const c = PL.course, mine = DB.el.assign.some(a => a.user_id === S.me.id && a.course_id === id);
    PL.preview = isAdv() || !mine;
    const p = elProg(S.me.id, id), cert = elCert(S.me.id, id);
    const stale = !p || p.version !== c.version || (cert && new Date(p.updated_at) <= new Date(cert.created_at) && days(cert.refresher_on) <= 30);
    PL.mods = PL.preview ? (PL.previewOf === id ? PL.mods : {}) : (stale ? {} : JSON.parse(JSON.stringify(p.modules || {})));
    PL.previewOf = PL.preview ? id : null;
    PL.cert = !PL.preview && cert && days(cert.refresher_on) > 30 ? cert : null;
    elPlayerRender();
  } catch (e) { Y.innerHTML = `<div class="empty-big"><b>This course could not be opened</b>${esc(e.message || '')}</div>`; }
}
const plM = i => PL.mods[i] || (PL.mods[i] = {});
const plDone = i => { const m = PL.mods[i], g = PL.course.content.modules[i]?.game; return !!(m?.watched && (m?.game || !g)); };
const plOpen = i => PL.preview || i === 0 || plDone(i - 1);
const plAll = () => PL.course.content.modules.every((_, i) => plDone(i));
async function plSave() {
  if (PL.preview) return;
  const row = { user_id: S.me.id, course_id: PL.id, client_id: S.me.client_id, version: PL.course.version, modules: PL.mods };
  try { const r = must(await sb.from('elearning_progress').upsert(row, { onConflict: 'user_id,course_id' }).select().single()); const i = DB.el.progress.findIndex(p => p.user_id === S.me.id && p.course_id === PL.id); if (i >= 0) DB.el.progress[i] = r; else DB.el.progress.push(r); }
  catch (e) { fail(e, 'Your progress could not be saved'); }
}

function elPlayerRender() {
  const c = PL.course, C = c.content, Y = $('#tl-body');
  $('#tl-crumb').innerHTML = `<a href="#${isAdv() ? 'courses' : PL.preview ? 'elearn' : 'mytraining'}">${isAdv() ? 'Course library' : PL.preview ? 'Training courses' : 'My training'}</a>`;
  $('#tl-title').textContent = c.title; $('#tl-desc').textContent = C.summary || '';
  const n = C.modules.length, vids = C.modules.filter(m => m.video).length;
  Y.innerHTML = `<div class="lr">
   ${PL.preview ? `<div class="lr-prev">${isAdv() ? '<b>Preview.</b> Everything is unlocked and nothing is saved. The test is marked for real but no certificate is issued.' : '<b>Preview.</b> This course isn\'t on your login, so nothing is saved and the test can\'t be taken. Tick it for yourself under Training courses to do it properly.'}</div>` : ''}
   <div class="lr-meta">${c.duration_minutes ? `<span>About ${c.duration_minutes} minutes</span>` : ''}<span>${n} modules${vids ? `, ${vids} videos` : ''}</span><span>${c.question_count}-question test, ${c.pass_mark} to pass</span><span>Refresher every ${c.refresher_months} months</span>${C.jurisdiction ? `<span>${esc(C.jurisdiction)}</span>` : ''}</div>
   ${C.intro_note ? `<div class="lr-disc">${esc(C.intro_note)}</div>` : ''}
   <ol class="lr-steps" aria-label="Course steps"><li id="lr-st1" class="${plAll() ? 'done' : ''}"><i>1</i>Modules and games</li><li id="lr-st2" class="${PL.cert ? 'done' : ''}"><i>2</i>Final test</li><li id="lr-st3" class="${PL.cert ? 'done' : ''}"><i>3</i>Takeaway and certificate</li></ol>
   <section class="card" aria-labelledby="lr-hm"><h3 id="lr-hm">1. Work through the modules</h3><p class="muted">Watch each video, then play its game to unlock the next module.</p><div class="lr-mods" id="lr-mods"></div>
     <div class="lr-row"><button class="btn pri" id="lr-toq" ${plAll() || PL.preview ? '' : 'disabled'}>Go to the final test</button><span class="muted" id="lr-mh"></span></div></section>
   <section class="card hide" id="lr-quiz" aria-labelledby="lr-hq"></section>
   <section class="card hide lr-take" id="lr-take" aria-labelledby="lr-ht"></section></div>`;
  elMods(); $('#lr-toq').onclick = elQuiz;
  if (PL.cert) { elQuiz(true); elTake(PL.cert); }
}
function elMods() {
  const C = PL.course.content;
  $('#lr-mods').innerHTML = C.modules.map((m, i) => { const lk = !plOpen(i), dn = plDone(i), op = PL.open === i;
    const st = dn ? 'Complete' : lk ? 'Locked' : plM(i).watched && m.game ? 'Game to play' : 'Start';
    return `<div class="lr-mod ${dn ? 'done' : ''} ${lk ? 'locked' : ''}" id="lr-mod${i}"><button class="lr-mh" aria-expanded="${op}" data-i="${i}" ${lk ? 'aria-disabled="true"' : ''}><span class="n">${i + 1}</span><span class="lr-mt"><b>${esc(m.title)}</b><span>${esc(m.summary || '')}${m.length ? ` Video ${esc(m.length)}.` : ''}</span></span><span class="st2">${st}</span></button><div class="lr-mb ${op ? '' : 'hide'}" id="lr-mb${i}"></div></div>`; }).join('');
  $$('#lr-mods .lr-mh').forEach(h => h.onclick = () => { const i = +h.dataset.i; if (!plOpen(i)) return toast('Finish the module before this one first'); PL.open = PL.open === i ? -1 : i; elMods(); if (PL.open === i) $('#lr-mod' + i).scrollIntoView({ block: 'nearest' }); });
  if (PL.open >= 0) elFillMod(PL.open);
  elModsHint();
}
function elModsHint() {
  const all = plAll(); $('#lr-toq').disabled = !(all || PL.preview); $('#lr-st1')?.classList.toggle('done', all);
  $('#lr-mh').textContent = all ? 'All modules complete.' : PL.preview ? 'Preview: everything is unlocked.' : `Finish all ${PL.course.content.modules.length} modules to unlock the test.`;
  PL.course.content.modules.forEach((m, i) => { const el = $('#lr-mod' + i); if (!el) return; el.classList.toggle('done', plDone(i)); el.classList.toggle('locked', !plOpen(i)); el.querySelector('.lr-mh').toggleAttribute('aria-disabled', !plOpen(i)); el.querySelector('.st2').textContent = plDone(i) ? 'Complete' : !plOpen(i) ? 'Locked' : plM(i).watched && m.game ? 'Game to play' : 'Start'; });
}
function elFillMod(i) {
  const m = PL.course.content.modules[i], b = $('#lr-mb' + i), url = m.video && PL.urls[m.video];
  b.innerHTML = (m.video ? (url ? `<video id="lr-v${i}" controls preload="metadata" playsinline><source src="${esc(url)}" type="video/mp4">${m.captions && PL.urls[m.captions] ? `<track kind="captions" srclang="en" label="English" src="${esc(PL.urls[m.captions])}" default>` : ''}</video>` : '<div class="empty">This video could not be loaded. Please try again later.</div>') : '')
    + (m.transcript ? `<details><summary>Read the transcript</summary><p>${esc(m.transcript).replace(/\n+/g, '</p><p>')}</p></details>` : '')
    + (m.game ? `<div class="lr-game" id="lr-g${i}"></div>` : '');
  const v = $('#lr-v' + i);
  const w = () => { if (!plM(i).watched) { plM(i).watched = true; plSave(); elGame(i); elModsHint(); if (!m.game) elNext(i); } };
  if (v) { v.addEventListener('ended', w); v.addEventListener('timeupdate', () => { if (v.duration && v.currentTime / v.duration > 0.97) w(); }); }
  else w();
  if (m.game) elGame(i);
}
function elGame(i) {
  const m = PL.course.content.modules[i], g = $('#lr-g' + i); if (!g) return;
  const G = GAMES[m.game.type]; if (!G) { g.innerHTML = '<p>This game type is not supported yet.</p>'; return; }
  if (!plM(i).watched && !PL.preview) { g.innerHTML = `<span class="lr-tagg">GAME</span><h4>${esc(m.game.title || 'Game')}</h4><p class="lead">Unlocks when you finish the video.</p>`; return; }
  G(g, m.game, () => elGameDone(i));
  if (plM(i).game) elNext(i);
}
function elGameDone(i) { if (!plM(i).game) { plM(i).game = true; plSave(); } elModsHint(); elNext(i); }
function elNext(i) {
  const host = $('#lr-g' + i) || $('#lr-mb' + i); if (!host || host.querySelector('.lr-nextm')) return;
  const last = i >= PL.course.content.modules.length - 1, r = document.createElement('div'); r.className = 'lr-row lr-nextm';
  r.innerHTML = `<button class="btn lr-amber">${last ? 'Go to the final test' : 'Next module'}</button>`; host.appendChild(r);
  r.querySelector('button').onclick = () => { if (!last) { PL.open = i + 1; elMods(); $('#lr-mod' + (i + 1)).scrollIntoView({ behavior: 'smooth' }); } else { elModsHint(); elQuiz(); } };
}

// ---------- games ----------
const GAMES = {};
const lrClamp = x => Math.max(0, Math.min(1, x));
GAMES.swipe = (g, d, finish) => {
  const cards = d.cards || [], labels = d.labels || ['No', 'Yes']; let k = 0, right = 0;
  const hint = 'Swipe the card, use the buttons, or press the left and right arrow keys.';
  g.innerHTML = `<span class="lr-tagg">GAME</span><h4>${esc(d.title)}</h4><p class="lead">${esc(d.lead || '')}</p><div class="lr-swipe" aria-live="polite"></div>
    <div class="lr-swb"><button class="btn lr-nah" type="button">${esc(labels[0])}</button><button class="btn lr-yes" type="button">${esc(labels[1])}</button></div><div class="lr-gfb" role="status">${hint}</div>`;
  const area = g.querySelector('.lr-swipe'), fb = g.querySelector('.lr-gfb'), [bN, bY] = g.querySelectorAll('.lr-swb .btn');
  function show() {
    if (k >= cards.length) { area.innerHTML = `<div class="lr-sc" style="cursor:default"><small>RESULT</small>${right} out of ${cards.length}<div style="font-size:16px;font-weight:600;margin-top:8px">${right === cards.length ? 'Flawless.' : right >= cards.length - 2 ? 'Solid. Check the ones you missed above.' : 'Worth a rewatch of the video.'}</div></div>`; bN.disabled = bY.disabled = true;
      const r = document.createElement('button'); r.className = 'btn lr-ghost'; r.textContent = 'Play again'; r.style.marginTop = '10px'; r.onclick = () => { k = 0; right = 0; bN.disabled = bY.disabled = false; r.remove(); fb.textContent = hint; show(); }; fb.after(r); finish(); return; }
    const c = cards[k]; area.innerHTML = `<div class="lr-sc" tabindex="0"><span class="lr-stL">${esc(labels[0]).toUpperCase()}</span><span class="lr-stR">${esc(labels[1]).toUpperCase()}</span><small>${k + 1} OF ${cards.length}</small>${esc(c[0])}</div>`;
    const el = area.firstChild; let x0 = null, dx = 0;
    el.onpointerdown = e => { x0 = e.clientX; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; };
    el.onpointermove = e => { if (x0 === null) return; dx = e.clientX - x0; el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`; el.querySelector('.lr-stL').style.opacity = lrClamp(-dx / 80); el.querySelector('.lr-stR').style.opacity = lrClamp(dx / 80); };
    el.onpointerup = () => { el.style.transition = ''; if (Math.abs(dx) > 90) answer(dx > 0 ? 1 : 0); else { el.style.transform = ''; el.querySelectorAll('.lr-stL,.lr-stR').forEach(s => s.style.opacity = 0); } x0 = null; dx = 0; };
    el.onkeydown = e => { if (e.key === 'ArrowLeft') answer(0); if (e.key === 'ArrowRight') answer(1); };
  }
  function answer(side) { const c = cards[k], el = area.firstChild; if (!el || el.dataset.done) return; el.dataset.done = 1; const ok = side === c[1]; if (ok) right++;
    el.style.transform = `translateX(${side ? 600 : -600}px) rotate(${side ? 25 : -25}deg)`; el.style.opacity = 0;
    fb.innerHTML = `<b class="${ok ? 'is-ok' : 'is-bad'}">${ok ? 'Correct.' : 'Not quite.'}</b> It's ${esc(labels[c[1]].toLowerCase())}. ${esc(c[2] || '')}`; k++; setTimeout(show, 280); }
  bN.onclick = () => answer(0); bY.onclick = () => answer(1); show();
};
function lrSprite(kind, x, y) {
  const box = (w, h, lab) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="8" fill="#C8935A" stroke="#7a4f22" stroke-width="5"/><rect x="${-w * 0.09}" y="${-h}" width="${w * 0.18}" height="${h}" fill="#E8C48A"/><rect x="${-w / 2 + 10}" y="${-h * 0.62}" width="${w - 20}" height="${h * 0.3}" rx="6" fill="#fff"/><text x="0" y="${-h * 0.40}" text-anchor="middle" font-size="${h * 0.2}" font-weight="900" fill="#b42323" font-family="sans-serif">${lab}</text></g>`;
  const blob = (fill, op, hi) => `<g transform="translate(${x} ${y})"><path d="M-130 0 C-140 -40 -60 -50 -20 -38 C30 -60 120 -50 130 -12 C140 30 60 40 0 30 C-60 44 -120 30 -130 0Z" fill="${fill}" opacity="${op}"/><ellipse cx="-30" cy="-16" rx="40" ry="8" fill="#fff" opacity="${hi}"/></g>`;
  const pile = (n, dy0, rot, tray) => `<g transform="translate(${x} ${y})">${Array.from({ length: n }, (_, i) => `<rect x="${-80 + (i % 2) * (tray ? 8 : 10)}" y="${-dy0 - i * 62}" width="150" height="60" rx="6" fill="${i % 2 ? '#C8935A' : '#A9743F'}" stroke="#7a4f22" stroke-width="4" transform="rotate(${(i % 3 - 1) * rot} 0 ${-dy0 + 30 - i * 62})"/>`).join('')}${tray ? '<rect x="-100" y="-30" width="200" height="22" rx="6" fill="#1E88E5"/><circle cx="-70" cy="0" r="16" fill="#1B1F2A"/><circle cx="70" cy="0" r="16" fill="#1B1F2A"/>' : ''}</g>`;
  switch (kind) {
    case 'heavy': return box(150, 120, 'HEAVY');
    case 'tyre': return `<g transform="translate(${x} ${y})"><circle cy="-70" r="70" fill="#1B1F2A"/><circle cy="-70" r="34" fill="#8A94A6"/><circle cy="-70" r="12" fill="#1B1F2A"/></g>`;
    case 'water': return blob('#5DA9F0', '.8', '.6');
    case 'spill': return blob('#3E4A5C', '.85', '.35');
    case 'tower': return pile(5, 62, 4, false);
    case 'stack': return pile(6, 90, 3, true);
    case 'jack': return `<g transform="translate(${x} ${y})"><rect x="-90" y="-50" width="140" height="44" rx="10" fill="#D93A2B"/><circle cx="-60" cy="-6" r="14" fill="#1B1F2A"/><circle cx="30" cy="-6" r="14" fill="#1B1F2A"/><rect x="40" y="-36" width="300" height="14" rx="7" fill="#D93A2B" transform="rotate(8 40 -30)"/></g>`;
    case 'bag': return `<g transform="translate(${x} ${y})"><path d="M-90 0 C-120 -120 -70 -200 0 -205 C70 -200 120 -120 90 0Z" fill="#fff" stroke="#8A94A6" stroke-width="5"/><path d="M-40 -200 C-40 -250 40 -250 40 -200" stroke="#FF8A3D" stroke-width="12" fill="none"/><path d="M-60 -120 Q0 -100 60 -130" stroke="#C9D3E2" stroke-width="5" fill="none"/></g>`;
    case 'chair': return `<g transform="translate(${x} ${y})"><rect x="-70" y="-110" width="140" height="18" rx="6" fill="#0D47A1"/><rect x="-70" y="-230" width="18" height="130" rx="6" fill="#0D47A1"/><rect x="-66" y="-100" width="12" height="100" fill="#0D47A1"/><rect x="54" y="-100" width="12" height="100" fill="#0D47A1"/><ellipse cx="-12" cy="-120" rx="12" ry="22" fill="#1B1F2A" transform="rotate(80 -12 -120)"/><ellipse cx="30" cy="-120" rx="12" ry="22" fill="#1B1F2A" transform="rotate(80 30 -120)"/></g>`;
    case 'linen': return `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${-110 + (i % 2) * 10}" y="${-40 - i * 38}" width="220" height="36" rx="14" fill="#fff" stroke="#C9D3E2" stroke-width="4"/>`).join('')}</g>`;
    case 'cable': return `<g transform="translate(${x} ${y})"><path d="M-260 0 C-180 -40 -120 40 -40 0 S100 -40 160 10 S240 30 280 -10" stroke="#1B1F2A" stroke-width="12" fill="none" stroke-linecap="round"/><rect x="270" y="-30" width="40" height="30" rx="6" fill="#FF8A3D"/></g>`;
    case 'flat': return `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="52" ry="26" fill="#1B1F2A"/><g transform="translate(-10 -90)"><rect x="-60" y="-30" width="120" height="48" rx="10" fill="#fff" stroke="#b42323" stroke-width="5"/><text y="8" text-anchor="middle" font-size="30" font-weight="900" fill="#b42323" font-family="sans-serif">FLAT</text></g><path d="M-20 -30 L-6 -12 M6 -34 L4 -14 M24 -28 L12 -10" stroke="#FFC94A" stroke-width="6" stroke-linecap="round"/></g>`;
    default: return ''; // 'none': the hazard is already drawn in the picture
  }
}
GAMES.hazard = (g, d, finish) => {
  const scenes = d.scenes || {}, keys = Object.keys(scenes); let sec = keys.includes(PL.hzSec) ? PL.hzSec : keys[0];
  const W = d.width || 1935, H = d.height || 1080;
  g.innerHTML = `<span class="lr-tagg">GAME</span><h4>${esc(d.title || 'Spot the hazard')}</h4><p class="lead">${esc(d.lead || 'Tap the hazards.')}</p>
    ${keys.length > 1 ? `<div class="lr-secp" role="group" aria-label="Choose a workplace">${keys.map(k => `<button class="btn lr-ghost" type="button" data-k="${esc(k)}" aria-pressed="${k === sec}">${esc(scenes[k].name || k)}</button>`).join('')}</div>` : ''}
    <svg class="lr-hz" viewBox="0 0 ${W} ${H}" role="img" aria-label="Workplace scene with hidden hazards"></svg>
    <div class="lr-hzb"><span class="pips"></span><b class="cnt"></b><button class="btn lr-ghost" type="button" style="min-height:36px;margin-left:auto" data-hint>Hint</button></div>
    <div class="lr-gfb" role="status">Tap anything that looks like a risk.</div>
    <details><summary>Can't use a mouse or touchscreen? List the hazards</summary><ul class="lr-hzl"></ul></details>`;
  const svg = g.querySelector('svg'), fb = g.querySelector('.lr-gfb'); let found = new Set(), miss = 0;
  const S0 = () => scenes[sec];
  function draw() { const Sx = S0(), n = Sx.items.length;
    svg.innerHTML = `<image href="${esc(PL.urls[Sx.img] || '')}" x="0" y="0" width="${W}" height="${H}"/>` + Sx.items.map((it, i) => `<g data-i="${i}">${lrSprite(it[0], it[1], it[2])}</g>`).join('')
      + Sx.items.map((it, i) => found.has(i) ? `<g><circle cx="${it[1]}" cy="${it[2] - 60}" r="110" fill="none" stroke="#2DB37A" stroke-width="12"/><circle cx="${it[1] + 80}" cy="${it[2] - 140}" r="30" fill="#2DB37A"/><path d="M${it[1] + 66} ${it[2] - 140} l10 10 l18 -20" stroke="#fff" stroke-width="7" fill="none"/></g>` : '').join('');
    g.querySelector('.pips').innerHTML = Sx.items.map((_, i) => `<span class="lr-pip ${found.has(i) ? 'on' : ''}"></span> `).join('');
    g.querySelector('.cnt').textContent = `${found.size} of ${n} found` + (miss ? `, ${miss} wrong tap${miss > 1 ? 's' : ''}` : '');
    g.querySelector('.lr-hzl').innerHTML = Sx.items.map(it => `<li><b>${esc(it[3])}.</b> ${esc(it[4])}</li>`).join(''); }
  svg.onclick = e => { const Sx = S0(), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    let hit = -1, best = 1e9; Sx.items.forEach((it, i) => { const dd = Math.hypot(p.x - it[1], p.y - (it[2] - 60)); if (dd < 150 && dd < best) { best = dd; hit = i; } });
    if (hit < 0) { miss++; fb.innerHTML = '<b class="is-bad">Nope.</b> Nothing risky there. Keep looking.'; draw(); return; }
    const it = Sx.items[hit]; found.add(hit); fb.innerHTML = `<b class="is-ok">${esc(it[3])}.</b> ${esc(it[4])}`; draw();
    if (found.size === Sx.items.length) { fb.innerHTML += `<br><b class="is-ok">All found${miss ? ` with ${miss} wrong tap${miss > 1 ? 's' : ''}` : ', no wrong taps'}.</b>${keys.length > 1 ? ' Try another workplace if you like.' : ''}`; finish(); } };
  g.querySelector('[data-hint]').onclick = () => { const Sx = S0(), i = Sx.items.findIndex((_, j) => !found.has(j)); if (i < 0) return; const it = Sx.items[i]; fb.innerHTML = `<b>Hint:</b> look around the ${it[1] < W / 3 ? 'left' : it[1] > W * 2 / 3 ? 'right' : 'middle'} of the scene, ${it[2] < H * 0.55 ? 'up high' : 'near the floor'}.`; };
  g.querySelectorAll('.lr-secp .btn').forEach(b => b.onclick = () => { sec = b.dataset.k; PL.hzSec = sec; found = new Set(); miss = 0; g.querySelectorAll('.lr-secp .btn').forEach(x => x.setAttribute('aria-pressed', x === b)); fb.textContent = 'Tap anything that looks like a risk.'; draw(); });
  draw();
};
GAMES.order = (g, d, finish) => {
  const steps = d.steps || [], order = d.shuffle?.length === steps.length ? d.shuffle : steps.map((_, i) => i).sort(() => Math.random() - 0.5); let next = 0, wrong = 0;
  g.innerHTML = `<span class="lr-tagg">GAME</span><h4>${esc(d.title)}</h4><p class="lead">${esc(d.lead || 'Tap the steps in the right order, first to last.')}</p><div class="lr-ord"></div><div class="lr-gfb" role="status">Which comes first?</div>`;
  const box = g.querySelector('.lr-ord'), fb = g.querySelector('.lr-gfb');
  box.innerHTML = order.map(i => `<button type="button" data-i="${i}"><i>?</i>${esc(steps[i])}</button>`).join('');
  box.querySelectorAll('button').forEach(b => b.onclick = () => { const i = +b.dataset.i; if (b.classList.contains('is-ok')) return;
    if (i === next) { b.classList.add('is-ok'); b.querySelector('i').textContent = next + 1; next++; fb.innerHTML = `<b class="is-ok">Yes.</b> ${esc(d.feedback?.[i] || '')}`;
      if (next === steps.length) { fb.innerHTML += ` <b class="is-ok">${wrong ? `Done, with ${wrong} wrong tap${wrong > 1 ? 's' : ''}.` : 'Perfect order.'}</b> ${esc(d.done_note || '')}`; finish(); } }
    else { wrong++; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); fb.innerHTML = '<b class="is-bad">Not yet.</b> Think about what has to happen before that.'; } });
};
GAMES.chat = (g, d, finish) => {
  const sc = d.scenarios || []; let k = 0, right = 0;
  g.innerHTML = `<span class="lr-tagg">GAME</span><h4>${esc(d.title)}</h4><p class="lead">${esc(d.lead || 'Pick the best reply.')}</p><div class="lr-chat"></div><div class="lr-gfb" role="status"></div>`;
  const chat = g.querySelector('.lr-chat'), fb = g.querySelector('.lr-gfb');
  function show() { if (k >= sc.length) { fb.innerHTML += ` <b class="is-ok">${right} of ${sc.length} best replies.</b> ${esc(d.done_note || '')}`; finish(); return; }
    const s = sc[k]; chat.insertAdjacentHTML('beforeend', `<div class="lr-bub"><small>${esc(s.who)}</small>${esc(s.msg)}</div><div class="lr-rep">${s.replies.map((r, j) => `<button type="button" data-j="${j}">${esc(r[0])}</button>`).join('')}</div>`);
    const rs = chat.lastElementChild; rs.querySelectorAll('button').forEach(b => b.onclick = () => { const r = s.replies[+b.dataset.j]; rs.querySelectorAll('button').forEach(x => { x.disabled = true; if (s.replies[+x.dataset.j][1]) x.classList.add('is-ok'); }); if (!r[1]) b.classList.add('is-bad'); else right++;
      fb.innerHTML = `<b class="${r[1] ? 'is-ok' : 'is-bad'}">${r[1] ? 'Best reply.' : 'Not the best.'}</b> ${esc(r[2] || '')}`;
      setTimeout(() => { rs.remove(); const best = s.replies.find(x => x[1]); chat.insertAdjacentHTML('beforeend', `<div class="lr-bub me">${esc(best[0])}</div>`); k++; show(); }, 1400); }); }
  show();
};
GAMES.quiz = (g, d, finish) => { // quick-check questions with instant feedback
  const qs = d.questions || []; let k = 0, right = 0;
  g.innerHTML = `<span class="lr-tagg">GAME</span><h4>${esc(d.title || 'Quick check')}</h4><p class="lead">${esc(d.lead || '')}</p><div class="lr-qq"></div><div class="lr-gfb" role="status"></div>`;
  const box = g.querySelector('.lr-qq'), fb = g.querySelector('.lr-gfb');
  function show() { if (k >= qs.length) { box.innerHTML = ''; fb.innerHTML = `<b class="is-ok">${right} of ${qs.length} right.</b> ${esc(d.done_note || '')}`; finish(); return; }
    const q = qs[k]; box.innerHTML = `<p class="lr-qt">${k + 1}. ${esc(q.q)}</p><div class="lr-rep">${q.o.map((o, j) => `<button type="button" data-j="${j}">${esc(o)}</button>`).join('')}</div>`;
    box.querySelectorAll('button').forEach(b => b.onclick = () => { const j = +b.dataset.j, ok = j === q.a; if (ok) right++; box.querySelectorAll('button').forEach(x => { x.disabled = true; if (+x.dataset.j === q.a) x.classList.add('is-ok'); }); if (!ok) b.classList.add('is-bad');
      fb.innerHTML = `<b class="${ok ? 'is-ok' : 'is-bad'}">${ok ? 'Correct.' : 'Not quite.'}</b> ${esc(q.e || '')}`; const nb = document.createElement('button'); nb.className = 'btn lr-ghost'; nb.textContent = k + 1 < qs.length ? 'Next question' : 'Finish'; nb.style.marginTop = '10px'; nb.onclick = () => { k++; show(); }; box.appendChild(nb); }); }
  show();
};

// ---------- final test ----------
function elQuiz(silent) {
  const c = PL.course, qs = c.content.test.questions, q = $('#lr-quiz');
  q.classList.remove('hide');
  q.innerHTML = `<h3 id="lr-hq">2. Final test</h3><p>Answer all ${qs.length} questions. You need ${c.pass_mark} out of ${qs.length} to pass. You can try again.</p>
    ${PL.cert ? `<p class="lr-okbox">You passed on ${fmtS(PL.cert.passed_on)} with ${PL.cert.score} out of ${PL.cert.total}. You can take the test again if you want to.</p>` : ''}
    <form id="lr-qf">${qs.map((x, i) => `<fieldset><legend>${i + 1}. ${esc(x.q)}</legend>${x.o.map((o, j) => `<label class="lr-opt"><input type="radio" name="q${i}" value="${j}">${esc(o)}</label>`).join('')}<div class="lr-fb" id="lr-fb${i}" role="status"></div></fieldset>`).join('')}</form>
    <div class="lr-row"><button class="btn pri" id="lr-mark" type="button">Check my answers</button><span class="lr-score" id="lr-score" role="status"></span></div>
    <div class="lr-row hide" id="lr-after"><button class="btn pri hide" id="lr-totake" type="button">Continue to the takeaway and certificate</button><button class="btn" id="lr-retry" type="button">Try again</button></div>`;
  if (!silent) q.scrollIntoView({ behavior: 'smooth' });
  $('#lr-mark').onclick = elMark;
  $('#lr-retry').onclick = () => { $('#lr-qf').reset(); $$('.lr-fb').forEach(f => f.className = 'lr-fb'); $('#lr-score').textContent = ''; $('#lr-after').classList.add('hide'); $('#lr-quiz').scrollIntoView({ behavior: 'smooth' }); };
  $('#lr-totake').onclick = () => { elTake(PL.cert); $('#lr-take').scrollIntoView({ behavior: 'smooth' }); };
}
async function elMark() {
  const c = PL.course, qs = c.content.test.questions, btn = $('#lr-mark');
  const answers = qs.map((_, i) => { const x = document.querySelector(`input[name=q${i}]:checked`); return x ? +x.value : null; });
  const missing = answers.map((a, i) => a === null ? i : -1).filter(i => i >= 0);
  missing.forEach(i => { const f = $('#lr-fb' + i); f.className = 'lr-fb show is-bad'; f.textContent = 'Please choose an answer.'; });
  if (missing.length) { $('#lr-score').textContent = 'Answer every question first.'; $('#lr-fb' + missing[0]).closest('fieldset').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  if (PL.preview && !isAdv()) { $('#lr-score').textContent = 'This course isn\'t on your login, so the test can\'t be marked.'; return; }
  busy(btn, true, 'Marking…');
  try {
    const { data, error } = await sb.functions.invoke('training', { body: { action: 'submit', course_id: PL.id, answers } });
    if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch (_) {} throw new Error(m); }
    if (data?.error) throw new Error(data.error);
    data.results.forEach((r, i) => { const f = $('#lr-fb' + i); f.className = 'lr-fb show ' + (r.ok ? 'is-ok' : 'is-bad');
      f.innerHTML = (r.ok ? '<b>Correct.</b> ' : r.a !== undefined ? `<b>Not quite.</b> The answer is: ${esc(qs[i].o[r.a])}. ` : '<b>Not quite.</b> ') + esc(r.e || ''); });
    $('#lr-score').textContent = `You scored ${data.score} out of ${data.total}. ` + (data.passed ? (data.preview ? 'That would be a pass (preview, nothing saved).' : 'Well done, you passed.') : `You need ${data.pass_mark} to pass. Read the feedback and try again.`);
    $('#lr-after').classList.remove('hide');
    if (data.passed) {
      $('#lr-st2').classList.add('done');
      if (data.certificate) { PL.cert = data.certificate; DB.el.certs.unshift(data.certificate); toast('Passed. Your certificate is ready'); }
      if (data.certificate || data.preview) $('#lr-totake').classList.remove('hide');
      if (data.preview) PL.previewCert = { ref: 'PREVIEW', learner_name: meName(), client_name: '', course_title: c.title, course_code: c.code, version: c.version, score: data.score, total: data.total, pass_mark: data.pass_mark, passed_on: iso(todayD()), refresher_on: iso(new Date(todayD().setMonth(todayD().getMonth() + (c.refresher_months || 12)))) };
      if (data.preview) $('#lr-totake').onclick = () => { elTake(PL.previewCert); $('#lr-take').scrollIntoView({ behavior: 'smooth' }); };
    }
  } catch (e) { $('#lr-score').textContent = e.message || 'The test could not be marked. Please try again.'; }
  finally { busy(btn, false); }
}

// ---------- takeaway and certificate ----------
function elTake(cert) {
  const c = PL.course, C = c.content, t = $('#lr-take'); t.classList.remove('hide'); $('#lr-st3').classList.add('done');
  t.innerHTML = `<h3 id="lr-ht">${esc(C.takeaway?.title || '3. Your takeaway')}</h3>
    <div class="lr-takeb">${C.takeaway?.html || ''}</div>
    ${cert ? `<div class="lr-cert"><h3>Course completed</h3><p><b>${esc(c.title)}</b> (${esc(c.code)}, version ${esc(cert.version || c.version)})</p><p>Completed by <b>${esc(cert.learner_name)}</b> on <b>${fmtS(cert.passed_on)}</b>, test score <b>${cert.score} / ${cert.total}</b>. Refresher due by <b>${fmtS(cert.refresher_on)}</b>.</p><p class="muted">Certificate number ${esc(cert.ref)}</p>
      <div class="lr-row" style="justify-content:center"><button class="btn pri" id="lr-cbtn">${ic('cert', 16)} Download certificate (PDF)</button><button class="btn" id="lr-tbtn">Print takeaway sheet</button></div><p class="muted" style="font-size:13px">Your certificate opens in the print window. Choose "Save as PDF" to keep a copy. It is also kept in your portal.</p></div>` : `<div class="lr-row"><button class="btn" id="lr-tbtn">Print takeaway sheet</button></div>`}
    ${C.sources ? `<p class="muted" style="font-size:13px">Sources: ${esc(C.sources)}</p>` : ''}`;
  if (cert) $('#lr-cbtn').onclick = () => elPrintCert(cert, C);
  $('#lr-tbtn').onclick = () => elPrint(`<div class="lr-tdoc"><h1>${esc(C.takeaway?.title || c.title)}</h1><p class="muted">${esc(c.title)} · General awareness training only. It does not replace workplace risk assessments, procedures, instruction, supervision or specialist training.</p>${C.takeaway?.html || ''}${C.sources ? `<p class="muted" style="font-size:9pt">Sources: ${esc(C.sources)}</p>` : ''}</div>`, 'take');
}
function elPrint(html, mode) {
  let host = $('#lr-print'); if (!host) { host = document.createElement('div'); host.id = 'lr-print'; document.body.appendChild(host); }
  host.innerHTML = html; document.body.classList.add('lr-printing', 'lr-p-' + mode);
  const done = () => { document.body.classList.remove('lr-printing', 'lr-p-cert', 'lr-p-take'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  const imgs = [...host.querySelectorAll('img')].filter(i => !i.complete);
  Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; }))).then(() => window.print());
}
async function elPrintCert(cert, content) {
  let C = content || (PL.id === cert.course_id && PL.course ? PL.course.content : null);
  if (!C) { try { C = must(await sb.from('elearning').select('content').eq('id', cert.course_id).single()).content; } catch (_) { C = {}; } }
  const K = C.certificate || {}, long = d => d ? parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  elPrint(`<div id="lr-certdoc"><div class="frame"><img class="logo" src="img/bluejai_logo.png" alt="Bluejai"><div class="kicker">Certificate of</div><h1>${esc(K.heading || 'Awareness Training')}</h1>
    <div class="lead">This is to certify that</div><div class="name">${esc(cert.learner_name)}</div><div class="org">${esc(cert.client_name || '')}</div>
    <div class="lead" style="margin-top:2mm">has successfully completed the awareness course</div><div class="course">${esc(cert.course_title)}</div>
    <div class="topic">${esc(K.topic_line || `Course ${cert.course_code}, version ${cert.version}`)}</div>
    <div class="facts"><div><span>Date completed</span><b>${long(cert.passed_on)}</b></div><div><span>Refresher due by</span><b>${long(cert.refresher_on)}</b></div><div><span>Final test</span><b>${cert.score} / ${cert.total} (pass mark ${cert.pass_mark})</b></div>${K.format ? `<div><span>Format</span><b>${esc(K.format)}</b></div>` : ''}<div><span>Certificate number</span><b>${esc(cert.ref)}</b></div></div>
    <div class="sigs"><div>Learner signature</div><div>Supervisor or manager signature</div><div>Date</div></div>
    <div class="small">${esc(K.small || 'General awareness training only. It does not replace workplace-specific risk assessments, procedures, task-specific instruction, supervision or specialist training. Issued by Bluejai.')} Issued through the Bluejai client portal.</div></div></div>`, 'cert');
}
