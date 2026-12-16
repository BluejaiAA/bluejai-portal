"""Record a captioned how-to screen recording against the mocked Marks with Sparks portal.
Usage: python3 howto.py <video-id>     Output: /home/claude/video/howto/raw/<id>.webm and <id>.json (start offset)"""
import sys, os, json, time, re, glob
VID = sys.argv[1]
LEVEL_OF = {'signin': 'admin', 'documents': 'level1', 'hazard': 'level1', 'accident': 'download', 'check7': 'download', 'inspection': 'download',
            'toolbox': 'download', 'actions': 'download', 'emergency': 'level1', 'calendar': 'download', 'sites': 'admin', 'phone': 'admin', 'starter': 'admin', 'responders': 'admin', 'jobroles': 'admin', 'still_home_l3': 'admin', 'still_home_l1': 'level1', 'home': 'admin', 'test_full_l2': 'download', 'test_full_l1': 'level1', 'test_full_l3': 'admin', 'tp_l1': 'level1', 'tp_l2': 'download', 'thirdparty': 'download', 'mot': 'admin', 'thirdparty_l1': 'level1', 'tp_vis': 'download', 'changepw': 'level1', 'pc_l1': 'level1', 'tp_pcl2': 'download', 'pc_setup': 'admin', 'pc_scan': 'level1', 'pc_records': 'download'}
LEVEL = LEVEL_OF.get(VID, 'admin' if VID.startswith('adv') or VID.startswith('still_adv') or VID.endswith('_l3') else 'download' if VID.endswith('_l2') else 'level1')
src = open('/home/claude/bluejai-portal/test/demo.py').read().split('\nimport json\nfrom playwright')[0]
sys.argv = ['demo.py', LEVEL]
g = {'__name__': 'howto'}
exec(src, g)
DATA, C, ME = g['DATA'], g['C'], g['ME']
inner = g['g']; PORT, jwt, base_handle = inner['PORT'], inner['jwt'], inner['handle']
for d in DATA['documents']: d['storage_path'] = f"{C}/{d['id']}.pdf"
DATA['clients'][0]['courses'] = ['ISO', 'DST', 'LEV', 'VEH', 'HAV']
_D = g['D']
def _res(uid, nm, em, code, title, md, sc, ok, dd):
    return {'id': f'cr-{uid[-2:]}-{code}', 'client_id': C, 'user_id': uid, 'name': nm, 'email': em, 'course_code': code, 'course_title': title, 'version': '1.0', 'modules_done': md, 'score': sc, 'out_of': 20 if sc is not None else None,
            'attempts': 1, 'passed': ok, 'completed_at': (_D(dd) + 'T10:00:00Z') if ok else None, 'expires_on': _D(dd + 365) if ok else None, 'cert_no': f'BJ-{code}-10{abs(dd):02d}' if ok else None, 'updated_at': _D(dd) + 'T10:00:00Z'}
U = {'c2': '00000000-0000-0000-0000-0000000000c2', 'c3': '00000000-0000-0000-0000-0000000000c3', 'c4': '00000000-0000-0000-0000-0000000000c4'}
DATA['course_results'] = [
  _res('00000000-0000-0000-0000-0000000000f1', 'Ffion Fuse', 'ffion@markswithsparks.example', 'ISO', 'Clear the Air: Isocyanates and COSHH in the Body Shop', 5, 19, True, -6),
  _res('00000000-0000-0000-0000-0000000000f2', 'Owen Ohm', 'owen@markswithsparks.example', 'LEV', 'Extraction Action: Using LEV Properly in the Workshop', 3, None, False, -2),
  _res('00000000-0000-0000-0000-0000000000f1', 'Ffion Fuse', 'ffion@markswithsparks.example', 'DST', 'Dust Up: Sanding, Filler and Brake Dust in the Workshop', 5, 18, True, -3),
  _res('00000000-0000-0000-0000-0000000000f2', 'Owen Ohm', 'owen@markswithsparks.example', 'VEH', 'Mind the Motor: Vehicle Movements in Garages and Body Shops', 5, 14, False, -1),
]
DATA['courses'] += [{'id': 'cw1', 'client_id': None, 'name': 'Isocyanates and COSHH awareness', 'sort': 10}, {'id': 'cw2', 'client_id': None, 'name': 'Harmful dust awareness', 'sort': 11}]
DATA['training'] += [{'id': 'tw1', 'client_id': C, 'staff_id': 'st4', 'course_id': 'cw1', 'completed_on': _D(-6), 'expires_on': _D(359)}, {'id': 'tw2', 'client_id': C, 'staff_id': 'st4', 'course_id': 'cw2', 'completed_on': _D(-3), 'expires_on': _D(362)}]
if VID.startswith('test_dir'):
    DATA['course_assignments'] = [{'id': 'ca1', 'client_id': C, 'user_id': ME, 'course_code': 'ISO', 'due_on': _D(12), 'assigned_by': 'x', 'created_at': _D(-1)},
                                  {'id': 'ca2', 'client_id': C, 'user_id': '00000000-0000-0000-0000-0000000000c3', 'course_code': 'HAV', 'due_on': _D(-2), 'assigned_by': 'x', 'created_at': _D(-9)}]
    DATA['signoff_people'].append({'id': 'sp9', 'signoff_id': 'so1', 'staff_id': None, 'user_id': ME, 'name': g['WHO'][0], 'signed_at': None, 'token': 'tok123', 'signoffs': {'document_id': 'dddddddd-0000-0000-0000-000000000010', 'documents': {'title': 'Safe isolation and live working'}}})
if VID.startswith('adv') or VID.startswith('still_adv'):
    me = [p_ for p_ in DATA['profiles'] if p_['id'] == ME][0]
    me.update({'role': 'adviser', 'full_name': 'Amie Angell', 'email': 'amie@bluejai.co.uk', 'job_title': 'Adviser'})
# responder flags and job roles (demo)
DATA['courses'] += [{'id': 'c3', 'client_id': None, 'name': 'First Aid at Work', 'sort': 3}, {'id': 'c4', 'client_id': None, 'name': 'Fire Marshal', 'sort': 4}, {'id': 'c5', 'client_id': None, 'name': 'Spill response', 'sort': 5}]
DATA['training'] += [{'id': 'tr31', 'client_id': C, 'staff_id': 'st2', 'course_id': 'c3', 'completed_on': _D(-400), 'expires_on': _D(695)},
                     {'id': 'tr32', 'client_id': C, 'staff_id': 'st4', 'course_id': 'c3', 'completed_on': _D(-1050), 'expires_on': _D(45)},
                     {'id': 'tr33', 'client_id': C, 'staff_id': 'st5', 'course_id': 'c4', 'completed_on': _D(-1100), 'expires_on': _D(-10)},
                     {'id': 'tr34', 'client_id': C, 'staff_id': 'st2', 'course_id': 'c4', 'completed_on': _D(-200), 'expires_on': _D(895)}]
DATA['clients'][0]['responder_courses'] = {'faw': ['c3'], 'efaw': [], 'fire': ['c4'], 'spill': [], 'mhfa': []}
DATA['job_roles'] = [
  {'id': 'jr-ele', 'client_id': C, 'name': 'Electrician', 'description': 'Installs and tests on customer sites', 'docs': ['dddddddd-0000-0000-0000-000000000010', 'dddddddd-0000-0000-0000-000000000011', 'dddddddd-0000-0000-0000-000000000012', 'dddddddd-0000-0000-0000-000000000013', 'dddddddd-0000-0000-0000-000000000015', 'dddddddd-0000-0000-0000-000000000016'], 'courses': ['DST'], 'matrix_courses': ['c1', 'c2'], 'status': 'live', 'sort': 1},
  {'id': 'jr-off', 'client_id': C, 'name': 'Office staff', 'description': 'Office-based work', 'docs': ['dddddddd-0000-0000-0000-000000000014', 'dddddddd-0000-0000-0000-000000000001'], 'courses': [], 'matrix_courses': ['c1'], 'status': 'live', 'sort': 2},
  {'id': 'jr-drv', 'client_id': C, 'name': 'Van driver', 'description': 'Drives company vans', 'docs': ['dddddddd-0000-0000-0000-000000000021'], 'courses': ['VEH'], 'matrix_courses': [], 'status': 'draft', 'sort': 3}]
for _s in DATA['staff']:
    _s['responder'] = {'st2': ['faw', 'fire'], 'st4': ['faw'], 'st5': ['fire'], 'st3': ['spill']}.get(_s['id'], [])
    _s['job_roles'] = {'st3': ['jr-ele'], 'st4': ['jr-ele'], 'st5': ['jr-ele'], 'st2': ['jr-off'], 'st1': ['jr-off']}.get(_s['id'], [])
def _responders():
    out = []
    for s_ in DATA['staff']:
        for f in s_.get('responder', []):
            ids = DATA['clients'][0]['responder_courses'].get(f, [])
            tr = sorted([t for t in DATA['training'] if t['staff_id'] == s_['id'] and t['course_id'] in ids], key=lambda t: t.get('expires_on') or '9999', reverse=True)
            t = tr[0] if tr else None; cn = next((c['name'] for c in DATA['courses'] if t and c['id'] == t['course_id']), None)
            out.append({'staff_id': s_['id'], 'name': s_['name'], 'site_id': s_.get('site_id'), 'job_role': s_.get('job_role'), 'flag': f, 'course': cn, 'expires_on': t and t.get('expires_on'), 'recorded': bool(t)})
    return out
if VID == 'adv_standard':
    DATA['library'] = DATA.get('library', []) + [{'id': f'std{i}', 'title': d['title'], 'category': 'Standard: ' + ('Policy' if 'policy' in d['title'].lower() else 'Arrangements' if 'Arrangement' in d['title'] else 'Procedures'), 'file_path': f'standard/{i}/x.docx', 'file_name': 'x.docx', 'file_type': 'docx', 'version': '1.0'} for i, d in enumerate(DATA['documents']) if d['folder_id'] == 'pol']
    for d in DATA['documents'][:3]:
        if d['folder_id'] == 'pol': d['kind'] = 'draft'
if VID == 'home':
    import datetime as __d
    for d in DATA['documents'][:3]: d['created_at'] = (__d.datetime.utcnow() - __d.timedelta(days=2)).isoformat() + 'Z'
import datetime as _dt
dt_now = lambda: _dt.datetime.now(_dt.UTC).replace(tzinfo=None).isoformat() + 'Z'
PDF = open('/home/claude/video/howto/sample.pdf', 'rb').read()
SIGNED_IN = VID not in ('signin', 'phone')
tok2 = jwt({'sub': ME, 'aal': 'aal2', 'amr': [{'method': 'password', 'timestamp': 1}, {'method': 'totp', 'timestamp': 2}], 'exp': 4102444800, 'role': 'authenticated'})
tok1 = jwt({'sub': ME, 'aal': 'aal1', 'amr': [{'method': 'password', 'timestamp': 1}], 'exp': 4102444800, 'role': 'authenticated'})
WHO = g['WHO']
def sess(t): return {'access_token': t, 'refresh_token': 'r', 'expires_at': 4102444800, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': ME, 'email': WHO[2], 'factors': [{'id': 'f1', 'factor_type': 'totp', 'status': 'verified'}]}}
HDR = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'content-type': 'application/json'}
CODES = ['ISO', 'LEV', 'DST', 'VEH', 'HAV']
def cfile(code, name):
    if name.endswith('.mp4'): return open(f'/home/claude/ww/small/{name}', 'rb').read()
    return open(f'/home/claude/ww/{code}_v1.0/{name}', 'rb').read()
CT = {'mp4': 'video/mp4', 'jpg': 'image/jpeg', 'json': 'application/json'}
CERT = [1040]
REQLOG = []
# Safety MOT: the question set is private, so give its path in MOT_QUESTIONS to record these two
DATA['safety_mots'], DATA['mot_setup'] = [], []
if VID in ('adv_mot', 'mot'):
    import uuid as _u
    _q = json.load(open(os.environ['MOT_QUESTIONS'])); DATA['mot_setup'] = [{'id': 1, 'sections': _q['sections'], 'settings': _q['settings']}] if VID == 'adv_mot' else []
    if VID == 'adv_mot': DATA['profiles'].append({'id': '00000000-0000-0000-0000-0000000000c4', 'email': 'mark@markswithsparks.example', 'full_name': 'Mark Sparks', 'job_title': 'Managing director', 'role': 'client', 'client_id': C, 'access': 'admin', 'site_ids': None, 'access_expires': None})
    if VID == 'mot':
        _S1 = g['S1']; DATA['documents'].append({**DATA['documents'][0], 'id': 'dddddddd-0000-0000-0000-0000000000aa', 'folder_id': 'hse', 'title': 'Safety MOT report', 'ref': 'MWS-MOT-01', 'sub_group': None, 'review_on': None, 'storage_path': 'x.pdf'})
        DATA['safety_mots'] = [{'id': 'm1', 'client_id': C, 'site_id': _S1, 'visit_id': None, 'status': 'sent', 'mot_date': _D(-1), 'ref': 'MWS-MOT-01', 'answered': 146, 'score': 88, 'document_id': 'dddddddd-0000-0000-0000-0000000000aa', 'sent_at': _D(0) + 'T09:00:00Z', 'emailed_at': None, 'rev': 9, 'updated_at': _D(0) + 'T09:00:00Z'}]
        for _i, (_t, _o, _s) in enumerate([('Review, sign and date the health and safety policy statement', 'Mark Sparks', 'done'), ('Introduce a recorded workplace inspection programme', 'Penny Watts', 'open'), ('Set up a training matrix with refresher dates', None, 'open'), ('Improve housekeeping standards', None, 'open')]):
            DATA['actions'].append({'id': f'ma{_i}', 'client_id': C, 'site_id': _S1, 'visit_id': None, 'mot_id': 'm1', 'title': _t, 'owner': _o, 'assignees': [{'t': 's', 'id': 'x', 'name': _o, 'email': None}] if _o else [], 'due_on': _D(60), 'priority': 'Medium', 'source': 'Safety MOT', 'status': _s})
def _mot(route, req, pth, m):
    J = lambda o: route.fulfill(status=200, headers=HDR, body=json.dumps(o))
    if pth.startswith('/storage/v1/object/mot/') and m == 'POST': return J({'Key': pth}) or True
    if pth == '/rest/v1/rpc/send_safety_mot':
        b = json.loads(req.post_data); x = DATA['safety_mots'][0]; did = b['doc']['id']
        DATA['documents'].append({**DATA['documents'][0], **b['doc'], 'folder_id': 'hse', 'site_id': x['site_id'], 'ref': x['ref'], 'sub_group': None, 'review_on': None})
        for a in b['acts']: DATA['actions'].append({**a, 'id': str(_u.uuid4()), 'client_id': C, 'site_id': x['site_id'], 'visit_id': None, 'mot_id': x['id'], 'status': 'open', 'owner': a['owner'] or None})
        x.update(status='sent', sent_at=dt_now(), emailed_at=dt_now(), document_id=did); return J(did) or True
    if pth == '/rest/v1/safety_mots' and m == 'POST':
        r = {'id': str(_u.uuid4()), 'status': 'draft', 'rev': 1, 'answered': 0, 'score': None, 'document_id': None, 'sent_at': None, 'emailed_at': None, 'updated_at': dt_now(), **json.loads(req.post_data)}; DATA['safety_mots'].append(r); return J(r) or True
    return False
def handle(route, req):
    url, m = req.url, req.method
    if _mot(route, req, re.sub(r'^https://mock\.supabase\.co', '', url).split('?')[0], m): return
    path = re.sub(r'^https://mock\.supabase\.co', '', url)
    pth = path.split('?')[0]
    if pth.startswith('/storage/v1/object/list/courses'):
        return route.fulfill(status=200, headers=HDR, body=json.dumps([{'name': c, 'id': None} for c in CODES]))
    mc = re.match(r'/storage/v1/object/sign/courses/(\w+)/(.+)$', pth)
    if mc and m == 'POST':
        return route.fulfill(status=200, headers=HDR, body=json.dumps({'signedURL': f'/object/sign/courses/{mc.group(1)}/{mc.group(2)}?token=t'}))
    if mc and m == 'GET':
        n = mc.group(2); return route.fulfill(status=200, headers={**HDR, 'content-type': CT[n.rsplit('.', 1)[1]]}, body=cfile(mc.group(1), n))
    mc = re.match(r'/storage/v1/object/(?:authenticated/)?courses/(\w+)/(.+)$', pth)
    if mc and m == 'GET':
        n = mc.group(2); return route.fulfill(status=200, headers={**HDR, 'content-type': CT[n.rsplit('.', 1)[1]]}, body=cfile(mc.group(1), n))
    if pth.startswith('/storage/v1/object/') and m == 'DELETE':
        return route.fulfill(status=200, headers=HDR, body='[]')
    if m in ('POST', 'PATCH') and (pth.startswith('/rest/v1/') or pth.startswith('/functions/v1/')): REQLOG.append((m, pth, (req.post_data or '')[:300]))
    if pth == '/functions/v1/admin-users':
        b = json.loads(req.post_data or '{}')
        if b.get('action') == 'invite': return route.fulfill(status=200, headers=HDR, body=json.dumps({'ok': True, 'user_id': '00000000-0000-0000-0000-0000000000e9', 'emailed': True}))
        if b.get('action') == 'list_factors': return route.fulfill(status=200, headers=HDR, body=json.dumps({'ok': True, 'factors': {p_['id']: True for p_ in DATA['profiles']}}))
        return route.fulfill(status=200, headers=HDR, body=json.dumps({'ok': True}))
    if pth == '/functions/v1/notify': return route.fulfill(status=200, headers=HDR, body=json.dumps({'ok': True, 'sent': 2 if VID == 'adv_mot' else 1}))
    if pth == '/rest/v1/rpc/my_staff_id': return route.fulfill(status=200, headers=HDR, body=json.dumps('st-me'))
    if pth == '/rest/v1/rpc/my_courses': return route.fulfill(status=200, headers=HDR, body=json.dumps([{'id': c_['id'], 'name': c_['name']} for c_ in DATA['courses']]))
    if pth == '/rest/v1/rpc/my_training':
        cn = {c_['id']: c_['name'] for c_ in DATA['courses']}
        return route.fulfill(status=200, headers=HDR, body=json.dumps([{**t, 'course': cn.get(t['course_id'], '?')} for t in DATA['training'] if t['staff_id'] == 'st-me']))
    if pth == '/rest/v1/rpc/log_training':
        b = json.loads(req.post_data or '{}'); sid = b['p_staff'] or 'st-me'; cid = b['p_course']
        if not cid:
            cid = 'cn-' + str(len(DATA['courses'])); DATA['courses'].append({'id': cid, 'client_id': C, 'name': b['p_course_name'], 'sort': 50})
        DATA['training'] = [t for t in DATA['training'] if not (t['staff_id'] == sid and t['course_id'] == cid)] + [{'id': 'tl-' + cid + sid, 'client_id': C, 'staff_id': sid, 'course_id': cid, 'completed_on': b['p_completed'], 'expires_on': b['p_expires'], 'provider': b['p_provider'], 'notes': b['p_notes'], 'cert_path': b['p_cert']}]
        REQLOG.append(('RPC', 'log_training', json.dumps(b)[:300]))
        return route.fulfill(status=200, headers=HDR, body=json.dumps('tl-' + cid + sid))
    if pth.startswith('/storage/v1/object/certs/') and m == 'POST': return route.fulfill(status=200, headers=HDR, body=json.dumps({'Key': pth}))
    if pth.startswith('/storage/v1/object/sign/certs/'): return route.fulfill(status=200, headers=HDR, body=json.dumps({'signedURL': '/object/sign/certs/x.pdf?token=t'}))
    if pth == '/rest/v1/rpc/responders': return route.fulfill(status=200, headers=HDR, body=json.dumps(_responders()))
    if pth == '/rest/v1/rpc/set_responder':
        b = json.loads(req.post_data or '{}'); [s_.update({'responder': [f for f in b['flags'] if f in ('faw', 'efaw', 'fire', 'spill', 'mhfa')]}) for s_ in DATA['staff'] if s_['id'] == b['s']]
        return route.fulfill(status=204, headers=HDR, body='')
    if pth == '/rest/v1/rpc/set_responder_courses':
        b = json.loads(req.post_data or '{}'); DATA['clients'][0]['responder_courses'] = b['m']; return route.fulfill(status=204, headers=HDR, body='')
    if pth == '/rest/v1/rpc/course_progress':
        return route.fulfill(status=204, headers=HDR, body='')
    if pth == '/rest/v1/rpc/course_complete':
        b = json.loads(req.post_data or '{}'); ok = b['got'] >= b['pass_mark']; CERT[0] += 1
        row = {'id': f'cr-{CERT[0]}', 'client_id': C, 'user_id': ME, 'name': WHO[0], 'email': WHO[2], 'course_code': b['code'], 'course_title': b['title'], 'version': b['ver'], 'modules_done': 5,
               'score': b['got'], 'out_of': b['total'], 'attempts': 1, 'passed': ok, 'completed_at': dt_now() if ok else None, 'expires_on': (g['D'](365) if ok else None), 'cert_no': f"BJ-{b['code']}-{CERT[0]}" if ok else None, 'updated_at': dt_now()}
        DATA['course_results'] = [r for r in DATA.get('course_results', []) if r['course_code'] != b['code'] or r['user_id'] != ME] + [row]
        return route.fulfill(status=200, headers=HDR, body=json.dumps(row))
    if m == 'GET' and '/storage/v1/object/sign/' in path and 'token=' in path:
        return route.fulfill(status=200, headers={**HDR, 'content-type': 'application/pdf'}, body=PDF)
    if path.startswith('/auth/v1/token') and m == 'POST':
        return route.fulfill(status=200, headers=HDR, body=json.dumps(sess(tok1)))
    if path.startswith('/auth/v1/factors/') and path.split('?')[0].endswith('/challenge'):
        return route.fulfill(status=200, headers=HDR, body=json.dumps({'id': 'ch1', 'type': 'totp', 'expires_at': 4102444800}))
    if path.startswith('/auth/v1/factors/') and path.split('?')[0].endswith('/verify'):
        return route.fulfill(status=200, headers=HDR, body=json.dumps(sess(tok2)))
    return base_handle(route, req)

CURSOR = r"""
(() => { if (window.__hc) return; window.__hc = 1;
const add = () => {
  const st = document.createElement('style'); st.textContent = `
  #__cur{position:fixed;left:0;top:0;width:26px;height:26px;margin:-3px 0 0 -3px;z-index:2147483647;pointer-events:none;transition:transform .05s}
  #__rip{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(47,111,208,.35);border:2px solid #2F6FD0;z-index:2147483646;pointer-events:none;opacity:0;transform:scale(.3);transition:transform .35s,opacity .45s}
  #__cap{position:fixed;left:18px;bottom:18px;max-width:470px;z-index:2147483647;pointer-events:none;display:flex;gap:14px;align-items:center;
    background:#12284f;color:#fff;font:600 21px/1.35 Inter,system-ui,sans-serif;padding:14px 24px 14px 14px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.3);opacity:0;transition:opacity .3s}
  #__cap b{flex:none;width:36px;height:36px;border-radius:50%;background:#2F6FD0;display:grid;place-items:center;font-size:18px}
  #__ttl{position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;padding:0 120px;color:#fff;
    background:radial-gradient(circle at 80% 15%,#2F6FD0 0,transparent 55%),linear-gradient(135deg,#12284f,#1C3D7A);font-family:Inter,system-ui,sans-serif;transition:opacity .5s}
  #__ttl small{font:700 24px Montserrat,sans-serif;color:#8FB3E8;margin-bottom:14px}#__ttl h1{font:800 60px/1.1 Montserrat,sans-serif;margin:0}
  #__ttl p{font-size:24px;color:#d7e3f7;margin-top:18px}`;
  document.head.appendChild(st);
  const c = document.createElement('div'); c.id = '__cur';
  c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7 19 2.6-7.6L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const r = document.createElement('div'); r.id = '__rip';
  const cap = document.createElement('div'); cap.id = '__cap';
  document.body.append(c, r, cap);
  addEventListener('mousemove', e => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
  addEventListener('mousedown', e => { r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; r.style.transition = 'none'; r.style.opacity = 1; r.style.transform = 'scale(.3)';
    requestAnimationFrame(() => { r.style.transition = ''; r.style.transform = 'scale(1.4)'; r.style.opacity = 0; }); }, true);
  window.__cap = (n, t) => { cap.innerHTML = (n ? `<b>${n}</b>` : '') + `<span>${t}</span>`; cap.style.opacity = t ? 1 : 0; };
  window.__title = (k, h, p) => { let d = document.getElementById('__ttl'); if (!d) { d = document.createElement('div'); d.id = '__ttl'; document.body.append(d); }
    d.innerHTML = `<small>${k}</small><h1>${h}</h1>` + (p ? `<p>${p}</p>` : ''); d.style.opacity = 1; d.style.display = 'flex'; };
  window.__untitle = () => { const d = document.getElementById('__ttl'); if (d) { d.style.opacity = 0; setTimeout(() => d.style.display = 'none', 500); } };
};
if (document.body) add(); else addEventListener('DOMContentLoaded', add);
})();"""

from playwright.sync_api import sync_playwright
OUT = '/home/claude/video/howto/raw'; os.makedirs(OUT, exist_ok=True)
for f in glob.glob(f'{OUT}/{VID}*'): os.remove(f)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--lang=en-GB'])
    STILL = VID.startswith('still')
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, locale='en-GB', device_scale_factor=1.5) if STILL else b.new_context(viewport={'width': 1280, 'height': 720}, locale='en-GB', record_video_dir=f'{OUT}/tmp_{VID}', record_video_size={'width': 1280, 'height': 720})
    ctx.route('https://mock.supabase.co/**', handle)
    ctx.route(f'http://127.0.0.1:{PORT}/config.js*', lambda r, q: r.fulfill(status=200, content_type='application/javascript', body='window.PORTAL_CONFIG={supabaseUrl:"https://mock.supabase.co",supabaseAnonKey:"anon"};'))
    ctx.route('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/**', lambda r, q: r.fulfill(status=200, content_type='application/javascript', body=open('/tmp/pdfjs/package/build/' + q.url.split('/')[-1], 'rb').read()))
    if SIGNED_IN: ctx.add_init_script(f"localStorage.setItem('sb-mock-auth-token', {json.dumps(json.dumps(sess(tok2)))})")
    ctx.add_init_script(CURSOR)
    t0 = time.time()
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_timeout(2500)
    pos = [640, 400]
    def W(ms): pg.wait_for_timeout(ms)
    def cap(n, t, hold=0): pg.evaluate('([n, t]) => window.__cap(n, t)', [n, t]); W(hold)
    def move(sel, nth=0):
        loc = pg.locator(sel + ' >> visible=true').nth(nth); loc.scroll_into_view_if_needed(); bb = loc.bounding_box()
        x, y = bb['x'] + min(bb['width'] / 2, 60), bb['y'] + bb['height'] / 2
        pg.mouse.move(x, y, steps=max(12, int(((x - pos[0]) ** 2 + (y - pos[1]) ** 2) ** .5 / 18))); pos[:] = [x, y]; W(250)
    def click(sel, nth=0, after=700): move(sel, nth); pg.mouse.down(); W(90); pg.mouse.up(); W(after)
    def typ(sel, text, nth=0): click(sel, nth, 200); pg.locator(sel).nth(nth).press_sequentially(text, delay=55); W(500)
    def nav(h): pg.evaluate(f"location.hash='{h}'"); W(700)
    def title(k, h, p_=''): pg.evaluate('([k, h, p]) => window.__title(k, h, p)', [k, h, p_])
    title('How-to', '…'); W(300)
    start = time.time() - t0
    S = globals()
    exec(open(f'/home/claude/bluejai-portal/test/howto_scripts/{VID}.py').read(), {**S, **locals()})
    W(1200)
    end = time.time() - t0
    path = None if STILL else pg.video.path()
    ctx.close(); b.close()
if path: os.replace(path, f'{OUT}/{VID}.webm'); import shutil; shutil.rmtree(f'{OUT}/tmp_{VID}', ignore_errors=True)
json.dump({'start': start, 'end': end}, open(f'{OUT}/{VID}.json', 'w'))
[print('REQ', *r) for r in REQLOG if VID.startswith('test_dir') or VID in ('adv_bulk','adv_visitinv','adv_visitaddr','test_roles_l3','test_roles_l2')]
print(VID, 'ok', round(end - start, 1), 's', 'ERRORS', errs)
