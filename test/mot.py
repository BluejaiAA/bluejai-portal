"""Safety MOT: carry one out as Amie against the mocked portal, send it, then look at it as a director, Level 2 and Level 1.
Usage: python3 test/mot.py <questions.json> <photo.jpg> <output folder>"""
import sys, json, re, uuid, os
from urllib.parse import unquote
QS, PHOTO, OUT = sys.argv[1:4]; os.makedirs(OUT, exist_ok=True)
sys.argv = ['harness.py', 'adviser']
here = os.path.dirname(os.path.abspath(__file__))
g = {'__name__': 'mot'}; exec(open(here + '/harness.py').read().rsplit('\nrun()', 1)[0], g)
DATA, C, D, jwt, PORT, base = (g[k] for k in ('DATA', 'C', 'D', 'jwt', 'PORT', 'handle'))
from playwright.sync_api import sync_playwright
DATA['profiles'] += [{'id': '00000000-0000-0000-0000-0000000000c2', 'email': 'mgr@1st.example', 'full_name': 'Siân Tŷ-Gwyn', 'job_title': 'Workshop manager', 'role': 'client', 'client_id': C, 'access': 'download', 'site_ids': None, 'access_expires': None},
    {'id': '00000000-0000-0000-0000-0000000000c3', 'email': 'l1@1st.example', 'full_name': 'Level One', 'job_title': 'Volunteer', 'role': 'client', 'client_id': C, 'access': 'level1', 'site_ids': None, 'access_expires': None}]
for c in DATA['clients']: c['level1_folders'] = ['off', 'hse']
DATA['safety_mots'] = []; DATA['mot_setup'] = []; DATA['doc_reads'] = []; DATA['user_steps'] = []
ME = {'id': '00000000-0000-0000-0000-00000000000a'}; FILES = {}; NET = {'ok': True}; NOTES = []; FAILRPC = {'n': 0}
HDR = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'content-type': 'application/json'}
def handle(route, req):
    path = req.url.replace('https://mock.supabase.co', ''); p0 = unquote(path.split('?')[0]); m = req.method
    J = lambda o, s=200: route.fulfill(status=s, headers=HDR, body=json.dumps(o))
    if m == 'OPTIONS': return J({})
    if not NET['ok']: return route.abort()
    adv = ME['id'].endswith('0a'); me = next(p for p in DATA['profiles'] if p['id'] == ME['id'])
    if p0 == '/auth/v1/user': return J({'id': ME['id'], 'email': me['email'], 'factors': [{'id': 'f1', 'factor_type': 'totp', 'status': 'verified'}]})
    mt = re.match(r'/storage/v1/object/(?:list/)?(mot|documents)/?(.*)', p0)
    if mt and m == 'POST' and '/list/' not in p0:
        raw = req.post_data_buffer or b''; i = raw.find(b'\xff\xd8') if mt[1] == 'mot' else raw.find(b'%PDF'); FILES[mt[1] + '/' + mt[2]] = raw[i:] if i >= 0 else raw; return J({'Key': p0, 'Id': 'x'})
    if mt and m == 'GET': return route.fulfill(status=200, headers={**HDR, 'content-type': 'image/jpeg'}, body=FILES.get(mt[1] + '/' + mt[2], b''))
    if mt and m == 'DELETE':
        for x in json.loads(req.post_data or '{}').get('prefixes', []): FILES.pop(mt[1] + '/' + x, None)
        return J([])
    if '/object/list/mot' in p0: return J([{'name': k.split('/')[-1]} for k in FILES if k.startswith('mot/')])
    if p0 == '/functions/v1/notify': NOTES.append(json.loads(req.post_data)); return J({'ok': True, 'sent': 2, 'failed': 0})
    if p0 == '/rest/v1/rpc/send_safety_mot':
        if FAILRPC['n']: FAILRPC['n'] -= 1; return J({'message': 'Test failure'}, 400)
        b = json.loads(req.post_data); x = next(r for r in DATA['safety_mots'] if r['id'] == b['m']); assert x['rev'] == b['r'], 'rev'
        DATA['documents'].append({**DATA['documents'][0], **b['doc'], 'folder_id': 'hse', 'site_id': x['site_id'], 'ref': x['ref'], 'file_type': 'pdf', 'review_on': None, 'sub_group': None})
        for a in b['acts']: DATA['actions'].append({**a, 'id': str(uuid.uuid4()), 'client_id': C, 'site_id': x['site_id'], 'visit_id': x['visit_id'], 'mot_id': x['id'], 'status': 'open', 'owner': a['owner'] or None})
        x.update(status='sent', sent_at=D(0) + 'T12:00:00Z', document_id=b['doc']['id']); return J(b['doc']['id'])
    if p0 == '/rest/v1/mot_setup':
        if not adv: return J([])
        if m == 'POST': DATA['mot_setup'] = [json.loads(req.post_data)]; return J(DATA['mot_setup'])
        if m == 'GET': return J(DATA['mot_setup'])
    if p0 == '/rest/v1/safety_mots':
        q = dict(x.split('=', 1) for x in path.split('?')[1].split('&')) if '?' in path else {}
        one = 'vnd.pgrst.object' in (req.headers.get('accept') or '')
        vis = [r for r in DATA['safety_mots'] if (adv or (r['status'] == 'sent' and me['access'] != 'level1')) and all(str(r.get(k)) == v[3:] for k, v in q.items() if v.startswith('eq.'))]
        if m == 'PATCH': b = json.loads(req.post_data); [r.update(b) for r in vis]; return J(vis)
        if m == 'DELETE': DATA['safety_mots'] = [r for r in DATA['safety_mots'] if r not in vis]; return J([])
        if m == 'POST':
            r = {'id': str(uuid.uuid4()), 'status': 'draft', 'rev': 1, 'answered': 0, 'score': None, 'document_id': None, 'sent_at': None, 'emailed_at': None, 'updated_at': D(0) + 'T09:00:00Z', **json.loads(req.post_data)}; DATA['safety_mots'].append(r); return J(r)
        return J((vis[0] if vis else None) if one else vis)
    return base(route, req)
bad = []
def ok(n, c, x=''): print('pass' if c else 'FAIL', n, x if not c else ''); c or bad.append(n)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--lang=en-GB'])
    def page(uid_, w=1366, h=900):
        ME['id'] = '00000000-0000-0000-0000-0000000000' + uid_
        x = b.new_context(viewport={'width': w, 'height': h}, locale='en-GB', accept_downloads=True); x.route('https://mock.supabase.co/**', handle)
        x.route(f'http://127.0.0.1:{PORT}/config.js*', lambda r, q: r.fulfill(status=200, content_type='application/javascript', body='window.PORTAL_CONFIG={supabaseUrl:"https://mock.supabase.co",supabaseAnonKey:"anon"};'))
        s = json.dumps({'access_token': jwt({'sub': ME['id'], 'aal': 'aal2', 'amr': [{'method': 'totp', 'timestamp': 2}], 'exp': 4102444800, 'role': 'authenticated'}), 'refresh_token': 'r', 'expires_at': 4102444800, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': ME['id'], 'email': 'x'}})
        x.add_init_script(f"localStorage.setItem('sb-mock-auth-token', {json.dumps(s)})"); q = x.new_page(); q.on('pageerror', lambda e: bad.append('pageerror ' + str(e)) or print('PAGEERR', e)); q.goto(f'http://127.0.0.1:{PORT}/index.html#mot'); q.wait_for_timeout(2200); return q
    T = lambda q, s='#tl-body': q.inner_text(s)
    q = page('0a', 390, 844); ok('asks for questions first', 'Safety-MOT-questions.json' in T(q))
    with q.expect_file_chooser() as fc: q.click('[data-mot=pickset]')
    fc.value.set_files(QS); q.wait_for_timeout(700); ok('146 questions', q.evaluate('motQs().length') == 146); q.screenshot(path=OUT + '/m_start.png', full_page=True)
    q.fill('#mp-n', 'Rhys Foreman'); q.fill('#mp-e', 'rhys@1st.example'); q.click('[data-mot=addperson]'); q.wait_for_timeout(400); ok('person added', 'Rhys Foreman' in T(q))
    q.click('[data-mot=new]'); q.wait_for_timeout(200); q.select_option('#ms-site', label='Cardiff'); q.select_option('#ms-v', index=1); q.screenshot(path=OUT + '/m_dialog.png'); q.click('#g-ok'); q.wait_for_timeout(700)
    ok('client pulled in', q.input_value('#md-client').startswith('1st Choice')); ok('director pulled in', 'Director One' in q.input_value('#md-contact')); ok('letters', 'CMIOSH' in q.input_value('#md-auditor'))
    q.fill('#md-scope', 'Workshop, spray booth and offices.'); q.screenshot(path=OUT + '/m_details.png', full_page=True)
    q.click('.mot-tabs [data-mtab=questions]'); q.click('[data-mans="pol1|yes"]'); q.click('[data-mans="pol2|no"]'); q.wait_for_timeout(200); ok('action added by itself', q.locator('#mq-pol2 .mot-act').count() == 1)
    q.click('[data-msug=pol2]'); q.keyboard.type('the statement was last signed in 2023 by Siân Tŷ-Gwyn')
    q.set_input_files('#mq-pol2 [data-mphoto]', PHOTO); q.wait_for_timeout(900); ok('photo uploaded', any(k.startswith('mot/') for k in FILES)); ok('photo shown', q.evaluate("document.querySelector('#mq-pol2 .mot-ph img').naturalWidth") > 0)
    q.click('#mq-pol2 .mot-rp summary'); q.locator('#mq-pol2 [data-mwho]', has_text='').nth(0).scroll_into_view_if_needed(); q.locator('#mq-pol2 .mot-rp label', has_text='Rhys Foreman').click(); ok('person chosen', 'Rhys Foreman' in T(q, '#mq-pol2 .mot-rp summary')); q.screenshot(path=OUT + '/m_question.png', full_page=True)
    q.click('[data-mans="pol3|no"]'); q.locator('#mq-pol3 [data-maf$=priority]').select_option('High'); q.click('[data-mans="pol4|no"]'); q.wait_for_timeout(1300); ok('saved', q.inner_text('#mot-state') == 'Saved', q.inner_text('#mot-state'))
    NET['ok'] = False; q.click('[data-mans="pol5|yes"]'); q.wait_for_timeout(1500); ok('no signal message', 'kept on this device' in q.inner_text('#mot-state')); NET['ok'] = True
    q.evaluate("window.dispatchEvent(new Event('online'))"); q.wait_for_timeout(900); ok('saved after signal', q.inner_text('#mot-state') == 'Saved'); ok('server has it', DATA['safety_mots'][0]['data']['a']['pol5']['v'] == 'yes')
    NET['ok'] = False; q.fill('#mn-pol5', 'typed with no signal'); q.wait_for_timeout(1300); NET['ok'] = True; q.evaluate('MV.dirty=false;clearTimeout(motTimer)'); q.reload(); q.wait_for_timeout(2200); q.click('[data-mopen]'); q.wait_for_timeout(1600)
    ok('unsaved work recovered after reload', DATA['safety_mots'][0]['data']['a']['pol5'].get('note') == 'typed with no signal')
    DATA['safety_mots'][0]['rev'] += 1; q.fill('#md-consulted', 'Dave'); q.wait_for_timeout(1400); ok('clash noticed', 'changed on another device' in T(q)); q.click('[data-mot=usemine]'); q.wait_for_timeout(900); ok('clash settled', DATA['safety_mots'][0]['data']['d']['consulted'] == 'Dave')
    q.click('.mot-tabs [data-mtab=obs]'); q.click('[data-mot=addobs]'); q.fill('[data-mnote^="o:"]', 'Oil drum stored by the fire exit.'); q.click('[data-madd^="o:"]'); q.fill('[data-maf^="o:"][data-maf$=title]', 'Move the oil drum'); q.click('.mot-tabs [data-mtab=acts]'); q.wait_for_timeout(200); q.screenshot(path=OUT + '/m_actions.png', full_page=True)
    ok('Amie stays ticked when an action is edited', q.evaluate("rpPicker({assignees:[{t:'a',id:'adviser',name:'Amie'}]}).includes('a|adviser') && !rpPicker({}).includes('a|adviser')"))
    ok('header out of the way on a phone', q.evaluate("getComputedStyle(document.querySelector('header.top')).position") == 'static')
    ok('4 actions', q.locator('.mot-act').count() == 4); q.select_option('#mot-all', label='Amie (Bluejai)'); 
    q.click('.mot-tabs [data-mtab=send]'); q.click('[data-mot=draftsum]'); q.wait_for_timeout(1200); q.screenshot(path=OUT + '/m_send.png', full_page=True)
    with q.expect_download() as dl: q.click('[data-mot=preview]')
    dl.value.save_as(OUT + '/preview.pdf'); ok('preview named', dl.value.suggested_filename.startswith('DRAFT'), dl.value.suggested_filename)
    ok('nobody emailed by a draft', not NOTES); w = q.evaluate('document.documentElement.scrollWidth'); ok('fits a phone', w <= 390, w)
    # director before it is sent
    q2 = page('c1'); ok('director sees nothing before sending', q2.evaluate("!TOOLS.mot") and 'Safety MOT' not in T(q2, '#snav')); q2.context.close(); ME['id'] = '00000000-0000-0000-0000-00000000000a'
    FAILRPC['n'] = 1; q.click('[data-mot=send]'); q.wait_for_timeout(200); q.screenshot(path=OUT + '/m_senddlg.png'); ok('director ticked, manager not', q.evaluate("[...document.querySelectorAll('[data-msendto]')].map(x=>x.checked).join()") == 'true,false'); q.click('#g-ok'); q.wait_for_timeout(2500)
    ok('a failed send leaves nothing', 'Test failure' in q.inner_text('#g-err') and not any(k.startswith('documents/') for k in FILES) and DATA['safety_mots'][0]['status'] == 'draft')
    q.click('#g-ok'); q.wait_for_timeout(3500); ok('sent', DATA['safety_mots'][0]['status'] == 'sent', q.inner_text('#toast')); print('  toast:', q.inner_text('#toast')); print('  email call:', NOTES); q.screenshot(path=OUT + '/m_sent.png', full_page=True)
    pdf = [v for k, v in FILES.items() if k.startswith('documents/')]; ok('one PDF filed', len(pdf) == 1 and pdf[0][:4] == b'%PDF'); open(OUT + '/report.pdf', 'wb').write(pdf[0])
    ok('actions in tracker', len([a for a in DATA['actions'] if a.get('mot_id')]) == 4)
    q.click('[data-mot=new]'); q.wait_for_timeout(200); q.click('#g-ok'); q.wait_for_timeout(600); q.click('[data-mot=close]'); q.wait_for_timeout(300); q.click('[data-mdel]'); q.wait_for_timeout(200); q.click('#g-ok'); q.wait_for_timeout(800); ok('draft deleted, sent one kept', [r['status'] for r in DATA['safety_mots']] == ['sent']); q.context.close()
    q = page('c1'); ok('director sees the report', 'Open the report' in T(q)); ok('director told 3 need someone', '3 actions need someone responsible' in T(q), T(q)); q.screenshot(path=OUT + '/d_director.png', full_page=True); NOTES.clear()
    q.click('.mot-un [data-aedit]'); q.wait_for_timeout(300); q.locator('#rp-box label', has_text='Siân').click(); q.screenshot(path=OUT + '/d_assign.png'); q.click('#g-ok'); q.wait_for_timeout(900); ok('director assigns and they are emailed', NOTES and NOTES[0]['emails'] == ['mgr@1st.example'], NOTES); ok('2 left', '2 actions need' in T(q))
    q.evaluate("location.hash='actions'"); q.wait_for_timeout(400); ok('tracker shows them', 'From: Safety MOT' in T(q)); q.screenshot(path=OUT + '/d_tracker.png', full_page=True); q.context.close()
    q = page('c2'); ok('Level 2 sees the report, cannot assign', 'Open the report' in T(q) and not q.locator('.mot-un [data-aedit]').count()); q.context.close()
    q = page('c3'); ok('Level 1 has no Safety MOT', q.evaluate("!TOOLS.mot")); q.context.close()
    b.close()
print('PROBLEMS:', bad or 'none')
