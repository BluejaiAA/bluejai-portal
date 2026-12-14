// ===== Training courses: online awareness courses (e.g. Workshop Wise) that Amie switches on per client.
// Course files sit in the private "courses" storage bucket, one folder per course code.
// Anyone with a login at the client can take a switched-on course; Level 2, Level 3 and Amie see who has completed.
Object.assign(ICO, { grad: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/>' });
Object.assign(TOOL_ICONS, { courses: 'grad' });
const CRS = { json: {}, thumbs: {}, all: null };
const COURSES_TOOL = { n: 'Training courses', d: 'Short online awareness courses: videos, quick games and a test. Pass the test to get a certificate of awareness training, and it goes on the training matrix.',
  stat: () => { const p = (DB.cresults || []).filter(r => r.passed).length; return [p ? `${plural(p, 'certificate')} issued` : `${plural(myCourseCodes().length, 'course')} available`]; } };
const myCourseCodes = () => client()?.courses || [];
const canSeeResults = () => isAdv() || ['admin', 'download'].includes(S.me?.access);
if (typeof L1_TOOLS !== 'undefined' && !L1_TOOLS.includes('courses')) L1_TOOLS.splice(1, 0, 'courses');

async function courseJson(code) {
  if (CRS.json[code]) return CRS.json[code];
  const { data, error } = await sb.storage.from('courses').download(`${code}/course.bluejai.json`);
  if (error) throw error;
  return (CRS.json[code] = JSON.parse(await data.text()));
}
async function courseUrl(code, file) {
  const { data, error } = await sb.storage.from('courses').createSignedUrl(`${code}/${file}`, 3600);
  if (error) throw error; return data.signedUrl;
}
async function allCourseCodes() {
  if (CRS.all) return CRS.all;
  const { data, error } = await sb.storage.from('courses').list('', { limit: 200 });
  if (error || !Array.isArray(data)) return (CRS.all = []);
  return (CRS.all = data.filter(x => !x.id && /^[A-Z0-9_-]+$/i.test(x.name)).map(x => x.name).sort());
}
// Core (generic) courses go to every client: a new client gets all of them, and a newly uploaded Core course
// is switched on for every existing client. Add-on courses stay as ticks per client.
async function coreCourseCodes() {
  const all = await allCourseCodes();
  const cs = await Promise.all(all.map(c => courseJson(c).catch(() => null)));
  return all.filter((c, i) => cs[i]?.tier === 'core');
}
async function addCoursesTo(clients, codes) {
  let n = 0;
  for (const c of clients.filter(Boolean)) {
    const have = c.courses || [], add = codes.filter(x => !have.includes(x));
    if (!add.length) continue;
    const next = [...have, ...add];
    must(await sb.from('clients').update({ courses: next }).eq('id', c.id)); c.courses = next; n++;
  }
  return n;
}
const myResult = code => (DB.cresults || []).find(r => r.course_code === code && r.user_id === S.me?.id);

{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    DB.cresults = [];
    if (!S.client) { delete TOOLS.courses; return; }
    if (myCourseCodes().length || isAdv()) {
      const r = await sb.from('course_results').select('*').eq('client_id', S.client).order('updated_at', { ascending: false });
      DB.cresults = r.error || !Array.isArray(r.data) ? [] : r.data;
      TOOLS.courses = COURSES_TOOL;
    } else delete TOOLS.courses;
  }; }

function crStatus(r, c) {
  if (!r) return { cls: '', t: 'Not started' };
  if (r.passed) { const ex = r.expires_on && days(r.expires_on) < 0; return { cls: ex ? 'bad' : 'good', t: ex ? `Refresher overdue since ${fmtS(r.expires_on)}` : `Passed ${fmtS(r.completed_at)}${r.expires_on ? ` · refresher due ${fmtS(r.expires_on)}` : ''}` }; }
  if (r.score != null) return { cls: 'warn', t: `Test not passed yet (${r.score} of ${r.out_of})` };
  return { cls: 'warn', t: `In progress: ${Math.min(r.modules_done, (c?.modules || []).length || 5)} of ${(c?.modules || []).length || 5} modules` };
}

{ const _rt = renderTool; renderTool = function () {
    if (S.tool !== 'courses') return _rt();
    const t = COURSES_TOOL; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d; $('#tl-btns').innerHTML = '';
    const Y = $('#tl-body'); Y.innerHTML = '<div class="empty-big">Loading courses…</div>';
    renderCourses().catch(e => { Y.innerHTML = `<div class="empty-big"><b>Couldn't load the courses</b>${esc(e.message || '')}</div>`; });
  }; }

async function renderCourses() {
  const Y = $('#tl-body'), codes = myCourseCodes();
  const cs = (await Promise.all(codes.map(c => courseJson(c).catch(() => null)))).filter(Boolean);
  const thumbs = await Promise.all(cs.map(c => courseUrl(c.code, c.thumb || 'thumb.jpg').catch(() => '')));
  let h = '';
  if (isAdv()) h += await allocBox(codes);
  h += cs.length ? `<div class="cr-grid">${cs.map((c, i) => { const r = myResult(c.code), st = crStatus(r, c);
      const btn = isAdv() ? 'Preview' : r?.passed ? 'Take it again' : r && (r.modules_done > 0 || r.score != null) ? 'Continue' : 'Start';
      return `<div class="cr-card"><div class="cr-th"${thumbs[i] ? ` style="background-image:url('${thumbs[i]}')"` : ''}><span class="cr-code">${esc(c.code)}</span></div>
        <div class="cr-b"><b>${esc(c.title)}</b><small>${esc(c.summary || '')}</small>
        <div class="cr-meta">${esc(String(c.duration_minutes || 25))} minutes · ${(c.modules || []).length} modules · test pass mark ${c.test?.pass_mark}/${c.test?.questions?.length}</div>
        ${isAdv() ? '' : `<div class="cr-st ${st.cls}">${esc(st.t)}</div>`}
        <div class="cr-acts"><button class="btn pri" data-crgo="${c.code}">${btn}</button>${!isAdv() && r?.passed ? `<button class="btn" data-crcert="${r.id}">Certificate</button>` : ''}</div></div></div>`; }).join('')}</div>`
    : `<div class="empty-big"><b>No courses switched on yet</b>${isAdv() ? 'Tick the courses this client has, above.' : 'Ask Amie about online awareness courses for your team.'}</div>`;
  if (canSeeResults()) {
    const rs = (DB.cresults || []).filter(r => codes.includes(r.course_code));
    h += `<h3 class="hv-h">Who has completed</h3>` + (rs.length ? `<div class="card cr-table"><table><thead><tr><th>Name</th><th>Course</th><th>Status</th><th>Score</th><th></th></tr></thead><tbody>${rs.map(r => {
        const st = crStatus(r, CRS.json[r.course_code]);
        return `<tr><td><b>${esc(r.name || r.email || 'Unknown')}</b></td><td>${esc(r.course_title || r.course_code)}</td><td><span class="cr-st ${st.cls}">${esc(st.t)}</span></td><td>${r.score != null ? `${r.score}/${r.out_of}` : '–'}</td><td>${r.passed ? `<button class="btn" data-crcert="${r.id}">Certificate</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="empty-big">No one has started a course yet. When they do, you'll see their progress, test score and certificate here. Passes also go on the training matrix.</div>`);
  }
  Y.innerHTML = h;
  Y.onclick = e => {
    const g = e.target.closest('[data-crgo]'); if (g) return coursePlayer(g.dataset.crgo);
    const c = e.target.closest('[data-crcert]'); if (c) return certificate((DB.cresults || []).find(r => r.id === c.dataset.crcert));
  };
  if (isAdv()) wireAlloc();
}

// ----- Amie: choose which courses this client has, and upload course files
async function allocBox(codes) {
  const all = await allCourseCodes();
  const cs = (await Promise.all(all.map(c => courseJson(c).catch(() => ({ code: c, title: c }))))).filter(Boolean);
  return `<div class="card cr-alloc"><h3>Courses for ${esc(client()?.name || 'this client')}</h3><p class="muted">Tick the courses this client has paid for. Everyone with a login there can then take them.</p>
    <p class="muted">Core courses are switched on for every new client, and a new Core course is switched on for all clients when you first upload it. Add-on courses are only ticked here.</p>
    ${cs.length ? `<div class="cr-ticks">${cs.map(c => `<label class="cr-tick"><input type="checkbox" data-crck="${esc(c.code)}" ${codes.includes(c.code) ? 'checked' : ''}><span><b>${esc(c.title)}</b><small>${esc(c.code)}${c.version ? ` · v${esc(c.version)}` : ''}${c.tier === 'core' ? ' · Core' : c.tier ? ' · Add-on' : ''}</small></span></label>`).join('')}</div>
      <button class="btn pri" id="cr-save">Save courses</button>` : '<p class="muted">No course files uploaded yet.</p>'}
    <details class="cr-up"><summary>Upload or update course files</summary>
      <p class="muted">Choose the course code, then the files from its folder (course.bluejai.json, thumb.jpg and the module videos). You can add them a few at a time.</p>
      <div class="two"><div><label for="cr-code">Course code</label><input id="cr-code" placeholder="e.g. ISO" maxlength="12"></div>
      <div><label for="cr-files">Files</label><input id="cr-files" type="file" multiple accept=".json,.jpg,.jpeg,.png,.mp4,.vtt"></div></div>
      <button class="btn" id="cr-upload">Upload</button><p class="muted" id="cr-upmsg" role="status"></p></details></div>`;
}
function wireAlloc() {
  const s = $('#cr-save');
  if (s) s.onclick = async () => {
    const codes = $$('[data-crck]').filter(x => x.checked).map(x => x.dataset.crck);
    try { must(await sb.from('clients').update({ courses: codes }).eq('id', S.client)); client().courses = codes; toast('Courses saved'); TOOLS.courses = COURSES_TOOL; renderCourses(); }
    catch (e) { fail(e, 'Could not save the courses'); }
  };
  const u = $('#cr-upload');
  if (u) u.onclick = async () => {
    const code = $('#cr-code').value.trim().toUpperCase(), fs = [...$('#cr-files').files], m = $('#cr-upmsg');
    if (!/^[A-Z0-9_-]{2,12}$/.test(code)) { m.textContent = 'Type the course code first, e.g. ISO.'; return; }
    if (!fs.length) { m.textContent = 'Choose the files to upload.'; return; }
    u.disabled = true; let n = 0;
    const hadJson = await courseJson(code).then(() => true, () => false);
    try {
      for (const f of fs) {
        m.textContent = `Uploading ${f.name} (${n + 1} of ${fs.length})…`;
        const name = /\.json$/i.test(f.name) ? 'course.bluejai.json' : /^thumb\./i.test(f.name) ? 'thumb.jpg' : f.name;
        must(await sb.storage.from('courses').upload(`${code}/${name}`, f, { upsert: true, contentType: f.type || undefined })); n++;
      }
      delete CRS.json[code]; CRS.all = null; m.textContent = `Uploaded ${plural(n, 'file')} to ${code}.`; toast('Course files uploaded');
      if (!hadJson && fs.some(f => /\.json$/i.test(f.name))) {
        const cj = await courseJson(code).catch(() => null);
        if (cj?.tier === 'core') {
          m.textContent = `Uploaded ${plural(n, 'file')} to ${code}. Switching this Core course on for every client…`;
          const k = await addCoursesTo(CLIENTS, [code]);
          m.textContent = `Uploaded ${plural(n, 'file')} to ${code}. Core course: switched on for ${plural(k, 'more client')}.`;
          TOOLS.courses = COURSES_TOOL; renderCourses();
        }
      }
    } catch (e) { m.textContent = `Stopped after ${plural(n, 'file')}: ${e.message || e}`; }
    u.disabled = false;
  };
}

// ----- the course player
async function coursePlayer(code) {
  let c; try { c = await courseJson(code); } catch (e) { return fail(e, 'Could not open the course'); }
  const mods = c.modules || [], r = myResult(code);
  const steps = [{ k: 'intro' }];
  mods.forEach((m, i) => { steps.push({ k: 'video', i }); if (m.game) steps.push({ k: 'game', i }); });
  steps.push({ k: 'test' });
  let at = 0;
  if (r && !r.passed && r.modules_done > 0) { at = steps.findIndex(s => s.k === 'video' && s.i === Math.min(r.modules_done, mods.length)); if (at < 0) at = steps.length - 1; }
  let box = $('#cp');
  if (!box) { box = document.createElement('div'); box.id = 'cp'; box.className = 'cp'; document.body.append(box); }
  box.classList.remove('hide'); document.body.classList.add('cp-open');
  const close = () => { box.querySelector('video')?.pause(); box.classList.add('hide'); box.innerHTML = ''; document.body.classList.remove('cp-open'); if (S.view === 'tool' && S.tool === 'courses') renderTool(); };
  const frame = (inner, label) => {
    const vids = steps.filter(s => s.k === 'video').length, cur = steps[at];
    const pos = cur.k === 'intro' ? 'Introduction' : cur.k === 'test' ? 'Final test' : `Module ${cur.i + 1} of ${vids}${cur.k === 'game' ? ': game' : ''}`;
    box.innerHTML = `<div class="cp-top"><div><small>${esc(c.code)} · ${esc(pos)}</small><b>${esc(c.title)}</b></div><button class="btn" id="cp-x">Close</button></div>
      <div class="cp-bar"><span style="width:${Math.round(at / (steps.length - 1) * 100)}%"></span></div><div class="cp-body">${inner}</div>`;
    $('#cp-x').onclick = close; box.querySelector('.cp-body').scrollTop = 0;
  };
  const next = async () => {
    const s = steps[at];
    if (s.k === 'game' || (s.k === 'video' && !mods[s.i].game)) { try { await sb.rpc('course_progress', { code, title: c.title, ver: c.version || '', done: s.i + 1 }); } catch (_) {} }
    at = Math.min(at + 1, steps.length - 1); show();
  };
  const show = async () => {
    const s = steps[at];
    if (s.k === 'intro') {
      frame(`<div class="cp-card"><h2>${esc(c.title)}</h2><p>${esc(c.summary || '')}</p>
        <ul class="cp-list"><li>${mods.length} short videos, each with a quick game</li><li>A final test of ${c.test?.questions?.length || 0} questions. Pass mark: ${c.test?.pass_mark}</li><li>Pass to get your certificate of awareness training</li><li>About ${esc(String(c.duration_minutes || 25))} minutes. Your progress is saved as you go.</li></ul>
        <p class="cp-note">${esc(c.intro_note || '')}</p><button class="btn pri big" id="cp-n">Start the course</button></div>`, 'intro');
      $('#cp-n').onclick = next; return;
    }
    if (s.k === 'video') {
      const m = mods[s.i]; frame(`<div class="cp-card wide"><h2>${s.i + 1}. ${esc(m.title)}</h2><p class="muted">${esc(m.summary || '')}</p>
        <div class="cp-vid"><video id="cp-v" controls playsinline preload="auto"></video></div>
        <details class="cp-tr"><summary>Read the transcript</summary><p>${esc(m.transcript || '')}</p></details>
        <div class="cp-nav">${at > 1 ? '<button class="btn" id="cp-b">Back</button>' : '<span></span>'}<button class="btn pri" id="cp-n" disabled>${m.game ? 'Next: quick game' : 'Next'}</button></div>
        <p class="muted cp-hint" id="cp-h">Watch to the end to carry on.</p></div>`);
      const v = $('#cp-v'), n = $('#cp-n');
      courseUrl(code, m.video).then(u => { v.src = u; v.play().catch(() => {}); }).catch(e => fail(e, 'Could not load the video'));
      const done = () => { n.disabled = false; $('#cp-h').textContent = ''; };
      if (isAdv() || (r && r.modules_done > s.i) || r?.passed) done();
      v.onended = done; v.ontimeupdate = () => { if (v.duration && v.currentTime > v.duration - 2) done(); };
      n.onclick = next; const b = $('#cp-b'); if (b) b.onclick = () => { at--; show(); }; return;
    }
    if (s.k === 'game') { frame(`<div class="cp-card" id="cp-g"></div>`); return playGame(mods[s.i].game, $('#cp-g'), next, code); }
    if (s.k === 'test') return runTest(c, frame, close);
  };
  show();
}

function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function playGame(g, el, done, code) {
  const head = `<div class="cp-gk">Quick game</div><h2>${esc(g.title || '')}</h2><p class="muted">${esc(g.lead || '')}</p>`;
  const finish = (txt) => { el.insertAdjacentHTML('beforeend', `<div class="cp-done">${txt}</div><button class="btn pri big" id="cp-gn">Next</button>`); $('#cp-gn').onclick = done; };
  if (g.type === 'swipe') {
    const cards = g.cards || [], L = g.labels || ['No', 'Yes']; let i = 0, ok = 0;
    const one = () => {
      if (i >= cards.length) { el.innerHTML = head; return finish(`You got <b>${ok} of ${cards.length}</b> right.`); }
      const [t, a, ex] = cards[i];
      el.innerHTML = `${head}<div class="sw-card"><small>${i + 1} of ${cards.length}</small><p>${esc(t)}</p></div>
        <div class="sw-btns"><button class="btn sw-l" data-sw="0">← ${esc(L[0])}</button><button class="btn sw-r" data-sw="1">${esc(L[1])} →</button></div><div id="sw-fb"></div>`;
      const card = el.querySelector('.sw-card'); let x0 = null;
      card.onpointerdown = e => { x0 = e.clientX; }; card.onpointerup = e => { if (x0 == null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 50) pick(d > 0 ? 1 : 0); };
      el.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => pick(+b.dataset.sw));
      let picked = false;
      function pick(v) {
        if (picked) return; picked = true; const right = v === a; if (right) ok++;
        card.classList.add(v ? 'go-r' : 'go-l'); el.querySelectorAll('[data-sw]').forEach(b => b.disabled = true);
        $('#sw-fb').innerHTML = `<div class="fb ${right ? 'ok' : 'no'}"><b>${right ? '✓ Right' : '✗ Not quite'}: ${esc(L[a])}</b><p>${esc(ex || '')}</p></div><button class="btn pri" id="sw-n">Next</button>`;
        $('#sw-n').onclick = () => { i++; one(); };
      }
    };
    return one();
  }
  if (g.type === 'order') {
    const steps = g.steps || [], fb = g.feedback || []; let placed = 0;
    const mix = shuffle(steps.map((s, i) => ({ s, i })));
    el.innerHTML = `${head}<ol class="or-done" id="or-d"></ol><div class="or-pool" id="or-p">${mix.map(x => `<button class="or-it" data-or="${x.i}">${esc(x.s)}</button>`).join('')}</div><div id="or-fb"></div>`;
    el.querySelectorAll('[data-or]').forEach(b => b.onclick = () => {
      const k = +b.dataset.or;
      if (k === placed) { b.remove(); $('#or-d').insertAdjacentHTML('beforeend', `<li><b>${esc(steps[k])}</b><small>${esc(fb[k] || '')}</small></li>`); placed++; $('#or-fb').innerHTML = '';
        if (placed === steps.length) finish('All in the right order. Nice work.'); }
      else { b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 500); $('#or-fb').innerHTML = `<div class="fb no"><b>Not that one yet.</b> Which step has to come ${placed ? 'next' : 'first'}?</div>`; }
    });
    return;
  }
  if (g.type === 'chat') {
    const sc = g.scenarios || []; let i = 0, ok = 0;
    const one = () => {
      if (i >= sc.length) { el.innerHTML = head; return finish(`You picked the best reply <b>${ok} of ${sc.length}</b> times.`); }
      const s = sc[i];
      el.innerHTML = `${head}<div class="ch"><div class="ch-from">${esc(s.who || '')}</div><div class="ch-msg">${esc(s.msg || '')}</div></div>
        <div class="ch-reps">${(s.replies || []).map((r, k) => `<button class="ch-rep" data-ch="${k}">${esc(r[0])}</button>`).join('')}</div><div id="ch-fb"></div>`;
      el.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => {
        const r = s.replies[+b.dataset.ch]; if (r[1]) ok++;
        el.querySelectorAll('[data-ch]').forEach(x => { x.disabled = true; if (s.replies[+x.dataset.ch][1]) x.classList.add('best'); });
        b.classList.add(r[1] ? 'best' : 'worse');
        $('#ch-fb').innerHTML = `<div class="fb ${r[1] ? 'ok' : 'no'}"><b>${r[1] ? '✓ Best reply' : '✗ There\'s a better reply'}</b><p>${esc(r[2] || '')}</p></div><button class="btn pri" id="ch-n">Next</button>`;
        $('#ch-n').onclick = () => { i++; one(); };
      });
    };
    return one();
  }
  if (g.type === 'hazard') return playHazard(g, el, head, finish, code);
  el.innerHTML = head; finish('');
}

// ----- Spot the hazard: pick a workplace picture, tap the hazards drawn on it.
// Course file: { type: 'hazard', scenes: { key: { name, img, items: [[sprite, x, y, title, why], ...] } } }
// x and y are on a 1935 x 1080 grid; img is a file in the course folder (e.g. game_garage.jpg).
function hzSprite(kind, x, y) {
  const box = (w, h, lab) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="8" fill="#C8935A" stroke="#7a4f22" stroke-width="5"/><rect x="${-w * 0.09}" y="${-h}" width="${w * 0.18}" height="${h}" fill="#E8C48A"/><rect x="${-w / 2 + 10}" y="${-h * 0.62}" width="${w - 20}" height="${h * 0.3}" rx="4" fill="#fff"/><text y="${-h * 0.4}" text-anchor="middle" font-size="${h * 0.2}" font-weight="900" fill="#b42323" font-family="system-ui,sans-serif">${lab}</text></g>`;
  const pile = (n, w, h, gap, y0) => `<g transform="translate(${x} ${y})">${Array.from({ length: n }, (_, i) => `<rect x="${-w / 2 + (i % 2) * 8}" y="${y0 - i * gap}" width="${w}" height="${h}" rx="6" fill="${i % 2 ? '#C8935A' : '#A9743F'}" stroke="#7a4f22" stroke-width="4" transform="rotate(${(i % 3 - 1) * 3} 0 ${y0 + h / 2 - i * gap})"/>`).join('')}</g>`;
  const puddle = (fill, op) => `<g transform="translate(${x} ${y})"><path d="M-130 0 C-140 -40 -60 -50 -20 -38 C30 -60 120 -50 130 -12 C140 30 60 40 0 30 C-60 44 -120 30 -130 0Z" fill="${fill}" opacity=".85"/><ellipse cx="-30" cy="-16" rx="40" ry="8" fill="#fff" opacity="${op}"/></g>`;
  switch (kind) {
    case 'heavy': return box(150, 120, 'HEAVY');
    case 'tyre': return `<g transform="translate(${x} ${y})"><circle cy="-70" r="70" fill="#1B1F2A"/><circle cy="-70" r="34" fill="#8A94A6"/><circle cy="-70" r="12" fill="#1B1F2A"/></g>`;
    case 'water': return puddle('#5DA9F0', .6);
    case 'spill': return puddle('#3E4A5C', .35);
    case 'tower': return pile(5, 150, 60, 62, -62);
    case 'stack': return pile(6, 150, 60, 62, -90);
    case 'jack': return `<g transform="translate(${x} ${y})"><rect x="-90" y="-50" width="140" height="44" rx="10" fill="#D93A2B"/><circle cx="-60" cy="-6" r="14" fill="#1B1F2A"/><circle cx="30" cy="-6" r="14" fill="#1B1F2A"/><rect x="40" y="-36" width="300" height="14" rx="7" fill="#D93A2B" transform="rotate(8 40 -30)"/></g>`;
    case 'bag': return `<g transform="translate(${x} ${y})"><path d="M-90 0 C-120 -120 -70 -200 0 -205 C70 -200 120 -120 90 0Z" fill="#fff" stroke="#8A94A6" stroke-width="5"/><path d="M-40 -200 C-40 -250 40 -250 40 -200" stroke="#FF8A3D" stroke-width="12" fill="none"/></g>`;
    case 'chair': return `<g transform="translate(${x} ${y})"><rect x="-70" y="-110" width="140" height="18" rx="6" fill="#0D47A1"/><rect x="-70" y="-230" width="18" height="130" rx="6" fill="#0D47A1"/><rect x="-66" y="-100" width="12" height="100" fill="#0D47A1"/><rect x="54" y="-100" width="12" height="100" fill="#0D47A1"/></g>`;
    case 'linen': return `<g transform="translate(${x} ${y})">${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${-110 + (i % 2) * 10}" y="${-40 - i * 38}" width="220" height="36" rx="14" fill="#fff" stroke="#C9D3E2" stroke-width="4"/>`).join('')}</g>`;
    case 'cable': return `<g transform="translate(${x} ${y})"><path d="M-260 0 C-180 -40 -120 40 -40 0 S100 -40 160 10 S240 30 280 -10" stroke="#1B1F2A" stroke-width="12" fill="none" stroke-linecap="round"/><rect x="270" y="-30" width="40" height="30" rx="6" fill="#FF8A3D"/></g>`;
    case 'flat': return `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="52" ry="26" fill="#1B1F2A"/><g transform="translate(-10 -90)"><rect x="-60" y="-30" width="120" height="48" rx="10" fill="#fff" stroke="#b42323" stroke-width="5"/><text y="8" text-anchor="middle" font-size="30" font-weight="900" fill="#b42323" font-family="system-ui,sans-serif">FLAT</text></g></g>`;
    case 'mat': return `<g transform="translate(${x} ${y})"><path d="M-150 0 L130 -8 L150 -40 L-120 -30Z" fill="#6b7a8f" stroke="#3E4A5C" stroke-width="4"/><path d="M110 -38 C140 -70 170 -60 150 -40" fill="#6b7a8f" stroke="#3E4A5C" stroke-width="4"/></g>`;
    case 'dark': return `<g transform="translate(${x} ${y})"><circle cy="-60" r="70" fill="#1B1F2A" opacity=".55"/><path d="M-20 -100 L20 -100 L10 -40 L-10 -40Z" fill="#FFD54F" opacity=".5"/><path d="M-40 -130 L40 -20 M40 -130 L-40 -20" stroke="#b42323" stroke-width="10"/></g>`;
    case 'none': return '';
    default: return box(150, 120, '!');
  }
}
async function playHazard(g, el, head, finish, code) {
  const sc = g.scenes || {}, keys = Object.keys(sc); if (!keys.length) { el.innerHTML = head; return finish(''); }
  const urls = {}; await Promise.all(keys.map(async k => { try { urls[k] = await courseUrl(code, sc[k].img); } catch (_) { urls[k] = ''; } }));
  let sec = keys[0], found = new Set(), miss = 0, doneOnce = false;
  el.innerHTML = `${head}<div class="hz-pick" role="group" aria-label="Choose a workplace">${keys.map(k => `<button class="btn" type="button" data-hz="${esc(k)}" aria-pressed="${k === sec}">${esc(sc[k].name || k)}</button>`).join('')}</div>
    <svg class="hz-pic" viewBox="0 0 1935 1080" role="img" aria-label="Workplace picture with hidden hazards. Tap the hazards, or open the list below."></svg>
    <div class="hz-bar"><span id="hz-pips"></span><b id="hz-cnt"></b><button class="btn" type="button" id="hz-hint">Hint</button></div>
    <div class="fb" id="hz-fb" role="status">${esc(g.prompt || 'Tap anything that looks like a hazard.')}</div>
    <details class="hz-alt"><summary>Can't use a mouse or touchscreen? List the hazards</summary><ul id="hz-list"></ul><button class="btn" type="button" id="hz-skip">I've read the list</button></details>`;
  const svg = el.querySelector('.hz-pic'), fb = $('#hz-fb');
  const draw = () => {
    const S = sc[sec], its = S.items || [];
    svg.innerHTML = `<image href="${urls[sec]}" x="0" y="0" width="1935" height="1080" preserveAspectRatio="none"/>` + its.map(it => hzSprite(it[0], it[1], it[2])).join('') +
      its.map((it, i) => found.has(i) ? `<g><circle cx="${it[1]}" cy="${it[2] - 60}" r="110" fill="none" stroke="#2DB37A" stroke-width="12"/><circle cx="${it[1] + 80}" cy="${it[2] - 140}" r="30" fill="#2DB37A"/><path d="M${it[1] + 66} ${it[2] - 140} l10 10 l18 -20" stroke="#fff" stroke-width="7" fill="none"/></g>` : '').join('');
    $('#hz-pips').innerHTML = its.map((_, i) => `<span class="hz-pip ${found.has(i) ? 'on' : ''}"></span>`).join('');
    $('#hz-cnt').textContent = `${found.size} of ${its.length} found` + (miss ? `, ${plural(miss, 'wrong tap')}` : '');
    $('#hz-list').innerHTML = its.map(it => `<li><b>${esc(it[3])}.</b> ${esc(it[4])}</li>`).join('');
  };
  svg.onclick = e => {
    const its = sc[sec].items || [], pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    let hit = -1, best = 1e9; its.forEach((it, i) => { const d = Math.hypot(p.x - it[1], p.y - (it[2] - 60)); if (d < 150 && d < best) { best = d; hit = i; } });
    if (hit < 0) { miss++; fb.className = 'fb no'; fb.innerHTML = '<b>Nope.</b> Nothing risky there. Keep looking.'; draw(); return; }
    found.add(hit); fb.className = 'fb ok'; fb.innerHTML = `<b>${esc(its[hit][3])}.</b> ${esc(its[hit][4])}`; draw();
    if (found.size === its.length) {
      fb.innerHTML += `<p><b>All ${its.length} found${miss ? ` with ${plural(miss, 'wrong tap')}` : ', no wrong taps. Eagle eyes'}.</b> Try another workplace if you like.</p>`;
      if (!doneOnce) { doneOnce = true; finish(''); }
    }
  };
  $('#hz-hint').onclick = () => { const its = sc[sec].items || [], i = its.findIndex((_, i) => !found.has(i)); if (i < 0) return; fb.className = 'fb'; fb.innerHTML = `<b>Hint:</b> look around the ${its[i][1] < 650 ? 'left' : its[i][1] > 1300 ? 'right' : 'middle'} of the picture, ${its[i][2] < 600 ? 'up high' : 'near the floor'}.`; };
  el.querySelectorAll('[data-hz]').forEach(b => b.onclick = () => { sec = b.dataset.hz; found = new Set(); miss = 0; el.querySelectorAll('[data-hz]').forEach(x => x.setAttribute('aria-pressed', x === b)); fb.className = 'fb'; fb.textContent = g.prompt || 'Tap anything that looks like a hazard.'; draw(); });
  $('#hz-skip').onclick = () => { if (!doneOnce) { doneOnce = true; finish(''); } };
  draw();
}

function runTest(c, frame, close) {
  const qs = c.test?.questions || [], pm = c.test?.pass_mark || qs.length, ans = []; let i = 0;
  const one = () => {
    const q = qs[i];
    frame(`<div class="cp-card"><div class="cp-gk">Final test · question ${i + 1} of ${qs.length}</div><h2>${esc(q.q)}</h2>
      <div class="ts-opts">${q.o.map((o, k) => `<label class="ts-o"><input type="radio" name="ts" value="${k}" ${ans[i] === k ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>
      <div class="cp-nav">${i ? '<button class="btn" id="ts-b">Back</button>' : '<span></span>'}<button class="btn pri" id="ts-n" ${ans[i] == null ? 'disabled' : ''}>${i === qs.length - 1 ? 'Finish the test' : 'Next question'}</button></div>
      <p class="muted">You need ${pm} of ${qs.length} to pass.</p></div>`);
    $$('[name=ts]').forEach(x => x.onchange = () => { ans[i] = +x.value; $('#ts-n').disabled = false; });
    $('#ts-n').onclick = () => { if (i < qs.length - 1) { i++; one(); } else mark(); };
    const b = $('#ts-b'); if (b) b.onclick = () => { i--; one(); };
  };
  const mark = async () => {
    const got = qs.reduce((n, q, k) => n + (ans[k] === q.a ? 1 : 0), 0);
    frame(`<div class="cp-card"><h2>Marking…</h2></div>`);
    let r = null;
    if (!isAdv()) {
      try { r = must(await sb.rpc('course_complete', { code: c.code, title: c.title, ver: c.version || '', got, total: qs.length, pass_mark: pm, matrix_name: c.matrix_name || c.topic || c.title, refresher_months: +c.refresher_months || 12 }));
        r = Array.isArray(r) ? r[0] : r; DB.cresults = [r, ...(DB.cresults || []).filter(x => x.id !== r.id)]; }
      catch (e) { fail(e, 'Could not save your result'); }
    }
    const pass = got >= pm, wrong = qs.map((q, k) => ({ q, k })).filter(x => ans[x.k] !== x.q.a);
    frame(`<div class="cp-card"><div class="cp-score ${pass ? 'ok' : 'no'}"><b>${got}/${qs.length}</b><span>${pass ? 'Passed' : 'Not passed yet'}</span></div>
      <h2>${pass ? 'Well done, you passed.' : `You need ${pm} to pass. Have another go.`}</h2>
      ${pass ? `<p>${isAdv() ? 'This was a preview, so no result was saved.' : 'Your certificate of awareness training is ready, and your training record has been updated.'}</p>
        <div class="cp-acts">${r?.passed ? '<button class="btn pri big" id="cp-cert">View my certificate</button>' : ''}<button class="btn" id="cp-fin">Finish</button></div>
        <div class="cp-take"><h3>${esc(c.takeaway?.title || 'Your takeaway')}</h3>${c.takeaway?.html || ''}</div>`
      : `<div class="cp-acts"><button class="btn pri big" id="cp-re">Try the test again</button><button class="btn" id="cp-fin">Finish for now</button></div>`}
      ${wrong.length ? `<h3>Questions to look at again</h3><div class="ts-rev">${wrong.map(x => `<div><b>${esc(x.q.q)}</b><p>Answer: ${esc(x.q.o[x.q.a])}. ${esc(x.q.e || '')}</p></div>`).join('')}</div>` : ''}</div>`);
    $('#cp-fin').onclick = close;
    const ce = $('#cp-cert'); if (ce) ce.onclick = () => certificate(r);
    const re = $('#cp-re'); if (re) re.onclick = () => { ans.length = 0; i = 0; one(); };
  };
  one();
}

// ----- the certificate (opens a printable page; "Save as PDF" from the print dialog)
async function certificate(r) {
  if (!r) return;
  let c = {}; try { c = await courseJson(r.course_code); } catch (_) {}
  const ce = c.certificate || {};
  const w = window.open('', '_blank');
  if (!w) return toast('Allow pop-ups to see the certificate');
  w.document.write(`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Certificate ${esc(r.cert_no || '')}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Montserrat:wght@600;700;800&display=swap" rel="stylesheet">
<style>@page{size:A4 landscape;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Inter,Arial,sans-serif;color:#12284f;background:#eef2f8}
.pg{width:297mm;height:210mm;margin:0 auto;background:#fff;position:relative;padding:18mm 22mm;overflow:hidden}
.pg:before{content:'';position:absolute;inset:7mm;border:2px solid #1C3D7A;border-radius:6mm}.pg:after{content:'';position:absolute;right:-40mm;top:-40mm;width:120mm;height:120mm;border-radius:50%;background:radial-gradient(circle,#2F6FD0 0,transparent 70%);opacity:.25}
.brand{font:700 15pt Montserrat,sans-serif}.brand span{color:#2F6FD0}.k{font:700 11pt Montserrat;color:#2F6FD0;letter-spacing:.12em;text-transform:uppercase;margin-top:14mm}
h1{font:800 34pt/1.05 Montserrat,sans-serif;margin:3mm 0 8mm}.who{font-size:12pt;color:#5b6680}.nm{font:800 26pt Montserrat;margin:2mm 0 5mm;border-bottom:2px solid #d5dcea;padding-bottom:3mm;display:inline-block;min-width:120mm}
.ct{font:700 16pt Montserrat;margin:0}.tl{color:#5b6680;margin:1.5mm 0 8mm}
.grid{display:flex;gap:12mm;font-size:10.5pt}.grid div small{display:block;color:#5b6680;font-size:9pt;text-transform:uppercase;letter-spacing:.06em}.grid b{font-size:12pt}
.sm{position:absolute;left:22mm;right:22mm;bottom:14mm;font-size:8.5pt;color:#5b6680;line-height:1.45}
.bar{position:fixed;top:10px;right:10px}.bar button{font:600 14px Inter;padding:10px 18px;border-radius:999px;border:0;background:#2F6FD0;color:#fff;cursor:pointer}
@media print{.bar{display:none}body{background:#fff}}</style></head><body>
<div class="bar"><button onclick="print()">Print or save as PDF</button></div>
<div class="pg"><div class="brand"><span>Bluejai</span> Safety Solutions</div>
<div class="k">Certificate of ${esc(ce.heading || 'Awareness Training')}</div><h1>${esc(r.course_title || c.title || '')}</h1>
<div class="who">This is to certify that</div><div class="nm">${esc(r.name || r.email || '')}</div>
<p class="ct">has completed and passed the ${esc(c.topic || 'awareness')} course</p><p class="tl">${esc(ce.topic_line || '')}${ce.format ? ` · ${esc(ce.format)}` : ''}${client()?.name ? ` · ${esc(client().name)}` : ''}</p>
<div class="grid"><div><small>Completed</small><b>${fmtS(r.completed_at)}</b></div><div><small>Test score</small><b>${r.score}/${r.out_of}</b></div>
${r.expires_on ? `<div><small>Refresher due</small><b>${fmtS(r.expires_on)}</b></div>` : ''}<div><small>Certificate number</small><b>${esc(r.cert_no || '')}</b></div></div>
<div class="sm">${esc(ce.small || 'General awareness training only.')}</div></div></body></html>`);
  w.document.close();
}
