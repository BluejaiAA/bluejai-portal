// ===== Views: navigation, home, folders, search, document viewer, visits, requests, uploads =====
const TOOL_ICONS = { actions: 'act', signoff: 'sig', training: 'trn', dates: 'bell', accidents: 'acc', coshh: 'flask', contractors: 'hard', pack: 'pack' };

function siteButtons() {
  if (DB.sites.length < 2) return '';
  // more than three sites: a drop-down, so long names don't get squashed
  if (DB.sites.length > 3) return `<label class="vh" for="site-sel">Choose a site</label><select class="site-sel" id="site-sel" data-sitesel>${[['all', 'All sites'], ...DB.sites.map(s => [s.id, s.name])].map(([id, n]) => `<option value="${id}" ${S.site === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  return [...DB.sites.map(s => [s.id, s.name]), ['all', 'All sites']].map(([id, n]) => `<button data-site="${id}" aria-pressed="${S.site === id}">${esc(n)}</button>`).join('');
}
function folderLinks() {
  return FOLDERS.map(f => { const n = mine().filter(d => d.folder_id === f.id).length, st = catState(f.id);
    return `<a class="ni" href="#f-${f.id}" ${S.view === 'folder' && S.cat === f.id ? 'aria-current="page"' : ''}><span class="dot ${st}"></span>${esc(f.name)}<span class="c">${n}</span></a>`; }).join('');
}
function toolLinks() { return Object.entries(TOOLS).map(([k, t]) => `<a class="ni" href="#${k}" ${S.view === 'tool' && S.tool === k ? 'aria-current="page"' : ''}>${ic(TOOL_ICONS[k])}${t.n}</a>`).join(''); }
function adminLinks() { if (!isAdv() && canManage()) return `<h6>Your team</h6><a class="ni" href="#people" ${S.view === 'people' ? 'aria-current="page"' : ''}>${ic('users')}Users and access</a>`; return isAdv() ? `<h6>Adviser</h6><a class="ni" href="#clients" ${S.view === 'clients' ? 'aria-current="page"' : ''}>${ic('bld')}Clients and sites</a><a class="ni" href="#people" ${S.view === 'people' ? 'aria-current="page"' : ''}>${ic('users')}Users and access</a><a class="ni" href="#settings" ${S.view === 'settings' ? 'aria-current="page"' : ''}>${ic('cog')}Settings</a>` : ''; }

function renderNav() {
  const nn = needs().length, rq = rqN(), nv = nextVisit();
  const main = `<a class="ni" href="#home" ${S.view === 'home' ? 'aria-current="page"' : ''}>${ic('home')}Home</a>
   <a class="ni" href="#attention" ${S.view === 'attention' ? 'aria-current="page"' : ''}>${ic('att')}Needs attention<span class="c ${nn ? 'alert' : ''}">${nn}</span></a>
   <a class="ni" href="#requests" ${S.view === 'requests' ? 'aria-current="page"' : ''}>${ic('req')}${isAdv() ? 'Requests' : 'My requests'}<span class="c ${rq ? 'alert' : ''}">${rq || ''}</span></a>
   <a class="ni" href="#visits" ${S.view === 'visits' ? 'aria-current="page"' : ''}>${ic('cal')}Visits<span class="c">${nv ? fmt(new Date(nv.starts_at)).replace(/ \d{4}$/, '') : ''}</span></a>
   <a class="ni" href="#all" ${S.view === 'all' ? 'aria-current="page"' : ''}>${ic('all')}All documents<span class="c">${mine().length}</span></a>`;
  const help = `<div class="help"><b>Need help?</b>${esc(SET.adviser_name)} replies the same working day.<br><a href="mailto:${esc(SET.adviser_email)}" style="color:var(--ok);font-weight:700">${esc(SET.adviser_email)}</a><br><a class="tel" href="tel:${esc(SET.adviser_phone).replace(/\s/g, '')}">${esc(SET.adviser_phone)}</a></div>`;
  const sb2 = siteButtons();
  $('#snav').innerHTML = (sb2 ? `<div class="sites" role="group" aria-label="Choose a site">${sb2}</div>` : '') + main + `<h6>Tools</h6>${toolLinks()}<h6>Folders</h6>${folderLinks()}` + adminLinks() + (isAdv() ? '' : help);
  $('#fs-list').innerHTML = main + `<h6 class="sh6">Tools</h6>${toolLinks()}<h6 class="sh6">Folders</h6>${folderLinks()}` + adminLinks();
  $('#tb-n').textContent = nn || '';
  $$('.tabbar [data-tab]').forEach(t => { const on = (t.dataset.tab === S.view) || (t.dataset.tab === 'folders' && S.view === 'folder'); on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current'); });
}

function rowHTML(d, q) {
  const [k, l] = status(d);
  const sub = d.folder_id === 'up' ? `Uploaded by ${esc(personName(d.uploaded_by))} · ${fmt(new Date(d.created_at))}` : d.kind === 'log' ? `${esc(d.ref || '')} · Updated ${fmtS(d.issued_on)}` : `${esc(d.ref || '')}${d.version ? ' · v' + esc(d.version) : ''} · ${d.review_on ? 'Review by ' + fmtS(d.review_on) : 'Issued ' + fmtS(d.issued_on)}`;
  const tag = S.site === 'all' && DB.sites.length > 1 ? `<span class="stag" style="margin:0 6px 0 0">${esc(d.site_id ? siteName(d.site_id) : 'Both sites')}</span>` : '';
  const title = S.view === 'folder' && d.sub_group ? d.title.replace(/^(Arrangement|Procedure): /, '') : d.title;
  return `<div class="doc" role="button" tabindex="0" data-id="${d.id}"><span class="ft ${esc(d.file_type || '')}">${esc((d.file_type || 'doc').toUpperCase())}</span><span>${tag}<span class="d-t">${q ? hl(d.title, q) : esc(title)}</span><span class="d-m" style="display:block">${sub}${d.hidden ? ' · <b>Removed</b>' : ''}</span></span><span class="st ${k}">${l}</span><button class="dl" data-dl="${d.id}" aria-label="Download ${esc(d.title)}">${ic('dl', 18)}</button></div>`;
}
const personName = id => { if (!id) return 'client'; const p = DB.people.find(x => x.id === id); return p ? (p.full_name || p.email) : (id === S.me.id ? meName() : 'Amie'); };

function nextVisit() { const n = Date.now(); return DB.visits.filter(v => v.status === 'planned' && new Date(v.ends_at) >= n && siteOk(v)).sort((a, b) => a.starts_at < b.starts_at ? -1 : 1)[0]; }
function lastVisit() { return DB.visits.filter(v => v.status === 'done' && siteOk(v)).sort((a, b) => a.starts_at < b.starts_at ? 1 : -1)[0]; }

function render() {
  renderNav();
  const v = S.view, list = ['folder', 'all', 'attention', 'search'].includes(v), adm = ['clients', 'people', 'settings'].includes(v);
  $('#v-home').classList.toggle('hide', v !== 'home');
  $('#v-visits').classList.toggle('hide', v !== 'visits');
  $('#v-req').classList.toggle('hide', v !== 'requests');
  $('#v-tool').classList.toggle('hide', !(v === 'tool' || adm));
  $('#v-list').classList.toggle('hide', !list);
  if (v === 'home') renderHome(); else if (v === 'visits') renderVisits(); else if (v === 'requests') renderReqs();
  else if (v === 'tool') renderTool(); else if (adm) renderAdmin(v); else renderList();
  $('#foot-contact').innerHTML = `<a href="mailto:${esc(SET.adviser_email)}">${esc(SET.adviser_email)}</a> · <a class="tel" href="tel:${esc(SET.adviser_phone).replace(/\s/g, '')}">${esc(SET.adviser_phone)}</a> · <a href="https://www.bluejai.co.uk">bluejai.co.uk</a>`;
}

// ---------- home ----------
function ringSVG(p, sz = 56) { const r = 22, c = 2 * Math.PI * r; return `<svg width="${sz}" height="${sz}" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="${r}" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="6"/><circle cx="28" cy="28" r="${r}" fill="none" stroke="${p >= 85 ? '#8FB3E8' : p >= 70 ? '#ffd166' : '#ff8a8a'}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c * p / 100} ${c}" transform="rotate(-90 28 28)"/><text x="28" y="33" text-anchor="middle" fill="#fff" font-size="15" font-weight="800" font-family="Montserrat,sans-serif">${p}%</text></svg>`; }

function renderHome() {
  const cl = client(); if (!cl) { $('#v-home').innerHTML = '<div class="empty-big"><b>No client selected</b>Add a client under Clients and sites to get started.</div>'; return; }
  const ds = mine().filter(d => d.folder_id !== 'up'), sts = ds.map(status), cnt = k => sts.filter(s => s[0] === k).length;
  const hr = new Date().getHours(), part = hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening';
  $('#greet').textContent = `Good ${part}, ${(S.me.full_name || '').split(' ')[0] || 'there'}`;
  const nn = needs().length, ov = cnt('over'), so = cnt('soon');
  const sn = DB.sites.length > 1 ? (S.site === 'all' ? ' across all sites' : ' at ' + siteName(S.site)) : '';
  $('#greet-sub').textContent = nn ? `Everything for ${cl.name}${sn} in one place. ${ov ? ov + ' ' + (ov === 1 ? 'document is' : 'documents are') + ' overdue for review' : ''}${ov && so ? ' and ' : ''}${so ? so + ' ' + (so === 1 ? 'is' : 'are') + ' due in the next 60 days' : ''}.` : `Everything for ${cl.name}${sn} in one place.${ds.length ? ' All documents are up to date.' : ''}`;
  $('#att-btn').textContent = nn ? `See ${nn} ${nn === 1 ? 'item' : 'items'} to do` : 'Browse all documents';
  $('#cl-logo').innerHTML = cl.logo_path ? `<img src="${esc(logoUrl(cl.logo_path))}" alt="${esc(cl.name)}">` : `<b>${esc(cl.name)}</b>`;
  const sh = siteButtons(); $('#sites').innerHTML = sh; $('#sites').classList.toggle('hide', !sh);
  const sc = score();
  $('#figs').innerHTML = `<button class="ring" id="ring" aria-label="Compliance score ${sc.pct}%, see breakdown">${ringSVG(sc.pct)}<span><b>Compliance score</b>See breakdown</span></button><div><b>${ds.length}</b><span>Documents</span></div><div><b>${cnt('ok')}</b><span>Current</span></div><div class="w"><b>${so}</b><span>Due in 60 days</span></div><div class="r"><b>${ov}</b><span>Overdue</span></div>`;
  $('#shelf').innerHTML = FOLDERS.map(f => { const cd = mine().filter(d => d.folder_id === f.id), ss = cd.map(d => status(d)[0]), o = ss.filter(x => x === 'over').length, s2 = ss.filter(x => x === 'soon').length, st = o ? 'over' : s2 ? 'soon' : '';
    const nw = cd.filter(d => d.upload_status === 'new').length, ak = DB.asks.filter(a => a.status === 'open').length;
    const line = f.id === 'up' ? (ak ? `<em>${ak} requested</em>` : nw ? `${nw} with Amie` : 'Up to date') : !cd.length ? 'Empty' : o ? `<em>${o} overdue</em>` : s2 ? `<em>${s2} due soon</em>` : 'All current';
    return `<button class="fcard ${f.id === 'pol' ? 'key' : ''}" role="listitem" data-cat="${f.id}" aria-label="Open ${esc(f.name)}, ${cd.length} files"><span class="fic">${ic('fold')}</span><b>${esc(f.name)}</b><small><i class="${st}"></i>${cd.length} ${cd.length === 1 ? 'file' : 'files'} · ${line}</small></button>`; }).join('');
  $('#tgrid').innerHTML = Object.entries(TOOLS).map(([k, t]) => { const s = t.stat(); return `<a class="tl" href="#${k}"><span class="ti">${ic(TOOL_ICONS[k])}</span><span><b>${t.n}</b><small class="${s[1] || ''}">${s[0]}</small></span></a>`; }).join('');
  const nv = nextVisit();
  $('#nv-home').innerHTML = nv ? nextTop(nv) + `<p style="margin:0 0 12px;font-size:15px"><b>We'll cover:</b> ${(nv.agenda || []).slice(0, 3).map(a => esc(a.item)).join(' · ')}${(nv.agenda || []).length > 3 ? ' and more' : ''}</p><div class="calbtns"><a class="btn pri" href="#visits">See the full agenda</a></div>` : `<h3>Next visit</h3><p class="muted">No visit booked yet.${isAdv() ? '' : ` ${esc(SET.adviser_name)} will be in touch.`}</p>${isAdv() ? '<a class="btn" href="#visits">Schedule a visit</a>' : ''}`;
  const nd = needs(), ak2 = DB.asks.filter(a => a.status === 'open');
  const askHTML = ak2.map(a => `<a class="due" href="#f-up" style="color:inherit;text-decoration:none"><span class="dt">Send</span><span>${esc(a.title)}<br><small class="muted">${isAdv() ? 'Waiting for the client' : `${esc(SET.adviser_name)} has asked for this${a.due_on ? ' by ' + fmtS(a.due_on) : ''}`}</small></span></a>`).join('');
  const upNew = isAdv() ? mine().filter(d => d.upload_status === 'new').map(d => `<div class="due" role="button" tabindex="0" data-id="${d.id}"><span class="dt">New</span><span>${esc(d.title)}<br><small class="muted">Uploaded by the client: file it</small></span></div>`).join('') : '';
  $('#dues').innerHTML = upNew + askHTML + (nd.length ? nd.map(d => { const k = status(d)[0], n = d.review_on ? days(d.review_on) : 0; return `<div class="due" role="button" tabindex="0" data-id="${d.id}"><span class="dt ${k === 'over' ? 'over' : ''}">${k === 'draft' ? 'Draft' : k === 'over' ? Math.abs(n) + ' days late' : fmtS(d.review_on).replace(/ \d{4}$/, '')}</span><span>${esc(d.title)}<br><small class="muted">${k === 'draft' ? 'Waiting for approval' : k === 'over' ? 'Review overdue' : 'Review due soon'}</small></span></div>`; }).join('') : (askHTML || upNew ? '' : '<div class="sample">Nothing needs your attention. Everything is up to date.</div>'));
  $('#recent').innerHTML = [...ds].sort((a, b) => (a.updated_at || a.created_at) < (b.updated_at || b.created_at) ? 1 : -1).slice(0, 5).map(d => rowHTML(d)).join('') || '<div class="sample" style="padding:8px 4px">No documents yet.</div>';
  // side column
  $('#up-card').classList.toggle('hide', !isAdv());
  $('#adv-card').classList.toggle('hide', isAdv());
  $('#adv-card').innerHTML = `<div class="row0" style="display:flex;gap:12px;align-items:center;margin-bottom:12px"><span class="av" style="background:var(--navy);color:#fff;width:48px;height:48px;font-size:18px">${esc((SET.adviser_name || 'A')[0])}</span><div><b>${esc(SET.adviser_name)}</b><br><span class="muted" style="font-size:14px">Your health and safety adviser</span></div></div><p style="font-size:14px;margin:0 0 6px">Questions about a document, or need something updated?</p><p style="font-size:14px;margin:0 0 6px"><a href="mailto:${esc(SET.adviser_email)}" style="color:var(--ok);font-weight:600">${esc(SET.adviser_email)}</a><br><a class="tel" href="tel:${esc(SET.adviser_phone).replace(/\s/g, '')}">${esc(SET.adviser_phone)}</a></p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><a class="btn" href="tel:${esc(SET.adviser_phone).replace(/\s/g, '')}" style="text-decoration:none;color:inherit">${ic('phone', 18)}Call</a><button class="btn pri" id="ask">Send a request</button></div>`;
  const ask = $('#ask'); if (ask) ask.onclick = () => request();
  $('#users').innerHTML = DB.people.map(u => `<div class="usr"><span class="av">${esc((u.full_name || u.email || '?')[0])}</span><div>${esc(u.full_name || u.email)}<br><small>${esc(u.job_title || u.email)}</small></div><span class="tag">${{ admin: 'Level 3', download: 'Level 2', view: 'View only', level1: 'Level 1' }[u.access]}</span></div>`).join('') || '<div class="sample">No users yet.</div>';
  $('#add-user').classList.toggle('hide', !isAdv());
  $('#acts').innerHTML = DB.activity.slice(0, 6).map(a => `<div class="act">${esc(a.text)}<time>${ago(a.created_at)}</time></div>`).join('') || '<div class="sample">Nothing yet.</div>';
  if (isAdv()) renderUploadForm();
}

// ---------- lists ----------
const FD_EXTRA = {};
function renderList() {
  renderCU();
  const ds = mine(); let vis = ds, title = 'All documents', desc = 'Every document in your health and safety file, grouped by folder.', crumb = 'All documents';
  if (S.view === 'folder') { const f = folder(S.cat); vis = ds.filter(d => d.folder_id === S.cat); title = f.name; desc = f.description || ''; crumb = f.name; }
  if (S.view === 'attention') { vis = needs(); title = 'Needs attention'; desc = 'Documents overdue for review, due in the next 60 days, or waiting for approval.'; crumb = 'Needs attention'; }
  if (S.view === 'search') { vis = ds.filter(d => match(d, S.q)); title = `Results for “${S.q}”`; desc = `${vis.length} ${vis.length === 1 ? 'document' : 'documents'} found.`; crumb = 'Search'; }
  $('#crumbs').innerHTML = `<a href="#home">Home</a><span aria-hidden="true">›</span><span>${esc(crumb)}</span>`;
  $('#list-title').textContent = title; $('#list-desc').textContent = desc;
  const sc = k => vis.filter(d => status(d)[0] === k).length;
  const chips = [['all', 'All'], ['ok', 'Current'], ['soon', 'Due soon'], ['over', 'Overdue'], ['draft', 'Drafts'], ['new', 'With Amie']].filter(([k]) => k === 'all' || sc(k));
  if (!chips.some(c => c[0] === S.st)) S.st = 'all';
  $('#chips').innerHTML = chips.length > 2 ? chips.map(([k, l]) => `<button class="chip" data-st="${k}" aria-pressed="${S.st === k}">${l} · ${k === 'all' ? vis.length : sc(k)}</button>`).join('') : '';
  const v2 = vis.filter(d => S.st === 'all' || status(d)[0] === S.st);
  const groups = ['Policy', 'Arrangements', 'Procedures', 'Forms', 'Templates'], sub = S.view === 'folder' && v2.some(d => d.sub_group);
  $('#list').innerHTML = v2.length ? (sub ? [...groups, null].filter(g => v2.some(d => (d.sub_group || null) === g)).map(g => { const gg = v2.filter(d => (d.sub_group || null) === g); return `<div class="grp">${g === 'Policy' ? 'Policy and organisation' : g === 'Forms' ? 'H&S forms' : g === 'Templates' ? 'Risk assessment templates' : g || 'Other'}<span>${gg.length}</span></div>` + gg.map(d => rowHTML(d)).join(''); }).join('')
    : S.view !== 'folder' ? FOLDERS.filter(f => v2.some(d => d.folder_id === f.id)).map(f => { const g = v2.filter(d => d.folder_id === f.id); return `<div class="grp">${esc(f.name)}<span>${g.length}</span></div>` + g.map(d => rowHTML(d, S.view === 'search' ? S.q : '')).join(''); }).join('')
    : v2.map(d => rowHTML(d)).join('')) : `<div class="empty">${S.view === 'search' ? `Nothing found for “${esc(S.q)}”. Try a simpler word, such as fire, lift or water.` : S.view === 'folder' && isAdv() ? 'No documents here yet. Use “Add a document” above.' : 'No documents here yet.'}</div>`;
}

// ---------- client uploads folder ----------
let pendingAsk = null, cPicked = null;
function renderCU() {
  const on = S.view === 'folder' && S.cat === 'up'; $('#cu').classList.toggle('hide', !on); if (!on) return;
  const adm = isAdv();
  $('#asks-card').querySelector('h3').textContent = adm ? 'Documents you have asked for' : `${SET.adviser_name} has asked for`;
  $('#asks').innerHTML = (DB.asks.length ? DB.asks.map(a => `<div class="ask ${a.status === 'received' ? 'done' : ''}"><span><b>${esc(a.title)}</b><small>${esc(a.reason || '')}${a.status === 'open' && a.due_on ? ' Please send by ' + fmtS(a.due_on) + '.' : ''}</small></span>${a.status === 'received' ? '<span class="st ok">Received</span>' : adm ? `<button class="btn" data-askdel="${a.id}">Cancel</button>` : canContribute() ? `<button class="btn pri" data-ask="${a.id}">Upload</button>` : '<span class="st soon">Waiting</span>'}</div>`).join('') : '<div class="sample">Nothing requested right now.</div>')
    + (adm ? '<button class="btn wide" id="ask-add" style="margin-top:6px">Ask the client for a document</button>' : '');
  $('.cu-up').classList.toggle('hide', adm || !canContribute()); $('#cu').style.gridTemplateColumns = adm || !canContribute() ? 'minmax(0,1fr)' : '';
  if (adm) $('#ask-add').onclick = () => dialog('Ask for a document', `<label for="ak-t">What do you need?</label><input id="ak-t" placeholder="e.g. Employers' liability insurance certificate"><label for="ak-r">Why (optional)</label><input id="ak-r" placeholder="e.g. Your current certificate runs out soon"><label for="ak-d">Needed by</label><input id="ak-d" type="date" value="${iso(addD(14))}">`, 'Ask and email the client', async () => {
    const t = $('#ak-t').value.trim(); if (!t) throw new Error('Say what you need');
    const a = must(await sb.from('asks').insert({ client_id: S.client, title: t, reason: $('#ak-r').value.trim() || null, due_on: $('#ak-d').value || null }).select().single());
    notify('ask', a.id); log(`${meName()} asked for: ${t}`); toast('Added. The client has been emailed'); await reload();
  });
}
function cPick(f) {
  if (f.size > 50 * 1024 * 1024) { toast('That file is over 50 MB. Please send a smaller copy.'); return; }
  cPicked = f; $('#cdrop-t').textContent = `Selected: ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`; $('#cform').classList.remove('hide');
  if (f.type.startsWith('image/')) $('#c-what').value = 'Photo';
  if (pendingAsk) { const a = DB.asks.find(x => x.id === pendingAsk); if (a) $('#c-note').value = a.title; }
}
async function sendClientUpload(btn) {
  if (!cPicked) return; const f = cPicked, ask = pendingAsk && DB.asks.find(x => x.id === pendingAsk), id = uid();
  busy(btn, true, 'Sending…');
  try {
    const path = `${S.client}/${id}/${safeName(f.name)}`; await putFile(path, f);
    const t = ask ? ask.title : f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    must(await sb.from('documents').insert({ id, client_id: S.client, site_id: S.site === 'all' ? null : S.site, folder_id: 'up', title: t.charAt(0).toUpperCase() + t.slice(1), summary: $('#c-note').value.trim() || $('#c-what').value, storage_path: path, file_name: safeName(f.name), file_type: extOf(f.name), size_kb: Math.max(1, Math.round(f.size / 1024)), source: 'client', upload_status: 'new', uploaded_by: S.me.id, ask_id: ask?.id || null, kind: 'document', version: null, review_on: null }));
    if (ask) await sb.from('asks').update({ status: 'received', document_id: id }).eq('id', ask.id);
    notify('upload', id); log(`${meName()} uploaded ${t}`);
    pendingAsk = null; cPicked = null; $('#cform').reset(); $('#cform').classList.add('hide'); $('#cfile').value = '';
    $('#cdrop-t').innerHTML = 'Drag a file here or <label for="cfile">choose a file</label>. Photos from your phone work too.';
    toast(`Sent to ${SET.adviser_name}. She has been emailed.`); await reload();
  } catch (e) { fail(e, 'Upload failed'); } finally { busy(btn, false); }
}

// ---------- document viewer ----------
let pdfLib = null;
function loadPdf() { return pdfLib || (pdfLib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'; s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; ok(window.pdfjsLib); }; s.onerror = no; document.head.appendChild(s); })); }
async function renderFile(d, box, pc) {
  const ft = (d.file_type || '').toLowerCase();
  let url = d.blob;
  if (!url && d.storage_path) { try { url = await signedUrl(d.storage_path); } catch (e) { box.innerHTML = '<p class="pv-note">This file could not be opened.</p>'; return; } }
  if (!url) { box.innerHTML = '<div class="page" style="display:grid;place-items:center;text-align:center"><div><h4>No file attached yet</h4></div></div>'; pc.textContent = ''; return; }
  if (['jpg', 'png', 'gif', 'webp'].includes(ft)) { box.innerHTML = `<div class="page raw"><img src="${esc(url)}" alt="${esc(d.title)}"></div>`; pc.textContent = '1 page'; return; }
  if (ft === 'pdf') {
    box.innerHTML = '<p class="pv-note">Opening document…</p>';
    try { const lib = await loadPdf(); const doc = await lib.getDocument(url).promise; box.innerHTML = ''; pc.textContent = `${doc.numPages} ${doc.numPages === 1 ? 'page' : 'pages'}`;
      for (let i = 1; i <= Math.min(doc.numPages, 60); i++) { const p = await doc.getPage(i), v = p.getViewport({ scale: 1.6 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const w = document.createElement('div'); w.className = 'page raw'; w.appendChild(c); box.appendChild(w); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; } }
    catch (e) { box.innerHTML = '<p class="pv-note">This PDF could not be shown here. Download it to read it.</p>'; }
    return;
  }
  if (ft === 'docx' || ft === 'xlsx' || ft === 'xls' || ft === 'csv') {
    box.innerHTML = '<p class="pv-note">Opening document…</p>';
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('fetch ' + r.status);
      const buf = await r.arrayBuffer();
      if (ft === 'docx') await renderDocx(buf, box, pc); else await renderSheet(buf, box, pc);
      return;
    } catch (e) { console.warn('Preview failed', e); return noPreview(d, ft, box, pc, `This file couldn't be shown on screen. Download it to open it.`); }
  }
  noPreview(d, ft, box, pc, ft === 'doc' ? `Older Word files (.doc) can't be shown on screen. Download it to open it, or save it as .docx and upload a new version.` : `This type of file can't be shown on screen. Download it to open it.`);
}
function noPreview(d, ft, box, pc, msg) {
  box.innerHTML = `<div class="page" style="display:grid;align-content:center;justify-items:center;text-align:center;gap:10px"><div class="ft ${esc(ft)}" style="width:90px;height:110px;font-size:18px">${esc(ft.toUpperCase() || 'FILE')}</div><h4 style="margin:10px 0 0">${esc(d.title)}</h4><p style="color:#56607a">${esc(msg)}</p></div>`; pc.textContent = '';
}
// Word and Excel previews are drawn in the browser from the file itself: nothing is sent anywhere else.
let docxLib = null, xlsxLib = null;
const loadJs = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
function loadDocx() { return docxLib || (docxLib = loadZip().then(() => loadJs('vendor/docx-preview.min.js?v=28')).then(() => window.docx).catch(e => { docxLib = null; throw e; })); }
function loadXlsx() { return xlsxLib || (xlsxLib = loadJs('vendor/xlsx.full.min.js?v=28').then(() => window.XLSX).catch(e => { xlsxLib = null; throw e; })); }
function safeLinks(el) { el.querySelectorAll('a[href]').forEach(a => { if (!/^(https?:|mailto:|#)/i.test(a.getAttribute('href') || '')) a.removeAttribute('href'); else if (!a.getAttribute('href').startsWith('#')) { a.target = '_blank'; a.rel = 'noopener'; } }); }
async function renderDocx(buf, box, pc) {
  const lib = await loadDocx();
  const holder = document.createElement('div'); holder.className = 'docx-pv';
  await lib.renderAsync(buf, holder, null, { className: 'docx', inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: true, experimental: true, useBase64URL: true, renderHeaders: true, renderFooters: true });
  safeLinks(holder);
  box.innerHTML = ''; box.appendChild(holder);
  pc.textContent = ''; // page breaks on screen are approximate, so no page count
  // fit the pages to the panel, and follow the zoom buttons
  const fit = () => { const w = holder.querySelector('section.docx')?.offsetWidth || 0; if (!w) return; holder.style.zoom = ''; const room = Math.min(box.clientWidth - 24, parseFloat(getComputedStyle(box).getPropertyValue('--pw')) || 760); holder.style.zoom = Math.min(1.6, Math.max(0.3, room / w)); };
  box._fit = fit; fit();
}
async function renderSheet(buf, box, pc) {
  const X = await loadXlsx(), wb = X.read(buf, { type: 'array' });
  box.innerHTML = '';
  wb.SheetNames.forEach(name => {
    const pg = document.createElement('div'); pg.className = 'page raw xl-pv';
    pg.innerHTML = `<h5>${esc(name)}</h5>` + X.utils.sheet_to_html(wb.Sheets[name], { header: '', footer: '' });
    pg.querySelectorAll('table').forEach(t => t.removeAttribute('id'));
    safeLinks(pg); box.appendChild(pg);
  });
  const n = wb.SheetNames.length; pc.textContent = `${n} ${n === 1 ? 'sheet' : 'sheets'}`;
}

function openDoc(id) {
  const d = DB.docs.find(x => x.id === id); if (!d) return;
  const [k, l] = status(d), adm = isAdv(), up = d.folder_id === 'up';
  const vers = DB.versions.filter(v => v.document_id === d.id);
  const acks = DB.acks.filter(a => a.document_id === d.id).map(a => personName(a.user_id));
  const dr = $('#drawer'); dr.classList.remove('full');
  dr.innerHTML = `<section class="pv" aria-label="Document preview"><div class="pv-bar"><span class="nm">${esc(d.file_name || d.title)}</span><span class="pc" id="pc"></span><button id="zo" aria-label="Zoom out">−</button><button id="zi" aria-label="Zoom in">+</button><button id="fs">Full width</button><button id="pdl">Download</button><button class="x2" id="dx2" aria-label="Close">×</button></div><div class="pages" id="pages"></div></section>
  <section class="info"><button class="x" id="dx" aria-label="Close">×</button>
  <span class="st ${k}">${l}</span><h2 id="dr-t">${esc(d.title)}</h2><div class="sample">${esc(folder(d.folder_id).name)}${d.ref ? ' · ' + esc(d.ref) : ''}</div>
  ${d.summary ? `<p>${esc(d.summary)}</p>` : ''}
  <div class="meta">${up ? `<div><span>Uploaded by</span><b>${esc(personName(d.uploaded_by))}</b></div><div><span>Date</span><b>${fmt(new Date(d.created_at))}</b></div>` : `<div><span>Version</span><b>${esc(d.version || '–')}</b></div><div><span>Issued</span><b>${fmtS(d.issued_on) || '–'}</b></div><div><span>Review by</span><b>${d.review_on ? fmtS(d.review_on) : 'On change'}</b></div>`}<div><span>Format</span><b>${esc((d.file_type || '').toUpperCase())}${d.size_kb ? ', ' + d.size_kb + ' KB' : ''}</b></div>${DB.sites.length > 1 ? `<div><span>Site</span><b>${esc(d.site_id ? siteName(d.site_id) : 'All sites')}</b></div>` : ''}</div>
  <div class="acts" id="d-acts"></div>
  ${up ? '' : `<h3>Read and acknowledged by</h3><div class="ack">${acks.length ? acks.map(w => `<span class="tag">${esc(w)}</span>`).join('') : '<span class="sample">No one yet</span>'}</div>`}
  <div id="d-vers"></div></section>`;
  const A = $('#d-acts');
  A.innerHTML = `<button class="btn pri" id="d-dl">Download</button>` + (adm ? (up && d.upload_status === 'new' ? `<div style="flex-basis:100%"></div><label for="fileto" class="sample" style="flex-basis:100%">File it in</label><select id="fileto" style="flex:1;min-width:180px">${FOLDERS.filter(f => f.id !== 'up').map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select><button class="btn" id="d-file">File it</button>` : '') + (!up ? '<button class="btn" id="d-new">Upload new version</button><button class="btn" id="d-edit">Edit details</button>' : '') + `<button class="btn" id="d-del">${d.hidden ? 'Restore' : 'Archive or delete'}</button>` : (!up ? `${S.me && !DB.acks.some(a => a.document_id === d.id && a.user_id === S.me.id) ? '<button class="btn" id="d-ack">Mark as read</button>' : ''}<button class="btn" id="d-req">Request a change</button>` : ''));
  $('#scrim').classList.remove('hide'); dr.classList.remove('hide'); $('#dx').focus(); dr.scrollTop = 0;
  const box = $('#pages'), pc = $('#pc'); renderFile(d, box, pc);
  let pw = 760; const zoom = n => { pw = Math.max(420, Math.min(1400, pw + n)); box.style.setProperty('--pw', pw + 'px'); if (box._fit) box._fit(); };
  $('#zo').onclick = () => zoom(-120); $('#zi').onclick = () => zoom(120);
  $('#fs').onclick = () => { const f = dr.classList.toggle('full'); $('#fs').textContent = f ? 'Show details' : 'Full width'; if (box._fit) setTimeout(box._fit, 50); };
  $('#pdl').onclick = $('#d-dl').onclick = () => download(d); $('#dx').onclick = $('#dx2').onclick = close;
  const on = (s, f) => { const e = $(s); if (e) e.onclick = f; };
  on('#d-ack', async () => { try { must(await sb.from('acknowledgements').insert({ document_id: d.id, user_id: S.me.id })); log(`${meName()} read ${d.title}`); toast('Marked as read'); await reload(); openDoc(d.id); } catch (e) { fail(e); } });
  on('#d-req', () => request(d.title, d.id));
  on('#d-file', async () => { const to = $('#fileto').value; try { must(await sb.from('documents').update({ folder_id: to, upload_status: 'filed', ref: d.ref || nextRef(to, d.site_id), version: d.version || '1.0' }).eq('id', d.id)); log(`${meName()} filed ${d.title} in ${folder(to).name}`); toast('Filed. The client can now find it in that folder'); close(); await reload(); } catch (e) { fail(e); } });
  on('#d-del', () => { if (d.hidden) return dialog('Restore this document?', `<p>${esc(d.title)} will be visible to the client again.</p>`, 'Restore', async () => { must(await sb.from('documents').update({ hidden: false }).eq('id', d.id)); log(`${meName()} restored ${d.title}`); toast('Restored'); await reload(); });
    dialog('Remove this document?', `<p><b>${esc(d.title)}</b></p>
      <label class="rm-opt"><input type="radio" name="rm" value="archive" checked><span><b>Archive it</b><small>Hidden from the client, but kept in your archive with its history. You can restore it at any time. Best for anything you might need to show an inspector or insurer later.</small></span></label>
      <label class="rm-opt"><input type="radio" name="rm" value="delete"><span><b>Delete it permanently</b><small>The file, every old version and its read and sign records are deleted. This can't be undone.</small></span></label>
      <label class="chk hide" id="rm-sure"><input type="checkbox" id="rm-ok"> I understand this can't be undone</label>`, 'Remove', async () => {
      const del = $$('[name=rm]').find(r => r.checked)?.value === 'delete';
      if (!del) { must(await sb.from('documents').update({ hidden: true }).eq('id', d.id)); log(`${meName()} archived ${d.title}`); toast('Archived. Only you can see it now'); return reload(); }
      if (!$('#rm-ok').checked) throw new Error('Tick the box to confirm the permanent delete');
      const { data: vrows } = await sb.from('document_versions').select('storage_path').eq('document_id', d.id);
      const vs = (vrows || []).map(v => v.storage_path);
      const files = [...new Set([d.storage_path, ...vs].filter(Boolean))];
      if (files.length) { const r = await sb.storage.from('documents').remove(files); if (r.error) throw r.error; }
      must(await sb.from('documents').delete().eq('id', d.id)); log(`${meName()} deleted ${d.title}`); toast('Deleted permanently'); close(); await reload();
    }, { noCancel: false });
    $('#g-ok').textContent = 'Archive';
    $$('[name=rm]').forEach(r => r.onchange = () => { const del = $$('[name=rm]').find(x => x.checked).value === 'delete'; $('#rm-sure').classList.toggle('hide', !del); $('#g-ok').textContent = del ? 'Delete permanently' : 'Archive'; $('#g-ok').classList.toggle('danger', del); });
  });
  on('#d-edit', () => editDocDialog(d));
  on('#d-new', () => { close(); S.newVersionOf = d.id; location.hash = 'home'; setTimeout(() => $('#file').click(), 200); toast(`Choose the new file for ${d.title}`); });
  if (adm && !up) sb.from('document_versions').select('*').eq('document_id', d.id).order('created_at', { ascending: false }).then(({ data }) => {
    if (data?.length) $('#d-vers').innerHTML = `<h3>Earlier versions</h3>${data.map(v => `<div class="ver"><span>v${esc(v.version || '')} · ${fmtS(v.issued_on)}</span>${v.storage_path ? `<a href="#" data-vp="${esc(v.storage_path)}" data-vn="${esc(v.file_name || 'file')}">Download</a>` : ''}</div>`).join('')}`;
    $$('#d-vers [data-vp]').forEach(a => a.onclick = async e => { e.preventDefault(); try { window.location.href = await signedUrl(a.dataset.vp, a.dataset.vn); } catch (x) { fail(x); } });
  });
}

// ---------- visits ----------
function nextTop(v) { const p = new Date(v.starts_at), n = Math.max(0, Math.round((new Date(p.getFullYear(), p.getMonth(), p.getDate()) - todayD()) / 864e5)); return `<div class="nv-top"><div class="dtile"><small>${p.toLocaleDateString('en-GB', { month: 'short' })}</small><b>${p.getDate()}</b><small>${p.toLocaleDateString('en-GB', { weekday: 'short' })}</small></div><div><h3>Next visit: ${esc(v.visit_type)}</h3><p>${dlong(v.starts_at)}, ${t12(v.starts_at)} to ${t12(v.ends_at)}</p><span class="cd">${n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : 'In ' + n + ' days'}</span></div></div>`; }
function calLinks(v) {
  const z = s => new Date(s).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const title = `${v.visit_type} with Bluejai Safety Solutions`, body = `Health and safety visit with ${SET.adviser_name}.\n\nAgenda:\n${(v.agenda || []).map((a, i) => `${i + 1}. ${a.item}`).join('\n')}`;
  const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${z(v.starts_at)}/${z(v.ends_at)}&details=${encodeURIComponent(body)}&location=${encodeURIComponent(v.location || '')}`;
  const o = `https://outlook.office.com/calendar/0/deeplink/compose?subject=${encodeURIComponent(title)}&startdt=${encodeURIComponent(new Date(v.starts_at).toISOString())}&enddt=${encodeURIComponent(new Date(v.ends_at).toISOString())}&body=${encodeURIComponent(body)}&location=${encodeURIComponent(v.location || '')}`;
  return `<div class="calbtns"><a class="btn pri" href="${o}" target="_blank" rel="noopener">${ic('cal')}Add to Outlook</a><a class="btn" href="${g}" target="_blank" rel="noopener">Add to Google Calendar</a>${isAdv() ? `<button class="btn" data-vedit="${v.id}">Edit</button><button class="btn" data-vdone="${v.id}">Write up</button>` : '<button class="btn" id="v-move">Ask to change date</button>'}</div>`;
}
function renderVisits() {
  const v = nextVisit(), l = lastVisit(), adm = isAdv();
  $('#sched').classList.toggle('hide', !adm);
  $('#nv').innerHTML = v ? nextTop(v) + `<h3 style="font-size:17px">What we'll cover</h3><ol class="agenda">${(v.agenda || []).map((a, i) => `<li><span>${i + 1}</span><div>${esc(a.item)}${a.who ? `<small>${esc(a.who)}</small>` : ''}</div></li>`).join('') || '<li><span>–</span><div>Agenda to follow</div></li>'}</ol>${v.location ? `<p class="sample" style="margin:0 0 12px">${esc(v.location)}</p>` : ''}` + calLinks(v)
    : `<h3>Next visit</h3><p class="muted">No visit is booked yet.</p>${adm ? '<button class="btn pri" id="sched2">Schedule a visit</button>' : ''}`;
  const lab = { done: ['ok', 'Done'], progress: ['soon', 'In progress'], open: ['over', 'To do'] };
  const la = l ? DB.actions.filter(a => a.visit_id === l.id) : [];
  const rep = l?.report_document_id && DB.docs.find(d => d.id === l.report_document_id);
  $('#lv').innerHTML = l ? `<h3>Last visit: ${esc(l.visit_type)}</h3><p class="sample" style="margin:-6px 0 12px">${dlong(l.starts_at)}</p>${(l.did || []).length ? `<h3 style="font-size:16px">What we did</h3><ul class="did">${l.did.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${la.length ? `<h3 style="font-size:16px">Actions agreed</h3><div class="acts-t">${la.map(a => `<div class="at"><span>${esc(a.title)}<br><small>${esc(a.owner || '')}</small></span><span class="st ${lab[a.status][0]}">${lab[a.status][1]}</span></div>`).join('')}</div>` : ''}${rep ? `<button class="btn wide" style="margin-top:14px" data-id="${rep.id}">Read the full visit report</button>` : ''}${adm ? `<button class="btn wide" style="margin-top:8px" data-vdone="${l.id}">Edit write-up</button>` : ''}`
    : '<h3>Last visit</h3><p class="muted">No visits written up yet.</p>';
  const past = DB.visits.filter(x => x.status === 'done' && x.id !== l?.id && siteOk(x)).sort((a, b) => a.starts_at < b.starts_at ? 1 : -1);
  $('#pv').innerHTML = past.map(p => `<div class="pvr"><span class="pd">${fmt(new Date(p.starts_at))}</span><span><b>${esc(p.visit_type)}</b><br><small class="muted">${esc((p.did || []).slice(0, 2).join('; '))}</small></span><span class="tag">Completed</span></div>`).join('') || '<div class="sample">None yet.</div>';
  renderUpcoming(v);
  const mv = $('#v-move'); if (mv) mv.onclick = () => request(`Change visit date: ${fmt(new Date(v.starts_at))}`);
  const s2 = $('#sched2'); if (s2) s2.onclick = () => visitDialog();
}

// every upcoming visit after the Next visit card, for the chosen site (or all sites); cancelled ones shown, marked
function renderUpcoming(nv) {
  const n = Date.now(), adm = isAdv();
  const up = DB.visits.filter(x => (x.status === 'planned' || x.status === 'cancelled') && new Date(x.ends_at) >= n && siteOk(x) && x.id !== nv?.id).sort((a, b) => a.starts_at < b.starts_at ? -1 : 1);
  $('#uv-sub').textContent = (S.site === 'all' ? 'Every site' : siteName(S.site)) + (up.length ? `: ${up.length} more after the next visit` : '');
  $('#uv').innerHTML = up.map(x => { const p = new Date(x.starts_at), cx = x.status === 'cancelled', sn = siteName(x.site_id);
    return `<div class="uvr${cx ? ' cx' : ''}"><div class="dtile sm"><small>${p.toLocaleDateString('en-GB', { month: 'short' })}</small><b>${p.getDate()}</b><small>${p.toLocaleDateString('en-GB', { weekday: 'short' })}</small></div>
      <div class="uvb"><b>${esc(x.visit_type)}</b>${cx ? ' <span class="tag cxt">Cancelled</span>' : ''}<br><span>${dlong(x.starts_at)}, ${t12(x.starts_at)} to ${t12(x.ends_at)}</span>${sn ? `<br><small class="muted">${esc(sn)}</small>` : ''}${x.location ? `<br><small class="muted">${esc(x.location)}</small>` : ''}</div>
      <div class="uva"><button class="btn sm" data-vopen="${x.id}">Open</button>${adm ? `<button class="btn sm" data-vedit="${x.id}">Edit</button>${cx ? '' : `<button class="btn sm" data-vdone="${x.id}">Write up</button>`}` : ''}</div></div>`; }).join('')
    || `<div class="sample">${nv ? 'No other visits booked yet.' : 'None booked yet.'}</div>`;
  $$('#uv [data-vopen]').forEach(b => b.onclick = () => visitView(DB.visits.find(x => x.id === b.dataset.vopen)));
}
function visitView(x) {
  if (!x) return; const cx = x.status === 'cancelled', sn = siteName(x.site_id);
  dialog(`${x.visit_type}${cx ? ' (cancelled)' : ''}`, `<p style="margin:0 0 6px"><b>${dlong(x.starts_at)}, ${t12(x.starts_at)} to ${t12(x.ends_at)}</b></p>${sn ? `<p class="sample" style="margin:0">${esc(sn)}</p>` : ''}${x.location ? `<p class="sample" style="margin:0 0 10px">${esc(x.location)}</p>` : ''}
    <h3 style="font-size:16px">What we'll cover</h3><ol class="agenda">${(x.agenda || []).map((a, i) => `<li><span>${i + 1}</span><div>${esc(a.item)}${a.who ? `<small>${esc(a.who)}</small>` : ''}</div></li>`).join('') || '<li><span>–</span><div>Agenda to follow</div></li>'}</ol>${cx ? '' : calLinks(x).replace(' id="v-move"', ` data-vmove="${x.id}"`)}`, 'Close', async () => {});
  const mv = $('[data-vmove]'); if (mv) mv.onclick = () => request(`Change visit date: ${fmt(new Date(x.starts_at))}`);
}

// ---------- requests ----------
function request(about, docId) {
  if (!canContribute() && !isAdv()) { }
  dialog(`Send a request to ${SET.adviser_name}`, `<label for="g-sub">About</label><input id="g-sub" value="${esc(about || 'General question')}"><label for="g-msg">Message</label><textarea id="g-msg" placeholder="What do you need?"></textarea>`, 'Send request', async () => {
    const ab = $('#g-sub').value.trim() || 'General question', m = $('#g-msg').value.trim(); if (!m) throw new Error('Please write a message');
    const r = must(await sb.from('requests').insert({ client_id: S.client, created_by: S.me.id, about: ab, message: m, document_id: docId || null }).select().single());
    notify('request', r.id); log(`${meName()} sent a request: ${ab}`); toast(`Request sent to ${SET.adviser_name}. She replies the same working day.`); await reload();
  });
}
const RQS = { new: ['over', 'New'], progress: ['soon', 'In hand'], done: ['ok', 'Done'] };
function renderReqs() {
  const adm = isAdv(), all = DB.requests;
  $('#rq-title').textContent = adm ? 'Requests' : 'Your requests';
  $('#rq-desc').textContent = adm ? `Requests from ${client()?.name || 'this client'}. Each one is also emailed to ${SET.adviser_email}.` : `Questions and change requests sent to ${SET.adviser_name}, and where each one is up to.`;
  $('#rq-new').classList.toggle('hide', adm);
  const c = k => all.filter(q => q.status === k).length;
  $('#rq-chips').innerHTML = [['all', 'All'], ['new', 'New'], ['progress', 'In hand'], ['done', 'Done']].map(([k, l]) => `<button class="chip" data-rq="${k}" aria-pressed="${S.rqf === k}">${l} · ${k === 'all' ? all.length : c(k)}</button>`).join('');
  const vis = all.filter(q => S.rqf === 'all' || q.status === S.rqf);
  $('#rq-list').innerHTML = vis.length ? vis.map(q => { const [k, l] = RQS[q.status]; return `<article class="rq ${q.status === 'new' ? 'new' : ''}"><div class="rq-h"><b>${esc(q.about)}</b><span class="st ${k}">${l}</span></div><div class="rq-m">${esc(personName(q.created_by))} · ${ago(q.created_at)}</div><p>${esc(q.message)}</p>${q.reply ? `<p style="background:var(--panel);border-radius:12px;padding:10px 12px;font-size:14px"><b>${esc(SET.adviser_name)}:</b> ${esc(q.reply)}</p>` : ''}<div class="rq-f">${adm ? `<button class="btn pri" data-reply="${q.id}">Reply or update</button>` : ''}${q.document_id ? `<button class="btn" data-id="${q.document_id}">Open document</button>` : ''}</div></article>`; }).join('') : '<div class="empty">No requests here.</div>';
}
function replyDialog(id) {
  const q = DB.requests.find(x => x.id === id);
  dialog('Reply or update', `<p class="muted" style="margin:0">${esc(q.message)}</p><label for="rp-s">Status</label><select id="rp-s">${Object.entries(RQS).map(([k, v]) => `<option value="${k}" ${q.status === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select><label for="rp-t">Reply (they will be emailed)</label><textarea id="rp-t">${esc(q.reply || '')}</textarea>`, 'Save and email', async () => {
    must(await sb.from('requests').update({ status: $('#rp-s').value, reply: $('#rp-t').value.trim() || null }).eq('id', id));
    notify('request_reply', id); log(`${meName()} updated "${q.about}"`); toast('Saved. They have been emailed'); await reload();
  });
}
