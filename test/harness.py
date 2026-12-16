"""Click through the live portal against a mocked Supabase, collecting errors and screenshots."""
import json, base64, re, sys, threading, http.server, socketserver, functools, uuid, datetime as dt
from playwright.sync_api import sync_playwright

WEB = '/home/claude/bluejai-portal/web'
PORT = 8765
ROLE = sys.argv[1] if len(sys.argv) > 1 else 'adviser'

def jwt(payload):
    b = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    return f"{b({'alg':'HS256','typ':'JWT'})}.{b(payload)}.sig"

today = dt.date.today()
D = lambda n: (today + dt.timedelta(days=n)).isoformat()
C = '11111111-0000-0000-0000-000000000001'
S1, S2 = '22222222-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000002'
ME = '00000000-0000-0000-0000-00000000000a' if ROLE == 'adviser' else '00000000-0000-0000-0000-0000000000c1'
FOLD = [('pol','H&S management system'),('off','Office risk assessments'),('wks','Workshop risk assessments'),('act','Work activity risk assessments'),('mh','Manual handling risk assessments'),('coshh','COSHH assessments'),('havs','HAVS assessments'),('fra','Fire risk assessment'),('eqp','Work equipment'),('fa','First aid'),('trn','Transport and driving'),('hs','Health surveillance'),('bld','Building file'),('hse','HSE and inspection visits'),('up','Shared with Amie')]
def doc(i, f, t, rev, site=None, **k):
    return {'id': f'dddddddd-0000-0000-0000-{i:012d}', 'client_id': C, 'site_id': site, 'folder_id': f, 'title': t, 'ref': f'1CAR-{f.upper()}-{i:02d}', 'version': '1.0', 'summary': 'Sample', 'issued_on': D(-30), 'review_on': rev, 'kind': 'document', 'storage_path': None, 'file_name': 'x.pdf', 'file_type': 'pdf', 'size_kb': 300, 'source': 'adviser', 'upload_status': None, 'uploaded_by': None, 'hidden': False, 'sub_group': k.get('sub'), 'created_at': D(-30)+'T10:00:00Z', 'updated_at': D(-i)+'T10:00:00Z'}
DATA = {
 'folders': [{'id': a, 'name': b, 'short_name': b, 'description': 'desc', 'sort': i} for i, (a, b) in enumerate(FOLD)],
 'settings': [{'id': 1, 'adviser_name': 'Amie', 'adviser_email': 'amie@bluejai.co.uk', 'adviser_phone': '07823 884736', 'portal_url': 'https://portal.bluejai.co.uk'}],
 'clients': [{'id': C, 'name': '1st Choice Accident Repair Centre', 'address': 'Unit 10 Ipswich Road, Cardiff', 'logo_path': None, 'brand_colour': '#5D287A', 'ref_prefix': '1CAR', 'slug': '1st-choice', 'active': True, 'hidden_folders': ['havs']}],
 'sites': [{'id': S1, 'client_id': C, 'name': 'Cardiff', 'ref_code': 'CF'}, {'id': S2, 'client_id': C, 'name': 'Yeovil', 'ref_code': 'YV'}],
 'documents': [doc(1,'pol','Health and safety policy: statement of intent',D(300),sub='Policy'), doc(2,'pol','Arrangement: Fire safety',D(300),sub='Arrangements'), doc(8,'pol','Procedure: Using the vehicle lifts',D(40),sub='Procedures'), doc(9,'pol','Arrangement: Accident reporting',D(-4),sub='Arrangements'), doc(3,'wks','Spray booth and paint mixing room',D(-10),S1), doc(4,'wks','Vehicle lifts',D(20),S2), doc(5,'fra','Fire risk assessment',D(200),S1), doc(6,'bld','Asbestos management survey',None), doc(7,'up','Yard photo',None)|{'source':'client','upload_status':'new','uploaded_by':'00000000-0000-0000-0000-0000000000c1'}],
 'requests': [{'id': 'r1', 'client_id': C, 'created_by': '00000000-0000-0000-0000-0000000000c1', 'about': 'Spray booth', 'message': 'Please update', 'status': 'new', 'reply': None, 'document_id': None, 'created_at': D(-1)+'T09:00:00Z'}],
 'asks': [{'id': 'a1', 'client_id': C, 'title': 'LEV report', 'reason': 'Overdue', 'due_on': D(10), 'status': 'open', 'document_id': None}],
 'visits': [{'id': 'v1', 'client_id': C, 'site_id': None, 'visit_type': 'Safety MOT', 'starts_at': D(20)+'T09:30:00Z', 'ends_at': D(20)+'T12:30:00Z', 'location': 'Cardiff', 'agenda': [{'item': 'Walk-round', 'who': 'Manager'}], 'did': [], 'status': 'planned', 'report_document_id': None},
            {'id': 'v0', 'client_id': C, 'site_id': None, 'visit_type': 'Safety MOT', 'starts_at': D(-30)+'T09:30:00Z', 'ends_at': D(-30)+'T12:30:00Z', 'location': 'Cardiff', 'agenda': [], 'did': ['Inspected workshop'], 'status': 'done', 'report_document_id': None}],
 'actions': [{'id': 'x1', 'client_id': C, 'site_id': None, 'visit_id': 'v0', 'title': 'Book LEV exam', 'owner': 'Director', 'due_on': D(-5), 'source': 'Visit', 'status': 'open'}],
 'staff': [{'id': 'st1', 'client_id': C, 'site_id': S1, 'name': 'Sprayer 1', 'job_role': 'Sprayer', 'email': 's1@x.com', 'active': True, 'responsible': True}, {'id': 'st2', 'client_id': C, 'site_id': S1, 'name': 'Shop Manager', 'job_role': 'Manager', 'email': 'mgr@x.com', 'active': True, 'responsible': True}],
 'signoffs': [{'id': 'so1', 'client_id': C, 'document_id': 'dddddddd-0000-0000-0000-000000000003', 'sent_at': D(-3)+'T09:00:00Z', 'documents': {'title': 'Spray booth and paint mixing room'}}],
 'signoff_people': [{'id': 'sp1', 'signoff_id': 'so1', 'staff_id': 'st1', 'user_id': None, 'name': 'Sprayer 1', 'signed_at': None}, {'id': 'sp2', 'signoff_id': 'so1', 'staff_id': None, 'user_id': '00000000-0000-0000-0000-0000000000c1', 'name': 'Director', 'signed_at': None}],
 'courses': [{'id': 'c1', 'client_id': None, 'name': 'Induction', 'sort': 1}, {'id': 'c2', 'client_id': None, 'name': 'Face-fit test', 'sort': 2}],
 'training': [{'id': 't1', 'client_id': C, 'staff_id': 'st1', 'course_id': 'c2', 'completed_on': D(-300), 'expires_on': D(30)}],
 'key_dates': [{'id': 'k1', 'client_id': C, 'site_id': S1, 'title': 'LOLER exam', 'category': 'Work equipment', 'due_on': D(13), 'reminders': True}],
 'toolbox_talks': [], 'toolbox_attendees': [],
 'incidents': [{'id': 'i9', 'ref': 'INC-0009', 'client_id': C, 'site_id': S1, 'incident_type': 'Lost time', 'occurred_on': D(-8), 'location': 'Bay 2', 'injury': 'Cut hand', 'description': 'Cut on panel edge', 'riddor': False, 'status': 'Reported', 'reported_by': '00000000-0000-0000-0000-0000000000c1', 'riddor_check': None}, {'id': 'i1', 'client_id': C, 'site_id': S1, 'incident_type': 'Near miss', 'occurred_on': D(-3), 'location': 'Bay 4', 'injury': 'No injury', 'description': 'Bonnet slipped', 'riddor': False, 'status': 'Closed'}],
 'coshh': [{'id': 'co1', 'client_id': C, 'site_id': None, 'product': '2K clear coat', 'used_for': 'Top coat', 'hazards': ['Flammable', 'May cause asthma'], 'controls': 'Booth, RPE', 'assessment_ref': 'HS-01', 'sds_document_id': None}],
 'contractors': [{'id': 'cn1', 'client_id': C, 'site_id': None, 'name': 'Gutter contractor', 'work': 'Gutters', 'email': 'g@x.com', 'rams_ok': True, 'insurance_expires': D(100), 'inducted': True, 'on_site': False}],
 'activity': [{'id': 1, 'client_id': C, 'text': 'Amie published Fire risk assessment', 'created_at': D(0)+'T08:00:00Z'}],
 'acknowledgements': [], 'document_versions': [],
 'contracts': [{'client_id': C, 'service': 'Competent person service', 'fee': '£250 a month', 'starts_on': D(-200), 'ends_on': None, 'renews_on': D(165), 'notice': '3 months', 'notes': None, 'agreement_path': C + '/contract/agreement.pdf', 'agreement_name': 'agreement.pdf'}],
 'invoices': [{'id': 'iv1', 'client_id': C, 'number': 'BJ-0001', 'issued_on': D(-40), 'due_on': D(-10), 'amount': 250, 'status': 'unpaid', 'paid_on': None, 'file_path': None, 'file_name': None}, {'id': 'iv2', 'client_id': C, 'number': 'BJ-0000', 'issued_on': D(-70), 'due_on': D(-40), 'amount': 250, 'status': 'paid', 'paid_on': D(-45), 'file_path': None, 'file_name': None}],
 'library': [{'id': 'lb1', 'title': 'Spray booth and paint mixing room', 'category': 'Workshop', 'description': 'Bodyshop template', 'file_path': 'x/spray.docx', 'file_name': 'spray.docx', 'file_type': 'docx', 'version': '2.0', 'shared': True, 'updated_at': D(-5)+'T10:00:00Z'}, {'id': 'lb2', 'title': 'Manual handling assessment form', 'category': 'Manual handling', 'description': None, 'file_path': 'x/mh.docx', 'file_name': 'mh.docx', 'file_type': 'docx', 'version': '1.0', 'shared': False, 'updated_at': D(-9)+'T10:00:00Z'}],
 'inspection_types': [{'id': 'it1', 'client_id': C, 'name': 'Fire doors', 'description': 'Closers, seals, gaps', 'interval_days': 90, 'sort': 0, 'questions': ['Doors close fully on their own', 'Seals undamaged', 'Not wedged open']}, {'id': 'it2', 'client_id': C, 'name': 'Fire alarm weekly test', 'description': 'Call point', 'interval_days': 7, 'sort': 1}, {'id': 'it3', 'client_id': C, 'name': 'Fixed electrical installation (EICR)', 'description': 'Wiring', 'interval_days': 1825, 'sort': 2}],
 'inspections': [{'id': 'in1', 'client_id': C, 'type_id': 'it1', 'site_id': S1, 'inspected_on': D(-100), 'result': 'pass', 'done_by': 'Dave', 'notes': 'All good', 'file_path': None}, {'id': 'in2', 'client_id': C, 'type_id': 'it2', 'site_id': S1, 'inspected_on': D(-3), 'result': 'advisory', 'done_by': 'Dave', 'notes': 'CP3 slow', 'file_path': 'x/y.pdf'}, {'id': 'in3', 'client_id': C, 'type_id': 'it2', 'site_id': S2, 'inspected_on': D(-2), 'result': 'pass', 'done_by': 'Sue', 'notes': None, 'file_path': None}],
 'equipment': [{'id': 'eq1', 'client_id': C, 'site_id': S1, 'category': 'Vehicle lifts and ramps', 'name': 'Two-post lift, Bay 1', 'ref': '1CAR-EQ-001', 'serial': 'AB123', 'location': 'Workshop', 'interval_days': 182, 'last_inspected': D(-200), 'next_due': D(-18), 'in_service': True}, {'id': 'eq2', 'client_id': C, 'site_id': S1, 'category': 'Vehicle lifts and ramps', 'name': 'Scissor lift, Bay 2', 'ref': '1CAR-EQ-002', 'serial': None, 'location': 'Workshop', 'interval_days': 182, 'last_inspected': D(-160), 'next_due': D(22), 'in_service': True}, {'id': 'eq3', 'client_id': C, 'site_id': S2, 'category': 'Compressors and air receivers', 'name': 'Main compressor', 'ref': '1CAR-EQ-003', 'serial': 'C-77', 'location': 'Plant room', 'interval_days': 365, 'last_inspected': D(-30), 'next_due': D(335), 'in_service': False}],
 'equipment_checks': [{'id': 'ec1', 'client_id': C, 'equipment_id': 'eq1', 'checked_on': D(-200), 'result': 'pass', 'done_by': 'Allianz', 'notes': None, 'file_path': None}],
 'emergency_info': [{'id': 'em1', 'client_id': C, 'site_id': S1, 'address_999': 'Unit 10 Ipswich Road, Cardiff CF23 9AQ', 'what3words': 'filled.count.soap', 'muster_point': 'Front car park', 'water_off': 'Stopcock under kitchen sink', 'electric_off': 'Main isolator in plant room', 'gas_off': 'Yellow valve by meter', 'first_aid': 'Reception', 'fire_panel': 'Main entrance', 'nearest_ae': 'University Hospital of Wales', 'notes': None, 'plan_path': 'x/plan.png', 'updated_at': D(-1)+'T10:00:00Z'}],
 'emergency_contacts': [{'id': 'ecn1', 'client_id': C, 'site_id': S1, 'role': 'Site manager', 'name': 'David Jones', 'phone': '07700 900412', 'email': 'd@x.com', 'sort': 0}, {'id': 'ecn2', 'client_id': C, 'site_id': None, 'role': 'First aider', 'name': 'Rachel Evans', 'phone': '07700 900538', 'email': None, 'sort': 1}],
 'profiles': [{'id': '00000000-0000-0000-0000-00000000000a', 'email': 'amie@bluejai.co.uk', 'full_name': 'Amie Angell', 'role': 'adviser', 'client_id': None, 'access': 'admin', 'site_ids': None, 'access_expires': None},
              {'id': '00000000-0000-0000-0000-0000000000c1', 'email': 'director@1st.example', 'full_name': 'Director One', 'job_title': 'Director', 'role': 'client', 'client_id': C, 'access': 'admin', 'site_ids': None, 'access_expires': None}],
}

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WEB)
    h.log_message = lambda *a: None
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(('127.0.0.1', PORT), h) as s: s.serve_forever()
threading.Thread(target=serve, daemon=True).start()

calls = []
def handle(route, req):
    url, m = req.url, req.method
    hdr = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'content-type': 'application/json'}
    if m == 'OPTIONS': return route.fulfill(status=200, headers=hdr, body='')
    path = re.sub(r'^https://mock\.supabase\.co', '', url)
    calls.append((m, path.split('?')[0]))
    if path.startswith('/auth/v1/user'):
        return route.fulfill(status=200, headers=hdr, body=json.dumps({'id': ME, 'email': 'me@x.com', 'factors': [{'id': 'f1', 'factor_type': 'totp', 'status': 'verified'}]}))
    if path.startswith('/auth/v1/'):
        return route.fulfill(status=200, headers=hdr, body='{}')
    if path.startswith('/functions/v1/'):
        return route.fulfill(status=200, headers=hdr, body=json.dumps({'ok': True, 'items': [{'tag': 'HSE news', 'title': 'Test news item', 'link': 'https://press.hse.gov.uk'}], 'factors': {}, 'sent': 1}))
    if path.startswith('/storage/v1/object/') and m == 'POST' and '/sign/' not in path:
        return route.fulfill(status=200, headers=hdr, body=json.dumps({'Key': path, 'Id': 'x'}))
    if path.startswith('/storage/v1/object/') and m == 'GET' and '/sign/' not in path:
        return route.fulfill(status=200, headers={**hdr, 'content-type': 'application/octet-stream'}, body=b'PK\x03\x04 test')
    if path.startswith('/storage/v1/object/sign'):
        return route.fulfill(status=200, headers=hdr, body=json.dumps({'signedURL': '/object/sign/documents/x.pdf?token=t'}))
    if path.startswith('/rest/v1/rpc/'):
        return route.fulfill(status=200, headers=hdr, body=json.dumps(DATA['clients'][0] | {'colour': '#5D287A'}))
    mt = re.match(r'/rest/v1/(\w+)', path)
    if mt:
        t = mt.group(1); rows = DATA.get(t, [])
        single = 'vnd.pgrst.object' in (req.headers.get('accept') or '')
        if m in ('POST', 'PATCH'):
            body = json.loads(req.post_data or '{}')
            if m == 'POST' and isinstance(body, list) and len(body) > 1:
                out = [{'id': str(uuid.uuid4())} | b for b in body]; rows.extend(out); DATA[t] = rows
                return route.fulfill(status=201, headers=hdr, body=json.dumps(out))
            body = body[0] if isinstance(body, list) and body else body
            if isinstance(body, dict):
                if m == 'POST': body = {'id': str(uuid.uuid4()), 'created_at': dt.datetime.now(dt.UTC).replace(tzinfo=None).isoformat() + 'Z'} | body; rows.append(body)
                else:
                    idm = re.search(r'id=eq\.([\w-]+)', path)
                    for r in rows:
                        if idm and str(r.get('id')) == idm.group(1): r.update(body); body = r
            return route.fulfill(status=201 if m == 'POST' else 200, headers=hdr, body=json.dumps(body if single else [body]))
        if m == 'DELETE': return route.fulfill(status=204, headers=hdr, body='')
        if t == 'profiles' and re.search(r'[?&]id=eq\.', path):
            pid = re.search(r'[?&]id=eq\.([\w-]+)', path).group(1); rows = [r for r in rows if r['id'] == pid]
        elif t == 'profiles' and 'client_id=eq.' in path:
            rows = [r for r in rows if r.get('client_id') == C]
        return route.fulfill(status=200, headers=hdr, body=json.dumps((rows[0] if rows else None) if single else rows))
    route.fulfill(status=404, headers=hdr, body='{}')

if ROLE == 'level1':
    for u in DATA['profiles']:
        if u['id'].endswith('c1'): u['access'] = 'level1'
    for c in DATA['clients']: c['level1_folders'] = ['off', 'act']

def run():
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--lang=en-GB'])
        for vp, tag in [({'width': 1366, 'height': 900}, 'd'), ({'width': 390, 'height': 844}, 'm')]:
            ctx = b.new_context(viewport=vp, locale='en-GB')
            ctx.route('https://mock.supabase.co/**', handle)
            ctx.route(f'http://127.0.0.1:{PORT}/config.js*', lambda r, q: r.fulfill(status=200, content_type='application/javascript', body='window.PORTAL_CONFIG={supabaseUrl:"https://mock.supabase.co",supabaseAnonKey:"anon"};'))
            tok = jwt({'sub': ME, 'aal': 'aal2', 'amr': [{'method': 'password', 'timestamp': 1}, {'method': 'totp', 'timestamp': 2}], 'exp': 4102444800, 'role': 'authenticated'})
            sess = json.dumps({'access_token': tok, 'refresh_token': 'r', 'expires_at': 4102444800, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': ME, 'email': 'me@x.com'}})
            ctx.add_init_script(f"localStorage.setItem('sb-mock-auth-token', {json.dumps(sess)})")
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(f'{tag} pageerror: {e}'))
            pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errs.append(f'{tag} console: {m.text}'))
            pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_timeout(2500)
            if pg.locator('#app').is_hidden(): print('STUCK', errs, [c for c in calls][-15:]); return
            pg.screenshot(path=f'/tmp/live_{ROLE}_{tag}_home.png')
            if ROLE == 'level1':
                nav = pg.evaluate("[...document.querySelectorAll('#snav a.ni')].map(a => a.textContent.trim().replace(/\\d+$/, ''))")
                quick = pg.evaluate("[...document.querySelectorAll('#quick .qa')].map(b => b.textContent.trim())")
                for v in ['actions', 'requests', 'visits', 'training', 'f-pol', 'emergency', 'f-ra', 'all']:
                    pg.evaluate(f"location.hash='{v}'"); pg.wait_for_timeout(300)
                    print('L1', v, '->', pg.evaluate('location.hash'))
                    if tag == 'd': pg.screenshot(path=f'/tmp/live_level1_{v}.png')
                print('L1 nav', tag, nav); print('L1 quick', tag, quick)
                pg.evaluate("location.hash='home'"); pg.wait_for_timeout(300); pg.click('#q-haz'); pg.wait_for_timeout(300)
                pg.fill('#hz-x', 'Box blocking fire exit'); pg.click('#g-ok'); pg.wait_for_timeout(800)
                print('L1 toast', pg.evaluate("document.querySelector('.toast')?.textContent || ''"))
                ctx.close(); continue
            views = ['attention', 'all', 'f-pol', 'f-up', 'visits', 'requests', 'actions', 'signoff', 'training', 'dates', 'accidents', 'coshh', 'contractors', 'pack', 'inspections', 'equipment', 'emergency', 'library', 'f-ra', 'contract', 'toolbox', 'sites'] + (['clients', 'people', 'settings'] if ROLE == 'adviser' else [])
            for v in views:
                pg.evaluate(f"location.hash='{v}'"); pg.wait_for_timeout(250)
                if tag == 'd': pg.screenshot(path=f'/tmp/live_{ROLE}_{v}.png')
            if tag == 'd' and ROLE == 'client':
                # responsible people on an action
                pg.evaluate("location.hash='actions'"); pg.wait_for_timeout(300)
                pg.evaluate("actionDialog()"); pg.wait_for_timeout(300)
                pg.fill('#na-t', 'Fix loose step'); pg.click('#g-ok'); pg.wait_for_timeout(300)
                print('F3 no-owner error:', pg.evaluate("document.querySelector('#g-err')?.textContent"))
                pg.locator('[data-rp]').first.check(); pg.click('#g-ok'); pg.wait_for_timeout(700)
                print('F3 action saved with', pg.evaluate("JSON.stringify(DB.actions.find(a => a.title === 'Fix loose step')?.assignees)"))
                pg.screenshot(path='/tmp/live_client_actions2.png')
                # 7-day check banner and answer
                pg.evaluate("location.hash='home'"); pg.wait_for_timeout(300)
                print('F3 banner:', pg.evaluate("!!document.querySelector('#rd-home .rd-banner')"))
                pg.screenshot(path='/tmp/live_client_home_rd.png')
                pg.click('#tasks-home [data-tkrd]'); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/live_client_rd_dialog.png')
                pg.locator('input[name=rd][value=no]').check(force=True); pg.click('#g-ok'); pg.wait_for_timeout(600)
                # toolbox talk with a signature
                pg.evaluate("location.hash='toolbox'"); pg.wait_for_timeout(300); pg.click('#tb-new'); pg.wait_for_timeout(300)
                pg.fill('#tbt-t', 'Manual handling refresher'); pg.locator('[data-tba]').first.check(); pg.fill('#tbt-x', 'Visitor Vic'); pg.click('#g-ok'); pg.wait_for_timeout(900); print('F3 after save:', pg.evaluate("[document.querySelector('#dlg h3')?.textContent, document.querySelector('#g-err')?.textContent, DB.talks.length, DB.attendees.length]")); pg.screenshot(path='/tmp/live_client_tbsave.png')
                pad = pg.locator('.sg-pad').first; bb = pad.bounding_box()
                pg.mouse.move(bb['x'] + 20, bb['y'] + 30); pg.mouse.down(); pg.mouse.move(bb['x'] + 120, bb['y'] + 60, steps=8); pg.mouse.move(bb['x'] + 200, bb['y'] + 20, steps=8); pg.mouse.up()
                pg.locator('[data-sgsave]').first.click(); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/live_client_sign.png')
                pg.click('#g-ok'); pg.wait_for_timeout(700); pg.screenshot(path='/tmp/live_client_toolbox2.png')
                print('F3 talks', pg.evaluate("DB.talks.length"), 'signed', pg.evaluate("DB.attendees.filter(a => a.signed_at).length"))
                pg.evaluate("location.hash='sites'"); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/live_client_sites2.png')
                pg.evaluate("location.hash='week'"); pg.wait_for_timeout(300); print('F3 cal button', pg.evaluate("!!document.querySelector('#cal-add')"))
            if tag == 'd':
                pg.evaluate("location.hash='all'"); pg.wait_for_timeout(200)
                pg.locator('#list .doc').first.click(); pg.wait_for_timeout(600); pg.screenshot(path=f'/tmp/live_{ROLE}_doc.png'); pg.keyboard.press('Escape')
                pg.click('#gs'); pg.keyboard.type('spray'); pg.wait_for_timeout(300); pg.screenshot(path=f'/tmp/live_{ROLE}_search.png'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
                pg.evaluate("location.hash='home'"); pg.wait_for_timeout(200); pg.click('#ring'); pg.wait_for_timeout(200); pg.keyboard.press('Escape')
                # dialogs
                for h, sel in [('actions', '#t-add'), ('training', '#t-tr'), ('dates', '#t-kd'), ('accidents', '#t-rep'), ('coshh', '#t-co'), ('contractors', '#t-con'), ('signoff', '#t-send'), ('requests', '#rq-new')]:
                    pg.evaluate(f"location.hash='{h}'"); pg.wait_for_timeout(200)
                    if pg.locator(sel).count() and pg.locator(sel).is_visible(): pg.click(sel); pg.wait_for_timeout(200); pg.keyboard.press('Escape')
                pg.evaluate("location.hash='accidents'"); pg.wait_for_timeout(200)
                if pg.locator('#t-rep').count():
                    pg.click('#t-rep'); pg.select_option('#ac-i', index=2); pg.fill('#ac-x', 'test'); pg.click('#g-ok'); pg.wait_for_timeout(400)
                # new tools
                pg.evaluate("location.hash='inspections'"); pg.wait_for_timeout(250)
                pg.locator('.icard [data-irec]').first.click(); pg.wait_for_timeout(200); pg.click('#rc-all'); pg.locator('.yn[data-qi="1"] [data-a=no]').click(); pg.wait_for_timeout(100); pg.screenshot(path=f'/tmp/live_{ROLE}_insp_rec.png'); pg.click('#g-ok'); pg.wait_for_timeout(500)
                pg.locator('#tl-body [data-ihist]').first.click(); pg.wait_for_timeout(200); pg.screenshot(path=f'/tmp/live_{ROLE}_insp_hist.png'); pg.keyboard.press('Escape')
                if pg.locator('#i-choose').count(): pg.click('#i-choose'); pg.wait_for_timeout(200); pg.screenshot(path=f'/tmp/live_{ROLE}_insp_choose.png'); pg.keyboard.press('Escape')
                pg.evaluate("location.hash='equipment'"); pg.wait_for_timeout(250)
                pg.locator('[data-ef=attn]').click(); pg.wait_for_timeout(150); pg.locator('[data-ef=all]').click(); pg.wait_for_timeout(150)
                pg.locator('#tl-body [data-erec]').first.click(); pg.wait_for_timeout(200); pg.click('#g-ok'); pg.wait_for_timeout(500)
                if pg.locator('#e-add').count(): pg.click('#e-add'); pg.wait_for_timeout(200); pg.fill('#eq-n', 'Ladder 1'); pg.screenshot(path=f'/tmp/live_{ROLE}_eq_add.png'); pg.click('#g-ok'); pg.wait_for_timeout(500); pg.keyboard.press('Escape')
                pg.evaluate("location.hash='emergency'"); pg.wait_for_timeout(400); pg.screenshot(path=f'/tmp/live_{ROLE}_emergency_full.png', full_page=True)
                if pg.locator('#m-edit').count(): pg.click('#m-edit'); pg.wait_for_timeout(200); pg.click('#g-ok'); pg.wait_for_timeout(400)
                if pg.locator('#m-con').count(): pg.click('#m-con'); pg.wait_for_timeout(200); pg.fill('#ec-r', 'Fire warden'); pg.fill('#ec-n', 'Tom'); pg.click('#g-ok'); pg.wait_for_timeout(400)
                pg.evaluate("location.hash='home'"); pg.wait_for_timeout(400); pg.screenshot(path=f'/tmp/live_{ROLE}_home_full.png', full_page=True)
                pg.click('#q-haz'); pg.wait_for_timeout(200); pg.set_input_files('#hz-ph', {'name': 'spill.jpg', 'mimeType': 'image/jpeg', 'buffer': b'\xff\xd8\xff'}); pg.fill('#hz-x', 'Oil spill'); pg.screenshot(path=f'/tmp/live_{ROLE}_hazard.png'); pg.click('#g-ok'); pg.wait_for_timeout(500)
                pg.click('#q-acc'); pg.wait_for_timeout(200); pg.set_input_files('#ac-ph', {'name': 'cut.jpg', 'mimeType': 'image/jpeg', 'buffer': b'\xff\xd8\xff'}); pg.fill('#ac-x', 'Cut hand'); pg.click('#g-ok'); pg.wait_for_timeout(600)
                pg.evaluate("location.hash='library'"); pg.wait_for_timeout(300)
                if pg.locator('[data-lbuse]').count(): pg.locator('[data-lbuse]').first.click(); pg.wait_for_timeout(200); pg.click('#g-ok'); pg.wait_for_timeout(600)
                if pg.locator('#lb-add').count(): pg.click('#lb-add'); pg.wait_for_timeout(200); pg.set_input_files('#lb-f', {'name': 'Ladder RA.docx', 'mimeType': 'application/octet-stream', 'buffer': b'PK'}); pg.click('#g-ok'); pg.wait_for_timeout(500)
                pg.evaluate("location.hash='f-ra'"); pg.wait_for_timeout(300); pg.locator('[data-rasub=wks]').click(); pg.wait_for_timeout(200); pg.screenshot(path=f'/tmp/live_{ROLE}_ra_wks.png')
                pg.evaluate("location.hash='week'"); pg.wait_for_timeout(300); pg.screenshot(path=f'/tmp/live_{ROLE}_week.png')
                pg.evaluate("location.hash='accidents'"); pg.wait_for_timeout(300); pg.screenshot(path=f'/tmp/live_{ROLE}_acc2.png')
                if pg.locator('[data-iact]').count(): pg.locator('[data-iact]').first.click(); pg.wait_for_timeout(200); pg.keyboard.press('Escape')
                pg.evaluate("location.hash='actions'"); pg.wait_for_timeout(200)
                if pg.locator('#tl-body [data-adone]').count(): pg.locator('#tl-body [data-adone]').first.click(); pg.wait_for_timeout(200); pg.fill('#dn-n', 'Fixed'); pg.click('#g-ok'); pg.wait_for_timeout(400)
                pg.keyboard.press('Escape')
                if ROLE == 'adviser':
                    pg.evaluate("location.hash='visits'"); pg.wait_for_timeout(200); pg.click('#sched'); pg.wait_for_timeout(200); pg.click('#g-ok'); pg.wait_for_timeout(400)
                    pg.evaluate("location.hash='clients'"); pg.wait_for_timeout(200); pg.click('#cl-add'); pg.wait_for_timeout(200); pg.keyboard.press('Escape')
                    pg.evaluate("location.hash='people'"); pg.wait_for_timeout(200); pg.click('#pu-add'); pg.wait_for_timeout(200); pg.keyboard.press('Escape')
                    pg.evaluate("location.hash='home'"); pg.wait_for_timeout(300)
                    pg.set_input_files('#file', {'name': 'Test RA.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4\n'}); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/live_adviser_upload.png')
                    pg.click('#up-form button[type=submit]'); pg.wait_for_timeout(600)
                else:
                    pg.evaluate("location.hash='signoff'"); pg.wait_for_timeout(200)
                    if pg.locator('#tl-body [data-signme]').count(): pg.locator('#tl-body [data-signme]').first.click(); pg.wait_for_timeout(300)
                    pg.evaluate("location.hash='f-up'"); pg.wait_for_timeout(300)
                    pg.set_input_files('#cfile', {'name': 'photo.jpg', 'mimeType': 'image/jpeg', 'buffer': b'\xff\xd8\xff'}); pg.wait_for_timeout(200); pg.click('#cform button[type=submit]'); pg.wait_for_timeout(600)
                pg.screenshot(path=f'/tmp/live_{ROLE}_end.png')
            else:
                pg.evaluate("location.hash='home'"); pg.wait_for_timeout(300); pg.screenshot(path=f'/tmp/live_{ROLE}_m_home2.png')
                print('mobile width', pg.evaluate('document.documentElement.scrollWidth'))
            ctx.close()
        b.close()
    print('INC', [(i.get('incident_type'), i.get('photo_paths'), i.get('severity')) for i in DATA['incidents']]); print('ACT', [(a.get('title'), a.get('done_note'), a.get('status')) for a in DATA['actions']])
    print('ERRORS:', len(errs)); [print(' ', e) for e in errs[:40]]
    print('writes:', sorted(set(c for c in calls if c[0] in ('POST', 'PATCH', 'DELETE'))))
run()
