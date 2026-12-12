"""Capture stills of a mocked 'Marks with Sparks' portal at each access level for the user guide video.
Usage: python3 demo.py admin|download|level1"""
import sys, re
LEVEL = sys.argv[1]
src = open('/home/claude/bluejai-portal/test/harness.py').read()
src = src.split('\ndef run():')[0]
src = src.replace('1st Choice Accident Repair Centre', 'Marks with Sparks Ltd').replace('#5D287A', '#0B5D6B').replace('1CAR', 'MWS')
sys.argv = ['x', 'client']
g = {'__name__': 'demo'}
exec(src, g)
DATA, C, S1, S2, D, doc = g['DATA'], g['C'], g['S1'], g['S2'], g['D'], g['doc']
ME = '00000000-0000-0000-0000-0000000000c1'

cl = DATA['clients'][0]
cl.update({'address': 'Unit 4 Volt Park, Swansea SA6 8QR', 'hidden_folders': ['havs', 'hs'], 'level1_folders': ['act', 'mh', 'fa'], 'level2_hidden': ['hs']})
DATA['sites'] = [{'id': S1, 'client_id': C, 'name': 'Swansea head office', 'ref_code': 'SW'}, {'id': S2, 'client_id': C, 'name': 'Cardiff depot', 'ref_code': 'CF'}]
DATA['documents'] = [
    doc(1, 'pol', 'Health and safety policy: statement of intent', D(300), sub='Policy'),
    doc(2, 'pol', 'Arrangement: Electrical safety', D(280), sub='Arrangements'),
    doc(3, 'pol', 'Arrangement: Accident reporting', D(-4), sub='Arrangements'),
    doc(4, 'pol', 'Procedure: Safe isolation', D(120), sub='Procedures'),
    doc(5, 'pol', 'Procedure: Working at height', D(60), sub='Procedures'),
    doc(10, 'act', 'Safe isolation and live working', D(150)),
    doc(11, 'act', 'Ladders and stepladders', D(-12)),
    doc(12, 'act', 'Cable pulling and containment', D(90)),
    doc(13, 'act', 'Chasing walls (silica dust)', D(25)),
    doc(14, 'off', 'Office and display screen equipment', D(200), S1),
    doc(15, 'mh', 'Moving cable drums and consumer units', D(180)),
    doc(16, 'coshh', 'Cable lubricant and PVC solvent', D(210)),
    doc(17, 'fra', 'Fire risk assessment, Swansea head office', D(250), S1),
    doc(18, 'fra', 'Fire risk assessment, Cardiff depot', D(15), S2),
    doc(19, 'eqp', 'PAT testing register', D(40)),
    doc(20, 'fa', 'First aid needs assessment', D(160)),
    doc(21, 'trn', 'Driving for work (vans)', D(130)),
    doc(22, 'bld', 'Asbestos management survey', None, S2),
]
STAFF = [('st1', 'Mark Sparks', 'Managing director', 'mark@markswithsparks.example', S1), ('st2', 'Penny Watts', 'Operations supervisor', 'penny@markswithsparks.example', S1),
         ('st3', 'Dylan Cable', 'Apprentice electrician', 'dylan@markswithsparks.example', S2), ('st4', 'Ffion Fuse', 'Approved electrician', 'ffion@markswithsparks.example', S2),
         ('st5', 'Owen Ohm', 'Electrician', 'owen@markswithsparks.example', S1)]
DATA['staff'] = [{'id': i, 'client_id': C, 'site_id': s, 'name': n, 'job_role': r, 'email': e, 'active': True, 'responsible': i in ('st1', 'st2', 'st4')} for i, n, r, e, s in STAFF]
DATA['actions'] = [
    {'id': 'x1', 'client_id': C, 'site_id': S2, 'visit_id': 'v0', 'title': 'Replace damaged stepladder in van 3', 'owner': 'Penny Watts', 'assignees': [{'id': 'st2', 'name': 'Penny Watts', 'email': 'penny@markswithsparks.example'}], 'due_on': D(-3), 'source': 'Visit', 'status': 'open'},
    {'id': 'x2', 'client_id': C, 'site_id': S1, 'visit_id': 'v0', 'title': 'Book face-fit testing for chasing work', 'owner': 'Mark Sparks', 'assignees': [{'id': 'st1', 'name': 'Mark Sparks', 'email': 'mark@markswithsparks.example'}], 'due_on': D(9), 'source': 'Visit', 'status': 'open'},
    {'id': 'x3', 'client_id': C, 'site_id': S2, 'visit_id': None, 'title': 'Clear storage from fire exit route', 'owner': 'Ffion Fuse', 'assignees': [{'id': 'st4', 'name': 'Ffion Fuse', 'email': 'ffion@markswithsparks.example'}], 'due_on': D(4), 'source': 'Hazard report', 'status': 'open'},
]
DATA['training'] = [{'id': 't1', 'client_id': C, 'staff_id': 'st3', 'course_id': 'c1', 'completed_on': D(-90), 'expires_on': None}, {'id': 't2', 'client_id': C, 'staff_id': 'st4', 'course_id': 'c2', 'completed_on': D(-340), 'expires_on': D(25)}]
DATA['key_dates'] = [{'id': 'k1', 'client_id': C, 'site_id': S1, 'title': 'Van insurance renewal', 'category': 'Vehicles', 'due_on': D(6), 'reminders': True}, {'id': 'k2', 'client_id': C, 'site_id': S2, 'title': 'Fire extinguisher service', 'category': 'Fire safety', 'due_on': D(18), 'reminders': True}]
DATA['incidents'] = [
    {'id': 'i9', 'ref': 'INC-0004', 'client_id': C, 'site_id': S2, 'incident_type': 'Lost time', 'occurred_on': D(-8), 'location': 'Customer site, Pontypridd', 'injury': 'Strained back', 'description': 'Strained back lifting a cable drum from the van', 'riddor': False, 'status': 'Reported', 'reported_by': ME, 'riddor_check': None},
    {'id': 'i1', 'ref': 'INC-0003', 'client_id': C, 'site_id': S1, 'incident_type': 'Near miss', 'occurred_on': D(-3), 'location': 'Stores', 'injury': 'No injury', 'description': 'Stepladder foot slipped on wet floor', 'riddor': False, 'status': 'Closed'},
]
DATA['coshh'] = [{'id': 'co1', 'client_id': C, 'site_id': None, 'product': 'Cable pulling lubricant', 'used_for': 'Cable pulling', 'hazards': ['Eye irritant'], 'controls': 'Gloves, eye protection', 'assessment_ref': 'MWS-COSHH-01', 'sds_document_id': None}]
DATA['contractors'] = [{'id': 'cn1', 'client_id': C, 'site_id': None, 'name': 'Volt Scaffolding Ltd', 'work': 'Scaffold towers', 'email': 'hire@volt.example', 'rams_ok': True, 'insurance_expires': D(100), 'inducted': True, 'on_site': False}]
DATA['activity'] = [{'id': 1, 'client_id': C, 'text': 'Amie published Fire risk assessment, Cardiff depot', 'created_at': D(0) + 'T08:00:00Z'}, {'id': 2, 'client_id': C, 'text': 'Penny Watts signed Safe isolation and live working', 'created_at': D(-1) + 'T15:00:00Z'}]
DATA['visits'][0].update({'visit_type': 'Quarterly safety visit', 'location': 'Swansea head office'}); DATA['visits'][1].update({'visit_type': 'Quarterly safety visit', 'location': 'Cardiff depot'})
DATA['signoffs'] = [{'id': 'so1', 'client_id': C, 'document_id': 'dddddddd-0000-0000-0000-000000000010', 'sent_at': D(-3) + 'T09:00:00Z', 'documents': {'title': 'Safe isolation and live working'}}]
DATA['signoff_people'] = [{'id': 'sp1', 'signoff_id': 'so1', 'staff_id': 'st3', 'user_id': None, 'name': 'Dylan Cable', 'signed_at': None}, {'id': 'sp2', 'signoff_id': 'so1', 'staff_id': 'st2', 'user_id': None, 'name': 'Penny Watts', 'signed_at': D(-1) + 'T15:00:00Z'}]
DATA['inspection_types'] = [{'id': 'it1', 'client_id': C, 'name': 'Van safety check', 'description': 'Tyres, lights, racking, ladders secured', 'interval_days': 7, 'sort': 0, 'questions': ['Tyres and lights OK', 'Ladders secured on roof rack', 'First aid kit and fire extinguisher in van', 'Racking and load secure']},
                            {'id': 'it2', 'client_id': C, 'name': 'Fire alarm weekly test', 'description': 'Test a different call point each week', 'interval_days': 7, 'sort': 1},
                            {'id': 'it3', 'client_id': C, 'name': 'Ladder pre-use inspection', 'description': 'Stiles, feet, rungs, locking bars', 'interval_days': 30, 'sort': 2}]
DATA['inspections'] = [{'id': 'in1', 'client_id': C, 'type_id': 'it1', 'site_id': S2, 'inspected_on': D(-9), 'result': 'pass', 'done_by': 'Ffion Fuse', 'notes': 'All good', 'file_path': None}, {'id': 'in2', 'client_id': C, 'type_id': 'it2', 'site_id': S1, 'inspected_on': D(-3), 'result': 'pass', 'done_by': 'Penny Watts', 'notes': 'Call point 2', 'file_path': None}]
DATA['equipment'] = [{'id': 'eq1', 'client_id': C, 'site_id': S1, 'category': 'Access equipment', 'name': 'Podium step, stores', 'ref': 'MWS-EQ-001', 'serial': 'PS-22', 'location': 'Stores', 'interval_days': 90, 'last_inspected': D(-100), 'next_due': D(-10), 'in_service': True},
                     {'id': 'eq2', 'client_id': C, 'site_id': S2, 'category': 'Test equipment', 'name': 'Multifunction tester (calibration)', 'ref': 'MWS-EQ-002', 'serial': 'MFT-1741', 'location': 'Van 3', 'interval_days': 365, 'last_inspected': D(-300), 'next_due': D(65), 'in_service': True}]
DATA['equipment_checks'] = []
DATA['emergency_info'][0].update({'address_999': 'Unit 4 Volt Park, Swansea SA6 8QR', 'what3words': 'lamp.switch.bright', 'muster_point': 'Front car park by the gate', 'water_off': 'Stopcock in the kitchen', 'electric_off': 'Main isolator in the stores', 'gas_off': 'No gas supply', 'first_aid': 'Kitchen wall', 'fire_panel': 'Reception', 'nearest_ae': 'Morriston Hospital', 'plan_path': None})
DATA['emergency_contacts'] = [{'id': 'ecn1', 'client_id': C, 'site_id': S1, 'role': 'Site manager', 'name': 'Penny Watts', 'phone': '07700 900412', 'email': None, 'sort': 0}, {'id': 'ecn2', 'client_id': C, 'site_id': None, 'role': 'First aider', 'name': 'Ffion Fuse', 'phone': '07700 900538', 'email': None, 'sort': 1}]
DATA['contracts'][0].update({'service': 'Competent person service', 'fee': '£195 a month', 'notice': '3 months'})
for v in DATA['invoices']: v['amount'] = 195
DATA['requests'] = [{'id': 'r1', 'client_id': C, 'created_by': ME, 'about': 'Working at height', 'message': 'Can we add mobile scaffold towers to the assessment?', 'status': 'new', 'reply': None, 'document_id': None, 'created_at': D(-1) + 'T09:00:00Z'}]
DATA['asks'] = [{'id': 'a1', 'client_id': C, 'title': 'Latest EICR for the Cardiff depot', 'reason': 'Needed for the fire risk assessment', 'due_on': D(10), 'status': 'open', 'document_id': None}]
DATA['toolbox_talks'] = [{'id': 'tb1', 'client_id': C, 'site_id': S2, 'title': 'Safe isolation: lock off, prove dead', 'given_on': D(-6), 'given_by': 'Penny Watts', 'notes': None, 'created_at': D(-6) + 'T08:00:00Z'}]
DATA['toolbox_attendees'] = [{'id': 'ta1', 'talk_id': 'tb1', 'staff_id': 'st3', 'name': 'Dylan Cable', 'signature': None, 'signed_at': D(-6) + 'T08:30:00Z'}, {'id': 'ta2', 'talk_id': 'tb1', 'staff_id': 'st4', 'name': 'Ffion Fuse', 'signature': None, 'signed_at': D(-6) + 'T08:30:00Z'}]
if LEVEL == 'level1': DATA['incidents'][0]['reported_by'] = 'someone-else'
WHO = {'admin': ('Mark Sparks', 'Managing director', 'mark@markswithsparks.example'), 'download': ('Penny Watts', 'Operations supervisor', 'penny@markswithsparks.example'), 'level1': ('Dylan Cable', 'Apprentice electrician', 'dylan@markswithsparks.example')}[LEVEL]
DATA['profiles'] = [DATA['profiles'][0], {'id': ME, 'email': WHO[2], 'full_name': WHO[0], 'job_title': WHO[1], 'role': 'client', 'client_id': C, 'access': LEVEL, 'site_ids': None, 'access_expires': None}]
others = [('c2', 'Penny Watts', 'Operations supervisor', 'download'), ('c3', 'Dylan Cable', 'Apprentice electrician', 'level1'), ('c4', 'Mark Sparks', 'Managing director', 'admin')]
for i, n, j, a in others:
    if n != WHO[0]:
        DATA['profiles'].append({'id': f'00000000-0000-0000-0000-0000000000{i}', 'email': n.split()[0].lower() + '@markswithsparks.example', 'full_name': n, 'job_title': j, 'role': 'client', 'client_id': C, 'access': a, 'site_ids': None, 'access_expires': None})
# user record the auth mock returns
g['handle'].__globals__['DATA'] = DATA

import json
from playwright.sync_api import sync_playwright
PORT, jwt, handle = g['PORT'], g['jwt'], g['handle']
OUT = f'/home/claude/video/stills/{LEVEL}'
import os; os.makedirs(OUT, exist_ok=True)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--lang=en-GB'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1.5, locale='en-GB')
    ctx.route('https://mock.supabase.co/**', handle)
    ctx.route(f'http://127.0.0.1:{PORT}/config.js*', lambda r, q: r.fulfill(status=200, content_type='application/javascript', body='window.PORTAL_CONFIG={supabaseUrl:"https://mock.supabase.co",supabaseAnonKey:"anon"};'))
    tok = jwt({'sub': ME, 'aal': 'aal2', 'amr': [{'method': 'password', 'timestamp': 1}, {'method': 'totp', 'timestamp': 2}], 'exp': 4102444800, 'role': 'authenticated'})
    sess = json.dumps({'access_token': tok, 'refresh_token': 'r', 'expires_at': 4102444800, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': ME, 'email': WHO[2]}})
    ctx.add_init_script(f"localStorage.setItem('sb-mock-auth-token', {json.dumps(sess)})")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_timeout(2500)
    n = [0]
    def shot(name, wait=500):
        pg.wait_for_timeout(wait); n[0] += 1
        pg.evaluate("document.querySelectorAll('dialog, .dlg, .modal, [role=dialog], dialog *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; if (e.scrollLeft) e.scrollLeft = 0 })")
        pg.screenshot(path=f'{OUT}/{n[0]:02d}_{name}.jpg', type='jpeg', quality=92)
    def go(h, wait=600):
        pg.keyboard.press('Escape'); pg.evaluate(f"location.hash='{h}'"); pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(wait)
    def safe(f):
        try: f()
        except Exception as e: errs.append(f'step: {e}'.split('\n')[0])
    if LEVEL == 'admin':
        go('home'); shot('home', 900)
        safe(lambda: (pg.click('#ring'), shot('score')))
        go('f-pol'); shot('mgmt_system')
        go('sites'); shot('sites')
        go('contract'); shot('contract')
        go('actions'); shot('actions')
        safe(lambda: (pg.evaluate('actionDialog()'), pg.fill('#na-t', 'Check RCD on site generator'), pg.locator('[data-rp]').nth(1).check(), shot('action_rp')))
        go('week'); safe(lambda: (pg.click('#cal-add'), shot('calendar')))
    elif LEVEL == 'download':
        go('home'); shot('home', 900)
        go('week'); shot('week')
        go('inspections'); shot('inspections')
        safe(lambda: (pg.locator('.icard [data-irec]').first.click(), pg.click('#rc-all'), print('OVERFLOW', pg.evaluate("[...document.querySelectorAll('dialog, dialog *')].filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX != 'visible').map(e => e.tagName + '.' + e.className + ' ' + e.scrollWidth + '/' + e.clientWidth + ' ' + getComputedStyle(e).overflowX)")), shot('inspection_record')))
        go('equipment'); shot('equipment')
        go('toolbox'); shot('toolbox')
        def tb():
            pg.click('#tb-new'); pg.wait_for_timeout(300); pg.fill('#tbt-t', 'Using stepladders safely'); pg.locator('[data-tba]').nth(0).check(); pg.locator('[data-tba]').nth(1).check(); shot('toolbox_new')
            pg.click('#g-ok'); pg.wait_for_timeout(900)
            pad = pg.locator('.sg-pad').first; bb = pad.bounding_box()
            pg.mouse.move(bb['x'] + 30, bb['y'] + 50); pg.mouse.down()
            for x, y in [(60, 25), (90, 60), (120, 30), (150, 55), (190, 35), (230, 50)]: pg.mouse.move(bb['x'] + x, bb['y'] + y, steps=6)
            pg.mouse.up(); shot('toolbox_sign')
        safe(tb)
        go('accidents'); shot('accidents')
        go('home'); safe(lambda: (pg.click('#rd-home [data-rdcheck]'), shot('riddor_check')))
    else:
        go('home'); shot('home', 900)
        go('all'); shot('documents')
        go('home'); safe(lambda: (pg.click('#q-haz'), pg.fill('#hz-x', 'Extension lead trailing across the stores walkway'), shot('hazard')))
        go('emergency'); shot('emergency')
    b.close()
print('ERRORS', errs)
print(sorted(os.listdir(OUT)))
