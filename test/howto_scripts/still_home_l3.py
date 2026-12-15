pg.evaluate("window.__untitle && window.__untitle(); document.getElementById('__cur')?.remove()"); W(300)
nav('home'); W(1800); pg.evaluate("window.scrollTo(0,0)"); W(300)
pg.screenshot(path='/tmp/home_l3.png', full_page=True)
pg.set_viewport_size({'width': 390, 'height': 844}); W(1200); pg.evaluate("window.scrollTo(0,0)"); W(300); pg.screenshot(path='/tmp/home_l3_m.png', full_page=True)
