"""Record a captioned how-to screen recording against the mocked Marks with Sparks portal.
Usage: python3 howto.py <video-id>     Output: /home/claude/video/howto/raw/<id>.webm and <id>.json (start offset)"""
import sys, os, json, time, re, glob
VID = sys.argv[1]
LEVEL_OF = {'signin': 'admin', 'documents': 'level1', 'hazard': 'level1', 'accident': 'download', 'check7': 'download', 'inspection': 'download',
            'toolbox': 'download', 'actions': 'download', 'emergency': 'level1', 'calendar': 'download', 'sites': 'admin'}
LEVEL = LEVEL_OF[VID]
src = open('/home/claude/bluejai-portal/test/demo.py').read().split('\nimport json\nfrom playwright')[0]
sys.argv = ['demo.py', LEVEL]
g = {'__name__': 'howto'}
exec(src, g)
DATA, C, ME = g['DATA'], g['C'], g['ME']
inner = g['g']; PORT, jwt, base_handle = inner['PORT'], inner['jwt'], inner['handle']
for d in DATA['documents']: d['storage_path'] = f"{C}/{d['id']}.pdf"
PDF = open('/home/claude/video/howto/sample.pdf', 'rb').read()
SIGNED_IN = VID != 'signin'
tok2 = jwt({'sub': ME, 'aal': 'aal2', 'amr': [{'method': 'password', 'timestamp': 1}, {'method': 'totp', 'timestamp': 2}], 'exp': 4102444800, 'role': 'authenticated'})
tok1 = jwt({'sub': ME, 'aal': 'aal1', 'amr': [{'method': 'password', 'timestamp': 1}], 'exp': 4102444800, 'role': 'authenticated'})
WHO = g['WHO']
def sess(t): return {'access_token': t, 'refresh_token': 'r', 'expires_at': 4102444800, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': ME, 'email': WHO[2], 'factors': [{'id': 'f1', 'factor_type': 'totp', 'status': 'verified'}]}}
HDR = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'content-type': 'application/json'}
def handle(route, req):
    url, m = req.url, req.method
    path = re.sub(r'^https://mock\.supabase\.co', '', url)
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
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, locale='en-GB', record_video_dir=f'{OUT}/tmp_{VID}', record_video_size={'width': 1280, 'height': 720})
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
    path = pg.video.path()
    ctx.close(); b.close()
os.replace(path, f'{OUT}/{VID}.webm'); import shutil; shutil.rmtree(f'{OUT}/tmp_{VID}', ignore_errors=True)
json.dump({'start': start, 'end': end}, open(f'{OUT}/{VID}.json', 'w'))
print(VID, 'ok', round(end - start, 1), 's', 'ERRORS', errs)
