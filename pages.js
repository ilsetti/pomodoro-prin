import { sb, S, $, $$, esc, eur, pct, fmtDate, fmtDT, clamp, iso, toast, fail, q, modal, formData, opt, unitChecks, taskChecks,
  mStart, mEnd, currentMonth, daysTo, unit, person, isPI, isRU, canManageUnit, canViewUnitAdmin, isWpLeader, canEditTask, canEditDeliv,
  mainUnits, roleLabel, unitTag, avatar, delivScore, delivStart, expectedDeliv, statusBadge, setTitle, loadCore, rerender, signOut, ICON } from './app.js';
import { CONFIG } from './config.js';
import { peoplePage, budgetPage, missionsPage, papyriPage, meetingsPage, archivePage, chatPage } from './pages2.js';

const TASK_STATUS = ['non iniziato', 'in corso', 'completato', 'in ritardo', 'sospeso'];
const DELIV_STATUS = ['da fare', 'in corso', 'consegnato', 'validato'];
export const KIND_LABEL = { articolo: 'Articoli', preprint: 'Preprint', conferenza: 'Conferenze', terza_missione: 'Terza missione', dataset: 'Dataset', software: 'Software', altro: 'Altro' };
const KIND_ONE = { articolo: 'Articolo', preprint: 'Preprint', conferenza: 'Conferenza', terza_missione: 'Terza missione', dataset: 'Dataset', software: 'Software', altro: 'Altro' };
const SUBTYPES = { conferenza: ['Invited talk', 'Talk', 'Poster', 'Seminario'], terza_missione: ['Scuole', 'Evento divulgativo', 'Open lab', 'Media', 'Industria / trasferimento', 'Altro'], articolo: ['Rivista', 'Proceedings', 'Capitolo'], dataset: [], software: [], preprint: [], altro: [] };

/* =============== DASHBOARD =============== */
async function dashboard(view) {
  const pi = isPI();
  const scope = sessionStorage.getItem('dash-scope') || (pi ? 'ALL' : S.me.unit_id);
  const m = currentMonth();
  const now = new Date();
  setTitle(`Buongiorno, ${S.me.full_name.split(' ')[0]}`, m === 0 ? `Il progetto inizia il ${fmtDate(CONFIG.start)}: mancano ${daysTo(CONFIG.start)} giorni` : `Mese ${m} di ${CONFIG.months} · ${fmtDate(iso(mStart(m)))} - ${fmtDate(iso(mEnd(m)))}`);

  const inScope = (u) => scope === 'ALL' || u === scope || unit(u)?.parent_id === scope;
  const dels = S.deliverables.filter((d) => inScope(d.resp_unit));
  const tasks = S.tasks.filter((t) => scope === 'ALL' || inScope(t.resp_unit) || (t.involved || []).includes(scope));
  const timeFrac = clamp((now - mStart(1)) / (mEnd(CONFIG.months) - mStart(1)), 0, 1);
  const delivFrac = dels.length ? dels.reduce((a, d) => a + delivScore(d), 0) / dels.length : 0;
  const expFrac = dels.length ? dels.reduce((a, d) => a + expectedDeliv(d, m), 0) / dels.length : 0;

  // budget (only what RLS lets us read)
  const [bud, items, missions, products, hires, myActions] = await Promise.all([
    q(sb.from('unit_budget').select('*')), q(sb.from('budget_items').select('*')), q(sb.from('missions').select('unit_id,cost')),
    q(sb.from('products').select('id,kind,title,date,unit_ids,validated,created_at').order('created_at', { ascending: false }).limit(200)),
    q(sb.from('hires').select('*')), q(sb.from('action_items').select('*, meetings(title)').eq('assignee', S.me.id).eq('done', false)),
  ]);
  const budUnits = bud.filter((b) => b.unit_id !== 'UNIMI-PAP' || scope === 'UNIMI-PAP').filter((b) => scope === 'ALL' ? !unit(b.unit_id)?.parent_id : b.unit_id === scope);
  let opPlanned = 0, opSpent = 0, budVisible = budUnits.length > 0;
  for (const b of budUnits) {
    for (const it of items.filter((i) => i.unit_id === b.unit_id && ['A2.1', 'C', 'D', 'E'].includes(i.item))) { opPlanned += +it.planned; opSpent += +it.spent; }
    opSpent += missions.filter((x) => x.unit_id === b.unit_id).reduce((a, x) => a + +x.cost, 0);
  }
  const spentFrac = opPlanned ? opSpent / opPlanned : 0;

  const alerts = [];
  if (m > 0 && expFrac - delivFrac > 0.2) alerts.push(`L'avanzamento dei deliverable (${pct(delivFrac)}) è indietro rispetto al previsto per questo mese (${pct(expFrac)}).`);
  if (m > 0 && budVisible && opPlanned && spentFrac - timeFrac > 0.2) alerts.push(`La spesa operativa (${pct(spentFrac)}) corre più veloce del tempo trascorso (${pct(timeFrac)}).`);
  if (m > 6 && budVisible && opPlanned && timeFrac - spentFrac > 0.3) alerts.push(`La spesa operativa (${pct(spentFrac)}) è molto indietro rispetto al tempo trascorso (${pct(timeFrac)}).`);
  const toSplit = budUnits.map((b) => { const sum = items.filter((i) => i.unit_id === b.unit_id).reduce((a, i) => a + +i.planned, 0); const cap = unit(b.unit_id)?.parent_id ? +b.allocation_from_parent_b : +b.total_locked; return [unit(b.unit_id).name, cap - sum]; }).filter(([, v]) => v > 1);
  if (toSplit.length) alerts.push(`Budget ancora da ripartire tra le voci: ${toSplit.map(([n, v]) => `${n} ${eur(v)}`).join(' · ')}.`);
  const overdue = dels.filter((d) => m > d.due_m && d.status !== 'validato' && d.status !== 'consegnato');
  overdue.forEach((d) => alerts.push(`${d.id} «${d.title}» era previsto a M${d.due_m} (${fmtDate(iso(mEnd(d.due_m)))}).`));

  // upcoming
  const horizon = 120;
  const up = [];
  S.deliverables.filter((d) => inScope(d.resp_unit) && d.status !== 'validato').forEach((d) => up.push({ date: mEnd(d.due_m), label: `${d.id} · ${d.title}`, tag: 'Deliverable', u: d.resp_unit }));
  S.milestones.forEach((x) => up.push({ date: mEnd(x.due_m), label: `${x.id} · ${x.title}`, tag: 'Milestone' }));
  tasks.forEach((t) => { up.push({ date: mStart(t.start_m), label: `Inizio ${t.id} · ${t.title}`, tag: 'Task', u: t.resp_unit }); up.push({ date: mEnd(t.end_m), label: `Fine ${t.id} · ${t.title}`, tag: 'Task', u: t.resp_unit }); });
  hires.filter((h) => h.end_date && inScope(h.unit_id)).forEach((h) => up.push({ date: new Date(h.end_date + 'T00:00:00'), label: `Fine contratto ${h.person_name || h.position}`, tag: 'Contratto', u: h.unit_id }));
  myActions.forEach((a) => a.due_date && up.push({ date: new Date(a.due_date + 'T00:00:00'), label: a.text, tag: 'Mio compito' }));
  const ref = m === 0 ? START_D() : new Date();
  const upcoming = up.filter((x) => x.date >= new Date(iso(ref) + 'T00:00:00') && (x.date - ref) / 86400000 <= horizon).sort((a, b) => a.date - b.date).slice(0, 10);

  const prodCounts = {}; products.filter((p) => scope === 'ALL' || (p.unit_ids || []).some(inScope)).forEach((p) => prodCounts[p.kind] = (prodCounts[p.kind] || 0) + 1);
  const scopeSel = pi ? `<label class="field" style="min-width:220px"><span class="sr">Vista</span><select id="scope">${opt('ALL', 'Tutto il consorzio', scope === 'ALL')}${S.units.map((u) => opt(u.id, u.name, scope === u.id)).join('')}</select></label>`
    : (S.me.role === 'ru' && S.units.some((u) => u.parent_id === S.me.unit_id) ? `<select id="scope">${opt(S.me.unit_id, unit(S.me.unit_id).name, scope === S.me.unit_id)}${S.units.filter((u) => u.parent_id === S.me.unit_id).map((u) => opt(u.id, u.name, scope === u.id)).join('')}</select>` : '');

  view.innerHTML = `<div class="stack">
    <div class="row"><h2>${scope === 'ALL' ? 'Tutto il consorzio' : esc(unit(scope).institution)}</h2><span class="spacer"></span>${scopeSel}</div>
    ${alerts.length ? `<div class="stack" style="gap:8px">${alerts.map((a) => `<div class="alert">${esc(a)}</div>`).join('')}</div>` : (m > 0 ? '<div class="alert ok">Nessuna criticità: avanzamento e spesa sono in linea con i tempi.</div>' : '')}
    <div class="grid g4">
      <div class="card stat"><div class="k">Tempo trascorso</div><div class="v">${pct(timeFrac)}</div><div class="s">${m ? `mese ${m} di ${CONFIG.months}` : 'progetto non ancora iniziato'}</div></div>
      <div class="card stat"><div class="k">Deliverable</div><div class="v">${pct(delivFrac)}</div><div class="s">${dels.filter((d) => d.status === 'validato').length} validati su ${dels.length}</div></div>
      <div class="card stat"><div class="k">Spesa operativa</div><div class="v">${budVisible ? pct(spentFrac) : '-'}</div><div class="s">${budVisible ? `${eur(opSpent)} su ${eur(opPlanned)} previsti` : 'visibile a RU e PI'}</div></div>
      <div class="card stat"><div class="k">Prodotti</div><div class="v">${Object.values(prodCounts).reduce((a, b) => a + b, 0)}</div><div class="s">${Object.entries(prodCounts).map(([k, v]) => `${v} ${KIND_ONE[k].toLowerCase()}`).join(' · ') || 'nessuno ancora'}</div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>Avanzamento a confronto</h2>
        <div class="compare">
          <span>Tempo</span><div class="bar"><i style="width:${pct(timeFrac)}"></i></div><span class="small">${pct(timeFrac)}</span>
          <span>Deliverable attesi</span><div class="bar"><i style="width:${pct(expFrac)};opacity:.45"></i></div><span class="small">${pct(expFrac)}</span>
          <span>Deliverable reali</span><div class="bar ${delivFrac + 0.1 < expFrac ? 'warn' : 'ok'}"><i style="width:${pct(delivFrac)}"></i></div><span class="small">${pct(delivFrac)}</span>
          ${budVisible ? `<span>Spesa operativa</span><div class="bar"><i style="width:${pct(Math.min(spentFrac, 1))}"></i></div><span class="small">${pct(spentFrac)}</span>` : ''}
        </div>
        <p class="tiny muted" style="margin-top:12px">I deliverable attesi sono calcolati dal mese corrente rispetto a inizio dei task collegati e scadenza. La spesa operativa include A.2.1, C, D, E e le missioni.</p>
      </div>
      <div class="card"><div class="card-head"><h2>Prossime scadenze</h2><a class="small" href="#/profilo">Feed calendario</a></div>
        ${upcoming.length ? `<div class="list">${upcoming.map((x) => `<div class="li"><div class="date-chip"><b>${x.date.getDate()}</b><small>${x.date.toLocaleDateString('it-IT', { month: 'short' })} ${String(x.date.getFullYear()).slice(2)}</small></div><div style="min-width:0"><div class="small">${esc(x.label)}</div><div class="row tiny muted" style="gap:8px"><span class="badge">${x.tag}</span>${x.u ? unitTag(x.u) : ''}</div></div></div>`).join('')}</div>` : '<div class="empty">Nessuna scadenza nei prossimi 4 mesi</div>'}
      </div>
    </div>
    <div class="card"><div class="card-head"><h2>Task ${scope === 'ALL' ? 'del progetto' : 'dell\'unità'}</h2><a class="small" href="#/piano">Apri il work plan</a></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Task</th><th>Periodo</th><th>Resp.</th><th>Stato</th><th style="width:160px">Avanzamento</th></tr></thead><tbody>
      ${tasks.map((t) => `<tr class="click" data-task="${t.id}"><td><b>${t.id}</b> ${esc(t.title)}</td><td class="small muted">M${t.start_m}-M${t.end_m}</td><td>${unitTag(t.resp_unit)}</td><td>${statusBadge(t.status)}</td><td><div class="bar"><i style="width:${t.progress}%"></i></div></td></tr>`).join('')}
      </tbody></table></div></div>
    ${myActions.length ? `<div class="card"><h2>I miei compiti dalle riunioni</h2><div class="list">${myActions.map((a) => `<div class="li"><input type="checkbox" data-act="${a.id}" aria-label="Fatto"><div><div class="small">${esc(a.text)}</div><div class="tiny muted">${esc(a.meetings?.title || '')}${a.due_date ? ' · entro ' + fmtDate(a.due_date) : ''}</div></div></div>`).join('')}</div></div>` : ''}
  </div>`;
  $('#scope')?.addEventListener('change', (e) => { sessionStorage.setItem('dash-scope', e.target.value); rerender(); });
  $$('[data-task]', view).forEach((tr) => tr.onclick = () => taskModal(S.tasks.find((t) => t.id === tr.dataset.task)));
  $$('[data-act]', view).forEach((c) => c.onchange = async () => { try { await q(sb.from('action_items').update({ done: true }).eq('id', c.dataset.act)); toast('Fatto'); rerender(); } catch (e) { fail(e); } });
}
const START_D = () => new Date(CONFIG.start + 'T00:00:00');

/* =============== WORK PLAN =============== */
async function plan(view) {
  setTitle('Work plan', 'WP, task, deliverable e milestone · le date sono quelle della descrizione dei WP');
  const products = await q(sb.from('products').select('id,title,kind,task_ids,deliverable_ids,validated'));
  const m = currentMonth();
  const W = 24, LBL = 250, ROW = 30, months = CONFIG.months;
  const rows = [];
  S.wps.forEach((w) => { rows.push({ wp: w }); S.tasks.filter((t) => t.wp_id === w.id).forEach((t) => rows.push({ t })); });
  const H = 34 + rows.length * ROW + 10, Wt = LBL + months * W + 10;
  let svg = `<svg class="gantt" viewBox="0 0 ${Wt} ${H}" style="width:100%;min-width:860px;height:auto" role="img" aria-label="Diagramma di Gantt">`;
  for (let i = 0; i < months; i++) {
    const x = LBL + i * W;
    if (i % 12 === 0) svg += `<rect x="${x}" y="0" width="${W * 12}" height="${H}" fill="${(i / 12) % 2 ? '#FBF5E8' : '#FFFCF5'}"/><text x="${x + 6}" y="13" font-size="11" fill="#7A6748" font-weight="600">Anno ${i / 12 + 1}</text>`;
    svg += `<text x="${x + W / 2}" y="28" font-size="10" fill="#A8977A" text-anchor="middle">${i + 1}</text>`;
    svg += `<line x1="${x}" y1="32" x2="${x}" y2="${H}" stroke="#EFE5CF" stroke-width="${i % 12 === 0 ? 1.2 : 0.6}"/>`;
  }
  rows.forEach((r, k) => {
    const y = 34 + k * ROW;
    if (r.wp) { svg += `<rect x="0" y="${y}" width="${Wt}" height="${ROW}" fill="#F7EBCB" opacity=".55"/><text class="wp" x="10" y="${y + 19}">${esc(r.wp.id)} · ${esc(r.wp.title)}</text>`; return; }
    const t = r.t, u = unit(t.resp_unit), col = u?.color || '#B8862B';
    const x0 = LBL + (t.start_m - 1) * W, x1 = LBL + t.end_m * W;
    svg += `<text class="lbl" x="18" y="${y + 19}">${esc(t.id)}  ${esc(t.title.length > 28 ? t.title.slice(0, 27) + '…' : t.title)}</text>`;
    svg += `<g class="task-bar" data-task="${t.id}" tabindex="0" role="button" aria-label="${esc(t.id)}"><rect x="${x0}" y="${y + 7}" width="${x1 - x0}" height="16" rx="5" fill="${col}" opacity=".28"/><rect x="${x0}" y="${y + 7}" width="${(x1 - x0) * t.progress / 100}" height="16" rx="5" fill="${col}"/></g>`;
    S.deliverables.filter((d) => (d.task_ids || []).includes(t.id)).forEach((d) => {
      const cx = LBL + d.due_m * W, cy = y + 15, f = d.status === 'validato' ? '#4F8A5B' : d.status === 'consegnato' ? '#3C6F9A' : '#FFFCF5';
      svg += `<g class="task-bar" data-deliv="${d.id}" tabindex="0" role="button" aria-label="${esc(d.id)}"><path d="M${cx} ${cy - 8} L${cx + 8} ${cy} L${cx} ${cy + 8} L${cx - 8} ${cy} Z" fill="${f}" stroke="#8A6418" stroke-width="1.4"/><title>${esc(d.id)} · M${d.due_m}</title></g>`;
    });
  });
  S.milestones.forEach((ms) => { const x = LBL + ms.due_m * W; svg += `<line x1="${x}" y1="32" x2="${x}" y2="${H}" stroke="#B8862B" stroke-dasharray="3 3"/><text x="${x - 3}" y="${H - 4}" font-size="10" fill="#8A6418" text-anchor="end">${ms.id}</text>`; });
  if (m > 0) { const now = new Date(); const frac = (now - mStart(m)) / (mEnd(m) - mStart(m) + 86400000); const x = LBL + (m - 1 + frac) * W; svg += `<line x1="${x}" y1="20" x2="${x}" y2="${H}" stroke="#A6402F" stroke-width="1.6"/><text x="${x + 4}" y="40" font-size="10" fill="#A6402F">oggi</text>`; }
  svg += '</svg>';

  const msProg = (ms) => { const ds = S.deliverables.filter((d) => ms.deliverable_ids.includes(d.id)); return ds.length ? ds.reduce((a, d) => a + delivScore(d), 0) / ds.length : 0; };
  view.innerHTML = `<div class="stack">
    <div class="card"><div class="card-head"><h2>Gantt</h2><span class="tiny muted">Clicca un task o un deliverable per aggiornarlo</span></div>
      <div class="gantt-wrap">${svg}</div>
      <div class="legend">${mainUnits().map((u) => unitTag(u.id)).join('')}<span>◇ deliverable</span><span style="color:#4F8A5B">◆ validato</span><span style="color:#3C6F9A">◆ consegnato</span><span style="color:#B8862B">┆ milestone</span></div></div>
    <div class="card"><h2>Milestone</h2><div class="grid g3">${S.milestones.map((ms) => `<div><div class="row"><span class="badge gold">${ms.id}</span><span class="tiny muted">M${ms.due_m} · ${fmtDate(iso(mEnd(ms.due_m)))}</span></div><h3 style="margin:8px 0 6px">${esc(ms.title)}</h3><p class="small muted">${esc(ms.description || '')}</p><div class="row" style="margin-top:10px"><div class="bar" style="flex:1"><i style="width:${pct(msProg(ms))}"></i></div><span class="small">${pct(msProg(ms))}</span></div><p class="tiny muted" style="margin-top:6px">Deliverable: ${ms.deliverable_ids.join(', ')}</p></div>`).join('')}</div></div>
    <div class="card"><h2>Deliverable</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Titolo</th><th>Scadenza</th><th>Resp.</th><th>Stato</th><th>Prodotti</th></tr></thead><tbody>
      ${S.deliverables.map((d) => { const np = products.filter((p) => (p.deliverable_ids || []).includes(d.id)).length; const late = m > d.due_m && !['validato', 'consegnato'].includes(d.status);
        return `<tr class="click" data-deliv="${d.id}"><td><b>${d.id}</b></td><td>${esc(d.title)}<div class="tiny muted">${esc(d.kind || '')} · ${d.task_ids.join(', ')}</div></td><td class="small ${late ? '' : 'muted'}" ${late ? 'style="color:var(--bad)"' : ''}>M${d.due_m} · ${fmtDate(iso(mEnd(d.due_m)))}</td><td>${unitTag(d.resp_unit)}</td><td>${statusBadge(d.status)}</td><td class="num">${np || '-'}</td></tr>`; }).join('')}
    </tbody></table></div></div>
  </div>`;
  $$('[data-task]', view).forEach((g) => { const open = () => taskModal(S.tasks.find((t) => t.id === g.dataset.task)); g.onclick = open; g.onkeydown = (e) => e.key === 'Enter' && open(); });
  $$('[data-deliv]', view).forEach((g) => { const open = () => delivModal(S.deliverables.find((d) => d.id === g.dataset.deliv), products); g.onclick = open; g.onkeydown = (e) => e.key === 'Enter' && open(); });
}

function taskModal(t) {
  const can = canEditTask(t);
  const dels = S.deliverables.filter((d) => d.task_ids.includes(t.id));
  modal({ title: `${t.id} · ${t.title}`, wide: true,
    body: `<dl class="kv" style="margin-bottom:16px"><dt>Work package</dt><dd>${t.wp_id} · ${esc(S.wps.find((w) => w.id === t.wp_id)?.title)}</dd>
      <dt>Periodo</dt><dd>M${t.start_m}-M${t.end_m} · ${fmtDate(iso(mStart(t.start_m)))} - ${fmtDate(iso(mEnd(t.end_m)))}</dd>
      <dt>Responsabile</dt><dd>${t.resp_unit ? unitTag(t.resp_unit) : '<span class="badge warn">da definire</span>'}</dd>
      <dt>Coinvolti</dt><dd class="row" style="gap:10px">${(t.involved || []).map(unitTag).join('') || '-'}</dd>
      <dt>Deliverable</dt><dd>${dels.map((d) => `${d.id} (M${d.due_m})`).join(', ') || '-'}</dd>
      <dt>Descrizione</dt><dd class="small">${esc(t.description || '')}</dd>
      ${t.updated_by ? `<dt>Ultimo aggiornamento</dt><dd class="small muted">${esc(person(t.updated_by)?.full_name || '')} · ${fmtDT(t.updated_at)}</dd>` : ''}</dl>
      <form id="tf" class="form-grid">
        <label class="field"><span>Stato</span><select name="status" ${can ? '' : 'disabled'}>${TASK_STATUS.map((s) => opt(s, s, s === t.status)).join('')}</select></label>
        <label class="field"><span>Avanzamento: <b id="pv">${t.progress}%</b></span><input type="range" name="progress" min="0" max="100" step="5" value="${t.progress}" ${can ? '' : 'disabled'}></label>
        <label class="field full"><span>Note</span><textarea name="notes" ${can ? '' : 'disabled'}>${esc(t.notes || '')}</textarea></label>
      </form>${can ? '' : '<p class="tiny muted" style="margin-top:8px">Lo stato lo aggiornano l’unità responsabile, il WP leader e il PI.</p>'}
      <p class="small" style="margin-top:12px"><a href="#/chat/${t.id.toLowerCase().replace('.', '-')}">Apri la chat del task</a></p>`,
    foot: can ? '<button class="btn" data-close>Annulla</button><button class="btn primary" id="tsave">Salva</button>' : '<button class="btn" data-close>Chiudi</button>',
    onMount: (el, close) => {
      const r = $('[name=progress]', el); r?.addEventListener('input', () => $('#pv', el).textContent = r.value + '%');
      $('#tsave', el)?.addEventListener('click', async () => {
        const f = formData($('#tf', el)); f.progress = Number(r.value);
        try { await q(sb.from('tasks').update({ status: f.status, progress: f.progress, notes: f.notes }).eq('id', t.id)); await loadCore(); close(); toast('Task aggiornato'); rerender(); } catch (e) { fail(e); }
      });
    } });
}

function delivModal(d, products = []) {
  const can = canEditDeliv(d), lead = isWpLeader(d.wp_id);
  const linked = products.filter((p) => (p.deliverable_ids || []).includes(d.id));
  const statuses = DELIV_STATUS.filter((s) => s !== 'validato' || lead || d.status === 'validato');
  modal({ title: `${d.id} · ${d.title}`,
    body: `<dl class="kv" style="margin-bottom:16px"><dt>Scadenza</dt><dd>M${d.due_m} · ${fmtDate(iso(mEnd(d.due_m)))}</dd><dt>Tipo</dt><dd>${esc(d.kind || '-')}</dd>
      <dt>Responsabile</dt><dd>${unitTag(d.resp_unit)}</dd><dt>Task</dt><dd>${d.task_ids.join(', ')}</dd>
      ${d.validated_by ? `<dt>Validato da</dt><dd>${esc(person(d.validated_by)?.full_name || '')} · ${fmtDT(d.validated_at)}</dd>` : ''}
      <dt>Prodotti collegati</dt><dd class="small">${linked.map((p) => `<div>· ${esc(p.title)}</div>`).join('') || '<span class="muted">nessuno</span>'}</dd></dl>
      <form id="df" class="form-grid">
        <label class="field"><span>Stato</span><select name="status" ${can ? '' : 'disabled'}>${statuses.map((s) => opt(s, s, s === d.status)).join('')}</select></label>
        <label class="field"><span>Avanzamento: <b id="dv">${d.progress}%</b></span><input type="range" name="progress" min="0" max="100" step="5" value="${d.progress}" ${can ? '' : 'disabled'}></label>
        <label class="field full"><span>Link al documento</span><input type="url" name="url" value="${esc(d.url || '')}" ${can ? '' : 'disabled'} placeholder="https://"></label>
        <label class="field full"><span>Note</span><textarea name="notes" ${can ? '' : 'disabled'}>${esc(d.notes || '')}</textarea></label></form>
      <p class="tiny muted" style="margin-top:8px">${lead ? 'Come WP leader puoi validare il deliverable.' : 'La validazione spetta al WP leader o al PI.'}</p>`,
    foot: can ? '<button class="btn" data-close>Annulla</button><button class="btn primary" id="dsave">Salva</button>' : '<button class="btn" data-close>Chiudi</button>',
    onMount: (el, close) => {
      const r = $('[name=progress]', el); r?.addEventListener('input', () => $('#dv', el).textContent = r.value + '%');
      $('#dsave', el)?.addEventListener('click', async () => {
        const f = formData($('#df', el));
        try { await q(sb.from('deliverables').update({ status: f.status, progress: Number(r.value), url: f.url, notes: f.notes }).eq('id', d.id)); await loadCore(); close(); toast('Deliverable aggiornato'); rerender(); } catch (e) { fail(e); }
      });
    } });
}

/* =============== PRODUCTS =============== */
async function productsPage(view, args) {
  const kind = args[0] || 'articolo';
  setTitle('Prodotti', 'Articoli, conferenze, terza missione, dataset e software collegati a task, deliverable e KPI');
  const all = await q(sb.from('products').select('*').order('date', { ascending: false, nullsFirst: false }));
  const fu = sessionStorage.getItem('prod-unit') || '', ft = sessionStorage.getItem('prod-task') || '';
  const list = all.filter((p) => p.kind === kind && (!fu || p.unit_ids.includes(fu)) && (!ft || p.task_ids.includes(ft)));
  const counts = {}; all.forEach((p) => counts[p.kind] = (counts[p.kind] || 0) + 1);
  view.innerHTML = `<div class="tabs">${Object.keys(KIND_LABEL).map((k) => `<button class="${k === kind ? 'on' : ''}" data-k="${k}">${KIND_LABEL[k]}${counts[k] ? ` · ${counts[k]}` : ''}</button>`).join('')}</div>
    <div class="card"><div class="card-head"><div class="row"><select id="fu" aria-label="Filtra per unità">${opt('', 'Tutte le unità')}${S.units.map((u) => opt(u.id, u.name, u.id === fu)).join('')}</select>
      <select id="ft" aria-label="Filtra per task">${opt('', 'Tutti i task')}${S.tasks.map((t) => opt(t.id, t.id, t.id === ft)).join('')}</select></div>
      <div class="row"><button class="btn small" id="bib">BibTeX</button><button class="btn small" id="csv">CSV</button><button class="btn primary" id="add">Aggiungi</button></div></div>
    ${list.length ? `<div class="list">${list.map((p) => `<div class="li click" data-id="${p.id}" style="cursor:pointer"><div style="flex:1;min-width:0">
        <div><b>${esc(p.title)}</b></div><div class="small muted">${esc(p.authors || '')}${p.venue ? ` · <i>${esc(p.venue)}</i>` : ''}${p.date ? ` · ${fmtDate(p.date)}` : ''}${p.audience_n ? ` · ${p.audience_n} partecipanti` : ''}</div>
        <div class="row" style="gap:6px;margin-top:6px">${p.subtype ? `<span class="badge">${esc(p.subtype)}</span>` : ''}${p.unit_ids.map(unitTag).join('')}${p.task_ids.map((t) => `<span class="badge">${t}</span>`).join('')}${p.deliverable_ids.map((t) => `<span class="badge gold">${t}</span>`).join('')}
          ${p.validated ? '<span class="badge ok">validato</span>' : '<span class="badge warn">da validare</span>'}${p.is_public ? '<span class="badge info">pubblico</span>' : ''}${p.kind === 'articolo' || p.kind === 'preprint' ? (p.ack_ok ? '<span class="badge ok">ack ok</span>' : '<span class="badge bad">ack da verificare</span>') : ''}</div></div>
        ${p.doi ? `<a class="small" href="https://doi.org/${esc(p.doi)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">DOI</a>` : p.url ? `<a class="small" href="${esc(p.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">Link</a>` : ''}</div>`).join('')}</div>`
      : `<div class="empty">Nessun prodotto in questa sezione${fu || ft ? ' con questi filtri' : ''}.</div>`}</div>
    <p class="tiny muted" style="margin-top:10px">Chiunque nel consorzio può inserire i propri prodotti; il responsabile di unità li valida e decide cosa rendere pubblico sul sito.</p>`;
  $$('.tabs button', view).forEach((b) => b.onclick = () => location.hash = `#/prodotti/${b.dataset.k}`);
  $('#fu').onchange = (e) => { sessionStorage.setItem('prod-unit', e.target.value); rerender(); };
  $('#ft').onchange = (e) => { sessionStorage.setItem('prod-task', e.target.value); rerender(); };
  $('#add').onclick = () => productForm({ kind, unit_ids: [S.me.unit_id], task_ids: [], deliverable_ids: [], kpi_ids: [] });
  $$('[data-id]', view).forEach((li) => li.onclick = () => productForm(all.find((p) => p.id === li.dataset.id)));
  $('#bib').onclick = () => download('pomodoro.bib', toBib(all.filter((p) => ['articolo', 'preprint', 'conferenza'].includes(p.kind))), 'text/plain');
  $('#csv').onclick = () => download(`pomodoro-${kind}.csv`, toCSV(list), 'text/csv');
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name; a.click(); }
function toCSV(list) {
  const cols = ['kind', 'subtype', 'title', 'authors', 'venue', 'date', 'doi', 'url', 'unit_ids', 'task_ids', 'deliverable_ids', 'audience_n', 'validated', 'is_public'];
  const cell = (v) => `"${String(Array.isArray(v) ? v.join(';') : v ?? '').replace(/"/g, '""')}"`;
  return [cols.join(','), ...list.map((p) => cols.map((c) => cell(p[c])).join(','))].join('\n');
}
function toBib(list) {
  return list.map((p, i) => {
    const key = `${(p.authors || 'anon').split(/[ ,]/)[0].toLowerCase().replace(/[^a-z]/g, '')}${p.date ? p.date.slice(0, 4) : ''}_${i}`;
    const type = p.kind === 'conferenza' ? 'inproceedings' : p.kind === 'preprint' ? 'misc' : 'article';
    const f = [['title', p.title], ['author', (p.authors || '').split(/,\s*/).join(' and ')], [p.kind === 'conferenza' ? 'booktitle' : 'journal', p.venue], ['year', p.date?.slice(0, 4)], ['doi', p.doi], ['url', p.url]].filter(([, v]) => v);
    return `@${type}{${key},\n${f.map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
  }).join('\n\n');
}

function productForm(p) {
  const isNew = !p.id;
  const canVal = isPI() || (p.unit_ids || []).some(canManageUnit);
  const canEdit = isNew || isPI() || (p.created_by === S.me.id && !p.validated) || (p.unit_ids || []).some(canManageUnit);
  const k = p.kind;
  modal({ title: isNew ? `Nuovo: ${KIND_ONE[k]}` : `${KIND_ONE[k]}`, wide: true,
    body: `<form id="pf" class="form-grid">
      <label class="field"><span>Tipo</span><select name="kind">${Object.keys(KIND_ONE).map((x) => opt(x, KIND_ONE[x], x === k)).join('')}</select></label>
      <label class="field"><span>Sottotipo</span><input type="text" name="subtype" list="subtypes" value="${esc(p.subtype || '')}"><datalist id="subtypes">${(SUBTYPES[k] || []).map((s) => `<option value="${esc(s)}">`).join('')}</datalist></label>
      ${['articolo', 'preprint', 'dataset', 'software', 'conferenza'].includes(k) ? `<div class="field full"><span>DOI</span><div class="row" style="flex-wrap:nowrap"><input type="text" name="doi" value="${esc(p.doi || '')}" placeholder="10.xxxx/…"><button type="button" class="btn" id="doi-fetch">Compila dal DOI</button></div></div>` : ''}
      <label class="field full"><span>Titolo</span><input type="text" name="title" required value="${esc(p.title || '')}"></label>
      <label class="field full"><span>${k === 'terza_missione' ? 'Persone coinvolte' : 'Autori'}</span><input type="text" name="authors" value="${esc(p.authors || '')}" placeholder="Cognome N., Cognome N."></label>
      <label class="field"><span>${k === 'conferenza' ? 'Conferenza' : k === 'terza_missione' ? 'Luogo / evento' : 'Rivista / sede'}</span><input type="text" name="venue" value="${esc(p.venue || '')}"></label>
      <label class="field"><span>Data</span><input type="date" name="date" value="${esc(p.date || '')}"></label>
      <label class="field"><span>Link</span><input type="url" name="url" value="${esc(p.url || '')}" placeholder="https://"></label>
      ${k === 'terza_missione' ? `<label class="field"><span>Partecipanti / pubblico raggiunto</span><input type="number" name="audience_n" min="0" value="${p.audience_n ?? ''}"></label>` : `<label class="field"><span>Open access</span><select name="oa_status">${['', 'gold', 'green', 'hybrid', 'bronze', 'closed'].map((x) => opt(x, x || '-', x === p.oa_status)).join('')}</select></label>`}
      <div class="field full"><span>Unità</span>${unitChecks('unit_ids', p.unit_ids, S.units)}</div>
      <div class="field full"><span>Task</span>${taskChecks('task_ids', p.task_ids)}</div>
      <div class="field full"><span>Deliverable</span><div class="checks">${S.deliverables.map((d) => `<label><input type="checkbox" data-multi name="deliverable_ids" value="${d.id}" ${p.deliverable_ids?.includes(d.id) ? 'checked' : ''}>${d.id}</label>`).join('')}</div></div>
      <div class="field full"><span>KPI</span><div class="checks">${S.kpis.map((x) => `<label title="${esc(x.title)}"><input type="checkbox" data-multi name="kpi_ids" value="${x.id}" ${p.kpi_ids?.includes(x.id) ? 'checked' : ''}>${x.id}</label>`).join('')}</div></div>
      ${['articolo', 'preprint'].includes(k) ? `<label class="field full" style="flex-direction:row;align-items:center;gap:8px;color:var(--text)"><input type="checkbox" name="ack_ok" ${p.ack_ok ? 'checked' : ''}> I ringraziamenti citano PRIN 2026 HYBRID POMODORO, codice ${esc(CONFIG.code || '2026HS3N55')} e il CUP dell'unità</label>` : ''}
      <label class="field full"><span>Note</span><textarea name="notes">${esc(p.notes || '')}</textarea></label>
      ${canVal ? `<div class="full row" style="gap:18px"><label class="row" style="gap:6px"><input type="checkbox" name="validated" ${p.validated ? 'checked' : ''}> Validato</label><label class="row" style="gap:6px"><input type="checkbox" name="is_public" ${p.is_public ? 'checked' : ''}> Pubblico sul sito</label></div>` : ''}
    </form>`,
    foot: `${!isNew && canEdit ? '<button class="btn danger" id="pdel">Elimina</button><span class="spacer"></span>' : ''}<button class="btn" data-close>Annulla</button>${canEdit ? '<button class="btn primary" id="psave">Salva</button>' : ''}`,
    onMount: (el, close) => {
      $('[name=kind]', el).onchange = (e) => { close(); productForm({ ...p, ...formData($('#pf', el)), kind: e.target.value }); };
      $('#doi-fetch', el)?.addEventListener('click', async () => {
        const doi = $('[name=doi]', el).value.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
        if (!doi) return;
        try {
          const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`); if (!r.ok) throw new Error('DOI non trovato su Crossref');
          const w = (await r.json()).message;
          $('[name=title]', el).value = (w.title || [''])[0];
          $('[name=authors]', el).value = (w.author || []).map((a) => `${a.family || ''} ${a.given ? a.given.split(/[\s-]/).map((g) => g[0] + '.').join('') : ''}`.trim()).join(', ');
          $('[name=venue]', el).value = (w['container-title'] || [''])[0] || w.publisher || '';
          const dp = (w.issued || w.published || {})['date-parts']?.[0]; if (dp) $('[name=date]', el).value = `${dp[0]}-${String(dp[1] || 1).padStart(2, '0')}-${String(dp[2] || 1).padStart(2, '0')}`;
          $('[name=url]', el).value = w.URL || '';
          $('[name=doi]', el).value = doi; toast('Dati compilati da Crossref: controllali');
        } catch (e) { fail(e); }
      });
      $('#psave', el)?.addEventListener('click', async () => {
        const f = formData($('#pf', el)); if (!f.title) return toast('Serve un titolo', true);
        if (!f.unit_ids.length) return toast('Indica almeno un’unità', true);
        if (!canVal) { delete f.validated; delete f.is_public; }
        try {
          if (isNew) await q(sb.from('products').insert({ ...f, created_by: S.me.id }));
          else await q(sb.from('products').update(f).eq('id', p.id));
          close(); toast('Salvato'); rerender();
        } catch (e) { fail(e); }
      });
      $('#pdel', el)?.addEventListener('click', async () => { if (!confirmInline(el)) return; try { await q(sb.from('products').delete().eq('id', p.id)); close(); toast('Eliminato'); rerender(); } catch (e) { fail(e); } });
    } });
}
export function confirmInline(el) {
  const b = $('#pdel', el) || $('[data-del]', el);
  if (b && b.dataset.armed) return true;
  if (b) { b.dataset.armed = '1'; b.textContent = 'Conferma eliminazione'; }
  return false;
}

/* =============== KPI =============== */
async function kpiPage(view) {
  setTitle('KPI', 'Indicatori dichiarati nella proposta e prodotti che li dimostrano');
  const products = await q(sb.from('products').select('id,title,kind,kpi_ids,validated'));
  const can = isRU();
  view.innerHTML = `<div class="stack">${['O1', 'O2', 'O3'].map((o) => `<div class="card"><h2>Obiettivo ${o}</h2><div class="list">${S.kpis.filter((k) => k.objective === o).map((k) => {
    const ps = products.filter((p) => (p.kpi_ids || []).includes(k.id));
    return `<div class="li"><span class="badge gold">${k.id}</span><div style="flex:1;min-width:0"><div><b>${esc(k.title)}</b></div><div class="small muted">Target: ${esc(k.target || '-')}</div>
      <div class="row" style="margin-top:8px"><div class="bar" style="flex:1;max-width:320px"><i style="width:${k.progress}%"></i></div><span class="small">${k.progress}%</span>${statusBadge(k.status)}</div>
      ${ps.length ? `<div class="tiny muted" style="margin-top:6px">${ps.map((p) => '· ' + esc(p.title)).join('<br>')}</div>` : '<div class="tiny faint" style="margin-top:6px">Nessun prodotto collegato</div>'}
      ${k.notes ? `<div class="small" style="margin-top:6px">${esc(k.notes)}</div>` : ''}</div>${can ? `<button class="btn small" data-k="${k.id}">Aggiorna</button>` : ''}</div>`; }).join('')}</div></div>`).join('')}</div>`;
  $$('[data-k]', view).forEach((b) => b.onclick = () => {
    const k = S.kpis.find((x) => x.id === b.dataset.k);
    modal({ title: `${k.id} · aggiorna`, body: `<form id="kf" class="form-grid"><label class="field"><span>Stato</span><select name="status">${['da fare', 'in corso', 'raggiunto'].map((s) => opt(s, s, s === k.status)).join('')}</select></label>
      <label class="field"><span>Avanzamento (%)</span><input type="number" name="progress" min="0" max="100" value="${k.progress}"></label><label class="field full"><span>Note</span><textarea name="notes">${esc(k.notes || '')}</textarea></label></form>`,
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="ks">Salva</button>',
      onMount: (el, close) => $('#ks', el).onclick = async () => { const f = formData($('#kf', el)); try { await q(sb.from('kpis').update({ status: f.status, progress: clamp(f.progress || 0, 0, 100), notes: f.notes }).eq('id', k.id)); await loadCore(); close(); rerender(); } catch (e) { fail(e); } } });
  });
}

/* =============== REPORT =============== */
async function reportPage(view) {
  setTitle('Relazione', 'Bozza automatica per la relazione intermedia o finale');
  const from = sessionStorage.getItem('rep-from') || CONFIG.start, to = sessionStorage.getItem('rep-to') || iso(new Date());
  const [products, hires, missions, items, ub] = await Promise.all([
    q(sb.from('products').select('*').eq('validated', true).gte('date', from).lte('date', to).order('date')), q(sb.from('hires').select('*')),
    q(sb.from('missions').select('*').gte('start_date', from).lte('start_date', to)), q(sb.from('budget_items').select('*')), q(sb.from('unit_budget').select('*')),
  ]);
  const visibleBud = ub.filter((b) => !unit(b.unit_id)?.parent_id);
  view.innerHTML = `<div class="card no-print" style="margin-bottom:18px"><div class="row"><label class="field"><span>Dal</span><input type="date" id="rf" value="${from}"></label><label class="field"><span>Al</span><input type="date" id="rt" value="${to}"></label><span class="spacer"></span><button class="btn primary" onclick="window.print()">Stampa o salva PDF</button></div>
    <p class="tiny muted" style="margin-top:8px">Include solo i prodotti validati. Il budget compare per le unità che puoi vedere.</p></div>
  <div class="card report"><h1 style="font-family:var(--serif);letter-spacing:.06em;color:var(--gold-d)">POMODORO</h1><p class="muted">PRIN 2026 HYBRID · ${esc('2026HS3N55')} · periodo ${fmtDate(from)} - ${fmtDate(to)}</p>
    <h2>1. Stato dei work package</h2>
    ${S.wps.map((w) => `<h3>${w.id} · ${esc(w.title)} <span class="small muted">(leader ${esc(unit(w.leader_unit)?.name)})</span></h3><table class="tbl"><tbody>${S.tasks.filter((t) => t.wp_id === w.id).map((t) => `<tr><td style="width:70px"><b>${t.id}</b></td><td>${esc(t.title)}${t.notes ? `<div class="small muted">${esc(t.notes)}</div>` : ''}</td><td class="small" style="width:90px">M${t.start_m}-M${t.end_m}</td><td style="width:120px">${esc(t.status)}</td><td class="num" style="width:60px">${t.progress}%</td></tr>`).join('')}</tbody></table>`).join('')}
    <h2>2. Deliverable</h2><table class="tbl"><thead><tr><th>ID</th><th>Titolo</th><th>Scadenza</th><th>Stato</th></tr></thead><tbody>${S.deliverables.map((d) => `<tr><td>${d.id}</td><td>${esc(d.title)}</td><td class="small">M${d.due_m} (${fmtDate(iso(mEnd(d.due_m)))})</td><td>${esc(d.status)}${d.validated_at ? ` · ${fmtDate(d.validated_at.slice(0, 10))}` : ''}</td></tr>`).join('')}</tbody></table>
    <h2>3. Prodotti</h2>${Object.keys(KIND_LABEL).map((k) => { const ps = products.filter((p) => p.kind === k); return ps.length ? `<h3>${KIND_LABEL[k]} (${ps.length})</h3><ol class="small">${ps.map((p) => `<li>${esc(p.authors || '')}${p.authors ? ', ' : ''}<i>${esc(p.title)}</i>${p.venue ? ', ' + esc(p.venue) : ''}${p.date ? ' (' + fmtDate(p.date) + ')' : ''}${p.doi ? ', doi:' + esc(p.doi) : ''}${p.audience_n ? `, ${p.audience_n} partecipanti` : ''} [${p.task_ids.join(', ')}]</li>`).join('')}</ol>` : ''; }).join('') || '<p class="muted">Nessun prodotto validato nel periodo.</p>'}
    <h2>4. Personale reclutato</h2><table class="tbl"><thead><tr><th>Unità</th><th>Persona</th><th>Posizione</th><th>Periodo</th><th>Stato</th></tr></thead><tbody>${hires.map((h) => `<tr><td>${esc(unit(h.unit_id)?.name)}</td><td>${esc(h.person_name || '-')}</td><td>${esc(h.position || '')}</td><td class="small">${h.start_date ? fmtDate(h.start_date) + ' - ' + fmtDate(h.end_date) : (h.months ? h.months + ' mesi' : '-')}</td><td>${esc(h.status)}</td></tr>`).join('')}</tbody></table>
    ${visibleBud.length ? `<h2>5. Budget</h2><table class="tbl"><thead><tr><th>Unità</th><th class="num">Totale</th><th class="num">Previsto voci operative</th><th class="num">Speso (incl. missioni)</th></tr></thead><tbody>${visibleBud.map((b) => { const its = items.filter((i) => i.unit_id === b.unit_id); const op = its.filter((i) => ['A2.1', 'C', 'D', 'E'].includes(i.item)); const ms = missions.filter((x) => x.unit_id === b.unit_id).reduce((a, x) => a + +x.cost, 0); return `<tr><td>${esc(unit(b.unit_id)?.name)}</td><td class="num">${eur(b.total_locked)}</td><td class="num">${eur(op.reduce((a, i) => a + +i.planned, 0))}</td><td class="num">${eur(op.reduce((a, i) => a + +i.spent, 0) + ms)}</td></tr>`; }).join('')}</tbody></table>` : ''}
    ${missions.length ? `<h2>6. Missioni nel periodo</h2><ul class="small">${missions.map((x) => `<li>${esc(x.person_name)} · ${esc(x.destination || '')} · ${fmtDate(x.start_date)} · ${esc(x.purpose || '')}${x.task_id ? ' [' + x.task_id + ']' : ''}</li>`).join('')}</ul>` : ''}
  </div>`;
  $('#rf').onchange = (e) => { sessionStorage.setItem('rep-from', e.target.value); rerender(); };
  $('#rt').onchange = (e) => { sessionStorage.setItem('rep-to', e.target.value); rerender(); };
}

/* =============== PROFILE =============== */
async function profilePage(view) {
  setTitle('Profilo', `${esc(roleLabel[S.me.role])} · ${esc(unit(S.me.unit_id)?.institution)}`);
  let tok = (await q(sb.from('feed_tokens').select('token').eq('person_id', S.me.id)))[0]?.token;
  const icsUrl = tok ? `${CONFIG.functions}/ical?token=${tok}` : '';
  view.innerHTML = `<div class="grid g2">
    <div class="card"><h2>I tuoi dati</h2><form id="mf" class="stack" style="gap:12px">
      <label class="field"><span>Nome</span><input type="text" name="full_name" value="${esc(S.me.full_name)}"></label>
      <label class="field"><span>Qualifica</span><input type="text" name="qualification" value="${esc(S.me.qualification || '')}"></label>
      <label class="field"><span>ORCID</span><input type="text" name="orcid" value="${esc(S.me.orcid || '')}" placeholder="0000-0000-0000-0000"></label>
      <div><button class="btn primary">Salva</button></div></form></div>
    <div class="card"><h2>Password</h2><form id="pw" class="stack" style="gap:12px"><label class="field"><span>Nuova password</span><input type="password" name="password" minlength="8" autocomplete="new-password" required></label><div><button class="btn primary">Aggiorna password</button></div></form>
      <hr style="border:none;border-top:1px solid var(--line);margin:20px 0"><button class="btn" id="logout">${ICON.out} Esci</button></div>
    <div class="card"><h2>Calendario delle scadenze</h2><p class="small muted">Aggiungi questo indirizzo al tuo calendario (Google, Outlook, Apple) come calendario in abbonamento: contiene deliverable, milestone, inizio e fine dei task, riunioni e i tuoi compiti. Il link è personale.</p>
      ${tok ? `<div class="row" style="margin-top:12px;flex-wrap:nowrap"><input type="text" readonly value="${esc(icsUrl)}" id="ics"><button class="btn" id="copy">Copia</button></div><div class="row" style="margin-top:10px"><a class="btn small" href="${esc(icsUrl.replace(/^https:/, 'webcal:'))}">Apri nel calendario</a><button class="btn small ghost" id="regen">Rigenera link</button></div>` : '<button class="btn primary" id="mk" style="margin-top:12px">Crea il mio link</button>'}</div>
  </div>`;
  $('#mf').onsubmit = async (e) => { e.preventDefault(); const f = formData(e.target); try { await q(sb.from('people').update(f).eq('id', S.me.id)); await loadCore(); toast('Salvato'); } catch (er) { fail(er); } };
  $('#pw').onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: formData(e.target).password }); error ? fail(error) : toast('Password aggiornata'); e.target.reset(); };
  $('#logout').onclick = signOut;
  $('#mk')?.addEventListener('click', async () => { try { await q(sb.from('feed_tokens').insert({ person_id: S.me.id })); rerender(); } catch (e) { fail(e); } });
  $('#regen')?.addEventListener('click', async () => { try { await q(sb.from('feed_tokens').delete().eq('person_id', S.me.id)); await q(sb.from('feed_tokens').insert({ person_id: S.me.id })); toast('Nuovo link creato: il vecchio non funziona più'); rerender(); } catch (e) { fail(e); } });
  $('#copy')?.addEventListener('click', () => { navigator.clipboard.writeText(icsUrl); toast('Copiato'); });
}

export const pages = {
  '': dashboard, piano: plan, prodotti: productsPage, kpi: kpiPage, relazione: reportPage, profilo: profilePage,
  personale: peoplePage, budget: budgetPage, missioni: missionsPage, papiri: papyriPage, riunioni: meetingsPage, archivio: archivePage, chat: chatPage,
};
