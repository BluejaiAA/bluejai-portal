// ===== A calmer, more professional home page =====
// 1. no duplicate tools grid   2. empty folders tucked away   3. a big, explained compliance score
// 4. HSE news as a still card   5. client name once, one site switcher   6. "To do" first on phones

// what is pulling the score down, in plain words
function scoreReasons() {
  const r = [];
  const ov = mine().filter(d => d.folder_id !== 'up' && d.kind !== 'draft' && status(d)[0] === 'over').length;
  if (ov) r.push(`${plural(ov, 'document')} overdue for review`);
  const al = DB.actions.filter(a => siteOk(a) && a.status !== 'done' && a.due_on && days(a.due_on) < 0).length;
  if (al) r.push(`${plural(al, 'action')} past ${al === 1 ? 'its' : 'their'} due date`);
  const tr = DB.training.filter(t => t.expires_on && days(t.expires_on) < 0).length;
  if (tr) r.push(`${plural(tr, 'training record')} expired`);
  const kd = DB.dates.filter(d => siteOk(d) && days(d.due_on) < 0).length;
  if (kd) r.push(`${plural(kd, 'key date')} missed`);
  const sg = DB.signpeople.filter(p => !p.signed_at).length;
  if (sg) r.push(`${plural(sg, 'signature')} still to collect`);
  return r;
}
const listAnd = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

{ const _rh = renderHome; renderHome = function () {
    _rh(); const cl = client(); if (!cl) return;
    const ds = mine().filter(d => d.folder_id !== 'up'), sts = ds.map(status), cnt = k => sts.filter(s => s[0] === k).length;

    // 5. the client's name once (with their logo if they have one)
    $('#cl-logo').innerHTML = cl.logo_path ? `<img src="${esc(logoUrl(cl.logo_path))}" alt="">` : '';
    $('#cl-logo').classList.toggle('hide', !cl.logo_path);
    let eb = $('#hero-name'); if (!eb) { eb = document.createElement('p'); eb.id = 'hero-name'; eb.className = 'hero-name'; $('.hero h1').before(eb); }
    eb.textContent = cl.name + (DB.sites.length > 1 ? (S.site === 'all' ? ' · All sites' : ' · ' + siteName(S.site)) : '');

    // 3. the compliance score, big and explained
    const sc = score(), why = scoreReasons();
    const [lab, cls] = !sc.parts.length ? ['Not enough to score yet', ''] : sc.pct >= 85 ? ['In good shape', 'good'] : sc.pct >= 60 ? ['Needs attention', 'warn'] : ['At risk', 'bad'];
    const msg = !sc.parts.length ? 'Your score appears once documents and records are added.'
      : why.length ? `To raise it: ${listAnd(why)}.` : 'Everything is in date. Nothing to do right now.';
    $('#figs').innerHTML = `<div class="score-big"><button class="ring big" id="ring" aria-label="Compliance score ${sc.pct}%, see how it is worked out">${ringSVG(sc.pct, 92)}</button>
      <div class="sc-txt"><div class="sc-top"><b>${sc.pct}%</b><span class="sc-lab ${cls}">${lab}</span></div><p>${esc(msg)}</p><button class="sc-more" id="sc-more" type="button">How is this worked out?</button></div></div>
      <div class="nums"><div><b>${ds.length}</b><span>Documents</span></div><div><b>${cnt('ok')}</b><span>Current</span></div><div class="w"><b>${cnt('soon')}</b><span>Due in 60 days</span></div><div class="r"><b>${cnt('over')}</b><span>Overdue</span></div></div>`;
    $('#ring').onclick = () => scoreDialog(); $('#sc-more').onclick = () => scoreDialog();

    // 2. empty folders: clients don't see a wall of "0 files"; Amie sees them faded
    const shelf = $('#shelf'), unused = [];
    shelf.querySelectorAll('.fcard').forEach(c => {
      const id = c.dataset.cat; if (id === 'up' || id === 'pol') return;
      const n = id === 'ra' ? raDocs().length : mine().filter(d => d.folder_id === id).length;
      if (n) return;
      if (isAdv()) c.classList.add('empty'); else { unused.push(c.querySelector('b')?.textContent || ''); c.remove(); }
    });
    let un = $('#f-unused'); if (!un) { un = document.createElement('p'); un.id = 'f-unused'; un.className = 'f-unused'; shelf.after(un); }
    un.textContent = unused.length ? `Not used yet: ${listAnd(unused)}.` : ''; un.classList.toggle('hide', !unused.length);

    // 1. the tools are in the menu, so no second grid here
    $('.tools-card')?.classList.add('hide');

    // 6. phones: what needs doing, first
    let tm = $('#todo-m'); if (!tm) { tm = document.createElement('a'); tm.id = 'todo-m'; tm.className = 'todo-m'; tm.href = '#week'; $('#quick').before(tm); }
    const l = weekItems().filter(o => o.k !== 'draft'), ov = l.filter(o => o.k === 'over').length, so = l.length - ov;
    const [tb, ts] = ov ? [`${ov} overdue`, so ? `and ${so} more due this week` : 'Tap to see what needs doing'] : l.length ? ['This week', `${plural(l.length, 'thing')} due`] : ['All up to date', 'Nothing due this week'];
    tm.innerHTML = `<span class="tm-ic ${ov ? 'over' : l.length ? 'soon' : 'ok'}">${ic(ov ? 'att' : 'cal')}</span><span class="tm-t"><b>${tb}</b><small>${ts}</small></span><span class="tm-go" aria-hidden="true">›</span>`;
    tm.classList.toggle('hide', typeof isL1 === 'function' && isL1());
  }; }

// 4. HSE news: a still card, not a moving strip
{ const _ln = loadNews; loadNews = async function () {
    await _ln();
    const L = $('#hse-list'); if (!L) return;
    const items = [...$('#tk').querySelectorAll('a:not([aria-hidden])')].slice(0, 4);
    L.innerHTML = items.length ? items.map(a => `<a class="hse-i" href="${esc(a.href)}" target="_blank" rel="noopener"><span class="hse-tag">${esc(a.querySelector('b')?.textContent || 'HSE')}</span><span>${esc(a.textContent.replace(a.querySelector('b')?.textContent || '', '').trim())}</span><span aria-hidden="true" class="hse-go">↗</span></a>`).join('') : '<p class="muted">No updates right now.</p>';
  }; }
