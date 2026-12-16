// ===== Machine pre-use checks (optional; off by default) and My profile =====
// Amie switches it on per client; Amie or the client's Level 3 switch it on per person. Machines are the equipment
// register. Each machine has a page (#m/<id>) and a QR label. Checks: once per shift (or per day), pass/fail per item;
// a fail needs a note and photo and emails the machine's contacts. The database (upgrade-20) enforces all of this.

Object.assign(ICO, { qr: ICO.qr || '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/>',
  me: ICO.me || '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>', doc: ICO.doc || '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>' });
const PC = { shifts: [], checks: [], sugg: [], tab: 'machines', f: { m: '', from: '', to: '', fails: false } };
const pcOn = () => !!client()?.checks_on;
const pcStaff = () => isAdv() || canContribute();
const pcMe = () => isAdv() || (pcOn() && !!S.me?.checks_on);
const pcScript = src => typeof motScript === 'function' ? motScript(src) : new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Couldn\'t load ' + src)); document.head.appendChild(s); });
const machines = () => (DB.equip || []).filter(siteOk).sort((a, b) => a.name.localeCompare(b.name));
const hasList = e => Array.isArray(e.checklist) && e.checklist.length;
const machineUrl = id => `${(SET.portal_url || location.origin).replace(/\/$/, '')}/#m/${id}`;
const tShort = d => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dShort = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- shifts (same logic as shift_window in the database, in the browser's time, which is UK time for users) ----------
function pcWindow(siteId, at = new Date()) {
  const own = PC.shifts.filter(s => s.site_id === siteId), list = siteId && own.length ? own : PC.shifts.filter(s => !s.site_id);
  for (const s of list.slice().sort((a, b) => a.sort - b.sort || a.starts.localeCompare(b.starts))) {
    for (const back of [1, 0]) {
      const d = new Date(at); d.setDate(d.getDate() - back);
      const [sh, sm] = s.starts.split(':').map(Number), [eh, em] = s.ends.split(':').map(Number);
      const st = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sh, sm), en = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eh, em);
      if (en <= st) en.setDate(en.getDate() + 1);
      if (at >= st && at < en) return { name: s.name, start: st, end: en };
    }
  }
  const st = new Date(at.getFullYear(), at.getMonth(), at.getDate()), en = new Date(st); en.setDate(en.getDate() + 1);
  return { name: 'Today', start: st, end: en };
}
function pcState(e) {
  const mine = PC.checks.filter(c => c.equipment_id === e.id), last = mine[0], w = pcWindow(e.site_id);
  if (!hasList(e)) return ['none', 'No checklist yet', last];
  if (last?.result === 'fail') return ['over', 'Failed: check again', last];
  const cur = mine.find(c => new Date(c.checked_at) >= w.start && new Date(c.checked_at) < w.end);
  return cur ? ['ok', `Checked ${tShort(cur.checked_at)}`, cur] : ['soon', `Not checked (${w.name})`, last];
}

// ---------- loading ----------
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    PC.shifts = []; PC.checks = []; PC.sugg = [];
    if (S.client && (pcOn() || isAdv())) {
      const since = new Date(Date.now() - 730 * 864e5).toISOString();
      const [sh, ck, sg] = await Promise.all([
        sb.from('shifts').select('*').eq('client_id', S.client).order('sort'),
        pcStaff() ? sb.from('prechecks').select('*').eq('client_id', S.client).gte('checked_at', since).order('checked_at', { ascending: false }).limit(2000) : Promise.resolve({ data: [] }),
        pcStaff() ? sb.from('check_suggestions').select('*').eq('client_id', S.client).eq('status', 'new').order('created_at') : Promise.resolve({ data: [] })]);
      PC.shifts = sh.error ? [] : sh.data || []; PC.checks = ck.error ? [] : ck.data || []; PC.sugg = sg.error ? [] : sg.data || [];
    }
    if (S.client && (isAdv() || (pcOn() && canContribute()))) TOOLS.prechecks = PC_TOOL; else delete TOOLS.prechecks;
    TOOLS.myprofile = MP_TOOL;
  }; }

const PC_TOOL = { n: 'Pre-use checks', d: 'Machine checklists, QR labels, shift checks and their records.', stat: () => {
  if (!pcOn()) return ['Switched off', 'w'];
  const l = machines().filter(hasList); if (!l.length) return ['Set up a machine'];
  const st = l.map(e => pcState(e)[0]), f = st.filter(x => x === 'over').length, n = st.filter(x => x === 'soon').length;
  return f ? [`${f} failed`, 'r'] : n ? [`${n} not checked this shift`, 'w'] : ['All checked this shift']; } };
const MP_TOOL = { n: 'My profile', d: 'Your job roles and their packs, your machines, your training and the checks you have done.', stat: () => [] };
if (typeof L1_TOOLS !== 'undefined' && !L1_TOOLS.includes('myprofile')) L1_TOOLS.push('myprofile');
if (typeof TOOL_ICONS !== 'undefined') { TOOL_ICONS.prechecks = 'qr'; TOOL_ICONS.myprofile = 'me'; }
if (typeof TOOL_GROUPS !== 'undefined') {
  const d = TOOL_GROUPS.find(x => x[0] === 'Day to day'); if (d && d[1] && !d[1].includes('prechecks')) d[1].push('prechecks');
  const p = TOOL_GROUPS.find(x => x[0] === 'People and training'); if (p && p[1] && !p[1].includes('myprofile')) p[1].unshift('myprofile');
}

// ---------- the machine page: #m/<id> ----------
{ const _ro = route; route = function () {
    const m = /^#m\/([0-9a-f-]{36})/.exec(location.hash);
    if (m) { S.view = 'machine'; S.mid = m[1]; close?.(); render(); window.scrollTo(0, 0); return; }
    return _ro.apply(this, arguments);
  }; }
{ const _rd = render; render = function () {
    let sec = $('#v-machine');
    if (!sec) { $('#v-visits').insertAdjacentHTML('beforebegin', '<section id="v-machine" class="hide"></section>'); sec = $('#v-machine'); }
    if (S.view !== 'machine') { sec.classList.add('hide'); return _rd.apply(this, arguments); }
    renderNav(); ['#v-home', '#v-visits', '#v-req', '#v-tool', '#v-list'].forEach(k => $(k)?.classList.add('hide')); sec.classList.remove('hide');
    renderMachine();
  }; }

async function renderMachine(again = false) {
  const Y = $('#v-machine'); Y.innerHTML = '<div class="empty-big">Opening the machine…</div>';
  let m;
  try { m = must(await sb.rpc('machine_page', { e: S.mid })); }
  catch (e) { Y.innerHTML = `<div class="card mc"><h2>Machine not found</h2><p>This code isn't for a machine you can see. If you think it should be, ask your manager.</p><a class="btn" href="#home">Go to your home page</a></div>`; return; }
  if (isAdv() && m.client_id !== S.client) { S.client = m.client_id; await reload(); return; }
  const first = (m.me || '').split(/[\s@]/)[0], head = `<nav class="crumbs" aria-label="You are here"><a href="#home">Home</a><span aria-hidden="true">›</span><span>Machine</span></nav>
    <div class="mc-head"><span class="muted">${first ? `Hi ${esc(first)}, you're on:` : 'You\'re on:'}</span><h2>${esc(m.name)}${m.ref ? ` <small>${esc(m.ref)}</small>` : ''}</h2><p class="muted">${[m.site, m.location].filter(Boolean).map(esc).join(' · ')}</p></div>`;
  if (!m.client_on || !m.me_on) {
    Y.innerHTML = head + `<div class="card mc"><p><b>Pre-use checks aren't switched on for you.</b> Ask your manager.</p>${pcStaff() ? '<a class="btn" href="#prechecks">Open pre-use checks</a>' : ''}</div>`; return;
  }
  const L = m.last, C = m.current, failed = L?.result === 'fail', green = !failed && C?.result === 'pass', list = m.checklist || [];
  const status = failed ? `<div class="mc-st red" role="status"><b>Failed at the last check</b><span>${esc(L.who)} found a problem at ${tShort(L.at)} on ${dShort(L.at)}. Check it again before use.</span></div>`
    : green ? `<div class="mc-st green" role="status"><b>✓ Checked this shift</b><span>${esc(C.who)} at ${tShort(C.at)} (${esc(m.shift.name)})</span></div>`
    : `<div class="mc-st red" role="status"><b>Not checked this shift</b><span>${esc(m.shift.name)}. Please do the check before you use it.</span></div>`;
  const form = !list.length ? '<p class="muted">This machine has no checklist yet. Ask your manager to set one up.</p>'
    : (green && !again) ? '<button class="btn" id="mc-again">Check again</button>'
    : `<form id="mc-form" class="mc-form" novalidate><h3>Pre-use check</h3>${list.map((it, i) => `<fieldset class="mc-it" data-it="${esc(it.id)}"><legend>${i + 1}. ${esc(it.text)}</legend>
        <div class="mc-pf"><button type="button" class="pfb p" data-pf="1" aria-pressed="false">Pass</button><button type="button" class="pfb f" data-pf="0" aria-pressed="false">Fail</button></div>
        <div class="mc-fail hide"><label for="mn-${i}">What's wrong?</label><textarea id="mn-${i}" rows="2" placeholder="Describe the problem"></textarea><label for="mp-${i}">Photo</label><input id="mp-${i}" type="file" accept="image/*" capture="environment"></div></fieldset>`).join('')}
        <p class="err hide" id="mc-err" role="alert"></p><button class="btn pri wide" id="mc-save" type="submit">Save check</button></form>`;
  const docs = (m.docs || []).length ? `<div class="card"><h3>Documents for this machine</h3>${m.docs.map(d => `<button class="btn wide mc-doc" data-id="${d.id}">${ic('doc')}${esc(d.title)}</button>`).join('')}${(m.roles || []).length ? `<p class="sample" style="margin:10px 0 0">Part of the job role pack for ${m.roles.map(r => esc(r.name)).join(', ')}. <a href="#myprofile">See your packs</a></p>` : ''}</div>` : '';
  Y.innerHTML = head + `<div class="card mc">${status}${form}</div>${docs}<p class="sample"><button class="linkbtn" id="mc-sug">Suggest an item for this checklist</button></p>`;
  $('#mc-again')?.addEventListener('click', () => renderMachine(true));
  $('#mc-sug').onclick = () => dialog('Suggest a checklist item', `<p class="muted">Your manager will see it and decide whether to add it to the ${esc(m.name)} checklist.</p><label for="sg-t">Item</label><input id="sg-t" placeholder="e.g. Check the air hose for damage">`, 'Send suggestion', async () => {
    must(await sb.rpc('suggest_check_item', { e: m.id, t: $('#sg-t').value })); toast('Thanks. Your manager will look at it');
  });
  const F = $('#mc-form'); if (!F) return;
  $$('#mc-form .pfb').forEach(b => b.onclick = () => {
    const fs = b.closest('fieldset'); fs.querySelectorAll(".pfb").forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    fs.dataset.ok = b.dataset.pf; fs.querySelector('.mc-fail').classList.toggle('hide', b.dataset.pf === '1'); fs.classList.remove('miss');
  });
  F.onsubmit = async ev => {
    ev.preventDefault(); const er = $('#mc-err'), btn = $('#mc-save'); er.classList.add('hide');
    const fss = $$('#mc-form fieldset'), miss = fss.filter(f => f.dataset.ok == null); fss.forEach(f => f.classList.toggle('miss', f.dataset.ok == null));
    const bad = m => { er.textContent = m; er.classList.remove('hide'); };
    if (miss.length) return bad(`Answer every item: ${miss.length} still to do.`);
    for (const f of fss) if (f.dataset.ok === '0') {
      if (!f.querySelector('textarea').value.trim()) { f.classList.add('miss'); return bad(`Say what's wrong for: ${f.querySelector('legend').textContent}`); }
      if (!f.querySelector('input[type=file]').files[0]) { f.classList.add('miss'); return bad(`Add a photo for: ${f.querySelector('legend').textContent}`); }
    }
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const ans = [];
      for (const f of fss) {
        const a = { id: f.dataset.it, ok: f.dataset.ok === '1' };
        if (!a.ok) {
          a.note = f.querySelector('textarea').value.trim();
          const file = f.querySelector('input[type=file]').files[0], path = `${m.client_id}/${m.id}/${Date.now()}-${uid().slice(0, 8)}.${(extOf(file.name) || 'jpg').toLowerCase()}`;
          const up = await sb.storage.from('prechecks').upload(path, file, { contentType: file.type || 'image/jpeg' }); if (up.error) throw up.error;
          a.photo = path;
        }
        ans.push(a);
      }
      const id = must(await sb.rpc('submit_precheck', { e: m.id, ans }));
      const anyFail = ans.some(a => !a.ok);
      if (anyFail) notify('precheck_fail', id);
      toast(anyFail ? 'Saved. Your manager has been told about the fail' : 'Saved. Thanks for checking');
      window.scrollTo(0, 0);
      if (pcStaff()) { PC.checks.unshift({ id, equipment_id: m.id, checked_at: new Date().toISOString(), result: anyFail ? 'fail' : 'pass', user_name: m.me }); }
      renderMachine();
    } catch (x) { btn.disabled = false; btn.textContent = 'Save check'; bad(x.message || String(x)); }
  };
}
document.addEventListener('click', e => { const b = e.target.closest('.mc-doc'); if (b) { e.preventDefault(); openDoc(b.dataset.id); } });

// ---------- the tool: machines, records, suggestions, shifts ----------
{ const _rt = renderTool; renderTool = function () {
    if (S.tool === 'prechecks') return renderPC();
    if (S.tool === 'myprofile') return renderProfile();
    return _rt.apply(this, arguments);
  }; }

function renderPC() {
  const t = PC_TOOL, B = $('#tl-btns'), Y = $('#tl-body');
  $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n;
  $('#tl-desc').textContent = 'Each machine gets a QR label. Operators scan it, see whether it has been checked this shift, and do the check on their phone. A fail emails the machine\'s contacts.';
  if (!pcOn()) {
    B.innerHTML = '';
    Y.innerHTML = `<div class="empty-big"><b>Pre-use checks are switched off for ${esc(client()?.name || 'this client')}</b>${isAdv() ? 'Switch them on, then choose who uses them in Users and access. Nobody sees anything until they are switched on for them.<br><br><button class="btn pri" id="pc-on">Switch on for this client</button>' : `${esc(SET.adviser_name)} can switch them on.`}</div>`;
    $('#pc-on')?.addEventListener('click', () => pcClientSwitch(true)); return;
  }
  B.innerHTML = (pcStaff() ? '<button class="btn pri" id="pc-lab">Print labels</button>' : '') + (isAdv() ? '<button class="btn" id="pc-off">Switch off</button>' : '');
  const tabs = [['machines', 'Machines'], ['records', 'Check records'], ['sugg', `Suggestions${PC.sugg.length ? ' · ' + PC.sugg.length : ''}`], ['shifts', 'Shifts'], ['people', 'Who does checks']];
  Y.innerHTML = `<div class="chips" role="tablist">${tabs.map(([k, l]) => `<button class="chip" data-pct="${k}" aria-pressed="${PC.tab === k}">${l}</button>`).join('')}</div><div id="pc-body"></div>`;
  $$('[data-pct]').forEach(b => b.onclick = () => { PC.tab = b.dataset.pct; renderPC(); });
  $('#pc-lab')?.addEventListener('click', () => pcLabels(machines().filter(hasList).length ? machines().filter(hasList) : machines()));
  $('#pc-off')?.addEventListener('click', () => dialog('Switch off pre-use checks?', `<p>Nobody at ${esc(client()?.name || '')} will see pre-use checks or be able to scan a machine. Records are kept.</p>`, 'Switch off', () => pcClientSwitch(false)));
  ({ machines: pcMachines, records: pcRecords, sugg: pcSugg, shifts: pcShifts, people: pcPeople })[PC.tab]?.();
}
async function pcClientSwitch(on) { must(await sb.from('clients').update({ checks_on: on }).eq('id', S.client)); const c = client(); if (c) c.checks_on = on; toast(on ? 'Pre-use checks switched on. Now choose who uses them' : 'Pre-use checks switched off'); if (on) PC.tab = 'people'; await reload(); }

function pcMachines() {
  const Y = $('#pc-body'), l = machines();
  if (!l.length) { Y.innerHTML = `<div class="empty-big"><b>No machines yet</b>Machines come from the equipment register. <a href="#equipment">Add equipment</a> first.</div>`; return; }
  Y.innerHTML = `<p class="sample">Machines come from the equipment register. Tap <b>Set up</b> to write a machine's checklist, link its documents and choose who is told about a fail.</p>` + l.map(e => {
    const [k, lb, c] = pcState(e);
    return `<div class="row pcm"><b>${esc(e.name)}${e.ref ? ` <small class="muted">${esc(e.ref)}</small>` : ''}</b><span class="mt">${[siteName(e.site_id), e.location, hasList(e) ? plural(e.checklist.length, 'item') : ''].filter(Boolean).map(esc).join(' · ')}${c ? `<br>Last check: ${esc(c.user_name)}, ${dShort(c.checked_at)} ${tShort(c.checked_at)}` : ''}</span>
      <span class="rb">${k !== 'none' ? `<span class="st ${k}">${esc(lb)}</span>` : `<span class="tag">${lb}</span>`}<span class="calbtns"><button class="pill-btn" data-pcset="${e.id}">Set up</button><a class="pill-btn" href="#m/${e.id}">Open page</a><button class="pill-btn" data-pclab="${e.id}">QR label</button></span></span></div>`; }).join('');
  $$('[data-pcset]').forEach(b => b.onclick = () => pcMachineDialog(DB.equip.find(x => x.id === b.dataset.pcset)));
  $$('[data-pclab]').forEach(b => b.onclick = () => pcLabelChoice(DB.equip.find(x => x.id === b.dataset.pclab)));
}

function pcMachineDialog(e) {
  const leaders = (DB.people || []).filter(p => ['admin', 'download'].includes(p.access));
  const docs = (DB.docs || []).filter(d => !d.hidden && d.kind !== 'draft').sort((a, b) => a.title.localeCompare(b.title));
  const picked = new Set(e.doc_ids || []), roles = (DB.jobroles || []).filter(r => r.status === 'live');
  dialog(`Set up checks: ${e.name}`, `<label for="pm-l">Checklist: one item per line</label><textarea id="pm-l" rows="7" placeholder="e.g. Guards in place and undamaged">${esc((e.checklist || []).map(x => x.text).join('\n'))}</textarea>
    <p class="sample" style="margin-top:4px">Written by your team. Operators can suggest items, which you approve under Suggestions.</p>
    <label>Who is told about a fail</label>${leaders.length ? leaders.map(p => `<label class="chk"><input type="checkbox" data-pmc="${p.id}" ${(e.contacts || []).includes(p.id) ? 'checked' : ''}> ${esc(p.full_name || p.email)} <small class="muted">${p.access === 'admin' ? 'Level 3' : 'Level 2'}</small></label>`).join('') : '<p class="muted">Invite a manager or director first, in Users and access.</p>'}
    <label>Job roles that use this machine</label>${roles.length ? roles.map(r => `<label class="chk"><input type="checkbox" data-pmr="${r.id}" ${(e.job_roles || []).includes(r.id) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('') : '<p class="muted">No live job roles yet.</p>'}
    <label for="pm-q">Documents for this machine</label><input id="pm-q" placeholder="Search documents, e.g. corner cleaner, COSHH">
    <div id="pm-docs" class="pm-docs">${docs.map(d => `<label class="chk" data-t="${esc(d.title.toLowerCase())}"><input type="checkbox" data-pmd="${d.id}" ${picked.has(d.id) ? 'checked' : ''}> ${esc(d.title)}</label>`).join('')}</div>
    ${isAdv() ? `<label class="chk"><input type="checkbox" id="pm-hold" ${e.records_hold ? 'checked' : ''}> Keep this machine's records (don't delete after 2 years, e.g. after an accident)</label>` : ''}`, 'Save', async () => {
    const lines = $('#pm-l').value.split('\n').map(s => s.trim()).filter(Boolean), old = e.checklist || [];
    const checklist = lines.map(t => ({ id: old.find(o => o.text === t)?.id || uid().slice(0, 8), text: t }));
    const row = { checklist, contacts: $$('[data-pmc]').filter(x => x.checked).map(x => x.dataset.pmc), job_roles: $$('[data-pmr]').filter(x => x.checked).map(x => x.dataset.pmr), doc_ids: $$('[data-pmd]').filter(x => x.checked).map(x => x.dataset.pmd) };
    if (isAdv()) row.records_hold = $('#pm-hold').checked;
    if (checklist.length && !row.contacts.length) throw new Error('Choose at least one person to tell about a fail');
    must(await sb.from('equipment').update(row).eq('id', e.id)); Object.assign(e, row); toast('Saved'); renderPC();
  });
  const show = () => { const q = $('#pm-q').value.trim().toLowerCase(); $$('#pm-docs > label').forEach(l => l.classList.toggle('hide', !!q && !l.dataset.t.includes(q) && !l.querySelector('input').checked)); };
  $('#pm-q').oninput = show;
}

// ---------- QR labels ----------
function pcQR(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; }
function pcLabelChoice(e) {
  dialog(`QR label: ${e.name}`, `<p>The label opens <b>${esc(e.name)}</b>'s page when scanned. The code never changes, even if you rename the machine.</p><p class="muted">Label size: ${esc(client()?.label_size || '75x50').replace('x', ' × ')} mm${isAdv() ? ' (change it under Shifts)' : ''}.</p>
    <div class="calbtns"><button class="btn pri" id="ql-pdf">Download PDF label</button><button class="btn" id="ql-png">Download image (PNG)</button></div>`, 'Close', async () => {}, { noCancel: true });
  $('#ql-pdf').onclick = () => pcLabels([e]); $('#ql-png').onclick = () => pcLabelPng(e);
}
async function pcLabels(list) {
  if (!list.length) return toast('No machines to label yet');
  await pcScript('vendor/qrcode.js'); await pcScript('vendor/jspdf.umd.min.js');
  const [w, h] = (client()?.label_size || '75x50').split('x').map(Number), doc = new window.jspdf.jsPDF({ unit: 'mm', format: [w, h], orientation: w >= h ? 'landscape' : 'portrait' });
  list.forEach((e, i) => {
    if (i) doc.addPage([w, h], w >= h ? 'landscape' : 'portrait');
    const pad = 4, qs = Math.min(h - 2 * pad, w * 0.52), q = pcQR(machineUrl(e.id)), n = q.getModuleCount(), cell = qs / n;
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) doc.rect(pad + c * cell, pad + r * cell, cell + 0.02, cell + 0.02, 'F');
    const tx = pad + qs + 3, tw = w - tx - pad; let y = pad + 4;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(0, 0, 0);
    for (const line of doc.splitTextToSize(e.name, tw).slice(0, 3)) { doc.text(line, tx, y); y += 4.8; }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    if (e.ref) { doc.text(e.ref, tx, y); y += 4; }
    const sn = siteName(e.site_id); if (sn) { for (const line of doc.splitTextToSize(sn, tw).slice(0, 2)) { doc.text(line, tx, y); y += 3.8; } }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(doc.splitTextToSize('Scan before use', tw), tx, h - pad - 6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(90, 90, 90); doc.text(doc.splitTextToSize(client()?.name || '', tw).slice(0, 1), tx, h - pad - 1.5);
  });
  doc.save(`${list.length === 1 ? list[0].name : (client()?.name || 'Machine')} QR label${list.length === 1 ? '' : 's'}.pdf`.replace(/[^\w .-]+/g, ''));
}
async function pcLabelPng(e) {
  await pcScript('vendor/qrcode.js');
  const q = pcQR(machineUrl(e.id)), n = q.getModuleCount(), px = 12, qs = n * px, W = qs + 40 + 560, H = qs + 40, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect(20 + c * px, 20 + r * px, px, px);
  g.font = 'bold 44px sans-serif'; g.fillText(e.name.slice(0, 22), qs + 50, 90); g.font = '30px sans-serif'; g.fillText([e.ref, siteName(e.site_id)].filter(Boolean).join(' · ').slice(0, 34), qs + 50, 140);
  g.font = 'bold 32px sans-serif'; g.fillText('Scan before use', qs + 50, H - 40);
  cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${e.name} QR label.png`.replace(/[^\w .-]+/g, ''); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
}

// ---------- records ----------
// pack years run from the date checks were switched on for the client
function pcYears() {
  const since = client()?.checks_since; if (!since) return '';
  const out = [], s0 = new Date(since + 'T00:00:00'), now = new Date();
  for (let y = 0; y < 30; y++) { const a = new Date(s0); a.setFullYear(s0.getFullYear() + y); if (a > now) break; const z = new Date(a); z.setFullYear(a.getFullYear() + 1); z.setDate(z.getDate() - 1); out.push([iso(a), iso(z), y + 1, z < now]); }
  return `<div class="pc-years"><b>Yearly packs</b> <span class="muted">from ${dShort(since)}, when checks were switched on</span><div class="chips">${out.reverse().map(([a, z, n, done]) => `<button class="chip" data-pcy="${a}|${z}" aria-pressed="${PC.f.from === a && PC.f.to === z}">Year ${n}: ${dShort(a)} to ${dShort(z)}${done ? '' : ' (so far)'}</button>`).join('')}</div></div>`;
}
function pcFiltered() {
  const f = PC.f, from = f.from ? new Date(f.from) : null, to = f.to ? new Date(f.to + 'T23:59:59') : null, ok = new Set(machines().map(e => e.id));
  return PC.checks.filter(c => ok.has(c.equipment_id) && (!f.m || c.equipment_id === f.m) && (!from || new Date(c.checked_at) >= from) && (!to || new Date(c.checked_at) <= to) && (!f.fails || c.result === 'fail'));
}
function pcRecords() {
  const Y = $('#pc-body'), f = PC.f, rows = pcFiltered(), mn = id => DB.equip.find(e => e.id === id)?.name || 'Machine';
  Y.innerHTML = `<div class="pc-flt"><label>Machine<select id="pf-m"><option value="">All machines</option>${machines().map(e => `<option value="${e.id}" ${f.m === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
    <label>From<input type="date" id="pf-a" value="${f.from}"></label><label>To<input type="date" id="pf-b" value="${f.to}"></label><label class="chk"><input type="checkbox" id="pf-f" ${f.fails ? 'checked' : ''}> Fails only</label>
    <span class="calbtns"><button class="pill-btn" id="pf-y">Last 12 months</button><button class="btn" id="pf-pdf">Download PDF</button><button class="btn" id="pf-xl">Download spreadsheet</button></span></div>
    ${pcYears()}
    <p class="sample">${plural(rows.length, 'check')}. Records are kept for 2 years. Photos are deleted 30 days after each pack year ends, so download each yearly pack to keep.</p>
    ${rows.length ? `<div class="scroll"><table class="tbl"><tr><th>When</th><th>Machine</th><th>Shift</th><th>Checked by</th><th>Result</th></tr>${rows.slice(0, 300).map(c => `<tr class="click" data-pcc="${c.id}"><td>${dShort(c.checked_at)} ${tShort(c.checked_at)}</td><td>${esc(mn(c.equipment_id))}</td><td>${esc(c.shift_name)}</td><td>${esc(c.user_name)}</td><td><span class="st ${c.result === 'pass' ? 'ok' : 'over'}">${c.result === 'pass' ? 'Pass' : 'Fail'}</span></td></tr>`).join('')}</table></div>` : '<div class="sample">No checks match.</div>'}`;
  const set = () => { f.m = $('#pf-m').value; f.from = $('#pf-a').value; f.to = $('#pf-b').value; f.fails = $('#pf-f').checked; pcRecords(); };
  ['#pf-m', '#pf-a', '#pf-b', '#pf-f'].forEach(k => $(k).onchange = set);
  $('#pf-y').onclick = () => { const d = new Date(); f.to = iso(d); d.setFullYear(d.getFullYear() - 1); f.from = iso(d); pcRecords(); };
  $$('[data-pcy]').forEach(b => b.onclick = () => { const [a, z] = b.dataset.pcy.split('|'); f.from = a; f.to = z; f.m = ''; f.fails = false; pcRecords(); });
  $('#pf-pdf').onclick = () => pcPdf(rows); $('#pf-xl').onclick = () => pcXlsx(rows);
  $$('[data-pcc]').forEach(r => r.onclick = () => pcCheckView(PC.checks.find(c => c.id === r.dataset.pcc)));
}
async function pcPhoto(path) { const { data, error } = await sb.storage.from('prechecks').createSignedUrl(path, 600); if (error) throw error; return data.signedUrl; }
async function pcCheckView(c) {
  const e = DB.equip.find(x => x.id === c.equipment_id);
  dialog(`${e?.name || 'Machine'}: ${c.result === 'pass' ? 'passed' : 'failed'}`, `<p><b>${esc(c.user_name)}</b>, ${dShort(c.checked_at)} at ${tShort(c.checked_at)} (${esc(c.shift_name)})</p>
    <ol class="pc-ans">${(c.answers || []).map(a => `<li><span class="st ${a.ok ? 'ok' : 'over'}">${a.ok ? 'Pass' : 'Fail'}</span> ${esc(a.text)}${a.note ? `<br><small>${esc(a.note)}</small>` : ''}${a.photo ? (c.photos_purged ? '<br><small class="muted">Photo deleted after 12 months</small>' : `<br><img class="pc-ph" data-ph="${esc(a.photo)}" alt="Photo of the fail">`) : ''}</li>`).join('')}</ol>`, 'Close', async () => {}, { noCancel: true });
  for (const im of $$('[data-ph]')) { try { im.src = await pcPhoto(im.dataset.ph); } catch (_) { im.replaceWith(document.createTextNode('Photo unavailable')); } }
}
async function pcPdf(rows) {
  if (!rows.length) return toast('No checks to download');
  await pcScript('vendor/jspdf.umd.min.js'); await pcScript('vendor/jspdf.plugin.autotable.min.js');
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), mn = id => DB.equip.find(e => e.id === id)?.name || 'Machine', f = PC.f;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text('Machine pre-use check records', 14, 18);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(`${client()?.name || ''}${S.site !== 'all' ? ' · ' + siteName(S.site) : ''}`, 14, 25);
  doc.text(`${f.from || f.to ? `${f.from ? dShort(f.from) : 'Start'} to ${f.to ? dShort(f.to) : 'today'}` : 'All records held'}${f.m ? ' · ' + mn(f.m) : ''}${f.fails ? ' · fails only' : ''} · ${plural(rows.length, 'check')} · printed ${dShort(new Date())}`, 14, 31);
  doc.autoTable({ startY: 36, head: [['Date', 'Time', 'Machine', 'Shift', 'Checked by', 'Result', 'Failed items']], styles: { fontSize: 8.5 }, headStyles: { fillColor: [31, 111, 178] },
    body: rows.map(c => [dShort(c.checked_at), tShort(c.checked_at), mn(c.equipment_id), c.shift_name, c.user_name, c.result === 'pass' ? 'Pass' : 'Fail', (c.answers || []).filter(a => !a.ok).map(a => `${a.text}: ${a.note || ''}`).join('\n')]),
    didParseCell: d => { if (d.section === 'body' && d.column.index === 5) d.cell.styles.textColor = d.cell.raw === 'Fail' ? [180, 35, 24] : [30, 120, 60]; } });
  const fails = rows.filter(c => c.result === 'fail' && !c.photos_purged).slice(0, 40);
  if (fails.length) {
    doc.addPage(); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Fails in detail', 14, 18); let y = 26;
    for (const c of fails) for (const a of (c.answers || []).filter(a => !a.ok)) {
      if (y > 230) { doc.addPage(); y = 18; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(`${mn(c.equipment_id)}: ${a.text}`, 14, y); y += 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(doc.splitTextToSize(`${c.user_name}, ${dShort(c.checked_at)} ${tShort(c.checked_at)}. ${a.note || ''}`, 180), 14, y); y += 6;
      if (a.photo) { try { const b = await (await fetch(await pcPhoto(a.photo))).blob(), url = await pcJpeg(b); doc.addImage(url.d, 'JPEG', 14, y, 60, 60 * url.h / url.w); y += 60 * url.h / url.w + 6; } catch (_) { y += 2; } }
      y += 3;
    }
  }
  doc.save(`Pre-use checks ${client()?.name || ''} ${iso(todayD())}.pdf`.replace(/[^\w .-]+/g, ''));
}
function pcJpeg(blob) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => { const s = Math.min(1, 900 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * s; c.height = i.height * s; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ok({ d: c.toDataURL('image/jpeg', 0.8), w: c.width, h: c.height }); URL.revokeObjectURL(i.src); }; i.onerror = no; i.src = URL.createObjectURL(blob); }); }
async function pcXlsx(rows) {
  if (!rows.length) return toast('No checks to download');
  await pcScript('vendor/xlsx.full.min.js');
  const mn = id => DB.equip.find(e => e.id === id), wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Date', 'Time', 'Machine', 'Reference', 'Site', 'Shift', 'Checked by', 'Result', 'Failed items'], ...rows.map(c => [dShort(c.checked_at), tShort(c.checked_at), mn(c.equipment_id)?.name || '', mn(c.equipment_id)?.ref || '', siteName(c.site_id), c.shift_name, c.user_name, c.result === 'pass' ? 'Pass' : 'Fail', (c.answers || []).filter(a => !a.ok).map(a => a.text).join('; ')])]), 'Checks');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Date', 'Time', 'Machine', 'Checked by', 'Item', 'Result', 'Note'], ...rows.flatMap(c => (c.answers || []).map(a => [dShort(c.checked_at), tShort(c.checked_at), mn(c.equipment_id)?.name || '', c.user_name, a.text, a.ok ? 'Pass' : 'Fail', a.note || '']))]), 'Answers');
  XLSX.writeFile(wb, `Pre-use checks ${client()?.name || ''} ${iso(todayD())}.xlsx`.replace(/[^\w .-]+/g, ''));
}

// ---------- suggestions ----------
function pcSugg() {
  const Y = $('#pc-body'), mn = id => DB.equip.find(e => e.id === id)?.name || 'Machine';
  Y.innerHTML = PC.sugg.length ? PC.sugg.map(s => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><b>${esc(s.text)}</b><span class="calbtns"><button class="pill-btn" data-sga="${s.id}">Add to checklist</button><button class="pill-btn" data-sgd="${s.id}">Decline</button></span><span class="mt" style="grid-column:1/3">${esc(mn(s.equipment_id))} · suggested by ${esc(s.by_name || 'someone')} on ${dShort(s.created_at)}</span></div>`).join('')
    : '<div class="empty-big"><b>No suggestions waiting</b>When an operator suggests a checklist item from a machine page, it appears here for you to add or decline.</div>';
  const act = async (id, add) => {
    const s = PC.sugg.find(x => x.id === id), e = DB.equip.find(x => x.id === s.equipment_id);
    if (add && e) { const cl = [...(e.checklist || []), { id: uid().slice(0, 8), text: s.text }]; must(await sb.from('equipment').update({ checklist: cl }).eq('id', e.id)); e.checklist = cl; }
    must(await sb.from('check_suggestions').update({ status: add ? 'added' : 'declined' }).eq('id', id)); PC.sugg = PC.sugg.filter(x => x.id !== id);
    toast(add ? 'Added to the checklist' : 'Declined'); renderPC();
  };
  $$('[data-sga]').forEach(b => b.onclick = () => act(b.dataset.sga, true).catch(fail)); $$('[data-sgd]').forEach(b => b.onclick = () => act(b.dataset.sgd, false).catch(fail));
}

// ---------- shifts (and label size) ----------
function pcShifts() {
  const Y = $('#pc-body'), grp = [[null, 'Whole business'], ...DB.sites.map(s => [s.id, s.name])];
  Y.innerHTML = `<p class="sample">With no shifts, each machine is checked once a day. Add shifts to check once per shift. A site with its own shifts uses those instead of the whole-business ones. Night shifts can run past midnight.</p>
    ${grp.map(([sid, nm]) => { const l = PC.shifts.filter(s => (s.site_id || null) === sid); if (sid && !l.length) return ''; return `<h4>${esc(nm)}</h4>${l.length ? l.map(s => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><b>${esc(s.name)}</b><span class="calbtns"><button class="pill-btn" data-she="${s.id}">Edit</button><button class="pill-btn" data-shd="${s.id}">Remove</button></span><span class="mt">${s.starts.slice(0, 5)} to ${s.ends.slice(0, 5)}${s.ends <= s.starts ? ' (next day)' : ''}</span></div>`).join('') : '<p class="muted">No shifts: once a day.</p>'}`; }).join('')}
    <button class="btn" id="sh-add">Add a shift</button>
    ${isAdv() ? `<h4 style="margin-top:24px">QR label size</h4><div class="two" style="max-width:360px"><div><label for="ls-w">Width (mm)</label><input id="ls-w" type="number" min="25" max="200" value="${(client()?.label_size || '75x50').split('x')[0]}"></div><div><label for="ls-h">Height (mm)</label><input id="ls-h" type="number" min="20" max="200" value="${(client()?.label_size || '75x50').split('x')[1]}"></div></div><button class="btn" id="ls-save">Save label size</button>` : ''}`;
  $('#sh-add').onclick = () => pcShiftDialog();
  $$('[data-she]').forEach(b => b.onclick = () => pcShiftDialog(PC.shifts.find(s => s.id === b.dataset.she)));
  $$('[data-shd]').forEach(b => b.onclick = async () => { try { must(await sb.from('shifts').delete().eq('id', b.dataset.shd)); PC.shifts = PC.shifts.filter(s => s.id !== b.dataset.shd); toast('Shift removed'); renderPC(); } catch (e) { fail(e); } });
  $('#ls-save')?.addEventListener('click', async () => { try { const v = `${Math.round(+$('#ls-w').value)}x${Math.round(+$('#ls-h').value)}`; if (!/^\d{2,3}x\d{2,3}$/.test(v)) throw new Error('Enter a width and height in mm'); must(await sb.from('clients').update({ label_size: v }).eq('id', S.client)); client().label_size = v; toast('Label size saved'); } catch (e) { fail(e); } });
}
function pcShiftDialog(s = {}) {
  dialog(s.id ? 'Edit shift' : 'Add a shift', `<label for="sf-n">Name</label><input id="sf-n" value="${esc(s.name || '')}" placeholder="e.g. Days, Nights">
    <div class="two"><div><label for="sf-a">Starts</label><input id="sf-a" type="time" value="${(s.starts || '06:00').slice(0, 5)}"></div><div><label for="sf-b">Ends</label><input id="sf-b" type="time" value="${(s.ends || '18:00').slice(0, 5)}"></div></div>
    <label for="sf-s">Applies to</label><select id="sf-s"><option value="">Whole business</option>${DB.sites.map(x => `<option value="${x.id}" ${s.site_id === x.id ? 'selected' : ''}>${esc(x.name)} only</option>`).join('')}</select>`, 'Save', async () => {
    const row = { client_id: S.client, name: $('#sf-n').value.trim(), starts: $('#sf-a').value, ends: $('#sf-b').value, site_id: $('#sf-s').value || null, sort: s.sort ?? PC.shifts.length };
    if (!row.name) throw new Error('Name the shift'); if (!row.starts || !row.ends) throw new Error('Add a start and end time'); if (row.starts === row.ends) throw new Error('The shift needs a different start and end time');
    const saved = s.id ? must(await sb.from('shifts').update(row).eq('id', s.id).select().single()) : must(await sb.from('shifts').insert(row).select().single());
    PC.shifts = [...PC.shifts.filter(x => x.id !== saved.id), saved]; toast('Shift saved'); renderPC();
  });
}

// ---------- who does checks (Amie and Level 3 switch it per person) ----------
function pcPeople() {
  const Y = $('#pc-body'), can = isAdv() || canManage(), lv = { admin: 'Level 3', download: 'Level 2', view: 'View only', level1: 'Level 1' };
  Y.innerHTML = `<p class="sample">Only people switched on here see pre-use checks and can check a machine. ${can ? '' : 'Ask a director to change who is switched on.'}</p>` + ((DB.people || []).length ? (DB.people || []).map(p => `<label class="row chk pcp"><span><b>${esc(p.full_name || p.email)}</b><br><small class="muted">${esc(lv[p.access] || '')}${p.job_title ? ' · ' + esc(p.job_title) : ''}</small></span><input type="checkbox" data-pcu="${p.id}" ${p.checks_on ? 'checked' : ''} ${can ? '' : 'disabled'} aria-label="Pre-use checks for ${esc(p.full_name || p.email)}"></label>`).join('') : '<div class="sample">No users yet. Invite people in Users and access.</div>');
  $$('[data-pcu]').forEach(b => b.onchange = async () => {
    try { must(await sb.rpc('set_checks_for', { u: b.dataset.pcu, on_: b.checked })); const p = DB.people.find(x => x.id === b.dataset.pcu); if (p) p.checks_on = b.checked; if (p?.id === S.me.id) S.me.checks_on = b.checked; toast(b.checked ? 'Switched on' : 'Switched off'); }
    catch (e) { b.checked = !b.checked; fail(e); }
  });
}

// ---------- My profile (everyone) ----------
async function renderProfile() {
  const B = $('#tl-btns'), Y = $('#tl-body'); B.innerHTML = '';
  $('#tl-crumb').textContent = 'My profile'; $('#tl-title').textContent = 'My profile'; $('#tl-desc').textContent = MP_TOOL.d;
  Y.innerHTML = '<div class="empty-big">Loading…</div>';
  let p; try { p = must(await sb.rpc('my_profile')); } catch (e) { Y.innerHTML = `<div class="empty-big"><b>Couldn't load your profile</b>${esc(e.message || '')}</div>`; return; }
  let tr = []; try { tr = S.me.role === 'client' ? must(await sb.rpc('my_training', { c: S.client })) || [] : []; } catch (_) {}
  const lv = { admin: 'Level 3 (director)', download: 'Level 2 (manager)', view: 'View only', level1: 'Level 1' };
  Y.innerHTML = `<div class="card"><h3>${esc(p.name || p.email)}</h3><p class="muted" style="margin:0">${esc(p.email)}${p.access ? ' · ' + esc(lv[p.access] || p.access) : ''}${p.checks_on ? ' · Pre-use checks on' : ''}</p></div>
    <div class="card"><h3>My job roles</h3>${p.roles.length ? p.roles.map(r => `<details class="mp-role"><summary><b>${esc(r.name)}</b> <span class="muted">${plural(r.docs.length, 'document')}</span></summary>${r.description ? `<p class="muted">${esc(r.description)}</p>` : ''}${r.docs.map(d => `<button class="btn wide mc-doc" data-id="${d.id}">${ic('doc')}${esc(d.title)}</button>`).join('') || '<p class="muted">No documents in this pack yet.</p>'}</details>`).join('') : '<p class="muted">No job role yet. Your manager adds it on the training matrix.</p>'}</div>
    <div class="card"><h3>My machines</h3>${p.machines.length ? p.machines.map(m => `<a class="btn wide" href="#m/${m.id}">${esc(m.name)}${m.ref ? ` <small class="muted">${esc(m.ref)}</small>` : ''}</a>`).join('') : '<p class="muted">No machines linked to your job role.</p>'}</div>
    ${S.me.role === 'client' ? `<div class="card"><h3>My training</h3>${tr.length ? tr.map(t => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><b>${esc(t.course)}</b><span class="muted">${t.expires_on ? 'Runs out ' + fmtS(t.expires_on) : t.completed_on ? 'Done ' + fmtS(t.completed_on) : ''}</span></div>`).join('') : '<p class="muted">No training records yet.</p>'}${TOOLS.mytraining ? '<a class="btn" href="#mytraining" style="margin-top:10px">Add training I\'ve done</a>' : ''}</div>` : ''}
    ${p.checks.length ? `<div class="card"><h3>My recent checks</h3>${p.checks.map(c => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><b>${esc(c.machine)}</b><span class="st ${c.result === 'pass' ? 'ok' : 'over'}">${c.result === 'pass' ? 'Pass' : 'Fail'}</span><span class="mt" style="grid-column:1/3">${dShort(c.at)} ${tShort(c.at)}</span></div>`).join('')}</div>` : ''}`;
}
// "My profile" in Your account
{ const b0 = $('#me-btn'); if (b0) { const _h = b0.onclick; b0.onclick = function () { _h?.apply(this, arguments); const pw = $('#me-pw'); if (pw && !$('#me-prof')) { pw.insertAdjacentHTML('beforebegin', '<a class="btn" id="me-prof" href="#myprofile" style="margin:4px 8px 12px 0">My profile</a>'); $('#me-prof').onclick = () => close?.(); } }; } }
