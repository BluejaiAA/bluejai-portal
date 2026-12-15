exec(open('howto_scripts/full_common.py').read())
pg.evaluate("window.__untitle && window.__untitle(); document.getElementById('__cur')?.remove()"); W(300)
tools_tour('L2')
# training matrix: can a manager add training for other people?
nav('training'); W(1000)
print('L2 matrix: person buttons', pg.locator('[data-person]').count(), '| responder links', pg.locator('[data-respset]').count(), '| add record btn', pg.evaluate("[...document.querySelectorAll('#tl-btns button')].map(b=>b.textContent).join(',')"))
cells = pg.locator('#tl-body table.mx .cl').count(); print('L2 matrix cells', cells, 'clickable', pg.locator('#tl-body table.mx button.cl').count())
# flag a first aider
pg.locator('[data-respset]').nth(1).click(); W(500); pg.locator('[data-resp="efaw"]').check(); pg.click('#g-ok'); W(1200); print('L2 flag toast', pg.evaluate("document.querySelector('#toast').textContent"))
# raise an action, mark one done
nav('actions'); W(900); print('L2 actions buttons', pg.evaluate("[...document.querySelectorAll('#tl-body [data-adone]')].length"))
# report a hazard
nav('home'); W(800); pg.evaluate("hazardDialog()"); W(600); print('L2 hazard dialog', pg.locator('#hz-w').count())
pg.keyboard.press('Escape'); W(300)
# job roles visible read-only
nav('roles'); W(800); print('L2 roles cards', pg.locator('.jr-card').count(), 'edit buttons', pg.locator('[data-jredit]').count())
nav('people'); W(800); print('L2 people page hash', pg.evaluate('location.hash'), pg.evaluate('S.view'))
