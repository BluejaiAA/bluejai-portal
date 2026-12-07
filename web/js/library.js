// ===== Template library: Amie's templates, copied into any client's file in a click =====
Object.assign(ICO, { lib: '<path d="M4 4h5v16H4zM10 4h5v16h-5z"/><path d="M16 5l4 1-3 14-4-1z"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>' });
Object.assign(TOOL_ICONS, { library: 'lib' });
DB.library = [];
const LIB_CATS = [['Office', 'off'], ['Workshop', 'wks'], ['Work activity', 'act'], ['Manual handling', 'mh'], ['COSHH', 'coshh'], ['HAVS', 'havs'], ['Fire', 'fra'], ['Work equipment', 'eqp'], ['First aid', 'fa'], ['Transport and driving', 'trn'], ['Health surveillance', 'hs'], ['Building', 'bld'], ['Policies and procedures', 'pol'], ['Forms and checklists', 'off'], ['Other', 'off']];
const libFolder = cat => (LIB_CATS.find(c => c[0] === cat) || [0, 'off'])[1];

{ const _lc = loadClient; loadClient = async function () { await _lc(); const r = await sb.from('library').select('*').order('category').order('title'); DB.library = r.error ? [] : (r.data || []); }; }

// add it to the tools, after the inspection pack
TOOLS.library = {
  get n() { return isAdv() ? 'Template library' : 'Templates and forms'; },
  get d() { return isAdv() ? 'Your own templates. Add them once, then copy one into any client\'s file in a click. Tick "Clients can download" for blank forms you want clients to have.' : `Blank forms and templates from ${SET.adviser_name} to download and use.`; },
  stat: () => { const n = DB.library.length; return [n ? `${plural(n, 'template')}` : isAdv() ? 'Add your templates' : 'Nothing shared yet']; }
};

{ const _rt = renderTool;
  renderTool = function () {
    if (S.tool !== 'library') return _rt();
    const t = TOOLS.library, adv = isAdv(), B = $('#tl-btns'), Y = $('#tl-body');
    $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
    B.innerHTML = adv ? `<button class="btn pri" id="lb-add">Add a template</button>` : '';
    const all = DB.library; S.lq ||= ''; S.lc ||= 'all';
    if (!all.length) { Y.innerHTML = `<div class="empty-big"><b>${adv ? 'Your library is empty' : 'Nothing shared yet'}</b>${adv ? 'Add your risk assessment templates, forms and checklists. They are kept separate from client files until you copy one across.' : `${esc(SET.adviser_name)} will add forms and templates here.`}</div>`; if (adv) $('#lb-add').onclick = () => libDialog(); return; }
    const cats = LIB_CATS.map(c => c[0]).filter(c => all.some(x => x.category === c));
    const shown = all.filter(x => (S.lc === 'all' || x.category === S.lc) && (!S.lq || [x.title, x.description, x.category].join(' ').toLowerCase().includes(S.lq.toLowerCase())));
    Y.innerHTML = `<div class="eq-tools"><div class="chips">${[['all', 'All', all.length], ...cats.map(c => [c, c, all.filter(x => x.category === c).length])].map(([v, l, n]) => `<button class="chip" data-lc="${esc(v)}" aria-pressed="${S.lc === v}">${esc(l)} · ${n}</button>`).join('')}</div>${all.length > 6 ? `<label class="gs-in eq-q">${ic('all', 18)}<input id="lb-q" value="${esc(S.lq)}" placeholder="Search templates" aria-label="Search templates"></label>` : ''}</div>
     ${cats.map(c => { const l = shown.filter(x => x.category === c); if (!l.length) return ''; return `<div class="eq-grp"><h4>${esc(c)} <span class="muted">${plural(l.length, 'template')}</span></h4>${l.map(x => `<div class="row"><b><span class="ft ${esc(x.file_type || '')}" style="margin-right:8px">${esc((x.file_type || 'doc').toUpperCase())}</span>${esc(x.title)}</b><span class="mt">${x.description ? esc(x.description) + ' · ' : ''}v${esc(x.version || '1.0')} · Updated ${fmt(new Date(x.updated_at))}${adv ? (x.shared ? ' · <b>Clients can download</b>' : ' · Only you') : ''}</span><span class="rb">${x.file_path ? `<button class="btn" data-lbdl="${x.id}">${ic('dl', 16)} Download</button>` : ''}${adv && client() ? `<button class="btn pri" data-lbuse="${x.id}">${ic('copy', 16)} Use for ${esc(client().name.split(' ').slice(0, 2).join(' '))}</button>` : ''}${adv ? `<button class="btn" data-lbedit="${x.id}">Edit</button>` : ''}</span></div>`).join('')}</div>`; }).join('') || '<div class="empty">Nothing matches.</div>'}`;
    if (adv) $('#lb-add').onclick = () => libDialog();
    if ($('#lb-q')) $('#lb-q').oninput = e => { S.lq = e.target.value; const p = e.target.selectionStart; renderTool(); const q = $('#lb-q'); q.focus(); q.setSelectionRange(p, p); };
  }; }

function libDialog(x = {}) {
  dialog(x.id ? 'Edit template' : 'Add a template', `${x.id ? '' : `<label for="lb-f">File</label><input id="lb-f" type="file" accept=".doc,.docx,.pdf,.xls,.xlsx">`}
   <label for="lb-t">Title</label><input id="lb-t" value="${esc(x.title || '')}" placeholder="e.g. Spray booth and paint mixing room">
   <div class="two"><div><label for="lb-c">Category</label><select id="lb-c">${LIB_CATS.map(c => c[0]).map(c => `<option ${(x.category || 'Workshop') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div><label for="lb-v">Version</label><input id="lb-v" value="${esc(x.version || '1.0')}"></div></div>
   <label for="lb-d">Short description <span class="muted">(optional)</span></label><input id="lb-d" value="${esc(x.description || '')}" placeholder="e.g. Bodyshop template with isocyanate controls">
   ${x.id ? `<label for="lb-nf">Replace the file <span class="muted">(optional)</span></label><input id="lb-nf" type="file" accept=".doc,.docx,.pdf,.xls,.xlsx">` : ''}
   <label class="chk"><input type="checkbox" id="lb-s" ${x.shared ? 'checked' : ''}> Clients can download this (for blank forms and checklists)</label>
   ${x.id ? '<label class="chk"><input type="checkbox" id="lb-del"> Delete this template</label>' : ''}`, 'Save', async () => {
    if (x.id && $('#lb-del')?.checked) { if (x.file_path) await sb.storage.from('library').remove([x.file_path]); must(await sb.from('library').delete().eq('id', x.id)); toast('Deleted'); return reload(); }
    const f = $(x.id ? '#lb-nf' : '#lb-f')?.files[0];
    if (!x.id && !f) throw new Error('Choose the template file');
    const title = $('#lb-t').value.trim() || (f ? f.name.replace(/\.[^.]+$/, '') : ''); if (!title) throw new Error('Give it a title');
    const row = { title, category: $('#lb-c').value, version: $('#lb-v').value.trim() || '1.0', description: $('#lb-d').value.trim() || null, shared: $('#lb-s').checked, updated_at: new Date().toISOString() };
    if (f) { if (f.size > 50 * 1048576) throw new Error('That file is over 50 MB'); const path = `${uid()}/${safeName(f.name)}`; const { error } = await sb.storage.from('library').upload(path, f, { contentType: f.type || undefined }); if (error) throw error; Object.assign(row, { file_path: path, file_name: safeName(f.name), file_type: extOf(f.name) }); if (x.file_path) sb.storage.from('library').remove([x.file_path]); }
    if (x.id) must(await sb.from('library').update(row).eq('id', x.id)); else must(await sb.from('library').insert(row));
    toast(x.id ? 'Template saved' : 'Template added to your library'); await reload();
  });
  const fi = $('#lb-f'); if (fi) fi.onchange = () => { if (!$('#lb-t').value && fi.files[0]) $('#lb-t').value = fi.files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); };
}

function useDialog(x) {
  const c = client(), fid = libFolder(x.category), opts = FOLDERS.filter(f => f.id !== 'up');
  dialog(`Use for ${c.name}`, `<p class="muted" style="margin:0">A copy of <b>${esc(x.title)}</b> goes into ${esc(c.name)}'s file as a <b>draft</b>. Fill it in, then use <b>New version</b> on the document to publish the finished one.</p>
   <label for="us-t">Title in their file</label><input id="us-t" value="${esc(x.title)}">
   <label for="us-f">Folder</label><select id="us-f">${opts.map(f => `<option value="${f.id}" ${f.id === (opts.some(o => o.id === fid) ? fid : 'off') ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
   ${siteSelect('us-site', defSite())}`, 'Copy into their file', async () => {
    if (!x.file_path) throw new Error('This template has no file');
    const { data, error } = await sb.storage.from('library').download(x.file_path); if (error) throw error;
    const id = uid(), folder = $('#us-f').value, site = siteVal('us-site'), name = x.file_name || safeName(x.title + '.' + (x.file_type || 'docx'));
    const path = `${S.client}/${id}/${name}`; await putFile(path, new File([data], name, { type: data.type }));
    must(await sb.from('documents').insert({ id, client_id: S.client, site_id: site, folder_id: folder, title: $('#us-t').value.trim() || x.title, ref: nextRef(folder, site), version: '0.1', kind: 'draft', storage_path: path, file_name: name, file_type: x.file_type || extOf(name), size_kb: Math.round((data.size || 0) / 1024), source: 'adviser', issued_on: iso(todayD()) }));
    log(`${meName()} added a draft from the template library: ${x.title}`); toast(`Added to ${c.name} as a draft`); await reload();
  });
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-lbdl],[data-lbuse],[data-lbedit],[data-lc]'); if (!t) return;
  e.stopPropagation(); const d = t.dataset;
  if (d.lc) { S.lc = d.lc; return renderTool(); }
  const x = DB.library.find(l => l.id === (d.lbdl || d.lbuse || d.lbedit)); if (!x) return;
  if (d.lbedit) return libDialog(x);
  if (d.lbuse) return useDialog(x);
  if (d.lbdl) { if (!canDownload()) return toast('Your access lets you view documents but not download them.'); try { const { data, error } = await sb.storage.from('library').createSignedUrl(x.file_path, 600, { download: x.file_name || true }); if (error) throw error; window.location.href = data.signedUrl; } catch (er) { fail(er, 'Download failed'); } }
}, true);
