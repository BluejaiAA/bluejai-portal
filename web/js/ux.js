// ===== Easier to use (Dec 2026) =====
// 1. One "Your tasks" box on the home page; every row opens the job
// 2. Counts that agree: "Needs attention" becomes "Documents to review", the phone To do badge = the task box
// 3. Tools grouped in the menu (nothing hidden)
// 4. Empty sections hidden from clients
// 5. Shorter document names for clients (the code shown small)
// 6. "New" on documents a person hasn't opened yet
// 7. "File health" in place of the bare score
// 8. "Start here" card for new users, until they've done all 3 steps
// (the weekly summary email is in supabase/functions/reminders)

// ---------- data: what I've opened, which first steps I've done ----------
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    DB.myreads = new Set(); DB.mysteps = new Set();
    if (!S.client || !S.me) return;
    const [r, st] = await Promise.all([sb.from('doc_reads').select('document_id').eq('user_id', S.me.id), sb.from('user_steps').select('step').eq('user_id', S.me.id)]);
    (r.data || []).forEach(x => DB.myreads.add(x.document_id)); (st.data || []).forEach(x => DB.mysteps.add(x.step));
    if (!isAdv()) DB.docs.forEach(shortTitle);
  }; }
// "BSS SA 06 Fire Safety and Emergency Procedures" -> "Fire Safety and Emergency Procedures", code "SA 06"
function shortTitle(d) {
  if (d._short) return; d._short = true;
  const m = String(d.title || '').match(/^(?:BSS[- ])?((?:SA|PR|HS|RA|SP)[- ]?\d+)\s+(.+)$/);
  if (m) { d.code = m[1].replace('-', ' '); d.title = m[2]; d.ref = d.ref ? `${d.code} · ${d.ref}` : d.code; }
}
const NEW_DAYS = 30;
const isNewDoc = d => !isAdv() && d && d.folder_id !== 'up' && d.kind !== 'draft' && !d.hidden && !DB.myreads?.has(d.id) && d.created_at && (Date.now() - new Date(d.created_at)) < NEW_DAYS * 864e5;
async function markRead(id) {
  if (isAdv() || !id || !DB.myreads || DB.myreads.has(id)) return;
  DB.myreads.add(id); try { await sb.from('doc_reads').upsert({ user_id: S.me.id, document_id: id }, { onConflict: 'user_id,document_id' }); } catch (_) {}
  stepDone('doc');
}
async function stepDone(k) {
  if (isAdv() || !DB.mysteps || DB.mysteps.has(k)) return;
  DB.mysteps.add(k); try { await sb.from('user_steps').upsert({ user_id: S.me.id, step: k }, { onConflict: 'user_id,step' }); } catch (_) {}
  const c = $('#start-home'); if (c) renderStart();
}
{ const _od = openDoc; openDoc = function (id) { _od(id); markRead(id); }; }
document.addEventListener('click', e => { const b = e.target.closest('[data-dl]'); if (b) markRead(b.dataset.dl); }, true);
{ const _hz = hazardDialog; hazardDialog = function (...a) { stepDone('hazard'); return _hz(...a); }; }
document.addEventListener('click', e => { const b = e.target.closest('[data-hv="hazard"]'); if (b) stepDone('hazard'); }, true);
window.addEventListener('hashchange', () => { if (location.hash === '#week') stepDone('tasks'); });
document.addEventListener('click', e => { if (e.target.closest('#tasks-home a, #tasks-home button')) stepDone('tasks'); }, true);

// "New" tags wherever documents are listed
function tagNew(root = document) {
  if (isAdv()) return;
  root.querySelectorAll('.doc[data-id] .d-t, .ms-t[data-id]').forEach(t => {
    const id = t.closest('[data-id]')?.dataset.id; const d = DB.docs.find(x => x.id === id);
    if (isNewDoc(d) && !t.querySelector('.new-tag')) t.insertAdjacentHTML('afterbegin', '<span class="new-tag">New</span>');
  });
}

// ---------- home page ----------
const TASK_MAX = 6;
function taskRows() {
  const rows = [];
  const rd = $('#rd-home .rd-banner');
  if (rd) rows.push({ n: -9999, html: `<div class="wk over tk-rd"><span class="tk-ic">${ic('acc', 18)}</span><a class="wk-t" href="#accidents"><b>${esc(rd.querySelector('b')?.textContent || 'An accident needs its 7-day check')}</b><small>Accident · 7-day check</small></a><button class="btn pri" data-tkrd>Answer now</button></div>` });
  $$('#td-home .td-row').forEach(r => { const c = r.cloneNode(true); c.classList.add('wk', 'todo'); rows.push({ n: -0.5, el: c }); });
  if (!l1()) weekItems().forEach(o => rows.push({ n: o.n, html: weekRow(o), k: o.k }));
  return rows.sort((a, b) => a.n - b.n);
}
const l1 = () => typeof isL1 === 'function' && isL1();
function taskCounts() {
  const l = l1() ? [] : weekItems().filter(o => o.k !== 'draft');
  return { over: l.filter(o => o.k === 'over').length + ($('#rd-home .rd-banner') ? 1 : 0), soon: l.filter(o => o.k === 'soon').length, todo: $$('#td-home .td-row').length };
}
function renderTasks() {
  const rows = taskRows(), { over, soon, todo } = taskCounts();
  let box = $('#tasks-home'); if (!box) { box = document.createElement('div'); box.id = 'tasks-home'; box.className = 'card tasks-card'; }
  $('#quick').after(box);
  box.innerHTML = `<div class="tk-head"><div><h3>Your tasks</h3><p class="muted">${l1() ? 'Things you have been asked to do.' : 'Overdue and due in the next 7 days. Tap one to open it.'}</p></div>
    <div class="tk-counts">${l1() ? '' : `<a class="tk-c ${over ? 'over' : ''}" href="#week"><b>${over}</b><span>Overdue</span></a><a class="tk-c" href="#week"><b>${soon}</b><span>This week</span></a>`}${todo ? `<div class="tk-c"><b>${todo}</b><span>To sign or learn</span></div>` : ''}</div></div>
    <div class="tk-list"></div>${rows.length > TASK_MAX && !l1() ? `<a class="more tk-all" href="#week">See all ${rows.length}</a>` : ''}`;
  const list = box.querySelector('.tk-list');
  if (!rows.length) list.innerHTML = `<p class="tk-none">${l1() ? 'Nothing for you to do right now.' : 'Nothing overdue or due this week.'}</p>`;
  rows.slice(0, TASK_MAX).forEach(r => { if (r.el) list.appendChild(r.el); else list.insertAdjacentHTML('beforeend', r.html); });
  box.querySelector('[data-tkrd]')?.addEventListener('click', () => $('#rd-home .rd-banner button')?.click());
  ['#rd-home', '#td-home', '#wk-card', '#att-btn', '#todo-m'].forEach(s => $(s)?.classList.add('hide'));
}
function renderMore() {
  const home = $('#v-home');
  let more = $('#more-home');
  if (!more) { more = document.createElement('details'); more.id = 'more-home'; more.className = 'card more-home'; more.innerHTML = '<summary><b>More</b><span class="muted">Recently updated, who can sign in, recent activity and HSE news</span></summary><div class="more-in"></div>'; }
  home.appendChild(more);
  const inn = more.querySelector('.more-in');
  [$('#recent')?.closest('.card'), $('#usr-card'), $('#acts')?.closest('.card'), $('#hse-card')].filter(Boolean).forEach(c => { if (c.parentElement !== inn) inn.appendChild(c); });
}
// Start here: three first steps, shown until all three are done
const START_STEPS = [['doc', 'Open one of your documents', 'Your health and safety file is below. Tap any document to read it.', '#all'],
  ['hazard', 'See how to report a hazard', 'Spotted something unsafe? It takes a minute, with photos.', null],
  ['tasks', 'Check your tasks', 'Everything you need to do, in one box on this page.', null]];
function renderStart() {
  let c = $('#start-home');
  if (isAdv() || !DB.mysteps) { c?.remove(); return; }
  // no documents to open yet? that step doesn't count
  const steps = START_STEPS.filter(([k]) => k !== 'doc' || mine().some(d => d.folder_id !== 'up'));
  const left = steps.filter(([k]) => !DB.mysteps.has(k));
  if (!left.length) { c?.remove(); return; }
  if (!c) { c = document.createElement('div'); c.id = 'start-home'; c.className = 'card start-card'; }
  $('.greet').after(c);
  c.innerHTML = `<h3>Start here</h3><p class="muted">${steps.length === 3 ? 'Three' : 'Two'} quick steps to get to know the portal. ${steps.length - left.length} of ${steps.length} done.</p>
    <ol class="st-steps">${steps.map(([k, t, d, go], i) => `<li class="${DB.mysteps.has(k) ? 'done' : ''}"><span class="st-n">${DB.mysteps.has(k) ? '✓' : i + 1}</span><div><b>${t}</b><small>${d}</small></div>${DB.mysteps.has(k) ? '' : `<button class="btn sm" data-stgo="${k}">${k === 'hazard' ? 'Show me' : 'Go'}</button>`}</li>`).join('')}</ol>
    <div class="st-foot"><a class="more" href="#howto">How-to videos</a><button class="linkbtn" data-sthide>Hide this</button></div>`;
}
document.addEventListener('click', async e => { if (e.target.closest('[data-sthide]')) { for (const [k] of START_STEPS) await stepDone(k); $('#start-home')?.remove(); return; }
  const b = e.target.closest('[data-stgo]'); if (!b) return;
  const k = b.dataset.stgo;
  if (k === 'doc') location.hash = 'all';
  if (k === 'tasks') { stepDone('tasks'); $('#tasks-home')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  if (k === 'hazard') { stepDone('hazard'); if (typeof howtoPlay === 'function') howtoPlay('hazard'); else location.hash = 'howto'; } });

function fileHealth() {
  const top = $('#figs .sc-top'); if (!top || top.querySelector('.fh')) return;
  top.insertAdjacentHTML('afterbegin', '<span class="fh">File health</span>');
  const lab = top.querySelector('.sc-lab'); if (lab && lab.textContent === 'Needs attention') lab.textContent = 'Some gaps';
  const nums = $('#figs .nums'); if (nums) { const spans = nums.querySelectorAll('span'); spans.forEach(s => { if (s.textContent === 'Overdue') s.textContent = 'Overdue for review'; if (s.textContent === 'Due in 60 days') s.textContent = 'Review due in 60 days'; }); }
}
function hideEmpty() {
  if (isAdv()) return;
  $$('#ms-card .ms-col').forEach(c => { if (!c.querySelector('.ms-doc')) c.classList.add('hide'); });
}
{ const _rh = renderHome; renderHome = function () {
    _rh(); if (!client()) return;
    renderTasks(); renderMore(); renderStart(); fileHealth(); hideEmpty(); tagNew($('#v-home'));
  }; }
{ const _rl = renderList; renderList = function () {
    _rl(); tagNew($('#list') || document);
    if (!isAdv()) $$('.chips .chip, .chips button').forEach(ch => { if (/·\s*0$/.test(ch.textContent.trim()) && !/^All/.test(ch.textContent.trim())) ch.classList.add('hide'); });
  }; }

// ---------- menu: counts that agree, tools grouped ----------
const TOOL_GROUPS = [['Day to day', ['week', 'actions', 'inspections', 'equipment', 'accidents', 'emergency', 'dates']],
  ['People and training', ['training', 'courses', 'signoff', 'toolbox', 'roles', 'howto']],
  ['Records', null]];
{ const _rn = renderNav; renderNav = function () {
    _rn();
    const c = taskCounts(); $('#tb-n').textContent = (c.over + c.soon + c.todo) || '';
    for (const box of [$('#snav'), $('#fs-list')]) {
      if (!box) continue;
      const att = box.querySelector('a[href="#attention"]');
      if (att && !att.dataset.rn) { att.dataset.rn = '1'; [...att.childNodes].forEach(n => { if (n.nodeType === 3 && /Needs attention/.test(n.textContent)) n.textContent = 'Documents to review'; }); }
      const h = [...box.querySelectorAll('h6')].find(x => x.textContent.trim() === 'Tools'); if (!h) continue;
      const links = []; let n = h.nextElementSibling;
      while (n && n.tagName !== 'H6') { const next = n.nextElementSibling; if (n.matches('a.ni')) links.push(n); n = next; }
      const key = a => (a.getAttribute('href') || '').slice(1), used = new Set();
      let html = '';
      for (const [t, keys] of TOOL_GROUPS) {
        const ls = links.filter(a => !used.has(a) && (keys ? keys.includes(key(a)) : true) && !a.classList.contains('hide') && a.style.display !== 'none');
        ls.forEach(a => used.add(a)); if (!ls.length) continue;
        if (keys) ls.sort((a, b) => keys.indexOf(key(a)) - keys.indexOf(key(b)));
        html += `<h6 class="${h.className}">${t}</h6>` + ls.map(a => a.outerHTML).join('');
      }
      links.forEach(a => a.remove()); h.insertAdjacentHTML('afterend', html); h.remove();
    }
  }; }

// course cards: the length on the picture
{ const _rc = renderCourses; renderCourses = async function (...a) { await _rc(...a);
    $$('.cr-card').forEach(c => { const m = c.querySelector('.cr-meta')?.textContent.match(/(\d+) minutes/); const th = c.querySelector('.cr-th'); if (m && th && !th.querySelector('.cr-len')) th.insertAdjacentHTML('beforeend', `<span class="cr-len">${ic('clock', 14)} ${m[1]} min</span>`); }); }; }
Object.assign(ICO, { clock: ICO.clock || '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' });
