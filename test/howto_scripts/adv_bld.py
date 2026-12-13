pg.evaluate("window.__untitle()"); W(300)
# give the demo building file a few documents in sections
pg.evaluate("""(() => { const C = DB.docs[0].client_id; const mk = (id, t, sub) => ({ ...DB.docs.find(d => d.folder_id === 'bld'), id, title: t, sub_group: sub, ref: 'MWS-BLD-' + id.slice(-2) });
  DB.docs.push(mk('dddddddd-0000-0000-0000-000000000031', 'Legionella risk assessment', 'Legionella'), mk('dddddddd-0000-0000-0000-000000000032', 'EICR, Swansea head office', 'Electrical'), mk('dddddddd-0000-0000-0000-000000000033', 'Asbestos register', 'Asbestos'));
  DB.docs.find(d => d.title === 'Asbestos management survey').sub_group = 'Asbestos'; })()""")
nav('f-bld'); W(800); pg.screenshot(path='/tmp/bld1.jpg', type='jpeg', quality=85)
print('chips:', pg.evaluate("[...document.querySelectorAll('#chips .chip')].map(c => c.textContent).join(' | ')"))
pg.locator('[data-bldsub="Legionella"]').click(); W(400); print('legionella rows', pg.locator('#list .doc').count())
pg.locator('[data-bldsub="all"]').click(); W(300)
pg.locator('#list .doc').first.click(); W(900); pg.click('#d-edit'); W(400)
print('edit section opts:', pg.evaluate("[...document.querySelectorAll('#ed-sub option')].map(o => o.textContent).join(' | ')"), 'selected', pg.evaluate("document.querySelector('#ed-sub').value"))
pg.select_option('#ed-f', 'pol'); W(200); print('after folder change:', pg.evaluate("[...document.querySelectorAll('#ed-sub option')].map(o => o.value).join(',')"))
pg.keyboard.press('Escape'); pg.click('#g-no') if pg.locator('#g-no').is_visible() else None; W(300)
pg.locator('#list .doc').first.click(); W(900); pg.click('#d-del'); W(400); pg.screenshot(path='/tmp/bld_rm1.jpg', type='jpeg', quality=85)
pg.locator('label.rm-opt:has(input[value=delete])').click(); W(300); print('button now:', pg.evaluate("document.querySelector('#g-ok').textContent"))
pg.click('#g-ok'); W(500); print('without tick:', pg.evaluate("document.querySelector('#g-err').textContent"))
pg.locator('#rm-ok').check(); pg.screenshot(path='/tmp/bld_rm2.jpg', type='jpeg', quality=85); pg.click('#g-ok'); W(1200)
print('toast:', pg.evaluate("document.querySelector('#toast').textContent"), 'err:', pg.evaluate("document.querySelector('#g-err')?.textContent"), 'dlg open:', pg.evaluate("!document.querySelector('#dlg').classList.contains('hide')"))
