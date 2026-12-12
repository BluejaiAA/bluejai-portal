pg.evaluate('window.__untitle()'); W(400)
nav('courses'); W(1500); pg.screenshot(path='/tmp/tc_list.jpg', type='jpeg', quality=80)
print('cards', pg.locator('.cr-card').count(), 'results table', pg.locator('.cr-table').count())
pg.locator('[data-crgo="ISO"]').click(); W(800); pg.screenshot(path='/tmp/tc_intro.jpg', type='jpeg', quality=80)
pg.click('#cp-n'); W(1500)
c = pg.evaluate("CRS.json.ISO")
for i, m in enumerate(c['modules']):
    pg.wait_for_function("() => { const v = document.querySelector('#cp-v'); return v && v.duration > 0 }", timeout=15000)
    if i == 0: pg.screenshot(path='/tmp/tc_video.jpg', type='jpeg', quality=80)
    pg.evaluate("(() => { const v = document.querySelector('#cp-v'); v.currentTime = v.duration - 0.5; v.dispatchEvent(new Event('ended')); })()"); W(400)
    pg.click('#cp-n'); W(500)
    g = m['game']
    if g['type'] == 'swipe':
        for k, card in enumerate(g['cards']):
            pg.click(f'[data-sw="{card[1]}"]'); W(150)
            if k == 0 and i == 0: pg.screenshot(path='/tmp/tc_swipe.jpg', type='jpeg', quality=80)
            pg.click('#sw-n'); W(150)
    elif g['type'] == 'order':
        pg.locator('[data-or]').nth(0).click(); W(100)
        for k in range(len(g['steps'])): pg.click(f'[data-or="{k}"]'); W(120)
        pg.screenshot(path='/tmp/tc_order.jpg', type='jpeg', quality=80)
    elif g['type'] == 'chat':
        for k, s_ in enumerate(g['scenarios']):
            best = [j for j, r in enumerate(s_['replies']) if r[1]][0]; pg.click(f'[data-ch="{best}"]'); W(150)
            if k == 0: pg.screenshot(path='/tmp/tc_chat.jpg', type='jpeg', quality=80)
            pg.click('#ch-n'); W(150)
    pg.click('#cp-gn'); W(600)
print('at test:', pg.evaluate("document.querySelector('.cp-top small').textContent"))
qs = c['test']['questions']
for k, q in enumerate(qs):
    a = q['a'] if k >= 3 else (q['a'] + 1) % len(q['o'])  # get 3 wrong to show review: 17/20
    pg.locator('.ts-o').nth(a).click(); W(80)
    if k == 0: pg.screenshot(path='/tmp/tc_test.jpg', type='jpeg', quality=80)
    pg.click('#ts-n'); W(120)
W(1200); pg.screenshot(path='/tmp/tc_result.jpg', type='jpeg', quality=80, full_page=False)
print('score', pg.evaluate("document.querySelector('.cp-score')?.textContent"))
with ctx.expect_page() as np_: pg.click('#cp-cert')
cp = np_.value; cp.wait_for_load_state(); cp.set_viewport_size({'width': 1123, 'height': 794}); cp.wait_for_timeout(1500); cp.screenshot(path='/tmp/tc_cert.jpg', type='jpeg', quality=85)
cp.close(); pg.click('#cp-fin'); W(900); pg.screenshot(path='/tmp/tc_after.jpg', type='jpeg', quality=80)
