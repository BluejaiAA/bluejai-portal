pg.evaluate("window.__untitle && window.__untitle(); document.getElementById('__cur')?.remove()"); W(300)
nav('visits'); W(1200)
print('L2 rows', pg.locator('#uv .uvr').count(), 'edit btns', pg.locator('#uv [data-vedit]').count(), 'writeup', pg.locator('#uv [data-vdone]').count(), 'open', pg.locator('#uv [data-vopen]').count())
pg.click('#me-btn'); W(500); print('L2 change pw btn', pg.locator('#me-pw').count())
