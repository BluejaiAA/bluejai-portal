// ===== Bluejai portal: shared helpers, state and data =====
const CFG = window.PORTAL_CONFIG || {};
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' }
});

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => new Date();
const todayD = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const addD = n => { const d = todayD(); d.setDate(d.getDate() + n); return d; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = s => { if (!s) return null; const [a, b, c] = String(s).slice(0, 10).split('-').map(Number); return new Date(a, b - 1, c); };
const fmt = d => d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtS = s => fmt(parse(s));
const days = s => Math.round((parse(s) - todayD()) / 864e5);
const dlong = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const t12 = d => new Date(d).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }).replace(' ', '');
const ago = ts => { const s = (Date.now() - new Date(ts)) / 1000; if (s < 3600) return 'Just now'; const d = new Date(ts); const dd = Math.round((todayD() - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return dd === 0 ? 'Today' : dd === 1 ? 'Yesterday' : fmt(d); };
const uid = () => crypto.randomUUID();
const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };

// ---- state ----
const S = { me: null, role: 'client', client: null, site: 'all', view: 'home', cat: null, st: 'all', q: '', tool: null, rqf: 'all', af: 'open' };
let SET = { adviser_name: 'Amie', adviser_email: 'amie@bluejai.co.uk', adviser_phone: '07823 884736' };
let FOLDERS = [], CLIENTS = [], ALLSITES = [];
const DB = { docs: [], sites: [], requests: [], asks: [], visits: [], actions: [], staff: [], signoffs: [], signpeople: [], courses: [], training: [], dates: [], incidents: [], coshh: [], contractors: [], activity: [], people: [], acks: [], versions: [] };
const isAdv = () => S.role === 'adviser';
const canManage = () => isAdv() || S.me?.access === 'admin';
const canContribute = () => isAdv() || ['admin', 'download'].includes(S.me?.access);
const meName = () => S.me?.full_name || S.me?.email || 'You';
const client = () => CLIENTS.find(c => c.id === S.client);

// ---- icons ----
const ICO = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', att: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3.5v.5"/>',
  all: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>', fold: '<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>', req: '<path d="M4 5h16v11H8l-4 4z"/>',
  act: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>', sig: '<path d="M3 17c3-3 5-8 7-8s-1 9 2 9 3-5 5-5 2 3 4 3"/><path d="M3 21h18"/>',
  trn: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>', bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  acc: '<path d="M12 3l9 16H3z"/><path d="M12 9v4m0 3v.5"/>', flask: '<path d="M9 3h6M10 3v6L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-10V3"/>',
  hard: '<path d="M4 15a8 8 0 0 1 16 0"/><path d="M2 15h20v3H2zM10 7V5h4v2"/>', pack: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-6"/>', bld: '<path d="M4 21V7l8-4 8 4v14"/><path d="M9 21v-6h6v6"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M4.9 19.1 7 17m10-10 2.1-2.1"/>',
  dl: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'
};
const ic = (k, sz = 20) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${ICO[k] || ''}</svg>`;

// ---- feedback ----
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hide'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hide'), 3600); }
function fail(e, what = 'That did not work') { console.error(e); toast(`${what}. ${e?.message || ''}`.trim()); }
function close() { ['#scrim', '#drawer', '#dlg', '#fsheet'].forEach(s => $(s).classList.add('hide')); }
function dialog(title, body, ok, fn, opts = {}) {
  $('#dlg').innerHTML = `<h3>${esc(title)}</h3>${body}<p class="err hide" id="g-err" role="alert"></p><div class="acts"><button class="btn pri" id="g-ok">${esc(ok)}</button>${opts.noCancel ? '' : '<button class="btn" id="g-no">Cancel</button>'}</div>`;
  $('#scrim').classList.remove('hide'); $('#drawer').classList.add('hide'); $('#dlg').classList.remove('hide');
  const first = $('#dlg').querySelector('input,select,textarea'); if (first) first.focus();
  if (!opts.noCancel) $('#g-no').onclick = close;
  $('#g-ok').onclick = async () => {
    const b = $('#g-ok'); if (b.disabled) return; b.disabled = true; $('#g-err').classList.add('hide');
    try { const r = await fn(); if (r !== false) close(); }
    catch (e) { $('#g-err').textContent = e?.message || String(e); $('#g-err').classList.remove('hide'); }
    finally { b.disabled = false; }
  };
}
function busy(btn, on, text) { if (!btn) return; if (on) { btn._t = btn.textContent; btn.disabled = true; btn.textContent = text || 'Please wait…'; } else { btn.disabled = false; btn.textContent = btn._t || btn.textContent; } }

// ---- server calls ----
async function notify(type, id) { try { await sb.functions.invoke('notify', { body: { type, id } }); } catch (e) { console.warn('notify', e); } }
async function log(text) { if (!S.client) return; try { await sb.from('activity').insert({ client_id: S.client, actor: S.me.id, actor_name: meName(), text }); } catch (_) {} }
const must = ({ data, error }) => { if (error) throw error; return data; };

// ---- data ----
async function loadBase() {
  FOLDERS = must(await sb.from('folders').select('*').order('sort'));
  const st = await sb.from('settings').select('*').eq('id', 1).maybeSingle(); if (st.data) SET = st.data;
  CLIENTS = must(await sb.from('clients').select('*').order('name'));
  ALLSITES = must(await sb.from('sites').select('*').order('name'));
}
async function loadClient() {
  const c = S.client; if (!c) return;
  const q = (t, sel = '*') => sb.from(t).select(sel).eq('client_id', c);
  const r = await Promise.all([
    q('documents').order('title'), q('requests').order('created_at', { ascending: false }), q('asks').order('created_at'),
    q('visits').order('starts_at'), q('actions').order('due_on', { nullsFirst: false }), q('staff').order('name'),
    q('signoffs', '*, documents(title)').order('sent_at', { ascending: false }), sb.from('courses').select('*').or(`client_id.is.null,client_id.eq.${c}`).order('sort'),
    q('training'), q('key_dates').order('due_on'), q('incidents').order('occurred_on', { ascending: false }), q('coshh').order('product'),
    q('contractors').order('name'), q('activity').order('created_at', { ascending: false }).limit(30),
    sb.from('profiles').select('id, email, full_name, job_title, access, site_ids, access_expires, role, checks_on').eq('client_id', c)
  ]);
  for (const x of r) if (x.error) throw x.error;
  [DB.docs, DB.requests, DB.asks, DB.visits, DB.actions, DB.staff, DB.signoffs, DB.courses, DB.training, DB.dates, DB.incidents, DB.coshh, DB.contractors, DB.activity, DB.people] = r.map(x => x.data || []);
  DB.sites = ALLSITES.filter(s => s.client_id === c);
  const ids = DB.signoffs.map(s => s.id);
  DB.signpeople = ids.length ? must(await sb.from('signoff_people').select('id, signoff_id, staff_id, user_id, name, signed_at, reminded_at').in('signoff_id', ids)) : [];
  const dids = DB.docs.map(d => d.id);
  DB.acks = dids.length ? must(await sb.from('acknowledgements').select('*').in('document_id', dids.slice(0, 300))) : [];
  // the signed-in user's site limits
  if (!isAdv() && S.me.site_ids?.length) { DB.sites = DB.sites.filter(s => S.me.site_ids.includes(s.id)); if (S.site !== 'all' && !S.me.site_ids.includes(S.site)) S.site = 'all'; }
}
const reload = async () => { try { await loadClient(); render(); } catch (e) { fail(e, 'Could not refresh'); } };

// ---- filtering ----
const siteOk = x => S.site === 'all' || !x.site_id || x.site_id === S.site;
const mine = () => DB.docs.filter(d => (!d.hidden || isAdv()) && siteOk(d));
const siteName = id => id ? (ALLSITES.find(s => s.id === id)?.name || '') : (DB.sites.length > 1 ? 'All sites' : '');
const folder = id => FOLDERS.find(f => f.id === id) || { id, name: id, short_name: id };
const staffName = id => DB.staff.find(s => s.id === id)?.name || '';

// ---- document status ----
function status(d) {
  if (d.folder_id === 'up') return d.upload_status === 'new' ? ['new', 'With Amie'] : ['ok', 'Filed'];
  if (d.kind === 'draft') return ['draft', 'Draft'];
  if (d.kind === 'log') return ['ok', 'Live record'];
  if (!d.review_on) return ['ok', 'Current'];
  const n = days(d.review_on);
  if (n < 0) return ['over', `Review ${-n} day${n === -1 ? '' : 's'} overdue`];
  if (n <= 60) return ['soon', n === 0 ? 'Review due today' : `Review due in ${n} day${n === 1 ? '' : 's'}`];
  return ['ok', 'Current'];
}
const needs = () => mine().filter(d => d.folder_id !== 'up' && ['over', 'soon', 'draft'].includes(status(d)[0])).sort((a, b) => (a.review_on || '0') < (b.review_on || '0') ? -1 : 1);
const catState = id => { const cs = mine().filter(d => d.folder_id === id).map(d => status(d)[0]); return cs.includes('over') ? 'over' : cs.includes('soon') ? 'soon' : ''; };
const rqN = () => DB.requests.filter(q => q.status === 'new' && (isAdv() || true)).length;

// ---- files ----
async function signedUrl(path, download) {
  const { data, error } = await sb.storage.from('documents').createSignedUrl(path, 600, download ? { download } : undefined);
  if (error) throw error; return data.signedUrl;
}
async function download(d) {
  if (!d.storage_path) { toast('No file has been attached to this document yet'); return; }
  try { const u = await signedUrl(d.storage_path, d.file_name || `${d.ref || d.title}.${d.file_type || 'pdf'}`); window.location.href = u; log(`${meName()} downloaded ${d.title}`); }
  catch (e) { fail(e, 'Download failed'); }
}
const logoUrl = p => p ? sb.storage.from('logos').getPublicUrl(p).data.publicUrl : '';
const extOf = n => (String(n).split('.').pop() || '').toLowerCase().replace('jpeg', 'jpg');
const safeName = n => String(n).replace(/[^\w.\- ]+/g, '').replace(/\s+/g, ' ').trim() || 'file';
async function putFile(path, file) {
  const { error } = await sb.storage.from('documents').upload(path, file, { upsert: true, contentType: file.type || undefined });
  if (error) throw error;
}
function nextRef(folderId, siteId) {
  const c = client(); const pre = c?.ref_prefix || 'DOC'; const code = { pol: 'MS', off: 'OF', wks: 'WS', act: 'WA', fra: 'FR', eqp: 'EQ', fa: 'FA', trn: 'TD', hs: 'HS', bld: 'BF', hse: 'IV', up: 'UP', mh: 'MH', coshh: 'CO', havs: 'HV' }[folderId] || 'GN';
  const sc = siteId ? (ALLSITES.find(s => s.id === siteId)?.ref_code || '') : '';
  const base = `${pre}-${sc ? sc + '-' : ''}${code}-`;
  const n = DB.docs.filter(d => (d.ref || '').startsWith(base)).length + 1;
  return base + String(n).padStart(2, '0');
}

// ---- search ----
const KW = [['lift', 'loler hoist ramp jack'], ['spray', 'isocyanate paint booth coshh 2k mixing'], ['lev', 'extraction coshh booth'], ['electric', 'ev high voltage hybrid battery'], ['legionella', 'water'], ['water', 'legionella'], ['asbestos', 'acm survey'], ['eicr', 'electrical wiring fixed electrics'], ['gas', 'boiler heater'], ['visit', 'hse inspector inspection insurer audit regulator'], ['inspection', 'hse inspector insurer audit'], ['first aid', 'injury first aider'], ['noise', 'hearing audiometry'], ['vibration', 'havs hav'], ['surveillance', 'spirometry occupational health isocyanate'], ['driving', 'licence vehicle'], ['compressor', 'pssr pressure air'], ['fire', 'fra evacuation alarm'], ['weld', 'mig fume hot work'], ['transport', 'yard pedestrian forklift'], ['policy', 'statement arrangements'], ['accident', 'riddor near miss incident'], ['display', 'dse computer workstation'], ['young', 'apprentice'], ['contractor', 'permit']];
const hay = d => { const t = d.title.toLowerCase(); return (d.title + ' ' + (d.ref || '') + ' ' + (d.summary || '') + ' ' + folder(d.folder_id).name + ' ' + KW.filter(k => t.includes(k[0])).map(k => k[1]).join(' ')).toLowerCase(); };
const match = (d, q) => { const H = hay(d); return q.toLowerCase().split(/\s+/).filter(Boolean).every(t => H.includes(t)); };
const hl = (txt, q) => { let o = esc(txt); q.split(/\s+/).filter(t => t.length > 1).forEach(t => { o = o.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return o; };
