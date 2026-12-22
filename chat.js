import { sb, S, $, $$, esc, fmtDT, toast, fail, q, modal, formData, opt, unit, person, isPI, avatar, setTitle, loadChannels, renderChrome, ICON } from './app.js';

const EMOJI = ['👍', '❤️', '😂', '🎉', '👏', '🙏', '✅', '👀', '🔥', '🤔', '😮', '😢', '🚀', '💡', '⚠️', '❌', '➕', '💯', '☕', '🍅', '📜', '🔬', '📅', '👋'];
const PAGE = 60;
const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  smile: ic('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>'), reply: ic('<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5"/>'),
  pin: ic('<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>'), save: ic('<path d="M7 4h10v16l-5-4-5 4z"/>'), more: ic('<path d="M5 12h.01M12 12h.01M19 12h.01"/>'),
  search: ic('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'), star: ic('<path d="M12 4l2.4 5 5.6.8-4 3.9.9 5.5L12 16.6 7.1 19.200l.9-5.5-4-3.900 5.600-.8z"/>'),
  mute: ic('<path d="M6 16V11a6 6 0 0 1 9-5.200M18 11v5l2 2H8M10 21h4M4 4l16 16"/>'), gear: ic('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  clip: ic('<path d="M19 11l-7.500 7.500a4 4 0 0 1-6-6L13 5a2.700 2.700 0 0 1 4 4l-7.500 7.500a1.300 1.300 0 0 1-2-2L14 8"/>'), at: ic('<circle cx="12" cy="12" r="4"/><path d="M16 12v1.500a2.500 2.500 0 0 0 5 0V12a9 9 0 1 0-4 7.500"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'), send: ic('<path d="M4 12l16-8-6 16-3-7z"/>'), lock: '🔒',
};
const btn = (act, icon, label, on = false) => `<button type="button" class="cb ${on ? 'on' : ''}" data-act="${act}" title="${label}" aria-label="${label}">${icon}</button>`;
const activePeople = () => S.people.filter((p) => p.active && p.approved);
const membersOf = (id) => S.members.filter((m) => m.channel_id === id).map((m) => person(m.person_id)).filter(Boolean);
const dmOthers = (c) => { const o = membersOf(c.id).filter((p) => p.id !== S.me.id); return o.length ? o : [S.me]; };
export const chanName = (c) => !c ? 'canale' : c.kind === 'dm' ? dmOthers(c).map((p) => p.full_name).join(', ') : c.name;
const hash = (c) => c.kind === 'dm' ? '' : c.is_private ? I.lock + ' ' : '# ';
const canManage = (c) => c.kind !== 'dm' && (isPI() || c.created_by === S.me.id);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* testo: grassetto, corsivo, codice, citazioni, link e menzioni */
function fmt(body, term = '') {
  const keep = []; const hold = (h) => `\u0001${keep.push(h) - 1}\u0002`;
  const names = [...S.people.map((p) => p.full_name), ...S.units.map((u) => u.id), 'tutti'].sort((a, b) => b.length - a.length).map((n) => reEsc(esc(n))).join('|');
  let t = esc(String(body).replace(/[\u0001\u0002]/g, ''));
  t = t.replace(/```\n?([\s\S]+?)```/g, (_, c) => hold(`<pre>${c}</pre>`)).replace(/`([^`\n]+)`/g, (_, c) => hold(`<code>${c}</code>`));
  t = t.replace(/https?:\/\/(?:(?!&lt;|&gt;|&quot;)[^\s<\u0001])+/g, (u) => { const tail = (u.match(/[.,;:!?)]+$/) || [''])[0]; const url = u.slice(0, u.length - tail.length); return hold(`<a href="${url}" target="_blank" rel="noopener">${url}</a>`) + tail; });
  t = t.replace(new RegExp(`@(${names})(?![\\w-])`, 'g'), (_, n) => hold(`<span class="mention">@${n}</span>`));
  if (term) for (const w of term.split(/\s+/).filter((x) => x.length > 1)) t = t.replace(new RegExp(reEsc(esc(w)), 'gi'), (x) => hold(`<mark>${x}</mark>`));
  t = t.replace(/(^|[\s(])\*\*?([^*\n]+)\*\*?(?=$|[\s.,;:!?)])/gm, '$1<b>$2</b>').replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s.,;:!?)])/gm, '$1<i>$2</i>').replace(/(^|[\s(])~([^~\n]+)~(?=$|[\s.,;:!?)])/gm, '$1<s>$2</s>');
  t = t.replace(/^&gt; ?(.*)$/gm, '<span class="quote">$1</span>').replace(/^[-•] (.*)$/gm, '&nbsp;•&nbsp; $1');
  for (let k = 0; k < 4 && /\u0001/.test(t); k++) t = t.replace(/\u0001(\d+)\u0002/g, (_, i) => keep[+i]);
  return t;
}
function mentionsIn(body) {
  const set = new Set();
  activePeople().forEach((p) => { if (body.includes('@' + p.full_name)) set.add(p.id); });
  S.units.forEach((u) => { if (new RegExp(`@${reEsc(u.id)}(?![\\w-])`).test(body)) activePeople().filter((p) => p.unit_id === u.id).forEach((p) => set.add(p.id)); });
  if (/@tutti(?!\w)/.test(body)) activePeople().forEach((p) => set.add(p.id));
  set.delete(S.me.id); return [...set];
}
const time = (d) => new Date(d).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const dayOf = (d) => { const x = new Date(d), n = new Date(), y = new Date(); y.setDate(y.getDate() - 1); return x.toDateString() === n.toDateString() ? 'Oggi' : x.toDateString() === y.toDateString() ? 'Ieri' : x.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', ...(x.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }); };
const size = (b) => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB';

const urls = new Map();
async function hydrateFiles(root) {
  const els = $$('[data-file]:not([data-ok])', root); if (!els.length) return;
  const need = [...new Set(els.map((e) => e.dataset.file))].filter((p) => !(urls.get(p)?.exp > Date.now()));
  if (need.length) { const { data } = await sb.storage.from('chat').createSignedUrls(need, 3600); (data || []).forEach((d) => d.signedUrl && urls.set(d.path, { url: d.signedUrl, exp: Date.now() + 3000000 })); }
  els.forEach((e) => { const u = urls.get(e.dataset.file)?.url; if (!u) return; e.dataset.ok = 1; e.href = u; const img = $('img', e); if (img) img.src = u; });
}
const filesHtml = (m) => (m.attachments || []).length ? `<div class="files">${m.attachments.map((f) => /^image\/(png|jpe?g|gif|webp)$/.test(f.type || '')
  ? `<a class="fimg" data-file="${esc(f.path)}" target="_blank" rel="noopener"><img alt="${esc(f.name)}"></a>` : `<a class="ffile" data-file="${esc(f.path)}" target="_blank" rel="noopener">${I.clip}<span><b>${esc(f.name)}</b><small>${size(f.size || 0)}</small></span></a>`).join('')}</div>` : '';

export async function chatPage(view, args) {
  await loadChannels();
  const first = args[0] || 'generale', special = first.startsWith('_') ? first : null;
  const ch = special ? null : S.channels.find((c) => c.id === first);
  if (!special && !ch) { setTitle('Chat'); view.innerHTML = '<div class="empty">Questo canale non esiste o non ne fai parte. <a href="#/chat/generale">Vai a #generale</a></div>'; return; }
  let saved = new Set((await q(sb.from('message_saved').select('message_id'))).map((x) => x.message_id));
  let msgs = [], reacts = [], pins = [], hasMore = false, thread = null, replies = [], panel = null, lastRead = null, flash = null;
  setTitle('Chat', special ? { _cerca: 'Ricerca', _menzioni: 'Menzioni', _salvati: 'Messaggi salvati', _thread: 'Le tue conversazioni' }[special] : esc(hash(ch) + chanName(ch)));

  view.innerHTML = `<div class="chat ${args.length ? '' : 'show-chans'}" id="chat"><aside class="chans" aria-label="Canali"></aside><section class="pane"></section><aside class="side-panel" hidden></aside></div>`;
  const root = $('#chat', view), side = $('.chans', root), pane = $('.pane', root), sp = $('.side-panel', root);

  /* ----- barra dei canali ----- */
  const link = (c) => { const n = S.unreadChans[c.id], pr = S.prefs[c.id] || {}; const o = c.kind === 'dm' ? dmOthers(c) : null;
    return `<a href="#/chat/${c.id}" title="${esc(chanName(c))}" class="${c.id === ch?.id ? 'on' : ''} ${n ? 'unread' : ''} ${pr.muted ? 'muted-ch' : ''}">${o ? avatar(o[0], 20) : ''}<span class="cn">${hash(c)}${esc(chanName(c))}</span>${n && c.id !== ch?.id ? `<span class="count">${n}</span>` : ''}</a>`; };
  const drawSide = () => {
    if (document.activeElement?.id === 'cs') return;
    const live = S.channels.filter((c) => !c.archived), star = live.filter((c) => S.prefs[c.id]?.starred), rest = live.filter((c) => !S.prefs[c.id]?.starred);
    const grp = (t, list, add = '') => list.length || add ? `<div class="grp"><span>${t}</span>${add}</div>${list.map(link).join('')}` : '';
    const arch = S.channels.filter((c) => c.archived), top = side.scrollTop, term = $('#cs', side)?.value || '';
    side.innerHTML = `<form id="csf" role="search"><input type="search" id="cs" placeholder="Cerca nei messaggi" aria-label="Cerca nei messaggi" value="${esc(term)}"></form>
      ${[['_menzioni', I.at, 'Menzioni'], ['_thread', I.reply, 'Conversazioni'], ['_salvati', I.save, 'Salvati']].map(([k, i, l]) => `<a class="sp ${special === k ? 'on' : ''}" href="#/chat/${k}">${i}<span class="cn">${l}</span></a>`).join('')}
      ${grp('Preferiti', star)}${grp('Canali', rest.filter((c) => ['general', 'social', 'custom', 'event'].includes(c.kind)), `<button class="cb" id="addch" title="Aggiungi canale" aria-label="Aggiungi canale">${I.plus}</button>`)}
      <button class="addch" id="addch2">${I.plus} Aggiungi canale</button>
      ${grp('Messaggi diretti', rest.filter((c) => c.kind === 'dm'), `<button class="cb" id="adddm" title="Nuovo messaggio diretto" aria-label="Nuovo messaggio diretto">${I.plus}</button>`)}
      ${grp('Task', rest.filter((c) => c.kind === 'task'))}${arch.length ? `<details><summary class="grp">Archiviati (${arch.length})</summary>${arch.map(link).join('')}</details>` : ''}`;
    side.scrollTop = top;
    $('#csf', side).onsubmit = (e) => { e.preventDefault(); const t = $('#cs', side).value.trim(); if (t) location.hash = `#/chat/_cerca/${encodeURIComponent(t)}${ch ? '' : ''}`; };
    $('#addch', side).onclick = $('#addch2', side).onclick = newChannel; $('#adddm', side).onclick = newDM;
  };

  /* ----- un messaggio ----- */
  const reactHtml = (id) => { const by = {}; reacts.filter((r) => r.message_id === id).forEach((r) => (by[r.emoji] ||= []).push(r.person_id)); const e = Object.entries(by);
    return e.length ? `<div class="reacts">${e.map(([em, ps]) => `<button type="button" class="${ps.includes(S.me.id) ? 'mine' : ''}" data-em="${esc(em)}" title="${esc(ps.map((p) => person(p)?.full_name || '?').join(', '))}">${esc(em)} ${ps.length}</button>`).join('')}<button type="button" data-act="emoji" aria-label="Aggiungi reazione">${I.smile}</button></div>` : ''; };
  const msgHtml = (m, { compact = false, inThread = false, where = false, term = '' } = {}) => {
    const a = person(m.author), pinned = pins.some((p) => p.message_id === m.id), c = where ? S.channels.find((x) => x.id === m.channel_id) : null;
    return `<div class="msg ${compact ? 'compact' : ''} ${(m.mentions || []).includes(S.me.id) ? 'me-mentioned' : ''} ${flash === m.id ? 'flash' : ''}" data-id="${m.id}" ${where ? 'data-go="1" tabindex="0" role="link"' : ''}>
      ${compact ? `<span class="ctime">${time(m.created_at)}</span>` : avatar(a, inThread ? 28 : 36)}
      <div class="b">${compact ? '' : `<div class="meta"><b>${esc(a?.full_name || '?')}</b>${where ? `${fmtDT(m.created_at)} · ${c ? esc(hash(c) + chanName(c)) : ''}${m.parent_id ? ' · in un thread' : ''}` : time(m.created_at)}</div>`}
        ${pinned && !where ? `<div class="flag">${I.pin} Fissato</div>` : ''}${m.body ? `<div class="txt ${m.deleted_at ? 'deleted' : ''}">${fmt(m.body, term)}${m.edited_at && !m.deleted_at ? ' <small class="faint">(modificato)</small>' : ''}</div>` : ''}${filesHtml(m)}
        ${where ? '' : reactHtml(m.id)}${!where && !inThread && m.reply_count ? `<button type="button" class="threadlink" data-act="thread">${I.reply} ${m.reply_count} ${m.reply_count === 1 ? 'risposta' : 'risposte'}<span>ultima ${fmtDT(m.last_reply_at)}</span></button>` : ''}</div>
      ${where || m.deleted_at ? '' : `<div class="tools">${btn('up', '👍', 'Mi piace')}${btn('emoji', I.smile, 'Aggiungi reazione')}${inThread ? '' : btn('thread', I.reply, 'Rispondi')}${btn('save', I.save, saved.has(m.id) ? 'Togli dai salvati' : 'Salva per dopo', saved.has(m.id))}${btn('more', I.more, 'Altro')}</div>`}</div>`;
  };
  const find = (id) => msgs.find((m) => m.id === id) || replies.find((m) => m.id === id) || (thread?.id === id ? thread : null);

  function popover(anchor, html) {
    $('.cpop')?.remove(); const p = document.createElement('div'); p.className = 'cpop'; p.innerHTML = html; document.body.appendChild(p);
    const r = anchor.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(r.right - p.offsetWidth, innerWidth - p.offsetWidth - 8)) + 'px'; p.style.top = (r.bottom + p.offsetHeight + 8 > innerHeight ? Math.max(8, r.top - p.offsetHeight - 4) : r.bottom + 4) + 'px';
    setTimeout(() => document.addEventListener('click', function h(e) { p.remove(); document.removeEventListener('click', h); }), 0); return p;
  }
  const react = async (id, em) => {
    const mine = reacts.find((r) => r.message_id === id && r.person_id === S.me.id && r.emoji === em);
    try {
      if (mine) { await q(sb.from('message_reactions').delete().match({ message_id: id, person_id: S.me.id, emoji: em })); reacts = reacts.filter((r) => r !== mine); }
      else { await q(sb.from('message_reactions').insert({ message_id: id, person_id: S.me.id, emoji: em })); addReact({ message_id: id, person_id: S.me.id, emoji: em }); }
      redraw();
    } catch (e) { fail(e); }
  };
  const addReact = (r) => { if (!reacts.some((x) => x.message_id === r.message_id && x.person_id === r.person_id && x.emoji === r.emoji)) reacts.push(r); };
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('.msg'); if (!el) return; const id = el.dataset.id;
    if (el.dataset.go) { if (!e.target.closest('a')) go(id); return; }
    const em = e.target.closest('[data-em]'); if (em) return react(id, em.dataset.em);
    const b = e.target.closest('[data-act]');
    if (!b) { if (!e.target.closest('a')) { $$('.msg.act', root).forEach((x) => x !== el && x.classList.remove('act')); el.classList.toggle('act'); } return; }
    const m = find(id), act = b.dataset.act; if (!m) return;
    if (act === 'up') react(id, '👍');
    if (act === 'emoji') popover(b, `<div class="emojis">${EMOJI.map((x) => `<button type="button" data-e="${x}">${x}</button>`).join('')}</div>`).onclick = (ev) => { const x = ev.target.closest('[data-e]'); if (x) react(id, x.dataset.e); };
    if (act === 'thread') openThread(m);
    if (act === 'save') { try { if (saved.has(id)) { await q(sb.from('message_saved').delete().match({ person_id: S.me.id, message_id: id })); saved.delete(id); toast('Tolto dai salvati'); } else { await q(sb.from('message_saved').insert({ person_id: S.me.id, message_id: id })); saved.add(id); toast('Salvato: lo trovi in «Salvati»'); } redraw(); } catch (er) { fail(er); } }
    if (act === 'more') {
      const isPin = pins.some((p) => p.message_id === id), mine = m.author === S.me.id;
      popover(b, `<div class="menu"><button data-m="pin">${isPin ? 'Togli dai fissati' : 'Fissa nel canale'}</button><button data-m="link">Copia link al messaggio</button><button data-m="copy">Copia testo</button>${mine ? '<button data-m="edit">Modifica</button>' : ''}${mine || isPI() ? '<button data-m="del" class="bad">Elimina</button>' : ''}</div>`).onclick = async (ev) => {
        const k = ev.target.closest('[data-m]')?.dataset.m;
        try {
          if (k === 'pin') { if (isPin) { await q(sb.from('message_pins').delete().eq('message_id', id)); pins = pins.filter((p) => p.message_id !== id); } else { await q(sb.from('message_pins').insert({ message_id: id, channel_id: m.channel_id, pinned_by: S.me.id })); if (!pins.some((p) => p.message_id === id)) pins.push({ message_id: id }); } drawHead(); redraw(); }
          if (k === 'link') { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#/chat/${m.channel_id}/${id}`); toast('Link copiato'); }
          if (k === 'copy') { await navigator.clipboard.writeText(m.body); toast('Testo copiato'); }
          if (k === 'edit') editMsg(m);
          if (k === 'del') modal({ title: 'Eliminare il messaggio?', body: `<p class="small">${m.reply_count ? 'Le risposte nel thread restano, al posto del messaggio comparirà «Messaggio eliminato».' : 'Il messaggio viene eliminato per tutti.'}</p>`, foot: '<button class="btn" data-close>Annulla</button><button class="btn danger" id="dy">Elimina</button>',
            onMount: (x, close) => $('#dy', x).onclick = async () => { try { await q(sb.rpc('delete_message', { p_id: id })); close(); if (m.reply_count) Object.assign(m, { body: 'Messaggio eliminato', attachments: [], mentions: [], deleted_at: new Date().toISOString() }); else dropMsg(id); redraw(); } catch (er) { fail(er); } } });
        } catch (er) { fail(er); }
      };
    }
  });
  root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.go) go(e.target.dataset.id); });
  const dropMsg = (id) => { const r = replies.find((x) => x.id === id); msgs = msgs.filter((x) => x.id !== id); replies = replies.filter((x) => x.id !== id); if (thread?.id === id) closePanel(); return r; };
  const editMsg = (m) => modal({ title: 'Modifica messaggio', body: `<textarea id="et" style="min-height:140px" aria-label="Testo">${esc(m.body)}</textarea>`, foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="es">Salva</button>',
    onMount: (x, close) => $('#es', x).onclick = async () => { const body = $('#et', x).value.trim(); if (!body && !(m.attachments || []).length) return toast('Il messaggio è vuoto', true); try { const r = await q(sb.from('messages').update({ body, mentions: mentionsIn(body) }).eq('id', m.id).select()); Object.assign(m, r[0]); close(); redraw(); } catch (e) { fail(e); } } });
  let results = [], resTerm = '';
  const go = (id) => { const m = results.find((x) => x.id === id); if (m) location.hash = `#/chat/${m.channel_id}/${m.id}`; };

  /* ----- composizione ----- */
  function composer(host, { placeholder, key, parent = null, target }) {
    host.innerHTML = `<form class="composer"><div class="pend"></div><div class="cbox"><textarea rows="1" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></textarea>
      <div class="cbar"><button type="button" class="cb" data-c="file" title="Allega file" aria-label="Allega file">${I.clip}</button><button type="button" class="cb" data-c="emoji" title="Emoji" aria-label="Emoji">${I.smile}</button><button type="button" class="cb" data-c="at" title="Menziona" aria-label="Menziona">${I.at}</button><button type="button" class="cb" data-c="b" title="Grassetto" aria-label="Grassetto"><b>B</b></button><button type="button" class="cb" data-c="i" title="Corsivo" aria-label="Corsivo"><i>I</i></button><button type="button" class="cb" data-c="code" title="Codice" aria-label="Codice">&lt;/&gt;</button><span class="spacer"></span><button class="btn primary small send" type="submit" aria-label="Invia">${I.send} Invia</button></div></div><input type="file" multiple hidden></form>`;
    const f = $('form', host), ta = $('textarea', host), inp = $('input[type=file]', host), pend = $('.pend', host); let files = [], pop = null, sel = 0, items = [];
    const dk = 'draft-' + key; ta.value = sessionStorage.getItem(dk) || '';
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 200) + 'px'; }; if (ta.value) setTimeout(grow);
    const drawFiles = () => { pend.innerHTML = files.map((x, i) => `<span class="badge">${esc(x.name)} · ${size(x.size)} <button type="button" data-x="${i}" aria-label="Togli ${esc(x.name)}">✕</button></span>`).join(''); };
    const addFiles = (list) => { for (const x of list) { if (x.size > 26214400) toast(`${x.name} supera 25 MB`, true); else files.push(x); } drawFiles(); };
    pend.onclick = (e) => { const x = e.target.closest('[data-x]'); if (x) { files.splice(+x.dataset.x, 1); drawFiles(); } };
    inp.onchange = () => { addFiles(inp.files); inp.value = ''; };
    ta.addEventListener('paste', (e) => { if (e.clipboardData?.files?.length) { e.preventDefault(); addFiles(e.clipboardData.files); } });
    host.ondragover = (e) => e.preventDefault(); host.ondrop = (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); };
    const put = (a, b = '') => { const s = ta.selectionStart, z = ta.selectionEnd; ta.setRangeText(a + ta.value.slice(s, z) + b, s, z, 'end'); if (b && s === z) ta.selectionStart = ta.selectionEnd = s + a.length; ta.focus(); ta.dispatchEvent(new Event('input')); };
    $('.cbar', host).onclick = (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
      if (c === 'file') inp.click(); if (c === 'at') put('@'); if (c === 'b') put('*', '*'); if (c === 'i') put('_', '_'); if (c === 'code') put('`', '`');
      if (c === 'emoji') popover(b, `<div class="emojis">${EMOJI.map((x) => `<button type="button" data-e="${x}">${x}</button>`).join('')}</div>`).onclick = (ev) => { const x = ev.target.closest('[data-e]'); if (x) put(x.dataset.e); }; };
    const close = () => { pop?.remove(); pop = null; };
    const pick = (i) => { const before = ta.value.slice(0, ta.selectionStart).replace(/@([\p{L} .'-]{0,30})$/u, `@${items[i].label} `), after = ta.value.slice(ta.selectionStart); ta.value = before + after; ta.focus(); ta.selectionStart = ta.selectionEnd = before.length; close(); sessionStorage.setItem(dk, ta.value); };
    ta.addEventListener('input', () => {
      grow(); sessionStorage.setItem(dk, ta.value); close();
      const m = ta.value.slice(0, ta.selectionStart).match(/(?:^|\s)@([\p{L} .'-]{0,30})$/u); if (!m) return;
      const t = m[1].toLowerCase(), ppl = target.is_private ? membersOf(target.id) : activePeople();
      items = [...ppl.map((p) => ({ label: p.full_name, sub: unit(p.unit_id)?.name, p })), ...S.units.map((u) => ({ label: u.id, sub: 'tutta l’unità' })), { label: 'tutti', sub: 'tutto il canale' }].filter((x) => x.label.toLowerCase().includes(t)).slice(0, 8);
      if (!items.length) return; sel = 0; pop = document.createElement('div'); pop.className = 'mention-pop';
      pop.innerHTML = items.map((x, i) => `<button type="button" data-i="${i}" class="${i ? '' : 'on'}">${x.p ? avatar(x.p, 22) : ''}<span>${esc(x.label)}</span><span class="tiny muted">${esc(x.sub || '')}</span></button>`).join('');
      f.appendChild(pop); $$('button', pop).forEach((b) => b.onmousedown = (e) => { e.preventDefault(); pick(+b.dataset.i); });
    });
    ta.addEventListener('blur', () => setTimeout(close, 150));
    ta.addEventListener('keydown', (e) => {
      if (pop) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; $$('button', pop).forEach((b, i) => b.classList.toggle('on', i === sel)); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(sel); return; }
        if (e.key === 'Escape') { close(); return; }
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); }
    });
    f.onsubmit = async (e) => {
      e.preventDefault(); const body = ta.value.trim(); if (!body && !files.length) return; if (body.length > 8000) return toast('Messaggio troppo lungo (massimo 8.000 caratteri)', true);
      const sb1 = $('.send', f); if (sb1.disabled) return; sb1.disabled = true;
      try {
        const att = [];
        for (const x of files) { const path = `${target.id}/${crypto.randomUUID()}-${x.name.replace(/[^\w.\-]+/g, '_').slice(-80)}`; const { error } = await sb.storage.from('chat').upload(path, x); if (error) throw error; att.push({ path, name: x.name, size: x.size, type: x.type }); }
        const r = await q(sb.from('messages').insert({ channel_id: target.id, author: S.me.id, body, mentions: mentionsIn(body), attachments: att, parent_id: parent }).select());
        ta.value = ''; files = []; drawFiles(); grow(); sessionStorage.removeItem(dk); incoming(r[0], true);
      } catch (er) { fail(er); } finally { sb1.disabled = false; ta.focus(); }
    };
    return ta;
  }

  /* ----- pannello laterale: thread, fissati, dettagli ----- */
  function closePanel() { panel = null; thread = null; replies = []; sp.hidden = true; root.classList.remove('with-panel'); }
  const openPanel = (k, title, sub = '') => { panel = k; sp.hidden = false; root.classList.add('with-panel'); sp.innerHTML = `<div class="pane-head row"><div style="flex:1;min-width:0"><b>${title}</b>${sub ? `<div class="tiny muted">${sub}</div>` : ''}</div><button class="cb" id="px" aria-label="Chiudi">${ICON.x}</button></div><div class="msgs" id="pm"></div><div id="pc"></div>`; $('#px', sp).onclick = closePanel; };
  async function openThread(m) {
    openPanel('thread', 'Thread', esc(hash(ch) + chanName(ch))); thread = m;
    try {
      const list = await q(sb.from('messages').select('*').eq('parent_id', m.id).order('created_at').limit(500)); if (thread !== m) return;
      replies = list; await loadReacts(list.map((x) => x.id)); drawThread(true);
      if (!ch.archived) { const ta = composer($('#pc', sp), { placeholder: 'Rispondi…', key: 't-' + m.id, parent: m.id, target: ch }); if (matchMedia('(min-width:761px)').matches) ta.focus(); }
    } catch (e) { fail(e); }
  }
  const drawThread = (end) => { const b = $('#pm', sp); if (!b || !thread) return; const near = end || b.scrollHeight - b.scrollTop - b.clientHeight < 80, top = b.scrollTop;
    b.innerHTML = msgHtml(thread, { inThread: true }) + `<div class="sepline"><span>${replies.length ? `${replies.length} ${replies.length === 1 ? 'risposta' : 'risposte'}` : 'Nessuna risposta'}</span></div>` + replies.map((m) => msgHtml(m, { inThread: true })).join(''); hydrateFiles(b); b.scrollTop = near ? b.scrollHeight : top; const f = flash && $(`[data-id="${flash}"]`, b); if (f && end) f.scrollIntoView({ block: 'center' }); };
  async function showPins() {
    openPanel('pins', 'Messaggi fissati'); const b = $('#pm', sp); results = pins.length ? await q(sb.from('messages').select('*').in('id', pins.map((p) => p.message_id)).order('created_at', { ascending: false })) : [];
    b.innerHTML = results.map((m) => msgHtml(m, { where: true })).join('') || '<div class="empty">Nessun messaggio fissato. Usa «Altro» su un messaggio per fissarlo.</div>'; hydrateFiles(b);
  }
  function showInfo() {
    openPanel('info', 'Dettagli del canale'); const b = $('#pm', sp), mem = ch.is_private ? membersOf(ch.id) : activePeople(), man = canManage(ch);
    b.innerHTML = `${ch.kind === 'dm' ? '' : `<form id="cif" class="stack" style="gap:10px"><label class="field"><span>Nome</span><input type="text" name="name" maxlength="60" required value="${esc(ch.name)}" ${man ? '' : 'disabled'}></label><label class="field"><span>Descrizione</span><textarea name="description" ${man ? '' : 'disabled'} style="min-height:60px">${esc(ch.description || '')}</textarea></label>${man ? '<button class="btn small primary" style="align-self:flex-start">Salva</button>' : ''}</form>`}
      <p class="small muted">${ch.kind === 'dm' ? 'Conversazione visibile solo ai partecipanti.' : ch.is_private ? 'Canale privato: lo vede solo chi ne fa parte.' : 'Canale pubblico: lo vede tutto il consorzio.'}</p>
      <div><b class="small">Persone (${mem.length})</b>${mem.map((p) => `<div class="row small" style="padding:5px 0">${avatar(p, 24)}<span style="flex:1">${esc(p.full_name)}</span>${ch.is_private && man && p.id !== S.me.id ? `<button class="btn small ghost" data-kick="${p.id}">Togli</button>` : ''}</div>`).join('')}</div>
      ${ch.is_private && man ? `<div class="row" style="flex-wrap:nowrap"><select id="am" aria-label="Persona da aggiungere">${opt('', 'Aggiungi una persona…')}${activePeople().filter((p) => !mem.includes(p)).map((p) => opt(p.id, p.full_name)).join('')}</select></div>` : ''}
      <div class="row">${ch.is_private && ch.kind !== 'dm' && ch.created_by !== S.me.id ? '<button class="btn small" id="leave">Esci dal canale</button>' : ''}${man && ch.id !== 'generale' ? `<button class="btn small" id="arch">${ch.archived ? 'Riapri il canale' : 'Archivia il canale'}</button>` : ''}</div>`;
    const again = async () => { await loadChannels(); drawSide(); drawHead(); showInfo(); };
    const doit = (p, msg) => p.then(() => { toast(msg); return again(); }).catch(fail);
    $('#cif', b)?.addEventListener('submit', (e) => { e.preventDefault(); const f = formData(e.target); doit(q(sb.from('channels').update({ name: f.name.trim(), description: f.description }).eq('id', ch.id)).then(() => Object.assign(ch, f)), 'Canale aggiornato'); });
    $$('[data-kick]', b).forEach((x) => x.onclick = () => doit(q(sb.from('channel_members').delete().match({ channel_id: ch.id, person_id: x.dataset.kick })), 'Persona tolta dal canale'));
    $('#am', b)?.addEventListener('change', (e) => e.target.value && doit(q(sb.from('channel_members').insert({ channel_id: ch.id, person_id: e.target.value })), 'Persona aggiunta'));
    $('#leave', b)?.addEventListener('click', async () => { try { await q(sb.from('channel_members').delete().match({ channel_id: ch.id, person_id: S.me.id })); location.hash = '#/chat/generale'; } catch (e) { fail(e); } });
    $('#arch', b)?.addEventListener('click', async () => { try { await q(sb.from('channels').update({ archived: !ch.archived }).eq('id', ch.id)); toast(ch.archived ? 'Canale riaperto' : 'Canale archiviato: i messaggi restano consultabili'); ch.archived = !ch.archived; await loadChannels(); drawSide(); drawMain(); } catch (e) { fail(e); } });
  }

  /* ----- nuovi canali e messaggi diretti ----- */
  const pplChecks = (name) => `<div class="checks">${activePeople().filter((p) => p.id !== S.me.id).map((p) => `<label><input type="checkbox" data-multi name="${name}" value="${p.id}">${esc(p.full_name)}</label>`).join('')}</div>`;
  function newChannel() {
    modal({ title: 'Aggiungi canale', body: `<form id="nc" class="form-grid"><label class="field full"><span>Nome</span><input type="text" name="name" required maxlength="60" placeholder="es. misure a Sesto"></label><label class="field full"><span>A cosa serve (facoltativo)</span><input type="text" name="description"></label>
      <label class="full row" style="gap:8px"><input type="checkbox" name="priv"> Canale privato, visibile solo a chi aggiungo</label><div class="field full" id="ncm" hidden><span>Persone</span>${pplChecks('members')}</div></form>`, foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="ncs">Crea canale</button>',
      onMount: (x, close) => { const f = $('#nc', x); f.priv.onchange = () => { $('#ncm', x).hidden = !f.priv.checked; }; const save = async (e) => { e?.preventDefault(); const d = formData(f); if (!d.name) return toast('Serve un nome', true); try { const id = await q(sb.rpc('create_channel', { p_name: d.name, p_description: d.description || '', p_private: d.priv, p_members: d.members || [] })); close(); location.hash = `#/chat/${id}`; } catch (er) { fail(er); } }; f.onsubmit = save; $('#ncs', x).onclick = save; } });
  }
  function newDM() {
    modal({ title: 'Nuovo messaggio diretto', body: `<form id="nd"><div class="field"><span>Con chi vuoi parlare? Puoi scegliere più persone.</span>${pplChecks('people')}</div></form>`, foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="nds">Apri</button>',
      onMount: (x, close) => $('#nds', x).onclick = async () => { const d = formData($('#nd', x)); if (!d.people?.length) return toast('Scegli almeno una persona', true); try { const id = await q(sb.rpc('open_dm', { p_people: d.people })); close(); location.hash = `#/chat/${id}`; } catch (er) { fail(er); } } });
  }

  /* ----- viste speciali: ricerca, menzioni, salvati, conversazioni ----- */
  const backBtn = '<button class="btn small mob" id="bk" aria-label="Elenco canali">‹ Canali</button>';
  const bindBack = () => { $('#bk', pane).onclick = () => root.classList.add('show-chans'); };
  async function specialView() {
    const title = { _cerca: 'Cerca nei messaggi', _menzioni: 'Dove ti hanno menzionato', _salvati: 'Messaggi salvati', _thread: 'Conversazioni a cui partecipi' }[special];
    let term = ''; try { term = decodeURIComponent(args[1] || ''); } catch {}
    pane.innerHTML = `<div class="pane-head row">${backBtn}<b>${title}</b></div>${special === '_cerca' ? `<form id="sf" class="searchbar"><input type="search" name="t" value="${esc(term)}" placeholder="Parole da cercare" aria-label="Parole da cercare"><select name="who" aria-label="Autore">${opt('', 'Chiunque')}${S.people.map((p) => opt(p.id, p.full_name)).join('')}</select><select name="where" aria-label="Canale">${opt('', 'Tutti i canali')}${S.channels.map((c) => opt(c.id, chanName(c))).join('')}</select><label class="row small" style="gap:5px"><input type="checkbox" name="files"> con file</label><button class="btn primary small">Cerca</button></form>` : ''}<div class="msgs" id="msgs"><div class="empty">Caricamento…</div></div>`;
    bindBack(); const box = $('#msgs', pane);
    const show = (list, empty) => { results = list; box.innerHTML = (list.length ? `<p class="tiny muted">${list.length === 100 ? 'I 100 più recenti' : `${list.length} ${list.length === 1 ? 'messaggio' : 'messaggi'}`} · clicca per aprirlo nel canale</p>` : '') + (list.map((m) => msgHtml(m, { where: true, term: resTerm })).join('') || `<div class="empty">${empty}</div>`); hydrateFiles(box); };
    const base = () => sb.from('messages').select('*').is('deleted_at', null).order('created_at', { ascending: false }).limit(100);
    if (special === '_cerca') {
      const f = $('#sf', pane), run = async () => { const d = formData(f); resTerm = d.t || ''; if (!d.t && !d.who && !d.where && !d.files) return show([], 'Scrivi una parola o scegli una persona o un canale.');
        let r = base(); for (const w of (d.t || '').split(/\s+/).filter(Boolean)) r = r.ilike('body', `%${w.replace(/[\\%_]/g, '\\$&')}%`); if (d.who) r = r.eq('author', d.who); if (d.where) r = r.eq('channel_id', d.where); if (d.files) r = r.neq('attachments', '[]');
        try { show(await q(r), 'Nessun messaggio trovato.'); } catch (e) { fail(e); } };
      f.onsubmit = (e) => { e.preventDefault(); run(); }; f.onchange = (e) => e.target.name !== 't' && run(); await run();
    } else if (special === '_menzioni') show(await q(base().contains('mentions', [S.me.id])), 'Nessuno ti ha ancora menzionato.');
    else if (special === '_salvati') show(saved.size ? await q(base().in('id', [...saved].slice(0, 100))) : [], 'Non hai messaggi salvati. Usa il segnalibro su un messaggio per ritrovarlo qui.');
    else { const mine = await q(sb.from('messages').select('parent_id').eq('author', S.me.id).not('parent_id', 'is', null).order('created_at', { ascending: false }).limit(300)); const ids = [...new Set(mine.map((x) => x.parent_id))].slice(0, 80);
      const own = await q(base().eq('author', S.me.id).gt('reply_count', 0)), oth = ids.length ? await q(base().in('id', ids)) : []; const all = [...new Map([...own, ...oth].map((m) => [m.id, m])).values()].sort((a, b) => new Date(b.last_reply_at) - new Date(a.last_reply_at)); show(all, 'Nessuna conversazione. Quando rispondi a un messaggio la ritrovi qui.'); $$('.msg', box).forEach((el) => { const m = all.find((x) => x.id === el.dataset.id); $('.b', el).insertAdjacentHTML('beforeend', `<div class="tiny muted">${m.reply_count} risposte · ultima ${fmtDT(m.last_reply_at)}</div>`); }); }
  }

  /* ----- canale ----- */
  const drawHead = () => { const h = $('#ph', pane); if (!h) return; const pr = S.prefs[ch.id] || {};
    h.innerHTML = `${backBtn}<div style="flex:1;min-width:0"><b class="chtitle">${esc(hash(ch) + chanName(ch))}</b><div class="tiny muted chdesc">${esc(ch.archived ? 'Canale archiviato, sola lettura' : ch.description || (ch.task_id ? 'Responsabile: ' + (unit(S.tasks.find((t) => t.id === ch.task_id)?.resp_unit)?.name || '-') : ch.is_private ? `${membersOf(ch.id).length} persone` : 'Tutto il consorzio'))}</div></div>
      ${btn('pins', `${I.pin}${pins.length ? `<small>${pins.length}</small>` : ''}`, 'Messaggi fissati')}${btn('star', I.star, pr.starred ? 'Togli dai preferiti' : 'Aggiungi ai preferiti', pr.starred)}${btn('mute', I.mute, pr.muted ? 'Riattiva notifiche' : 'Silenzia', pr.muted)}${btn('info', I.gear, 'Dettagli e persone')}`;
    bindBack();
    h.onclick = async (e) => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'pins') panel === 'pins' ? closePanel() : showPins().catch(fail); if (a === 'info') panel === 'info' ? closePanel() : showInfo();
      if (a === 'star' || a === 'mute') { const k = a === 'star' ? 'starred' : 'muted', v = !S.prefs[ch.id]?.[k]; try { await q(sb.from('channel_reads').upsert({ person_id: S.me.id, channel_id: ch.id, [k]: v })); S.prefs[ch.id] = { ...S.prefs[ch.id], [k]: v }; toast(a === 'star' ? (v ? 'Aggiunto ai preferiti' : 'Tolto dai preferiti') : (v ? 'Canale silenziato: ti avvisa solo se ti menzionano' : 'Notifiche riattivate')); drawHead(); drawSide(); } catch (er) { fail(er); } } };
  };
  const loadReacts = async (ids) => { if (!ids.length) return; (await q(sb.from('message_reactions').select('message_id,person_id,emoji').in('message_id', ids).limit(1000))).forEach(addReact); };
  const fetchRoots = async (before) => { let r = sb.from('messages').select('*').eq('channel_id', ch.id).is('parent_id', null).order('created_at', { ascending: false }).limit(PAGE); if (before) r = r.lt('created_at', before); const l = await q(r); hasMore = l.length === PAGE; await loadReacts(l.map((m) => m.id)); return l.reverse(); };
  const draw = (mode) => {
    const box = $('#msgs', pane); if (!box || special) return; const near = mode === 'end' || box.scrollHeight - box.scrollTop - box.clientHeight < 120, top = box.scrollTop, h0 = box.scrollHeight;
    let day = '', prev = null, marked = false;
    box.innerHTML = (hasMore ? '<button class="btn small" id="older" style="align-self:center">Mostra messaggi precedenti</button>' : '') + (msgs.length ? msgs.map((m) => {
      const d = dayOf(m.created_at), nd = d !== day; day = d; let s = nd ? `<div class="sepline"><span>${d}</span></div>` : '';
      if (!marked && lastRead && m.author !== S.me.id && new Date(m.created_at) > lastRead) { marked = true; s += '<div class="sepline new"><span>Nuovi messaggi</span></div>'; prev = null; }
      const comp = !nd && prev && prev.author === m.author && new Date(m.created_at) - new Date(prev.created_at) < 300000 && !prev.deleted_at; prev = m; return s + msgHtml(m, { compact: comp }); }).join('') : `<div class="empty">Qui comincia ${esc(hash(ch) + chanName(ch))}. Scrivi il primo messaggio.</div>`);
    hydrateFiles(box); box.scrollTop = mode === 'older' ? box.scrollHeight - h0 + top : near ? box.scrollHeight : top;
    $('#older', box)?.addEventListener('click', async (e) => { e.target.disabled = true; try { msgs = [...await fetchRoots(msgs[0]?.created_at), ...msgs]; draw('older'); } catch (er) { fail(er); } });
  };
  const redraw = () => { draw(); if (thread) drawThread(); };
  const markRead = async () => { await sb.from('channel_reads').upsert({ person_id: S.me.id, channel_id: ch.id, last_read: new Date().toISOString() }); delete S.unreadChans[ch.id]; renderChrome(); };
  function incoming(m, own = false) {
    if (m.parent_id) {
      if (thread?.id === m.parent_id && !replies.some((x) => x.id === m.id)) { replies.push(m); drawThread(own); }
      return;
    }
    if (!msgs.some((x) => x.id === m.id)) { msgs.push(m); draw(own ? 'end' : undefined); }
  }
  async function drawMain() {
    closePanel(); pane.innerHTML = '<div class="pane-head row" id="ph"></div><div class="msgs" id="msgs"><div class="empty">Caricamento…</div></div><div id="cc"></div>'; drawHead();
    if (ch.archived) $('#cc', pane).innerHTML = '<div class="empty" style="padding:14px">Questo canale è archiviato.</div>'; else composer($('#cc', pane), { placeholder: `Scrivi in ${hash(ch) + chanName(ch)}`, key: ch.id, target: ch });
    pins = await q(sb.from('message_pins').select('message_id').eq('channel_id', ch.id)); drawHead(); msgs = await fetchRoots(); draw('end');
  }

  drawSide(); S.onUnread = drawSide;
  if (special) { await specialView(); return () => { S.onUnread = null; $('.cpop')?.remove(); }; }
  const rd = S.prefs[ch.id]; if (rd?.last_read) lastRead = new Date(rd.last_read);
  await drawMain(); markRead();
  if (args[1]) {
    const t = (await q(sb.from('messages').select('*').eq('id', args[1]).eq('channel_id', ch.id)))[0];
    if (!t) toast('Il messaggio non c’è più', true);
    else {
      const rid = t.parent_id || t.id; flash = t.id;
      if (!msgs.some((m) => m.id === rid)) { const r0 = t.parent_id ? (await q(sb.from('messages').select('*').eq('id', rid)))[0] : t; if (r0) { msgs = (await q(sb.from('messages').select('*').eq('channel_id', ch.id).is('parent_id', null).gte('created_at', r0.created_at).order('created_at').limit(1000))); hasMore = true; await loadReacts(msgs.slice(0, 200).map((m) => m.id)); } }
      draw(); $(`#msgs [data-id="${rid}"]`, pane)?.scrollIntoView({ block: 'center' });
      if (t.parent_id) { const r = msgs.find((m) => m.id === rid); if (r) await openThread(r); }
    }
  }
  const rt = sb.channel('chat-' + ch.id + '-' + Date.now())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `channel_id=eq.${ch.id}` }, (p) => { incoming(p.new); if (p.new.author !== S.me.id && document.visibilityState === 'visible') markRead(); })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `channel_id=eq.${ch.id}` }, (p) => { const m = find(p.new.id); if (m) { Object.assign(m, p.new); redraw(); } })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (p) => { if (find(p.old.id)) { dropMsg(p.old.id); redraw(); } })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (p) => { if (find(p.new.message_id)) { addReact(p.new); redraw(); } })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (p) => { const o = p.old; const n = reacts.length; reacts = reacts.filter((r) => !(r.message_id === o.message_id && r.person_id === o.person_id && r.emoji === o.emoji)); if (n !== reacts.length) redraw(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_pins', filter: `channel_id=eq.${ch.id}` }, (p) => { if (!pins.some((x) => x.message_id === p.new.message_id)) { pins.push(p.new); drawHead(); redraw(); } })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_pins' }, (p) => { const n = pins.length; pins = pins.filter((x) => x.message_id !== p.old.message_id); if (n !== pins.length) { drawHead(); redraw(); } })
    .subscribe();
  return () => { sb.removeChannel(rt); S.onUnread = null; $('.cpop')?.remove(); };
}
