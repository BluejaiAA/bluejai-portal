// ===== How-to videos: short clips showing how to use the portal, and any training videos.
// Shown as a tool for every user (Level 1 sees only the clips that apply to them).
Object.assign(ICO, { play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>' });
Object.assign(TOOL_ICONS, { howto: 'play' });
const HOWTO_TOOL = { n: 'How-to videos', d: 'Short videos showing how to use the portal. Most are under half a minute, with captions, so you can watch with the sound off.', stat: () => [`${howtoList().length} short videos`] };
const howtoList = () => (window.HOWTO || []).filter(v => v.who === 'all' || isAdv() || v.who !== 'adv' && (v.who === 'l3' ? S.me?.access === 'admin' : !(typeof isL1 === 'function' && isL1())));
if (typeof L1_TOOLS !== 'undefined' && !L1_TOOLS.includes('howto')) L1_TOOLS.push('howto');

function howtoCards(list) {
  return `<div class="hv-grid">${list.map(v => `<button class="hv-card" data-hv="${v.id}"><span class="hv-th"><img src="howto/${v.id}.jpg" alt="" loading="lazy"><span class="hv-pl">${ic('play', 34)}</span><span class="hv-len">${v.len || ''}</span></span><b>${esc(v.t)}</b><small>${esc(v.d)}</small></button>`).join('')}</div>`;
}
function howtoPlay(id) {
  const v = [...(window.HOWTO || []), ...(window.TRAINING || [])].find(x => x.id === id); if (!v) return;
  let m = $('#hv-modal');
  if (!m) { m = document.createElement('div'); m.id = 'hv-modal'; m.className = 'hv-modal'; document.body.append(m); }
  m.innerHTML = `<div class="hv-box" role="dialog" aria-modal="true" aria-label="${esc(v.t)}"><div class="hv-top"><b>${esc(v.t)}</b><button class="btn" id="hv-x">Close</button></div>
    <video src="howto/${v.id}.mp4" poster="howto/${v.id}.jpg" controls autoplay playsinline ${v.sound ? '' : 'muted'}></video><p class="muted">${esc(v.d)}</p></div>`;
  m.classList.remove('hide');
  const close = () => { m.querySelector('video')?.pause(); m.classList.add('hide'); m.innerHTML = ''; document.removeEventListener('keydown', esc_); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc_);
  $('#hv-x').onclick = close; m.onclick = e => { if (e.target === m) close(); };
}

{ const _lc = loadClient; loadClient = async function () { await _lc(); TOOLS.howto = HOWTO_TOOL; }; }

{ const _rt = renderTool; renderTool = function () {
    if (S.tool !== 'howto') return _rt();
    const t = HOWTO_TOOL; $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d; $('#tl-btns').innerHTML = '';
    const tr = window.TRAINING || [];
    $('#tl-body').innerHTML = howtoCards(howtoList()) + (tr.length ? `<h3 class="hv-h">Training videos</h3>${howtoCards(tr)}` : '');
    $('#tl-body').onclick = e => { const b = e.target.closest('[data-hv]'); if (b) howtoPlay(b.dataset.hv); };
  }; }
