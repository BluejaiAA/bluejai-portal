import json as _j
def tools_tour(label):
    keys = pg.evaluate("Object.keys(TOOLS)")
    report = {}
    for k in keys:
        nav(k); W(900)
        vis = pg.evaluate("location.hash.slice(1)")
        btns = pg.evaluate("[...document.querySelectorAll('#tl-btns button, #tl-btns a.btn')].map(b=>b.textContent.trim()).filter(Boolean)")
        body = pg.evaluate("(document.querySelector('#tl-body')?.innerText||'').slice(0,80).replace(/\\n/g,' ')")
        report[k] = {'opened': vis == k, 'buttons': btns}
    for k, r in report.items():
        print(f"{label} TOOL {k}: {'open' if r['opened'] else 'BLOCKED'} | {', '.join(r['buttons'][:6])}")
