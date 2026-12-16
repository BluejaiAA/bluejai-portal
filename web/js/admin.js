// Calls a server function and returns the real reason when it fails (not just "non-2xx status code")
async function callFn(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) { let m = error.message; try { const j = await error.context.json(); if (j?.error) m = j.error; } catch (_) {} return { data: null, err: m }; }
  if (data?.error) return { data, err: data.error };
  return { data, err: null };
}
// ===== Adviser tools: publish documents, visits, clients and sites, users, settings =====
let picked = null;
const folderOpts = sel => FOLDERS.filter(f => f.id !== 'up').map(f => `<option value="${f.id}" ${sel === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('');

function renderUploadForm() {
  const f = $('#up-form'); if (!picked) { f.classList.add('hide'); return; }
  const nv = S.newVersionOf && DB.docs.find(d => d.id === S.newVersionOf);
  const base = picked.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  const fid = nv ? nv.folder_id : (S.pubFolder || (S.view === 'folder' && S.cat !== 'up' && S.cat !== 'ra' ? S.cat : 'wks'));
  f.innerHTML = nv ? `<p class="ok" style="margin-top:0">New version of <b>${esc(nv.title)}</b></p><div class="two"><div><label for="u-ver">Version</label><input id="u-ver" value="${esc(String((parseFloat(nv.version) || 1) + 1).replace(/^(\d+)$/, '$1.0'))}"></div><div><label for="u-iss">Issued</label><input id="u-iss" type="date" value="${iso(todayD())}"></div></div><label for="u-rev">Review by</label><input id="u-rev" type="date" value="${iso(addD(365))}"><label class="chk"><input type="checkbox" id="u-notify" checked> Email client users that it's ready</label><button class="btn pri wide" type="submit" style="margin-top:12px">Publish new version</button><button class="btn wide" type="button" id="u-cancel" style="margin-top:8px">Cancel</button>`
    : `<label for="u-title">Title</label><input id="u-title" value="${esc(base.charAt(0).toUpperCase() + base.slice(1))}"><label for="u-cat">Folder</label><select id="u-cat">${folderOpts(fid)}</select><div id="u-subw"><label for="u-sub">Section</label><select id="u-sub">${sectionOpts(fid)}</select></div>${siteSelect('u-site', defSite())}<div class="two"><div><label for="u-ref">Reference</label><input id="u-ref" value="${esc(nextRef(fid, defSite()))}"></div><div><label for="u-ver">Version</label><input id="u-ver" value="1.0"></div></div><div class="two"><div><label for="u-iss">Issued</label><input id="u-iss" type="date" value="${iso(todayD())}"></div><div><label for="u-rev">Review by</label><input id="u-rev" type="date" value="${iso(addD(365))}"></div></div><label for="u-kind">Type</label><select id="u-kind"><option value="document">Document</option><option value="log">Live record or log</option><option value="draft">Draft for approval</option></select><label for="u-sum">What it covers (shown to the client)</label><input id="u-sum" placeholder="One line summary"><label class="chk"><input type="checkbox" id="u-notify" checked> Email client users that it's ready</label><button class="btn pri wide" type="submit" style="margin-top:12px">Publish to client</button><button class="btn wide" type="button" id="u-cancel" style="margin-top:8px">Cancel</button>`;
  f.classList.remove('hide');
  const subw = () => { const w = $('#u-subw'); if (!w) return; const f = $('#u-cat').value; w.classList.toggle('hide', !SECTION_SETS[f]); if (SECTION_SETS[f] && w.dataset.f !== f) { $('#u-sub').innerHTML = sectionOpts(f, S.pubSub || (f === 'bld' && S.bldsub && S.bldsub !== 'all' ? S.bldsub : undefined)); w.dataset.f = f; } };
  if ($('#u-cat')) { subw(); $('#u-cat').onchange = () => { subw(); $('#u-ref').value = nextRef($('#u-cat').value, siteVal('u-site')); }; }
  if ($('#u-site')) $('#u-site').onchange = () => { $('#u-ref').value = nextRef($('#u-cat').value, siteVal('u-site')); };
  $('#u-cancel').onclick = resetUpload;
}
function resetUpload() { picked = null; S.newVersionOf = null; S.pubFolder = null; S.pubSub = null; $('#up-form').classList.add('hide'); $('#file').value = ''; $('#drop-t').innerHTML = 'Drag a file here or <label for="file">choose a file</label>'; }
function adminPick(f) {
  if (f.size > 50 * 1024 * 1024) { toast('That file is over 50 MB'); return; }
  picked = f; $('#drop-t').textContent = `Selected: ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`; renderUploadForm(); const t = $('#u-title'); if (t) t.focus();
}
async function publishUpload(e) {
  e.preventDefault(); if (!picked) return; const btn = e.submitter || $('#up-form button[type=submit]'); busy(btn, true, 'Publishing…');
  try {
    const f = picked, nv = S.newVersionOf && DB.docs.find(d => d.id === S.newVersionOf);
    if (nv) {
      if (nv.storage_path) must(await sb.from('document_versions').insert({ document_id: nv.id, version: nv.version, storage_path: nv.storage_path, file_name: nv.file_name, issued_on: nv.issued_on }));
      const path = `${S.client}/${nv.id}/v${Date.now()}-${safeName(f.name)}`; await putFile(path, f);
      must(await sb.from('documents').update({ storage_path: path, file_name: safeName(f.name), file_type: extOf(f.name), size_kb: Math.max(1, Math.round(f.size / 1024)), version: $('#u-ver').value.trim() || nv.version, issued_on: $('#u-iss').value || iso(todayD()), review_on: $('#u-rev').value || null, kind: nv.kind === 'draft' ? 'document' : nv.kind }).eq('id', nv.id));
      if ($('#u-notify').checked) notify('document', nv.id); log(`${meName()} published ${nv.title} v${$('#u-ver').value}`);
    } else {
      const t = $('#u-title').value.trim(); if (!t) throw new Error('Give the document a title');
      const id = uid(), path = `${S.client}/${id}/${safeName(f.name)}`; await putFile(path, f);
      const cat = $('#u-cat').value;
      must(await sb.from('documents').insert({ id, client_id: S.client, site_id: siteVal('u-site'), folder_id: cat, sub_group: SECTION_SETS[cat] ? ($('#u-sub').value || null) : null, title: t, ref: $('#u-ref').value.trim() || null, version: $('#u-ver').value.trim() || '1.0', summary: $('#u-sum').value.trim() || null, issued_on: $('#u-iss').value || iso(todayD()), review_on: $('#u-kind').value === 'log' ? null : ($('#u-rev').value || null), kind: $('#u-kind').value, storage_path: path, file_name: safeName(f.name), file_type: extOf(f.name), size_kb: Math.max(1, Math.round(f.size / 1024)), source: 'adviser', uploaded_by: S.me.id }));
      if ($('#u-notify').checked && $('#u-kind').value !== 'draft') notify('document', id); log(`${meName()} published ${t}`);
    }
    toast('Published'); resetUpload(); await reload();
  } catch (x) { fail(x, 'Publishing failed'); } finally { busy(btn, false); }
}
function editDocDialog(d) {
  dialog('Edit document details', `<label for="ed-t">Title</label><input id="ed-t" value="${esc(d.title)}"><label for="ed-f">Folder</label><select id="ed-f">${folderOpts(d.folder_id)}</select><div id="ed-subw"><label for="ed-sub">Section</label><select id="ed-sub">${sectionOpts(d.folder_id, d.sub_group || undefined)}</select></div>${siteSelect('ed-site', d.site_id)}<div class="two"><div><label for="ed-ref">Reference</label><input id="ed-ref" value="${esc(d.ref || '')}"></div><div><label for="ed-ver">Version</label><input id="ed-ver" value="${esc(d.version || '')}"></div></div><div class="two"><div><label for="ed-iss">Issued</label><input id="ed-iss" type="date" value="${d.issued_on || ''}"></div><div><label for="ed-rev">Review by</label><input id="ed-rev" type="date" value="${d.review_on || ''}"></div></div><label for="ed-kind">Type</label><select id="ed-kind">${[['document', 'Document'], ['log', 'Live record or log'], ['draft', 'Draft for approval']].map(([v, l]) => `<option value="${v}" ${d.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select><label for="ed-sum">What it covers</label><input id="ed-sum" value="${esc(d.summary || '')}">`, 'Save', async () => {
    must(await sb.from('documents').update({ title: $('#ed-t').value.trim() || d.title, folder_id: $('#ed-f').value, sub_group: SECTION_SETS[$('#ed-f').value] ? ($('#ed-sub').value || null) : null, site_id: siteVal('ed-site'), ref: $('#ed-ref').value.trim() || null, version: $('#ed-ver').value.trim() || null, issued_on: $('#ed-iss').value || null, review_on: $('#ed-rev').value || null, kind: $('#ed-kind').value, summary: $('#ed-sum').value.trim() || null }).eq('id', d.id));
    toast('Saved'); await reload();
  });
  const ew = () => { const f = $('#ed-f').value, w = $('#ed-subw'); w.classList.toggle('hide', !SECTION_SETS[f]); if (SECTION_SETS[f] && w.dataset.f !== f) { $('#ed-sub').innerHTML = sectionOpts(f, f === d.folder_id ? d.sub_group : undefined); w.dataset.f = f; } };
  $('#ed-subw').dataset.f = d.folder_id; ew(); $('#ed-f').onchange = ew;
}

// ---------- visits ----------
const pad = n => String(n).padStart(2, '0');
const localDT = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localT = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function visitDialog(v) {
  const st = v ? new Date(v.starts_at) : (() => { const d = addD(14); d.setHours(9, 30); return d; })(), en = v ? new Date(v.ends_at) : (() => { const d = new Date(st); d.setHours(12, 30); return d; })();
  const ag = (v?.agenda || []).map(a => a.who ? `${a.item} | ${a.who}` : a.item).join('\n');
  dialog(v ? 'Edit visit' : 'Schedule a visit', `<label for="sv-type">Visit type</label><input id="sv-type" value="${esc(v?.visit_type || 'Safety MOT')}">${siteSelect('sv-site', v?.site_id ?? defSite())}<div class="two"><div><label for="sv-date">Date</label><input id="sv-date" type="date" value="${localDT(st)}"></div><div><label for="sv-loc">Location</label><input id="sv-loc" value="${esc(v?.location || (ALLSITES.find(x => x.id === (v?.site_id ?? defSite()))?.address) || client()?.address || '')}"><label class="chk hide" id="sv-saveaddr-w" style="font-size:14px"><input type="checkbox" id="sv-saveaddr" checked> <span id="sv-saveaddr-t">Save as this site's address</span></label></div></div><div class="two"><div><label for="sv-st">Start</label><input id="sv-st" type="time" value="${localT(st)}"></div><div><label for="sv-en">Finish</label><input id="sv-en" type="time" value="${localT(en)}"></div></div><label for="sv-ag">Agenda: one item per line. Add who should join after a | sign.</label><textarea id="sv-ag" placeholder="Workshop and yard walk-round | Bodyshop manager">${esc(ag)}</textarea><label class="chk"><input type="checkbox" id="sv-inv" checked> Email a calendar invite (you always get a copy)</label><div id="sv-who"></div>${v ? '<label class="chk"><input type="checkbox" id="sv-cancel"> Cancel this visit</label>' : ''}`, v ? 'Save' : 'Save and send invite', async () => {
    if (v && $('#sv-cancel')?.checked) { must(await sb.from('visits').update({ status: 'cancelled' }).eq('id', v.id)); notify('visit_cancel', v.id); toast('Visit cancelled. Everyone has been told'); return reload(); }
    const dt = $('#sv-date').value; if (!dt) throw new Error('Choose a date');
    const [y, m, d] = dt.split('-').map(Number), [sh, sm] = ($('#sv-st').value || '09:30').split(':').map(Number), [eh, em] = ($('#sv-en').value || '12:30').split(':').map(Number);
    const tErr = visitTimeErr(); if (tErr) { visitTimeShow(); throw new Error(tErr); }
    const row = { client_id: S.client, site_id: siteVal('sv-site'), visit_type: $('#sv-type').value.trim() || 'Visit', starts_at: new Date(y, m - 1, d, sh, sm).toISOString(), ends_at: new Date(y, m - 1, d, eh, em).toISOString(), location: $('#sv-loc').value.trim() || null, agenda: $('#sv-ag').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [item, who] = l.split('|').map(s => s.trim()); return who ? { item, who } : { item }; }) };
    if ($('#inv-e') && $('#inv-e').value.trim()) { if (!okEmail($('#inv-e').value)) throw new Error('Check the email address under Add someone, or clear it'); $('#inv-add').click(); }
    const inv = invPicked(); if ($('#sv-inv').checked && !inv.length) throw new Error('Tick at least one person to invite, or untick the calendar invite');
    row.invitees = inv; await invSaveContacts(row.site_id);
    if (row.site_id && $('#sv-saveaddr')?.checked && !$('#sv-saveaddr-w').classList.contains('hide') && row.location) { must(await sb.from('sites').update({ address: row.location }).eq('id', row.site_id).select()); const st = ALLSITES.find(x => x.id === row.site_id); if (st) st.address = row.location; }
    const saved = v ? must(await sb.from('visits').update(row).eq('id', v.id).select().single()) : must(await sb.from('visits').insert(row).select().single());
    if ($('#sv-inv').checked) notify(v && v.status !== 'cancelled' ? 'visit_update' : 'visit', saved.id); log(`${meName()} ${v ? 'updated' : 'scheduled'} ${row.visit_type} for ${fmt(new Date(row.starts_at))}`);
    toast($('#sv-inv').checked ? 'Saved. Calendar invites sent' : 'Saved'); await reload();
  });
  $('#sv-en')?.insertAdjacentHTML('afterend', '<p class="field-err hide" id="sv-en-err" role="alert"></p>');
  ['#sv-st', '#sv-en'].forEach(k => $(k)?.addEventListener('change', visitTimeShow));
}
// finish must be after start, on the same day (no overnight visits)
function visitTimeErr() {
  const st = $('#sv-st')?.value, en = $('#sv-en')?.value; if (!st || !en) return st || en ? 'Add both a start and a finish time' : '';
  const [sh, sm] = st.split(':').map(Number), [eh, em] = en.split(':').map(Number), a = sh * 60 + sm, b = eh * 60 + em;
  if (b > a) return '';
  const fix = eh < 12 && (eh + 12) * 60 + em > a ? `${String(eh + 12).padStart(2, '0')}:${String(em).padStart(2, '0')}` : '';
  return (b === a ? 'The finish time is the same as the start.' : 'The finish time is before the start.') + (fix ? ` Did you mean ${fix}?` : ' Visits must finish on the same day.');
}
function visitTimeShow() {
  const e = $('#sv-en-err'), msg = visitTimeErr(); if (!e) return;
  e.textContent = msg; e.classList.toggle('hide', !msg); $('#sv-en')?.setAttribute('aria-invalid', msg ? 'true' : 'false');
}
// ---- who gets the visit invite: the client's portal users for that site, the site's saved contacts, and anyone you add ----
let INV = null;
const invKey = e => String(e || '').trim().toLowerCase();
const okEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
function invInit(v) {
  INV = { added: [], ticks: null };
  if (v && Array.isArray(v.invitees)) INV.ticks = new Set(v.invitees.map(x => invKey(x.email)));
  if (v && Array.isArray(v.invitees)) v.invitees.forEach(x => INV.added.push({ name: x.name || '', email: x.email, save: false, kept: true }));
  invRender(); const ss = $('#sv-site'); if (ss) ss.addEventListener('change', () => { INV.ticks = INV.ticks || invCurrentTicks(); invRender(); });
  const cb = $('#sv-inv'); if (cb) cb.addEventListener('change', () => $('#sv-who').classList.toggle('hide', !cb.checked));
}
function invCurrentTicks() { return new Set([...document.querySelectorAll('[data-vinv]')].filter(c => c.checked).map(c => c.dataset.vinv)); }
function invPeople(site) {
  const out = [], seen = new Set(), push = (name, email, tag) => { const k = invKey(email); if (!okEmail(email) || seen.has(k)) return; seen.add(k); out.push({ name, email: String(email).trim(), tag }); };
  (DB.people || []).filter(p => p.role !== 'adviser' && p.email).filter(p => !site || !(p.site_ids || []).length || (p.site_ids || []).includes(site))
    .forEach(p => push(p.full_name || p.email, p.email, 'Portal user'));
  ALLSITES.filter(s => s.client_id === S.client && (!site || s.id === site)).forEach(s => (s.contacts || []).forEach(c => push(c.name || c.email, c.email, `${s.name} contact`)));
  INV.added.forEach(a => push(a.name || a.email, a.email, a.save ? 'Added, saved to site' : 'Added for this visit'));
  return out;
}
function invRender() {
  const box = $('#sv-who'); if (!box) return;
  const site = siteVal('sv-site'), sname = site ? (ALLSITES.find(s => s.id === site)?.name || 'this site') : null;
  const list = invPeople(site), keep = INV.ticks;
  box.innerHTML = `<div class="inv-box"><b>Who gets the invite</b>${list.length ? list.map(p => { const k = invKey(p.email), siteC = /contact$/.test(p.tag); return `<label class="chk inv-row"><input type="checkbox" data-vinv="${esc(k)}" data-name="${esc(p.name)}" data-email="${esc(p.email)}" ${!keep || keep.has(k) ? 'checked' : ''}> <span><b>${esc(p.name)}</b> <span class="muted">${esc(p.email)} · ${esc(p.tag)}</span></span>${siteC ? `<button type="button" class="inv-del" data-invdel="${esc(k)}" aria-label="Remove ${esc(p.email)} from the saved contacts">Remove</button>` : ''}</label>`; }).join('') : '<p class="muted">Nobody yet. Add someone below.</p>'}
    <div class="inv-add"><label for="inv-n">Add someone</label><div class="two"><input id="inv-n" placeholder="Name" autocomplete="off"><input id="inv-e" type="email" placeholder="Email address" autocomplete="off" inputmode="email"></div>
    ${sname ? `<label class="chk"><input type="checkbox" id="inv-save" checked> Save them as a ${esc(sname)} contact for future visits</label>` : '<p class="muted" style="font-size:13px">Choose a site above to save people as contacts for that site.</p>'}
    <button type="button" class="btn" id="inv-add">Add</button></div></div>`;
  $('#inv-add').onclick = () => {
    const name = $('#inv-n').value.trim(), email = $('#inv-e').value.trim();
    if (!okEmail(email)) return toast('Type a full email address');
    INV.ticks = invCurrentTicks(); INV.ticks.add(invKey(email));
    INV.added = INV.added.filter(a => invKey(a.email) !== invKey(email)); INV.added.push({ name, email, save: !!($('#inv-save')?.checked) });
    invRender(); $('#inv-n').focus();
  };
  $('#inv-e').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#inv-add').click(); } };
  box.querySelectorAll('[data-invdel]').forEach(b => b.onclick = async e => {
    e.preventDefault(); const k = b.dataset.invdel;
    for (const s of ALLSITES.filter(s => s.client_id === S.client && (s.contacts || []).some(c => invKey(c.email) === k))) {
      const contacts = (s.contacts || []).filter(c => invKey(c.email) !== k);
      const { error } = await sb.from('sites').update({ contacts }).eq('id', s.id); if (error) return fail(error, "Couldn't remove them");
      s.contacts = contacts;
    }
    INV.ticks = invCurrentTicks(); toast('Removed from the saved contacts'); invRender();
  });
}
function invPicked() { return [...document.querySelectorAll('[data-vinv]')].filter(c => c.checked).map(c => ({ name: c.dataset.name, email: c.dataset.email })); }
async function invSaveContacts(site) {
  if (!site || !INV) return; const s = ALLSITES.find(x => x.id === site); if (!s) return;
  const add = INV.added.filter(a => a.save && !a.kept && !(s.contacts || []).some(c => invKey(c.email) === invKey(a.email)));
  if (!add.length) return;
  const contacts = [...(s.contacts || []), ...add.map(a => ({ name: a.name || null, email: a.email }))];
  must(await sb.from('sites').update({ contacts }).eq('id', site).select());
  s.contacts = contacts; add.forEach(a => a.kept = true);
}
function addrInit() {
  const loc = $('#sv-loc'), ss = $('#sv-site'), w = $('#sv-saveaddr-w'); if (!loc) return;
  const siteAddr = () => { const id = siteVal('sv-site'); return id ? (ALLSITES.find(x => x.id === id)?.address || '') : ''; };
  const chk = () => { const id = siteVal('sv-site'); const nm = id ? ALLSITES.find(x => x.id === id)?.name : ''; const differs = id && loc.value.trim() && loc.value.trim() !== siteAddr().trim();
    w.classList.toggle('hide', !differs); if (nm) $('#sv-saveaddr-t').textContent = `Save as the ${nm} address for future visits`; };
  let auto = loc.value;
  if (ss) ss.addEventListener('change', () => { if (!loc.value.trim() || loc.value === auto) { loc.value = siteAddr() || client()?.address || ''; auto = loc.value; } chk(); });
  loc.addEventListener('input', chk); chk();
}
{ const _vd = visitDialog; visitDialog = function (v) { _vd(v); try { invInit(v); addrInit(); } catch (e) { console.error(e); } }; }

function writeUpDialog(v) {
  const docs = mine().filter(d => d.folder_id === 'hse' || /visit/i.test(d.title));
  dialog('Write up the visit', `<p class="muted" style="margin:0">${esc(v.visit_type)}, ${dlong(v.starts_at)}</p><label for="wu-did">What we did: one item per line</label><textarea id="wu-did">${esc((v.did || []).join('\n'))}</textarea><label for="wu-rep">Visit report</label><select id="wu-rep"><option value="">None</option>${docs.map(d => `<option value="${d.id}" ${v.report_document_id === d.id ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}</select><p class="sample">Add actions agreed at this visit in the Action tracker and link them to this visit.</p>`, 'Save and mark done', async () => {
    must(await sb.from('visits').update({ did: $('#wu-did').value.split('\n').map(s => s.trim()).filter(Boolean), report_document_id: $('#wu-rep').value || null, status: 'done' }).eq('id', v.id));
    log(`${meName()} wrote up the ${v.visit_type}`); toast('Visit written up'); await reload();
  });
}

// ---------- adviser pages ----------
function renderAdmin(v) {
  const B = $('#tl-btns'), Y = $('#tl-body');
  if (v === 'clients') {
    $('#tl-crumb').textContent = 'Clients and sites'; $('#tl-title').textContent = 'Clients and sites'; $('#tl-desc').textContent = 'Each client gets their own private health and safety file. Give each one a short sign-in link name, a logo and their sites.';
    B.innerHTML = '<button class="btn pri" id="cl-add">Add a client</button>';
    Y.innerHTML = `<div class="adm-grid">${CLIENTS.map(c => { const ss = ALLSITES.filter(s => s.client_id === c.id); return `<div class="cl-card">${c.logo_path ? `<img src="${esc(logoUrl(c.logo_path))}" alt="">` : ''}<b style="font-size:17px">${esc(c.name)}</b><span class="muted" style="font-size:14px">${esc(c.address || '')}</span><span style="font-size:14px">Sites: ${ss.map(s => esc(s.name)).join(', ') || 'none'}</span>${c.slug ? `<span style="font-size:13px" class="muted">Sign-in link: ${esc(location.origin + location.pathname)}?c=${esc(c.slug)}</span>` : ''}<div class="calbtns"><button class="btn" data-cledit="${c.id}">Edit</button><button class="btn" data-clopen="${c.id}">Open</button></div></div>`; }).join('') || '<div class="empty-big"><b>No clients yet</b>Add your first client to get started.</div>'}</div>`;
    $('#cl-add').onclick = () => clientDialog();
  }
  if (v === 'people') {
    const cl = client();
    $('#tl-crumb').textContent = 'Users and access'; $('#tl-title').textContent = `Users: ${cl?.name || ''}`; $('#tl-desc').textContent = isAdv() ? 'Invite people at this client and choose what they can do. Everyone sets up an authenticator app the first time they sign in.' : 'Invite your people, choose what they can see, and give new starters their documents to read and sign and their training. Everyone sets up an authenticator app the first time they sign in.';
    B.innerHTML = cl ? '<button class="btn pri" id="pu-add">Invite a user or new starter</button>' : '';
    Y.innerHTML = cl ? `<div class="scroll"><table class="tbl"><tr><th>Name</th><th>Email</th><th>Access</th><th>Sites</th><th>App set up</th><th></th></tr>${DB.people.map(u => `<tr><td><b>${esc(u.full_name || '')}</b><br><small class="muted">${esc(u.job_title || '')}</small></td><td>${esc(u.email)}</td><td>${{ admin: 'Level 3', download: 'Level 2', view: 'View only', level1: 'Level 1' }[u.access]}${u.access_expires ? `<br><small class="muted">Until ${fmtS(u.access_expires)}</small>` : ''}</td><td>${u.site_ids?.length ? u.site_ids.map(siteName).join(', ') : 'All'}</td><td id="mfa-${u.id}">…</td><td><button class="btn" data-puedit="${u.id}">Manage</button></td></tr>`).join('')}</table></div>${DB.people.length ? '' : '<div class="empty-big" style="margin-top:12px"><b>No users yet</b>Invite the director first and give them Level 3.</div>'}<h3 style="margin:22px 0 6px">What each level can do</h3><p class="muted" style="margin:0"><b>Level 3, directors:</b> everything, including the contract, managing users and giving new starters their documents and training. <b>Level 2, supervisors and managers:</b> all the tools: inspections, actions, accidents, toolbox talks and who has completed training. <b>Level 1, staff and volunteers:</b> the documents chosen for them, hazard reports, emergency information, training and their own to-do list.</p>` : '<div class="empty-big"><b>Choose a client first</b></div>';
    if (cl) { $('#pu-add').onclick = async () => { await warmCourses(); userDialog(); }; if (DB.people.length) sb.functions.invoke('admin-users', { body: { action: 'list_factors', user_ids: DB.people.map(p => p.id) } }).then(({ data }) => { for (const [id, ok] of Object.entries(data?.factors || {})) { const c = $('#mfa-' + id); if (c) c.innerHTML = ok ? '<span class="st ok">Yes</span>' : '<span class="st soon">Not yet</span>'; } }); }
  }
  if (v === 'settings') {
    $('#tl-crumb').textContent = 'Settings'; $('#tl-title').textContent = 'Your details'; $('#tl-desc').textContent = 'Shown to clients across the portal and used for emails.';
    Y.innerHTML = `<div class="card" style="max-width:560px"><label for="st-n">Your name</label><input id="st-n" value="${esc(SET.adviser_name || '')}"><label for="st-e">Email for requests and alerts</label><input id="st-e" type="email" value="${esc(SET.adviser_email || '')}"><label for="st-p">Phone</label><input id="st-p" value="${esc(SET.adviser_phone || '')}"><label for="st-u">Portal web address</label><input id="st-u" value="${esc(SET.portal_url || '')}"><button class="btn pri" id="st-save" style="margin-top:14px">Save</button></div>`;
    $('#st-save').onclick = async () => { try { must(await sb.from('settings').update({ adviser_name: $('#st-n').value.trim(), adviser_email: $('#st-e').value.trim(), adviser_phone: $('#st-p').value.trim(), portal_url: $('#st-u').value.trim() }).eq('id', 1)); const st = await sb.from('settings').select('*').eq('id', 1).single(); SET = st.data; toast('Saved'); render(); } catch (e) { fail(e); } };
  }
}

function clientDialog(c = {}) {
  const ss = ALLSITES.filter(s => s.client_id === c.id);
  dialog(c.id ? 'Edit client' : 'Add a client', `<label for="cd-n">Business name</label><input id="cd-n" value="${esc(c.name || '')}"><label for="cd-a">Main address</label><input id="cd-a" value="${esc(c.address || '')}"><div class="two"><div><label for="cd-s">Sign-in link name</label><input id="cd-s" value="${esc(c.slug || '')}" placeholder="e.g. 1st-choice"></div><div><label for="cd-p">Reference prefix</label><input id="cd-p" value="${esc(c.ref_prefix || '')}" placeholder="e.g. 1CAR"></div></div><label for="cd-sec">Type of work (sets the HSE news they see)</label><select id="cd-sec">${(typeof SECTOR_OPTS !== 'undefined' ? SECTOR_OPTS : [['general', 'General']]).map(([v, l]) => `<option value="${v}" ${(c.sector || 'general') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><label for="cd-rem">Reminder emails to this client</label><select id="cd-rem">${[['off', 'Off'], ['weekly', 'Weekly, on Monday mornings'], ['monthly', 'Monthly, on the 1st']].map(([v, l]) => `<option value="${v}" ${(c.reminder_frequency || (c.reminders ? 'weekly' : 'off')) === v ? 'selected' : ''}>${l}</option>`).join('')}</select><p class="muted" style="font-size:13px;margin:4px 0 10px">One summary of what is overdue or coming up: reviews, checks, training and actions. Responsible people also get their own actions.</p><label for="cd-c">Brand colour</label><input id="cd-c" type="color" value="${esc(c.brand_colour || '#1C3D7A')}" style="height:44px;padding:4px"><label for="cd-l">Logo (PNG or JPG)</label><input id="cd-l" type="file" accept="image/png,image/jpeg,image/webp"><label for="cd-sites">Sites: one per line. Name | short code | address (the address fills in visit invites for that site)</label><textarea id="cd-sites" rows="4" placeholder="Cardiff | CF | Unit 2 Penarth Road, Cardiff CF11 8TW\nYeovil | YV | 5 Lynx Trading Estate, Yeovil BA20 2HP">${esc(ss.map(s => [s.name, s.ref_code || '', s.address || ''].join(' | ').replace(/( \| )+$/, '')).join('\n'))}</textarea><label>Folders this client uses</label><div class="fold-ticks">${(typeof ALL_FOLDERS !== 'undefined' && ALL_FOLDERS.length ? ALL_FOLDERS : FOLDERS).filter(f => !['pol', 'up'].includes(f.id)).map(f => `<label class="chk"><input type="checkbox" data-fold="${f.id}" ${(c.hidden_folders || (c.id ? [] : ['havs'])).includes(f.id) ? '' : 'checked'}> ${esc(f.name)}</label>`).join('')}</div><label>Level 1 access can see</label><p class="muted" style="font-size:13px;margin:0 0 6px">For people such as volunteers. They also get emergency information and can report hazards and accidents.</p><div class="fold-ticks">${(typeof ALL_FOLDERS !== 'undefined' && ALL_FOLDERS.length ? ALL_FOLDERS : FOLDERS).filter(f => f.id !== 'up').map(f => `<label class="chk"><input type="checkbox" data-l1="${f.id}" ${(c.level1_folders || []).includes(f.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div><label>Level 2 can't see</label><p class="muted" style="font-size:13px;margin:0 0 6px">Supervisors and managers see everything else. Health surveillance holds staff medical information, so it's restricted by default.</p><div class="fold-ticks">${(typeof ALL_FOLDERS !== 'undefined' && ALL_FOLDERS.length ? ALL_FOLDERS : FOLDERS).filter(f => f.id !== 'up').map(f => `<label class="chk"><input type="checkbox" data-l2="${f.id}" ${(c.level2_hidden || ['hs']).includes(f.id) ? 'checked' : ''}> ${esc(f.name)}</label>`).join('')}</div>`, 'Save', async () => {
    const n = $('#cd-n').value.trim(); if (!n) throw new Error('Enter the business name');
    const slug = $('#cd-s').value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || null;
    const row = { name: n, address: $('#cd-a').value.trim() || null, slug, ref_prefix: $('#cd-p').value.trim().toUpperCase() || null, brand_colour: $('#cd-c').value, reminders: $('#cd-rem').value !== 'off', reminder_frequency: $('#cd-rem').value, sector: $('#cd-sec').value || 'general', hidden_folders: $$('[data-fold]').filter(x => !x.checked).map(x => x.dataset.fold), level1_folders: $$('[data-l1]').filter(x => x.checked).map(x => x.dataset.l1), level2_hidden: $$('[data-l2]').filter(x => x.checked).map(x => x.dataset.l2) };
    const saved = c.id ? must(await sb.from('clients').update(row).eq('id', c.id).select().single()) : must(await sb.from('clients').insert(row).select().single());
    const lf = $('#cd-l').files[0];
    if (lf) { const p = `${saved.id}/logo-${Date.now()}.${extOf(lf.name)}`; const { error } = await sb.storage.from('logos').upload(p, lf, { upsert: true, contentType: lf.type }); if (error) throw error; must(await sb.from('clients').update({ logo_path: p }).eq('id', saved.id)); }
    const lines = $('#cd-sites').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [name, code, ...addr] = l.split('|').map(s => s.trim()); const a = addr.join(', ').trim(); return { name, ref_code: code ? code.toUpperCase() : null, ...(a ? { address: a } : {}) }; });
    for (const l of lines) { const ex = ss.find(s => s.name.toLowerCase() === l.name.toLowerCase()); if (ex) await sb.from('sites').update({ ref_code: l.ref_code, ...(l.address ? { address: l.address } : {}) }).eq('id', ex.id); else must(await sb.from('sites').insert({ client_id: saved.id, ...l })); }
    for (const s of ss) if (!lines.some(l => l.name.toLowerCase() === s.name.toLowerCase())) await sb.from('sites').delete().eq('id', s.id);
    let std = '';
    if (!c.id && typeof addStandardTo === 'function') { try { if (!STD.length) await loadStd(); if (STD.length) { const r = await addStandardTo([saved]); std = `. Standard H&S management system added (${plural(r.added, 'document')})`; } } catch (e) { console.warn('standard set', e); std = '. The standard H&S management system could not be added: use the button in their H&S management system folder'; } }
    if (!c.id && typeof coreCourseCodes === 'function') { try { const cc = await coreCourseCodes(); if (cc.length) { await addCoursesToClients(cc, [saved.id]); std += `. Core training courses switched on (${plural(cc.length, 'course')})`; } } catch (e) { console.warn('core courses', e); std += '. The core training courses could not be switched on: tick them in Training courses'; } }
    await loadBase(); if (!S.client) S.client = saved.id; fillClientSwitch(); toast('Saved' + std); render();
  });
}
function userDialog(u) {
  const ss = DB.sites.length ? ALLSITES.filter(s => s.client_id === S.client) : [];
  const sitesHtml = ss.length > 1 ? `<label>Sites they can see</label>${ss.map(s => `<label class="chk"><input type="checkbox" data-usite="${s.id}" ${!u || !u.site_ids?.length || u.site_ids.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}` : '';
  const access = `<label for="us-a">Access</label><select id="us-a">${[['admin', 'Level 3: directors. Everything, including the contract'], ['download', 'Level 2: supervisors and managers. Everything except the contract and restricted folders'], ['level1', 'Level 1: chosen folders only, can report hazards'], ...(u?.access === 'view' ? [['view', 'View only (old level)']] : [])].map(([v, l]) => `<option value="${v}" ${(u?.access || 'download') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><p class="muted" style="font-size:13px;margin:4px 0 0">Choose which folders Level 1 sees, and which Level 2 can\'t see, in Edit client.</p>`;
  const pickSites = () => { const all = $$('[data-usite]'); const on = all.filter(x => x.checked).map(x => x.dataset.usite); return !all.length || on.length === all.length ? null : on; };
  if (!u) return dialog('Invite a user', `<label for="us-n">Name</label><input id="us-n"><label for="us-j">Job title</label><input id="us-j" placeholder="e.g. Director"><label for="us-e">Email</label><input id="us-e" type="email">${access}${sitesHtml}<label for="us-x">Access ends (optional, e.g. for an insurer)</label><input id="us-x" type="date">${allocFields(null)}`, 'Send invite', async () => {
    const pick = allocPicked();
    const { data, err } = await callFn('admin-users', { action: 'invite', email: $('#us-e').value.trim(), full_name: $('#us-n').value.trim(), job_title: $('#us-j').value.trim(), client_id: S.client, access: $('#us-a').value, site_ids: pickSites(), access_expires: $('#us-x').value || null });
    if (err) throw new Error(err);
    if (typeof jrSave === 'function') { try { await jrSave($('#us-e').value.trim(), $('#us-n').value.trim(), $('#us-j').value.trim(), pickSites()); } catch (e) { console.error(e); } }
    if (data?.user_id && (pick.docs.length || pick.codes.length)) { try { await allocate(data.user_id, $('#us-n').value.trim() || $('#us-e').value.trim(), pick); } catch (e) { toast('Invited, but the to-do list could not be saved: ' + (e.message || e)); await reload(); return; } }
    toast(data?.emailed === false ? 'User added, but the invite email could not be sent. Use "Send password link" to try again.' : (pick.docs.length || pick.codes.length) ? 'Invite and to-do list sent' : 'Invite sent'); await reload();
  });
  dialog(`Manage ${u.full_name || u.email}`, `<label for="us-n">Name</label><input id="us-n" value="${esc(u.full_name || '')}"><label for="us-j">Job title</label><input id="us-j" value="${esc(u.job_title || '')}">${access}${sitesHtml}<label for="us-x">Access ends (optional)</label><input id="us-x" type="date" value="${u.access_expires || ''}"><div class="calbtns" style="margin-top:14px"><button class="btn" type="button" id="us-resend">Send password link</button><button class="btn" type="button" id="us-mfa">Reset authenticator app</button><button class="btn" type="button" id="us-al">Allocate training or documents</button><button class="btn" type="button" id="us-del">Remove user</button></div>`, 'Save', async () => {
    const { err } = await callFn('admin-users', { action: 'update', user_id: u.id, full_name: $('#us-n').value.trim(), job_title: $('#us-j').value.trim(), access: $('#us-a').value, site_ids: pickSites(), access_expires: $('#us-x').value || '' });
    if (err) throw new Error(err); toast('Saved'); await reload();
  });
  const act = async (action, msg) => { const { data, err } = await callFn('admin-users', { action, user_id: u.id }); if (err) return toast(err); toast(data?.emailed === false ? 'The email could not be sent. Please try again shortly.' : msg); close(); await reload(); };
  $('#us-resend').onclick = () => act('resend', 'Password link sent');
  $('#us-al').onclick = async () => { close(); await warmCourses(); allocDialog(u); };
  $('#us-mfa').onclick = () => act('reset_mfa', 'Reset. They will set up the app again next time they sign in');
  $('#us-del').onclick = () => { if ($('#us-del').dataset.sure) act('remove', 'User removed'); else { $('#us-del').dataset.sure = '1'; $('#us-del').textContent = 'Tap again to remove'; } };
}
