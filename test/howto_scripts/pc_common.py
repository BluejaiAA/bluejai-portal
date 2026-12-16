PC_SETUP = r"""(() => {
  const c = client(); c.checks_on = true; S.me.checks_on = true;
  let e = DB.equip.find(x => /corner/i.test(x.name));
  if (!e) { e = { id: '55555555-0000-0000-0000-0000000000e1', client_id: S.client, site_id: DB.sites[0]?.id || null, category: 'Machinery', name: 'Corner cleaner', ref: 'WW-M03', location: 'Welding line', interval_days: 365, in_service: true, checklist: [], doc_ids: [], job_roles: [], contacts: [] }; DB.equip.push(e); }
  e.checklist = [{ id: 'a1', text: 'Guards fitted and undamaged' }, { id: 'a2', text: 'Interlock stops the machine when the guard opens' }, { id: 'a3', text: 'Emergency stop works' }];
  e.doc_ids = DB.docs.slice(0, 2).map(d => d.id); e.contacts = (DB.people || []).filter(p => p.access !== 'level1').map(p => p.id).slice(0, 1);
  window.__pcE = e; window.__pcChecks = [];
  const real = sb.rpc.bind(sb);
  sb.rpc = async (fn, args) => {
    if (fn === 'machine_page') { const last = window.__pcChecks[0]; const now = new Date(); const st = new Date(now); st.setHours(6,0,0,0); const en = new Date(now); en.setHours(18,0,0,0);
      return { data: { id: e.id, name: e.name, ref: e.ref, location: e.location, site: siteName(e.site_id), site_id: e.site_id, client_id: S.client, client_on: !!client().checks_on, me_on: !!(isAdv() || S.me.checks_on), me: S.me.full_name || 'Dylan Cable',
        checklist: e.checklist, shift: { name: 'Days', start: st, end: en }, last: last || null, current: last || null,
        docs: DB.docs.filter(d => e.doc_ids.includes(d.id)).map(d => ({ id: d.id, title: d.title })), roles: [{ id: 'r1', name: 'Cutting and welding operator' }] }, error: null }; }
    if (fn === 'submit_precheck') { const fail = args.ans.some(a => !a.ok); window.__pcChecks.unshift({ who: S.me.full_name || 'Dylan Cable', at: new Date().toISOString(), result: fail ? 'fail' : 'pass' }); window.__pcLast = args; return { data: 'ck-' + window.__pcChecks.length, error: null }; }
    if (fn === 'suggest_check_item') { window.__pcSug = args; return { data: null, error: null }; }
    if (fn === 'set_checks_for') { return { data: null, error: null }; }
    if (fn === 'my_profile') return { data: { name: S.me.full_name, email: S.me.email, access: S.me.access, checks_on: true, roles: [{ id: 'r1', name: 'Cutting and welding operator', description: 'PVC cutting and welding.', docs: DB.docs.slice(0, 2).map(d => ({ id: d.id, title: d.title })) }], machines: [{ id: e.id, name: e.name, ref: e.ref }], checks: window.__pcChecks.map(c => ({ machine: e.name, at: c.at, result: c.result })) }, error: null };
    return real(fn, args);
  };
  const realFrom = sb.storage.from.bind(sb.storage); sb.storage.from = b => b === 'prechecks' ? { upload: async p => ({ data: { path: p }, error: null }), createSignedUrl: async () => ({ data: { signedUrl: '/howto/home.jpg' }, error: null }) } : realFrom(b);
  PC.checks = [{ id: 'k1', client_id: S.client, site_id: e.site_id, equipment_id: e.id, user_name: 'Kieran Jones', shift_name: 'Days', checked_at: new Date(Date.now() - 864e5).toISOString(), result: 'fail', photos_purged: false, answers: [{ id: 'a1', text: 'Guards fitted and undamaged', ok: true }, { id: 'a3', text: 'Emergency stop works', ok: false, note: 'Button sticks', photo: 'x/y/p.jpg' }] },
               { id: 'k2', client_id: S.client, site_id: e.site_id, equipment_id: e.id, user_name: 'Dylan Price', shift_name: 'Nights', checked_at: new Date(Date.now() - 2 * 864e5).toISOString(), result: 'pass', answers: [{ id: 'a1', text: 'Guards fitted and undamaged', ok: true }] }];
  PC.sugg = [{ id: 's1', client_id: S.client, equipment_id: e.id, text: 'Check the air hose for damage', by_name: 'Dylan Price', created_at: new Date().toISOString(), status: 'new' }];
  PC.shifts = [{ id: 'h1', client_id: S.client, site_id: null, name: 'Days', starts: '06:00:00', ends: '18:00:00', sort: 1 }, { id: 'h2', client_id: S.client, site_id: null, name: 'Nights', starts: '18:00:00', ends: '06:00:00', sort: 2 }];
  if (isAdv() || canContribute()) TOOLS.prechecks = PC_TOOL; TOOLS.myprofile = MP_TOOL;
})()"""
