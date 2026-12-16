// ===== Safety MOT: Amie's on-site audit, in every client's file =====
// Amie starts one from the client's file, so the client's details, sites, visits and people are already there.
// It is a private draft (the database only lets Amie read it) until she sends it. Sending files the PDF report,
// adds the actions to the client's action tracker and emails the people she chose, plus each responsible person.
// The question set is hers and lives in the database (mot_setup), never in this code.
Object.assign(ICO, { mot: '<path d="M9 4h6v3H9z"/><path d="M15 5h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3"/><path d="M8.5 14l2.5 2.5 4.5-5"/>' });
TOOL_ICONS.mot = 'mot';
{ const g = TOOL_GROUPS.find(x => x[0] === 'Day to day'); if (g && !g[1].includes('mot')) g[1].splice(1, 0, 'mot'); }

const MOT_TOOL = { n: 'Safety MOT', get d() { return isAdv() ? 'Carry out a health and safety audit for this client. It stays private to you until you send it.' : `Your health and safety audits from ${SET.adviser_name || 'Amie'}, with the report and how the actions are getting on.`; },
  stat: () => { const d = motRows().filter(m => m.status === 'draft').length, s = motRows().filter(m => m.status === 'sent'); return d ? [`${d} draft${d === 1 ? '' : 's'}, private to you`, 'w'] : s.length ? [`Last one ${fmtS(s[0].mot_date)}${s[0].score == null ? '' : ` · ${s[0].score}%`}`] : ['Not carried out yet']; } };
const MV = { id: null, m: null, tab: 'details', sec: null, filter: 'all', saving: false, dirty: false, state: '', conflict: null, openRp: null };
let MSET = { sections: [], settings: {} }, MOT_OK = true;
const motRows = () => (DB.mots || []).filter(m => isAdv() || m.status === 'sent');
const motQs = () => MSET.sections.flatMap(s => s.items);
const MOT_DAYS = { High: 30, Medium: 90, Low: 180 }, MOT_PR = { High: 0, Medium: 1, Low: 2 };
const motPpl = n => n === 1 ? '1 person' : `${n} people`;
const motRating = s => s == null ? ['Not scored', 'draft'] : s >= 85 ? ['Good', 'ok'] : s >= 65 ? ['Fair', 'soon'] : ['Needs improvement', 'over'];
const motAdd = (d, n) => { const x = parse(d) || todayD(); x.setDate(x.getDate() + n); return iso(x); };

// ---------- data ----------
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    DB.mots = []; delete TOOLS.mot;
    if (!S.client) return;
    const l1 = typeof isL1 === 'function' && isL1();
    if (!l1) {
      const r = await sb.from('safety_mots').select('id, client_id, site_id, visit_id, status, mot_date, ref, answered, score, document_id, sent_at, emailed_at, rev, updated_at').eq('client_id', S.client).order('mot_date', { ascending: false });
      MOT_OK = !r.error; DB.mots = r.data || [];
      if (isAdv() && MOT_OK && !MSET.sections.length) await motLoadSet();
      if (MOT_OK && (isAdv() || motRows().length)) TOOLS.mot = MOT_TOOL;
    }
    if (MV.m && MV.m.client_id !== S.client) motClose();
  }; }
async function motLoadSet() {
  const r = await sb.from('mot_setup').select('sections, settings').eq('id', 1).maybeSingle();
  if (r.data) motUseSet(r.data.sections, r.data.settings);
}
function motUseSet(sections, settings) {
  MSET = { sections: (sections || []).map((s, i) => ({ ...s, items: s.items.map((q, j) => ({ ...q, num: `${i + 1}.${j + 1}`, sec: s.key, secTitle: s.title })) })), settings: settings || {} };
}

// ---------- photos: kept on this device until they have uploaded ----------
const MPH = { urls: {}, db: null };
const motIdb = () => MPH.db ||= new Promise((ok, no) => { const r = indexedDB.open('portal-mot', 1); r.onupgradeneeded = () => r.result.createObjectStore('queue'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const motQ = async (mode, fn) => { const d = await motIdb(); return new Promise((ok, no) => { const t = d.transaction('queue', mode), q = fn(t.objectStore('queue')); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
const motWaiting = async () => { try { return (await motQ('readonly', s => s.getAllKeys())) || []; } catch (_) { return []; } };
let motFlushing = null;
function motFlushPhotos() {
  return motFlushing ||= (async () => {
    let left = 0;
    for (const path of await motWaiting()) {
      const blob = await motQ('readonly', s => s.get(path));
      const { error } = await sb.storage.from('mot').upload(path, blob, { upsert: true, contentType: 'image/jpeg' }).catch(e => ({ error: e }));
      if (error) left++; else await motQ('readwrite', s => s.delete(path));
    }
    return left;
  })().finally(() => { motFlushing = null; });
}
async function motShrink(file, max = 1600) {
  const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .82));
}
async function motPhotoBlob(path) {
  try { const b = await motQ('readonly', s => s.get(path)); if (b) return b; } catch (_) {}
  const { data, error } = await sb.storage.from('mot').download(path); if (error) throw error; return data;
}
async function motShowPhotos() {
  for (const im of $$('#tl-body img[data-mph]')) {
    const p = im.dataset.mph;
    if (!MPH.urls[p]) { try { MPH.urls[p] = URL.createObjectURL(await motPhotoBlob(p)); } catch (_) { im.alt = 'Photo could not be loaded'; continue; } }
    im.src = MPH.urls[p];
  }
}
async function motAddPhoto(key, files) {
  const m = MV.m; if (!m) return;
  for (const f of files) {
    try {
      const blob = await motShrink(f), path = `${m.client_id}/${m.id}/${uid()}.jpg`;
      await motQ('readwrite', s => s.put(blob, path)); MPH.urls[path] = URL.createObjectURL(blob);
      if (key === 'premises') { if (m.data.d.premisesPhoto) motDropPhoto(m.data.d.premisesPhoto); m.data.d.premisesPhoto = path; } else { const r = motRec(key); (r.photos ||= []).push(path); }
      motTouch();
    } catch (e) { fail(e, 'That photo could not be added. Use a JPG or PNG'); }
  }
  renderMot();
  const left = await motFlushPhotos(); if (left) toast(`No signal: ${plural(left, 'photo')} kept on this device and will upload by itself`);
}
async function motDropPhoto(p) { try { await motQ('readwrite', s => s.delete(p)); } catch (_) {} try { await sb.storage.from('mot').remove([p]); } catch (_) {} }

// ---------- saving: every change, with a copy on this device in case the signal drops ----------
const motKey = id => 'portal-mot-' + id;
let motTimer = null, motSaving = null;
function motTouch() {
  const m = MV.m; if (!m || m.status !== 'draft') return;
  MV.dirty = true; motState('Saving…');
  store.set(motKey(m.id), JSON.stringify({ rev: m.rev, site_id: m.site_id, visit_id: m.visit_id, mot_date: m.mot_date, ref: m.ref, data: m.data }));
  clearTimeout(motTimer); motTimer = setTimeout(motSave, 900);
}
function motState(t) { MV.state = t; const e = $('#mot-state'); if (e) { e.textContent = t; e.className = 'mot-state' + (/not saved|kept/i.test(t) ? ' bad' : ''); } }
async function motSave() {
  if (motSaving) { await motSaving; if (!MV.dirty) return true; }
  clearTimeout(motTimer);
  const m = MV.m; if (!m || !MV.dirty || MV.conflict || m.status !== 'draft') return !MV.dirty;
  let ok = false;
  motSaving = (async () => {
    MV.dirty = false; const st = motStats(m);
    const row = { site_id: m.site_id, visit_id: m.visit_id, mot_date: m.mot_date, ref: m.ref, data: JSON.parse(JSON.stringify(m.data)), answered: st.ans, score: st.score, rev: m.rev + 1 };
    try {
      const r = must(await sb.from('safety_mots').update(row).eq('id', m.id).eq('rev', m.rev).eq('status', 'draft').select('id, rev'));
      if (!r?.length) { MV.conflict = m.id; motState('Not saved'); if (MV.m === m) renderMot(); return; }
      m.rev = row.rev; ok = true;
      const l = DB.mots.find(x => x.id === m.id); if (l) Object.assign(l, row, { data: undefined, updated_at: new Date().toISOString() });
      if (!MV.dirty) { try { localStorage.removeItem(motKey(m.id)); } catch (_) {} motState('Saved'); } else motTouch();
    } catch (e) { MV.dirty = true; motState('No signal: kept on this device'); clearTimeout(motTimer); motTimer = setTimeout(motSave, 8000); }
  })();
  await motSaving; motSaving = null; return ok;
}
window.addEventListener('online', () => { motSave(); motFlushPhotos(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') motSave(); });
window.addEventListener('beforeunload', e => { if (MV.dirty) { motSave(); e.preventDefault(); } });
function motClose() { if (MV.dirty) motSave(); Object.assign(MV, { id: null, m: null, tab: 'details', filter: 'all', conflict: null, openRp: null }); }

async function motOpen(id, useServer = false) {
  try {
    const m = must(await sb.from('safety_mots').select('*').eq('id', id).single());
    m.data = { d: {}, a: {}, obs: [], ...(m.data || {}) };
    Object.assign(MV, { id, m, tab: 'details', sec: MV.sec && MSET.sections.some(s => s.key === MV.sec) ? MV.sec : MSET.sections[0]?.key, filter: 'all', dirty: false, conflict: null, state: 'Saved' });
    let local = null; try { local = JSON.parse(store.get(motKey(id)) || 'null'); } catch (_) {}
    if (local && useServer) { try { localStorage.removeItem(motKey(id)); } catch (_) {} local = null; }
    if (local && m.status === 'draft') { // changes made here that never reached the server
      const rev = local.rev; delete local.rev; Object.assign(m, local);
      if (rev === m.rev) motTouch(); else { MV.conflict = id; MV.dirty = true; motState('Not saved'); }
    }
    renderMot(); window.scrollTo(0, 0); motFlushPhotos();
  } catch (e) { fail(e, 'Could not open it'); }
}

// ---------- the audit's contents ----------
const motRec = key => { const d = MV.m.data; if (key.startsWith('q:')) return d.a[key.slice(2)] ||= {}; return d.obs.find(o => o.id === key.slice(2)); };
const motNewAct = (title = '', priority = 'Medium') => ({ title, desc: '', priority, due: motAdd(MV.m.mot_date, MOT_DAYS[priority]), who: [] });
function motStats(m) {
  const st = { yes: 0, no: 0, na: 0, ans: 0, total: 0, secs: {}, acts: [] }, d = m.data;
  for (const s of MSET.sections) {
    const x = st.secs[s.key] = { yes: 0, no: 0, na: 0, ans: 0, total: s.items.length };
    for (const q of s.items) { const r = d.a?.[q.id]; st.total++; if (r?.v) { x[r.v]++; x.ans++; st[r.v]++; st.ans++; } if (r?.act) st.acts.push({ key: 'q:' + q.id, src: q.num, section: s.title, act: r.act }); }
  }
  (d.obs || []).forEach((o, i) => { if (o.act) st.acts.push({ key: 'o:' + o.id, src: 'Obs ' + (i + 1), section: 'Observation', act: o.act }); });
  st.score = st.yes + st.no ? Math.round(100 * st.yes / (st.yes + st.no)) : null;
  st.acts.sort((a, b) => MOT_PR[a.act.priority] - MOT_PR[b.act.priority]);
  return st;
}
// what is already in the client's file for a section, to check against on site. Never fills in an answer.
const MOT_EV = { pol: /policy|statement of intent|responsibilit/, mon: /inspection|audit|monitor/, con: /consult|communicat|toolbox/, trn: /training|competen|induction/, wel: /welfare/, acc: /access|traffic|slips/, emg: /emergency|evacuat/, fa: /first aid|accident|incident|riddor/, fir: /\bfire\b/, ele: /electric|eicr|\bpat\b/, not: /signs|signage/, ra: /risk assessments?\b.*(arrange|proced)|safe systems?/, mh: /manual handling/, hk: /housekeep|waste/, puw: /work equipment|machine|puwer/, lol: /\bloler\b|lifting|\blifts?\b|hoist/, cos: /coshh|hazardous sub/, mwf: /metalworking|cutting fluid/, ppe: /\bppe\b|\brpe\b|protective equip|face.?fit/, dse: /dsear|explosive|flammable/, hot: /hot work|weld/, spr: /spray|isocyanate/, lev: /\blev\b|extraction|local exhaust/, flt: /fork.?lift|lift truck/, prs: /compress|pressure|pssr/, asb: /asbestos/, leg: /legionella|water/, pst: /pest|leptosp/, dsp: /display screen|\bdse\b/, ctr: /contractor|visitor/, gas: /\bgas\b|boiler|\blpg\b/, wah: /height|ladder/, cs: /confined/, trp: /driving|transport|vehicle/, rck: /rack/, noi: /noise/, vib: /vibration|\bhavs?\b/, ohs: /health surveillance|occupational health/, wb: /stress|wellbeing|mental/, vio: /violence|aggress/, lw: /lone work/, hw: /home work|hybrid/, nem: /expectant|pregnan/, yw: /young/ };
function motEvidence(key) {
  const re = MOT_EV[key], site = x => !MV.m.site_id || !x.site_id || x.site_id === MV.m.site_id, rec = [];
  const docs = re ? DB.docs.filter(d => !d.hidden && d.kind !== 'draft' && site(d) && re.test(d.title.toLowerCase())).slice(0, 8) : [];
  if (key === 'trn' && DB.training.length) { const ex = DB.training.filter(r => r.expires_on && days(r.expires_on) < 0).length; rec.push(['training', `Training matrix: ${plural(DB.training.length, 'record')}, ${ex} expired`]); }
  if (key === 'cos') { const n = DB.coshh.filter(site).length; if (n) rec.push(['coshh', `COSHH register: ${plural(n, 'product')}`]); }
  if (key === 'mon') { const l = DB.actions.filter(a => a.status !== 'done' && site(a)); if (l.length) rec.push(['actions', `Action tracker: ${l.length} open, ${l.filter(a => a.due_on && days(a.due_on) < 0).length} overdue`]); }
  if (key === 'puw' || key === 'lol') { const l = (DB.equipment || []).filter(e => e.in_service !== false && site(e)); if (l.length) rec.push(['equipment', `Equipment register: ${plural(l.length, 'item')}, ${l.filter(e => e.next_due && days(e.next_due) < 0).length} overdue for inspection`]); }
  const n = docs.length + rec.length;
  return `<details class="mot-ev"><summary>In their file <span class="muted">${n ? `(${n})` : '(nothing found)'}</span></summary>${n ? `<div>${docs.map(d => { const [k, l] = status(d); return `<button type="button" class="mot-evd" data-id="${d.id}"><span>${esc(d.title)}</span><span class="st ${k}">${l}</span></button>`; }).join('')}${rec.map(([h, t]) => `<p>${esc(t)}</p>`).join('')}<p class="muted">For you to check against on site. It doesn't answer anything for you.</p></div>` : '<p class="muted">No document in this client\'s file has a matching title.</p>'}</details>`;
}

// ---------- people who can be given actions ----------
const motPeople = () => [...rpCandidates(), { t: 'a', id: 'adviser', name: `${SET.adviser_name || 'Amie'} (Bluejai)`, email: SET.adviser_email || '', sub: 'Your adviser' }];
// keep Amie ticked when a director edits an action she is helping with
{ const _rc = rpCandidates, _rp = rpPicker; let keep = false;
  rpCandidates = function () { const l = _rc(); if (keep) l.push({ t: 'a', id: 'adviser', name: `${SET.adviser_name || 'Amie'} (Bluejai)`, email: SET.adviser_email || '', sub: 'Your adviser' }); return l; };
  rpPicker = function (a = {}) { keep = (a.assignees || []).some(x => x.t === 'a'); try { return _rp(a); } finally { keep = false; } }; }
const motWho = w => w?.length ? w.map(x => esc(x.name)).join(', ') : '<em class="unalloc">No one yet</em>';
function motPeopleCard() {
  const l = rpCandidates();
  return `<div class="card mot-ppl"><h3>People who can be given actions</h3><p class="muted">Everyone with a Level 2 or 3 login is here already. Add anyone else by name and email. They don't need a login to be emailed their actions, but they need one to mark them done.</p>
    ${l.length ? `<div class="mot-pl">${l.map(p => `<span><b>${esc(p.name)}</b><small>${esc([p.sub, p.email || 'no email'].filter(Boolean).join(' · '))}</small></span>`).join('')}</div>` : '<p class="muted">Nobody yet.</p>'}
    <div class="mot-padd"><div><label for="mp-n">Name</label><input id="mp-n" autocomplete="off"></div><div><label for="mp-e">Email</label><input id="mp-e" type="email" autocomplete="off"></div><div><label for="mp-r">Job role (optional)</label><input id="mp-r" autocomplete="off"></div><button class="btn" type="button" data-mot="addperson">Add person</button></div></div>`;
}
async function motAddPerson() {
  const n = $('#mp-n').value.trim(), em = $('#mp-e').value.trim();
  if (!n) return toast('Enter their name'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return toast('Enter their email, so they can be sent their actions');
  if (rpCandidates().some(p => p.email.toLowerCase() === em.toLowerCase())) return toast('They are already on the list');
  const there = DB.staff.find(s => s.active && (s.email || '').toLowerCase() === em.toLowerCase());
  try {
    if (there) { must(await sb.from('staff').update({ responsible: true }).eq('id', there.id)); there.responsible = true; }
    else DB.staff.push(must(await sb.from('staff').insert({ client_id: S.client, name: n, email: em, job_role: $('#mp-r').value.trim() || null, site_id: MV.m?.site_id || null, responsible: true, active: true }).select().single()));
    toast(`${n} can now be given actions`); renderMot();
  } catch (e) { fail(e, 'Could not add them'); }
}

// ---------- screens ----------
{ const _rt = renderTool; renderTool = function () {
    if (S.tool !== 'mot') return _rt();
    $('#tl-crumb').textContent = MOT_TOOL.n; renderMot();
  }; }
function renderMot() {
  document.body.classList.toggle('mot-on', !!(MV.m && isAdv() && S.view === 'tool' && S.tool === 'mot'));
  if (S.view !== 'tool' || S.tool !== 'mot') return;
  const Y = $('#tl-body'), B = $('#tl-btns'); Y.onclick = null;
  if (MV.m && isAdv()) return renderMotAudit(Y, B);
  $('#tl-title').textContent = 'Safety MOT'; $('#tl-desc').textContent = MOT_TOOL.d; B.innerHTML = '';
  if (!isAdv()) { Y.innerHTML = motSentList(motRows()) || '<div class="empty-big"><b>No reports yet</b></div>'; return; }
  if (!MSET.sections.length) { Y.innerHTML = `<div class="card mot-set"><h3>Add your question set</h3><p>Choose the file <b>Safety-MOT-questions.json</b>. You only do this once. It is stored privately in your portal, and clients can't see it.</p><button class="btn pri" type="button" data-mot="pickset">Choose the file</button></div>`; return; }
  B.innerHTML = '<button class="btn pri" type="button" data-mot="new">Start a Safety MOT</button>';
  const dr = motRows().filter(m => m.status === 'draft');
  Y.innerHTML = `${CLIENTS.length > 1 ? `<div class="mot-cl"><label for="mot-cl">Client</label><select id="mot-cl">${CLIENTS.filter(c => c.active !== false).map(c => `<option value="${c.id}" ${c.id === S.client ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>` : ''}
    ${dr.map(m => `<div class="row mot-row"><b>${fmtS(m.mot_date)}${m.site_id ? ' · ' + esc(siteName(m.site_id)) : ''}</b><span class="mt">${m.answered} of ${motQs().length} questions answered · last changed ${ago(m.updated_at)}</span><span class="rb"><span class="st draft">Draft, only you can see it</span><button class="btn" type="button" data-mdel="${m.id}">Delete</button><button class="btn pri" type="button" data-mopen="${m.id}">Continue</button></span></div>`).join('')}
    ${motSentList(motRows().filter(m => m.status === 'sent'))}
    ${motRows().length ? '' : `<div class="empty-big"><b>No Safety MOT yet</b>Start one when you get to ${esc(client()?.name || 'the client')}. Their details, sites and people are already filled in.</div>`}
    ${motPeopleCard()}
    <p class="mot-foot"><button class="linkbtn" type="button" data-mot="settings">Report wording and question set</button></p>`;
}
function motSentList(l) {
  return l.map(m => { const ac = DB.actions.filter(a => a.mot_id === m.id), dn = ac.filter(a => a.status === 'done').length, un = ac.filter(a => a.status !== 'done' && !a.owner), [rt, k] = motRating(m.score);
    return `<div class="card mot-sent"><div class="mot-sh"><div><h3>${fmtS(m.mot_date)}${m.site_id ? ' · ' + esc(siteName(m.site_id)) : ''}</h3><span class="muted">${m.ref ? esc(m.ref) + ' · ' : ''}Sent ${fmt(new Date(m.sent_at))}</span></div><span class="st ${k}">${m.score == null ? '' : m.score + '% · '}${rt}</span></div>
      ${ac.length ? `<p class="mot-pg"><b>${dn} of ${ac.length}</b> actions done</p><div class="bar2"><i style="width:${Math.round(100 * dn / ac.length)}%"></i></div>` : '<p class="muted">No actions were raised.</p>'}
      ${un.length ? `<div class="mot-un"><b>${plural(un.length, 'action')} ${un.length === 1 ? 'needs' : 'need'} someone responsible</b>${canManage() ? un.map(a => `<div><span>${esc(a.title)}</span><button class="btn" type="button" data-aedit="${a.id}">Choose</button></div>`).join('') : '<p class="muted">Your director can choose who does them.</p>'}</div>` : ''}
      <div class="calbtns">${m.document_id ? `<button class="btn pri" type="button" data-id="${m.document_id}">Open the report</button>` : ''}<a class="btn" href="#actions">Action tracker</a>${isAdv() ? `<button class="btn" type="button" data-mresend="${m.id}">${m.emailed_at ? 'Send the emails again' : 'Send the emails'}</button>` : ''}</div></div>`; }).join('');
}
function renderMotAudit(Y, B) {
  document.body.style.setProperty('--mh', $('header.top').offsetHeight + 'px');
  const m = MV.m, st = motStats(m), [rt, k] = motRating(st.score);
  $('#tl-title').textContent = client()?.name || 'Safety MOT'; $('#tl-desc').textContent = `Safety MOT, ${fmtS(m.mot_date)}${m.site_id ? ', ' + siteName(m.site_id) : ''}. Draft: only you can see it.`;
  B.innerHTML = `<span id="mot-state" role="status" class="mot-state">${esc(MV.state)}</span><button class="btn" type="button" data-mot="close">All Safety MOTs</button>`; motState(MV.state);
  if (MV.conflict) { Y.innerHTML = `<div class="card"><h3>This was changed on another device</h3><p>There are two versions: the one saved from your other device, and the one on this screen. Choose which to keep.</p><div class="calbtns"><button class="btn pri" type="button" data-mot="useserver">Use the other device's version</button><button class="btn" type="button" data-mot="usemine">Keep the one on this screen</button></div></div>`; return; }
  Y.innerHTML = `<div class="mot-sum"><span><b>${st.ans}</b> of ${st.total} answered</span><span class="st ${k}" id="mot-score">${st.score == null ? '' : st.score + '% · '}${rt}</span></div>
    <div class="chips mot-tabs" role="group" aria-label="Parts of the Safety MOT">${[['details', 'Details'], ['questions', 'Questions'], ['obs', `Observations · ${m.data.obs.length}`], ['acts', `Actions · ${st.acts.length}`], ['send', 'Report and send']].map(([id, l]) => `<button class="chip" type="button" data-mtab="${id}" aria-pressed="${MV.tab === id}">${l}</button>`).join('')}</div>
    <div id="mot-body">${{ details: motDetails, questions: motQuestions, obs: motObs, acts: motActs, send: motReport }[MV.tab](m, st)}</div>`;
  motShowPhotos();
}
const mIn = (k, l, o = {}) => `<div class="${o.cls || ''}"><label for="md-${k}">${l}</label>${o.area ? `<textarea id="md-${k}" data-md="${k}" placeholder="${esc(o.ph || '')}">${esc(MV.m.data.d[k] || '')}</textarea>` : `<input id="md-${k}" data-md="${k}" type="${o.type || 'text'}" value="${esc(MV.m.data.d[k] ?? '')}" placeholder="${esc(o.ph || '')}">`}</div>`;
const motPh = (p, key) => `<span class="mot-ph"><img data-mph="${esc(p)}" alt="Photo"><button type="button" data-mrmph="${esc(key)}|${esc(p)}" aria-label="Remove photo">×</button></span>`;
const motPhBtn = (key, l = 'Add photo') => `<label class="btn mot-pb">${l}<input type="file" accept="image/*" multiple data-mphoto="${esc(key)}"></label>`;
function motDetails(m) {
  const vs = DB.visits.filter(v => v.status === 'planned' || v.id === m.visit_id), staff = DB.staff.filter(s => s.active).length;
  return `<div class="card mot-form"><div class="mot-g">${mIn('client', 'Organisation')}${mIn('address', 'Premises address')}${DB.sites.length > 1 ? `<div>${siteSelect('mot-site', m.site_id)}</div>` : ''}
    <div><label for="mot-date">Date of the Safety MOT</label><input type="date" id="mot-date" value="${m.mot_date}"></div><div><label for="mot-ref">Report reference</label><input id="mot-ref" value="${esc(m.ref || '')}"></div>
    ${mIn('contact', 'Main contact')}${mIn('employees', `Number of employees${staff ? ` <span class="muted">(${staff} people in their file)</span>` : ''}`)}${mIn('consulted', 'People spoken to on the day')}${mIn('auditor', 'Carried out by')}
    ${vs.length ? `<div><label for="mot-visit">Which visit is this?</label><select id="mot-visit"><option value="">Not linked to a visit</option>${vs.map(v => `<option value="${v.id}" ${v.id === m.visit_id ? 'selected' : ''}>${esc(v.visit_type)}, ${fmt(new Date(v.starts_at))}</option>`).join('')}</select></div>` : ''}</div>
    ${mIn('activities', 'What the organisation does', { area: 1 })}${mIn('scope', 'What was covered', { area: 1, ph: 'Premises, people and activities' })}${mIn('limitations', 'Anything you could not see or check', { area: 1 })}
    <label>Photo of the premises</label><div class="mot-phs">${m.data.d.premisesPhoto ? motPh(m.data.d.premisesPhoto, 'premises') : ''}${motPhBtn('premises', m.data.d.premisesPhoto ? 'Replace photo' : 'Add photo')}</div></div>
    ${motPeopleCard()}<div class="mot-next"><button class="btn pri" type="button" data-mtab="questions">Start the questions</button></div>`;
}
function motQuestions(m, st) {
  const i = Math.max(0, MSET.sections.findIndex(s => s.key === MV.sec)), s = MSET.sections[i], x = st.secs[s.key], a = m.data.a;
  const list = s.items.filter(q => MV.filter === 'all' || (MV.filter === 'todo' ? !a[q.id]?.v : a[q.id]?.v === 'no'));
  return `<div class="mot-secbar"><label for="mot-sec">Section</label><select id="mot-sec">${MSET.sections.map((z, j) => { const c = st.secs[z.key]; return `<option value="${z.key}" ${z.key === s.key ? 'selected' : ''}>${j + 1}. ${esc(z.title)} (${c.ans}/${c.total}${c.no ? `, ${c.no} no` : ''})</option>`; }).join('')}</select>
      <div class="chips">${[['all', 'All'], ['todo', 'Unanswered'], ['no', 'No answers']].map(([k, l]) => `<button class="chip" type="button" data-mfil="${k}" aria-pressed="${MV.filter === k}">${l}</button>`).join('')}${s.items.every(q => q.na) && x.ans < x.total ? `<button class="chip" type="button" data-mot="secna">Mark the rest of this section N/A</button>` : ''}</div></div>
    <h3 class="mot-sect">${i + 1}. ${esc(s.title)}</h3>${motEvidence(s.key)}
    ${list.map(q => motCard(q)).join('') || '<div class="empty">Nothing to show here. Choose All to see every question.</div>'}
    <div class="mot-next">${i ? `<button class="btn" type="button" data-msec="${MSET.sections[i - 1].key}">Previous section</button>` : '<span></span>'}${i < MSET.sections.length - 1 ? `<button class="btn pri" type="button" data-msec="${MSET.sections[i + 1].key}">Next: ${esc(MSET.sections[i + 1].title)}</button>` : '<button class="btn pri" type="button" data-mtab="obs">Next: Observations</button>'}</div>`;
}
function motCard(q) {
  const r = MV.m.data.a[q.id] || {}, key = 'q:' + q.id;
  return `<div class="card mot-q ${r.v || ''}" id="mq-${q.id}"><p class="mot-qt"><span>${q.num}</span>${esc(q.q)}</p>
    <div class="mot-ans" role="group" aria-label="Answer">${[['yes', 'Yes'], ['no', 'No'], ...(q.na ? [['na', 'N/A']] : [])].map(([v, l]) => `<button type="button" class="${v}" data-mans="${q.id}|${v}" aria-pressed="${r.v === v}">${l}</button>`).join('')}</div>
    <details class="mot-why"><summary>Guidance and the law</summary><p>${esc(q.why)}</p><p class="muted">${esc(q.law)}</p></details>
    <label for="mn-${q.id}">Notes</label><textarea id="mn-${q.id}" data-mnote="${key}" placeholder="What you saw, heard or were shown">${esc(r.note || '')}</textarea>
    ${motExtras(key, r, r.v === 'no' ? `<button class="btn" type="button" data-msug="${q.id}">Insert suggested wording</button>` : '')}</div>`;
}
const motExtras = (key, r, more = '') => `${r.photos?.length ? `<div class="mot-phs">${r.photos.map(p => motPh(p, key)).join('')}</div>` : ''}<div class="mot-tools">${more}${motPhBtn(key)}${r.act ? '' : `<button class="btn" type="button" data-madd="${key}">Add an action</button>`}</div>${r.act ? motActBox(key, r.act) : ''}`;
function motActBox(key, a) {
  const id = key.replace(':', '-'), on = new Set((a.who || []).map(rpKey));
  return `<div class="mot-act"><div class="mot-ah"><b>Action</b><button class="linkbtn" type="button" data-mrma="${key}">Remove</button></div>
    <label for="ma-t-${id}">What needs to be done</label><input id="ma-t-${id}" data-maf="${key}|title" value="${esc(a.title)}">
    <label for="ma-x-${id}">More detail (optional)</label><textarea id="ma-x-${id}" data-maf="${key}|desc">${esc(a.desc || '')}</textarea>
    <div class="mot-g"><div><label for="ma-p-${id}">Priority</label><select id="ma-p-${id}" data-maf="${key}|priority">${['High', 'Medium', 'Low'].map(p => `<option ${a.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div><div><label for="ma-d-${id}">Target date</label><input type="date" id="ma-d-${id}" data-maf="${key}|due" value="${esc(a.due || '')}"></div></div>
    <details class="mot-rp" data-mrp="${key}" ${MV.openRp === key ? 'open' : ''}><summary>Responsible: <span>${motWho(a.who)}</span></summary><div>${motPeople().map(p => `<label class="chk"><input type="checkbox" data-mwho="${key}|${rpKey(p)}" ${on.has(rpKey(p)) ? 'checked' : ''}><span><b>${esc(p.name)}</b> <small class="muted">${esc([p.sub, p.email || 'no email'].filter(Boolean).join(' · '))}</small></span></label>`).join('')}<p class="muted">Not sure? Leave it blank and their director can choose once you've sent it.</p></div></details></div>`;
}
function motObs(m) {
  return `<p class="muted">Anything you saw that the questions don't cover.</p>${m.data.obs.map((o, i) => `<div class="card mot-q"><div class="mot-ah"><b>Observation ${i + 1}</b><button class="linkbtn" type="button" data-mrmo="${o.id}">Remove</button></div><label for="mo-${o.id}">What you saw and what it means</label><textarea id="mo-${o.id}" data-mnote="o:${o.id}">${esc(o.note || '')}</textarea>${motExtras('o:' + o.id, o)}</div>`).join('')}<div class="mot-next"><button class="btn ${m.data.obs.length ? '' : 'pri'}" type="button" data-mot="addobs">Add an observation</button><button class="btn ${m.data.obs.length ? 'pri' : ''}" type="button" data-mtab="acts">Next: Actions</button></div>`;
}
function motActs(m, st) {
  const un = st.acts.filter(x => !x.act.who?.length).length;
  return (un ? `<div class="card mot-bulk"><label for="mot-all">Give the ${un === 1 ? 'action' : un + ' actions'} with nobody responsible to</label><div><select id="mot-all"><option value="">Choose a person</option>${motPeople().map(p => `<option value="${rpKey(p)}">${esc(p.name)}</option>`).join('')}</select><button class="btn" type="button" data-mot="bulk">Give them</button></div></div>` : '')
    + (st.acts.map(x => `<div class="card mot-q"><p class="mot-qt"><span>${esc(x.src)}</span>${esc(x.section)}</p>${motActBox(x.key, x.act)}</div>`).join('') || '<div class="empty-big"><b>No actions yet</b>Answering No to a question adds one for you.</div>') + '<div class="mot-next"><span></span><button class="btn pri" type="button" data-mtab="send">Next: Report and send</button></div>';
}
function motReport(m, st) {
  const un = st.acts.filter(x => !x.act.who?.length).length, blank = st.acts.filter(x => !x.act.title.trim()).length;
  return `<div class="card mot-form"><h3>Executive summary</h3><p class="muted">Draft it from the results, then put it in your own words.</p><textarea id="md-summary" data-md="summary" class="tall" aria-label="Executive summary">${esc(m.data.d.summary || '')}</textarea><button class="btn" type="button" data-mot="draftsum">Draft from results</button></div>
    <div class="card"><h3>Before you send it</h3><ul class="mot-chk">
      <li class="${st.total === st.ans ? 'ok1' : ''}">${st.total === st.ans ? 'Every question is answered' : `${st.total - st.ans} questions are unanswered. They're left out of the score and the report`}</li>
      <li class="${st.acts.length ? 'ok1' : ''}">${st.acts.length ? `${plural(st.acts.length, 'action')} will go on the action tracker` : 'There are no actions to add to the tracker'}</li>
      ${st.acts.length ? `<li class="${un ? '' : 'ok1'}">${un ? `${un === st.acts.length ? 'No action has' : un === 1 ? '1 action has nobody' : un + ' actions have nobody'}${un === st.acts.length ? ' anyone' : ''} responsible yet. Their director can choose` : 'Every action has someone responsible'}</li>` : ''}
      ${blank ? `<li class="bad1">${plural(blank, 'action')} ${blank === 1 ? 'has' : 'have'} no wording. Finish or remove ${blank === 1 ? 'it' : 'them'} first</li>` : ''}
      <li class="${m.data.d.summary ? 'ok1' : ''}">${m.data.d.summary ? 'The executive summary is written' : 'The executive summary is blank'}</li></ul>
    <div class="calbtns"><button class="btn" type="button" data-mot="preview">Check the PDF first</button><button class="btn pri" type="button" data-mot="send" ${st.ans && !blank ? '' : 'disabled'}>Send to client</button></div></div>`;
}

{ const _r = render; render = function () { _r(); if (S.tool !== 'mot' || S.view !== 'tool') document.body.classList.remove('mot-on'); }; }

// ---------- events ----------
const motRedraw = (id, fn) => { const q = motQs().find(x => x.id === id), e = $('#mq-' + id); if (q && e) { e.outerHTML = motCard(q); motShowPhotos(); motHead(); } else renderMot(); };
function motHead() { const st = motStats(MV.m), [rt, k] = motRating(st.score), s = $('.mot-sum'); if (s) s.innerHTML = `<span><b>${st.ans}</b> of ${st.total} answered</span><span class="st ${k}">${st.score == null ? '' : st.score + '% · '}${rt}</span>`; const t = $('[data-mtab=acts]'); if (t && t.classList.contains('chip')) t.textContent = `Actions · ${st.acts.length}`; }
const motRefresh = key => key.startsWith('q:') && MV.tab === 'questions' ? motRedraw(key.slice(2)) : renderMot();
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-mot],[data-mtab],[data-msec],[data-mfil],[data-mans],[data-msug],[data-madd],[data-mrma],[data-mrmo],[data-mrmph],[data-mopen],[data-mdel],[data-mresend]'); if (!b || b.disabled || !isAdv()) return;
  const d = b.dataset, m = MV.m; let v;
  if (d.mopen) return motOpen(d.mopen);
  if (d.mdel) return motDelete(d.mdel);
  if (d.mresend) return motResend(d.mresend);
  if (d.mtab) { MV.tab = d.mtab; renderMot(); window.scrollTo(0, 0); return; }
  if (d.msec) { MV.sec = d.msec; MV.filter = 'all'; renderMot(); window.scrollTo(0, 0); return; }
  if (d.mfil) { MV.filter = d.mfil; renderMot(); return; }
  if (d.mans) {
    const [id, a] = d.mans.split('|'), r = motRec('q:' + id), q = motQs().find(x => x.id === id);
    r.v = r.v === a ? '' : a;
    if (r.v === 'no' && !r.act) r.act = { ...motNewAct(q.act), auto: true };
    if (r.v !== 'no' && r.act?.auto && r.act.title === q.act && !r.act.desc && !r.act.who?.length) r.act = null;
    motTouch(); return motRedraw(id);
  }
  if (d.msug) { const q = motQs().find(x => x.id === d.msug), r = motRec('q:' + q.id), t = `What this means: ${q.why}\n\nAt ${m.data.d.client || 'the site'}: \n\nLegislation: ${q.law}.`; r.note = r.note?.trim() ? r.note.trimEnd() + '\n\n' + t : t; motTouch(); motRedraw(q.id); const ta = $('#mn-' + q.id), at = ta.value.indexOf(`At ${m.data.d.client || 'the site'}: `) + `At ${m.data.d.client || 'the site'}: `.length; ta.focus(); ta.setSelectionRange(at, at); return; }
  if (d.madd) { motRec(d.madd).act = motNewAct(d.madd.startsWith('q:') ? motQs().find(x => 'q:' + x.id === d.madd)?.act : ''); motTouch(); return motRefresh(d.madd); }
  if (d.mrma) { motRec(d.mrma).act = null; motTouch(); return motRefresh(d.mrma); }
  if (d.mrmo) { const o = m.data.obs.find(x => x.id === d.mrmo); (o.photos || []).forEach(motDropPhoto); m.data.obs = m.data.obs.filter(x => x !== o); motTouch(); return renderMot(); }
  if (d.mrmph) { const i = d.mrmph.lastIndexOf('|'), k = d.mrmph.slice(0, i), p = d.mrmph.slice(i + 1); if (k === 'premises') m.data.d.premisesPhoto = ''; else { const r = motRec(k); r.photos = r.photos.filter(x => x !== p); } motDropPhoto(p); motTouch(); return motRefresh(k); }
  v = d.mot;
  if (v === 'new') return motStart();
  if (v === 'close') { await motSave(); motClose(); return renderMot(); }
  if (v === 'addperson') return motAddPerson();
  if (v === 'addobs') { m.data.obs.push({ id: uid().slice(0, 8), note: '', photos: [], act: null }); motTouch(); return renderMot(); }
  if (v === 'secna') { const s = MSET.sections.find(x => x.key === MV.sec); s.items.forEach(q => { const r = motRec('q:' + q.id); if (!r.v) r.v = 'na'; }); motTouch(); return renderMot(); }
  if (v === 'bulk') { const p = motPeople().find(x => rpKey(x) === $('#mot-all').value); if (!p) return toast('Choose a person first'); motStats(m).acts.forEach(x => { if (!x.act.who?.length) x.act.who = [motPick(p)]; }); motTouch(); toast(`Given to ${p.name}`); return renderMot(); }
  if (v === 'draftsum') { if (m.data.d.summary?.trim()) return dialog('Replace your summary?', '<p>This replaces what you have written with a new draft from the results.</p>', 'Replace it', () => { motDraftSum(); }); return motDraftSum(); }
  if (v === 'preview') { busy(b, true, 'Building the PDF…'); try { const f = await motPdf(m); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = 'DRAFT ' + f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } catch (x) { fail(x, 'The PDF could not be built'); } finally { busy(b, false); } return; }
  if (v === 'send') return motSendDialog();
  if (v === 'useserver') return motOpen(m.id, true);
  if (v === 'usemine') { try { const s = must(await sb.from('safety_mots').select('rev, status').eq('id', m.id).single()); if (s.status !== 'draft') throw new Error('It has already been sent'); m.rev = s.rev; MV.conflict = null; motTouch(); await motSave(); renderMot(); } catch (x) { fail(x); } return; }
  if (v === 'pickset') return motPickSet();
  if (v === 'settings') return motSettings();
});
const motPick = p => ({ t: p.t, id: p.id, name: p.name, email: p.email || null });
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset, m = MV.m; if (!m) return;
  if (d.md) { m.data.d[d.md] = t.value; return motTouch(); }
  if (d.mnote) { motRec(d.mnote).note = t.value; return motTouch(); }
  if (d.maf && !['SELECT'].includes(t.tagName)) { const [k, f] = d.maf.split('|'); motRec(k).act[f] = t.value; return motTouch(); }
  if (t.id === 'mot-ref') { m.ref = t.value; motTouch(); }
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset, m = MV.m;
  if (t.id === 'mot-cl') { if (MV.dirty) await motSave(); motClose(); S.client = t.value; store.set('portal-client', S.client); S.site = store.get('portal-site-' + S.client) || 'all'; fillClientSwitch(); await reload(); return; }
  if (!m) return;
  if (t.id === 'mot-sec') { MV.sec = t.value; MV.filter = 'all'; return renderMot(); }
  if (t.id === 'mot-date' && t.value) { m.mot_date = t.value; return motTouch(); }
  if (t.id === 'mot-visit') { m.visit_id = t.value || null; return motTouch(); }
  if (t.id === 'mot-site') { const old = DB.sites.find(s => s.id === m.site_id); m.site_id = t.value || null; const s = DB.sites.find(x => x.id === m.site_id); if ((m.data.d.address || '') === (old?.address || client()?.address || '')) m.data.d.address = s?.address || client()?.address || ''; motTouch(); return renderMot(); }
  if (d.mphoto) { const f = [...t.files]; t.value = ''; return motAddPhoto(d.mphoto, d.mphoto === 'premises' ? f.slice(0, 1) : f); }
  if (d.maf && t.tagName === 'SELECT') { const [k, f] = d.maf.split('|'), a = motRec(k).act; a[f] = t.value; if (f === 'priority') { a.due = motAdd(m.mot_date, MOT_DAYS[t.value]); const i = $('#ma-d-' + k.replace(':', '-')); if (i) i.value = a.due; } return motTouch(); }
  if (d.mwho) { const [k, pt, pid] = d.mwho.split('|'), a = motRec(k).act, key = pt + '|' + pid, p = motPeople().find(x => rpKey(x) === key); a.who = (a.who || []).filter(x => rpKey(x) !== key); if (t.checked) a.who.push(motPick(p)); t.closest('details').querySelector('summary span').innerHTML = motWho(a.who); return motTouch(); }
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.mrp; if (k) MV.openRp = e.target.open ? k : MV.openRp === k ? null : MV.openRp; }, true);
window.addEventListener('hashchange', () => { if (MV.dirty) motSave(); });

// ---------- start, delete, settings ----------
function motStart() {
  const c = client(), vs = DB.visits.filter(v => v.status === 'planned'), near = vs.find(v => Math.abs(days(iso(new Date(v.starts_at)))) <= 1);
  dialog('Start a Safety MOT', `<p class="muted" style="margin:0">For <b>${esc(c.name)}</b>. It's a draft only you can see until you send it.</p>${siteSelect('ms-site', near?.site_id ?? defSite())}<label for="ms-d">Date</label><input type="date" id="ms-d" value="${iso(todayD())}">${vs.length ? `<label for="ms-v">Which visit is this?</label><select id="ms-v"><option value="">Not linked to a visit</option>${vs.map(v => `<option value="${v.id}" ${v === near ? 'selected' : ''}>${esc(v.visit_type)}, ${fmt(new Date(v.starts_at))}</option>`).join('')}</select>` : ''}`, 'Start', async () => {
    const site = siteVal('ms-site'), s = DB.sites.find(x => x.id === site) || (DB.sites.length === 1 ? DB.sites[0] : null), dir = DB.people.find(p => p.role === 'client' && p.access === 'admin');
    const n = DB.mots.length + 1, row = { client_id: c.id, site_id: site, visit_id: siteVal('ms-v'), mot_date: $('#ms-d').value || iso(todayD()), ref: `${c.ref_prefix || 'BJ'}-MOT-${String(n).padStart(2, '0')}`, created_by: S.me.id,
      data: { d: { client: c.name, address: s?.address || c.address || '', contact: dir ? [dir.full_name, dir.job_title].filter(Boolean).join(', ') : '', auditor: MSET.settings.auditor || S.me.full_name || '', employees: '', consulted: '', activities: '', scope: '', limitations: '', summary: '', premisesPhoto: '' }, a: {}, obs: [] } };
    const m = must(await sb.from('safety_mots').insert(row).select().single()); DB.mots.unshift(m); close(); await motOpen(m.id); return false;
  });
}
function motDelete(id) {
  const x = DB.mots.find(q => q.id === id);
  dialog('Delete this draft?', `<p>This deletes the Safety MOT from <b>${fmtS(x.mot_date)}</b> with its answers, notes and photos. It can't be undone.</p>`, 'Delete it', async () => {
    const { data } = await sb.storage.from('mot').list(`${x.client_id}/${id}`, { limit: 1000 });
    must(await sb.from('safety_mots').delete().eq('id', id).eq('status', 'draft'));
    if (data?.length) await sb.storage.from('mot').remove(data.map(f => `${x.client_id}/${id}/${f.name}`));
    for (const p of await motWaiting()) if (p.startsWith(`${x.client_id}/${id}/`)) await motQ('readwrite', s => s.delete(p));
    try { localStorage.removeItem(motKey(id)); } catch (_) {} toast('Deleted'); await reload();
  });
}
function motPickSet() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    try {
      const j = JSON.parse(await i.files[0].text()); if (j.app !== 'bluejai-safety-mot-questions' || !Array.isArray(j.sections) || !j.sections.every(s => s.key && s.title && s.items?.every(q => q.id && q.q))) throw new Error('not a set');
      const settings = { ...j.settings, ...MSET.settings };
      must(await sb.from('mot_setup').upsert({ id: 1, sections: j.sections, settings, updated_at: new Date().toISOString() })); motUseSet(j.sections, settings);
      close(); toast(`${motQs().length} questions added`); renderMot();
    } catch (e) { e.message === 'not a set' || e instanceof SyntaxError ? toast('That isn\'t the Safety MOT question file') : fail(e, 'Could not save the questions'); }
  }; i.click();
}
function motSettings() {
  const s = MSET.settings;
  dialog('Report wording', `<label for="mz-a">Carried out by (name and letters)</label><input id="mz-a" value="${esc(s.auditor || '')}"><label for="mz-i">About this report</label><textarea id="mz-i" style="min-height:160px">${esc(s.intro || '')}</textarea><label for="mz-x">Important information, at the end</label><textarea id="mz-x" style="min-height:130px">${esc(s.disclaimer || '')}</textarea><p class="sample">${motQs().length} questions in ${MSET.sections.length} sections. <button class="linkbtn" type="button" data-mot="pickset" style="margin:0;min-height:0">Replace the question set</button></p>`, 'Save', async () => {
    const settings = { ...s, auditor: $('#mz-a').value.trim(), intro: $('#mz-i').value.trim(), disclaimer: $('#mz-x').value.trim() };
    must(await sb.from('mot_setup').update({ settings, updated_at: new Date().toISOString() }).eq('id', 1)); MSET.settings = settings; toast('Saved');
  });
}
function motDraftSum() {
  const m = MV.m, st = motStats(m), hi = st.acts.filter(x => x.act.priority === 'High').length;
  if (!st.ans) return toast('Answer some questions first');
  m.data.d.summary = `The Safety MOT found that ${st.score == null ? 'the questions answered did not apply' : `${st.score}% of the questions that apply were met, giving a rating of ${motRating(st.score)[0].toLowerCase()}`}. ${st.acts.length ? `${plural(st.acts.length, 'action')} ${st.acts.length === 1 ? 'has' : 'have'} been agreed${hi ? `, of which ${hi} ${hi === 1 ? 'is' : 'are'} high priority and should be dealt with first` : ''}. ` : 'No actions were raised. '}The full findings are in this report${st.acts.length ? ', and the actions are on your action tracker in the portal' : ''}.`;
  motTouch(); renderMot();
}

// ---------- the PDF report ----------
const motScript = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Check your signal and try again')); }; document.head.append(s); });
const motB64 = async b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function motFile(u) { const r = await fetch(u); if (!r.ok) throw new Error('Check your signal and try again'); return motB64(await r.blob()); }
async function motPdf(m) {
  await motScript('vendor/jspdf.umd.min.js'); await motScript('vendor/jspdf.plugin.autotable.min.js');
  const [fr, fb, logo] = await Promise.all(['vendor/mot-regular.ttf', 'vendor/mot-bold.ttf', 'icons/mot-logo.jpg'].map(motFile));
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }), W = 210, H = 297, M = 16, CW = W - 2 * M, F = 'Montserrat';
  doc.addFileToVFS('r.ttf', fr.split(',')[1]); doc.addFont('r.ttf', F, 'normal'); doc.addFileToVFS('b.ttf', fb.split(',')[1]); doc.addFont('b.ttf', F, 'bold');
  const NAVY = [28, 61, 122], BLUE = [47, 111, 208], INK = [20, 32, 61], MUT = [86, 96, 122], GREEN = [29, 122, 76], RED = [180, 35, 24], AMB = [150, 90, 0], GREY = [93, 107, 122];
  const D = m.data, d = D.d, st = motStats(m), [rt, k] = motRating(st.score), set = MSET.settings; let y = M;
  const font = (s, w = 'normal', c = INK) => { doc.setFont(F, w); doc.setFontSize(s); doc.setTextColor(...c); };
  const need = h => { if (y + h > H - 20) { doc.addPage(); y = M; } };
  const para = (t, s = 10, w = 'normal', c = INK, gap = 2, x = M, cw = CW) => { if (!t) return; font(s, w, c); const lh = s * .46; for (const l of doc.splitTextToSize(String(t), cw)) { need(lh); font(s, w, c); doc.text(l, x, y + lh * .8); y += lh; } y += gap; };
  const head = t => { need(24); y += 3; font(14, 'bold', NAVY); doc.text(t, M, y + 5); y += 8; doc.setDrawColor(...BLUE); doc.setLineWidth(.6); doc.line(M, y, M + 24, y); y += 5; };
  const who = a => a.who?.length ? a.who.map(x => x.name).join(', ') : 'To be agreed';
  const pics = async (list, ph = 46) => { let x = M, any = false; for (const p of list || []) { const u = await motB64(await motPhotoBlob(p)), i = doc.getImageProperties(u), h = ph, w = Math.min(84, h * i.width / i.height), hh = w * i.height / i.width; if (x + w > W - M) { x = M; y += ph + 3; } if (!any || x === M) need(ph + 3); doc.addImage(u, 'JPEG', x, y, w, hh); x += w + 3; any = true; } if (any) y += ph + 4; };
  // cover
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, 62, 'F'); doc.setFillColor(255, 255, 255); doc.roundedRect(M, 12, 25, 38, 3, 3, 'F');
  { const i = doc.getImageProperties(logo), h = 33, w = h * i.width / i.height; doc.addImage(logo, 'JPEG', M + (25 - w) / 2, 14.5, w, h); }
  font(20, 'bold', [255, 255, 255]); doc.text('Bluejai Safety Solutions', M + 33, 30); font(10.5, 'normal', [207, 220, 245]); doc.text('Safe people. Stronger businesses.', M + 33, 38);
  y = 80; font(27, 'bold', NAVY); doc.text('Safety MOT Report', M, y); y += 11; font(16, 'bold'); for (const l of doc.splitTextToSize(d.client || client().name, CW)) { doc.text(l, M, y); y += 7; }
  para(d.address, 11, 'normal', MUT, 6);
  for (const [a, b] of [['Date', fmtS(m.mot_date)], ['Site', m.site_id ? siteName(m.site_id) : ''], ['Reference', m.ref], ['Carried out by', d.auditor], ['Main contact', d.contact], ['People spoken to', d.consulted], ['Employees', d.employees]]) if (b) { font(10, 'bold', MUT); doc.text(a, M, y + 4); font(10.5); const ls = doc.splitTextToSize(String(b), CW - 42); doc.text(ls, M + 42, y + 4); y += ls.length * 5 + 2; }
  y += 5; doc.setFillColor(...({ ok: GREEN, soon: AMB, over: RED }[k] || GREY)); doc.roundedRect(M, y, CW, 26, 3, 3, 'F'); font(26, 'bold', [255, 255, 255]); doc.text(st.score == null ? '–' : st.score + '%', M + 8, y + 17); font(14, 'bold', [255, 255, 255]); doc.text(rt, M + 46, y + 11); font(10, 'normal', [255, 255, 255]); doc.text(`${st.yes} met · ${st.no} need attention · ${st.na} not applicable · ${plural(st.acts.length, 'action')}`, M + 46, y + 18.5); y += 33;
  if (d.premisesPhoto) { const u = await motB64(await motPhotoBlob(d.premisesPhoto)), i = doc.getImageProperties(u), mh = H - y - 22; if (mh > 30) { const w = Math.min(CW, mh * i.width / i.height); doc.addImage(u, 'JPEG', M, y, w, w * i.height / i.width); } }
  // text
  doc.addPage(); y = M; if (d.summary) { head('Executive summary'); para(d.summary); }
  if (set.intro) { head('About this report'); para(set.intro); } if (d.activities) { head('About the organisation'); para(d.activities); }
  head('What was covered'); para(d.scope || 'The premises, activities and records made available during the visit.'); para('Not seen or checked: ' + (d.limitations || 'nothing noted.'));
  const tbl = o => { doc.autoTable({ startY: y, margin: { left: M, right: M, top: M, bottom: 20 }, styles: { font: F, fontSize: 9, cellPadding: 2, textColor: INK, valign: 'top' }, headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' }, rowPageBreak: 'avoid', ...o }); y = doc.lastAutoTable.finalY + 8; };
  head('Results by section'); tbl({ head: [['Section', 'Yes', 'No', 'N/A', 'Score']], body: MSET.sections.filter(s => st.secs[s.key].ans).map(s => { const x = st.secs[s.key]; return [s.title, x.yes, x.no, x.na, x.yes + x.no ? Math.round(100 * x.yes / (x.yes + x.no)) + '%' : 'N/A']; }), didParseCell: c => { if (c.section === 'body' && c.column.index === 2 && c.cell.raw > 0) c.cell.styles.textColor = RED; } });
  if (st.ans < st.total) para(`${st.total - st.ans} of ${st.total} questions were not answered. They are not included in the score or the findings.`, 9, 'normal', MUT);
  doc.addPage(); y = M; head('Action plan');
  if (st.acts.length) { para('These actions are on your action tracker in the portal, where you can change who is responsible and mark them done.', 9, 'normal', MUT); tbl({ head: [['Ref', 'Action', 'Priority', 'Responsible', 'Target']], body: st.acts.map(x => [x.src, x.act.title + (x.act.desc ? '\n' + x.act.desc : ''), x.act.priority, who(x.act), fmtS(x.act.due)]), columnStyles: { 0: { cellWidth: 15 }, 2: { cellWidth: 19 }, 3: { cellWidth: 34 }, 4: { cellWidth: 25 } }, didParseCell: c => { if (c.section === 'body' && c.column.index === 2) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.textColor = { High: RED, Medium: AMB }[c.cell.raw] || BLUE; } } }); } else para('No actions were raised.');
  const action = a => { need(14); const t = doc.splitTextToSize('Action: ' + a.title + (a.desc ? '. ' + a.desc : ''), CW - 6); font(9.5, 'bold', BLUE); for (const l of t) { need(5); font(9.5, 'bold', BLUE); doc.text(l, M + 4, y + 3.6); y += 4.6; } para(`Priority: ${a.priority}   Responsible: ${who(a)}   Target: ${fmtS(a.due)}`, 9, 'normal', MUT, 1, M + 4, CW - 6); };
  const rule = () => { doc.setDrawColor(221, 227, 238); doc.setLineWidth(.2); doc.line(M, y, W - M, y); y += 3; };
  doc.addPage(); y = M; head('Detailed findings');
  for (const s of MSET.sections) {
    const l = s.items.filter(q => D.a[q.id]?.v); if (!l.length) continue;
    need(28); doc.setFillColor(233, 240, 251); doc.rect(M, y, CW, 8, 'F'); font(11, 'bold', NAVY); doc.text(`${MSET.sections.indexOf(s) + 1}. ${s.title}`, M + 3, y + 5.6); y += 11;
    for (const q of l) { const r = D.a[q.id], [t, c] = { yes: ['Yes', GREEN], no: ['No', RED], na: ['N/A', GREY] }[r.v]; font(10, 'bold'); const ql = doc.splitTextToSize(`${q.num}  ${q.q}`, CW - 22); need(ql.length * 4.7 + 5); doc.setFillColor(...c); doc.roundedRect(W - M - 15, y, 15, 6, 1.5, 1.5, 'F'); font(8.5, 'bold', [255, 255, 255]); doc.text(t, W - M - 7.5, y + 4.2, { align: 'center' }); font(10, 'bold'); for (const z of ql) { doc.text(z, M, y + 4); y += 4.7; } y += 1.8;
      para(r.note, 9.5); await pics(r.photos); if (r.act) action(r.act); rule(); }
    y += 2;
  }
  const obs = D.obs.filter(o => o.note?.trim() || o.photos?.length || o.act); if (obs.length) { head('Other observations'); for (const [i, o] of obs.entries()) { para(`Observation ${D.obs.indexOf(o) + 1}`, 10, 'bold', INK, .5); para(o.note, 9.5); await pics(o.photos); if (o.act) action(o.act); rule(); } }
  if (set.disclaimer) { head('Important information'); para(set.disclaimer, 9, 'normal', MUT, 4); } para(d.auditor, 10, 'bold', INK, .5); para(['Bluejai Safety Solutions', SET.adviser_email, SET.adviser_phone].filter(Boolean).join(' · '), 9.5, 'normal', MUT);
  const n = doc.getNumberOfPages(); for (let i = 2; i <= n; i++) { doc.setPage(i); doc.setDrawColor(221, 227, 238); doc.line(M, H - 14, W - M, H - 14); font(8, 'normal', MUT); doc.text(doc.splitTextToSize(`Safety MOT Report · ${d.client || client().name} · ${fmtS(m.mot_date)}`, CW - 30)[0], M, H - 9.5); doc.text(`Page ${i} of ${n}`, W - M, H - 9.5, { align: 'right' }); }
  doc.setProperties({ title: `Safety MOT Report, ${d.client || client().name}`, author: 'Bluejai Safety Solutions' });
  return new File([doc.output('blob')], safeName(`Safety MOT Report ${d.client || client().name} ${m.mot_date}.pdf`), { type: 'application/pdf' });
}

// ---------- send it ----------
const motReaders = () => DB.people.filter(p => p.role === 'client' && p.access !== 'level1' && p.email && (!p.access_expires || days(p.access_expires) >= 0) && (!MV.m?.site_id || !p.site_ids?.length || p.site_ids.includes(MV.m.site_id)));
function motSendDialog() {
  const m = MV.m, st = motStats(m), who = new Map(), rs = motReaders(); st.acts.forEach(x => (x.act.who || []).forEach(p => { if (p.t !== 'a') who.set(rpKey(p), { ...p, n: (who.get(rpKey(p))?.n || 0) + 1 }); }));
  dialog('Send to client', `<p style="margin:0">This puts the report in ${esc(client().name)}'s file${st.acts.length ? `, adds ${plural(st.acts.length, 'action')} to their action tracker` : ''} and sends the emails. <b>You can't change the report after this.</b></p>
    <label>Email the report to</label><div class="rp-box">${rs.length ? rs.map(p => `<label class="chk"><input type="checkbox" data-msendto="${esc(p.email)}" ${p.access === 'admin' ? 'checked' : ''}><span><b>${esc(p.full_name || p.email)}</b> <small class="muted">${esc(LEVEL_NAMES[p.access] || 'View only')} · ${esc(p.email)}</small></span></label>`).join('') : '<p class="muted" style="margin:4px 2px">Nobody at this client has a Level 2 or 3 login yet, so no one can open the report. Invite them under Users and access.</p>'}</div>
    ${who.size ? `<label>Emailed about their actions</label><p style="margin:0">${[...who.values()].map(p => `${esc(p.name)} (${p.n})${p.email ? '' : ' <small class="muted">no email</small>'}`).join(', ')}</p>` : ''}
    ${m.visit_id ? '<label class="chk"><input type="checkbox" id="mse-v" checked> Mark the visit as done and attach this report</label>' : ''}`, 'Send now', async () => {
    const to = $$('[data-msendto]').filter(x => x.checked).map(x => x.dataset.msendto), vd = !!$('#mse-v')?.checked;
    $('#g-ok').textContent = 'Sending…';
    try {
      if (MV.dirty && !await motSave()) throw new Error('Your latest changes haven\'t saved yet. Check your signal and try again');
      if (await motFlushPhotos()) throw new Error('Some photos are still uploading. Check your signal and try again');
      const f = await motPdf(m), did = uid(), path = `${m.client_id}/${did}/${f.name}`, when = fmtS(m.mot_date);
      await putFile(path, f);
      try {
        must(await sb.rpc('send_safety_mot', { m: m.id, r: m.rev, visit_done: vd,
          doc: { id: did, title: `Safety MOT report, ${when}`, summary: `${st.score == null ? '' : `Score ${st.score}%, ${motRating(st.score)[0].toLowerCase()}. `}${plural(st.acts.length, 'action')}.`, storage_path: path, file_name: f.name, size_kb: Math.max(1, Math.round(f.size / 1024)) },
          acts: st.acts.map(x => ({ title: x.act.title.trim() + (x.act.desc?.trim() ? `. ${x.act.desc.trim()}` : ''), owner: (x.act.who || []).map(p => p.name).join(', '), assignees: x.act.who || [], due_on: x.act.due || '', priority: x.act.priority, source: `Safety MOT ${when}, ${x.src}` })) }));
      } catch (e) { await sb.storage.from('documents').remove([path]).catch(() => {}); throw e; }
      try { localStorage.removeItem(motKey(m.id)); } catch (_) {}
      const id = m.id; m.status = 'sent'; MV.dirty = false; motClose(); log(`${meName()} sent the Safety MOT report for ${when}`);
      const r = await motEmail(id, to); await reload(); window.scrollTo(0, 0);
      toast(r.error ? 'Sent to their file, but the emails didn\'t go. Use Send the emails' : `Sent. ${motPpl(r.sent)} emailed${r.failed ? `, ${r.failed} failed` : ''}`);
    } finally { const b = $('#g-ok'); if (b) b.textContent = 'Send now'; }
  });
}
async function motEmail(id, to) {
  try { const { data, error } = await sb.functions.invoke('notify', { body: { type: 'mot', id, report_to: to } }); if (error || data?.error) throw error || new Error(data.error); return { sent: data.sent || 0, failed: data.failed || 0 }; } catch (e) { console.warn('mot email', e); return { error: true }; }
}
function motResend(id) {
  const m = DB.mots.find(x => x.id === id), rs = motReaders().filter(p => !m.site_id || !p.site_ids?.length || p.site_ids.includes(m.site_id));
  dialog('Send the emails', `<p style="margin:0">Anyone responsible for an open action from this Safety MOT is emailed too.</p><label>Email the report to</label><div class="rp-box">${rs.map(p => `<label class="chk"><input type="checkbox" data-msendto="${esc(p.email)}" ${p.access === 'admin' ? 'checked' : ''}><span><b>${esc(p.full_name || p.email)}</b> <small class="muted">${esc(p.email)}</small></span></label>`).join('') || '<p class="muted">Nobody has a Level 2 or 3 login yet.</p>'}</div>`, 'Send', async () => {
    const r = await motEmail(id, $$('[data-msendto]').filter(x => x.checked).map(x => x.dataset.msendto)); if (r.error) throw new Error('The emails didn\'t go. Try again in a minute'); toast(`${motPpl(r.sent)} emailed`); await reload();
  });
}
