// Upload many documents at once: pick or drop several files, set the folder once, check the titles, publish them all.
let BULK = null;
const BULK_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png';
// pick the section from the file name where it's obvious (e.g. "Legionella RA" goes to Legionella and water)
const SUB_HINTS = { bld: [['Asbestos', /asbestos|acm/i], ['Legionella', /legionella|water|tmv|l8\b/i], ['Electrical', /eicr|electric|wiring|\bpat\b/i], ['Gas', /\bgas\b|boiler|cp12/i], ['Fire systems', /fire alarm|emergency light|extinguisher|sprinkler|bs ?5839|bs ?5266/i], ['Lifting', /loler|\blift|hoist|ramp|crane/i]],
  pol: [['Templates', /template/i], ['Forms', /\bforms?\b|checklist|record sheet|log sheet/i], ['Policy', /policy|statement of intent/i], ['Arrangements', /arrangement/i], ['Procedures', /procedure|sop\b/i]] };
// A reference code in the name wins over words in the title: "BSS-SA-06 Fire Safety and Emergency Procedures" is a safety arrangement.
const CODE_HINTS = { pol: [['Policy', /(^|[^a-z])(SOI|POL)[\s_-]*\d/i], ['Arrangements', /(^|[^a-z])SA[\s_-]*\d/i], ['Procedures', /(^|[^a-z])(SP|SOP|PR)[\s_-]*\d/i]] };
const guessSub = (cat, text, dflt) => { const h = (CODE_HINTS[cat] || []).find(([, re]) => re.test(text)) || (SUB_HINTS[cat] || []).find(([, re]) => re.test(text)); return h ? h[0] : (dflt || null); };
const bulkTitle = n => { const b = n.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); return b.charAt(0).toUpperCase() + b.slice(1); };

function pickFiles(list) {
  const files = [...(list || [])];
  if (!files.length) return;
  if (files.length === 1 || S.newVersionOf) { BULK = null; adminPick(files[0]); return; }
  const big = files.filter(f => f.size > 50 * 1024 * 1024);
  const ok = files.filter(f => f.size <= 50 * 1024 * 1024);
  if (big.length) toast(`${big.length} file${big.length > 1 ? 's are' : ' is'} over 50 MB and left out`);
  if (!ok.length) return;
  picked = null;
  BULK = { files: ok.map(f => ({ f, title: bulkTitle(f.name), folder: null })) };
  $('#drop-t').textContent = `Selected: ${ok.length} files`;
  renderBulkForm();
}

function renderBulkForm() {
  const fm = $('#up-form');
  const fid = S.pubFolder || (S.view === 'folder' && S.cat !== 'up' && S.cat !== 'ra' ? S.cat : 'wks');
  const n = BULK.files.length;
  fm.innerHTML = `<p style="margin-top:0"><b>${n} documents to publish.</b> Choose where they all go, check the titles, then publish. You can move any one to a different folder in its row.</p>
    <label for="b-cat">Folder for all of them</label><select id="b-cat">${folderOpts(fid)}</select>
    <div id="b-subw"><label for="b-sub">Section</label><select id="b-sub">${sectionOpts(fid, S.pubSub || undefined)}</select></div>
    ${siteSelect('b-site', defSite())}
    <div class="two"><div><label for="b-iss">Issued</label><input id="b-iss" type="date" value="${iso(todayD())}"></div><div><label for="b-rev">Review by</label><input id="b-rev" type="date" value="${iso(addD(365))}"></div></div>
    <label for="b-kind">Type</label><select id="b-kind"><option value="document">Document</option><option value="log">Live record or log (no review date)</option><option value="draft">Draft (only you can see it)</option></select>
    <label style="margin-top:14px">The documents</label>
    <div class="bk-list" id="b-list">${BULK.files.map((x, i) => `<div class="bk-row" data-bk="${i}"><input class="bk-t" data-bkt="${i}" value="${esc(x.title)}" aria-label="Title for ${esc(x.f.name)}"><select class="bk-f" data-bkf="${i}" aria-label="Folder for ${esc(x.f.name)}"><option value="">Same as above</option>${folderOpts(x.folder)}</select><button type="button" class="bk-x" data-bkx="${i}" aria-label="Leave out ${esc(x.f.name)}">✕</button><small class="muted bk-n">${esc(x.f.name)}</small></div>`).join('')}</div>
    <p class="muted" style="font-size:13px">References are numbered automatically, and in the building file each one goes into the matching section (asbestos, legionella, gas and so on) when its name makes that clear. No emails go to the client for a batch, so they aren't flooded.</p>
    <p class="err hide" id="b-err" role="alert"></p>
    <button class="btn pri wide" type="submit" id="b-go" style="margin-top:12px">Publish ${n} documents</button><button class="btn wide" type="button" id="b-cancel" style="margin-top:8px">Cancel</button>`;
  fm.classList.remove('hide');
  const subw = () => { const f = $('#b-cat').value, w = $('#b-subw'); w.classList.toggle('hide', !SECTION_SETS[f]); if (SECTION_SETS[f] && w.dataset.f !== f) { $('#b-sub').innerHTML = sectionOpts(f, f === 'bld' && S.bldsub && S.bldsub !== 'all' ? S.bldsub : undefined); w.dataset.f = f; } };
  $('#b-subw').dataset.f = fid; subw(); $('#b-cat').onchange = subw;
  fm.querySelectorAll('[data-bkt]').forEach(el => el.oninput = () => { BULK.files[+el.dataset.bkt].title = el.value; });
  fm.querySelectorAll('[data-bkf]').forEach(el => el.onchange = () => { BULK.files[+el.dataset.bkf].folder = el.value || null; });
  fm.querySelectorAll('[data-bkx]').forEach(el => el.onclick = () => {
    BULK.files.splice(+el.dataset.bkx, 1);
    if (!BULK.files.length) return bulkReset();
    if (BULK.files.length === 1) { const f = BULK.files[0].f; BULK = null; adminPick(f); return; }
    $('#drop-t').textContent = `Selected: ${BULK.files.length} files`; renderBulkForm();
  });
  $('#b-cancel').onclick = bulkReset;
}
function bulkReset() { BULK = null; resetUpload(); }

async function publishBulk(e) {
  if (!BULK) return; e.preventDefault(); e.stopImmediatePropagation();
  const btn = $('#b-go'), errEl = $('#b-err'); errEl.classList.add('hide');
  const empty = BULK.files.findIndex(x => !x.title.trim());
  if (empty > -1) { errEl.textContent = `Give "${BULK.files[empty].f.name}" a title`; errEl.classList.remove('hide'); return; }
  const all = $('#b-cat').value, site = siteVal('b-site'), kind = $('#b-kind').value, iss = $('#b-iss').value || iso(todayD()), rev = kind === 'log' ? null : ($('#b-rev').value || null), sub = $('#b-sub')?.value || null;
  const used = {}, done = [], failed = [];
  btn.disabled = true; $('#b-cancel').disabled = true;
  for (let i = 0; i < BULK.files.length; i++) {
    const x = BULK.files[i], cat = x.folder || all;
    btn.textContent = `Uploading ${i + 1} of ${BULK.files.length}…`;
    try {
      const r0 = nextRef(cat, site), base = r0.replace(/\d+$/, ''), start = parseInt(r0.match(/(\d+)$/)[1], 10);
      used[base] = used[base] || 0; const ref = base + String(start + used[base]).padStart(2, '0'); used[base]++;
      const id = uid(), path = `${S.client}/${id}/${safeName(x.f.name)}`; await putFile(path, x.f);
      must(await sb.from('documents').insert({ id, client_id: S.client, site_id: site, folder_id: cat, sub_group: SECTION_SETS[cat] ? guessSub(cat, x.title + ' ' + x.f.name, cat === all ? sub : null) : null, title: x.title.trim(), ref, version: '1.0', summary: null, issued_on: iss, review_on: rev, kind, storage_path: path, file_name: safeName(x.f.name), file_type: extOf(x.f.name), size_kb: Math.max(1, Math.round(x.f.size / 1024)), source: 'adviser', uploaded_by: S.me.id }));
      done.push(x);
    } catch (er) { failed.push({ x, m: er?.message || String(er) }); }
  }
  if (done.length) log(`${meName()} published ${done.length} documents`);
  if (failed.length) {
    BULK.files = failed.map(o => o.x);
    toast(`${done.length} published. ${failed.length} didn't upload`);
    renderBulkForm();
    $('#b-err').innerHTML = `These didn't upload, so they're still here to try again:<br>${failed.map(o => `${esc(o.x.f.name)}: ${esc(o.m)}`).join('<br>')}`; $('#b-err').classList.remove('hide');
    await reload(); return;
  }
  toast(`${done.length} documents published`); bulkReset(); await reload();
}

// wire up: the drop zone and file picker take several files
{
  const inp = $('#file'); inp.multiple = true;
  inp.onchange = e => pickFiles(e.target.files);
  const d = $('#drop');
  d.addEventListener('drop', e => { e.preventDefault(); e.stopImmediatePropagation(); d.classList.remove('on'); pickFiles(e.dataTransfer.files); }, true);
  const t = $('#drop-t'); if (t && /choose a file/.test(t.innerHTML)) t.innerHTML = 'Drag files here or <label for="file">choose files</label>';
  $('#up-form').addEventListener('submit', publishBulk, true);
}
{ const _r = resetUpload; resetUpload = function () { BULK = null; _r(); const t = $('#drop-t'); if (t) t.innerHTML = 'Drag files here or <label for="file">choose files</label>'; }; }
// "Add a document" inside a folder: several at once too
addDocHere = function () {
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = BULK_ACCEPT;
  const cat = S.cat, sub = cat === 'bld' ? S.bldsub : cat === 'pol' ? S.mssub : null;
  inp.onchange = () => {
    if (!inp.files.length) return; const files = [...inp.files];
    S.pubFolder = cat === 'ra' ? (S.rasub && S.rasub !== 'all' ? S.rasub : RA_IDS[0]) : cat; S.pubSub = sub && sub !== 'all' ? sub : null;
    location.hash = 'home';
    setTimeout(() => { pickFiles(files); const fm = $('#up-form'); if (fm) fm.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 350);
  };
  inp.click();
};
