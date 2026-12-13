pg.evaluate("window.__untitle(); document.getElementById('__cur')?.remove()"); W(1500)
nav('courses'); W(2000); pg.evaluate("document.querySelector('.cr-table')?.scrollIntoView({block:'center'})"); W(300); pg.screenshot(path='/tmp/dir_l2.jpg', type='jpeg', quality=85)
print('table:', pg.evaluate("[...document.querySelectorAll('.cr-table tbody tr')].map(r => r.innerText.replace(/\\s+/g,' ')).join(' || ')"))
print('people link (L2 should be false):', pg.evaluate("!!document.querySelector('#snav a[href=\"#people\"]')"))
