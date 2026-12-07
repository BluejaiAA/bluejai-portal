// ===== Look and feel: haptics, success feedback and smooth page changes =====
// Haptics: Android phones use the vibration API. iPhones (Safari 17.5+) give a tap
// when a hidden switch is toggled, which is the only haptic the web can reach there.
const HAPTIC = (() => {
  let lab = null;
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  function ensure() {
    if (lab || !ios()) return;
    lab = document.createElement('label'); lab.setAttribute('aria-hidden', 'true');
    lab.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;left:-9px;top:-9px';
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; lab.appendChild(i); document.body.appendChild(lab);
  }
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    tap() { if (reduce()) return; if (navigator.vibrate) navigator.vibrate(8); else { ensure(); lab?.click(); } },
    success() { if (reduce()) return; if (navigator.vibrate) navigator.vibrate([10, 50, 16]); },
    warn() { if (reduce()) return; if (navigator.vibrate) navigator.vibrate([24, 60, 24]); }
  };
})();

// a light tap on the controls people press most
document.addEventListener('click', e => {
  if (e.target.closest('.btn.pri, .qa, .yn button, .rp, .chip, .tabbar a, .sw, [data-adone], [data-irec], [data-erec], #rc-all')) HAPTIC.tap();
}, true);

// toasts: a tick and a success buzz for good news, a double buzz for problems
{ const _toast = toast;
  toast = function (m) {
    _toast(m); const t = $('#toast'), s = String(m);
    const bad = /fail|could not|did not|not work|over \d+ ?mb|allow pop-ups|error/i.test(s);
    const good = !bad && /^(saved|done|thank|sent|report sent|inc-|deleted|added|recorded|inspections|checklist|action|training|reminders on|.* added|site plan|uploaded|published|copied)/i.test(s);
    t.classList.toggle('good', good); t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    if (good) HAPTIC.success(); else if (bad) HAPTIC.warn();
  }; }

// smooth cross-fade between pages where the browser supports it
{ const _route = route;
  route = function () {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.startViewTransition && !reduce && !$('#app').classList.contains('hide')) document.startViewTransition(() => _route());
    else _route();
  }; }
