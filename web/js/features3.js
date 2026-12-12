// ===== Responsible people on actions, the 7-day RIDDOR check, site comparison,
// toolbox talks and calendar subscription =====
Object.assign(TOOL_ICONS, { toolbox: 'users', sites: 'bld' });
DB.talks = []; DB.attendees = [];

// ---------- 1. responsible people ----------
const rpKey = x => `${x.t}|${x.id}`;
function rpCandidates() {
  const st = DB.staff.filter(s => s.active && s.responsible).map(s => ({ t: 's', id: s.id, name: s.name, email: s.email || '', sub: [s.job_role, s.site_id ? siteName(s.site_id) : ''].filter(Boolean).join(' · ') }));
  const us = (DB.people || []).filter(p => p.role === 'client' && p.access !== 'level1').map(p => ({ t: 'u', id: p.id, name: p.full_name || p.email, email: p.email || '', sub: p.job_title || 'Portal user' }));
  const seen = new Set(), out = [];
  for (const x of [...us, ...st]) { const k = (x.email || x.name).toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(x); }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
function rpPicker(a = {}) {
  const chosen = new Set((a.assignees || []).map(rpKey)), legacy = !(a.assignees || []).length && a.owner ? a.owner.toLowerCase() : '';
  const list = rpCandidates();
  return `<label>Responsible person <span class="muted">(tick one or more)</span></label>
    <div class="rp-box" id="rp-box">${list.length ? list.map(x => `<label class="chk rp"><input type="checkbox" data-rp="${rpKey(x)}" data-rpn="${esc(x.name)}" data-rpe="${esc(x.email)}" ${chosen.has(rpKey(x)) || (legacy && legacy.includes(x.name.toLowerCase())) ? 'checked' : ''}><span><b>${esc(x.name)}</b><small>${esc([x.sub, x.email || 'no email'].filter(Boolean).join(' · '))}</small></span></label>`).join('') : '<p class="muted" id="rp-none" style="margin:4px 2px">No responsible people yet. Add one below.</p>'}</div>
    <details class="rp-add"><summary>Add a responsible person</summary><div class="two"><div><label for="rp-n">Name</label><input id="rp-n" placeholder="e.g. Mark Jones"></div><div><label for="rp-e">Email</label><input id="rp-e" type="email" placeholder="mark@example.co.uk"></div></div><label for="rp-r">Job role <span class="muted">(optional)</span></label><input id="rp-r" placeholder="e.g. Shop manager"><button class="btn" type="button" id="rp-go">Add and tick</button></details>`;
}
const rpChosen = () => $$('[data-rp]').filter(x => x.checked).map(x => { const [t, id] = x.dataset.rp.split('|'); return { t, id, name: x.dataset.rpn, email: x.dataset.rpe || null }; });
document.addEventListener('click', async e => {
  if (!e.target.closest('#rp-go')) return;
  e.preventDefault();
  try {
    const n = $('#rp-n').value.trim(), em = $('#rp-e').value.trim();
    if (!n) throw new Error('Enter their name'); if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new Error('That email doesn\'t look right');
    const row = must(await sb.from('staff').insert({ client_id: S.client, name: n, email: em || null, job_role: $('#rp-r').value.trim() || null, site_id: defSite(), responsible: true, active: true }).select().single());
    DB.staff.push(row); $('#rp-none')?.remove();
    $('#rp-box').insertAdjacentHTML('beforeend', `<label class="chk rp"><input type="checkbox" data-rp="s|${row.id}" data-rpn="${esc(row.name)}" data-rpe="${esc(row.email || '')}" checked><span><b>${esc(row.name)}</b><small>${esc([row.job_role, row.email || 'no email'].filter(Boolean).join(' · '))}</small></span></label>`);
    $('#rp-n').value = ''; $('#rp-e').value = ''; $('#rp-r').value = ''; e.target.closest('details').open = false; toast(`${n} added`);
  } catch (er) { fail(er, 'Could not add them'); }
}, true);
// email anyone newly made responsible
async function rpNotify(saved, before) {
  if (!saved || saved.status === 'done') return 0;
  const was = new Set(before.map(x => (x.email || '').toLowerCase()));
  const emails = (saved.assignees || []).map(x => (x.email || '').toLowerCase()).filter(x => x && !was.has(x) && x !== (S.me.email || '').toLowerCase());
  if (!emails.length) return 0;
  try { const r = await sb.functions.invoke('notify', { body: { type: 'action', id: saved.id, emails } }); return r.data?.sent || 0; } catch (_) { return 0; }
}

// ---------- 2. the 7-day RIDDOR check ----------
// injuries 7+ days old with no answer yet, or answered "not sure" more than 3 days ago
const riddorDue = () => DB.incidents.filter(i => ['First aid', 'Lost time', 'Ill health'].includes(i.incident_type)
  && (!i.riddor_check || (i.riddor_check === 'unsure' && i.riddor_checked_at && Date.now() - new Date(i.riddor_checked_at) > 3 * 864e5))
  && days(i.occurred_on) <= -7 && days(i.occurred_on) >= -30 && (isAdv() || i.reported_by === S.me.id || canContribute()));
function riddorDialog(i) {
  const by = parse(i.occurred_on); by.setDate(by.getDate() + 15);
  dialog('7-day accident check', `<p style="margin:0 0 10px">${esc(i.ref || '')} · ${esc(i.incident_type)} on ${fmtS(i.occurred_on)}${i.site_id ? ' · ' + esc(siteName(i.site_id)) : ''}<br><span class="muted">${esc(i.injury || i.description || '')}</span></p>
    <p style="font-weight:600;margin:0 0 6px">Has the injured person been off work, or unable to do their normal work, for more than 7 days in a row?</p>
    <p class="muted" style="margin:0 0 10px;font-size:14px">Don't count the day of the accident, but do count weekends and days they wouldn't normally work. If yes, it must be reported to HSE by ${fmt(by)}.</p>
    <div class="res-pick" role="radiogroup">${[['yes', 'Yes, more than 7 days', 'r-over'], ['no', 'No', 'r-ok'], ['unsure', 'Not sure yet', 'r-soon']].map(([v, l, c]) => `<label class="rp ${c}"><input type="radio" name="rd" value="${v}"> ${l}</label>`).join('')}</div>`, 'Save answer', async () => {
    const v = $$('input[name="rd"]').find(x => x.checked)?.value; if (!v) throw new Error('Choose an answer');
    const { error } = await sb.rpc('answer_riddor', { inc: i.id, answer: v }); if (error) throw error;
    if (v === 'yes') { try { await sb.functions.invoke('notify', { body: { type: 'riddor', id: i.id } }); } catch (_) {} }
    log(`${meName()} answered the 7-day check on ${i.ref || 'an accident'}: ${v}`);
    toast(v === 'yes' ? `Thank you. ${SET.adviser_name || 'Amie'} has been told and will report it to HSE.` : v === 'no' ? 'Thank you. No report needed.' : 'Thanks. We\'ll ask again in a few days.');
    await reload();
  });
}
function riddorBanner() {
  const l = riddorDue(); if (!l.length) return '';
  return `<div class="rd-banner" role="alert"><span class="rd-ic">${ic('acc', 22)}</span><div><b>${l.length === 1 ? 'An accident needs its 7-day check' : `${l.length} accidents need their 7-day check`}</b><span>Was anyone off work for more than 7 days? It takes a few seconds.</span></div><button class="btn pri" data-rdcheck="${l[0].id}">Answer now</button></div>`;
}
document.addEventListener('click', e => { const b = e.target.closest('[data-rdcheck]'); if (!b) return; e.stopPropagation(); const i = DB.incidents.find(x => x.id === b.dataset.rdcheck); if (i) riddorDialog(i); }, true);
// ---------- 3. site comparison (Level 2, Level 3 and Amie) ----------
const SITES_TOOL = { n: 'Site comparison', d: 'Every site side by side: compliance score, what is overdue and accidents this year. Tap a site to switch to it.', stat: () => { const r = siteRows(), low = r.filter(x => x.pct < 60).length; return low ? [`${plural(low, 'site')} at risk`, 'over'] : [`${plural(r.length, 'site')} compared`]; } };
function siteRows() {
  const keep = S.site, yr = new Date().getFullYear(), out = [];
  try {
    for (const s of DB.sites) {
      S.site = s.id;
      const sc = score(), docs = mine().filter(d => d.folder_id !== 'up'), ov = docs.filter(d => status(d)[0] === 'over').length;
      const al = DB.actions.filter(a => siteOk(a) && a.status !== 'done' && a.due_on && days(a.due_on) < 0).length;
      const wk = weekItems().filter(o => o.k === 'over').length;
      const acc = DB.incidents.filter(i => siteOk(i) && i.incident_type !== 'Hazard' && parse(i.occurred_on)?.getFullYear() === yr).length;
      out.push({ s, pct: sc.parts.length ? sc.pct : null, docs: docs.length, ov, al, wk, acc });
    }
  } finally { S.site = keep; }
  return out.sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
}

// ---------- 4. toolbox talks ----------
const TOOLBOX_TOOL = { n: 'Toolbox talks', d: 'Short safety briefings given to staff: the topic, who gave it, who attended and their signatures. A printable attendance sheet for each talk.', stat: () => { const y = DB.talks.filter(t => siteOk(t) && days(t.given_on) >= -90).length; return [y ? `${plural(y, 'talk')} in the last 3 months` : 'Record your first talk']; } };
function talkDialog(t = {}) {
  const ps = people(), att = DB.attendees.filter(a => a.talk_id === t.id);
  const docs = mine().filter(d => d.folder_id !== 'up' && !d.hidden);
  dialog(t.id ? 'Edit toolbox talk' : 'Record a toolbox talk', `<label for="tbt-t">Topic</label><input id="tbt-t" value="${esc(t.title || '')}" placeholder="e.g. Manual handling: lifting stock safely">
    <div class="two"><div><label for="tbt-d">Date</label><input id="tbt-d" type="date" value="${t.given_on || iso(todayD())}"></div><div><label for="tbt-b">Given by</label><input id="tbt-b" value="${esc(t.given_by || meName())}"></div></div>
    ${siteSelect('tbt-site', t.site_id ?? defSite())}
    <label for="tbt-doc">Based on a document <span class="muted">(optional)</span></label><select id="tbt-doc"><option value="">None</option>${docs.map(d => `<option value="${d.id}" ${t.document_id === d.id ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}</select>
    <label for="tbt-n">Key points covered <span class="muted">(optional)</span></label><textarea id="tbt-n" rows="3" placeholder="e.g. Plan the lift, keep the load close, ask for help over 25 kg">${esc(t.notes || '')}</textarea>
    ${t.id ? '' : `<label>Who attended?</label><div class="rp-box">${ps.length ? ps.map(p => `<label class="chk"><input type="checkbox" data-tba="${p.id}" data-tban="${esc(p.name)}"> ${esc(p.name)}${p.job_role ? ` <span class="muted">· ${esc(p.job_role)}</span>` : ''}</label>`).join('') : '<p class="muted" style="margin:4px 2px">No staff on the list yet.</p>'}</div>
    <label for="tbt-x">Anyone else <span class="muted">(names, one per line)</span></label><textarea id="tbt-x" rows="2"></textarea>`}
    ${t.id ? `<p class="muted" style="font-size:14px">${plural(att.length, 'attendee')}, ${att.filter(a => a.signed_at).length} signed.</p><label class="chk"><input type="checkbox" id="tbt-del"> Delete this talk</label>` : ''}`, t.id ? 'Save' : 'Save and collect signatures', async () => {
    if (t.id && $('#tbt-del')?.checked) { must(await sb.from('toolbox_talks').delete().eq('id', t.id)); toast('Deleted'); return reload(); }
    const title = $('#tbt-t').value.trim(); if (!title) throw new Error('Enter the topic');
    const row = { client_id: S.client, title, given_on: $('#tbt-d').value || iso(todayD()), given_by: $('#tbt-b').value.trim() || null, site_id: siteVal('tbt-site'), document_id: $('#tbt-doc').value || null, notes: $('#tbt-n').value.trim() || null };
    if (t.id) { must(await sb.from('toolbox_talks').update(row).eq('id', t.id)); toast('Saved'); return reload(); }
    const names = [...$$('[data-tba]').filter(x => x.checked).map(x => ({ staff_id: x.dataset.tba, name: x.dataset.tban })), ...$('#tbt-x').value.split('\n').map(x => x.trim()).filter(Boolean).map(name => ({ staff_id: null, name }))];
    if (!names.length) throw new Error('Tick or add at least one person who attended');
    const tk = must(await sb.from('toolbox_talks').insert({ ...row, created_by: S.me.id }).select().single());
    must(await sb.from('toolbox_attendees').insert(names.map(n => ({ ...n, talk_id: tk.id }))));
    log(`${meName()} recorded a toolbox talk: ${title}`); await reload(); signSheet(tk.id); return false;   // keep the window open for signatures
  });
}
// pass the phone round: each person signs on screen
function signSheet(id) {
  const t = DB.talks.find(x => x.id === id); if (!t) return;
  const att = DB.attendees.filter(a => a.talk_id === id);
  dialog(`Signatures: ${t.title}`, `<p class="muted" style="margin:0 0 10px">Pass the phone or tablet round. Each person signs with their finger, then taps Save.</p>${att.map(a => `<div class="sg-row" data-sg="${a.id}"><div class="sg-h"><b>${esc(a.name)}</b>${a.signed_at ? `<span class="st ok">Signed</span>` : ''}</div>${a.signed_at ? `<img class="sg-img" src="${a.signature}" alt="Signature of ${esc(a.name)}">` : `<canvas class="sg-pad" width="600" height="180" aria-label="Signature pad for ${esc(a.name)}"></canvas><div class="sg-b"><button class="btn" type="button" data-sgclear="${a.id}">Clear</button><button class="btn pri" type="button" data-sgsave="${a.id}">Save signature</button></div>`}</div>`).join('')}`, 'Done', async () => { await reload(); }, { noCancel: true });
  setTimeout(() => $$('.sg-pad').forEach(padInit), 50);
}
function padInit(c) {
  const x = c.getContext('2d'); x.lineWidth = 3.2; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0d1220';
  let down = false, last = null; c.dataset.ink = '';
  const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener('pointerdown', e => { down = true; last = pt(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
  c.addEventListener('pointermove', e => { if (!down) return; const p = pt(e); x.beginPath(); x.moveTo(...last); x.lineTo(...p); x.stroke(); last = p; c.dataset.ink = '1'; });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => c.addEventListener(ev, () => { down = false; }));
}
document.addEventListener('click', async e => {
  const cl = e.target.closest('[data-sgclear]'), sv = e.target.closest('[data-sgsave]');
  if (cl) { const c = cl.closest('.sg-row').querySelector('canvas'); c.getContext('2d').clearRect(0, 0, c.width, c.height); c.dataset.ink = ''; return; }
  if (!sv) return;
  const row = sv.closest('.sg-row'), c = row.querySelector('canvas');
  if (!c.dataset.ink) return toast('Sign in the box first');
  // shrink to a small image before saving
  const o = document.createElement('canvas'); o.width = 300; o.height = 90; const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, 300, 90); ox.drawImage(c, 0, 0, 300, 90);
  const url = o.toDataURL('image/png');
  try {
    must(await sb.from('toolbox_attendees').update({ signature: url, signed_at: new Date().toISOString() }).eq('id', sv.dataset.sgsave));
    const a = DB.attendees.find(x => x.id === sv.dataset.sgsave); if (a) { a.signature = url; a.signed_at = new Date().toISOString(); }
    row.innerHTML = `<div class="sg-h"><b>${esc(a?.name || '')}</b><span class="st ok">Signed</span></div><img class="sg-img" src="${url}" alt="">`; toast('Signed');
  } catch (er) { fail(er, 'Could not save the signature'); }
}, true);
function printTalk(id) {
  const t = DB.talks.find(x => x.id === id); if (!t) return; const att = DB.attendees.filter(a => a.talk_id === id), cl = client();
  const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print');
  w.document.write(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>Toolbox talk: ${esc(t.title)}</title><style>
    @page{size:A4;margin:14mm}body{font-family:Montserrat,Segoe UI,Arial,sans-serif;color:#0d1220;margin:0}h1{font-size:22px;margin:0 0 4px}.m{color:#56607a;margin:0 0 14px}
    table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #c9d2e3;padding:8px;text-align:left;font-size:13px;vertical-align:middle}th{background:#eef3fb}
    td img{height:40px}.box{border:1px solid #c9d2e3;border-radius:8px;padding:10px 12px;font-size:13px;white-space:pre-wrap}.f{margin-top:18px;font-size:11px;color:#56607a}</style></head><body>
    <h1>Toolbox talk: ${esc(t.title)}</h1><p class="m">${esc(cl?.name || '')}${t.site_id ? ' · ' + esc(siteName(t.site_id)) : ''} · ${fmtS(t.given_on)} · Given by ${esc(t.given_by || '')}</p>
    ${t.notes ? `<b style="font-size:13px">Key points covered</b><div class="box">${esc(t.notes)}</div>` : ''}${t.document_id ? `<p style="font-size:13px">Based on: ${esc(DB.docs.find(d => d.id === t.document_id)?.title || '')}</p>` : ''}
    <table><thead><tr><th style="width:5%">#</th><th style="width:40%">Name</th><th>Signature</th><th style="width:20%">Signed</th></tr></thead><tbody>
    ${att.map((a, n) => `<tr><td>${n + 1}</td><td>${esc(a.name)}</td><td>${a.signature ? `<img src="${a.signature}" alt="">` : ''}</td><td>${a.signed_at ? fmt(new Date(a.signed_at)) : ''}</td></tr>`).join('')}
    </tbody></table><p class="f">Recorded in the Bluejai client portal. ${plural(att.filter(a => a.signed_at).length, 'signature')} of ${att.length}.</p>
    <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`); w.document.close();
}

// ---------- 5. calendar subscription ----------
async function calendarDialog() {
  let tok; try { const { data, error } = await sb.rpc('my_calendar_token'); if (error) throw error; tok = data; } catch (e) { return fail(e, 'Could not make your calendar link'); }
  const host = (window.PORTAL_CONFIG?.supabaseUrl || '').replace(/^https:\/\//, ''), https = `https://${host}/functions/v1/calendar?t=${tok}`, webcal = `webcal://${host}/functions/v1/calendar?t=${tok}`;
  dialog('Add to your calendar', `<p style="margin:0 0 10px">See visits, due dates${isL1() ? '' : ', document reviews, actions and training expiry'} in your own calendar. It updates by itself every few hours.</p>
    <div class="cal-opts"><a class="btn" href="https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent('Bluejai health and safety')}" target="_blank" rel="noopener">Outlook (work or Microsoft 365)</a>
    <a class="btn" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}" target="_blank" rel="noopener">Google Calendar</a>
    <a class="btn" href="${webcal}">iPhone, iPad or Mac</a></div>
    <label for="cal-l">Or copy your private link</label><div class="cal-copy"><input id="cal-l" readonly value="${esc(https)}"><button class="btn" type="button" id="cal-c">Copy</button></div>
    <p class="muted" style="font-size:13px;margin:10px 0 0">This link is private to you. Don't share it. If you think someone else has it, <button type="button" class="linkbtn" id="cal-r">make a new link</button> and the old one stops working.</p>`, 'Close', async () => {}, { noCancel: true });
  $('#cal-c').onclick = async () => { try { await navigator.clipboard.writeText(https); toast('Link copied'); } catch (_) { $('#cal-l').select(); } };
  $('#cal-r').onclick = async () => { const { error } = await sb.rpc('my_calendar_token', { reset: true }); if (error) return fail(error); toast('New link made. Add it to your calendar again.'); calendarDialog(); };
}

// ---------- wiring: data, tools, pages ----------
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    DB.talks = []; DB.attendees = [];
    if (S.client && !(typeof isL1 === 'function' && isL1())) {
      const t = await sb.from('toolbox_talks').select('*').eq('client_id', S.client).order('given_on', { ascending: false });
      DB.talks = t.error ? [] : t.data || [];
      if (DB.talks.length) { const a = await sb.from('toolbox_attendees').select('*').in('talk_id', DB.talks.map(x => x.id)); DB.attendees = a.error ? [] : a.data || []; }
      TOOLS.toolbox = TOOLBOX_TOOL;
    } else delete TOOLS.toolbox;
    if (DB.sites.length > 1 && !(typeof isL1 === 'function' && isL1())) TOOLS.sites = SITES_TOOL; else delete TOOLS.sites;
  }; }

{ const _rt = renderTool; renderTool = function () {
    const B = $('#tl-btns'), Y = $('#tl-body'), con = isAdv() || canContribute();
    if (S.tool === 'toolbox') {
      const t = TOOLBOX_TOOL; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
      B.innerHTML = con ? `<button class="btn pri" id="tb-new">Record a toolbox talk</button>` : '';
      const l = DB.talks.filter(siteOk);
      Y.innerHTML = l.length ? `<div class="card">${l.map(k => { const at = DB.attendees.filter(a => a.talk_id === k.id), sg = at.filter(a => a.signed_at).length; return `<div class="inv"><div class="inv-t"><b>${esc(k.title)}</b><small class="muted">${fmtS(k.given_on)}${k.site_id ? ' · ' + esc(siteName(k.site_id)) : ''}${k.given_by ? ' · Given by ' + esc(k.given_by) : ''}</small></div><span class="st ${sg === at.length ? 'ok' : 'soon'}">${sg} of ${at.length} signed</span>${con && sg < at.length ? `<button class="btn" data-tbsign="${k.id}">Collect signatures</button>` : ''}<button class="btn" data-tbprint="${k.id}">${ic('print', 16)} Print</button>${con ? `<button class="btn" data-tbedit="${k.id}">Edit</button>` : ''}</div>`; }).join('')}</div>`
        : `<div class="empty-big"><b>No toolbox talks yet</b>Record a short safety briefing, tick who attended, and pass the phone round for signatures. It's good evidence of informal training.</div>`;
      if (con) $('#tb-new').onclick = () => talkDialog();
      return;
    }
    if (S.tool === 'sites') {
      const t = SITES_TOOL; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d; B.innerHTML = '';
      const r = siteRows();
      Y.innerHTML = `<div class="sc-grid">${r.map(x => { const c = x.pct == null ? '' : x.pct >= 85 ? 'good' : x.pct >= 60 ? 'warn' : 'bad'; return `<button class="sc-card ${c}" data-scsite="${x.s.id}"><div class="sc-h"><b>${esc(x.s.name)}</b><span class="sc-p">${x.pct == null ? '–' : x.pct + '%'}</span></div><div class="sc-bar"><i style="width:${x.pct ?? 0}%"></i></div><dl><div><dt>Overdue items</dt><dd class="${x.wk ? 'r' : ''}">${x.wk}</dd></div><div><dt>Documents overdue</dt><dd class="${x.ov ? 'r' : ''}">${x.ov}</dd></div><div><dt>Actions late</dt><dd class="${x.al ? 'r' : ''}">${x.al}</dd></div><div><dt>Accidents this year</dt><dd>${x.acc}</dd></div></dl></button>`; }).join('')}</div><p class="muted" style="font-size:14px">Lowest scores first. Documents and records marked "All sites" count towards every site.</p>`;
      return;
    }
    _rt();
    if (S.tool === 'accidents') { const b = riddorBanner(); if (b) Y.insertAdjacentHTML('afterbegin', b); }
    if (S.tool === 'week') B.insertAdjacentHTML('beforeend', `<button class="btn" id="cal-add">${ic('cal', 16)} Add to my calendar</button>`);
    if (S.tool === 'week') $('#cal-add').onclick = calendarDialog;
  }; }
document.addEventListener('click', e => {
  const p = e.target.closest('[data-tbprint]'), s = e.target.closest('[data-tbsign]'), ed = e.target.closest('[data-tbedit]'), sc = e.target.closest('[data-scsite]');
  if (p) { e.stopPropagation(); printTalk(p.dataset.tbprint); } else if (s) { e.stopPropagation(); signSheet(s.dataset.tbsign); }
  else if (ed) { e.stopPropagation(); talkDialog(DB.talks.find(t => t.id === ed.dataset.tbedit)); }
  else if (sc) { e.stopPropagation(); S.site = sc.dataset.scsite; store.set('portal-site-' + S.client, S.site); toast('Showing ' + siteName(S.site)); location.hash = 'home'; render(); }
}, true);

// home page: the 7-day check banner (everyone who can answer, Level 1 included), and a calendar link on Visits
{ const _rh = renderHome; renderHome = function () {
    _rh(); if (!client()) return;
    let b = $('#rd-home'); if (!b) { b = document.createElement('div'); b.id = 'rd-home'; $('#quick').after(b); }
    b.innerHTML = riddorBanner();
  }; }
{ const _rv = typeof renderVisits === 'function' ? renderVisits : null;
  if (_rv) renderVisits = function () { _rv(); const bar = $('#v-visits .bar'); if (bar && !$('#cal-v')) { bar.insertAdjacentHTML('beforeend', `<button class="btn" id="cal-v">${ic('cal', 16)} Add to my calendar</button>`); $('#cal-v').onclick = calendarDialog; } }; }
