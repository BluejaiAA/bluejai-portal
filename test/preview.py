import sys, json
src = open('harness.py').read().replace('\nrun()', '\n')
sys.argv = ['harness.py', 'client']
exec(src)
from playwright.sync_api import sync_playwright
def shoot(accent, scheme, path, h=1500):
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--lang=en-GB'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='en-GB', color_scheme=scheme, device_scale_factor=2)
        ctx.route('https://mock.supabase.co/**', handle)
        ctx.route(f'http://127.0.0.1:{PORT}/config.js', lambda r, q: r.fulfill(status=200, content_type='application/javascript', body='window.PORTAL_CONFIG={supabaseUrl:"https://mock.supabase.co",supabaseAnonKey:"anon"};'))
        tok = jwt({'sub': ME, 'aal': 'aal2', 'exp': 4102444800, 'role': 'authenticated'})
        sess = json.dumps({'access_token': tok, 'refresh_token': 'r', 'expires_at': 4102444800, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': ME, 'email': 'me@x.com'}})
        ctx.add_init_script(f"localStorage.setItem('sb-mock-auth-token', {json.dumps(sess)})" + (f";document.documentElement.dataset.accent='{accent}'" if accent else ''))
        pg = ctx.new_page(); pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_timeout(2500)
        if accent: pg.evaluate(f"document.documentElement.dataset.accent='{accent}'")
        pg.evaluate("document.querySelector('#toast').classList.add('hide')")
        pg.screenshot(path=path, full_page=True, clip={'x': 0, 'y': 0, 'width': 390, 'height': h})
        if accent == 'teal' and scheme == 'light':
            pg.evaluate("location.hash='f-ra'"); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/pv_ra.png', full_page=True, clip={'x': 0, 'y': 0, 'width': 390, 'height': 900})
        b.close()
for a in ['', 'teal', 'sage', 'coral', 'honey']:
    shoot(a, 'light', f'/tmp/pv_{a or "none"}.png')
shoot('', 'dark', '/tmp/pv_dark_none.png'); shoot('teal', 'dark', '/tmp/pv_dark_teal.png')
print('done')
