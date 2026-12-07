// ===== Tools 2: inspections, equipment register, emergency information, exports =====
Object.assign(DB, { itypes: [], insps: [], equip: [], eqchecks: [], emerg: [], econtacts: [] });
Object.assign(ICO, {
  insp: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3h6v3H9zM9 12l2 2 4-4"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  siren: '<path d="M6 18v-6a6 6 0 0 1 12 0v6"/><path d="M4 18h16v3H4zM12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4"/>',
  up: '<path d="M12 20V9m0 0-4 4m4-4 4 4M5 4h14"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  drop: '<path d="M12 3s7 7.5 7 12a7 7 0 0 1-14 0c0-4.5 7-12 7-12z"/>', bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', flame: '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8a7 7 0 0 0 7 7z"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'
});
Object.assign(TOOL_ICONS, { inspections: 'insp', equipment: 'wrench', emergency: 'siren' });

// ---------- helpers ----------
const INTERVALS = [[7, 'Every week'], [30, 'Every month'], [90, 'Every 3 months'], [182, 'Every 6 months'], [365, 'Every year'], [425, 'Every 14 months'], [1095, 'Every 3 years'], [1825, 'Every 5 years']];
const intervalLabel = d => (INTERVALS.find(i => i[0] === d) || [0, `Every ${d} days`])[1];
const intervalSelect = (id, val) => `<select id="${id}">${INTERVALS.map(([d, l]) => `<option value="${d}" ${+val === d ? 'selected' : ''}>${l}</option>`).join('')}${val && !INTERVALS.some(i => i[0] === +val) ? `<option value="${val}" selected>Every ${val} days</option>` : ''}</select>`;
const plusDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function dueSt(due) {
  if (!due) return ['draft', 'Not done yet'];
  const n = days(due);
  if (n < 0) return ['over', `${plural(-n, 'day')} overdue`];
  if (n === 0) return ['soon', 'Due today'];
  if (n <= 30) return ['soon', `Due in ${plural(n, 'day')}`];
  return ['ok', 'Up to date'];
}
const RES = { pass: ['ok', 'Pass'], advisory: ['soon', 'Pass with advisories'], fail: ['over', 'Fail'] };
const rank = k => ({ over: 0, draft: 1, soon: 2, ok: 3 }[k] ?? 4);
function csvDownload(name, head, rows) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const body = [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv' }));
  a.download = `${safeName(client()?.name || 'Client')} ${name} ${iso(todayD())}.csv`; document.body.appendChild(a); a.click(); a.remove();
}
async function openFile(path, name) { try { window.open(await signedUrl(path), '_blank', 'noopener'); } catch (e) { fail(e, 'Could not open the file'); } }
const sitePick = (id, val) => DB.sites.length > 1 ? `<label for="${id}">Site</label><select id="${id}">${DB.sites.map(s => `<option value="${s.id}" ${val === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : '';
const siteOne = () => S.site !== 'all' ? S.site : DB.sites[0]?.id || null;

// ---------- data ----------
const _loadClient = loadClient;
loadClient = async function () {
  await _loadClient();
  const c = S.client; if (!c) return;
  const q = t => sb.from(t).select('*').eq('client_id', c);
  const r = await Promise.all([q('inspection_types').order('sort').order('name'), q('inspections').order('inspected_on', { ascending: false }),
    q('equipment').order('category').order('name'), q('equipment_checks').order('checked_on', { ascending: false }).limit(1000),
    q('emergency_info'), q('emergency_contacts').order('sort').order('created_at')]);
  // if the upgrade has not been run yet, the portal still works without these tools
  [DB.itypes, DB.insps, DB.equip, DB.eqchecks, DB.emerg, DB.econtacts] = r.map(x => x.error ? [] : (x.data || []));
};

// state of an inspection type: worst site wins when several sites are shown
function typeState(t) {
  const sites = S.site === 'all' ? (DB.sites.length ? DB.sites.map(s => s.id) : [null]) : [S.site];
  let worst = null;
  for (const sid of sites) {
    const last = DB.insps.find(i => i.type_id === t.id && (!sid || !i.site_id || i.site_id === sid));
    const next = last ? plusDays(last.inspected_on, t.interval_days) : null;
    const st = { last, next, sid, k: dueSt(next) };
    if (!worst || rank(st.k[0]) < rank(worst.k[0]) || (st.next && worst.next && st.next < worst.next && rank(st.k[0]) === rank(worst.k[0]))) worst = st;
  }
  return worst;
}
const eqState = e => !e.in_service ? ['over', 'Out of service'] : dueSt(e.next_due);
const eqList = () => DB.equip.filter(siteOk);

// ---------- standard lists ----------
const INSP_TEMPLATES = [
  ['Fire alarm weekly test', 'Test a different call point each week and note which one.', 7, 1, ["Call point tested (say which one in the notes)", "Alarm heard throughout the building", "Panel back to normal with no faults showing"]],
  ['Fire alarm service', 'Six-monthly service by a competent engineer.', 182, 1, ["Service certificate received", "Any faults listed are fixed or added as actions"]],
  ['Emergency lighting monthly test', 'Quick function test of every emergency light.', 30, 1, ["Every emergency light came on", "No damaged or missing fittings", "Charging lights showing on every unit"]],
  ['Emergency lighting annual test', 'Full-duration test by a competent person.', 365, 1, ["Full-duration test completed", "Certificate received"]],
  ['Fire extinguisher service', 'Annual service by a competent engineer.', 365, 1, ["Every extinguisher serviced and tagged", "Certificate received"]],
  ['Fire extinguisher monthly check', 'In place, gauge in the green, seal and pin intact.', 30, 0, ["Every extinguisher in its place and easy to see", "Gauges in the green", "Pins and seals intact", "Signs in place"]],
  ['Fire doors', 'Closers work, seals and gaps OK, nothing wedged open.', 90, 1, ["Doors close fully on their own", "Seals and strips undamaged", "Gaps around the door small and even", "Hinges secure with no missing screws", "Not wedged or propped open", "Fire door signs in place"]],
  ['Escape routes and final exits', 'Routes clear, exit doors open easily, signs in place.', 7, 0, ["Escape routes clear", "Final exit doors open easily from inside", "Exit signs in place and lit", "Assembly point clear"]],
  ['Fixed electrical installation (EICR)', 'Periodic inspection of fixed wiring and boards.', 1825, 1, ["Overall result satisfactory", "Certificate received", "Any C1 or C2 items fixed or added as actions"]],
  ['Portable appliance testing (PAT)', 'Inspection and testing of portable electrical equipment.', 365, 0, ["All items tested and labelled", "Failed items taken out of use"]],
  ['Gas safety check', 'Annual check of gas appliances and pipework.', 365, 0, ["Gas safety record received", "Any faults fixed"]],
  ['Legionella temperature checks', 'Monthly hot and cold water temperature checks.', 30, 0, ["Hot water reaches 50°C within one minute", "Cold water below 20°C after two minutes", "Little-used outlets flushed", "Readings written down"]],
  ['Asbestos re-inspection', 'Check the condition of known or presumed asbestos.', 365, 0, ["Known asbestos in the same condition as last time", "No new damage found", "Warning labels in place"]],
  ['Roller shutter doors', 'Service and safety check of powered doors.', 365, 0, ["Service completed", "Safety edges and stop buttons work"]],
  ['Racking inspection', 'Expert racking inspection.', 365, 0, ["No damaged uprights or beams", "Load signs in place", "Beam locks fitted"]],
  ['Workplace inspection', 'General walk-round of the workplace and welfare areas.', 30, 1, ["Walkways and floors clear and in good condition", "Lighting working", "Welfare areas clean", "First aid kit stocked", "Fire exits clear", "PPE available and being worn", "Chemicals stored correctly", "Good housekeeping"]]
];
const EQ_CATS = [
  ['Vehicle lifts and ramps', 182, 'LOLER thorough examination'], ['Compressors and air receivers', 365, 'Pressure systems (PSSR) examination'],
  ['Spray booths and extraction (LEV)', 425, 'LEV thorough examination and test'], ['Forklift trucks', 365, 'LOLER thorough examination'],
  ['Pallet trucks', 365, 'Service and inspection'], ['Jacks, hoists and lifting accessories', 182, 'LOLER thorough examination'],
  ['Ladders and steps', 90, 'Detailed visual inspection'], ['Power tools', 90, 'Inspection and PAT'],
  ['Welding equipment', 365, 'Inspection and test'], ['Other equipment', 365, 'Inspection']
];
const catInterval = c => (EQ_CATS.find(x => x[0] === c) || [0, 365])[1];

// ---------- tool list (in the order shown in the menu) ----------
{
  const old = { ...TOOLS }; for (const k of Object.keys(TOOLS)) delete TOOLS[k];
  const add = (k, v) => { TOOLS[k] = v; };
  add('actions', old.actions);
  add('inspections', { n: 'Inspections', d: 'Fire doors, fire alarm, electrics and more. See what is due, record an inspection in a few taps, and anything that fails becomes an action.', stat: () => { if (!DB.itypes.length) return ['Set up inspections']; const s = DB.itypes.map(t => typeState(t).k[0]), ov = s.filter(k => k === 'over').length, so = s.filter(k => k === 'soon').length, nr = s.filter(k => k === 'draft').length; return ov ? [`${ov} overdue${so ? ' · ' + so + ' due soon' : ''}`, 'r'] : so ? [`${so} due in 30 days`, 'w'] : nr ? [`${nr} not done yet`, 'w'] : ['All up to date']; } });
  add('equipment', { n: 'Equipment register', d: 'Lifts, compressors, booths, ladders and other equipment, with when each one is next due for inspection.', stat: () => { const l = eqList(); if (!l.length) return ['Add your equipment']; const ov = l.filter(e => eqState(e)[0] === 'over').length, so = l.filter(e => eqState(e)[0] === 'soon').length; return ov ? [`${ov} overdue or out of service`, 'r'] : so ? [`${so} due in 30 days`, 'w'] : [`${plural(l.length, 'item')}, all in date`]; } });
  add('emergency', { n: 'Emergency information', d: 'Who to call, where to turn off the water, electricity and gas, the muster point and the site plan. Everything in one place, ready to print.', stat: () => { const sid = siteOne(), e = DB.emerg.find(x => x.site_id === sid); return e ? ['Ready to view or print'] : ['Not set up yet', 'w']; } });
  add('accidents', old.accidents); add('dates', old.dates); add('training', old.training); add('signoff', old.signoff);
  add('coshh', old.coshh); add('contractors', old.contractors); add('pack', old.pack);
}

// ---------- compliance score: add inspections and equipment ----------
const _score = score;
score = function () {
  const s = _score(), parts = s.parts.slice();
  if (DB.itypes.length) parts.push(['Inspections up to date', DB.itypes.filter(t => ['ok', 'soon'].includes(typeState(t).k[0])).length / DB.itypes.length, '#inspections']);
  const eq = eqList(); if (eq.length) parts.push(['Equipment in date', eq.filter(e => ['ok', 'soon'].includes(eqState(e)[0])).length / eq.length, '#equipment']);
  return { pct: parts.length ? Math.round(parts.reduce((a, p) => a + p[1], 0) / parts.length * 100) : 100, parts };
};

// ---------- rendering ----------
const _renderTool = renderTool;
renderTool = function () {
  const k = S.tool;
  if (!['inspections', 'equipment', 'emergency'].includes(k)) { _renderTool(); extraButtons(k); return; }
  const t = TOOLS[k];
  $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
  if (k === 'inspections') renderInspections(); else if (k === 'equipment') renderEquipment(); else renderEmergency();
};
const btnH = (id, label, pri = true, icon = '') => `<button class="btn ${pri ? 'pri' : ''}" id="${id}">${icon ? ic(icon, 18) + ' ' : ''}${label}</button>`;

// export buttons on the existing actions and accidents pages
function extraButtons(k) {
  const B = $('#tl-btns');
  if (k === 'actions') {
    B.insertAdjacentHTML('beforeend', btnH('t-acx', 'Export', false, 'dl'));
    $('#t-acx').onclick = () => csvDownload('actions', ['Action', 'Priority', 'Owner', 'Due', 'Status', 'Source', 'Site'], DB.actions.filter(siteOk).map(a => [a.title, a.priority || '', a.owner || '', a.due_on || '', actSt(a)[1], a.source || '', siteName(a.site_id)]));
  }
  if (k === 'accidents') {
    B.insertAdjacentHTML('beforeend', btnH('t-icx', 'Export', false, 'dl'));
    $('#t-icx').onclick = () => csvDownload('accidents', ['Reference', 'Type', 'Severity', 'Date', 'Where', 'Injury', 'What happened', 'RIDDOR', 'Status', 'Site'], DB.incidents.filter(siteOk).map(i => [i.ref || '', i.incident_type, i.severity || '', i.occurred_on, i.location || '', i.injury || '', i.description, i.riddor ? 'Possibly' : 'No', i.status, siteName(i.site_id)]));
  }
}

// ===== Inspections =====
function renderInspections() {
  const B = $('#tl-btns'), Y = $('#tl-body'), man = canManage(), con = canContribute();
  if (!DB.itypes.length) {
    B.innerHTML = '';
    Y.innerHTML = man ? `<div class="card setup"><h3>Choose the inspections for ${esc(client()?.name || 'this client')}</h3><p class="muted">Tick the ones that apply. You can change these or add your own at any time.</p><div class="tick-list">${INSP_TEMPLATES.map((x, i) => `<label class="chk tick"><input type="checkbox" data-tpl="${i}" ${x[3] ? 'checked' : ''}><span><b>${esc(x[0])}</b><small>${esc(intervalLabel(x[2]))} · ${esc(x[1])}</small></span></label>`).join('')}</div><button class="btn pri" id="i-setup">Save and start</button></div>`
      : `<div class="empty-big"><b>No inspections set up yet</b>${esc(SET.adviser_name)} will set these up for you.</div>`;
    if (man) $('#i-setup').onclick = async e => {
      const rows = $$('[data-tpl]').filter(x => x.checked).map((x, n) => { const t = INSP_TEMPLATES[+x.dataset.tpl]; return { client_id: S.client, name: t[0], description: t[1], interval_days: t[2], questions: t[4] || [], sort: n }; });
      if (!rows.length) return toast('Tick at least one inspection');
      busy(e.target, true, 'Saving…'); try { must(await sb.from('inspection_types').insert(rows)); log(`${meName()} set up inspections`); toast('Inspections set up'); await reload(); } catch (x) { fail(x); busy(e.target, false); }
    };
    return;
  }
  B.innerHTML = (con ? btnH('i-rec', 'Record an inspection') : '') + (man ? btnH('i-choose', 'Choose inspections', false) : '') + btnH('i-x', 'Export', false, 'dl');
  const list = DB.itypes.map(t => ({ t, s: typeState(t) })).sort((a, b) => rank(a.s.k[0]) - rank(b.s.k[0]) || (a.s.next || '') .localeCompare(b.s.next || '') || a.t.sort - b.t.sort);
  const n = k => list.filter(x => x.s.k[0] === k).length;
  Y.innerHTML = `<div class="stats"><div class="stat ${n('over') ? 'bad' : ''}"><b>${n('over')}</b><span>Overdue</span></div><div class="stat"><b>${n('soon')}</b><span>Due in the next 30 days</span></div><div class="stat"><b>${n('ok')}</b><span>Up to date</span></div>${n('draft') ? `<div class="stat"><b>${n('draft')}</b><span>Not done yet</span></div>` : ''}</div>
  <div class="igrid">${list.map(({ t, s }) => { const recs = DB.insps.filter(i => i.type_id === t.id && siteOk(i)).length, r = s.last ? RES[s.last.result] : null;
    return `<div class="icard ${s.k[0]}"><div class="ih"><b>${esc(t.name)}</b><span class="st ${s.k[0]}">${s.k[1]}</span></div><p>${esc(t.description || '')}</p><div class="idates"><span><small>Last done</small><b>${s.last ? fmtS(s.last.inspected_on) : '–'}</b>${r ? `<em class="r-${r[0]}">${r[1]}</em>` : ''}</span><span><small>Next due</small><b>${s.next ? fmtS(s.next) : 'Record the first one'}</b><em class="muted">${esc(intervalLabel(t.interval_days))}</em></span></div>${S.site === 'all' && DB.sites.length > 1 && s.sid && s.k[0] !== 'ok' ? `<small class="muted">${esc(siteName(s.sid))} needs it soonest</small>` : ''}<div class="calbtns">${con ? `<button class="btn pri" data-irec="${t.id}">Record</button>` : ''}<button class="btn" data-ihist="${t.id}">History${recs ? ' · ' + recs : ''}</button></div></div>`; }).join('')}</div>`;
  if (con) $('#i-rec').onclick = () => recordDialog({ kind: 'insp' });
  if (man) $('#i-choose').onclick = chooseInspections;
  $('#i-x').onclick = () => csvDownload('inspections', ['Inspection', 'How often', 'Last done', 'Result', 'Next due', 'Status'], list.map(({ t, s }) => [t.name, intervalLabel(t.interval_days), s.last?.inspected_on || '', s.last ? RES[s.last.result][1] : '', s.next || '', s.k[1]]));
}

function chooseInspections() {
  const have = DB.itypes, missing = INSP_TEMPLATES.filter(x => !have.some(t => t.name === x[0]));
  dialog('Choose inspections', `<p class="muted" style="margin:0">Change how often each one is due, remove any that don't apply, or add more.</p>
   <h4 class="dh">In use</h4>${have.map(t => `<div class="irow"><span><b>${esc(t.name)}</b></span>${intervalSelect('iv-' + t.id, t.interval_days)}<label class="chk sm"><input type="checkbox" data-rm="${t.id}"> Remove</label><button type="button" class="pill-btn iq" data-iq="${t.id}">Checklist · ${(t.questions || []).length}</button></div>`).join('')}
   ${missing.length ? `<h4 class="dh">Add from the standard list</h4>${missing.map(x => `<label class="chk"><input type="checkbox" data-addtpl="${INSP_TEMPLATES.indexOf(x)}"> ${esc(x[0])} <small class="muted">(${esc(intervalLabel(x[2]))})</small></label>`).join('')}` : ''}
   <h4 class="dh">Add your own</h4><div class="two"><div><label for="ic-n">Name</label><input id="ic-n" placeholder="e.g. Spray booth filter check"></div><div><label for="ic-i">How often</label>${intervalSelect('ic-i', 30)}</div></div>
   <p class="sample">Removing an inspection also removes its records.</p>`, 'Save', async () => {
    const rm = $$('[data-rm]').filter(x => x.checked).map(x => x.dataset.rm);
    if (rm.length && !confirmText(`Remove ${plural(rm.length, 'inspection')} and their records?`)) return false;
    for (const t of have) { if (rm.includes(t.id)) continue; const v = +$('#iv-' + t.id).value; if (v !== t.interval_days) must(await sb.from('inspection_types').update({ interval_days: v }).eq('id', t.id)); }
    if (rm.length) must(await sb.from('inspection_types').delete().in('id', rm));
    let sort = have.length;
    const adds = $$('[data-addtpl]').filter(x => x.checked).map(x => { const t = INSP_TEMPLATES[+x.dataset.addtpl]; return { client_id: S.client, name: t[0], description: t[1], interval_days: t[2], questions: t[4] || [], sort: sort++ }; });
    const own = $('#ic-n').value.trim(); if (own) adds.push({ client_id: S.client, name: own, interval_days: +$('#ic-i').value, sort: sort++ });
    if (adds.length) must(await sb.from('inspection_types').insert(adds));
    toast('Inspections updated'); await reload();
  });
}
// a second, plain confirmation inside our own dialog (no browser pop-ups)
function confirmText(msg) { const e = $('#g-err'); if (e.dataset.ok === msg) { e.dataset.ok = ''; return true; } e.textContent = msg + ' Press Save again to confirm.'; e.dataset.ok = msg; e.classList.remove('hide'); return false; }

// ===== record an inspection or equipment check (one dialog for both) =====
function recordDialog({ kind, id }) {
  const isEq = kind === 'eq', items = isEq ? eqList() : DB.itypes;
  if (!items.length) return toast(isEq ? 'Add equipment first' : 'Set up inspections first');
  const cur = id ? items.find(x => x.id === id) : null;
  const label = x => isEq ? `${x.name}${x.ref ? ' (' + x.ref + ')' : ''}` : x.name;
  dialog(isEq ? 'Record a check' : 'Record an inspection', `
   <label for="rc-w">${isEq ? 'Equipment' : 'Inspection'}</label><select id="rc-w">${items.map(x => `<option value="${x.id}" ${cur?.id === x.id ? 'selected' : ''}>${esc(label(x))}</option>`).join('')}</select>
   ${isEq ? '' : sitePick('rc-site', siteOne())}
   <div id="rc-q"></div>
   <label>Result</label><div class="res-pick" role="radiogroup" aria-label="Result">${Object.entries(RES).map(([v, [k, l]], i) => `<label class="rp r-${k}"><input type="radio" name="rc-r" value="${v}" ${i === 0 ? 'checked' : ''}><span>${v === 'pass' ? '✓' : v === 'fail' ? '✗' : '!'}</span>${l}</label>`).join('')}</div>
   <div class="two"><div><label for="rc-d">Date</label><input id="rc-d" type="date" value="${iso(todayD())}" max="${iso(todayD())}"></div><div><label for="rc-b">Done by</label><input id="rc-b" value="${esc(meName())}"></div></div>
   <label for="rc-n">Notes <span class="muted">(optional)</span></label><textarea id="rc-n" placeholder="Anything found, or which call point was tested"></textarea>
   <label for="rc-f">Certificate or report <span class="muted">(optional)</span></label><input id="rc-f" type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,image/*">
   <div id="rc-fix" class="fixbox hide"><label class="chk"><input type="checkbox" id="rc-act" checked> Add an action to put it right</label><input id="rc-at" placeholder="What needs doing?"><div class="two"><div><label for="rc-ad">Fix by</label><input id="rc-ad" type="date"></div><div><label for="rc-ao">Who will do it</label><input id="rc-ao" placeholder="e.g. Site manager"></div></div>${isEq ? '<label class="chk"><input type="checkbox" id="rc-out"> Take it out of service until it is fixed</label>' : ''}</div>`, 'Save', async () => {
    const it = items.find(x => x.id === $('#rc-w').value), res = $$('[name=rc-r]').find(x => x.checked).value, on = $('#rc-d').value || iso(todayD());
    if (on > iso(todayD())) throw new Error('The date cannot be in the future');
    const qs = isEq ? [] : (it.questions || []), ans = qs.map((q, i) => ({ q, a: $(`[data-qi="${i}"] [aria-pressed=true]`)?.dataset.a || null }));
    if (ans.some(a => !a.a)) throw new Error('Answer every question on the checklist, or tap "All yes"');
    const mkAct = res !== 'pass' && $('#rc-act').checked, at = $('#rc-at').value.trim();
    if (mkAct && !at) throw new Error('Say what needs doing, or untick "Add an action"');
    let file_path = null, file_name = null; const f = $('#rc-f').files[0];
    if (f) { if (f.size > 50 * 1048576) throw new Error('That file is over 50 MB'); file_name = safeName(f.name); file_path = `${S.client}/${isEq ? 'equipment' : 'inspections'}/${uid()}/${file_name}`; await putFile(file_path, f); }
    const base = { client_id: S.client, result: res, done_by: $('#rc-b').value.trim() || null, notes: $('#rc-n').value.trim() || null, file_path, file_name, created_by: S.me.id };
    let next, site = null;
    if (isEq) {
      must(await sb.from('equipment_checks').insert({ ...base, equipment_id: it.id, checked_on: on }));
      next = plusDays(on, it.interval_days); site = it.site_id;
      const upd = { last_inspected: on, next_due: next }; if ($('#rc-out')?.checked) upd.in_service = false; else if (res === 'pass') upd.in_service = true;
      must(await sb.from('equipment').update(upd).eq('id', it.id));
    } else {
      site = $('#rc-site') ? $('#rc-site').value : siteOne();
      must(await sb.from('inspections').insert({ ...base, type_id: it.id, inspected_on: on, site_id: site, answers: ans }));
      next = plusDays(on, it.interval_days);
    }
    if (mkAct) must(await sb.from('actions').insert({ client_id: S.client, site_id: site, title: at, owner: $('#rc-ao').value.trim() || null, due_on: $('#rc-ad').value || null, source: `${isEq ? it.name + ' check' : it.name}, ${fmtS(on)}`, priority: res === 'fail' ? 'High' : 'Medium', status: 'open', created_by: S.me.id }));
    log(`${meName()} recorded ${isEq ? 'a check of ' + it.name : it.name}: ${RES[res][1]}`);
    toast(`Saved. Next due ${fmtS(next)}${mkAct ? '. Action added' : ''}`); await reload();
  });
  const upd = () => { const r = $$('[name=rc-r]').find(x => x.checked).value; $('#rc-fix').classList.toggle('hide', r === 'pass'); $('#rc-ad').value ||= iso(addD(r === 'fail' ? 7 : 30)); if ($('#rc-out')) $('#rc-out').checked = r === 'fail'; $('#rc-act').checked = true; };
  $$('[name=rc-r]').forEach(x => x.onchange = () => { $('#rc-ad').value = ''; upd(); });
  const drawQ = () => {
    const it = items.find(x => x.id === $('#rc-w').value), qs = isEq ? [] : (it?.questions || []);
    $('#rc-q').innerHTML = qs.length ? `<div class="qhead"><label style="margin:0">Checklist</label><button type="button" class="pill-btn" id="rc-all">All yes</button></div><div class="qlist">${qs.map((q, i) => `<div class="qrow"><span>${esc(q)}</span><div class="yn" data-qi="${i}" role="group" aria-label="${esc(q)}">${[['yes', 'Yes'], ['no', 'No'], ['na', 'N/A']].map(([a, l]) => `<button type="button" data-a="${a}" aria-pressed="false">${l}</button>`).join('')}</div></div>`).join('')}</div>` : '';
    const sync = () => {
      const no = qs.filter((q, i) => $(`[data-qi="${i}"] [aria-pressed=true]`)?.dataset.a === 'no');
      const cur = $$('[name=rc-r]').find(x => x.checked).value;
      if (no.length && cur === 'pass') { $('[name=rc-r][value=fail]').checked = true; $('#rc-ad').value = ''; upd(); }
      if (!no.length && cur === 'fail') { $('[name=rc-r][value=pass]').checked = true; upd(); }
      if (no.length && !$('#rc-at').dataset.typed) $('#rc-at').value = 'Put right: ' + no.join('; ');
    };
    $$('#rc-q .yn button').forEach(b => b.onclick = () => { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); sync(); });
    if ($('#rc-all')) $('#rc-all').onclick = () => { $$('#rc-q .yn').forEach(g => g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.a === 'yes' ? 'true' : 'false'))); sync(); };
  };
  $('#rc-at').oninput = () => { $('#rc-at').dataset.typed = '1'; };
  $('#rc-w').onchange = drawQ; drawQ();
}
function questionsDialog(t) {
  dialog(`Checklist: ${t.name}`, `<p class="muted" style="margin:0">One question per line. Write each one so that <b>Yes</b> means all is well.</p><textarea id="iq-t" style="min-height:220px">${esc((t.questions || []).join('\n'))}</textarea><p class="sample">Leave it empty to record this inspection as a simple pass or fail.</p>`, 'Save', async () => {
    const qs = $('#iq-t').value.split('\n').map(x => x.trim()).filter(Boolean);
    must(await sb.from('inspection_types').update({ questions: qs }).eq('id', t.id)); toast('Checklist saved'); await reload();
  });
}

function historyDialog({ kind, id }) {
  const isEq = kind === 'eq', it = (isEq ? DB.equip : DB.itypes).find(x => x.id === id), man = canManage();
  const recs = isEq ? DB.eqchecks.filter(c => c.equipment_id === id) : DB.insps.filter(i => i.type_id === id && siteOk(i));
  dialog(it.name, `${isEq ? `<p class="muted" style="margin:0 0 6px">${[it.ref, it.serial ? 'S/N ' + it.serial : '', it.location, intervalLabel(it.interval_days)].filter(Boolean).map(esc).join(' · ')}</p>` : `<p class="muted" style="margin:0 0 6px">${esc(intervalLabel(it.interval_days))}${it.description ? ' · ' + esc(it.description) : ''}</p>`}
   ${recs.length ? recs.map(r => { const [k, l] = RES[r.result]; return `<div class="hrec"><div><b>${fmtS(isEq ? r.checked_on : r.inspected_on)}</b> <span class="st ${k}">${l}</span>${!isEq && DB.sites.length > 1 ? ` <span class="stag">${esc(siteName(r.site_id))}</span>` : ''}<br><small class="muted">${esc(r.done_by || '')}</small>${r.notes ? `<p>${esc(r.notes)}</p>` : ''}${(r.answers || []).length ? `<ul class="ans">${r.answers.map(a => `<li class="a-${esc(a.a)}">${a.a === 'yes' ? '✓' : a.a === 'no' ? '✗' : '–'} ${esc(a.q)}</li>`).join('')}</ul>` : ''}</div><div class="hb">${r.file_path ? `<button class="btn" data-hfile="${esc(r.file_path)}">Certificate</button>` : ''}${man ? `<button class="pill-btn" data-hdel="${r.id}" data-hkind="${kind}">Delete</button>` : ''}</div></div>`; }).join('') : '<p class="muted">Nothing recorded yet.</p>'}`, 'Close', () => {}, { noCancel: true });
}

// ===== Equipment register =====
function renderEquipment() {
  const B = $('#tl-btns'), Y = $('#tl-body'), man = canManage(), con = canContribute();
  B.innerHTML = (man ? btnH('e-add', 'Add equipment') : '') + (con && eqList().length ? btnH('e-rec', 'Record a check', !man) : '') + (eqList().length ? btnH('e-x', 'Export', false, 'dl') : '');
  const all = eqList();
  if (!all.length) {
    Y.innerHTML = `<div class="empty-big"><b>No equipment added yet</b>${man ? 'Add things that need regular inspection, such as vehicle lifts, compressors, spray booths and ladders. The portal works out when each one is next due.' : `${esc(SET.adviser_name)} or your manager can add equipment here.`}</div>`;
    if (man) $('#e-add').onclick = () => equipmentDialog();
    return;
  }
  S.ef ||= 'all'; S.eq ||= '';
  const cats = [...new Set(all.map(e => e.category))].sort((a, b) => EQ_CATS.findIndex(c => c[0] === a) - EQ_CATS.findIndex(c => c[0] === b));
  const flt = { all: () => true, attn: e => ['over', 'soon'].includes(eqState(e)[0]) };
  const ov = all.filter(e => eqState(e)[0] === 'over' && e.in_service).length, so = all.filter(e => eqState(e)[0] === 'soon').length, out = all.filter(e => !e.in_service).length;
  const shown = all.filter(e => (flt[S.ef] ? flt[S.ef](e) : e.category === S.ef) && (!S.eq || [e.name, e.ref, e.serial, e.location, e.category].join(' ').toLowerCase().includes(S.eq.toLowerCase())));
  Y.innerHTML = `<div class="stats"><div class="stat"><b>${all.length}</b><span>Items</span></div><div class="stat ${ov ? 'bad' : ''}"><b>${ov}</b><span>Overdue</span></div><div class="stat"><b>${so}</b><span>Due in 30 days</span></div><div class="stat ${out ? 'bad' : ''}"><b>${out}</b><span>Out of service</span></div></div>
   <div class="eq-tools"><div class="chips">${[['all', 'All', all.length], ['attn', 'Needs attention', ov + so + out], ...cats.map(c => [c, c, all.filter(e => e.category === c).length])].map(([v, l, n]) => `<button class="chip" data-ef="${esc(v)}" aria-pressed="${S.ef === v}">${esc(l)} · ${n}</button>`).join('')}</div>
   ${all.length > 8 ? `<label class="gs-in eq-q">${ic('all', 18)}<input id="e-q" value="${esc(S.eq)}" placeholder="Search equipment" aria-label="Search equipment"></label>` : ''}</div>
   ${cats.map(c => { const l = shown.filter(e => e.category === c).sort((a, b) => rank(eqState(a)[0]) - rank(eqState(b)[0]) || (a.next_due || '9').localeCompare(b.next_due || '9')); if (!l.length) return ''; const hint = (EQ_CATS.find(x => x[0] === c) || [])[2];
     return `<div class="eq-grp"><h4>${esc(c)} <span class="muted">${plural(l.length, 'item')}${hint ? ' · ' + esc(hint) : ''}</span></h4>${l.map(e => { const [k, lb] = eqState(e), due = !e.in_service ? dueSt(e.next_due) : null;
       return `<div class="row eq"><b>${esc(e.name)}</b><span class="mt">${[e.ref, e.serial ? 'S/N ' + e.serial : '', e.location, intervalLabel(e.interval_days)].filter(Boolean).map(esc).join(' · ')}<br>${e.last_inspected ? 'Last checked ' + fmtS(e.last_inspected) : 'Not checked yet'}${e.next_due ? ' · Next due <b>' + fmtS(e.next_due) + '</b>' : ''}${S.site === 'all' && DB.sites.length > 1 ? ' · ' + esc(siteName(e.site_id)) : ''}</span><span class="rb"><span class="st ${k}">${lb}</span>${due && due[0] !== 'ok' ? `<span class="st ${due[0]}">${due[1]}</span>` : ''}${con ? `<button class="btn pri" data-erec="${e.id}">Record check</button>` : ''}<button class="btn" data-ehist="${e.id}">History</button>${man ? `<button class="btn" data-eedit="${e.id}">Edit</button>` : ''}</span></div>`; }).join('')}</div>`; }).join('') || '<div class="empty">Nothing matches.</div>'}`;
  if (man) $('#e-add').onclick = () => equipmentDialog();
  if ($('#e-rec')) $('#e-rec').onclick = () => recordDialog({ kind: 'eq' });
  $('#e-x').onclick = () => csvDownload('equipment register', ['Reference', 'Equipment', 'Type', 'Serial number', 'Location', 'How often', 'Last checked', 'Next due', 'Status', 'Site'], all.map(e => [e.ref || '', e.name, e.category, e.serial || '', e.location || '', intervalLabel(e.interval_days), e.last_inspected || '', e.next_due || '', eqState(e)[1], siteName(e.site_id)]));
  if ($('#e-q')) $('#e-q').oninput = e => { S.eq = e.target.value; const p = e.target.selectionStart; renderEquipment(); const q = $('#e-q'); q.focus(); q.setSelectionRange(p, p); };
}

function equipmentDialog(e = {}) {
  const cats = [...new Set([...EQ_CATS.map(c => c[0]), ...DB.equip.map(x => x.category)])];
  dialog(e.id ? 'Edit equipment' : 'Add equipment', `<label for="eq-c">Type</label><select id="eq-c">${cats.map(c => `<option ${(e.category || 'Vehicle lifts and ramps') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__new">+ Another type…</option></select><input id="eq-cn" class="hide" placeholder="Type of equipment" style="margin-top:8px">
   <label for="eq-n">Name</label><input id="eq-n" value="${esc(e.name || '')}" placeholder="e.g. Two-post lift, Bay 3">
   <div class="two"><div><label for="eq-s">Serial number <span class="muted">(optional)</span></label><input id="eq-s" value="${esc(e.serial || '')}"></div><div><label for="eq-l">Location</label><input id="eq-l" value="${esc(e.location || '')}" placeholder="e.g. Workshop"></div></div>
   <div class="two"><div><label for="eq-i">Inspected how often</label>${intervalSelect('eq-i', e.interval_days || catInterval(e.category || 'Vehicle lifts and ramps'))}</div><div><label for="eq-d">Last inspected <span class="muted">(if known)</span></label><input id="eq-d" type="date" value="${e.last_inspected || ''}" max="${iso(todayD())}"></div></div>
   ${sitePick('eq-site', e.site_id || siteOne())}<label class="chk"><input type="checkbox" id="eq-in" ${e.in_service === false ? '' : 'checked'}> In service</label>
   <label for="eq-no">Notes <span class="muted">(optional)</span></label><input id="eq-no" value="${esc(e.notes || '')}">
   ${e.id ? '<label class="chk"><input type="checkbox" id="eq-del"> Delete this equipment and its records</label>' : '<p class="sample">After saving you can add another straight away.</p>'}`, e.id ? 'Save' : 'Save', async () => {
    if (e.id && $('#eq-del')?.checked) { must(await sb.from('equipment').delete().eq('id', e.id)); toast('Deleted'); return reload(); }
    let cat = $('#eq-c').value; if (cat === '__new') { cat = $('#eq-cn').value.trim(); if (!cat) throw new Error('Name the type of equipment'); }
    const n = $('#eq-n').value.trim(); if (!n) throw new Error('Give the equipment a name');
    const iv = +$('#eq-i').value, last = $('#eq-d').value || null;
    const row = { client_id: S.client, category: cat, name: n, serial: $('#eq-s').value.trim() || null, location: $('#eq-l').value.trim() || null, interval_days: iv, last_inspected: last, next_due: last ? plusDays(last, iv) : (e.next_due || null), in_service: $('#eq-in').checked, notes: $('#eq-no').value.trim() || null, site_id: $('#eq-site') ? $('#eq-site').value : siteOne() };
    if (e.id) { must(await sb.from('equipment').update(row).eq('id', e.id)); toast('Saved'); await reload(); return; }
    must(await sb.from('equipment').insert(row)); log(`${meName()} added ${n} to the equipment register`); await reload();
    toast(`${n} added`); equipmentDialog({ category: cat, interval_days: iv, site_id: row.site_id, location: row.location }); return false;
  });
  $('#eq-c').onchange = () => { const v = $('#eq-c').value; $('#eq-cn').classList.toggle('hide', v !== '__new'); if (v !== '__new' && !e.id) $('#eq-i').value = catInterval(v); };
}

// ===== Emergency information =====
const EM_FIELDS = [['address_999', 'Address to give 999'], ['what3words', 'what3words'], ['muster_point', 'Muster point'], ['water_off', 'Water: where to turn it off'], ['electric_off', 'Electricity: where to turn it off'], ['gas_off', 'Gas: where to turn it off'], ['first_aid', 'First aid kit'], ['fire_panel', 'Fire alarm panel'], ['nearest_ae', 'Nearest A&E'], ['notes', 'Anything else']];
function emSite() { if (S.site !== 'all') return S.site; if (!DB.sites.some(s => s.id === S.ems)) S.ems = DB.sites[0]?.id || null; return S.ems; }
function renderEmergency() {
  const B = $('#tl-btns'), Y = $('#tl-body'), man = canManage(), sid = emSite();
  if (!sid) { B.innerHTML = ''; Y.innerHTML = '<div class="empty-big"><b>No site yet</b>Add a site under Clients and sites first.</div>'; return; }
  const e = DB.emerg.find(x => x.site_id === sid) || {}, cs = DB.econtacts.filter(c => !c.site_id || c.site_id === sid);
  const has = EM_FIELDS.some(([k]) => e[k]) || cs.length;
  B.innerHTML = (man ? btnH('m-edit', has ? 'Edit details' : 'Add details') + btnH('m-con', 'Add a contact', false) : '') + (has ? btnH('m-print', 'Print poster', false, 'print') : '');
  const val = k => e[k] ? esc(e[k]).replace(/\n/g, '<br>') : `<span class="muted">${man ? 'Not added yet' : 'Ask your manager'}</span>`;
  const tel = p => String(p || '').replace(/[^\d+]/g, '');
  Y.innerHTML = `${S.site === 'all' && DB.sites.length > 1 ? `<div class="chips">${DB.sites.map(s => `<button class="chip" data-ems="${s.id}" aria-pressed="${s.id === sid}">${esc(s.name)}</button>`).join('')}</div>` : ''}
   <div class="em-ban">${ic('siren', 28)}<div><b>In an emergency, call <a href="tel:999">999</a> first.</b><span>Then tell one of the people below and go to the muster point.</span></div></div>
   <div class="em-addr"><div><small>Address to give 999</small><b>${val('address_999')}</b>${e.what3words ? `<small>what3words: <a href="https://what3words.com/${esc(e.what3words.replace(/^\/+/, ''))}" target="_blank" rel="noopener">///${esc(e.what3words.replace(/^\/+/, ''))}</a></small>` : ''}</div><div><small>Muster point</small><b>${val('muster_point')}</b></div></div>
   <h3 class="em-h">Key contacts</h3>
   ${cs.length ? `<div class="egrid">${cs.map(c => `<div class="econ"><small>${esc(c.role)}</small><b>${esc(c.name)}</b>${c.phone ? `<a class="btn pri call" href="tel:${tel(c.phone)}">${ic('phone', 18)} ${esc(c.phone)}</a>` : ''}${c.email ? `<a class="em-mail" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}${man ? `<button class="pill-btn" data-mcon="${c.id}">Edit</button>` : ''}</div>`).join('')}</div>` : `<div class="empty">${man ? 'Add the site manager, first aiders and fire wardens so staff can call them in one tap.' : 'No contacts added yet.'}</div>`}
   <h3 class="em-h">Where to turn things off</h3>
   <div class="ugrid"><div class="ucard w"><b>${ic('drop', 18)} Water</b><p>${val('water_off')}</p></div><div class="ucard e"><b>${ic('bolt', 18)} Electricity</b><p>${val('electric_off')}</p></div><div class="ucard g"><b>${ic('flame', 18)} Gas</b><p>${val('gas_off')}</p></div></div>
   <h3 class="em-h">Also good to know</h3>
   <div class="ugrid"><div class="ucard"><b>First aid kit</b><p>${val('first_aid')}</p></div><div class="ucard"><b>Fire alarm panel</b><p>${val('fire_panel')}</p></div><div class="ucard"><b>Nearest A&amp;E</b><p>${val('nearest_ae')}</p></div>${e.notes ? `<div class="ucard"><b>Anything else</b><p>${val('notes')}</p></div>` : ''}</div>
   <h3 class="em-h">Site plan</h3>
   <div class="plan" id="m-plan">${e.plan_path ? '<div class="spin"></div>' : `<div class="empty">${man ? 'Upload a site or floor plan showing exits, the muster point, extinguishers and isolation points.' : 'No site plan added yet.'}</div>`}</div>
   ${man ? `<div class="calbtns"><button class="btn" id="m-up">${ic('up', 18)} ${e.plan_path ? 'Replace the plan' : 'Upload a plan'}</button>${e.plan_path ? '<button class="btn" id="m-rm">Remove the plan</button>' : ''}<input type="file" id="m-file" accept="image/*,.pdf" class="hide"></div>` : ''}
   ${e.updated_at ? `<p class="sample">Last updated ${fmt(new Date(e.updated_at))}</p>` : ''}`;
  if (e.plan_path) signedUrl(e.plan_path).then(u => { const P = $('#m-plan'); if (!P) return; P.innerHTML = /\.pdf$/i.test(e.plan_path) ? `<a class="btn" href="${u}" target="_blank" rel="noopener">Open the site plan (PDF)</a>` : `<a href="${u}" target="_blank" rel="noopener" title="Open full size"><img src="${u}" alt="Site plan"></a><a class="sample" href="${u}" target="_blank" rel="noopener">Open full size</a>`; }).catch(() => { $('#m-plan').innerHTML = '<div class="empty">Could not load the plan.</div>'; });
  if (man) {
    $('#m-edit').onclick = () => emergencyDialog(sid); $('#m-con').onclick = () => contactDialog({ site_id: sid });
    $('#m-up').onclick = () => $('#m-file').click();
    $('#m-file').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; if (f.size > 20 * 1048576) return toast('Please choose a file under 20 MB');
      try { toast('Uploading…'); const p = `${S.client}/emergency/${sid}/${uid()}-${safeName(f.name)}`; await putFile(p, f); await saveEmergency(sid, { plan_path: p }); toast('Site plan added'); await reload(); } catch (x) { fail(x, 'Upload failed'); } };
    if ($('#m-rm')) $('#m-rm').onclick = async () => { try { await saveEmergency(sid, { plan_path: null }); toast('Plan removed'); await reload(); } catch (x) { fail(x); } };
  }
  if ($('#m-print')) $('#m-print').onclick = () => printPoster(sid);
}
async function saveEmergency(sid, fields) {
  const cur = DB.emerg.find(x => x.site_id === sid);
  const row = { ...fields, updated_at: new Date().toISOString() };
  if (cur) must(await sb.from('emergency_info').update(row).eq('id', cur.id)); else must(await sb.from('emergency_info').insert({ client_id: S.client, site_id: sid, ...row }));
}
function emergencyDialog(sid) {
  const e = DB.emerg.find(x => x.site_id === sid) || {};
  const big = ['water_off', 'electric_off', 'gas_off', 'notes', 'address_999'];
  const ph = { address_999: 'Full address and postcode, plus which entrance to use', what3words: 'e.g. filled.count.soap', muster_point: 'e.g. Front car park by the main gate', water_off: 'e.g. Stopcock under the kitchen sink', electric_off: 'e.g. Main isolator in the plant room by the back door', gas_off: 'e.g. Yellow valve outside by the meter box', first_aid: 'e.g. Reception and the workshop office', fire_panel: 'e.g. Inside the main entrance', nearest_ae: 'e.g. University Hospital of Wales, Heath Park, CF14 4XW', notes: 'Anything else staff or the fire service should know' };
  dialog(`Emergency details${DB.sites.length > 1 ? ': ' + siteName(sid) : ''}`, EM_FIELDS.map(([k, l]) => `<label for="em-${k}">${esc(l)}</label>${big.includes(k) ? `<textarea id="em-${k}" rows="2" style="min-height:64px" placeholder="${esc(ph[k])}">${esc(e[k] || '')}</textarea>` : `<input id="em-${k}" value="${esc(e[k] || '')}" placeholder="${esc(ph[k])}">`}`).join(''), 'Save', async () => {
    const row = {}; EM_FIELDS.forEach(([k]) => { row[k] = $('#em-' + k).value.trim() || null; });
    if (row.what3words) row.what3words = row.what3words.replace(/^\/+/, '');
    await saveEmergency(sid, row); log(`${meName()} updated the emergency information`); toast('Saved'); await reload();
  });
}
function contactDialog(c = {}) {
  const roles = ['Site manager', 'First aider', 'Fire warden', 'Duty manager', 'Health and safety adviser', 'Out of hours keyholder', 'Facilities or landlord', 'Electrician', 'Plumber'];
  dialog(c.id ? 'Edit contact' : 'Add a contact', `<label for="ec-r">Role</label><input id="ec-r" list="ec-roles" value="${esc(c.role || '')}" placeholder="e.g. First aider"><datalist id="ec-roles">${roles.map(r => `<option value="${r}">`).join('')}</datalist>
   <label for="ec-n">Name</label><input id="ec-n" value="${esc(c.name || '')}"><div class="two"><div><label for="ec-p">Phone</label><input id="ec-p" type="tel" value="${esc(c.phone || '')}"></div><div><label for="ec-e">Email <span class="muted">(optional)</span></label><input id="ec-e" type="email" value="${esc(c.email || '')}"></div></div>
   ${DB.sites.length > 1 ? `<label class="chk"><input type="checkbox" id="ec-all" ${c.id && !c.site_id ? 'checked' : ''}> Show at every site</label>` : ''}${c.id ? '<label class="chk"><input type="checkbox" id="ec-del"> Delete this contact</label>' : ''}`, 'Save', async () => {
    if (c.id && $('#ec-del')?.checked) { must(await sb.from('emergency_contacts').delete().eq('id', c.id)); toast('Deleted'); return reload(); }
    const r = $('#ec-r').value.trim(), n = $('#ec-n').value.trim(); if (!r || !n) throw new Error('Enter the role and name');
    const row = { client_id: S.client, role: r, name: n, phone: $('#ec-p').value.trim() || null, email: $('#ec-e').value.trim() || null, site_id: $('#ec-all')?.checked ? null : (c.site_id || emSite()) };
    if (c.id) must(await sb.from('emergency_contacts').update(row).eq('id', c.id)); else { row.sort = DB.econtacts.length; must(await sb.from('emergency_contacts').insert(row)); }
    toast('Saved'); await reload();
  });
}
async function printPoster(sid) {
  const e = DB.emerg.find(x => x.site_id === sid) || {}, cs = DB.econtacts.filter(c => !c.site_id || c.site_id === sid), cl = client();
  const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print the poster');
  let plan = ''; if (e.plan_path && !/\.pdf$/i.test(e.plan_path)) { try { plan = await signedUrl(e.plan_path); } catch (_) {} }
  const v = k => e[k] ? esc(e[k]).replace(/\n/g, '<br>') : '—';
  w.document.write(`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>Emergency information</title><style>
   @page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:Montserrat,Segoe UI,Arial,sans-serif;color:#0d1220;margin:0}
   .ban{background:#c62828;color:#fff;border-radius:14px;padding:16px 20px;font-size:22px;font-weight:800}.ban span{display:block;font-size:14px;font-weight:600;margin-top:4px}
   h1{font-size:26px;margin:14px 0 2px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.06em;color:#1C3D7A;margin:16px 0 6px}
   .g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.c{border:1.5px solid #dfe5ef;border-radius:12px;padding:10px 12px;font-size:13px}.c b{display:block;font-size:12px;color:#566079;text-transform:uppercase;letter-spacing:.04em;margin-bottom:3px}
   .p{font-size:20px;font-weight:800}.big{font-size:15px;font-weight:700}img{max-width:100%;max-height:85mm;display:block;margin:0 auto;border:1px solid #dfe5ef;border-radius:10px}
   .ft{margin-top:12px;font-size:11px;color:#566079}</style></head><body>
   <div class="ban">In an emergency, call 999 first<span>Then tell one of the people below and go to the muster point.</span></div>
   <h1>${esc(cl?.name || '')}${DB.sites.length > 1 ? ' · ' + esc(siteName(sid)) : ''}</h1>
   <div class="g" style="grid-template-columns:2fr 1fr"><div class="c"><b>Address to give 999</b><span class="big">${v('address_999')}</span>${e.what3words ? `<br>what3words: ///${esc(e.what3words)}` : ''}</div><div class="c"><b>Muster point</b><span class="big">${v('muster_point')}</span></div></div>
   <h2>Key contacts</h2><div class="g">${cs.map(c => `<div class="c"><b>${esc(c.role)}</b><span class="big">${esc(c.name)}</span><div class="p">${esc(c.phone || '')}</div></div>`).join('') || '<div class="c">No contacts added</div>'}</div>
   <h2>Where to turn things off</h2><div class="g"><div class="c"><b>Water</b>${v('water_off')}</div><div class="c"><b>Electricity</b>${v('electric_off')}</div><div class="c"><b>Gas</b>${v('gas_off')}</div></div>
   <h2>Also good to know</h2><div class="g"><div class="c"><b>First aid kit</b>${v('first_aid')}</div><div class="c"><b>Fire alarm panel</b>${v('fire_panel')}</div><div class="c"><b>Nearest A&amp;E</b>${v('nearest_ae')}</div></div>
   ${plan ? `<h2>Site plan</h2><img src="${plan}" alt="Site plan">` : ''}
   <p class="ft">Printed ${fmt(new Date())}${e.updated_at ? ' · Information last updated ' + fmt(new Date(e.updated_at)) : ''} · Provided by Bluejai Safety Solutions</p>
   <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  w.document.close();
}

// ---------- clicks for these tools ----------
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-iq],[data-irec],[data-ihist],[data-erec],[data-ehist],[data-eedit],[data-ef],[data-ems],[data-mcon],[data-hfile],[data-hdel]'); if (!t) return;
  const d = t.dataset;
  if (d.iq) return questionsDialog(DB.itypes.find(x => x.id === d.iq));
  if (d.irec) return recordDialog({ kind: 'insp', id: d.irec });
  if (d.ihist) return historyDialog({ kind: 'insp', id: d.ihist });
  if (d.erec) return recordDialog({ kind: 'eq', id: d.erec });
  if (d.ehist) return historyDialog({ kind: 'eq', id: d.ehist });
  if (d.eedit) return equipmentDialog(DB.equip.find(x => x.id === d.eedit));
  if (d.ef) { S.ef = d.ef; return renderEquipment(); }
  if (d.ems) { S.ems = d.ems; return renderEmergency(); }
  if (d.mcon) return contactDialog(DB.econtacts.find(x => x.id === d.mcon));
  if (d.hfile) return openFile(d.hfile);
  if (d.hdel) {
    if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'Tap again to delete'; return; }
    try {
      must(await sb.from(d.hkind === 'eq' ? 'equipment_checks' : 'inspections').delete().eq('id', d.hdel));
      if (d.hkind === 'eq') { // put the equipment's dates back to its latest remaining check
        const rec = DB.eqchecks.find(c => c.id === d.hdel), eq = rec && DB.equip.find(x => x.id === rec.equipment_id);
        if (eq) { const prev = DB.eqchecks.find(c => c.equipment_id === eq.id && c.id !== rec.id); must(await sb.from('equipment').update({ last_inspected: prev?.checked_on || null, next_due: prev ? plusDays(prev.checked_on, eq.interval_days) : null }).eq('id', eq.id)); }
      }
      toast('Record deleted'); close(); await reload();
    } catch (x) { fail(x); }
  }
});
