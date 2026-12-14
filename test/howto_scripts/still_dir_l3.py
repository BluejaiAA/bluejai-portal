O = '/home/claude/video/stills/admin/'
pg.evaluate("window.__untitle && window.__untitle(); document.getElementById('__cur')?.remove()"); W(300)
nav('people'); W(1800); pg.evaluate("window.scrollTo(0,0)"); W(300); pg.screenshot(path=O + 'admin_09_people.jpg', type='jpeg', quality=92)
pg.evaluate('(async () => { await warmCourses(); userDialog(); })()'); W(1000)
pg.fill('#us-n', 'Sam Socket'); pg.fill('#us-j', 'Apprentice electrician'); pg.fill('#us-e', 'sam@markswithsparks.example'); pg.select_option('#us-a', 'level1')
pg.evaluate("document.querySelector('details.al-box').open=true"); W(200); pg.locator('[data-alfold]').nth(0).check(); W(200); pg.evaluate("document.querySelectorAll('.al-fold')[2].open=true"); W(200); pg.locator('.al-fold').nth(2).locator('[data-aldoc]').nth(0).check(); pg.locator('[data-alcrs="ISO"]').check()
pg.evaluate("document.querySelector('.al-box').scrollIntoView({block:'start'})"); W(500); pg.screenshot(path=O + 'admin_10_starter.jpg', type='jpeg', quality=92)
