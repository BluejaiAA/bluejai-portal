pg.evaluate("window.__untitle(); document.getElementById('__cur')?.remove()"); W(600)
O = '/home/claude/video/stills/training/'
nav('courses'); W(2000)
for c in ['ISO', 'DST', 'LEV']: pg.locator(f'[data-crck="{c}"]').uncheck()
W(200)
for c in ['ISO', 'DST', 'LEV', 'VEH', 'HAV']: pg.locator(f'[data-crck="{c}"]').check(); W(80)
pg.evaluate("window.scrollTo(0,0)"); W(400); pg.screenshot(path=O + 't01_alloc.jpg', type='jpeg', quality=92)
