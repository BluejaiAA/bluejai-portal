Object.assign(ICO, { plus: '<path d="M12 5v14M5 12h14"/>' });
// ===== Amie: add, rename and remove folders (shared by every client), and add a document straight into a folder.
// Clients only see a folder once it has something in it.
const folderSlug = n => n.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'folder';

function folderDialog(f) {
  const isNew = !f;
  dialog(isNew ? 'New folder' : 'Folder settings', `<label for="fo-n">Folder name</label><input id="fo-n" value="${esc(f?.name || '')}" placeholder="e.g. Vehicles and driving" maxlength="60">
    <label for="fo-s">Short name (menu)</label><input id="fo-s" value="${esc(f?.short_name || '')}" placeholder="Leave blank to use the folder name" maxlength="30">
    <label for="fo-d">What goes in it (shown to clients)</label><input id="fo-d" value="${esc(f?.description || '')}" placeholder="One line, e.g. Driving for work, vehicle checks and licences" maxlength="160">
    <p class="muted" style="font-size:14px">${isNew ? 'The folder is added for every client. Clients only see it once you put a document in it.' : 'Changes apply to every client.'}</p>
    ${isNew ? '' : '<label class="chk"><input type="checkbox" id="fo-del"> Remove this folder (only possible when it is empty for every client)</label>'}`,
  isNew ? 'Add folder' : 'Save', async () => {
    const n = $('#fo-n').value.trim(); if (!n) throw new Error('Type a name for the folder');
    const row = { name: n, short_name: $('#fo-s').value.trim() || n, description: $('#fo-d').value.trim() || null };
    if (!isNew && $('#fo-del')?.checked) {
      const { count, error } = await sb.from('documents').select('id', { count: 'exact', head: true }).eq('folder_id', f.id);
      if (error) throw error;
      if (count) throw new Error(`This folder still has ${plural(count, 'document')} across your clients (including archived ones). Move or delete them first.`);
      must(await sb.from('folders').delete().eq('id', f.id));
      ALL_FOLDERS = ALL_FOLDERS.filter(x => x.id !== f.id); FOLDERS = FOLDERS.filter(x => x.id !== f.id);
      toast('Folder removed'); location.hash = 'home'; return reload();
    }
    if (isNew) {
      let id = 'x-' + folderSlug(n), k = 2;
      while ((ALL_FOLDERS.length ? ALL_FOLDERS : FOLDERS).some(x => x.id === id)) id = 'x-' + folderSlug(n) + '-' + k++;
      const sort = Math.max(0, ...(ALL_FOLDERS.length ? ALL_FOLDERS : FOLDERS).map(x => x.sort || 0)) + 1;
      const r = { id, sort, ...row };
      must(await sb.from('folders').insert(r));
      ALL_FOLDERS.push(r); if (!FOLDERS.some(x => x.id === id)) FOLDERS.push(r);
      toast(`${n} added. Open it to add documents`); await reload(); location.hash = 'f-' + id; return;
    }
    must(await sb.from('folders').update(row).eq('id', f.id));
    [ALL_FOLDERS, FOLDERS].forEach(L => { const x = L.find(y => y.id === f.id); if (x) Object.assign(x, row); });
    toast('Folder saved'); await reload();
  });
}

// "Add a document" straight into the folder you're looking at: pick the file, then fill in the publish form
function addDocHere() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png';
  const cat = S.cat, sub = cat === 'bld' ? S.bldsub : cat === 'pol' ? S.mssub : null;
  inp.onchange = () => {
    const f = inp.files[0]; if (!f) return;
    S.pubFolder = cat === 'ra' ? (S.rasub && S.rasub !== 'all' ? S.rasub : RA_IDS[0]) : cat; S.pubSub = sub && sub !== 'all' ? sub : null;
    location.hash = 'home';
    setTimeout(() => { adminPick(f); const fm = $('#up-form'); if (fm) fm.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 350);
  };
  inp.click();
}

{ const _rl = renderList; renderList = function () {
    _rl();
    const old = $('#fold-acts'); if (old) old.remove();
    if (!isAdv() || S.view !== 'folder' || !S.cat || S.cat === 'up') return;
    const box = document.createElement('span'); box.id = 'fold-acts'; box.className = 'fold-acts';
    const editable = S.cat !== 'ra' && !RA_IDS.includes(S.cat);
    box.innerHTML = `<button class="btn pri" id="fa-add">${ic('up', 18)} Add a document</button>${editable ? `<button class="btn" id="fa-set">Folder settings</button>` : ''}`;
    $('#back').before(box);
    $('#fa-add').onclick = addDocHere;
    const s = $('#fa-set'); if (s) s.onclick = () => folderDialog((ALL_FOLDERS.length ? ALL_FOLDERS : FOLDERS).find(x => x.id === S.cat));
  }; }

// a "New folder" card at the end of the folder shelf on the home page (Amie only)
{ const _rh = renderHome; renderHome = function () {
    _rh();
    if (!isAdv() || !client()) return;
    const shelf = $('#shelf'); if (!shelf || shelf.querySelector('.fcard-new')) return;
    const b = document.createElement('button'); b.className = 'fcard fcard-new'; b.type = 'button';
    b.innerHTML = `<span class="fic">${ic('plus', 22)}</span><b>New folder</b><span class="fsubs">Added for every client</span>`;
    b.onclick = e => { e.stopPropagation(); folderDialog(null); };
    shelf.append(b);
  }; }
