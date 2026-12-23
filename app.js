import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG } from './config.js';
import { pages } from './pages.js';
import { initPush, disablePush } from './push.js';

export const sb = createClient(CONFIG.url, CONFIG.key, { auth: { persistSession: true, autoRefreshToken: true } });

/* ---------- helpers ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const eur = (n) => (n == null || isNaN(n) ? '-' : Math.abs(n) < 0.5 ? '0 €' : Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }));
export const eur2 = (n) => (n == null || isNaN(n) ? '-' : Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, useGrouping: 'always' }));
export const pct = (x) => `${Math.round((x || 0) * 100)}%`;
export const fmtDate = (d) => (d ? new Date(d + (String(d).length === 10 ? 'T00:00:00' : '')).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
export const fmtDT = (d) => new Date(d).toLocaleString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const iso = (d) => { const z = new Date(d); return `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, '0')}-${String(z.getDate()).padStart(2, '0')}`; };

export function toast(msg, err = false) {
  const t = document.createElement('div'); t.textContent = msg; if (err) t.className = 'err';
  $('#toast').appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3000);
}
export function fail(e) { console.error(e); const m = (e?.message || String(e)).replace(/(\d+\.\d{2}) €/g, (_, n) => eur2(n)); toast(m, true); }

/* project calendar */
export const START = new Date(CONFIG.start + 'T00:00:00');
export function mStart(m) { const d = new Date(START); d.setMonth(d.getMonth() + m - 1); return d; }
export function mEnd(m) { const d = new Date(START); d.setMonth(d.getMonth() + m); d.setDate(d.getDate() - 1); return d; }
export function currentMonth(now = new Date()) {
  if (now < START) return 0;
  let m = 1; while (m < 60 && now > mEnd(m)) m++;
  return m;
}
export const daysTo = (d) => Math.ceil((new Date(d) - new Date(iso(new Date()) + 'T00:00:00')) / 86400000);

/* ---------- state ---------- */
export const S = { session: null, me: null, units: [], people: [], everyone: [], wps: [], tasks: [], deliverables: [], milestones: [], kpis: [], channels: [], members: [], prefs: {}, notifs: [], unreadChans: {}, onUnread: null };
export const unit = (id) => S.units.find((u) => u.id === id);
// S.people esclude gli accessi di prova; person() li trova, così i loro messaggi hanno un nome
export const person = (id) => S.everyone.find((p) => p.id === id);
export const isPI = () => S.me?.role === 'pi';
export const seesAll = () => isPI() || !!S.me?.guest; // gli accessi di prova vedono tutto, in sola lettura
export const isRU = () => ['pi', 'ru', 'sub_ru'].includes(S.me?.role);
export function canManageUnit(u) {
  if (!S.me || !u) return false;
  if (isPI()) return true;
  if (!['ru', 'sub_ru'].includes(S.me.role)) return false;
  if (S.me.unit_id === u) return true;
  return S.me.role === 'ru' && unit(u)?.parent_id === S.me.unit_id;
}
export function canViewUnitAdmin(u) { return seesAll() || S.me?.unit_id === u || unit(u)?.parent_id === S.me?.unit_id; }
export function isWpLeader(wp) { const w = S.wps.find((x) => x.id === wp); return isPI() || (w && S.me?.unit_id === w.leader_unit && ['ru', 'pi'].includes(S.me.role)); }
export function canEditTask(t) { return canManageUnit(t.resp_unit) || isWpLeader(t.wp_id); }
export function canEditDeliv(d) { return canManageUnit(d.resp_unit) || isWpLeader(d.wp_id); }
export const mainUnits = () => S.units.filter((u) => !u.parent_id);
export const roleLabel = { pi: 'PI', ru: 'Responsabile di unità', sub_ru: 'Responsabile sottounità', member: 'Membro' };

export function unitTag(id) { const u = unit(id); if (!u) return '<span class="faint">-</span>'; return `<span class="unit-tag"><i style="background:${u.color}"></i>${esc(u.name)}</span>`; }
export function avatar(p, size = 32) {
  if (!p) return '';
  const ini = p.full_name.split(' ').filter(Boolean).map((s) => s[0]).slice(0, 2).join('').toUpperCase();
  return `<span class="avatar" style="width:${size}px;height:${size}px;background:${unit(p.unit_id)?.color || '#B8862B'}" aria-hidden="true">${esc(ini)}</span>`;
}
export function delivScore(d) { return d.status === 'validato' ? 1 : d.status === 'consegnato' ? Math.max(d.progress, 90) / 100 : (d.progress || 0) / 100; }
export function delivStart(d) { const ts = S.tasks.filter((t) => (d.task_ids || []).includes(t.id)); return ts.length ? Math.min(...ts.map((t) => t.start_m)) : 1; }
export function expectedDeliv(d, m = currentMonth()) { const s = delivStart(d); return clamp((m - s + 1) / (d.due_m - s + 1), 0, 1); }
export function statusBadge(s) {
  const map = { 'non iniziato': '', 'in corso': 'info', completato: 'ok', 'in ritardo': 'bad', sospeso: 'warn', 'da fare': '', consegnato: 'info', validato: 'ok', 'da raggiungere': '', raggiunta: 'ok', previsto: '', bando: 'info', 'in servizio': 'ok', concluso: 'gold', pianificata: '', svolta: 'ok', rimborsata: 'gold', programmata: 'gold', conclusa: 'ok', 'in preparazione': 'gold', confermato: 'ok', invitato: 'info', 'da invitare': '', rifiutato: 'bad', 'da contattare': '', contattato: 'info', prenotato: 'ok', scartato: 'bad', preventivo: '', ordinato: 'info', fatturato: 'warn', pagato: 'ok', annullato: 'bad', pagata: 'ok', impegnata: 'info' };
  return `<span class="badge ${map[s] ?? ''}">${esc(s)}</span>`;
}

/* ---------- modal ---------- */
export function modal({ title, body, foot = '', wide = false, onMount }) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h2>${esc(title)}</h2><button class="btn ghost icon-btn" data-close aria-label="Chiudi">${ICON.x}</button></div>
    <div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  const first = bg.querySelector('input,select,textarea'); if (first) first.focus();
  onMount?.(bg, close);
  return { el: bg, close };
}
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox' && el.dataset.multi !== undefined) { (o[el.name] ||= []); if (el.checked) o[el.name].push(el.value); }
    else if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value === '' ? null : el.value;
  }
  return o;
}
export const opt = (v, label, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(label)}</option>`;
export const unitChecks = (name, selected = [], list = mainUnits()) => `<div class="checks">${list.map((u) => `<label><input type="checkbox" data-multi name="${name}" value="${u.id}" ${selected.includes(u.id) ? 'checked' : ''}>${esc(u.name)}</label>`).join('')}</div>`;
export const taskChecks = (name, selected = []) => `<div class="checks">${S.tasks.map((t) => `<label><input type="checkbox" data-multi name="${name}" value="${t.id}" ${selected.includes(t.id) ? 'checked' : ''}>${t.id}</label>`).join('')}</div>`;

export const ICON = {
  event: '<svg viewBox="0 0 24 24"><path d="M4 5h16v10H4zM12 15v3M8 21l4-3 4 3M8 11l2.5-2.500 2 2L16 8"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  plan: '<svg viewBox="0 0 24 24"><path d="M4 6h10M4 12h16M4 18h7"/><circle cx="17" cy="6" r="2"/><circle cx="14" cy="18" r="2"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2A5 5 0 0 1 21 19"/></svg>',
  euro: '<svg viewBox="0 0 24 24"><path d="M17 6.5A7 7 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  plane: '<svg viewBox="0 0 24 24"><path d="M10 14l-6-2 1-2 7 1 4-6a1.5 1.5 0 0 1 2.5 1.5L15 13l2 7-2 1-3-6-3 3v2l-1.5.5L7 17l-2.5-.5L5 15h2z"/></svg>',
  scroll: '<svg viewBox="0 0 24 24"><path d="M7 4h11a2 2 0 0 1 2 2v1h-4"/><path d="M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10"/><path d="M7 4a2 2 0 0 0-2 2v11"/><path d="M8.5 9h4M8.5 12.5h4"/></svg>',
  meet: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="20" height="20" style="stroke:currentColor;fill:none;stroke-width:1.8"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>',
};

/* ---------- data ---------- */
export async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
export async function loadCore() {
  const [units, everyone, wps, tasks, deliverables, milestones, kpis, channels] = await Promise.all([
    q(sb.from('units').select('*').order('sort')),
    q(sb.from('people').select('*').order('full_name')),
    q(sb.from('wps').select('*').order('sort')),
    q(sb.from('tasks').select('*').order('sort')),
    q(sb.from('deliverables').select('*').order('sort')),
    q(sb.from('milestones').select('*').order('sort')),
    q(sb.from('kpis').select('*').order('sort')),
    q(sb.from('channels').select('*').order('sort')),
  ]);
  const people = everyone.filter((p) => !p.guest);
  Object.assign(S, { units, people, everyone, wps, tasks, deliverables, milestones, kpis, channels });
  S.me = everyone.find((p) => p.user_id === S.session.user.id && p.approved && p.active) || null;
}
export async function loadNotifs() {
  if (!S.me) return;
  S.notifs = await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(40));
  await computeUnread();
  renderChrome();
}
export async function loadChannels() {
  const [channels, members, reads] = await Promise.all([q(sb.from('channels').select('*').order('sort').order('name')), q(sb.from('channel_members').select('channel_id,person_id')), q(sb.from('channel_reads').select('*'))]);
  Object.assign(S, { channels, members, prefs: Object.fromEntries(reads.map((x) => [x.channel_id, x])) });
}
export async function computeUnread() {
  await loadChannels();
  const reads = Object.values(S.prefs);
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const msgs = await q(sb.from('messages').select('channel_id,created_at,author').gte('created_at', since).neq('author', S.me.id));
  const map = {};
  for (const m of msgs) {
    const r = reads.find((x) => x.channel_id === m.channel_id);
    if (r?.muted) continue;
    if (!r || new Date(m.created_at) > new Date(r.last_read)) map[m.channel_id] = (map[m.channel_id] || 0) + 1;
  }
  S.unreadChans = map;
}

/* ---------- chrome ---------- */
const NAV = [
  ['', 'Dashboard', 'home'], ['piano', 'Work plan', 'plan'], ['prodotti', 'Prodotti', 'book'], ['kpi', 'KPI', 'target'],
  ['sep', 'Gestione'], ['personale', 'Personale', 'people'], ['budget', 'Budget', 'euro'], ['missioni', 'Missioni', 'plane'],
  ['papiri', 'Registro papiri', 'scroll'], ['riunioni', 'Riunioni', 'meet'], ['archivio', 'Archivio', 'folder'], ['relazione', 'Relazione', 'doc'],
  ['sep', 'Consorzio'], ['workshops', 'Workshops', 'event'], ['chat', 'Chat', 'chat'],
];
function route() { const h = location.hash.replace(/^#\/?/, ''); const [name, ...rest] = h.split('/'); return { name: name || '', args: rest }; }

export function renderChrome() {
  const r = route();
  const unreadTotal = Object.values(S.unreadChans).reduce((a, b) => a + b, 0);
  const nav = $('.nav'); if (!nav) return;
  nav.innerHTML = NAV.map(([k, label, ic]) => k === 'sep' ? `<div class="sep">${label}</div>` :
    `<a href="#/${k}" class="${r.name === k ? 'on' : ''}">${ICON[ic]}${label}${k === 'chat' && unreadTotal ? `<span class="count">${unreadTotal}</span>` : ''}</a>`).join('');
  const unreadN = S.notifs.filter((n) => !n.read).length;
  S.onUnread?.();
  const b = $('#bell'); if (b) b.innerHTML = ICON.bell + (unreadN ? '<span class="dot"></span>' : '');
}

function shell() {
  $('#app').innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <a class="brand" href="#/"><img src="assets/logo.png" alt=""><span><b>POMODORO</b><small>PRIN Hybrid 2026</small></span></a>
      <nav class="nav" aria-label="Sezioni"></nav>
      <div class="side-foot">${avatar(S.me)}<div style="min-width:0;flex:1"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(S.me.full_name)}</div><div class="tiny muted">${esc(roleLabel[S.me.role])} · ${esc(unit(S.me.unit_id)?.name)}</div></div>
        <a href="#/profilo" class="btn ghost icon-btn" aria-label="Profilo">${ICON.user}</a></div>
    </aside>
    <div class="main">
      <header class="top"><button class="btn ghost icon-btn burger" id="burger" aria-label="Menu">${ICON.menu}</button>
        <div class="title" id="page-title"></div>
        <button class="btn ghost icon-btn" id="bell" aria-label="Notifiche"></button></header>
      <main class="content" id="view"></main>
    </div></div>`;
  $('#burger').onclick = () => { $('#side').classList.add('open'); const s = document.createElement('div'); s.className = 'scrim'; s.onclick = () => { $('#side').classList.remove('open'); s.remove(); }; document.body.appendChild(s); };
  $('#bell').onclick = toggleNotifs;
  renderChrome();
}
function toggleNotifs() {
  const ex = $('.notif-pop'); if (ex) { ex.remove(); return; }
  const pop = document.createElement('div'); pop.className = 'notif-pop';
  pop.innerHTML = `<div class="row" style="padding:12px 16px;border-bottom:1px solid var(--line)"><b>Notifiche</b><span class="spacer"></span><button class="btn small ghost" id="mark-all">Segna tutte come lette</button></div>` +
    (S.notifs.length ? S.notifs.map((n) => `<a class="it ${n.read ? '' : 'unread'}" href="${esc(n.link || '#/')}" data-id="${n.id}"><div class="small"><b>${esc(n.title)}</b></div><div class="small muted">${esc(n.body || '')}</div><div class="tiny faint">${fmtDT(n.created_at)}</div></a>`).join('') : '<div class="empty">Nessuna notifica</div>');
  document.body.appendChild(pop);
  pop.addEventListener('click', async (e) => {
    const a = e.target.closest('a.it');
    if (a) { await sb.from('notifications').update({ read: true }).eq('id', a.dataset.id); pop.remove(); loadNotifs(); }
  });
  $('#mark-all', pop).onclick = async () => { await sb.from('notifications').update({ read: true }).eq('read', false); pop.remove(); loadNotifs(); };
  setTimeout(() => document.addEventListener('click', function h(e) { if (!pop.contains(e.target) && e.target.id !== 'bell' && !e.target.closest('#bell')) { pop.remove(); document.removeEventListener('click', h); } }), 0);
}
export function setTitle(t, sub = '') { $('#page-title').innerHTML = `<h1>${esc(t)}</h1>${sub ? `<p>${sub}</p>` : ''}`; document.title = `${t} · POMODORO`; }

let cleanup = null, renderChain = Promise.resolve();
// le pagine si disegnano una alla volta, così due navigazioni rapide non si sovrappongono
function render() { renderChain = renderChain.then(doRender, doRender); return renderChain; }
async function doRender() {
  if (!S.me) return;
  $('#side')?.classList.remove('open'); $('.scrim')?.remove(); $('.notif-pop')?.remove();
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  renderChrome();
  const r = route();
  const fn = pages[r.name] || pages[''];
  const view = $('#view'); view.innerHTML = '<div class="empty">Caricamento…</div>';
  try { cleanup = (await fn(view, r.args)) || null; } catch (e) { fail(e); view.innerHTML = `<div class="alert">${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
export const rerender = render;

/* ---------- auth ---------- */
function loginView(msg = '') {
  $('#app').innerHTML = `<div class="login"><div class="box">
    <img src="assets/logo.png" alt=""><div class="word">POMODORO</div><div class="sub">PRIN Hybrid 2026 · Area consorzio</div>
    <div class="card"><div class="tabs" role="tablist"><button class="on" data-t="in">Accedi</button><button data-t="up">Primo accesso</button><button data-t="reset">Recupera password</button></div>
    <form id="auth-form">
      <label class="field"><span>Email istituzionale</span><input type="email" name="email" required autocomplete="email"></label>
      <label class="field" id="pw-field"><span>Password</span><input type="password" name="password" minlength="8" autocomplete="current-password"></label>
      <p class="tiny muted" id="auth-hint">Accedi con l'email registrata nel consorzio.</p>
      <button class="btn primary" type="submit" id="auth-btn">Accedi</button>
      ${msg ? `<div class="alert info">${esc(msg)}</div>` : ''}
    </form></div></div></div>`;
  let mode = 'in';
  const hints = { in: "Accedi con l'email registrata nel consorzio.", up: "Scegli una password (almeno 8 caratteri). Funziona solo se il tuo indirizzo è già registrato dal PI o dal responsabile di unità.", reset: 'Riceverai un link per impostare una nuova password.' };
  const labels = { in: 'Accedi', up: 'Crea il mio accesso', reset: 'Invia link' };
  $$('.tabs button').forEach((b) => b.onclick = () => {
    mode = b.dataset.t; $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $('#pw-field').style.display = mode === 'reset' ? 'none' : ''; $('#auth-hint').textContent = hints[mode]; $('#auth-btn').textContent = labels[mode];
  });
  $('#auth-form').onsubmit = async (e) => {
    e.preventDefault(); const f = formData(e.target); const btn = $('#auth-btn'); btn.disabled = true;
    try {
      const redirect = location.origin + location.pathname;
      if (mode === 'in') { const { error } = await sb.auth.signInWithPassword({ email: f.email, password: f.password }); if (error) throw error; }
      else if (mode === 'up') {
        const { data, error } = await sb.auth.signUp({ email: f.email, password: f.password, options: { emailRedirectTo: redirect } });
        if (error) throw new Error(/registrato|Database error/i.test(error.message) ? "Questo indirizzo non è registrato nel consorzio o la richiesta non è ancora stata approvata dal PI. Chiedi al tuo responsabile di unità." : error.message);
        if (!data.session) loginView('Controlla la posta: ti abbiamo inviato un link per confermare l’indirizzo.');
      } else { const { error } = await sb.auth.resetPasswordForEmail(f.email, { redirectTo: redirect + '#/profilo' }); if (error) throw error; toast('Link inviato, controlla la posta'); }
    } catch (err) { fail(err); } finally { btn.disabled = false; }
  };
}

async function boot(session) {
  S.session = session;
  if (!session) return loginView();
  try { await loadCore(); } catch (e) { fail(e); return loginView(); }
  if (!S.me) { await sb.auth.signOut(); return loginView('Il tuo account non è collegato a una persona del consorzio.'); }
  shell(); await render(); loadNotifs(); initPush();
  sb.channel('me-notifs').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `person_id=eq.${S.me.id}` }, (p) => { S.notifs.unshift(p.new); renderChrome(); toast(p.new.title); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async (p) => {
      if (p.new.author === S.me.id) return;
      if (route().name === 'chat' && (route().args[0] || 'generale') === p.new.channel_id) return;
      if (!S.channels.some((c) => c.id === p.new.channel_id)) await loadChannels().catch(() => {});
      if (S.prefs[p.new.channel_id]?.muted) return;
      S.unreadChans[p.new.channel_id] = (S.unreadChans[p.new.channel_id] || 0) + 1; renderChrome();
    }).subscribe();
}
export async function signOut() { await disablePush().catch(() => {}); await sb.auth.signOut(); location.hash = ''; location.reload(); }

window.addEventListener('hashchange', render);
// Le chiamate a Supabase non vanno attese dentro onAuthStateChange: si rinviano con setTimeout.
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') { setTimeout(() => boot(session).then(() => { location.hash = '#/profilo'; toast('Imposta la nuova password nel profilo'); })); return; }
  if (ev === 'SIGNED_OUT') { S.me = null; S.session = null; loginView(); return; }
  if (ev === 'INITIAL_SESSION' || (ev === 'SIGNED_IN' && !S.me)) setTimeout(() => boot(session));
  else if (session) S.session = session;
});
