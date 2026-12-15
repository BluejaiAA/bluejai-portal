pg.evaluate("window.__untitle && window.__untitle(); document.getElementById('__cur')?.remove()"); W(300)
nav('emergency'); W(1500); pg.evaluate("[...document.querySelectorAll('h3.em-h')].find(h=>/responders/i.test(h.textContent))?.scrollIntoView({block:'start'})"); W(300); pg.screenshot(path='/tmp/r5.png')
nav('roles'); W(800); print('l1 roles view', pg.evaluate("location.hash"), pg.evaluate("document.querySelector('#tl-title')?.textContent"))
