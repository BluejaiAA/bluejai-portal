// ===== Features: management system on the home page, This week, quick actions,
// hazard reports, photos, action evidence, install as an app =====
Object.assign(ICO, {
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  week: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4M8 15l2 2 4-4"/>',
  haz: '<path d="M12 3l9 16H3z"/><path d="M12 9v4m0 3v.5"/>', phone2: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'
});
Object.assign(TOOL_ICONS, { week: 'week' });

// ---------- downloads follow the access level ----------
const canDownload = () => isAdv() || S.me?.access !== 'view';
const _download = download;
download = async function (d) { if (!canDownload()) return toast('Your access lets you view documents but not download them. Ask your manager if you need a copy.'); return _download(d); };

// ---------- "This week": everything due, from every tool, in one list ----------
function weekItems() {
  const out = [], con = canContribute(), soon = n => n !== null && n <= 7, add = o => out.push(o);
  DB.actions.filter(a => a.status !== 'done' && siteOk(a) && a.due_on && soon(days(a.due_on))).forEach(a => add({ n: days(a.due_on), t: a.title, s: `Action${a.owner ? ' · ' + a.owner : ''}${a.priority && ['High', 'Critical'].includes(a.priority) ? ' · ' + a.priority + ' priority' : ''}`, go: '#actions', btn: con ? `<button class="btn" data-adone="${a.id}">Mark done</button>` : '' }));
  let notDone = 0;
  DB.itypes.forEach(t => { const st = typeState(t); if (!st.next) { notDone++; return; } const n = days(st.next); if (soon(n)) add({ n, t: t.name, s: `Inspection${DB.sites.length > 1 && st.sid ? ' · ' + siteName(st.sid) : ''}`, go: '#inspections', btn: con ? `<button class="btn" data-irec="${t.id}">Record</button>` : '' }); });
  if (notDone) add({ n: 999, t: `${plural(notDone, 'inspection')} not done yet`, s: 'Record the first one to start the clock', go: '#inspections', btn: '' });
  eqList().forEach(e => { if (!e.in_service) return add({ n: -1, t: `${e.name} is out of service`, s: 'Equipment · record a check once it is fixed', go: '#equipment', btn: con ? `<button class="btn" data-erec="${e.id}">Record check</button>` : '', k: 'over', lab: 'Out of service' }); if (e.next_due && soon(days(e.next_due))) add({ n: days(e.next_due), t: e.name, s: `Equipment check${e.location ? ' · ' + e.location : ''}`, go: '#equipment', btn: con ? `<button class="btn" data-erec="${e.id}">Record check</button>` : '' }); });
  DB.training.filter(r => r.expires_on && days(r.expires_on) <= 30).forEach(r => { const c = DB.courses.find(x => x.id === r.course_id); add({ n: days(r.expires_on), t: `${staffName(r.staff_id)}: ${c?.name || 'Training'}`, s: 'Training runs out · book a refresher', go: '#training', btn: '' }); });
  DB.dates.filter(d => siteOk(d) && days(d.due_on) <= 14).forEach(d => add({ n: days(d.due_on), t: d.title, s: `Key date${d.category ? ' · ' + d.category : ''}`, go: '#dates', btn: '' }));
  DB.signpeople.filter(p => p.user_id === S.me.id && !p.signed_at).forEach(p => { const so = DB.signoffs.find(s => s.id === p.signoff_id); add({ n: 0, t: `Read and sign: ${so?.documents?.title || 'document'}`, s: 'Waiting for your signature', go: '#signoff', btn: `<button class="btn pri" data-signme="${p.id}">I have read it</button>` }); });
  DB.asks.filter(a => a.status === 'open').forEach(a => add({ n: a.due_on ? days(a.due_on) : 5, t: isAdv() ? `Waiting for: ${a.title}` : `Send ${SET.adviser_name}: ${a.title}`, s: isAdv() ? 'Requested from the client' : 'Upload it in Shared with ' + SET.adviser_name, go: '#f-up', btn: '' }));
  if (isAdv()) {
    DB.requests.filter(q => q.status === 'new').forEach(q => add({ n: 0, t: `Request: ${q.about}`, s: 'From the client · reply', go: '#requests', btn: `<button class="btn" data-reply="${q.id}">Reply</button>` }));
    mine().filter(d => d.folder_id !== 'up' && d.review_on && days(d.review_on) <= 14 && d.kind === 'document').forEach(d => add({ n: days(d.review_on), t: `Review: ${d.title}`, s: 'Document review date', go: '#doc-' + d.id, btn: '' }));
    mine().filter(d => d.upload_status === 'new').forEach(d => add({ n: 0, t: `File the client's upload: ${d.title}`, s: 'Shared with you', go: '#f-up', btn: '' }));
  }
  DB.incidents.filter(i => siteOk(i) && i.status === 'Reported' && canManage()).slice(0, 5).forEach(i => add({ n: 0, t: `${i.ref ? i.ref + ' · ' : ''}${i.incident_type}: ${i.description.slice(0, 60)}`, s: 'New report · look into it and close it', go: '#accidents', btn: '' }));
  return out.map(o => ({ ...o, k: o.k || (o.n === 999 ? 'draft' : o.n < 0 ? 'over' : 'soon'), lab: o.lab || (o.n === 999 ? 'To start' : o.n < 0 ? `${plural(-o.n, 'day')} overdue` : o.n === 0 ? 'Today' : `In ${plural(o.n, 'day')}`) })).sort((a, b) => a.n - b.n);
}
const weekRow = o => `<div class="wk ${o.k}"><a class="wk-t" href="${o.go}"><b>${esc(o.t)}</b><small>${esc(o.s)}</small></a><span class="st ${o.k}">${esc(o.lab)}</span>${o.btn}</div>`;

// add "This week" as the first tool, so it is in the menu and on the home page
{ const old = { ...TOOLS }; for (const k of Object.keys(TOOLS)) delete TOOLS[k];
  TOOLS.week = { n: 'This week', d: 'Everything that is overdue or due in the next 7 days, from every part of the portal, in one list. Tap an item to go to it.', stat: () => { const l = weekItems().filter(o => o.k !== 'draft'), ov = l.filter(o => o.k === 'over').length; return ov ? [`${ov} overdue · ${l.length - ov} due soon`, 'r'] : l.length ? [`${l.length} due this week`, 'w'] : ['Nothing due']; } };
  Object.assign(TOOLS, old); }

const _renderTool2 = renderTool;
renderTool = function () {
  if (S.tool !== 'week') return _renderTool2();
  const t = TOOLS.week; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d; $('#tl-btns').innerHTML = '';
  const l = weekItems();
  $('#tl-body').innerHTML = l.length ? `<div class="wk-list">${l.map(weekRow).join('')}</div>` : '<div class="empty-big"><b>Nothing due this week</b>Everything is up to date. Nice work.</div>';
};

// the phone tab bar's "To do" opens This week and counts it
{ const _renderNav = renderNav;
  renderNav = function () { _renderNav(); const n = weekItems().filter(o => o.k !== 'draft').length; $('#tb-n').textContent = n || '';
    const on = S.view === 'tool' && S.tool === 'week', t = $('.tabbar [data-tab="week"]'); if (t) on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current'); }; }

// ---------- home page: quick actions, management system, this week ----------
const MS_COLS = [['Policy', 'Statement of intent', 'The signed policy and who is responsible for what'], ['Arrangements', 'Safety arrangements', 'How each health and safety topic is managed'], ['Procedures', 'Safety procedures', 'Step-by-step safe ways of working'], ['Forms', 'H&S forms', 'Forms and checklists to fill in and keep'], ['Templates', 'Risk assessment templates', 'Blank templates for new risk assessments']];
function renderMS() {
  const box = $('#ms-card'); if (!box) return;
  const docs = mine().filter(d => d.folder_id === 'pol' && !d.hidden), dl = canDownload();
  const col = g => docs.filter(d => (d.sub_group || 'Policy') === g).sort((a, b) => (a.ref || a.title).localeCompare(b.ref || b.title, 'en', { numeric: true }));
  const row = d => { const [k, l] = status(d); return `<div class="ms-doc"><button class="ms-t" data-id="${d.id}">${esc(d.title.replace(/^(Arrangement|Procedure): /, ''))}<small>${esc([d.ref, d.version ? 'v' + d.version : ''].filter(Boolean).join(' · '))}${k !== 'ok' ? ` · <span class="ms-st ${k}">${esc(l)}</span>` : ''}</small></button><span class="ms-b"><button class="btn sm" data-id="${d.id}">Open</button>${dl ? `<button class="dl" data-dl="${d.id}" aria-label="Download ${esc(d.title)}">${ic('dl', 18)}</button>` : ''}</span></div>`; };
  box.innerHTML = `<div class="ch"><div><h3 style="margin:0">Your health and safety management system</h3><p class="muted" style="margin:4px 0 0;font-size:14px">How health and safety is managed at ${esc(client()?.name || 'your business')}. Open or download any document.</p></div><a class="more" href="#f-pol">Open the folder</a></div>
   <div class="ms-grid">${MS_COLS.map(([g, h, sub], i) => { const l = col(g), max = g === 'Policy' ? 6 : 5;
     return `<div class="ms-col"><div class="ms-h"><span class="ms-n">${i + 1}</span><div><b>${h}</b><small>${sub}</small></div></div>${l.slice(0, max).map(row).join('') || `<p class="sample" style="margin:6px 0">${isAdv() ? 'Publish to the H&S management system folder and choose this section.' : `${esc(SET.adviser_name)} is preparing these.`}</p>`}${l.length > max ? `<a class="ms-more" href="#f-pol">See all ${l.length}</a>` : ''}</div>`; }).join('')}</div>`;
}
function renderQuick() {
  const box = $('#quick'); if (!box) return;
  const con = canContribute(), it = [];
  if (con) it.push(['q-haz', 'haz', 'Report a hazard'], ['q-acc', 'acc', 'Report an accident']);
  if (con && DB.itypes.length) it.push(['q-ins', 'insp', 'Record an inspection']);
  it.push(['q-em', 'siren', 'Emergency info']);
  if (!isAdv()) it.push(['q-ask', 'req', `Ask ${SET.adviser_name}`]);
  box.innerHTML = it.map(([id, i, l]) => `<button class="qa" id="${id}">${ic(i, 22)}<span>${esc(l)}</span></button>`).join('');
  const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  on('q-haz', () => hazardDialog()); on('q-acc', () => incidentDialog()); on('q-ins', () => recordDialog({ kind: 'insp' }));
  on('q-em', () => { location.hash = 'emergency'; }); on('q-ask', () => request());
}
function renderWeekCard() {
  const box = $('#wk-card'); if (!box) return;
  const l = weekItems(), real = l.filter(o => o.k !== 'draft'), ov = real.filter(o => o.k === 'over').length, max = 5;
  box.innerHTML = `<div class="ch"><h3 style="margin:0">This week</h3>${l.length > max ? `<a class="more" href="#week">See all ${l.length}</a>` : ''}</div><p class="muted" style="margin:2px 0 10px;font-size:14px">${real.length ? `${ov ? `<b class="r">${ov} overdue</b> · ` : ''}${real.length - ov} due in the next 7 days` : 'Nothing overdue or due in the next 7 days.'}</p>${l.slice(0, max).map(weekRow).join('')}`;
}
const _renderHome = renderHome;
renderHome = function () {
  _renderHome(); if (!client()) return; renderQuick(); renderMS(); renderWeekCard();
  // one to-do list, not two: "This week" replaces the old "Needs your attention" card
  $('#dues')?.closest('.card')?.classList.add('hide');
  const n = weekItems().filter(o => o.k !== 'draft').length, b = $('#att-btn');
  b.textContent = n ? `See ${plural(n, 'thing')} to do this week` : 'Browse all documents';
  b.onclick = () => { location.hash = n ? 'week' : 'all'; };
};

// ---------- photos ----------
async function uploadPhotos(input, folderName) {
  const files = [...(input?.files || [])].slice(0, 6), out = [];
  for (const f of files) { if (f.size > 15 * 1048576) throw new Error(`${f.name} is over 15 MB`); const p = `${S.client}/${folderName}/${uid()}/${safeName(f.name)}`; await putFile(p, f); out.push(p); }
  return out;
}
const photoInput = (id, label = 'Photos') => `<label for="${id}">${label} <span class="muted">(optional, up to 6)</span></label><label class="ph-pick" for="${id}">${ic('cam', 22)}<span id="${id}-t">Take or choose photos</span></label><input id="${id}" type="file" accept="image/*" multiple class="vh">`;
function wirePhotoInput(id) { const i = $('#' + id); if (i) i.onchange = () => { $(`#${id}-t`).textContent = i.files.length ? `${plural(i.files.length, 'photo')} added` : 'Take or choose photos'; }; }
async function photosDialog(title, paths) {
  dialog(title, `<div class="ph-grid" id="ph-g"><div class="spin"></div></div>`, 'Close', () => {}, { noCancel: true });
  try { const urls = await Promise.all(paths.map(p => signedUrl(p))); $('#ph-g').innerHTML = urls.map(u => `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Photo" loading="lazy"></a>`).join(''); }
  catch (e) { $('#ph-g').innerHTML = '<p class="muted">Could not load the photos.</p>'; }
}

// ---------- hazard report ----------
function hazardDialog() {
  window.__pendingPhotos = null;
  dialog('Report a hazard', `<p class="muted" style="margin:0">Spotted something that could hurt someone? Tell us here. It takes a minute.</p>
   ${photoInput('hz-ph')}
   <label for="hz-x">What is the hazard?</label><textarea id="hz-x" style="min-height:80px" placeholder="e.g. Oil spill by the ramp in Bay 2"></textarea>
   <label for="hz-w">Where is it?</label><input id="hz-w" placeholder="e.g. Bay 2">
   ${siteSelect('hz-site', defSite())}
   <label>How serious could it be?</label><div class="res-pick">${[['Low', 'r-ok', 'Minor'], ['Medium', 'r-soon', 'Could hurt someone'], ['High', 'r-over', 'Could seriously hurt someone']].map(([v, k, l], i) => `<label class="rp ${k}"><input type="radio" name="hz-s" value="${v}" ${i === 1 ? 'checked' : ''}><span>${v === 'Low' ? '•' : v === 'Medium' ? '!' : '!!'}</span>${l}</label>`).join('')}</div>
   <label for="hz-d">Have you done anything about it yet? <span class="muted">(optional)</span></label><input id="hz-d" placeholder="e.g. Put a cone and sign out">`, 'Send report', async () => {
    const x = $('#hz-x').value.trim(); if (!x) throw new Error('Say what the hazard is');
    const sev = $$('[name=hz-s]').find(r => r.checked).value, photos = await uploadPhotos($('#hz-ph'), 'hazards');
    const done = $('#hz-d').value.trim(), site = siteVal('hz-site');
    const i = must(await sb.from('incidents').insert({ client_id: S.client, site_id: site, incident_type: 'Hazard', occurred_on: iso(todayD()), location: $('#hz-w').value.trim() || null, injury: 'No injury', description: x + (done ? ` (Done so far: ${done})` : ''), riddor: false, severity: sev, reported_by: S.me.id, photo_paths: photos }).select().single());
    try { must(await sb.from('actions').insert({ client_id: S.client, site_id: site, title: `Make safe: ${x.slice(0, 120)}`, source: `Hazard report ${i.ref || ''}`.trim(), priority: sev === 'High' ? 'High' : sev === 'Medium' ? 'Medium' : 'Low', due_on: iso(addD(sev === 'High' ? 1 : sev === 'Medium' ? 7 : 30)), status: 'open', created_by: S.me.id })); } catch (_) { /* reporting still worked */ }
    notify('incident', i.id); log(`${meName()} reported a hazard: ${x.slice(0, 60)}`);
    toast(`Thank you. ${i.ref ? i.ref + ' sent' : 'Report sent'} and an action has been added to put it right`); await reload();
  }); wirePhotoInput('hz-ph');
}

// ---------- photos on accident reports ----------
const _incidentDialog = incidentDialog;
incidentDialog = function () {
  _incidentDialog();
  const x = $('#ac-x'); if (!x) return;
  const lab = $('label[for="ac-x"]') || x;
  lab.insertAdjacentHTML('beforebegin', photoInput('ac-ph'));
  wirePhotoInput('ac-ph');
  // upload photos first, then let the original save run and attach them to the new report
  const ok = $('#g-ok'), orig = ok.onclick;
  ok.onclick = async () => {
    if (!$('#ac-ph').files.length) return orig();
    if (!$('#ac-x').value.trim()) return orig();
    ok.disabled = true; let paths;
    try { paths = await uploadPhotos($('#ac-ph'), 'incidents'); } catch (e) { ok.disabled = false; $('#g-err').textContent = e.message; $('#g-err').classList.remove('hide'); return; }
    ok.disabled = false; window.__pendingPhotos = paths; return orig();
  };
};
// attach any pending photos to the incident that was just created
{ const _from = sb.from.bind(sb);
  sb.from = function (t) {
    const q = _from(t);
    if (t === 'incidents' && window.__pendingPhotos) { const ins = q.insert.bind(q); q.insert = row => { const p = window.__pendingPhotos; window.__pendingPhotos = null; return ins(Array.isArray(row) ? row.map(r => ({ ...r, photo_paths: p })) : { ...row, photo_paths: p }); }; }
    return q;
  }; }

// show photos and "Raise an action" on the accidents list
const _renderTool3 = renderTool;
renderTool = function () {
  _renderTool3();
  if (S.tool === 'accidents') {
    const con = canContribute(), B = $('#tl-btns');
    if (con && !$('#t-haz')) { B.insertAdjacentHTML('afterbegin', `<button class="btn" id="t-haz">${ic('haz', 18)} Report a hazard</button>`); $('#t-haz').onclick = () => hazardDialog(); }
    const rows = $$('#tl-body .row'), list = DB.incidents.filter(siteOk);
    rows.forEach((r, n) => { const i = list[n]; if (!i) return; const rb = r.querySelector('.rb'); if (!rb) return;
      if ((i.photo_paths || []).length) rb.insertAdjacentHTML('afterbegin', `<button class="btn" data-iph="${i.id}">${ic('cam', 16)} ${i.photo_paths.length}</button>`);
      if (con && i.status !== 'Closed') rb.insertAdjacentHTML('beforeend', `<button class="btn" data-iact="${i.id}">Raise an action</button>`); });
  }
  if (S.tool === 'actions') {
    const rows = $$('#tl-body .row');
    rows.forEach(r => { const id = r.querySelector('[data-aedit],[data-adone]')?.dataset.aedit || r.querySelector('[data-adone]')?.dataset.adone; const a = id && DB.actions.find(x => x.id === id);
      if (a?.evidence_path) r.querySelector('.rb')?.insertAdjacentHTML('afterbegin', `<button class="btn" data-aev="${a.id}">${ic('cam', 16)} Proof</button>`);
      if (a?.done_note) r.querySelector('.mt')?.insertAdjacentHTML('beforeend', ` · Done: ${esc(a.done_note)}`); });
  }
};

// ---------- marking an action done: optional photo and note ----------
function doneDialog(a) {
  dialog('Mark as done', `<p style="margin:0 0 4px"><b>${esc(a.title)}</b></p>${photoInput('dn-ph', 'Photo of the work done')}<label for="dn-n">Note <span class="muted">(optional)</span></label><input id="dn-n" placeholder="e.g. New closer fitted by Dave">`, 'Mark as done', async () => {
    const ph = await uploadPhotos($('#dn-ph'), 'actions');
    must(await sb.from('actions').update({ status: 'done', done_at: new Date().toISOString(), done_note: $('#dn-n').value.trim() || null, ...(ph[0] ? { evidence_path: ph[0] } : {}) }).eq('id', a.id));
    log(`${meName()} completed: ${a.title}`); toast('Done. Thank you'); await reload();
  }); wirePhotoInput('dn-ph');
}

// clicks (capture phase, so these run before the older handlers)
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-adone],[data-iph],[data-iact],[data-aev]'); if (!t) return;
  ev.stopPropagation(); ev.preventDefault(); const d = t.dataset;
  if (d.adone) { const a = DB.actions.find(x => x.id === d.adone); if (a) doneDialog(a); return; }
  if (d.iph) { const i = DB.incidents.find(x => x.id === d.iph); photosDialog(`${i.ref || 'Report'}: photos`, i.photo_paths); return; }
  if (d.aev) { const a = DB.actions.find(x => x.id === d.aev); photosDialog('Proof the work was done', [a.evidence_path]); return; }
  if (d.iact) { const i = DB.incidents.find(x => x.id === d.iact); actionDialog({ title: '', source: `${i.ref ? i.ref + ' · ' : ''}${i.incident_type}: ${i.description.slice(0, 80)}`, site_id: i.site_id, priority: i.severity === 'High' ? 'High' : 'Medium', due_on: iso(addD(i.severity === 'High' ? 3 : 14)) }); return; }
}, true);

// ---------- install as an app ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; showInstall(); });
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
const isAndroid = () => /android/i.test(navigator.userAgent);
const isIOSChrome = () => isIOS() && /crios|fxios|edgios/i.test(navigator.userAgent);
function installSteps() {
  if (isIOS()) return isIOSChrome()
    ? `<ol class="steps"><li>Tap the <b>Share</b> button (the square with an arrow) at the top right, next to the address bar.</li><li>Tap <b>Add to Home Screen</b>. If you can't see it, tap <b>More</b> first.</li><li>Tap <b>Add</b>. The Bluejai icon appears on your home screen and opens like an app.</li></ol><p class="muted">Tip: it works best from Safari, so you can open portal.bluejai.co.uk in Safari and do the same there.</p>`
    : `<ol class="steps"><li>Tap the <b>Share</b> button at the bottom of Safari (the square with an arrow pointing up).</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. The Bluejai icon appears on your home screen and opens like an app.</li></ol>`;
  if (isAndroid()) return `<ol class="steps"><li>Tap the <b>⋮</b> menu at the top right of Chrome.</li><li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li><li>Tap <b>Install</b> (or <b>Add</b>). The Bluejai icon appears with your other apps.</li></ol><p class="muted">On a Samsung phone in Samsung Internet, tap the <b>☰</b> menu, then <b>Add page to</b>, then <b>Home screen</b>.</p>`;
  return `<ol class="steps"><li>In <b>Chrome</b> or <b>Edge</b>, look for the install icon at the right-hand end of the address bar (a small screen with a down arrow).</li><li>Click it, then click <b>Install</b>.</li><li>The portal opens in its own window, and you can pin it to your taskbar or dock.</li></ol><p class="muted">No icon? Open the browser's <b>⋮</b> or <b>…</b> menu and choose <b>Cast, save and share</b>, then <b>Install page as app</b> (Chrome), or <b>Apps</b>, then <b>Install this site as an app</b> (Edge). In Safari on a Mac, choose <b>File</b>, then <b>Add to Dock</b>.</p>`;
}
function installHelp() {
  dialog('Get the app', `<p>Add the portal to your ${isIOS() || isAndroid() ? 'phone' : 'computer'} so it opens in one tap, like an app. There's nothing to download from an app store.</p>${installSteps()}`,
    installEvt ? 'Install now' : 'Got it',
    async () => { if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome === 'accepted') { $('#install')?.classList.add('hide'); toast('Installed. Look for the Bluejai icon'); } } },
    { noCancel: !installEvt });
}
function showInstall() {
  if (isStandalone() || store.get('portal-install-hide') === '1') return;
  const b = $('#install'); if (!b) return;
  b.classList.remove('hide');
  b.innerHTML = `${ic('phone2', 20)}<span><b>Get the app</b><small>Add the portal to your ${isIOS() || isAndroid() ? 'phone' : 'phone or computer'}. Tap to see how</small></span><button class="x2" id="inst-x" aria-label="Hide">×</button>`;
  b.setAttribute('role', 'button'); b.tabIndex = 0;
  b.onclick = e => { if (e.target.closest('#inst-x')) { store.set('portal-install-hide', '1'); b.classList.add('hide'); return; } installHelp(); };
  b.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('#inst-x')) { e.preventDefault(); installHelp(); } };
}
if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
document.addEventListener('DOMContentLoaded', showInstall); setTimeout(showInstall, 1500);
