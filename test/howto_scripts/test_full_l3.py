exec(open('howto_scripts/full_common.py').read())
pg.evaluate("window.__untitle && window.__untitle(); document.getElementById('__cur')?.remove()"); W(300)
tools_tour('L3')
nav('training'); W(1000)
# add a training record for a mock person
btns = pg.evaluate("[...document.querySelectorAll('#tl-btns button')].map(b=>b.id+':'+b.textContent)"); print('L3 matrix buttons', btns)
first = pg.locator('#tl-body table.mx button.cl').first
if first.count():
    first.click(); W(700); print('L3 record dialog title', pg.evaluate("document.querySelector('#g-title, .dlg h2, dialog h2')?.textContent"))
    dates = pg.locator('#dlg input[type=date]'); 
    if dates.count(): dates.first.fill('2026-12-01')
    pg.click('#g-ok'); W(1500); print('L3 training toast', pg.evaluate("document.querySelector('#toast').textContent"))
# allocate a course to an existing user
nav('people'); W(1000); print('L3 people rows', pg.locator('#tl-body [data-user], #tl-body tr').count())
