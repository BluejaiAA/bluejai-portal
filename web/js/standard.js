// ===== Standard H&S management system =====
// Amie's generic statement of intent, safety arrangements, procedures, H&S forms and risk assessment templates, kept in the
// template library (category "Standard: Policy", "Standard: Arrangements", "Standard: Procedures", "Standard: Forms", "Standard: Templates").
// She saves a set from any client's H&S management system folder, copies it into any or all clients,
// and every new client gets it automatically.
const STD_SECTIONS = [['Policy', 'Statement of intent'], ['Arrangements', 'Arrangements'], ['Procedures', 'Procedures'], ['Forms', 'H&S forms'], ['Templates', 'RA templates']];
const STD_PRE = 'Standard: ';
const isStd = x => (x.category || '').startsWith(STD_PRE);
const stdSection = x => (x.category || '').slice(STD_PRE.length);
const stdSort = (a, b) => STD_SECTIONS.findIndex(s => s[0] === stdSection(a)) - STD_SECTIONS.findIndex(s => s[0] === stdSection(b)) || a.title.localeCompare(b.title, 'en', { numeric: true });
let STD = [];
async function loadStd() { const r = await sb.from('library').select('*').like('category', STD_PRE + '%'); STD = r.error ? [] : (r.data || []).sort(stdSort); return STD; }

// keep standard documents out of the ordinary template library list
{ const _lc = loadClient; loadClient = async function () { await _lc(); if (isAdv()) { STD = (DB.library || []).filter(isStd).sort(stdSort); DB.library = (DB.library || []).filter(x => !isStd(x)); } }; }

// buttons above the H&S management system folder (adviser only)
{ const _rl = renderList;
  renderList = function () {
    _rl();
    if (!(S.view === 'folder' && S.cat === 'pol' && isAdv() && client())) return;
    const bar = document.createElement('div'); bar.className = 'std-bar';
    bar.innerHTML = `<span><b>Your standard set:</b> ${STD.length ? plural(STD.length, 'document') : 'not saved yet'}</span><button class="btn" type="button" data-stdmake>Save these as my standard set</button>${STD.length ? '<button class="btn pri" type="button" data-stdadd>Add the standard set to clients</button>' : ''}`;
    $('#list').prepend(bar);
  }; }
document.addEventListener('click', e => { const b = e.target.closest('[data-stdmake],[data-stdadd]'); if (!b) return; e.stopPropagation(); if (b.dataset.stdmake !== undefined) stdMakeDialog(); else stdAddDialog(); }, true);

function stdMakeDialog() {
  const c = client(), docs = DB.docs.filter(d => d.folder_id === 'pol' && d.kind !== 'draft' && d.storage_path)
    .sort((a, b) => (a.ref || a.title).localeCompare(b.ref || b.title, 'en', { numeric: true }));
  if (!docs.length) return toast('Publish the documents in this folder first, then save them as your standard set');
  // a reference code in the title (SA-06, SP-03) wins, then the section it's filed in, then words in the title
  const byCode = t => (typeof CODE_HINTS !== 'undefined' ? CODE_HINTS.pol.find(([, re]) => re.test(t)) : null)?.[0];
  const guess = d => byCode(d.title + ' ' + (d.file_name || '')) || d.sub_group || (typeof guessSub === 'function' ? guessSub('pol', d.title, 'Arrangements') : 'Arrangements');
  const multi = ALLSITES.filter(s => s.client_id === c.id).length > 1;
  dialog('Save as your standard set', `<p class="muted" style="margin:0">Tick the generic documents every client should have, and check each one's section. Saving replaces any standard document with the same title. ${esc(c.name)}'s own copies stay as they are, apart from any section you change here.</p>
    <div class="std-list">${docs.map(d => `<div class="std-row"><label class="chk" style="margin:0"><input type="checkbox" data-stdd="${d.id}" checked> ${esc(d.title)}</label><select data-stds="${d.id}" aria-label="Section for ${esc(d.title)}">${STD_SECTIONS.map(([k, n]) => `<option value="${k}" ${guess(d) === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`).join('')}</div>
    ${multi ? `<label class="chk"><input type="checkbox" id="std-allsites" checked> Show ${esc(c.name)}'s copies at all of its sites (not just one site)</label>` : ''}
    ${STD.length ? `<label style="margin-top:12px">Already in your standard set</label><div class="std-list">${STD.map(x => `<div class="std-row"><span>${esc(x.title)} <small class="muted">· ${esc((STD_SECTIONS.find(s => s[0] === stdSection(x)) || [0, ''])[1])}</small></span><label class="chk sm" style="margin:0"><input type="checkbox" data-stdrm="${x.id}"> Take out</label></div>`).join('')}</div>` : ''}
    <p class="sample" id="std-prog"></p>`, 'Save standard set', async () => {
    const pick = docs.filter(d => $(`[data-stdd="${d.id}"]`).checked);
    const rm = $$('[data-stdrm]').filter(x => x.checked).map(x => x.dataset.stdrm);
    if (!pick.length && !rm.length) throw new Error('Tick at least one document');
    const prog = $('#std-prog'); let n = 0;
    for (const id of rm) { const x = STD.find(s => s.id === id); if (x?.file_path) await sb.storage.from('library').remove([x.file_path]); must(await sb.from('library').delete().eq('id', id)); }
    for (const d of pick) {
      prog.textContent = `Saving ${++n} of ${pick.length}: ${d.title}`;
      const sec = $(`[data-stds="${d.id}"]`).value;
      const { data, error } = await sb.storage.from('documents').download(d.storage_path); if (error) throw error;
      const name = d.file_name || safeName(d.title + '.' + (d.file_type || 'docx')), path = `standard/${uid()}/${name}`;
      const up = await sb.storage.from('library').upload(path, data, { contentType: data.type || undefined }); if (up.error) throw up.error;
      const row = { title: d.title, category: STD_PRE + sec, description: 'Standard H&S management system', version: d.version || '1.0', file_path: path, file_name: name, file_type: d.file_type || extOf(name), shared: false, updated_at: new Date().toISOString() };
      const old = STD.find(x => x.title.trim().toLowerCase() === d.title.trim().toLowerCase() && !rm.includes(x.id));
      if (old) { must(await sb.from('library').update(row).eq('id', old.id)); if (old.file_path) sb.storage.from('library').remove([old.file_path]); }
      else must(await sb.from('library').insert(row));
      const fix = {}; if (d.sub_group !== sec) fix.sub_group = sec; if ($('#std-allsites')?.checked && d.site_id) fix.site_id = null;
      if (Object.keys(fix).length) must(await sb.from('documents').update(fix).eq('id', d.id));
    }
    log(`${meName()} saved the standard H&S management system (${plural(pick.length, 'document')})`);
    toast(`Standard set saved: ${plural(pick.length, 'document')}`); await reload();
  });
}

function stdAddDialog() {
  const list = CLIENTS.filter(c => c.active !== false);
  dialog('Add the standard set to clients', `<p class="muted" style="margin:0">Each client gets a copy of your ${plural(STD.length, 'standard document')} in their H&amp;S management system as <b>drafts</b>: only you see them until you check them and tap <b>Publish all drafts</b> in that client's folder. Each is version 1.0 with a review date in a year. Anything a client already has with the same title is skipped, so it's safe to run again. Clients aren't emailed.</p>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="std-all"> <b>All clients</b></label>
    <div class="fold-ticks">${list.map(c => `<label class="chk"><input type="checkbox" data-stdc="${c.id}" ${c.id === S.client ? '' : 'checked'}> ${esc(c.name)}</label>`).join('')}</div>
    <p class="sample" id="std-prog"></p>`, 'Add to ticked clients', async () => {
    const ids = $$('[data-stdc]').filter(x => x.checked).map(x => x.dataset.stdc);
    if (!ids.length) throw new Error('Tick at least one client');
    const res = await addStandardTo(ids.map(id => CLIENTS.find(c => c.id === id)), t => { $('#std-prog').textContent = t; });
    toast(`Done: ${plural(res.added, 'document')} added across ${plural(ids.length, 'client')}${res.skipped ? `, ${res.skipped} already there` : ''}`); await reload();
  });
  const all = $('#std-all');
  all.onchange = () => $$('[data-stdc]').forEach(x => { x.checked = all.checked; });
}

// Copies the standard set into each client's H&S management system. Used by the button above and for new clients.
async function addStandardTo(clients, onProgress = () => {}) {
  if (!STD.length) await loadStd();
  const blobs = {}; let added = 0, skipped = 0;
  for (const c of clients.filter(Boolean)) {
    const have = must(await sb.from('documents').select('title,ref').eq('client_id', c.id).eq('folder_id', 'pol'));
    const titles = new Set(have.map(d => (d.title || '').trim().toLowerCase()));
    const base = `${c.ref_prefix || 'DOC'}-MS-`;
    let n = have.filter(d => (d.ref || '').startsWith(base)).length;
    for (const x of STD) {
      if (titles.has(x.title.trim().toLowerCase())) { skipped++; continue; }
      if (!x.file_path) continue;
      onProgress(`${c.name}: ${x.title}`);
      if (!blobs[x.id]) { const { data, error } = await sb.storage.from('library').download(x.file_path); if (error) throw error; blobs[x.id] = data; }
      const blob = blobs[x.id], id = uid(), name = x.file_name || safeName(x.title + '.' + (x.file_type || 'docx'));
      const path = `${c.id}/${id}/${name}`;
      const up = await sb.storage.from('documents').upload(path, blob, { upsert: true, contentType: blob.type || undefined }); if (up.error) throw up.error;
      must(await sb.from('documents').insert({ id, client_id: c.id, site_id: null, folder_id: 'pol', sub_group: stdSection(x), title: x.title, ref: base + String(++n).padStart(2, '0'), version: x.version || '1.0', summary: null, issued_on: iso(todayD()), review_on: iso(addD(365)), kind: 'draft', storage_path: path, file_name: name, file_type: x.file_type || extOf(name), size_kb: Math.max(1, Math.round((blob.size || 0) / 1024)), source: 'adviser', uploaded_by: S.me.id }));
      titles.add(x.title.trim().toLowerCase()); added++;
    }
    try { await sb.from('activity').insert({ client_id: c.id, actor: S.me.id, actor_name: meName(), text: `${meName()} added the standard H&S management system` }); } catch (_) {}
  }
  onProgress(''); return { added, skipped };
}

// Publish every draft in the H&S management system folder in one go (after checking the standard set for a client)
{ const _rl2 = renderList;
  renderList = function () {
    _rl2();
    if (!(S.view === 'folder' && S.cat === 'pol' && isAdv() && client())) return;
    const n = DB.docs.filter(d => d.folder_id === 'pol' && d.kind === 'draft' && !d.hidden).length, bar = $('#list .std-bar');
    if (n && bar && !bar.querySelector('[data-pubdrafts]')) bar.insertAdjacentHTML('beforeend', `<button class="btn pri" type="button" data-pubdrafts>Publish all ${n} drafts</button>`);
  }; }
document.addEventListener('click', e => { const b = e.target.closest('[data-pubdrafts]'); if (!b) return; e.stopPropagation();
  const ds = DB.docs.filter(d => d.folder_id === 'pol' && d.kind === 'draft' && !d.hidden), c = client();
  dialog(`Publish ${plural(ds.length, 'draft')}?`, `<p>${esc(c.name)}'s users will see ${ds.length === 1 ? 'this document' : `these ${ds.length} documents`} in their H&amp;S management system straight away. Nobody is emailed.</p><div class="std-list">${ds.slice(0, 200).map(d => `<div class="std-row"><span>${esc(d.title)}</span></div>`).join('')}</div>`, 'Publish them all', async () => {
    must(await sb.from('documents').update({ kind: 'document' }).in('id', ds.map(d => d.id)));
    log(`${meName()} published ${plural(ds.length, 'document')} in the H&S management system`); toast(`Published ${plural(ds.length, 'document')}`); await reload();
  }); }, true);
