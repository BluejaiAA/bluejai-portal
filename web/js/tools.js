// ===== Tools: actions, read and sign, training, key dates, accidents, COSHH, contractors, inspection pack =====
const actSt = a => a.status === 'done' ? ['ok', 'Done'] : a.due_on && days(a.due_on) < 0 ? ['over', 'Overdue'] : a.status === 'progress' ? ['soon', 'In progress'] : ['new', 'Open'];
const trSt = r => !r ? ['na', '–'] : !r.expires_on ? ['ok', 'Done'] : days(r.expires_on) < 0 ? ['over', 'Expired'] : days(r.expires_on) <= 60 ? ['soon', 'Due soon'] : ['ok', 'In date'];
const people = () => DB.staff.filter(s => s.active && siteOk(s));
const siteSelect = (id, val) => DB.sites.length > 1 ? `<label for="${id}">Site</label><select id="${id}"><option value="">All sites</option>${DB.sites.map(s => `<option value="${s.id}" ${val === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : '';
const siteVal = id => { const e = $('#' + id); return e && e.value ? e.value : null; };
const defSite = () => S.site === 'all' ? null : S.site;

function score() {
  const parts = [];
  const ds = mine().filter(d => d.folder_id !== 'up' && d.kind !== 'draft');
  if (ds.length) parts.push(['Documents in date', ds.filter(d => status(d)[0] !== 'over').length / ds.length, '#all']);
  const ac = DB.actions.filter(siteOk); if (ac.length) parts.push(['Actions on time', ac.filter(a => a.status === 'done' || !a.due_on || days(a.due_on) >= 0).length / ac.length, '#actions']);
  const tr = DB.training.filter(r => r.expires_on); if (tr.length) parts.push(['Training in date', tr.filter(r => days(r.expires_on) >= 0).length / tr.length, '#training']);
  const kd = DB.dates.filter(siteOk); if (kd.length) parts.push(['Key dates in date', kd.filter(d => days(d.due_on) >= 0).length / kd.length, '#dates']);
  const sp = DB.signpeople; if (sp.length) parts.push(['Read and signed', sp.filter(p => p.signed_at).length / sp.length, '#signoff']);
  return { pct: parts.length ? Math.round(parts.reduce((a, p) => a + p[1], 0) / parts.length * 100) : 100, parts };
}
function scoreDialog() {
  const s = score();
  dialog(`Compliance score: ${s.pct}%`, `<p class="muted" style="margin:0 0 8px">Worked out from the things an inspector or insurer looks at. Tap one to see the detail.</p>${s.parts.map(p => `<a class="pk" href="${p[2]}" style="color:inherit;text-decoration:none" data-close="1"><span></span><span>${p[0]}<div class="bar2"><i style="width:${Math.round(p[1] * 100)}%"></i></div></span><b>${Math.round(p[1] * 100)}%</b></a>`).join('') || '<p>Add documents and records to see your score.</p>'}`, 'Close', () => {}, { noCancel: true });
}

const TOOLS = {
  actions: { n: 'Action tracker', d: 'Every action from risk assessments, the fire risk assessment, inspections and visits, with who owns it and when it is due.', stat: () => { const o = DB.actions.filter(a => a.status !== 'done' && siteOk(a)), ov = o.filter(a => a.due_on && days(a.due_on) < 0).length; return ov ? [`${ov} overdue · ${o.length} open`, 'r'] : [o.length ? `${o.length} open` : 'Nothing open']; } },
  signoff: { n: 'Read and sign', d: 'Send a document to staff. Each person confirms on their phone that they have read and understood it, and the record is kept.', stat: () => { const w = DB.signpeople.filter(p => !p.signed_at).length; return w ? [`${w} signatures to collect`, 'w'] : ['All signed']; } },
  training: { n: 'Training matrix', d: 'Who has done which training and when it runs out. Expired and soon-to-expire training is highlighted.', stat: () => { const ex = DB.training.filter(r => r.expires_on && days(r.expires_on) < 0).length, so = DB.training.filter(r => r.expires_on && days(r.expires_on) >= 0 && days(r.expires_on) <= 60).length; return ex ? [`${ex} expired · ${so} due soon`, 'r'] : so ? [`${so} due soon`, 'w'] : [DB.staff.length ? 'All in date' : 'Add your team']; } },
  dates: { n: 'Key dates and reminders', d: 'Statutory inspections, servicing and renewals. If reminder emails are switched on, they are included in the weekly or monthly summary.', stat: () => { const l = DB.dates.filter(siteOk), ov = l.filter(d => days(d.due_on) < 0).length, so = l.filter(d => days(d.due_on) >= 0 && days(d.due_on) <= 60).length; return ov ? [`${ov} overdue · ${so} in 60 days`, 'r'] : so ? [`${so} in the next 60 days`, 'w'] : [l.length ? 'Nothing due soon' : 'Add your dates']; } },
  accidents: { n: 'Accidents and near misses', d: `Report an accident, near miss or dangerous occurrence from any phone. ${SET.adviser_name || 'Amie'} is told straight away and possible RIDDOR cases are flagged.`, stat: () => { const y = DB.incidents.filter(i => parse(i.occurred_on)?.getFullYear() === new Date().getFullYear()).length; return [`${y} ${y === 1 ? 'report' : 'reports'} this year`]; } },
  coshh: { n: 'COSHH register', d: 'Every hazardous product used on site, its main hazards and the controls, linked to its assessment and safety data sheet.', stat: () => { const n = DB.coshh.filter(siteOk).length; return [n ? `${n} ${n === 1 ? 'product' : 'products'}` : 'Add your products']; } },
  contractors: { n: 'Contractors', d: 'Contractor paperwork checked before they start, and a record of who is on site.', stat: () => { const l = DB.contractors.filter(siteOk), on = l.filter(c => c.on_site).length, bad = l.filter(c => !c.rams_ok || !c.insurance_expires || days(c.insurance_expires) < 0).length; return !l.length ? ['Add your contractors'] : bad ? [`${bad} missing paperwork`, 'r'] : [`${on} on site now`]; } },
  pack: { n: 'Inspection pack', d: 'Everything an HSE inspector or insurer usually asks to see, gathered into one download.', stat: () => ['Ready to download'] }
};

function renderTool() {
  const k = S.tool, t = TOOLS[k], adm = isAdv(), man = canManage(), con = canContribute();
  $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
  const B = $('#tl-btns'), Y = $('#tl-body'); B.innerHTML = '';
  const btn = (id, label, pri = true) => `<button class="btn ${pri ? 'pri' : ''}" id="${id}">${label}</button>`;

  if (k === 'actions') {
    if (man) B.innerHTML = btn('t-add', 'Add an action');
    const f = { open: a => a.status !== 'done', over: a => a.status !== 'done' && a.due_on && days(a.due_on) < 0, done: a => a.status === 'done', all: () => true };
    const base = DB.actions.filter(siteOk), list = base.filter(f[S.af]).sort((a, b) => (a.due_on || '9') < (b.due_on || '9') ? -1 : 1);
    Y.innerHTML = `<div class="chips">${[['open', 'Open'], ['over', 'Overdue'], ['done', 'Done'], ['all', 'All']].map(([kk, l]) => `<button class="chip" data-af="${kk}" aria-pressed="${S.af === kk}">${l} · ${base.filter(f[kk]).length}</button>`).join('')}</div>`
      + (list.map(a => { const [s, l] = actSt(a); const pr = a.priority && a.status !== 'done' && ['High', 'Critical'].includes(a.priority) ? `<span class="st ${a.priority === 'Critical' ? 'over' : 'soon'}">${esc(a.priority)}</span>` : ''; return `<div class="row"><b>${esc(a.title)}</b><span class="mt">${a.owner ? esc(a.owner) : '<em class="unalloc">No one responsible yet</em>'}${a.due_on ? ' · Due ' + fmtS(a.due_on) : ''}${a.source ? ' · From: ' + esc(a.source) : ''}</span><span class="rb">${pr}<span class="st ${s}">${l}</span>${a.status !== 'done' && con ? `<button class="btn" data-adone="${a.id}">Mark done</button>` : ''}${man ? `<button class="btn" data-aedit="${a.id}">Edit</button>` : ''}</span></div>`; }).join('') || '<div class="empty">Nothing here.</div>');
    if (man) $('#t-add').onclick = () => actionDialog();
  }

  if (k === 'signoff') {
    if (man) B.innerHTML = btn('t-send', 'Send for sign-off');
    const mineToSign = DB.signpeople.filter(p => p.user_id === S.me.id && !p.signed_at);
    Y.innerHTML = DB.signoffs.length ? DB.signoffs.map(s => { const ps = DB.signpeople.filter(p => p.signoff_id === s.id), n = ps.filter(p => p.signed_at).length, tot = ps.length || 1, pc = Math.round(n / tot * 100), mineP = mineToSign.find(p => p.signoff_id === s.id);
      return `<div class="card" style="margin-bottom:12px"><div class="ch"><h3 style="margin:0">${esc(s.documents?.title || 'Document')}</h3><span class="st ${n === ps.length ? 'ok' : 'soon'}">${n} of ${ps.length} signed</span></div><p class="sample" style="margin:4px 0 0">Sent ${fmt(new Date(s.sent_at))}</p><div class="bar2"><i style="width:${pc}%"></i></div><div class="names">${ps.map(p => `<span class="nm2 ${p.signed_at ? 'ok' : ''}" ${man && !p.signed_at ? `data-paper="${p.id}" role="button" tabindex="0" title="Record a paper signature"` : ''}>${p.signed_at ? '✓ ' : ''}${esc(p.name)}</span>`).join('')}</div><div class="calbtns" style="margin-top:12px"><button class="btn" data-id="${s.document_id}">Open document</button>${mineP ? `<button class="btn pri" data-signme="${mineP.id}">I have read and understood this</button>` : ''}${man && n < ps.length ? `<button class="btn" data-chase="${s.id}">Email the ${ps.length - n} who haven't signed</button>` : ''}</div>${man ? '<p class="sample" style="margin:8px 0 0">Signed on paper? Tap a name to record it.</p>' : ''}</div>`; }).join('') : '<div class="empty-big"><b>Nothing sent yet</b>Send a risk assessment or procedure to your team to read and sign.</div>';
    if (man) $('#t-send').onclick = () => signoffDialog();
  }

  if (k === 'training') {
    if (man) B.innerHTML = btn('t-person', 'Add a person', false) + btn('t-tr', 'Add a training record');
    const ps = people(), cs = DB.courses;
    const recs = DB.training, rec = (p, c) => recs.find(r => r.staff_id === p && r.course_id === c);
    const ex = recs.filter(r => r.expires_on && days(r.expires_on) < 0).length, so = recs.filter(r => r.expires_on && days(r.expires_on) >= 0 && days(r.expires_on) <= 60).length;
    Y.innerHTML = ps.length ? `<div class="stats"><div class="stat"><b>${recs.length - ex - so}</b><span>In date</span></div><div class="stat"><b>${so}</b><span>Due in 60 days</span></div><div class="stat"><b>${ex}</b><span>Expired</span></div></div><div class="scroll"><table class="mx"><tr><th>Person</th>${cs.map(c => `<th>${esc(c.name)}</th>`).join('')}</tr>${ps.map(p => `<tr><td>${man ? `<button class="pill-btn" data-person="${p.id}">${esc(p.name)}</button>` : esc(p.name)}<br><small class="muted" style="font-weight:500">${esc(p.job_role || '')}</small></td>${cs.map(c => { const r = rec(p.id, c.id), [s, l] = trSt(r); const txt = !r ? '–' : !r.expires_on ? 'Done' : parse(r.expires_on).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }); return `<td>${man ? `<button class="cl ${s}" style="border:0;cursor:pointer;font:inherit;font-weight:700" data-cell="${p.id}|${c.id}" aria-label="${esc(p.name)}, ${esc(c.name)}: ${l}">${txt}</button>` : `<span class="cl ${s}">${txt}</span>`}</td>`; }).join('')}</tr>`).join('')}</table></div><p class="sample">Dates show when each course or test runs out. ${man ? 'Tap a cell to update it.' : ''}</p>` : `<div class="empty-big"><b>No one added yet</b>${man ? 'Add the people at your business to start your training matrix.' : 'Your manager can add your team here.'}</div>`;
    if (man) { $('#t-person').onclick = () => personDialog(); $('#t-tr').onclick = () => trainingDialog(); }
  }

  if (k === 'dates') {
    if (man) B.innerHTML = btn('t-kd', 'Add a date');
    const l = DB.dates.filter(siteOk).sort((a, b) => a.due_on < b.due_on ? -1 : 1);
    Y.innerHTML = l.length ? l.map(d => { const n = days(d.due_on), p = parse(d.due_on); return `<div class="row" style="grid-template-columns:auto minmax(0,1fr) auto"><div class="dtile" style="width:62px;border-radius:14px;padding:6px 0 8px;grid-row:1/3"><small>${p.toLocaleDateString('en-GB', { month: 'short' })}</small><b style="font-size:24px">${p.getDate()}</b><small>${p.getFullYear()}</small></div><b>${esc(d.title)}</b><span class="mt" style="grid-column:2">${esc(d.category || '')}${d.site_id && DB.sites.length > 1 ? ' · ' + esc(siteName(d.site_id)) : ''} · <span class="st ${n < 0 ? 'over' : n <= 60 ? 'soon' : 'ok'}" style="padding:2px 8px">${n < 0 ? Math.abs(n) + ' days overdue' : n === 0 ? 'Today' : 'In ' + n + ' days'}</span>${man ? ` <button class="pill-btn" data-kdedit="${d.id}">Edit</button>` : ''}</span><label class="sw" style="grid-row:1/3;grid-column:3" title="Email reminders"><input type="checkbox" data-rem="${d.id}" ${d.reminders ? 'checked' : ''} ${man ? '' : 'disabled'} aria-label="Email reminders for ${esc(d.title)}"><span></span></label></div>`; }).join('') + '<p class="sample">Switch on to email reminders 30 days and 7 days before, and on the day.</p>' : `<div class="empty-big"><b>No dates yet</b>${man ? 'Add inspections, servicing and renewals to get reminders.' : ''}</div>`;
    if (man) $('#t-kd').onclick = () => dateDialog();
  }

  if (k === 'accidents') {
    if (con) B.innerHTML = btn('t-rep', 'Report an accident or near miss');
    const l = DB.incidents.filter(siteOk), lt = l.filter(i => i.incident_type === 'Lost time' || i.riddor), yr = l.filter(i => parse(i.occurred_on).getFullYear() === new Date().getFullYear());
    const since = lt.length ? Math.max(0, -Math.max(...lt.map(i => days(i.occurred_on)))) : null;
    Y.innerHTML = `<div class="stats"><div class="stat"><b>${since === null ? '–' : since}</b><span>Days since a lost-time injury</span></div><div class="stat"><b>${yr.length}</b><span>Reports this year</span></div><div class="stat"><b>${yr.filter(i => i.incident_type === 'Near miss').length}</b><span>Near misses reported. Reporting these is a good sign.</span></div></div>`
      + (l.map(i => `<div class="row"><b>${i.ref ? `<span class="ref">${esc(i.ref)}</span> ` : ''}${esc(i.incident_type)}${i.location ? ' · ' + esc(i.location) : ''}</b><span class="mt">${fmtS(i.occurred_on)} · ${esc(i.description)}</span><span class="rb">${i.severity ? `<span class="st ${i.severity === 'High' ? 'over' : i.severity === 'Medium' ? 'soon' : 'ok'}">${esc(i.severity)}</span>` : ''}${i.riddor ? '<span class="st over">RIDDOR</span>' : ''}<span class="st ${i.status === 'Closed' ? 'ok' : i.status === 'Reported' ? 'new' : 'soon'}">${esc(i.status)}</span>${man ? `<button class="btn" data-incst="${i.id}">Update</button>` : ''}</span></div>`).join('') || '<div class="empty">No reports yet.</div>');
    if (con) $('#t-rep').onclick = () => incidentDialog();
  }

  if (k === 'coshh') {
    if (man) B.innerHTML = btn('t-co', 'Add a product');
    Y.innerHTML = `<label class="gs-in" style="margin-bottom:14px;max-width:420px">${ic('all', 18)}<input id="co-q" placeholder="Search products" aria-label="Search COSHH products"></label><div id="co-l"></div>`;
    const draw = () => { const q = ($('#co-q').value || '').toLowerCase(); $('#co-l').innerHTML = DB.coshh.filter(siteOk).filter(c => [c.product, c.used_for, c.controls, (c.hazards || []).join(' ')].join(' ').toLowerCase().includes(q)).map(c => `<div class="row"><b>${esc(c.product)}</b><span class="mt">${esc(c.used_for || '')}${c.controls ? ' · Controls: ' + esc(c.controls) : ''}<br>${(c.hazards || []).map(x => `<span class="htag ${/flammable/i.test(x) ? 'f' : ''}">${esc(x)}</span>`).join('')}</span><span class="rb">${c.sds_document_id ? `<button class="btn" data-id="${c.sds_document_id}">Safety data sheet</button>` : ''}${c.assessment_ref ? `<span class="tag">${esc(c.assessment_ref)}</span>` : ''}${man ? `<button class="btn" data-coedit="${c.id}">Edit</button>` : ''}</span></div>`).join('') || '<div class="empty">No products yet.</div>'; };
    draw(); $('#co-q').oninput = draw;
    if (man) $('#t-co').onclick = () => coshhDialog();
  }

  if (k === 'contractors') {
    if (man) B.innerHTML = btn('t-con', 'Add a contractor');
    const l = DB.contractors.filter(siteOk), ok = c => c.rams_ok && c.insurance_expires && days(c.insurance_expires) >= 0 && c.inducted;
    Y.innerHTML = `<div class="stats"><div class="stat"><b>${l.filter(c => c.on_site).length}</b><span>On site now</span></div><div class="stat"><b>${l.filter(ok).length}</b><span>Approved to work</span></div><div class="stat"><b>${l.filter(c => !ok(c)).length}</b><span>Missing paperwork</span></div></div>`
      + (l.map(c => { const tick = (on, y, n) => `<span class="htag" style="${on ? 'background:var(--blue2);color:var(--ok)' : ''}">${on ? '✓ ' + y : '✗ ' + n}</span>`; const ins = c.insurance_expires && days(c.insurance_expires) >= 0;
        return `<div class="row"><b>${esc(c.name)}${c.on_site ? ' <span class="st new" style="vertical-align:2px">On site</span>' : ''}</b><span class="mt">${esc(c.work || '')}<br>${tick(c.rams_ok, 'RAMS', 'No RAMS')}${tick(ins, 'Insured to ' + fmtS(c.insurance_expires), c.insurance_expires ? 'Insurance expired' : 'No insurance')}${tick(c.inducted, 'Inducted', 'Not inducted')}</span><span class="rb">${con ? (c.on_site ? `<button class="btn" data-cout="${c.id}">Sign out</button>` : ok(c) ? `<button class="btn pri" data-cin="${c.id}">Sign in</button>` : c.email ? `<button class="btn" data-cask="${c.id}">Request paperwork</button>` : '') : ''}${man ? `<button class="btn" data-conedit="${c.id}">Edit</button>` : ''}</span></div>`; }).join('') || '<div class="empty">No contractors yet.</div>');
    if (man) $('#t-con').onclick = () => contractorDialog();
  }

  if (k === 'pack') {
    const keys = ['statement of intent', 'organisation', 'fire risk assessment', 'risk assessment', 'lift', 'lev', 'compressor', 'eicr', 'electrical installation', 'asbestos', 'legionella', 'health surveillance', 'first aid needs', 'work equipment register', 'visit report'];
    const items = mine().filter(d => d.folder_id !== 'up' && d.kind !== 'draft' && d.storage_path).filter(d => keys.some(q => d.title.toLowerCase().includes(q)) || ['pol', 'fra', 'bld', 'eqp'].includes(d.folder_id));
    const ov = items.filter(d => status(d)[0] === 'over');
    B.innerHTML = btn('t-pk', 'Download inspection pack');
    Y.innerHTML = (ov.length ? `<div class="riddor" style="margin:0 0 14px">${ov.length} ${ov.length === 1 ? 'item is' : 'items are'} overdue for review: ${ov.map(d => esc(d.title)).join(', ')}.</div>` : '') + `<div class="card">${items.map(d => { const [s, l] = status(d); return `<label class="pk"><input type="checkbox" checked data-pk="${d.id}" style="width:20px;min-height:20px" aria-label="Include ${esc(d.title)}"><span>${esc(d.title)}<br><small class="muted">${esc(d.ref || '')}</small></span><span class="st ${s}">${l}</span></label>`; }).join('') || '<p class="muted">Once documents are published, the key ones appear here.</p>'}<div class="pk"><span>✓</span><span>Registers: actions, training, COSHH, accidents, contractors and key dates (spreadsheet files)</span><span></span></div></div>`;
    $('#t-pk').onclick = () => buildPack(items);
  }
}

// ---------- dialogs ----------
function actionDialog(a = {}) {
  dialog(a.id ? 'Edit action' : 'Add an action', `<label for="na-t">Action</label><input id="na-t" value="${esc(a.title || '')}" placeholder="What needs doing">${rpPicker(a)}<label for="na-d">Due</label><input id="na-d" type="date" value="${a.due_on || iso(addD(30))}"><label for="na-p">Priority</label><select id="na-p">${['Low', 'Medium', 'High', 'Critical'].map(v => `<option ${(a.priority || 'Medium') === v ? 'selected' : ''}>${v}</option>`).join('')}</select><label for="na-s">Where it came from</label><input id="na-s" value="${esc(a.source || '')}" placeholder="e.g. Fire risk assessment"><label for="na-st">Status</label><select id="na-st">${[['open', 'Open'], ['progress', 'In progress'], ['done', 'Done']].map(([v, l]) => `<option value="${v}" ${a.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${siteSelect('na-site', a.site_id ?? defSite())}${isAdv() ? `<label for="na-v">Agreed at a visit?</label><select id="na-v"><option value="">No</option>${DB.visits.map(v => `<option value="${v.id}" ${a.visit_id === v.id ? 'selected' : ''}>${esc(v.visit_type)}, ${fmt(new Date(v.starts_at))}</option>`).join('')}</select>` : ''}${a.id ? '<label class="chk"><input type="checkbox" id="na-del"> Delete this action</label>' : ''}`, 'Save', async () => {
    if (a.id && $('#na-del')?.checked) { must(await sb.from('actions').delete().eq('id', a.id)); toast('Deleted'); return reload(); }
    const t = $('#na-t').value.trim(); if (!t) throw new Error('Describe the action');
    const asg = rpChosen(); if (!asg.length && $('#na-st').value !== 'done') throw new Error('Tick at least one responsible person');
    const row = { client_id: S.client, title: t, assignees: asg, owner: asg.map(x => x.name).join(', ') || a.owner || null, due_on: $('#na-d').value || null, source: $('#na-s').value.trim() || null, priority: $('#na-p').value, status: $('#na-st').value, site_id: siteVal('na-site'), done_at: $('#na-st').value === 'done' ? new Date().toISOString() : null };
    if ($('#na-v')) row.visit_id = $('#na-v').value || null;
    let saved; if (a.id) saved = must(await sb.from('actions').update(row).eq('id', a.id).select().single()); else { row.created_by = S.me.id; saved = must(await sb.from('actions').insert(row).select().single()); log(`${meName()} added an action: ${t}`); }
    const n = await rpNotify(saved, a.assignees || []);
    toast(n ? `Saved. ${plural(n, 'person')} emailed.` : 'Saved'); await reload();
  });
}
function signoffDialog() {
  const docs = mine().filter(d => d.folder_id !== 'up' && !d.hidden), ps = people(), users = DB.people;
  if (!docs.length) { toast('Publish a document first'); return; }
  dialog('Send for sign-off', `<label for="so-d">Document</label><select id="so-d">${docs.map(d => `<option value="${d.id}">${esc(d.title)}</option>`).join('')}</select><label>Who needs to sign?</label><div style="max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:6px 10px">${ps.map(p => `<label class="chk"><input type="checkbox" data-sp="s|${p.id}" checked> ${esc(p.name)}${p.email ? '' : ' <small class="muted">(no email: record on paper)</small>'}</label>`).join('')}${users.map(u => `<label class="chk"><input type="checkbox" data-sp="u|${u.id}"> ${esc(u.full_name || u.email)} <small class="muted">(portal user)</small></label>`).join('') || ''}${!ps.length && !users.length ? '<p class="muted">Add people in the Training matrix first.</p>' : ''}</div>`, 'Send', async () => {
    const sel = $$('[data-sp]').filter(x => x.checked).map(x => x.dataset.sp.split('|')); if (!sel.length) throw new Error('Choose at least one person');
    const so = must(await sb.from('signoffs').insert({ client_id: S.client, document_id: $('#so-d').value, sent_by: S.me.id }).select().single());
    must(await sb.from('signoff_people').insert(sel.map(([t, id]) => t === 's' ? { signoff_id: so.id, staff_id: id, name: staffName(id) } : { signoff_id: so.id, user_id: id, name: personName(id) })));
    const r = await sb.functions.invoke('notify', { body: { type: 'signoff', id: so.id } });
    log(`${meName()} sent ${docs.find(d => d.id === $('#so-d').value)?.title} for sign-off`); toast(`Sent. ${r.data?.sent ?? 0} emailed.`); await reload();
  });
}
function personDialog(p = {}) {
  dialog(p.id ? 'Edit person' : 'Add a person', `<label for="pp-n">Name</label><input id="pp-n" value="${esc(p.name || '')}"><label for="pp-r">Job role</label><input id="pp-r" value="${esc(p.job_role || '')}" placeholder="e.g. Sprayer"><label for="pp-e">Email (for read-and-sign links)</label><input id="pp-e" type="email" value="${esc(p.email || '')}">${siteSelect('pp-site', p.site_id ?? defSite())}<label class="chk"><input type="checkbox" id="pp-rp" ${p.responsible ? 'checked' : ''}> Responsible person (can be given actions)</label>${p.id ? '<label class="chk"><input type="checkbox" id="pp-left"> They have left (hide them)</label>' : ''}`, 'Save', async () => {
    const n = $('#pp-n').value.trim(); if (!n) throw new Error('Enter a name');
    const row = { client_id: S.client, name: n, job_role: $('#pp-r').value.trim() || null, email: $('#pp-e').value.trim() || null, site_id: siteVal('pp-site'), active: !$('#pp-left')?.checked, responsible: !!$('#pp-rp')?.checked };
    if (p.id) must(await sb.from('staff').update(row).eq('id', p.id)); else must(await sb.from('staff').insert(row));
    toast('Saved'); await reload();
  });
}
function trainingDialog(staffId, courseId) {
  const r = DB.training.find(x => x.staff_id === staffId && x.course_id === courseId) || {};
  dialog('Training record', `<label for="tr-p">Person</label><select id="tr-p">${people().map(p => `<option value="${p.id}" ${p.id === staffId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><label for="tr-c">Training</label><select id="tr-c">${DB.courses.map(c => `<option value="${c.id}" ${c.id === courseId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">+ Add a new course…</option></select><input id="tr-cn" class="hide" placeholder="Course name" style="margin-top:8px"><div class="two"><div><label for="tr-d">Completed</label><input id="tr-d" type="date" value="${r.completed_on || iso(todayD())}"></div><div><label for="tr-e">Runs out (leave blank if never)</label><input id="tr-e" type="date" value="${r.expires_on || ''}"></div></div>${r.id ? '<label class="chk"><input type="checkbox" id="tr-del"> Delete this record</label>' : ''}`, 'Save', async () => {
    if (r.id && $('#tr-del')?.checked) { must(await sb.from('training').delete().eq('id', r.id)); toast('Deleted'); return reload(); }
    let cid = $('#tr-c').value;
    if (cid === '__new') { const n = $('#tr-cn').value.trim(); if (!n) throw new Error('Name the course'); cid = must(await sb.from('courses').insert({ client_id: S.client, name: n, sort: 50 }).select().single()).id; }
    must(await sb.from('training').upsert({ client_id: S.client, staff_id: $('#tr-p').value, course_id: cid, completed_on: $('#tr-d').value || null, expires_on: $('#tr-e').value || null }, { onConflict: 'staff_id,course_id' }));
    log(`${meName()} updated training for ${staffName($('#tr-p').value)}`); toast('Training record saved'); await reload();
  });
  $('#tr-c').onchange = () => $('#tr-cn').classList.toggle('hide', $('#tr-c').value !== '__new');
}
function dateDialog(d = {}) {
  dialog(d.id ? 'Edit date' : 'Add a key date', `<label for="kd-t">What is due?</label><input id="kd-t" value="${esc(d.title || '')}" placeholder="e.g. Vehicle lift thorough examination (LOLER)"><div class="two"><div><label for="kd-d">Due date</label><input id="kd-d" type="date" value="${d.due_on || ''}"></div><div><label for="kd-c">Category</label><input id="kd-c" value="${esc(d.category || '')}" placeholder="e.g. Work equipment"></div></div>${siteSelect('kd-site', d.site_id ?? defSite())}<label class="chk"><input type="checkbox" id="kd-r" ${d.reminders === false ? '' : 'checked'}> Email reminders</label>${d.id ? '<label class="chk"><input type="checkbox" id="kd-del"> Delete this date</label>' : ''}`, 'Save', async () => {
    if (d.id && $('#kd-del')?.checked) { must(await sb.from('key_dates').delete().eq('id', d.id)); toast('Deleted'); return reload(); }
    const t = $('#kd-t').value.trim(), due = $('#kd-d').value; if (!t || !due) throw new Error('Enter what is due and the date');
    const row = { client_id: S.client, title: t, due_on: due, category: $('#kd-c').value.trim() || null, site_id: siteVal('kd-site'), reminders: $('#kd-r').checked };
    if (d.id) must(await sb.from('key_dates').update(row).eq('id', d.id)); else must(await sb.from('key_dates').insert(row));
    toast('Saved'); await reload();
  });
}
function incidentDialog() {
  dialog('Report an accident or near miss', `<label for="ac-t">What happened?</label><select id="ac-t"><option>Near miss</option><option>First aid</option><option>Lost time</option><option>Dangerous occurrence</option><option>Ill health</option></select><div class="two"><div><label for="ac-d">When</label><input id="ac-d" type="date" value="${iso(todayD())}"></div><div><label for="ac-w">Where</label><input id="ac-w" placeholder="e.g. Bay 3"></div></div>${siteSelect('ac-site', defSite())}<label for="ac-sv">How serious was it, or could it have been?</label><select id="ac-sv"><option>Low</option><option>Medium</option><option>High</option></select><label for="ac-i">Injury</label><select id="ac-i"><option value="No injury">No injury</option><option value="Minor, first aid only">Minor, first aid only</option><option value="Off work or on light duties for more than 7 days">Off work or on light duties for more than 7 days</option><option value="Fracture, amputation, serious burn or loss of sight">Fracture, amputation, serious burn or loss of sight</option><option value="Member of the public taken to hospital">Member of the public taken to hospital</option></select><div id="ac-r" class="riddor hide">This may be reportable to HSE under RIDDOR. ${esc(SET.adviser_name)} will be alerted straight away and will help you report it in time.</div><label for="ac-x">Describe what happened</label><textarea id="ac-x" placeholder="What happened, who was involved and what was done"></textarea>`, 'Send report', async () => {
    const x = $('#ac-x').value.trim(); if (!x) throw new Error('Please describe what happened');
    const inj = $('#ac-i').selectedIndex, rd = inj >= 2 || $('#ac-t').value === 'Dangerous occurrence';
    const i = must(await sb.from('incidents').insert({ client_id: S.client, site_id: siteVal('ac-site'), incident_type: $('#ac-t').value, occurred_on: $('#ac-d').value || iso(todayD()), location: $('#ac-w').value.trim() || null, injury: $('#ac-i').value, description: x, riddor: rd, reported_by: S.me.id, ...($('#ac-sv') ? { severity: rd ? 'High' : $('#ac-sv').value } : {}) }).select().single());
    notify('incident', i.id); log(`${meName()} reported: ${i.incident_type}`); toast((i.ref ? i.ref + ': ' : '') + (rd ? `Report sent. ${SET.adviser_name} has been alerted that this may be RIDDOR reportable` : `Report sent to ${SET.adviser_name}`)); await reload();
  });
  const upd = () => $('#ac-r').classList.toggle('hide', !($('#ac-i').selectedIndex >= 2 || $('#ac-t').value === 'Dangerous occurrence')); $('#ac-i').onchange = upd; $('#ac-t').onchange = upd;
}
function coshhDialog(c = {}) {
  const docs = mine().filter(d => d.folder_id !== 'up');
  dialog(c.id ? 'Edit product' : 'Add a product', `<label for="co-p">Product</label><input id="co-p" value="${esc(c.product || '')}"><label for="co-u">Used for</label><input id="co-u" value="${esc(c.used_for || '')}"><label for="co-h">Main hazards (separate with commas)</label><input id="co-h" value="${esc((c.hazards || []).join(', '))}" placeholder="e.g. Flammable, May cause allergy or asthma"><label for="co-c">Controls</label><input id="co-c" value="${esc(c.controls || '')}"><div class="two"><div><label for="co-a">Assessment reference</label><input id="co-a" value="${esc(c.assessment_ref || '')}"></div><div><label for="co-s">Safety data sheet</label><select id="co-s"><option value="">None</option>${docs.map(d => `<option value="${d.id}" ${c.sds_document_id === d.id ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}</select></div></div>${siteSelect('co-site', c.site_id ?? defSite())}${c.id ? '<label class="chk"><input type="checkbox" id="co-del"> Delete this product</label>' : ''}`, 'Save', async () => {
    if (c.id && $('#co-del')?.checked) { must(await sb.from('coshh').delete().eq('id', c.id)); toast('Deleted'); return reload(); }
    const p = $('#co-p').value.trim(); if (!p) throw new Error('Name the product');
    const row = { client_id: S.client, product: p, used_for: $('#co-u').value.trim() || null, hazards: $('#co-h').value.split(',').map(s => s.trim()).filter(Boolean), controls: $('#co-c').value.trim() || null, assessment_ref: $('#co-a').value.trim() || null, sds_document_id: $('#co-s').value || null, site_id: siteVal('co-site') };
    if (c.id) must(await sb.from('coshh').update(row).eq('id', c.id)); else must(await sb.from('coshh').insert(row));
    toast('Saved'); await reload();
  });
}
function contractorDialog(c = {}) {
  dialog(c.id ? 'Edit contractor' : 'Add a contractor', `<label for="cn-n">Company or trade</label><input id="cn-n" value="${esc(c.name || '')}"><label for="cn-w">Work</label><input id="cn-w" value="${esc(c.work || '')}"><label for="cn-e">Email</label><input id="cn-e" type="email" value="${esc(c.email || '')}"><label for="cn-i">Insurance runs out</label><input id="cn-i" type="date" value="${c.insurance_expires || ''}">${siteSelect('cn-site', c.site_id ?? defSite())}<label class="chk"><input type="checkbox" id="cn-r" ${c.rams_ok ? 'checked' : ''}> RAMS received and checked</label><label class="chk"><input type="checkbox" id="cn-in" ${c.inducted ? 'checked' : ''}> Site induction given</label>${c.id ? '<label class="chk"><input type="checkbox" id="cn-del"> Delete this contractor</label>' : ''}`, 'Save', async () => {
    if (c.id && $('#cn-del')?.checked) { must(await sb.from('contractors').delete().eq('id', c.id)); toast('Deleted'); return reload(); }
    const n = $('#cn-n').value.trim(); if (!n) throw new Error('Enter a name');
    const row = { client_id: S.client, name: n, work: $('#cn-w').value.trim() || null, email: $('#cn-e').value.trim() || null, insurance_expires: $('#cn-i').value || null, rams_ok: $('#cn-r').checked, inducted: $('#cn-in').checked, site_id: siteVal('cn-site') };
    if (c.id) must(await sb.from('contractors').update(row).eq('id', c.id)); else must(await sb.from('contractors').insert(row));
    toast('Saved'); await reload();
  });
}

// ---------- inspection pack ----------
let zipLib = null;
function loadZip() { return zipLib || (zipLib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload = () => ok(window.JSZip); s.onerror = no; document.head.appendChild(s); })); }
const csv = rows => rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
async function buildPack(items) {
  const pick = new Set($$('[data-pk]').filter(x => x.checked).map(x => x.dataset.pk)); const docs = items.filter(d => pick.has(d.id));
  const b = $('#t-pk'); busy(b, true, 'Preparing pack…');
  try {
    const Z = await loadZip(), z = new Z(), cl = client();
    for (const d of docs) { const u = await signedUrl(d.storage_path); const blob = await (await fetch(u)).blob(); z.file(`Documents/${safeName((d.ref ? d.ref + ' ' : '') + d.title)}.${d.file_type || 'pdf'}`, blob); }
    z.file('Registers/Actions.csv', csv([['Action', 'Owner', 'Due', 'Status', 'From'], ...DB.actions.filter(siteOk).map(a => [a.title, a.owner, a.due_on, actSt(a)[1], a.source])]));
    z.file('Registers/Training.csv', csv([['Person', 'Course', 'Completed', 'Runs out'], ...DB.training.map(r => [staffName(r.staff_id), DB.courses.find(c => c.id === r.course_id)?.name, r.completed_on, r.expires_on])]));
    z.file('Registers/COSHH.csv', csv([['Product', 'Used for', 'Hazards', 'Controls', 'Assessment'], ...DB.coshh.filter(siteOk).map(c => [c.product, c.used_for, (c.hazards || []).join('; '), c.controls, c.assessment_ref])]));
    z.file('Registers/Accidents and near misses.csv', csv([['Date', 'Type', 'Where', 'Description', 'RIDDOR', 'Status'], ...DB.incidents.filter(siteOk).map(i => [i.occurred_on, i.incident_type, i.location, i.description, i.riddor ? 'Yes' : 'No', i.status])]));
    z.file('Registers/Contractors.csv', csv([['Contractor', 'Work', 'RAMS', 'Insurance to', 'Inducted'], ...DB.contractors.filter(siteOk).map(c => [c.name, c.work, c.rams_ok ? 'Yes' : 'No', c.insurance_expires, c.inducted ? 'Yes' : 'No'])]));
    z.file('Registers/Key dates.csv', csv([['Item', 'Due', 'Category'], ...DB.dates.filter(siteOk).map(d => [d.title, d.due_on, d.category])]));
    z.file('Contents.html', `<!DOCTYPE html><meta charset="utf-8"><title>Inspection pack</title><body style="font-family:Arial,sans-serif;max-width:800px;margin:30px auto"><h1>${esc(cl.name)}: health and safety inspection pack</h1><p>Prepared ${dlong(new Date())} from the Bluejai client portal.</p><h2>Documents</h2><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>Reference</th><th>Document</th><th>Version</th><th>Review by</th><th>Status</th></tr>${docs.map(d => `<tr><td>${esc(d.ref || '')}</td><td>${esc(d.title)}</td><td>${esc(d.version || '')}</td><td>${fmtS(d.review_on)}</td><td>${status(d)[1]}</td></tr>`).join('')}</table><h2>Registers</h2><p>See the Registers folder: actions, training, COSHH, accidents and near misses, contractors and key dates.</p></body>`);
    const out = await z.generateAsync({ type: 'blob' }); const a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = `${safeName(cl.name)} inspection pack ${iso(todayD())}.zip`; document.body.appendChild(a); a.click(); a.remove();
    log(`${meName()} downloaded the inspection pack`); toast(`Inspection pack ready: ${docs.length} documents and 6 registers`);
  } catch (e) { fail(e, 'Could not build the pack'); } finally { busy(b, false); }
}
