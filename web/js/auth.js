// ===== Sign-in, two-step (authenticator app), passwords, staff sign page =====
const steps = ['#f-pass', '#f-code', '#f-enrol', '#f-newpw', '#f-forgot', '#f-ecode'];
function showStep(id) { steps.forEach(s => $(s).classList.toggle('hide', s !== id)); $('#boot').classList.add('hide'); $('#app').classList.add('hide'); $('#signpage').classList.add('hide'); $('#login').classList.remove('hide'); const f = $(id).querySelector('input'); if (f) setTimeout(() => f.focus(), 50); }
function err(id, msg) { const e = $(id); if (!msg) { e.classList.add('hide'); return; } e.textContent = msg; e.classList.remove('hide'); }
const friendly = e => {
  const m = (e?.message || String(e)).toLowerCase();
  if (m.includes('invalid login')) return 'That email and password don\'t match. Check them and try again.';
  if (m.includes('invalid totp') || m.includes('invalid mfa') || m.includes('code')) return 'That code didn\'t work. Codes change every 30 seconds, so try the latest one.';
  if (m.includes('rate')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('password should')) return 'Please choose a longer password (at least 10 characters).';
  return e?.message || 'Something went wrong. Please try again.';
};

// Client-branded sign-in page: portal.bluejai.co.uk/?c=1st-choice
async function applyBranding() {
  // Client colours only on that client's own link (?c=...); the plain address always shows Bluejai
  const slug = new URLSearchParams(location.search).get('c');
  if (!slug) { try { localStorage.removeItem('portal-client-slug'); } catch (_) {} return; }
  try {
    const { data } = await sb.rpc('branding', { s: slug });
    if (!data) return;
    const art = $('#lg-art'); art.classList.add('client');
    if (data.colour) art.style.background = `radial-gradient(120% 90% at 20% 10%, color-mix(in srgb, ${data.colour} 70%, #fff) 0, ${data.colour} 45%, color-mix(in srgb, ${data.colour} 70%, #000) 100%)`;
    if (data.logo_path) { $('#lg-logo').src = logoUrl(data.logo_path); $('#lg-logo').alt = data.name; $('#lg-logo-box').classList.remove('hide'); }
    document.title = `${data.name} | Health & Safety File`;
  } catch (_) {}
}

async function afterPassword() {
  const { data, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  if (data.currentLevel === 'aal2') return enterApp();
  if (data.nextLevel === 'aal2') return showStep('#f-code');
  return startEnrol();
}

async function startEnrol() {
  showStep('#f-enrol'); $('#qr').innerHTML = '<div class="spin"></div>';
  try {
    const { data: fl } = await sb.auth.mfa.listFactors();
    for (const f of (fl?.all || []).filter(f => f.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Bluejai portal ' + new Date().toISOString().slice(0, 10) });
    if (error) throw error;
    $('#f-enrol').dataset.factor = data.id;
    const q = String(data.totp.qr_code || '').trim();
    const img = document.createElement('img');
    img.alt = 'QR code to scan with your authenticator app';
    img.src = q.startsWith('<') ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q) : q;
    $('#qr').replaceChildren(img);
    $('#secret').textContent = data.totp.secret;
    // signing in on the phone itself: no QR to scan, so offer a one-tap link into the authenticator app, and the key to copy
    const sec = data.totp.secret, iss = 'Bluejai portal';
    let uri = String(data.totp.uri || '');
    try { const u = new URL(uri); u.searchParams.set('issuer', iss); uri = 'otpauth://totp/' + encodeURIComponent(iss) + ':' + encodeURIComponent(S?.me?.email || (await sb.auth.getUser()).data.user?.email || 'portal') + '?' + u.searchParams.toString(); } catch (_) { uri = `otpauth://totp/${encodeURIComponent(iss)}?secret=${sec}&issuer=${encodeURIComponent(iss)}`; }
    $('#otp-link').href = uri; $('#secret2').textContent = sec.replace(/(.{4})/g, '$1 ').trim();
    const phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820;
    enrolMode(phone);
  } catch (e) { err('#err-enrol', friendly(e)); }
}
function enrolMode(phone) { $('#enrol-phone').classList.toggle('hide', !phone); $('#enrol-desk').classList.toggle('hide', phone); }
$('#enrol-onphone').onclick = () => enrolMode(true);
$('#copy-key').onclick = async () => {
  const k = String($('#secret').textContent || '');
  try { await navigator.clipboard.writeText(k); toast('Setup key copied'); } catch (_) { const r = document.createRange(); r.selectNodeContents($('#secret2')); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); toast('Press and hold to copy the key'); }
};
$('#otp-link').addEventListener('click', () => setTimeout(() => { const c = $('#code2'); if (c) c.scrollIntoView({ block: 'center' }); }, 1500));

$('#f-pass').addEventListener('submit', async e => {
  e.preventDefault(); err('#err-pass'); const b = $('#b-pass'); busy(b, true, 'Signing in…');
  try {
    const { error } = await sb.auth.signInWithPassword({ email: $('#email').value.trim(), password: $('#pw').value });
    if (error) throw error; $('#pw').value = ''; await afterPassword();
  } catch (x) { err('#err-pass', friendly(x)); } finally { busy(b, false); }
});

$('#f-code').addEventListener('submit', async e => {
  e.preventDefault(); err('#err-code');
  try {
    const { data: fl, error: fe } = await sb.auth.mfa.listFactors(); if (fe) throw fe;
    const f = fl.totp[0]; if (!f) return startEnrol();
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: $('#code').value.trim() });
    if (error) throw error; $('#code').value = ''; await enterApp();
  } catch (x) { err('#err-code', friendly(x)); $('#code').select(); }
});
$('#code-help').onclick = () => err('#err-code', `If you've lost or changed your phone, contact ${SET.adviser_name || 'Amie'} on ${SET.adviser_phone || '07823 884736'} or ${SET.adviser_email || 'amie@bluejai.co.uk'}. She can reset it so you can set up the app again.`);

$('#f-enrol').addEventListener('submit', async e => {
  e.preventDefault(); err('#err-enrol');
  try {
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: $('#f-enrol').dataset.factor, code: $('#code2').value.trim() });
    if (error) throw error; $('#code2').value = ''; toast('Two-step sign-in is set up'); await enterApp();
  } catch (x) { err('#err-enrol', friendly(x)); }
});

$('#f-newpw').addEventListener('submit', async e => {
  e.preventDefault(); err('#err-newpw');
  if ($('#npw').value !== $('#npw2').value) return err('#err-newpw', 'The two passwords don\'t match.');
  if ($('#npw').value.length < 10) return err('#err-newpw', 'Please use at least 10 characters.');
  try {
    // A user who already has two-step sign-in must confirm a code before the password can change
    const { data: al } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (al && al.nextLevel === 'aal2' && al.currentLevel !== 'aal2') {
      const box = $('#npw-mfa'), c = $('#npwcode').value.trim();
      if (box.classList.contains('hide') || !/^\d{6}$/.test(c)) {
        err('#err-newpw', box.dataset.shown ? 'Please type the 6-digit code from your authenticator app.' : null);
        box.dataset.shown = '1'; box.classList.remove('hide'); $('#npwcode').required = true; $('#npwcode').focus(); return;
      }
      const { data: fl, error: fe } = await sb.auth.mfa.listFactors(); if (fe) throw fe;
      const f = fl.totp[0]; if (!f) throw new Error('No authenticator found. Please contact Amie to reset your two-step sign-in.');
      const { error: ve } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: c }); if (ve) throw ve;
      $('#npwcode').value = '';
    }
    const { error } = await sb.auth.updateUser({ password: $('#npw').value }); if (error) throw error;
    history.replaceState(null, '', location.pathname + (new URLSearchParams(location.search).get('c') ? '?c=' + new URLSearchParams(location.search).get('c') : ''));
    toast('Password saved'); await afterPassword();
  } catch (x) { err('#err-newpw', friendly(x)); }
});

$('#forgot').onclick = () => { $('#femail').value = $('#email').value; showStep('#f-forgot'); };
$('#back-login').onclick = () => showStep('#f-pass');
// Codes, not one-time links: company email scanners open links and use them up before the person can.
async function sendEmailCode(email) {
  const { error } = await sb.functions.invoke('admin-users', { body: { action: 'forgot', email } });
  if (error) throw new Error('We could not send a code just now. Please try again in a minute.');
}
function showEmailCode(email, msg) {
  $('#eemail').value = email || ''; $('#ecode').value = ''; err('#err-ecode', '');
  $('#ecode-msg').textContent = msg || "We've emailed you a 6-digit code. It works for one hour.";
  showStep('#f-ecode'); setTimeout(() => ($('#eemail').value ? $('#ecode') : $('#eemail')).focus(), 50);
}
$('#f-forgot').addEventListener('submit', async e => {
  e.preventDefault(); err('#err-forgot', '');
  const email = $('#femail').value.trim();
  try { await sendEmailCode(email); showEmailCode(email, 'If that email has an account, we have sent it a 6-digit code. Check your inbox and junk folder.'); }
  catch (x) { err('#err-forgot', x.message); }
});
$('#f-ecode').addEventListener('submit', async e => {
  e.preventDefault(); err('#err-ecode', '');
  const email = $('#eemail').value.trim(), token = $('#ecode').value.replace(/\s/g, '');
  let lastErr = null;
  for (const type of ['invite', 'recovery', 'magiclink', 'email']) {
    const { error } = await sb.auth.verifyOtp({ email, token, type });
    if (!error) { lastErr = null; break; }
    lastErr = error;
  }
  if (lastErr) return err('#err-ecode', 'That code did not work. It may have expired or already been used. Tap "Send me a new code".');
  showStep('#f-newpw');
});
$('#ecode-new').onclick = async () => {
  const email = $('#eemail').value.trim(); if (!email) return err('#err-ecode', 'Enter your email first.');
  try { await sendEmailCode(email); showEmailCode(email, 'A new code is on its way. Check your inbox and junk folder.'); } catch (x) { err('#err-ecode', x.message); }
};
$('#ecode-back').onclick = () => showStep('#f-pass');

async function signOut() { await sb.auth.signOut(); location.hash = ''; location.reload(); }

// ---- staff read-and-sign page (link from email, no login) ----
async function showSignPage(token) {
  $('#boot').classList.add('hide'); $('#signpage').classList.remove('hide');
  const fn = `${CFG.supabaseUrl}/functions/v1/sign`;
  const hdr = { apikey: CFG.supabaseAnonKey, Authorization: `Bearer ${CFG.supabaseAnonKey}`, 'Content-Type': 'application/json' };
  try {
    const r = await (await fetch(`${fn}?t=${encodeURIComponent(token)}`, { headers: hdr })).json();
    if (!r.ok) { $('#sp-title').textContent = 'This link has expired'; $('#sp-sub').textContent = 'Ask your manager to send it again.'; $('#sp-sign').classList.add('hide'); return; }
    $('#sp-title').textContent = r.title; $('#sp-sub').textContent = `Hello ${r.name}. ${r.client} has asked you to read this document and confirm you understand it.`;
    if (r.url) await renderFile({ blob: r.url, file_type: r.file_type, title: r.title }, $('#sp-pages'), { textContent: '' });
    else $('#sp-pages').innerHTML = '<div class="empty-big">The document will be shown here.</div>';
    const done = () => { $('#sp-sign').classList.add('hide'); const d = $('#sp-done'); d.textContent = 'Thank you. Your signature has been recorded.'; d.classList.remove('hide'); };
    if (r.signed) done();
    $('#sp-sign').onclick = async () => { busy($('#sp-sign'), true, 'Saving…'); const x = await (await fetch(fn, { method: 'POST', headers: hdr, body: JSON.stringify({ t: token }) })).json(); if (x.ok) done(); else busy($('#sp-sign'), false); };
  } catch (e) { $('#sp-title').textContent = 'Something went wrong'; $('#sp-sub').textContent = 'Please try the link again.'; }
}

// ---------- Show / hide on every password box, and a live "they match" check ----------
(function () {
  function addEye(inp) {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.spellcheck = false;
    const w = document.createElement('div'); w.className = 'pw-wrap'; inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.textContent = 'Show'; b.setAttribute('aria-label', 'Show password');
    b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', (show ? 'Hide' : 'Show') + ' password'); inp.focus(); };
    w.appendChild(b);
  }
  document.querySelectorAll('input[type="password"]').forEach(addEye);
  const a = document.getElementById('npw'), c = document.getElementById('npw2'), m = document.getElementById('npw-match');
  if (a && c && m) {
    const chk = () => {
      if (!c.value) { m.textContent = ''; m.className = 'pw-match'; return; }
      if (a.value === c.value) { m.textContent = a.value.length < 10 ? 'They match, but please use at least 10 characters' : '✓ Passwords match'; m.className = 'pw-match ' + (a.value.length < 10 ? 'pm-no' : 'pm-ok'); }
      else { m.textContent = a.value.startsWith(c.value) ? 'Keep typing…' : '✗ Not the same yet. Tap Show to check'; m.className = 'pw-match ' + (a.value.startsWith(c.value) ? '' : 'pm-no'); }
    };
    a.addEventListener('input', chk); c.addEventListener('input', chk);
  }
})();
