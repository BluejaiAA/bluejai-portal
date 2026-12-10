// ===== Contract: service agreement, fees, renewal dates and invoices. Level 3 and Amie only. =====
// The database enforces who can see it; Level 3 can view, only Amie can change it.
Object.assign(TOOL_ICONS, { contract: 'sig' });
DB.contract = null; DB.invoices = [];
const seesContract = () => isAdv() || S.me?.access === 'admin';
const gbp = n => n == null || n === '' ? '' : '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const invSt = i => i.status === 'paid' ? ['ok', 'Paid'] : i.status === 'cancelled' ? ['', 'Cancelled'] : i.due_on && days(i.due_on) < 0 ? ['over', 'Overdue'] : ['soon', 'Unpaid'];

const CONTRACT_TOOL = {
  n: 'Contract',
  get d() { return isAdv() ? 'Your agreement with this client, their fees, renewal date and invoices. Only their Level 3 users can see this.' : `Your agreement with ${SET.adviser_name || 'Bluejai'}: the service, fees, renewal date and invoices. Only Level 3 users can see this page.`; },
  stat: () => { const c = DB.contract, unpaid = DB.invoices.filter(i => invSt(i)[1] === 'Overdue').length;
    if (unpaid) return [`${plural(unpaid, 'invoice')} overdue`, 'over'];
    if (c?.renews_on) { const n = days(c.renews_on); return [n < 0 ? 'Renewal date passed' : `Renews in ${plural(n, 'day')}`, n < 60 ? 'soon' : '']; }
    return [c ? 'Agreement on file' : isAdv() ? 'Add the contract' : 'Nothing added yet']; }
};

// load it with the client, and only offer the page to Level 3 and Amie
{ const _lc = loadClient; loadClient = async function () {
    await _lc();
    if (seesContract() && S.client) {
      const [c, i] = await Promise.all([sb.from('contracts').select('*').eq('client_id', S.client).maybeSingle(), sb.from('invoices').select('*').eq('client_id', S.client).order('issued_on', { ascending: false })]);
      DB.contract = c.error ? null : c.data; DB.invoices = i.error ? [] : i.data || [];
      TOOLS.contract = CONTRACT_TOOL;
    } else { DB.contract = null; DB.invoices = []; delete TOOLS.contract; }
  }; }

{ const _rt = renderTool;
  renderTool = function () {
    if (S.tool !== 'contract') return _rt();
    const t = CONTRACT_TOOL, adv = isAdv(), c = DB.contract || {}, B = $('#tl-btns'), Y = $('#tl-body');
    $('#tl-crumb').textContent = t.n; $('#tl-title').textContent = t.n; $('#tl-desc').textContent = t.d;
    B.innerHTML = adv ? `<button class="btn" id="ct-edit">${DB.contract ? 'Edit contract' : 'Add the contract'}</button><button class="btn pri" id="ct-inv">Add an invoice</button>` : '';
    const row = (l, v) => v ? `<div class="ct-r"><span>${l}</span><b>${v}</b></div>` : '';
    const ren = c.renews_on ? `${fmtS(c.renews_on)} <span class="st ${days(c.renews_on) < 0 ? 'over' : days(c.renews_on) < 60 ? 'soon' : 'ok'}">${days(c.renews_on) < 0 ? 'passed' : 'in ' + plural(days(c.renews_on), 'day')}</span>` : '';
    const summary = DB.contract
      ? `<div class="card ct">${row('Service', esc(c.service || ''))}${row('Fees', esc(c.fee || ''))}${row('Started', c.starts_on ? fmtS(c.starts_on) : '')}${row('Ends', c.ends_on ? fmtS(c.ends_on) : '')}${row('Renews', ren)}${row('Notice period', esc(c.notice || ''))}${row('Notes', esc(c.notes || ''))}
         ${c.agreement_path ? `<div class="ct-doc"><span class="ft pdf">${esc(extOf(c.agreement_name || 'pdf').toUpperCase())}</span><b>${esc(c.agreement_name || 'Service agreement')}</b><button class="btn" data-ctopen="${esc(c.agreement_path)}">Open</button><button class="btn" data-ctdl="${esc(c.agreement_path)}" data-ctname="${esc(c.agreement_name || 'agreement.pdf')}">Download</button></div>` : `<p class="muted">${adv ? 'No signed agreement attached yet.' : 'The signed agreement will appear here.'}</p>`}</div>`
      : `<div class="empty-big"><b>${adv ? 'No contract added yet' : 'Nothing here yet'}</b>${adv ? 'Add the service, fees, dates and the signed agreement. Only this client\'s Level 3 users will see it.' : `${esc(SET.adviser_name || 'Amie')} will add your agreement and invoices here.`}</div>`;
    const inv = DB.invoices.length ? DB.invoices.map(i => { const [cl, l] = invSt(i); return `<div class="inv ${adv ? 'click' : ''}" ${adv ? `data-inv="${i.id}"` : ''}><div class="inv-t"><b>${esc(i.number || 'Invoice')}</b><small class="muted">Issued ${fmtS(i.issued_on)}${i.due_on ? ' · due ' + fmtS(i.due_on) : ''}${i.paid_on ? ' · paid ' + fmtS(i.paid_on) : ''}</small></div><span class="amt">${gbp(i.amount)}</span><span class="st ${cl}">${l}</span>${i.file_path ? `<button class="btn" data-ctopen="${esc(i.file_path)}">Open</button>` : ''}</div>`; }).join('')
      : `<p class="muted">No invoices yet.</p>`;
    const owed = DB.invoices.filter(i => i.status === 'unpaid').reduce((a, i) => a + Number(i.amount || 0), 0);
    Y.innerHTML = summary + `<div class="card"><h3>Invoices${owed ? ` <span class="muted" style="font-weight:500;font-size:14px">· ${gbp(owed)} unpaid</span>` : ''}</h3>${inv}</div>`;
    if (adv) { $('#ct-edit').onclick = () => contractDialog(); $('#ct-inv').onclick = () => invoiceDialog(); }
  }; }

document.addEventListener('click', async e => {
  const o = e.target.closest('[data-ctopen]'), dl = e.target.closest('[data-ctdl]'), iv = e.target.closest('[data-inv]');
  if (o) { e.stopPropagation(); try { window.open(await signedUrl(o.dataset.ctopen), '_blank', 'noopener'); } catch (er) { fail(er, 'Could not open the file'); } return; }
  if (dl) { e.stopPropagation(); try { window.location.href = await signedUrl(dl.dataset.ctdl, dl.dataset.ctname); } catch (er) { fail(er, 'Could not download the file'); } return; }
  if (iv && isAdv() && !e.target.closest('button')) { e.stopPropagation(); invoiceDialog(DB.invoices.find(i => i.id === iv.dataset.inv)); }
}, true);

function contractDialog() {
  const c = DB.contract || {};
  dialog(DB.contract ? 'Edit contract' : 'Add the contract', `
   <label for="ct-s">Service</label><input id="ct-s" value="${esc(c.service || '')}" placeholder="e.g. Competent person service, 4 visits a year">
   <label for="ct-f">Fees</label><input id="ct-f" value="${esc(c.fee || '')}" placeholder="e.g. £250 a month">
   <div class="two"><div><label for="ct-a">Starts</label><input id="ct-a" type="date" value="${c.starts_on || ''}"></div><div><label for="ct-e">Ends <span class="muted">(optional)</span></label><input id="ct-e" type="date" value="${c.ends_on || ''}"></div></div>
   <div class="two"><div><label for="ct-r">Renews</label><input id="ct-r" type="date" value="${c.renews_on || ''}"></div><div><label for="ct-n">Notice period</label><input id="ct-n" value="${esc(c.notice || '')}" placeholder="e.g. 3 months"></div></div>
   <label for="ct-x">Notes <span class="muted">(optional)</span></label><textarea id="ct-x" rows="2">${esc(c.notes || '')}</textarea>
   <label for="ct-file">${c.agreement_path ? 'Replace the signed agreement' : 'Signed agreement'} <span class="muted">(optional, PDF or Word)</span></label><input id="ct-file" type="file" accept=".pdf,.doc,.docx">`, 'Save', async () => {
    const row = { client_id: S.client, service: $('#ct-s').value.trim() || null, fee: $('#ct-f').value.trim() || null, starts_on: $('#ct-a').value || null, ends_on: $('#ct-e').value || null, renews_on: $('#ct-r').value || null, notice: $('#ct-n').value.trim() || null, notes: $('#ct-x').value.trim() || null, updated_at: new Date().toISOString() };
    const f = $('#ct-file').files[0];
    if (f) { if (f.size > 50 * 1048576) throw new Error('That file is over 50 MB'); const p = `${S.client}/contract/${Date.now()}-${safeName(f.name)}`; await putFile(p, f); Object.assign(row, { agreement_path: p, agreement_name: safeName(f.name) }); }
    must(await sb.from('contracts').upsert(row)); toast('Contract saved'); await reload();
  });
}

function invoiceDialog(i = {}) {
  dialog(i.id ? 'Edit invoice' : 'Add an invoice', `
   <div class="two"><div><label for="iv-n">Invoice number</label><input id="iv-n" value="${esc(i.number || '')}" placeholder="e.g. BJ-0012"></div><div><label for="iv-a">Amount (£)</label><input id="iv-a" type="number" step="0.01" min="0" value="${i.amount ?? ''}"></div></div>
   <div class="two"><div><label for="iv-i">Issued</label><input id="iv-i" type="date" value="${i.issued_on || iso(todayD())}"></div><div><label for="iv-d">Due</label><input id="iv-d" type="date" value="${i.due_on || ''}"></div></div>
   <div class="two"><div><label for="iv-s">Status</label><select id="iv-s">${[['unpaid', 'Unpaid'], ['paid', 'Paid'], ['cancelled', 'Cancelled']].map(([v, l]) => `<option value="${v}" ${(i.status || 'unpaid') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div><label for="iv-p">Paid on</label><input id="iv-p" type="date" value="${i.paid_on || ''}"></div></div>
   <label for="iv-f">${i.file_path ? 'Replace the invoice file' : 'Invoice file'} <span class="muted">(optional, PDF)</span></label><input id="iv-f" type="file" accept=".pdf">
   ${i.id ? '<label class="chk"><input type="checkbox" id="iv-del"> Delete this invoice</label>' : ''}`, 'Save', async () => {
    if (i.id && $('#iv-del')?.checked) { must(await sb.from('invoices').delete().eq('id', i.id)); toast('Invoice deleted'); return reload(); }
    const st = $('#iv-s').value;
    const row = { client_id: S.client, number: $('#iv-n').value.trim() || null, amount: $('#iv-a').value === '' ? null : Number($('#iv-a').value), issued_on: $('#iv-i').value || iso(todayD()), due_on: $('#iv-d').value || null, status: st, paid_on: st === 'paid' ? ($('#iv-p').value || iso(todayD())) : null };
    const f = $('#iv-f').files[0];
    if (f) { if (f.size > 20 * 1048576) throw new Error('That file is over 20 MB'); const p = `${S.client}/contract/invoices/${Date.now()}-${safeName(f.name)}`; await putFile(p, f); Object.assign(row, { file_path: p, file_name: safeName(f.name) }); }
    if (i.id) must(await sb.from('invoices').update(row).eq('id', i.id)); else must(await sb.from('invoices').insert(row));
    toast(i.id ? 'Invoice saved' : 'Invoice added'); await reload();
  });
}

// Level 2: hide the folders restricted for this client
{ const _lc2 = loadClient; loadClient = async function () {
    await _lc2();
    if (!isAdv() && S.me?.access === 'download') { const hid = client()?.level2_hidden || ['hs']; FOLDERS = FOLDERS.filter(f => !hid.includes(f.id)); DB.docs = DB.docs.filter(d => !hid.includes(d.folder_id)); }
  }; }
