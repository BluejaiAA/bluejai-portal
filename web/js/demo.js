// ===== Window Wizards demo client (Amie only). One button on All clients builds a made-up uPVC window frame
// manufacturer with three sites, staff, training, responders, job roles, inspections, equipment, COSHH,
// accidents, hazards, actions, visits, toolbox talks, key dates, emergency info, requests and the standard
// H&S management system (published). Everything is invented. Run it once; it won't build a second copy.

const DEMO_NAME = 'Window Wizards Ltd';
const demoD = n => iso(addD(n));

async function buildDemo(prog = () => {}) {
  if (CLIENTS.some(c => c.name === DEMO_NAME)) throw new Error('Window Wizards is already set up');
  const ins = async (t, rows, one) => { const q = sb.from(t).insert(rows).select(); const r = must(await q); return one ? r[0] : r; };

  prog('Client and sites');
  const c = await ins('clients', { name: DEMO_NAME, address: 'Unit 4, Treforest Industrial Estate, Pontypridd', slug: 'window-wizards', ref_prefix: 'WW', brand_colour: '#1F6FB2', sector: 'manufacturing', reminders: false, reminder_frequency: 'off' }, true);
  const [fac, sho, war] = await ins('sites', [
    { client_id: c.id, name: 'Treforest factory', ref_code: 'TF', address: 'Unit 4, Treforest Industrial Estate, Pontypridd' },
    { client_id: c.id, name: 'Cardiff showroom', ref_code: 'CS', address: '12 Penarth Road, Cardiff' },
    { client_id: c.id, name: 'Bridgend warehouse', ref_code: 'BW', address: 'Waterton Industrial Estate, Bridgend' }]);

  prog('Training courses');
  const cn = ['Induction', 'Manual handling', 'Forklift (counterbalance)', 'Abrasive wheels', 'Machinery guarding', 'Glass handling', 'COSHH awareness', 'Noise awareness', 'First Aid at Work', 'Fire Marshal', 'DSE awareness', 'Working at height'];
  const cs = await ins('courses', cn.map((n, i) => ({ client_id: c.id, name: n, sort: i })));
  const C = Object.fromEntries(cs.map(x => [x.name, x.id]));

  prog('People');
  const ppl = [
    ['Gareth Morgan', 'Managing director', fac, 'gareth@windowwizards.example', []],
    ['Siân Hughes', 'Operations manager', fac, 'sian@windowwizards.example', ['faw', 'fire']],
    ['Rhys Evans', 'Production supervisor', fac, 'rhys@windowwizards.example', ['fire', 'spill']],
    ['Dylan Price', 'Cutting and welding operator', fac, null, []],
    ['Kieran Jones', 'Cutting and welding operator', fac, null, ['efaw']],
    ['Tomasz Nowak', 'Glazing operative', fac, null, []],
    ['Lowri Davies', 'Showroom manager', sho, 'lowri@windowwizards.example', ['efaw', 'fire', 'mhfa']],
    ['Ffion Thomas', 'Sales adviser', sho, null, []],
    ['Owen Phillips', 'Warehouse lead', war, 'owen@windowwizards.example', ['faw', 'fire']],
    ['Callum Rees', 'Forklift driver', war, null, []],
    ['Bethan Lewis', 'Office administrator', fac, 'bethan@windowwizards.example', []],
    ['Jake Williams', 'Delivery driver', war, null, []]];
  const st = await ins('staff', ppl.map(([name, job_role, s, email, responder]) => ({ client_id: c.id, site_id: s.id, name, job_role, email, responder })));
  const P = Object.fromEntries(st.map(x => [x.name, x.id]));

  prog('Training records');
  const tr = [], add = (p, k, done, life) => tr.push({ client_id: c.id, staff_id: P[p], course_id: C[k], completed_on: demoD(done), expires_on: life ? demoD(done + life) : null });
  st.forEach((s, i) => add(s.name, 'Induction', -400 + i * 20, null));
  ['Dylan Price', 'Kieran Jones', 'Tomasz Nowak', 'Callum Rees', 'Owen Phillips', 'Jake Williams', 'Rhys Evans'].forEach((p, i) => add(p, 'Manual handling', -900 + i * 120, 1095));
  add('Callum Rees', 'Forklift (counterbalance)', -1050, 1095); add('Owen Phillips', 'Forklift (counterbalance)', -500, 1095);
  add('Dylan Price', 'Abrasive wheels', -700, 1095); add('Kieran Jones', 'Abrasive wheels', -1120, 1095);
  ['Dylan Price', 'Kieran Jones', 'Rhys Evans'].forEach((p, i) => add(p, 'Machinery guarding', -300 - i * 200, 1095));
  add('Tomasz Nowak', 'Glass handling', -200, 1095); add('Rhys Evans', 'Glass handling', -1080, 1095);
  ['Dylan Price', 'Kieran Jones', 'Tomasz Nowak', 'Rhys Evans'].forEach((p, i) => add(p, 'COSHH awareness', -150 - i * 90, 730));
  ['Dylan Price', 'Kieran Jones', 'Tomasz Nowak'].forEach((p, i) => add(p, 'Noise awareness', -60 - i * 300, 1095));
  add('Siân Hughes', 'First Aid at Work', -600, 1095); add('Owen Phillips', 'First Aid at Work', -1060, 1095);
  add('Kieran Jones', 'First Aid at Work', -300, 1095); add('Lowri Davies', 'First Aid at Work', -1100, 1095);
  ['Siân Hughes', 'Rhys Evans', 'Lowri Davies', 'Owen Phillips'].forEach((p, i) => add(p, 'Fire Marshal', -200 - i * 250, 1095));
  ['Bethan Lewis', 'Ffion Thomas', 'Lowri Davies', 'Gareth Morgan', 'Siân Hughes'].forEach((p, i) => add(p, 'DSE awareness', -100 - i * 150, null));
  add('Owen Phillips', 'Working at height', -400, 1095);
  await ins('training', tr);
  try { must(await sb.rpc('set_responder_courses', { c: c.id, m: { faw: [C['First Aid at Work']], efaw: [C['First Aid at Work']], fire: [C['Fire Marshal']], spill: [C['COSHH awareness']], mhfa: [] } })); } catch (_) {}

  prog('Standard H&S management system');
  const res = await addStandardTo([c], t => prog('Documents: ' + t));
  const docs = must(await sb.from('documents').select('id,title').eq('client_id', c.id));
  if (docs.length) must(await sb.from('documents').update({ kind: 'document' }).eq('client_id', c.id).eq('kind', 'draft'));
  const D = re => docs.filter(d => re.test(d.title)).map(d => d.id).slice(0, 6);

  prog('Job roles');
  const roles = await ins('job_roles', [
    { client_id: c.id, name: 'Cutting and welding operator', description: 'PVC profile cutting, welding and cleaning machines on the factory floor.', status: 'live', sort: 1, docs: D(/machin|work equipment|noise|ppe|coshh|manual/i), matrix_courses: [C['Induction'], C['Manual handling'], C['Machinery guarding'], C['Abrasive wheels'], C['Noise awareness'], C['COSHH awareness']] },
    { client_id: c.id, name: 'Glazing operative', description: 'Fitting sealed units into frames, glass handling and racking.', status: 'live', sort: 2, docs: D(/manual|ppe|work equipment/i), matrix_courses: [C['Induction'], C['Manual handling'], C['Glass handling'], C['COSHH awareness']] },
    { client_id: c.id, name: 'Forklift driver', description: 'Loading, unloading and moving stock in the warehouse and yard.', status: 'live', sort: 3, docs: D(/transport|vehicle|lift|manual/i), matrix_courses: [C['Induction'], C['Forklift (counterbalance)'], C['Manual handling']] },
    { client_id: c.id, name: 'Showroom and office staff', description: 'Showroom, sales and office work.', status: 'live', sort: 4, docs: D(/display screen|dse|fire|lone/i), matrix_courses: [C['Induction'], C['DSE awareness']] },
    { client_id: c.id, name: 'Delivery driver', description: 'Delivering finished frames to customers and sites.', status: 'draft', sort: 5, docs: D(/driv|vehicle|manual/i), matrix_courses: [C['Induction'], C['Manual handling']] }]);
  const R = Object.fromEntries(roles.map(r => [r.name, r.id]));
  const setR = async (names, role) => { for (const n of names) must(await sb.from('staff').update({ job_roles: [R[role]] }).eq('id', P[n])); };
  await setR(['Dylan Price', 'Kieran Jones'], 'Cutting and welding operator'); await setR(['Tomasz Nowak'], 'Glazing operative');
  await setR(['Callum Rees'], 'Forklift driver'); await setR(['Ffion Thomas', 'Bethan Lewis', 'Lowri Davies'], 'Showroom and office staff'); await setR(['Jake Williams'], 'Delivery driver');

  prog('Inspections and equipment');
  const it = await ins('inspection_types', [
    { client_id: c.id, name: 'Weekly workplace inspection', description: 'Walk-round of the factory floor, walkways, guarding and housekeeping.', interval_days: 7, sort: 1 },
    { client_id: c.id, name: 'Weekly fire alarm test', description: 'Test a different call point each week and log it.', interval_days: 7, sort: 2 },
    { client_id: c.id, name: 'Monthly emergency lighting test', description: 'Flick test of all emergency lights.', interval_days: 30, sort: 3 },
    { client_id: c.id, name: 'Monthly first aid kit check', description: 'Check every kit against its contents list.', interval_days: 30, sort: 4 },
    { client_id: c.id, name: 'Racking inspection', description: 'SEMA-style check of warehouse racking for damage.', interval_days: 365, sort: 5 }]);
  const I = Object.fromEntries(it.map(x => [x.name, x.id]));
  await ins('inspections', [
    { client_id: c.id, type_id: I['Weekly workplace inspection'], site_id: fac.id, inspected_on: demoD(-3), result: 'advisory', done_by: 'Rhys Evans', notes: 'Offcuts building up by saw 2. Cleared before end of shift.' },
    { client_id: c.id, type_id: I['Weekly workplace inspection'], site_id: fac.id, inspected_on: demoD(-10), result: 'pass', done_by: 'Rhys Evans' },
    { client_id: c.id, type_id: I['Weekly workplace inspection'], site_id: war.id, inspected_on: demoD(-12), result: 'fail', done_by: 'Owen Phillips', notes: 'Pedestrian barrier by bay 3 damaged by a forklift. Action raised.' },
    { client_id: c.id, type_id: I['Weekly fire alarm test'], site_id: fac.id, inspected_on: demoD(-4), result: 'pass', done_by: 'Siân Hughes', notes: 'Call point 6, goods-in door.' },
    { client_id: c.id, type_id: I['Weekly fire alarm test'], site_id: sho.id, inspected_on: demoD(-16), result: 'pass', done_by: 'Lowri Davies' },
    { client_id: c.id, type_id: I['Monthly emergency lighting test'], site_id: fac.id, inspected_on: demoD(-25), result: 'advisory', done_by: 'Siân Hughes', notes: 'One fitting in the glazing bay slow to light. Electrician booked.' },
    { client_id: c.id, type_id: I['Monthly first aid kit check'], site_id: war.id, inspected_on: demoD(-40), result: 'pass', done_by: 'Owen Phillips' },
    { client_id: c.id, type_id: I['Racking inspection'], site_id: war.id, inspected_on: demoD(-330), result: 'advisory', done_by: 'External racking inspector', notes: 'Two amber uprights in aisle B. Replaced.' }]);
  await ins('equipment', [
    { client_id: c.id, site_id: fac.id, category: 'Machinery', name: 'Double-mitre saw', ref: 'WW-M01', location: 'Cutting line', interval_days: 365, last_inspected: demoD(-200), next_due: demoD(165) },
    { client_id: c.id, site_id: fac.id, category: 'Machinery', name: 'Four-head welder', ref: 'WW-M02', location: 'Welding line', interval_days: 365, last_inspected: demoD(-340), next_due: demoD(25) },
    { client_id: c.id, site_id: fac.id, category: 'Machinery', name: 'Corner cleaner', ref: 'WW-M03', location: 'Welding line', interval_days: 365, last_inspected: demoD(-380), next_due: demoD(-15) },
    { client_id: c.id, site_id: fac.id, category: 'Pressure systems', name: 'Air compressor and receiver', ref: 'WW-P01', location: 'Compressor room', interval_days: 365, last_inspected: demoD(-120), next_due: demoD(245) },
    { client_id: c.id, site_id: fac.id, category: 'Local exhaust ventilation', name: 'Dust extraction (cutting line)', ref: 'WW-L01', location: 'Cutting line', interval_days: 425, last_inspected: demoD(-300), next_due: demoD(125) },
    { client_id: c.id, site_id: war.id, category: 'Lifting equipment', name: 'Counterbalance forklift', ref: 'WW-F01', location: 'Warehouse', interval_days: 365, last_inspected: demoD(-170), next_due: demoD(195) },
    { client_id: c.id, site_id: war.id, category: 'Lifting equipment', name: 'Glass lifting vacuum', ref: 'WW-F02', location: 'Glazing bay', interval_days: 183, last_inspected: demoD(-170), next_due: demoD(13) }]);

  prog('COSHH');
  await ins('coshh', [
    { client_id: c.id, site_id: fac.id, product: 'PVC solvent cleaner', used_for: 'Cleaning frames after welding', hazards: ['Flammable', 'Irritant'], controls: 'Use in ventilated area, nitrile gloves, keep in flammables cabinet.', assessment_ref: 'WW-CO-01', review_on: demoD(200) },
    { client_id: c.id, site_id: fac.id, product: 'Low-modulus silicone sealant', used_for: 'Glazing', hazards: ['Irritant'], controls: 'Gloves, avoid skin contact, wash hands before breaks.', assessment_ref: 'WW-CO-02', review_on: demoD(30) },
    { client_id: c.id, site_id: fac.id, product: 'PVC dust', used_for: 'Made by cutting profiles', hazards: ['Harmful'], controls: 'Extraction on saws, FFP3 masks for cleaning out, no dry sweeping.', assessment_ref: 'WW-CO-03', review_on: demoD(-10) },
    { client_id: c.id, site_id: war.id, product: 'Forklift gas (LPG)', used_for: 'Forklift fuel', hazards: ['Flammable', 'Gas under pressure'], controls: 'Caged outdoor storage, trained changers only, gloves and eye protection.', assessment_ref: 'WW-CO-04', review_on: demoD(150) }]);

  prog('Accidents, hazards and actions');
  const inc = await ins('incidents', [
    { client_id: c.id, site_id: fac.id, incident_type: 'First aid', occurred_on: demoD(-9), location: 'Glazing bay', injury: 'Small cut to left hand', description: 'Cut hand on the edge of a sealed unit while racking. Gloves not worn.', severity: 'Low', status: 'Investigated' },
    { client_id: c.id, site_id: war.id, incident_type: 'Near miss', occurred_on: demoD(-12), location: 'Bay 3', injury: 'No injury', description: 'Forklift reversed into the pedestrian barrier while a walker was nearby.', severity: 'Medium', status: 'Reported' },
    { client_id: c.id, site_id: fac.id, incident_type: 'Hazard', occurred_on: demoD(-2), location: 'Cutting line', injury: 'No injury', description: 'Guard interlock on saw 2 sticking. Saw taken out of use.', severity: 'High', status: 'Reported' },
    { client_id: c.id, site_id: sho.id, incident_type: 'Hazard', occurred_on: demoD(-20), location: 'Showroom entrance', injury: 'No injury', description: 'Mat by the front door curling up at the corner.', severity: 'Low', status: 'Closed' },
    { client_id: c.id, site_id: fac.id, incident_type: 'Lost time', occurred_on: demoD(-75), location: 'Goods in', injury: 'Back strain', description: 'Strained back lifting a frame on his own. Off work 4 days.', severity: 'Medium', status: 'Closed' }]);
  await ins('actions', [
    { client_id: c.id, site_id: fac.id, title: 'Repair the guard interlock on saw 2 before it goes back into use', owner: 'Rhys Evans', due_on: demoD(1), source: 'Hazard report', priority: 'High', status: 'progress' },
    { client_id: c.id, site_id: war.id, title: 'Replace the damaged pedestrian barrier by bay 3', owner: 'Owen Phillips', due_on: demoD(-2), source: 'Workplace inspection', priority: 'High', status: 'open' },
    { client_id: c.id, site_id: fac.id, title: 'Remind glazing team that cut-resistant gloves are needed when racking', owner: 'Siân Hughes', due_on: demoD(5), source: 'Accident', priority: 'Medium', status: 'open' },
    { client_id: c.id, site_id: fac.id, title: 'Book thorough examination for the corner cleaner (overdue)', owner: 'Siân Hughes', due_on: demoD(-5), source: 'Equipment register', priority: 'Medium', status: 'open' },
    { client_id: c.id, site_id: fac.id, title: 'Review the PVC dust COSHH assessment', owner: 'Amie (Bluejai)', due_on: demoD(14), source: 'COSHH register', priority: 'Medium', status: 'open' },
    { client_id: c.id, site_id: fac.id, title: 'Two-person lift sign at goods in', owner: 'Rhys Evans', due_on: demoD(-60), source: 'Accident', priority: 'Medium', status: 'done', done_at: new Date(Date.now() - 55 * 864e5).toISOString() },
    { client_id: c.id, site_id: sho.id, title: 'Replace the curling entrance mat', owner: 'Lowri Davies', due_on: demoD(-18), source: 'Hazard report', priority: 'Low', status: 'done', done_at: new Date(Date.now() - 17 * 864e5).toISOString() }]);

  await demoRest(c, fac, sho, war, P, prog);
  prog('');
  return { client: c, docs: res.added };
}


// second half, kept separate so it can be re-run for a half-built demo
async function demoRest(c, fac, sho, war, P, prog = () => {}) {
  const ins = async (t, rows, one) => { const r = must(await sb.from(t).insert(rows).select()); return one ? r[0] : r; };
  prog('Visits, toolbox talks and key dates');
  const at = (n, h) => { const d = addD(n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
  await ins('visits', [
    { client_id: c.id, site_id: fac.id, visit_type: 'Safety MOT', starts_at: at(-30, 9), ends_at: at(-30, 13), location: 'Treforest factory', status: 'done', agenda: [{ item: 'Walk-round of the factory and warehouse', who: 'Siân' }], did: ['Walk-round of the factory and warehouse', 'Reviewed accident book', 'Toolbox talk on manual handling'] },
    { client_id: c.id, site_id: war.id, visit_type: 'Safety MOT', starts_at: at(14, 9), ends_at: at(14, 12), location: 'Bridgend warehouse', status: 'planned', did: [], agenda: [{ item: 'Racking and pedestrian routes', who: 'Owen' }, { item: 'Forklift training records', who: 'Siân' }] }]);
  const tk = await ins('toolbox_talks', { client_id: c.id, site_id: fac.id, title: 'Machinery guarding and interlocks', given_on: demoD(-6), given_by: 'Rhys Evans', notes: 'After the saw 2 interlock fault. Never bridge an interlock; report it and isolate the machine.' }, true);
  await ins('toolbox_attendees', ['Dylan Price', 'Kieran Jones', 'Tomasz Nowak'].map(n => ({ talk_id: tk.id, staff_id: P[n], name: n, signed_at: new Date(Date.now() - 6 * 864e5).toISOString() })));
  await ins('key_dates', [
    { client_id: c.id, site_id: fac.id, title: 'Fire risk assessment review', category: 'Fire', due_on: demoD(45) },
    { client_id: c.id, site_id: fac.id, title: 'LEV test (TExT) for dust extraction', category: 'Statutory', due_on: demoD(125) },
    { client_id: c.id, site_id: war.id, title: 'Forklift thorough examination', category: 'Statutory', due_on: demoD(195) },
    { client_id: c.id, site_id: fac.id, title: 'Fixed wiring (EICR) due', category: 'Electrical', due_on: demoD(20) },
    { client_id: c.id, site_id: sho.id, title: 'Fire extinguisher service', category: 'Fire', due_on: demoD(-3) }]);

  prog('Emergency information');
  await ins('emergency_info', [
    { client_id: c.id, site_id: fac.id, address_999: 'Unit 4, Treforest Industrial Estate, Pontypridd', muster_point: 'Front car park by the flagpole', water_off: 'Stopcock in the kitchen under the sink', electric_off: 'Main isolator in the switch room by goods in', gas_off: 'No gas on site', first_aid: 'Kits in the office, glazing bay and canteen', fire_panel: 'Main entrance lobby', nearest_ae: 'Royal Glamorgan Hospital, Llantrisant' },
    { client_id: c.id, site_id: sho.id, address_999: '12 Penarth Road, Cardiff', muster_point: 'Pavement opposite the showroom', first_aid: 'Kit behind the sales desk', fire_panel: 'Staff room', nearest_ae: 'University Hospital of Wales, Cardiff' },
    { client_id: c.id, site_id: war.id, address_999: 'Waterton Industrial Estate, Bridgend', muster_point: 'Yard gate', first_aid: 'Kit in the warehouse office', fire_panel: 'Warehouse office', nearest_ae: 'Princess of Wales Hospital, Bridgend' }]);
  await ins('emergency_contacts', [
    { client_id: c.id, site_id: null, role: 'Managing director', name: 'Gareth Morgan', phone: '01443 000 001', sort: 1 },
    { client_id: c.id, site_id: null, role: 'Health and safety adviser', name: 'Amie Angell (Bluejai)', sort: 2 },
    { client_id: c.id, site_id: war.id, role: 'Warehouse lead', name: 'Owen Phillips', phone: '01656 000 002', sort: 3 }]);

  await addDemoRAs(c, prog);
  try { await sb.from('requests').insert({ client_id: c.id, created_by: S.me.id, about: 'Advice', message: 'Can you look at our forklift training records before the next visit? (demo request)' }); } catch (_) {}
  try { await sb.from('activity').insert({ client_id: c.id, actor: S.me.id, actor_name: meName(), text: 'Demo client set up' }); } catch (_) {}
}

// sample risk assessments (PDFs in /demo, made by tools/demo_ras.py) into the demo client's folders
async function addDemoRAs(c, prog = () => {}) {
  const meta = await fetch('/demo/ras.json?v=1').then(r => r.json());
  const sites = must(await sb.from('sites').select('id,ref_code').eq('client_id', c.id));
  const have = new Set(must(await sb.from('documents').select('ref').eq('client_id', c.id)).map(d => d.ref));
  let n = 0;
  for (const m of meta) {
    if (have.has(m.ref)) continue;
    prog('Risk assessments: ' + m.title);
    const blob = await fetch('/demo/' + m.file).then(r => { if (!r.ok) throw new Error('Couldn\'t load ' + m.file); return r.blob(); });
    const id = uid(), name = safeName(m.title + '.pdf'), path = `${c.id}/${id}/${name}`;
    const up = await sb.storage.from('documents').upload(path, blob, { upsert: true, contentType: 'application/pdf' }); if (up.error) throw up.error;
    must(await sb.from('documents').insert({ id, client_id: c.id, site_id: sites.find(x => x.ref_code === m.site)?.id || null, folder_id: m.folder, title: m.title, ref: m.ref, version: '1.0', summary: m.summary, issued_on: iso(todayD()), review_on: iso(addD(365)), kind: 'document', storage_path: path, file_name: name, file_type: 'pdf', size_kb: m.kb }));
    n++;
  }
  return n;
}

// button on All clients
{ const _ro = typeof renderOverview === 'function' ? renderOverview : null;
  if (_ro) renderOverview = async function () { await _ro.apply(this, arguments); demoButton(); }; }
async function demoButton() {
  if (!isAdv() || S.viewAs || $('#demo-btn') || $('#demo-ra')) return;
  const ex = CLIENTS.find(c => c.name === DEMO_NAME);
  if (ex) {
    const { count } = await sb.from('documents').select('id', { count: 'exact', head: true }).eq('client_id', ex.id).eq('folder_id', 'wks');
    const host = $('#tl-btns'); if (count || !host || $('#demo-ra')) return;
    host.insertAdjacentHTML('beforeend', '<button class="btn" id="demo-ra">Add sample risk assessments to Window Wizards</button>');
    $('#demo-ra').onclick = () => dialog('Add sample risk assessments?', `<p>Adds 13 sample risk assessments (PDFs) to Window Wizards: office, DSE, showroom, profile cutting, welding, glazing, warehouse, forklift, manual handling, deliveries, solvent cleaner, first aid needs and yard traffic. Each one is marked as a sample for a made-up company.</p><p class="sample" id="demo-prog"></p>`, 'Add them', async () => {
      const n = await addDemoRAs(ex, t => { const p = $('#demo-prog'); if (p) p.textContent = t; });
      toast(`${plural(n, 'risk assessment')} added to Window Wizards`); await reload();
    });
    return;
  }
  const host = $('#tl-btns') || $('#ov-head'); if (!host) return;
  host.insertAdjacentHTML('beforeend', '<button class="btn" id="demo-btn">Set up the Window Wizards demo</button>');
  $('#demo-btn').onclick = () => dialog('Set up the Window Wizards demo?', `<p>This adds a made-up client, <b>${DEMO_NAME}</b>, a uPVC window frame manufacturer with three sites (Treforest factory, Cardiff showroom, Bridgend warehouse). It comes filled in with staff, training, first aiders, job roles, inspections, equipment, COSHH, accidents, hazards, actions, visits, toolbox talks, key dates and emergency information, plus your standard H&amp;S management system and 13 sample risk assessments, all published.</p><p class="muted">Everything is invented. Nobody is emailed and it has no logins: use <b>View as client</b> to show it. It takes about a minute.</p><p class="sample" id="demo-prog"></p>`, 'Set it up', async () => {
    const r = await buildDemo(t => { const p = $('#demo-prog'); if (p) p.textContent = t; });
    toast(`Window Wizards is ready${r.docs ? `, with ${plural(r.docs, 'document')}` : ''}`); await reload();
  });
}
