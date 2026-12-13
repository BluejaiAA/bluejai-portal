pg.evaluate("window.__untitle(); document.getElementById('__cur')?.remove()"); W(1500)
nav('home'); W(800); pg.evaluate("document.querySelector('#td-home')?.scrollIntoView({block:'center'})"); W(400); pg.screenshot(path='/tmp/dir_l1.jpg', type='jpeg', quality=85)
print('todo rows:', pg.locator('.td-row').count(), pg.evaluate("document.querySelector('.td-card')?.innerText.replace(/\\n+/g,' | ').slice(0,300)"))
nav('courses'); W(1800); print('ISO status:', pg.evaluate("[...document.querySelectorAll('.cr-card')].find(c => c.innerText.includes('Clear the Air'))?.querySelector('.cr-st')?.textContent"))
