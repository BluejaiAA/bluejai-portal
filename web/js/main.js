// ===== Start-up, routing and page events =====
function fillClientSwitch() {
  const sw = $('#client-sw'); sw.classList.toggle('hide', !isAdv() || CLIENTS.length < 1);
  sw.innerHTML = CLIENTS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join(''); if (S.client) sw.value = S.client;
}

async function enterApp() {
  $('#boot').classList.remove('hide');
  try {
    const { data: { user } } = await sb.auth.getUser();
    const me = must(await sb.from('profiles').select('*').eq('id', user.id).single());
    S.me = me; S.role = me.role;
    if (me.role === 'client' && !me.client_id) { await sb.auth.signOut(); showStep('#f-pass'); err('#err-pass', `Your account hasn't been linked to a business yet. Please contact ${SET.adviser_name}.`); return; }
    await loadBase();
    S.client = isAdv() ? (store.get('portal-client') && CLIENTS.some(c => c.id === store.get('portal-client')) ? store.get('portal-client') : CLIENTS[0]?.id || null) : me.client_id;
    S.site = store.get('portal-site-' + S.client) || 'all';
    if (S.client) await loadClient();
    $('#me-name').textContent = me.full_name || me.email; $('#av').textContent = (me.full_name || me.email || '?')[0].toUpperCase();
    $('#adm-pill').classList.toggle('hide', !isAdv());
    fillClientSwitch();
    $('#login').classList.add('hide'); $('#boot').classList.add('hide'); $('#app').classList.remove('hide');
    loadNews(); route();
  } catch (e) { $('#boot').classList.add('hide'); showStep('#f-pass'); err('#err-pass', 'We could not open your file. ' + (e.message || '')); }
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h.startsWith('doc-')) { const id = h.slice(4); history.replaceState(null, '', '#home'); S.view = 'home'; render(); setTimeout(() => openDoc(id), 50); return; }
  if (h.startsWith('f-') && FOLDERS.some(f => f.id === h.slice(2))) { S.view = 'folder'; S.cat = h.slice(2); }
  else if (TOOLS[h]) { S.view = 'tool'; S.tool = h; }
  else if ((['clients', 'people', 'settings'].includes(h) && isAdv()) || (h === 'people' && canManage())) S.view = h;
  else if (['all', 'attention', 'search', 'visits', 'requests'].includes(h)) { S.view = h; if (h === 'search' && !S.q) S.view = 'all'; }
  else S.view = 'home';
  S.st = 'all'; close(); render(); window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if (!$('#app').classList.contains('hide')) route(); });

// ---- HSE news strip ----
const FALLBACK_NEWS = [{ tag: 'Guidance', title: 'Motor vehicle repair: HSE guidance for garages and bodyshops', link: 'https://www.hse.gov.uk/mvr/' }, { tag: 'Guidance', title: 'Isocyanates: protecting paint sprayers from occupational asthma', link: 'https://www.hse.gov.uk/mvr/bodyshop/isocyanates.htm' }];
async function loadNews() {
  let items = FALLBACK_NEWS;
  try { const { data } = await sb.functions.invoke('hse-feed', { method: 'GET' }); if (data?.items?.length) items = data.items; } catch (_) {}
  const one = items.map(n => `<a href="${esc(n.link)}" target="_blank" rel="noopener"><b>${esc(n.tag)}</b>${esc(n.title)}</a>`).join('');
  $('#tk').innerHTML = one + one.replace(/<a /g, '<a aria-hidden="true" tabindex="-1" ');
}

// ---- events ----
document.addEventListener('click', async e => {
  const t = e.target;
  const st = t.closest('[data-site]'); if (st) { S.site = st.dataset.site; store.set('portal-site-' + S.client, S.site); toast(S.site === 'all' ? 'Showing all sites' : 'Showing ' + siteName(S.site)); render(); return; }
  if (t.closest('#ring')) return scoreDialog();
  if (t.closest('[data-close]')) close();
  const fc = t.closest('.fcard'); if (fc) { location.hash = 'f-' + fc.dataset.cat; return; }
  const dl = t.closest('[data-dl]'); if (dl) { const d = DB.docs.find(x => x.id === dl.dataset.dl); if (d) download(d); return; }
  const did = t.closest('[data-id]'); if (did && !t.closest('#dlg')) { openDoc(did.dataset.id); return; }
  const g = (a) => t.closest(`[data-${a}]`)?.dataset[a.replace(/-./g, m => m[1].toUpperCase())];
  let v;
  if ((v = g('reply'))) return replyDialog(v);
  if ((v = g('vedit'))) return visitDialog(DB.visits.find(x => x.id === v));
  if ((v = g('vdone'))) return writeUpDialog(DB.visits.find(x => x.id === v));
  if ((v = g('aedit'))) return actionDialog(DB.actions.find(x => x.id === v));
  if ((v = g('adone'))) { try { const a = DB.actions.find(x => x.id === v); must(await sb.from('actions').update({ status: 'done', done_at: new Date().toISOString() }).eq('id', v)); log(`${meName()} completed: ${a.title}`); toast('Action marked as done'); await reload(); } catch (x) { fail(x); } return; }
  if ((v = g('af'))) { S.af = v; renderTool(); return; }
  if ((v = g('signme'))) { try { must(await sb.from('signoff_people').update({ signed_at: new Date().toISOString() }).eq('id', v)); log(`${meName()} signed a document`); toast('Thank you. Your signature has been recorded'); await reload(); } catch (x) { fail(x); } return; }
  if ((v = g('paper'))) { const p = DB.signpeople.find(x => x.id === v); return dialog('Record a paper signature', `<p>Record that <b>${esc(p.name)}</b> has signed on paper?</p>`, 'Record it', async () => { must(await sb.from('signoff_people').update({ signed_at: new Date().toISOString() }).eq('id', v)); toast('Recorded'); await reload(); }); }
  if ((v = g('chase'))) { const r = await sb.functions.invoke('notify', { body: { type: 'signoff', id: v } }); toast(`Reminder emailed to ${r.data?.sent ?? 0} people`); return; }
  if ((v = g('person'))) return personDialog(DB.staff.find(x => x.id === v));
  if ((v = g('cell'))) { const [p, c] = v.split('|'); return trainingDialog(p, c); }
  if ((v = g('kdedit'))) return dateDialog(DB.dates.find(x => x.id === v));
  if ((v = g('incst'))) { const i = DB.incidents.find(x => x.id === v); return dialog('Update report', `<label for="is-s">Status</label><select id="is-s">${['Reported', 'Investigated', 'Closed'].map(s => `<option ${i.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><label class="chk"><input type="checkbox" id="is-r" ${i.riddor ? 'checked' : ''}> RIDDOR reportable</label>`, 'Save', async () => { must(await sb.from('incidents').update({ status: $('#is-s').value, riddor: $('#is-r').checked }).eq('id', v)); toast('Saved'); await reload(); }); }
  if ((v = g('coedit'))) return coshhDialog(DB.coshh.find(x => x.id === v));
  if ((v = g('conedit'))) return contractorDialog(DB.contractors.find(x => x.id === v));
  if ((v = g('cin')) || (v = g('cout'))) { const on = !!t.closest('[data-cin]'), c = DB.contractors.find(x => x.id === v); try { must(await sb.from('contractors').update({ on_site: on, last_signed_in: on ? new Date().toISOString() : c.last_signed_in }).eq('id', v)); log(`${c.name} signed ${on ? 'in' : 'out'}`); toast(`${c.name} signed ${on ? 'in' : 'out'}`); await reload(); } catch (x) { fail(x); } return; }
  if ((v = g('cask'))) { const r = await sb.functions.invoke('notify', { body: { type: 'contractor_link', id: v } }); toast(r.data?.ok ? 'Email sent asking for RAMS and insurance' : 'Could not send: add their email first'); return; }
  if ((v = g('ask'))) { pendingAsk = v; $('#cfile').click(); return; }
  if ((v = g('askdel'))) { try { must(await sb.from('asks').delete().eq('id', v)); toast('Cancelled'); await reload(); } catch (x) { fail(x); } return; }
  if ((v = g('cledit'))) return clientDialog(CLIENTS.find(x => x.id === v));
  if ((v = g('clopen'))) { S.client = v; store.set('portal-client', v); fillClientSwitch(); await reload(); location.hash = 'home'; return; }
  if ((v = g('puedit'))) return userDialog(DB.people.find(x => x.id === v));
});
document.addEventListener('change', async e => {
  const r = e.target.closest('[data-rem]'); if (!r) return;
  try { must(await sb.from('key_dates').update({ reminders: r.checked }).eq('id', r.dataset.rem)); toast(r.checked ? 'Reminders on' : 'Reminders off'); } catch (x) { fail(x); r.checked = !r.checked; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') close();
  if (e.key === 'Enter' && e.target.matches('.doc,.due,[data-paper]')) e.target.click();
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !$('#app').classList.contains('hide')) { e.preventDefault(); $('#gs').focus(); }
});
$('#scrim').onclick = close;
$('#chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; S.st = b.dataset.st; renderList(); };
$('#rq-chips').onclick = e => { const b = e.target.closest('[data-rq]'); if (!b) return; S.rqf = b.dataset.rq; renderReqs(); };
$('#rq-new').onclick = () => request();
$('#att-btn').onclick = () => { location.hash = needs().length ? 'attention' : 'all'; };
$('#back').onclick = () => { history.length > 1 ? history.back() : (location.hash = 'home'); };
$('#sched').onclick = () => visitDialog();
$('#add-user').onclick = () => { location.hash = 'people'; };
$('#logout').onclick = signOut;
$('#me-btn').onclick = () => {
  const isClient = S.me.role === 'client';
  const remOn = isClient && !!(typeof client === 'function' && client()?.reminders);
  const box = remOn ? `<label style="display:flex;gap:10px;align-items:center;margin:12px 0"><input type="checkbox" id="me-rem" ${S.me.email_reminders !== false ? 'checked' : ''} style="width:auto"> Email me the ${client()?.reminder_frequency === 'monthly' ? 'monthly' : 'weekly'} reminder summary when reviews, checks, training or actions are coming due</label>` : '';
  dialog('Your account', `<p><b>${esc(S.me.full_name || '')}</b><br>${esc(S.me.email)}</p>${box}<button type="button" class="btn" id="me-pw" style="margin:4px 0 12px">Change password</button><p class="muted">${isAdv() ? 'If you get a new phone, move your authenticator app across before you reset the old one. If you lose it, reset your own two-step sign-in in Supabase: Authentication, Users, your account, then remove the authenticator (MFA) factor.' : `If you get a new phone, ask ${esc(SET.adviser_name)} to reset your authenticator app.`}</p>`, remOn ? 'Save' : 'Close', async () => {
    if (!remOn) return;
    const on = $('#me-rem').checked;
    const { error } = await sb.from('profiles').update({ email_reminders: on }).eq('id', S.me.id); if (error) throw error;
    S.me.email_reminders = on; toast(on ? 'Reminders on' : 'Reminders off');
  }, remOn ? {} : { noCancel: true });
  $('#me-pw').onclick = () => changePwDialog();
};
// change password while signed in: new password (10+ characters) twice, plus the authenticator code; other devices are signed out
function changePwDialog() {
  const eye = id => `<button type="button" class="pw-eye" data-eye="${id}" aria-label="Show password">Show</button>`;
  dialog('Change password', `<label for="cp-1">New password</label><div class="pw-wrap"><input id="cp-1" type="password" autocomplete="new-password" minlength="10">${eye('cp-1')}</div>
    <label for="cp-2">Type it again</label><div class="pw-wrap"><input id="cp-2" type="password" autocomplete="new-password" minlength="10">${eye('cp-2')}</div><p class="pw-match" id="cp-m" aria-live="polite"></p>
    <label for="cp-c">6-digit code from your authenticator app</label><input id="cp-c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}">
    <p class="muted" style="font-size:14px">At least 10 characters. Once it's changed you'll be signed out on your other phones and computers, and stay signed in here.</p>`, 'Change password', async () => {
    const a = $('#cp-1').value, b = $('#cp-2').value, c = $('#cp-c').value.trim();
    if (a.length < 10) throw new Error('Please use at least 10 characters.');
    if (a !== b) throw new Error('The two passwords don\'t match.');
    if (!/^\d{6}$/.test(c)) throw new Error('Please type the 6-digit code from your authenticator app.');
    const { data: fl, error: fe } = await sb.auth.mfa.listFactors(); if (fe) throw fe;
    const f = (fl.totp || []).find(x => x.status === 'verified') || fl.totp?.[0]; if (!f) throw new Error(`No authenticator found. Please contact ${SET.adviser_name}.`);
    const { error: ve } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: c }); if (ve) throw new Error(/invalid|expired/i.test(ve.message) ? 'That code didn\'t work. Wait for a new one and try again.' : ve.message);
    const { error } = await sb.auth.updateUser({ password: a });
    if (error) throw new Error(/should be different|same/i.test(error.message) ? 'That\'s your current password. Please choose a new one.' : /password should/i.test(error.message) ? 'Please choose a longer password (at least 10 characters).' : error.message);
    try { await sb.auth.signOut({ scope: 'others' }); } catch (_) {}
    log(`${meName()} changed their password`); toast('Password changed. Your other devices have been signed out');
  });
  $$('[data-eye]').forEach(btn => btn.onclick = () => { const i = $('#' + btn.dataset.eye), sh = i.type === 'password'; i.type = sh ? 'text' : 'password'; btn.textContent = sh ? 'Hide' : 'Show'; btn.setAttribute('aria-label', (sh ? 'Hide' : 'Show') + ' password'); });
  const chk = () => { const a = $('#cp-1').value, b = $('#cp-2').value, m = $('#cp-m'); if (!b) { m.textContent = ''; m.className = 'pw-match'; return; }
    m.textContent = a === b ? (a.length < 10 ? 'They match, but please use at least 10 characters' : '✓ Passwords match') : '✗ Not the same yet'; m.className = 'pw-match ' + (a === b && a.length >= 10 ? 'pm-ok' : 'pm-no'); };
  $('#cp-1').addEventListener('input', chk); $('#cp-2').addEventListener('input', chk);
}
$('#client-sw').onchange = async e => { S.client = e.target.value; store.set('portal-client', S.client); S.site = store.get('portal-site-' + S.client) || 'all'; await reload(); location.hash = 'home'; route(); };
$('#tb-folders').onclick = () => { $('#fsheet').classList.remove('hide'); $('#scrim').classList.remove('hide'); };
$('#fs-x').onclick = close;
$('#fs-list').addEventListener('click', e => { if (e.target.closest('a')) close(); });
$('#tb-search').onclick = () => { $('#gs').focus(); window.scrollTo(0, 0); };
// admin upload
{ const d = $('#drop'); ['dragenter', 'dragover'].forEach(ev => d.addEventListener(ev, e => { e.preventDefault(); d.classList.add('on'); })); ['dragleave', 'drop'].forEach(ev => d.addEventListener(ev, e => { e.preventDefault(); d.classList.remove('on'); })); d.addEventListener('drop', e => { if (e.dataTransfer.files[0]) adminPick(e.dataTransfer.files[0]); }); }
$('#file').onchange = e => { if (e.target.files[0]) adminPick(e.target.files[0]); };
$('#up-form').addEventListener('submit', publishUpload);
// client upload
{ const d = $('#cdrop'); ['dragenter', 'dragover'].forEach(ev => d.addEventListener(ev, e => { e.preventDefault(); d.classList.add('on'); })); ['dragleave', 'drop'].forEach(ev => d.addEventListener(ev, e => { e.preventDefault(); d.classList.remove('on'); })); d.addEventListener('drop', e => { if (e.dataTransfer.files[0]) cPick(e.dataTransfer.files[0]); }); }
$('#cfile').onchange = e => { if (e.target.files[0]) cPick(e.target.files[0]); };
$('#cform').addEventListener('submit', e => { e.preventDefault(); sendClientUpload(e.submitter); });

// ---- global search ----
const gs = $('#gs'), gsr = $('#gsr'); let gsSel = -1;
function gsOpen(on) { gsr.classList.toggle('hide', !on); gs.setAttribute('aria-expanded', on); }
function gsRender() {
  const q = gs.value.trim(); gsSel = -1;
  if (!q) { gsr.innerHTML = `<h6>Popular searches</h6><div class="gs-tips">${['Fire', 'Asbestos', 'Legionella', 'LOLER', 'Isocyanates', 'HSE visit', 'First aid'].map(t => `<button type="button" data-tip="${t}">${t}</button>`).join('')}</div><h6>Folders</h6>${FOLDERS.map(f => `<button class="sr" type="button" data-go="f-${f.id}"><span class="fi">${ic('fold')}</span><span><b>${esc(f.name)}</b><small>${mine().filter(d => d.folder_id === f.id).length} files</small></span></button>`).join('')}`; gsOpen(true); return; }
  const fm = FOLDERS.filter(f => (f.name + ' ' + (f.description || '')).toLowerCase().includes(q.toLowerCase())).slice(0, 3);
  const dm = mine().filter(d => match(d, q)).sort((a, b) => (b.title.toLowerCase().includes(q.toLowerCase())) - (a.title.toLowerCase().includes(q.toLowerCase()))).slice(0, 7);
  let o = '';
  if (fm.length) o += '<h6>Folders</h6>' + fm.map(f => `<button class="sr" type="button" data-go="f-${f.id}"><span class="fi">${ic('fold')}</span><span><b>${hl(f.name, q)}</b><small>${mine().filter(d => d.folder_id === f.id).length} files</small></span></button>`).join('');
  if (dm.length) o += '<h6>Documents</h6>' + dm.map(d => { const [k, l] = status(d); return `<button class="sr" type="button" data-doc="${d.id}"><span class="ft ${esc(d.file_type || '')}">${esc((d.file_type || 'doc').toUpperCase())}</span><span><b>${hl(d.title, q)}</b><small>${esc(folder(d.folder_id).name)}${d.ref ? ' · ' + esc(d.ref) : ''}</small></span><span class="st ${k}">${l}</span></button>`; }).join('');
  o += fm.length || dm.length ? `<button class="gs-all" type="button" data-all="1">See all results for “${esc(q)}”</button>` : `<div class="gs-none">Nothing found for “${esc(q)}”. Try a simpler word, such as fire, lift or water.</div>`;
  gsr.innerHTML = o; gsOpen(true);
}
gs.addEventListener('input', gsRender); gs.addEventListener('focus', gsRender);
gs.addEventListener('keydown', e => {
  const it = [...gsr.querySelectorAll('.sr,.gs-all')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); gsSel = Math.max(0, Math.min(it.length - 1, gsSel + (e.key === 'ArrowDown' ? 1 : -1))); it.forEach((x, i) => x.classList.toggle('on', i === gsSel)); it[gsSel]?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter') { e.preventDefault(); if (gsSel >= 0 && it[gsSel]) it[gsSel].click(); else if (gs.value.trim()) goSearch(); }
  else if (e.key === 'Escape') { gsOpen(false); gs.blur(); }
});
function goSearch() { S.q = gs.value.trim(); gsOpen(false); gs.blur(); if (location.hash === '#search') route(); else location.hash = 'search'; }
gsr.addEventListener('mousedown', e => e.preventDefault());
gsr.addEventListener('click', e => {
  const tp = e.target.closest('[data-tip]'); if (tp) { gs.value = tp.dataset.tip; gsRender(); gs.focus(); return; }
  const go = e.target.closest('[data-go]'); if (go) { gsOpen(false); gs.blur(); location.hash = go.dataset.go; return; }
  const d = e.target.closest('[data-doc]'); if (d) { gsOpen(false); gs.blur(); openDoc(d.dataset.doc); return; }
  if (e.target.closest('[data-all]')) goSearch();
});
gs.addEventListener('blur', () => setTimeout(() => gsOpen(false), 120));

// ---- start ----
(async function boot() {
  if (!CFG.supabaseUrl || CFG.supabaseUrl.includes('YOUR-PROJECT')) { $('#boot').innerHTML = '<p style="max-width:420px;text-align:center">The portal isn\'t connected yet. Add the Supabase details to <code>config.js</code>.</p>'; return; }
  const h = location.hash;
  if (h.startsWith('#sign-')) return showSignPage(h.slice(6));
  sb.from('settings').select('*').eq('id', 1).maybeSingle().then(r => { if (r.data) SET = r.data; }).catch(() => {});
  await applyBranding();
  const wantsPw = new URLSearchParams(location.search).get('welcome') === '1' || /type=(invite|recovery)/.test(h);
  let recovery = false;
  sb.auth.onAuthStateChange((evt) => { if (evt === 'PASSWORD_RECOVERY') { recovery = true; showStep('#f-newpw'); } });
  const { data: { session } } = await sb.auth.getSession();
  if (session && (wantsPw || recovery)) return showStep('#f-newpw');
  if (session) { try { return await afterPassword(); } catch (_) {} }
  const qs = new URLSearchParams(location.search);
  if (wantsPw || /error_code=/.test(h)) return showEmailCode(qs.get('email') || '', 'Type the 6-digit code from your email to choose your password.');
  showStep('#f-pass');
})();
