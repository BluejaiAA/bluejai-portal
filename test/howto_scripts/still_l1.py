pg.evaluate("window.__untitle(); document.getElementById('__cur')?.remove()"); W(600)
O = '/home/claude/video/stills/training/'
nav('courses'); W(2200); pg.screenshot(path=O + 't02_list.jpg', type='jpeg', quality=92)
pg.locator('[data-crgo="ISO"]').click(); W(900); pg.screenshot(path=O + 't03_intro.jpg', type='jpeg', quality=92)
pg.click('#cp-n'); pg.wait_for_function("() => { const v = document.querySelector('#cp-v'); return v && v.duration > 0 }", timeout=15000)
pg.evaluate("(() => { const v = document.querySelector('#cp-v'); v.muted = true; v.play(); })()"); W(9000); pg.evaluate("document.querySelector('#cp-v').pause()"); W(400); pg.screenshot(path=O + 't04_video.jpg', type='jpeg', quality=92)
pg.evaluate("document.querySelector('#cp-v').dispatchEvent(new Event('ended'))"); W(300); pg.click('#cp-n'); W(600)
g = pg.evaluate("CRS.json.ISO.modules[0].game")
pg.click(f'[data-sw="{g["cards"][0][1]}"]'); W(700); pg.screenshot(path=O + 't05_game.jpg', type='jpeg', quality=92)
c = pg.evaluate("CRS.json.ISO")
# jump to the test
pg.evaluate("document.querySelector('#cp-x').click()"); W(500)
