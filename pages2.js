import { sb, S, $, $$, esc, eur, eur2, pct, fmtDate, fmtDT, clamp, iso, toast, fail, q, modal, formData, opt, taskChecks,
  unit, person, isPI, isRU, canManageUnit, canViewUnitAdmin, mainUnits, roleLabel, unitTag, avatar, statusBadge, setTitle, loadCore, rerender, computeUnread, renderChrome } from './app.js';

const HIRE_STATUS = ['previsto', 'bando', 'in servizio', 'concluso'];
const delBtn = (can) => (can ? '<button class="btn danger" data-del>Elimina</button><span class="spacer"></span>' : '');
function armDelete(el, fn) {
  const b = $('[data-del]', el); if (!b) return;
  b.onclick = async () => { if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Conferma eliminazione'; return; } await fn(); };
}

/* =============== PEOPLE & HIRES =============== */
export async function peoplePage(view) {
  setTitle('Personale', 'Persone del consorzio e personale reclutato sul progetto');
  const [hires, costs] = await Promise.all([q(sb.from('hires').select('*').order('created_at')), q(sb.from('hire_costs').select('*'))]);
  const costOf = (id) => costs.find((c) => c.hire_id === id);
  const canAddPeople = isRU();
  const pending = S.people.filter((p) => !p.approved);
  view.innerHTML = `<div class="stack">
    ${isPI() && pending.length ? `<div class="card" style="border-color:var(--gold)"><h2>Richieste di accesso da approvare</h2><div class="list">${pending.map((p) => `<div class="li">${avatar(p, 28)}<div style="flex:1;min-width:0"><div class="small"><b>${esc(p.full_name)}</b> · ${esc(p.email)}</div><div class="tiny muted">${esc(unit(p.unit_id)?.name)} · ${esc(p.qualification || '')} · richiesta di ${esc(person(p.requested_by)?.full_name || '-')}</div></div><button class="btn small primary" data-approve="${p.id}">Approva</button><button class="btn small danger" data-reject="${p.id}">Rifiuta</button></div>`).join('')}</div>
      <p class="tiny muted" style="margin-top:8px">Approvando, l'email viene abilitata e la persona può creare la propria password con «Primo accesso». Il responsabile che l'ha chiesta riceve una notifica.</p></div>` : ''}
    <div class="card"><div class="card-head"><h2>Personale reclutato</h2>${isRU() ? '<button class="btn primary" id="add-hire">Aggiungi contratto</button>' : ''}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Unità</th><th>Persona</th><th>Posizione</th><th>Periodo</th><th>Task</th><th>Stato</th>${costs.length ? '<th class="num">Costo</th>' : ''}</tr></thead><tbody>
      ${hires.map((h) => `<tr class="click" data-h="${h.id}"><td>${unitTag(h.unit_id)}</td><td>${esc(h.person_name || '-')}${h.email ? `<div class="tiny muted">${esc(h.email)}</div>` : ''}</td><td>${esc(h.position || '')}<div class="tiny muted">${esc(h.contract_type || '')}</div></td>
        <td class="small">${h.start_date ? `${fmtDate(h.start_date)} - ${fmtDate(h.end_date)}` : ''}${h.months ? `<div class="tiny muted">${h.months} mesi</div>` : ''}</td><td class="small">${(h.task_ids || []).join(', ') || '-'}</td><td>${statusBadge(h.status)}</td>${costs.length ? `<td class="num">${costOf(h.id) ? eur(costOf(h.id).amount) : ''}</td>` : ''}</tr>`).join('') || '<tr><td colspan="7" class="empty">Nessun contratto</td></tr>'}
      </tbody></table></div><p class="tiny muted" style="margin-top:10px">I contratti «previsti» vengono dalla proposta, prima della rimodulazione del budget. Il costo di un contratto lo vedono solo la sua unità e il PI.</p></div>
    <div class="card"><div class="card-head"><h2>Persone con accesso all'app</h2>${canAddPeople ? '<button class="btn" id="add-person">Aggiungi persona</button>' : ''}</div>
      <div class="grid g3">${S.units.map((u) => `<div><div class="row" style="margin-bottom:8px">${unitTag(u.id)}<span class="tiny muted">${esc(u.city || '')}</span></div><div class="list">
        ${S.people.filter((p) => p.unit_id === u.id).map((p) => `<div class="li ${canEditPerson(p) ? 'click' : ''}" data-p="${p.id}" style="${canEditPerson(p) ? 'cursor:pointer' : ''}">${avatar(p, 28)}<div style="min-width:0"><div class="small"><b>${esc(p.full_name)}</b>${p.active ? '' : ' <span class="badge">disattivo</span>'}</div><div class="tiny muted">${esc(roleLabel[p.role])}${p.qualification ? ' · ' + esc(p.qualification) : ''}</div><div class="tiny muted">${!p.approved ? '<span class="badge warn">in attesa di approvazione del PI</span>' : p.user_id ? 'accesso attivo' : 'non ha ancora effettuato l’accesso'}</div></div></div>`).join('') || '<div class="tiny faint">Nessuno</div>'}
      </div></div>`).join('')}</div></div></div>`;
  $('#add-hire')?.addEventListener('click', () => hireForm({ unit_id: isPI() ? 'UNIRM3' : S.me.unit_id, status: 'previsto', task_ids: [] }, null));
  $$('[data-h]', view).forEach((tr) => tr.onclick = () => { const h = hires.find((x) => x.id === tr.dataset.h); hireForm(h, costOf(h.id)); });
  $('#add-person')?.addEventListener('click', () => personForm({ unit_id: S.me.unit_id, role: 'member', active: true }));
  $$('[data-p]', view).forEach((li) => { const p = person(li.dataset.p); if (canEditPerson(p)) li.onclick = () => personForm(p); });
  $$('[data-approve]', view).forEach((b) => b.onclick = async () => { try { await q(sb.from('people').update({ approved: true }).eq('id', b.dataset.approve)); await loadCore(); toast('Accesso approvato'); rerender(); } catch (e) { fail(e); } });
  $$('[data-reject]', view).forEach((b) => b.onclick = async () => {
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Conferma rifiuto'; return; }
    const p = person(b.dataset.reject);
    try {
      await q(sb.from('people').delete().eq('id', p.id));
      if (p.requested_by) await sb.from('notifications').insert({ person_id: p.requested_by, kind: 'approvazione', title: 'Richiesta di accesso non approvata', body: `La richiesta per ${p.full_name} non è stata approvata dal PI.`, link: '#/personale' });
      await loadCore(); toast('Richiesta rifiutata'); rerender();
    } catch (e) { fail(e); }
  });
}
function canEditPerson(p) { return isPI() || (p.role === 'member' && canManageUnit(p.unit_id)); }
function hireForm(h, cost) {
  const isNew = !h.id, can = isNew || canManageUnit(h.unit_id);
  const units = S.units.filter((u) => canManageUnit(u.id));
  modal({ title: isNew ? 'Nuovo contratto' : (h.person_name || h.position || 'Contratto'), wide: true,
    body: `<form id="hf" class="form-grid" ${can ? '' : 'inert'}>
      <label class="field"><span>Unità</span><select name="unit_id">${(isNew ? units : S.units).map((u) => opt(u.id, u.name, u.id === h.unit_id)).join('')}</select></label>
      <label class="field"><span>Stato</span><select name="status">${HIRE_STATUS.map((s) => opt(s, s, s === h.status)).join('')}</select></label>
      <label class="field"><span>Nome e cognome</span><input type="text" name="person_name" value="${esc(h.person_name || '')}"></label>
      <label class="field"><span>Email</span><input type="email" name="email" value="${esc(h.email || '')}"></label>
      <label class="field"><span>Posizione</span><input type="text" name="position" value="${esc(h.position || '')}" placeholder="Postdoc, RTDa, dottorando…"></label>
      <label class="field"><span>Tipo di contratto</span><input type="text" name="contract_type" value="${esc(h.contract_type || '')}"></label>
      <label class="field"><span>Inizio</span><input type="date" name="start_date" value="${esc(h.start_date || '')}"></label>
      <label class="field"><span>Fine</span><input type="date" name="end_date" value="${esc(h.end_date || '')}"></label>
      <label class="field"><span>Mesi sul progetto</span><input type="number" name="months" min="0" step="0.5" value="${h.months ?? ''}"></label>
      ${can ? `<label class="field"><span>Costo (visibile solo all'unità e al PI)</span><input type="number" name="cost" min="0" step="0.01" value="${cost?.amount ?? ''}"></label>` : ''}
      <div class="field full"><span>Task</span>${taskChecks('task_ids', h.task_ids || [])}</div>
      <label class="field full"><span>Note</span><textarea name="notes">${esc(h.notes || '')}</textarea></label>
      ${isNew ? `<label class="full row" style="gap:8px"><input type="checkbox" name="grant_access"> ${isPI() ? 'Dai anche accesso all’app a questa persona (serve l’email)' : 'Chiedi al PI di dare accesso all’app a questa persona (serve l’email)'}</label>` : ''}
    </form>`,
    foot: can ? `${delBtn(!isNew)}<button class="btn" data-close>Annulla</button><button class="btn primary" id="hs">Salva</button>` : '<button class="btn" data-close>Chiudi</button>',
    onMount: (el, close) => {
      $('#hs', el)?.addEventListener('click', async () => {
        const f = formData($('#hf', el)); const amount = f.cost; const grant = f.grant_access; delete f.cost; delete f.grant_access;
        try {
          let id = h.id;
          if (isNew) id = (await q(sb.from('hires').insert({ ...f, created_by: S.me.id }).select('id')))[0].id; else await q(sb.from('hires').update(f).eq('id', h.id));
          if (amount != null) await q(sb.from('hire_costs').upsert({ hire_id: id, amount }));
          if (grant && f.email && f.person_name && !S.people.some((p) => p.email.toLowerCase() === f.email.toLowerCase())) { await q(sb.from('people').insert({ full_name: f.person_name, email: f.email.toLowerCase(), unit_id: f.unit_id, role: 'member', qualification: f.position })); await loadCore(); }
          close(); toast(grant && !isPI() ? 'Salvato. La richiesta di accesso è stata inviata al PI' : 'Salvato'); rerender();
        } catch (e) { fail(e); }
      });
      armDelete(el, async () => { try { await q(sb.from('hires').delete().eq('id', h.id)); close(); rerender(); } catch (e) { fail(e); } });
    } });
}
function personForm(p) {
  const isNew = !p.id, pi = isPI();
  const units = S.units.filter((u) => canManageUnit(u.id));
  modal({ title: isNew ? 'Nuova persona' : p.full_name,
    body: `<form id="pf" class="form-grid">
      <label class="field full"><span>Nome e cognome</span><input type="text" name="full_name" required value="${esc(p.full_name || '')}"></label>
      <label class="field full"><span>Email istituzionale (serve per il primo accesso)</span><input type="email" name="email" required value="${esc(p.email || '')}" ${!pi && !isNew ? 'disabled' : ''}></label>
      <label class="field"><span>Unità</span><select name="unit_id">${(pi ? S.units : units).map((u) => opt(u.id, u.name, u.id === p.unit_id)).join('')}</select></label>
      <label class="field"><span>Ruolo</span><select name="role" ${pi ? '' : 'disabled'}>${Object.entries(roleLabel).map(([k, v]) => opt(k, v, k === p.role)).join('')}</select></label>
      <label class="field"><span>Qualifica</span><input type="text" name="qualification" value="${esc(p.qualification || '')}"></label>
      <label class="field"><span>Mesi/persona previsti</span><input type="number" name="months_planned" step="0.5" min="0" value="${p.months_planned ?? ''}"></label>
      ${isNew ? '' : `<label class="full row" style="gap:8px"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Accesso attivo</label>`}
    </form><p class="tiny muted" style="margin-top:10px">${pi ? 'Dopo il salvataggio, la persona va su questa app, sceglie «Primo accesso» e crea la propria password con questa email.' : 'La richiesta arriva al PI: dopo l’approvazione la persona sceglie «Primo accesso» e crea la propria password con questa email.'}</p>`,
    foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="ps">Salva</button>',
    onMount: (el, close) => $('#ps', el).onclick = async () => {
      const f = formData($('#pf', el)); if (!f.full_name) return toast('Serve il nome', true);
      if (!pi) { f.role = 'member'; if (!isNew) delete f.email; }
      if (f.email) f.email = f.email.toLowerCase();
      try { if (isNew) await q(sb.from('people').insert(f)); else await q(sb.from('people').update(f).eq('id', p.id)); await loadCore(); close(); toast(isNew && !pi ? 'Richiesta inviata al PI: la persona potrà entrare dopo l’approvazione' : 'Salvato'); rerender(); } catch (e) { fail(e); }
    } });
}

/* =============== BUDGET =============== */
const ITEM_LABEL = { A1: 'A.1 · Personale strutturato (cofinanziamento)', 'A2.1': 'A.2.1 · Contratti di personale da reclutare', B: 'B · Spese generali (45% di A.1 + A.2.1)', C: 'C · Attrezzature e strumenti', D: 'D · Consulenze e servizi', E: 'E · Altri costi operativi (incl. missioni)' };
export async function budgetPage(view, args) {
  setTitle('Budget', 'Proposta originale, ripartizione di riferimento dopo il taglio MUR e ripartizione attuale');
  const [ub, items, missions, log] = await Promise.all([q(sb.from('unit_budget').select('*')), q(sb.from('budget_items').select('*')), q(sb.from('missions').select('unit_id,cost')), q(sb.from('budget_log').select('*').order('changed_at', { ascending: false }).limit(300))]);
  const visible = S.units.filter((u) => ub.some((b) => b.unit_id === u.id));
  if (!visible.length) { view.innerHTML = '<div class="empty">Non hai accesso a nessun budget.</div>'; return; }
  const sel = args[0] && visible.some((u) => u.id === args[0]) ? args[0] : (isPI() ? 'ALL' : visible[0].id);
  const misOf = (u) => missions.filter((x) => x.unit_id === u).reduce((a, x) => a + +x.cost, 0);
  const red = (v) => `<span style="color:var(--bad)">${v}</span>`;
  const cutMur = (b) => b.original_total ? 1 - (b.total_locked - b.a1_locked) / (b.original_total - b.a1_locked) : 0;
  const tabs = `<div class="tabs">${isPI() ? `<button class="${sel === 'ALL' ? 'on' : ''}" data-u="ALL">Riepilogo</button>` : ''}${visible.map((u) => `<button class="${sel === u.id ? 'on' : ''}" data-u="${u.id}">${esc(u.name)}</button>`).join('')}</div>`;
  const legend = `<div class="row tiny muted" style="gap:16px;margin-top:10px">${red('■')} proposta originale<span>■ riferimento dopo il taglio</span><b style="color:var(--text)">■ attuale</b></div>`;

  if (sel === 'ALL') {
    const rows = mainUnits().map((u) => { const b = ub.find((x) => x.unit_id === u.id); const its = items.filter((i) => i.unit_id === u.id); const g = (k, f = 'planned') => +(its.find((i) => i.item === k)?.[f] || 0);
      const planned = its.reduce((a, i) => a + +i.planned, 0); const spent = its.filter((i) => !['A1', 'B'].includes(i.item)).reduce((a, i) => a + +i.spent, 0) + misOf(u.id);
      return { u, b, g, planned, spent }; });
    const T = (f) => rows.reduce((a, r) => a + f(r), 0);
    const cell = (r, k) => `<td class="num">${k === 'A1' ? '' : `<div class="tiny">${red(eur(r.g(k, 'original')))}</div>`}${eur(r.g(k))}</td>`;
    view.innerHTML = tabs + `<div class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Unità</th><th class="num">Totale</th><th class="num">Taglio MUR</th><th class="num">A.1</th><th class="num">A.2.1</th><th class="num">B</th><th class="num">C</th><th class="num">D</th><th class="num">E</th><th class="num">Da ripartire</th><th class="num">Speso</th></tr></thead><tbody>
      ${rows.map((r) => `<tr class="click" data-u="${r.u.id}"><td>${unitTag(r.u.id)}</td><td class="num"><div class="tiny">${red(eur(r.b.original_total))}</div><b>${eur(r.b.total_locked)}</b></td><td class="num">−${(cutMur(r.b) * 100).toFixed(2).replace('.', ',')}%</td>${['A1', 'A2.1', 'B', 'C', 'D', 'E'].map((k) => cell(r, k)).join('')}<td class="num" ${r.b.total_locked - r.planned > 1 ? 'style="color:var(--warn)"' : ''}>${eur(r.b.total_locked - r.planned)}</td><td class="num">${eur(r.spent)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td>Totale</td><td class="num"><div class="tiny">${red(eur(T((r) => +r.b.original_total)))}</div>${eur(T((r) => +r.b.total_locked))}</td><td></td>${['A1', 'A2.1', 'B', 'C', 'D', 'E'].map((k) => `<td class="num">${k === 'A1' ? '' : `<div class="tiny">${red(eur(T((r) => r.g(k, 'original'))))}</div>`}${eur(T((r) => r.g(k)))}</td>`).join('')}<td class="num">${eur(T((r) => r.b.total_locked - r.planned))}</td><td class="num">${eur(T((r) => r.spent))}</td></tr></tfoot></table></div>
      <div class="row tiny muted" style="gap:16px;margin-top:10px">${red('■')} proposta originale<b style="color:var(--text)">■ ripartizione attuale</b></div>
      <p class="tiny muted" style="margin-top:6px">Totali dall'Allegato A del MUR: A.1 invariato, contributo MUR ridotto del 22,10% per tutte le unità. UNIMI-Papiri è dentro la voce B di UNIMI.</p></div>`;
  } else {
    const u = unit(sel), b = ub.find((x) => x.unit_id === sel), its = items.filter((i) => i.unit_id === sel), sub = !!u.parent_id;
    const can = canManageUnit(sel), cap = sub ? +b.allocation_from_parent_b : +b.total_locked;
    const planned = its.reduce((a, i) => a + +i.planned, 0);
    const children = S.units.filter((x) => x.parent_id === sel);
    const order = sub ? ['A2.1', 'C', 'D', 'E'] : ['A1', 'A2.1', 'B', 'C', 'D', 'E'];
    const mis = misOf(sel);
    const differs = its.some((i) => i.reference != null && Math.abs(+i.reference - +i.planned) > 0.005);
    view.innerHTML = tabs + `<div class="stack">
      <div class="grid g3">
        <div class="card stat"><div class="k">${sub ? 'Assegnato da ' + esc(unit(u.parent_id).name) : 'Totale dell\'unità'}</div><div class="v">${eur(cap)}</div><div class="s">${sub ? 'quota della voce B' : `${red(eur(b.original_total))} nella proposta · −${(cutMur(b) * 100).toFixed(2).replace('.', ',')}% sul contributo MUR`}</div></div>
        <div class="card stat"><div class="k">Da ripartire</div><div class="v" style="${cap - planned > 1 ? 'color:var(--warn)' : ''}">${eur(cap - planned)}</div><div class="s">${cap - planned > 1 ? 'assegnalo alle voci' : 'tutto ripartito'}</div></div>
        <div class="card stat"><div class="k">Speso</div><div class="v">${eur(its.reduce((a, i) => a + +i.spent, 0) + mis)}</div><div class="s">di cui missioni ${eur(mis)}</div></div></div>
      <div class="card"><div class="card-head"><h2>${esc(u.institution)}</h2><div class="row">${can && !sub && differs ? '<button class="btn small" id="reset">Torna al riferimento</button>' : ''}${can ? '<span class="tiny muted">Clicca una voce per cambiarla</span>' : '<span class="badge">sola lettura</span>'}</div></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Voce</th>${sub ? '' : '<th class="num">Proposta</th><th class="num">Riferimento</th>'}<th class="num">Attuale</th><th class="num">Impegnato</th><th class="num">Speso</th><th class="num">Residuo</th></tr></thead><tbody>
        ${order.map((k) => { const it = its.find((i) => i.item === k) || { planned: 0, committed: 0, spent: 0 }; const sp = +it.spent + (k === 'E' ? mis : 0); const locked = k === 'A1' || k === 'B';
          const delta = it.reference != null ? +it.planned - +it.reference : 0;
          return `<tr class="${can && k !== 'A1' ? 'click' : ''}" data-item="${k}"><td>${esc(ITEM_LABEL[k])}${locked ? ` <span class="lock">🔒 ${k === 'A1' ? 'fissato MUR' : 'calcolato'}</span>` : ''}${it.notes ? `<div class="tiny muted">${esc(it.notes)}</div>` : ''}</td>
          ${sub ? '' : `<td class="num">${red(eur2(it.original))}</td><td class="num muted">${eur2(it.reference)}</td>`}
          <td class="num"><b>${eur2(it.planned)}</b>${Math.abs(delta) > 0.005 ? `<div class="tiny" style="color:${delta > 0 ? 'var(--ok)' : 'var(--warn)'}">${delta > 0 ? '+' : ''}${eur2(delta)}</div>` : ''}</td>
          ${k === 'A1' ? '<td class="num faint">-</td><td class="num faint">-</td><td class="num faint">-</td>' : `<td class="num">${eur2(it.committed)}</td><td class="num">${eur2(sp)}</td><td class="num">${eur2(+it.planned - sp)}</td>`}</tr>`; }).join('')}
        </tbody><tfoot><tr><td>Totale</td>${sub ? '' : `<td class="num">${red(eur2(b.original_total))}</td><td class="num muted">${eur2(its.reduce((a, i) => a + +(i.reference || 0), 0))}</td>`}<td class="num">${eur2(planned)}</td><td class="num">${eur2(its.reduce((a, i) => a + +i.committed, 0))}</td><td class="num">${eur2(its.reduce((a, i) => a + +i.spent, 0) + mis)}</td><td></td></tr></tfoot></table></div>
        ${sub ? '' : legend + `<p class="tiny muted" style="margin-top:8px">Il MUR ha ridotto il contributo del ${(cutMur(b) * 100).toFixed(2).replace('.', ',')}% e lasciato invariato A.1. Il <b>riferimento</b> applica lo stesso taglio a A.2.1, C, D ed E (−${((1 - +b.items_cut_factor) * 100).toFixed(2).replace('.', ',')}%): è un po' più del ${(cutMur(b) * 100).toFixed(2).replace('.', ',')}% perché B resta il 45% di A.1 + A.2.1 e A.1 non si riduce. La colonna <b>attuale</b> parte dal riferimento e il responsabile di unità la cambia come preferisce, entro il totale.</p>`}</div>
      ${children.map((c) => { const cb = ub.find((x) => x.unit_id === c.id); const bB = +(its.find((i) => i.item === 'B')?.planned || 0); return cb ? `<div class="card"><div class="card-head"><h2>Sottounità ${esc(c.name)}</h2>${can ? `<button class="btn" data-alloc="${c.id}">Modifica assegnazione</button>` : ''}</div><p class="small">Assegnati dalla voce B: <b>${eur(cb.allocation_from_parent_b)}</b> su ${eur(bB)} · responsabile ${esc(S.people.find((p) => p.unit_id === c.id && p.role === 'sub_ru')?.full_name || '-')}</p></div>` : ''; }).join('')}
      <div class="card"><h2>Storico modifiche</h2>${log.filter((l) => l.unit_id === sel).length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quando</th><th>Chi</th><th>Voce</th><th>Campo</th><th class="num">Da</th><th class="num">A</th><th>Motivo</th></tr></thead><tbody>${log.filter((l) => l.unit_id === sel).slice(0, 60).map((l) => `<tr><td class="small">${fmtDT(l.changed_at)}</td><td class="small">${esc(person(l.changed_by)?.full_name || 'sistema')}</td><td>${esc(l.item)}</td><td class="small">${esc(l.field)}</td><td class="num">${eur2(l.old_value)}</td><td class="num">${eur2(l.new_value)}</td><td class="small">${esc(l.reason || '')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nessuna modifica</div>'}</div>
    </div>`;
    if (can) $$('[data-item]', view).forEach((tr) => { const k = tr.dataset.item; if (k === 'A1') return; tr.onclick = () => itemForm(sel, its.find((i) => i.item === k), k === 'B', cap - planned); });
    $$('[data-alloc]', view).forEach((bt) => bt.onclick = () => allocForm(bt.dataset.alloc, ub.find((x) => x.unit_id === bt.dataset.alloc)));
    $('#reset')?.addEventListener('click', (e) => {
      const bt = e.currentTarget; if (!bt.dataset.armed) { bt.dataset.armed = 1; bt.textContent = 'Conferma: riporta tutte le voci al riferimento'; return; }
      q(sb.rpc('reset_budget_to_reference', { p_unit: sel, p_reason: null })).then(() => { toast('Voci riportate al riferimento'); rerender(); }).catch(fail);
    });
  }
  $$('.tabs button', view).forEach((bt) => bt.onclick = () => location.hash = `#/budget/${bt.dataset.u}`);
  $$('tr[data-u]', view).forEach((tr) => tr.onclick = () => location.hash = `#/budget/${tr.dataset.u}`);
}
function itemForm(u, it, isB, free) {
  modal({ title: `${unit(u).name} · ${ITEM_LABEL[it.item]}`,
    body: `${it.reference != null ? `<p class="small" style="margin-bottom:14px"><span style="color:var(--bad)">Proposta ${eur2(it.original)}</span> · riferimento dopo il taglio <b>${eur2(it.reference)}</b></p>` : ''}<form id="bf" class="form-grid">
      <label class="field"><span>Attuale (€)</span><input type="number" name="planned" step="0.01" min="0" value="${it.planned}" ${isB ? 'disabled' : ''}></label>
      <div class="field"><span>Ancora da ripartire</span><div style="padding-top:10px"><b>${eur2(free)}</b></div></div>
      <label class="field"><span>Impegnato (€)</span><input type="number" name="committed" step="0.01" min="0" value="${it.committed}"></label>
      <label class="field"><span>Speso (€)${it.item === 'E' ? ' esclusi viaggi' : ''}</span><input type="number" name="spent" step="0.01" min="0" value="${it.spent}"></label>
      <label class="field full"><span>Note</span><input type="text" name="notes" value="${esc(it.notes || '')}"></label>
      <label class="field full"><span>Motivo della modifica (finisce nello storico)</span><input type="text" name="reason" placeholder="es. rimodulazione dopo bando postdoc"></label>
    </form>${isB ? '<p class="tiny muted" style="margin-top:8px">Il previsto di B è calcolato; qui puoi aggiornare solo impegnato e speso.</p>' : it.item === 'A2.1' ? '<p class="tiny muted" style="margin-top:8px">Cambiando A.2.1 cambia anche B (45% di A.1 + A.2.1): tienine conto nel residuo.</p>' : ''}`,
    foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="bs">Salva</button>',
    onMount: (el, close) => $('#bs', el).onclick = async () => {
      const f = formData($('#bf', el));
      try { await q(sb.rpc('update_budget_item', { p_unit: u, p_item: it.item, p_planned: isB ? null : f.planned, p_committed: f.committed, p_spent: f.spent, p_notes: f.notes ?? '', p_reason: f.reason })); close(); toast('Budget aggiornato'); rerender(); } catch (e) { fail(e); }
    } });
}
function allocForm(u, b) {
  modal({ title: `Assegnazione a ${unit(u).name}`, body: `<label class="field"><span>Importo dalla voce B di ${esc(unit(unit(u).parent_id).name)} (€)</span><input type="number" id="al" min="0" step="0.01" value="${b.allocation_from_parent_b}"></label>`,
    foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="as">Salva</button>',
    onMount: (el, close) => $('#as', el).onclick = async () => { try { await q(sb.rpc('set_subunit_allocation', { p_unit: u, p_amount: Number($('#al', el).value) })); close(); toast('Assegnazione aggiornata'); rerender(); } catch (e) { fail(e); } } });
}

/* =============== MISSIONS =============== */
export async function missionsPage(view) {
  setTitle('Missioni', 'Viaggi del personale, collegati ai task · il costo si somma alla voce E');
  const list = await q(sb.from('missions').select('*').order('start_date', { ascending: false }));
  const canAdd = isRU();
  view.innerHTML = `<div class="card"><div class="card-head"><h2>${isPI() ? 'Tutte le unità' : esc(unit(S.me.unit_id).name)}</h2>${canAdd ? '<button class="btn primary" id="add">Nuova missione</button>' : ''}</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quando</th><th>Chi</th><th>Dove</th><th>Scopo</th><th>Task</th><th>Unità</th><th>Stato</th><th class="num">Costo</th></tr></thead><tbody>
    ${list.map((m) => `<tr class="click" data-id="${m.id}"><td class="small">${fmtDate(m.start_date)}${m.end_date && m.end_date !== m.start_date ? ' - ' + fmtDate(m.end_date) : ''}</td><td>${esc(m.person_name)}</td><td>${esc(m.destination || '')}</td><td class="small">${esc(m.purpose || '')}</td><td>${m.task_id || '-'}</td><td>${unitTag(m.unit_id)}</td><td>${statusBadge(m.status)}</td><td class="num">${eur2(m.cost)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Nessuna missione registrata</td></tr>'}
    </tbody>${list.length ? `<tfoot><tr><td colspan="7">Totale</td><td class="num">${eur2(list.reduce((a, m) => a + +m.cost, 0))}</td></tr></tfoot>` : ''}</table></div>
    <p class="tiny muted" style="margin-top:10px">Le missioni le vedono la propria unità e il PI.</p></div>`;
  const form = (m) => {
    const isNew = !m.id, can = isNew || canManageUnit(m.unit_id);
    modal({ title: isNew ? 'Nuova missione' : 'Missione', body: `<form id="mf" class="form-grid">
      <label class="field"><span>Unità</span><select name="unit_id">${S.units.filter((u) => canManageUnit(u.id) || u.id === m.unit_id).map((u) => opt(u.id, u.name, u.id === m.unit_id)).join('')}</select></label>
      <label class="field"><span>Persona</span><input type="text" name="person_name" list="ppl" required value="${esc(m.person_name || '')}"><datalist id="ppl">${S.people.map((p) => `<option value="${esc(p.full_name)}">`).join('')}</datalist></label>
      <label class="field"><span>Destinazione</span><input type="text" name="destination" value="${esc(m.destination || '')}"></label>
      <label class="field"><span>Task</span><select name="task_id">${opt('', '-')}${S.tasks.map((t) => opt(t.id, `${t.id} · ${t.title}`, t.id === m.task_id)).join('')}</select></label>
      <label class="field"><span>Dal</span><input type="date" name="start_date" value="${esc(m.start_date || '')}"></label><label class="field"><span>Al</span><input type="date" name="end_date" value="${esc(m.end_date || '')}"></label>
      <label class="field"><span>Costo (€)</span><input type="number" name="cost" min="0" step="0.01" value="${m.cost ?? 0}"></label>
      <label class="field"><span>Stato</span><select name="status">${['pianificata', 'svolta', 'rimborsata'].map((s) => opt(s, s, s === m.status)).join('')}</select></label>
      <label class="field full"><span>Scopo</span><input type="text" name="purpose" value="${esc(m.purpose || '')}" placeholder="conferenza, misure, riunione…"></label></form>`,
      foot: can ? `${delBtn(!isNew)}<button class="btn" data-close>Annulla</button><button class="btn primary" id="ms">Salva</button>` : '<button class="btn" data-close>Chiudi</button>',
      onMount: (el, close) => {
        $('#ms', el)?.addEventListener('click', async () => { const f = formData($('#mf', el)); if (!f.person_name) return toast('Indica la persona', true); try { if (isNew) await q(sb.from('missions').insert({ ...f, created_by: S.me.id })); else await q(sb.from('missions').update(f).eq('id', m.id)); close(); rerender(); } catch (e) { fail(e); } });
        armDelete(el, async () => { try { await q(sb.from('missions').delete().eq('id', m.id)); close(); rerender(); } catch (e) { fail(e); } });
      } });
  };
  $('#add')?.addEventListener('click', () => form({ unit_id: S.me.unit_id, status: 'pianificata' }));
  $$('[data-id]', view).forEach((tr) => tr.onclick = () => form(list.find((m) => m.id === tr.dataset.id)));
}

/* =============== PAPYRI =============== */
export async function papyriPage(view, args) {
  const [papyri, moves, exps] = await Promise.all([q(sb.from('papyri').select('*').order('code')), q(sb.from('papyrus_moves').select('*').order('moved_on')), q(sb.from('exposures').select('*').order('measured_on'))]);
  const sum = (pid, k) => exps.filter((e) => e.papyrus_id === pid).reduce((a, e) => a + (+e[k] || 0), 0);
  if (args[0]) {
    const p = papyri.find((x) => x.id === args[0]); if (!p) { location.hash = '#/papiri'; return; }
    setTitle(p.code, `${esc(p.kind)} · ${esc(p.collection || '')}`);
    const pe = exps.filter((e) => e.papyrus_id === p.id), pm = moves.filter((m) => m.papyrus_id === p.id);
    let cum = 0; const pts = pe.map((e) => { cum += +e.fluence_j_cm2 || 0; return { d: e.measured_on, v: cum }; });
    view.innerHTML = `<div class="stack"><div class="row no-print"><a href="#/papiri" class="btn small">← Registro</a><span class="spacer"></span>${isRU() ? '<button class="btn" id="edit">Modifica scheda</button><button class="btn" id="mv">Registra spostamento</button><button class="btn primary" id="ex">Registra misura</button>' : ''}</div>
      <div class="grid g3"><div class="card stat"><div class="k">Fluenza cumulata</div><div class="v">${sum(p.id, 'fluence_j_cm2').toPrecision(3)}</div><div class="s">J/cm² su ${pe.length} misure</div></div>
        <div class="card stat"><div class="k">Fotoni cumulati</div><div class="v">${sum(p.id, 'photons') ? sum(p.id, 'photons').toExponential(2) : '-'}</div><div class="s">dove registrati</div></div>
        <div class="card stat"><div class="k">Dove si trova</div><div class="v" style="font-size:22px">${unitTag(p.current_unit)}</div><div class="s">${esc(p.status)}</div></div></div>
      ${pts.length > 1 ? `<div class="card"><h2>Dose cumulata nel tempo</h2>${spark(pts)}</div>` : ''}
      <div class="card"><h2>Misure</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Unità</th><th>Tecnica</th><th class="num">λ (nm)</th><th class="num">Fluenza (J/cm²)</th><th class="num">Fotoni</th><th class="num">Durata (s)</th><th>Task</th><th>Operatore</th></tr></thead><tbody>
        ${pe.map((e) => `<tr><td class="small">${fmtDate(e.measured_on)}</td><td>${unitTag(e.unit_id)}</td><td>${esc(e.technique || '')}${e.notes ? `<div class="tiny muted">${esc(e.notes)}</div>` : ''}</td><td class="num">${e.wavelength_nm ?? ''}</td><td class="num">${e.fluence_j_cm2 ?? ''}</td><td class="num">${e.photons != null ? Number(e.photons).toExponential(2) : ''}</td><td class="num">${e.duration_s ?? ''}</td><td>${e.task_id || ''}</td><td class="small">${esc(e.operator || '')}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">Nessuna misura</td></tr>'}</tbody></table></div></div>
      <div class="card"><h2>Catena di custodia</h2><div class="list">${pm.map((m) => `<div class="li"><div class="date-chip"><b>${new Date(m.moved_on).getDate()}</b><small>${new Date(m.moved_on).toLocaleDateString('it-IT', { month: 'short' })}</small></div><div><div class="small">${unitTag(m.from_unit)} → ${unitTag(m.to_unit)}</div><div class="tiny muted">${esc(m.carried_by || '')} ${esc(m.notes || '')}</div></div></div>`).join('') || '<div class="empty">Nessuno spostamento</div>'}</div></div>
      ${p.description || p.notes ? `<div class="card"><h2>Descrizione</h2><p class="small">${esc(p.description || '')}</p><p class="small muted" style="margin-top:8px">${esc(p.notes || '')}</p></div>` : ''}</div>`;
    $('#edit')?.addEventListener('click', () => papyrusForm(p));
    $('#mv')?.addEventListener('click', () => modal({ title: 'Spostamento', body: `<form id="f" class="form-grid"><label class="field"><span>Da</span><select name="from_unit">${S.units.map((u) => opt(u.id, u.name, u.id === p.current_unit)).join('')}</select></label><label class="field"><span>A</span><select name="to_unit">${S.units.map((u) => opt(u.id, u.name)).join('')}</select></label><label class="field"><span>Data</span><input type="date" name="moved_on" required value="${iso(new Date())}"></label><label class="field"><span>Trasportato da</span><input type="text" name="carried_by"></label><label class="field full"><span>Note (condition report, assicurazione…)</span><textarea name="notes"></textarea></label></form>`,
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="s">Salva</button>', onMount: (el, close) => $('#s', el).onclick = async () => { const f = formData($('#f', el)); try { await q(sb.from('papyrus_moves').insert({ ...f, papyrus_id: p.id, created_by: S.me.id })); await q(sb.from('papyri').update({ current_unit: f.to_unit, status: 'in misura' }).eq('id', p.id)); close(); rerender(); } catch (e) { fail(e); } } }));
    $('#ex')?.addEventListener('click', () => modal({ title: 'Nuova misura', wide: true, body: `<form id="f" class="form-grid"><label class="field"><span>Data</span><input type="date" name="measured_on" required value="${iso(new Date())}"></label><label class="field"><span>Unità</span><select name="unit_id">${S.units.filter((u) => canManageUnit(u.id)).map((u) => opt(u.id, u.name, u.id === S.me.unit_id)).join('')}</select></label>
      <label class="field"><span>Tecnica</span><input type="text" name="technique" placeholder="Q-OCT, CAM, FLIM, ghost imaging…"></label><label class="field"><span>Task</span><select name="task_id">${opt('', '-')}${S.tasks.map((t) => opt(t.id, t.id)).join('')}</select></label>
      <label class="field"><span>Lunghezza d'onda (nm)</span><input type="number" step="any" name="wavelength_nm"></label><label class="field"><span>Fluenza (J/cm²)</span><input type="number" step="any" name="fluence_j_cm2"></label>
      <label class="field"><span>Numero di fotoni</span><input type="number" step="any" name="photons"></label><label class="field"><span>Durata (s)</span><input type="number" step="any" name="duration_s"></label>
      <label class="field"><span>Operatore</span><input type="text" name="operator" value="${esc(S.me.full_name)}"></label><label class="field full"><span>Note</span><textarea name="notes"></textarea></label></form>`,
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="s">Salva</button>', onMount: (el, close) => $('#s', el).onclick = async () => { const f = formData($('#f', el)); try { await q(sb.from('exposures').insert({ ...f, papyrus_id: p.id, created_by: S.me.id })); close(); rerender(); } catch (e) { fail(e); } } }));
    return;
  }
  setTitle('Registro papiri', 'Mock-up e frammenti autentici: posizione, spostamenti e dose di luce ricevuta');
  view.innerHTML = `<div class="card"><div class="card-head"><h2>Campioni</h2>${isRU() ? '<button class="btn primary" id="add">Nuovo campione</button>' : ''}</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Codice</th><th>Tipo</th><th>Collezione</th><th>Si trova a</th><th>Stato</th><th class="num">Misure</th><th class="num">Fluenza cumulata (J/cm²)</th></tr></thead><tbody>
    ${papyri.map((p) => `<tr class="click" data-id="${p.id}"><td><b>${esc(p.code)}</b></td><td>${p.kind === 'autentico' ? '<span class="badge gold">autentico</span>' : '<span class="badge">mock-up</span>'}</td><td class="small">${esc(p.collection || '')}</td><td>${unitTag(p.current_unit)}</td><td>${statusBadge(p.status)}</td><td class="num">${exps.filter((e) => e.papyrus_id === p.id).length}</td><td class="num">${sum(p.id, 'fluence_j_cm2').toPrecision(3)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nessun campione registrato. I mock-up del T4.1 sono i primi da inserire.</td></tr>'}
    </tbody></table></div></div>`;
  $('#add')?.addEventListener('click', () => papyrusForm({ kind: 'mock-up', current_unit: 'UNICA', status: 'in collezione' }));
  $$('[data-id]', view).forEach((tr) => tr.onclick = () => location.hash = `#/papiri/${tr.dataset.id}`);
}
function papyrusForm(p) {
  const isNew = !p.id;
  modal({ title: isNew ? 'Nuovo campione' : p.code, body: `<form id="f" class="form-grid"><label class="field"><span>Codice</span><input type="text" name="code" required value="${esc(p.code || '')}" placeholder="es. P.Mil.Vogl. … / MU-01"></label>
    <label class="field"><span>Tipo</span><select name="kind">${['mock-up', 'autentico'].map((k) => opt(k, k, k === p.kind)).join('')}</select></label>
    <label class="field"><span>Collezione</span><input type="text" name="collection" value="${esc(p.collection || '')}"></label>
    <label class="field"><span>Si trova a</span><select name="current_unit">${S.units.map((u) => opt(u.id, u.name, u.id === p.current_unit)).join('')}</select></label>
    <label class="field"><span>Stato</span><select name="status">${['in collezione', 'in transito', 'in misura', 'restituito'].map((s) => opt(s, s, s === p.status)).join('')}</select></label>
    <label class="field full"><span>Descrizione</span><textarea name="description">${esc(p.description || '')}</textarea></label><label class="field full"><span>Note</span><textarea name="notes">${esc(p.notes || '')}</textarea></label></form>`,
    foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="s">Salva</button>',
    onMount: (el, close) => $('#s', el).onclick = async () => { const f = formData($('#f', el)); if (!f.code) return toast('Serve un codice', true); try { if (isNew) await q(sb.from('papyri').insert({ ...f, created_by: S.me.id })); else await q(sb.from('papyri').update(f).eq('id', p.id)); close(); rerender(); } catch (e) { fail(e); } } });
}
function spark(pts) {
  const W = 700, H = 160, P = 30; const xs = pts.map((p) => new Date(p.d).getTime()); const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1; const ymax = Math.max(...pts.map((p) => p.v)) || 1;
  const X = (t) => P + (t - x0) / (x1 - x0 || 1) * (W - 2 * P), Y = (v) => H - P - v / ymax * (H - 2 * P);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(new Date(p.d).getTime()).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Fluenza cumulata"><line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="#E9DDC4"/><path d="${d}" fill="none" stroke="#B8862B" stroke-width="2.2"/>${pts.map((p) => `<circle cx="${X(new Date(p.d).getTime())}" cy="${Y(p.v)}" r="3.5" fill="#B8862B"/>`).join('')}<text x="${P}" y="${P - 10}" font-size="12" fill="#7A6748">max ${ymax.toPrecision(3)} J/cm²</text></svg>`;
}

/* =============== MEETINGS =============== */
const pad = (n) => String(n).padStart(2, '0');
const icsDate = (d) => { const z = new Date(d); return `${z.getUTCFullYear()}${pad(z.getUTCMonth() + 1)}${pad(z.getUTCDate())}T${pad(z.getUTCHours())}${pad(z.getUTCMinutes())}00Z`; };
const timeOf = (d) => d ? new Date(d).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
function mtWhen(mt) { return mt.starts_at ? `${fmtDate(mt.held_on)}, ${timeOf(mt.starts_at)}${mt.ends_at ? '-' + timeOf(mt.ends_at) : ''}` : fmtDate(mt.held_on); }
function mtTimes(mt) { const s = mt.starts_at ? new Date(mt.starts_at) : new Date(mt.held_on + 'T10:00:00'); const e = mt.ends_at ? new Date(mt.ends_at) : new Date(s.getTime() + 3600000); return [s, e]; }
function mtDetails(mt, points) { return [mt.video_url ? `Collegamento: ${mt.video_url}` : '', mt.location ? `Luogo: ${mt.location}` : '', points.length ? 'Ordine del giorno:\n' + points.map((p, i) => `${i + 1}. ${p.title}`).join('\n') : (mt.agenda || ''), `Scheda nell'app: ${location.origin + location.pathname}#/riunioni/${mt.id}`].filter(Boolean).join('\n\n'); }
function icsFile(mt, points) {
  const [s, e] = mtTimes(mt); const esc2 = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//POMODORO PRIN//IT', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:mt-${mt.id}@pomodoro-prin`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(s)}`, `DTEND:${icsDate(e)}`,
    `SUMMARY:${esc2('POMODORO · ' + mt.title)}`, `DESCRIPTION:${esc2(mtDetails(mt, points))}`, mt.location || mt.video_url ? `LOCATION:${esc2(mt.location || mt.video_url)}` : '', mt.video_url ? `URL:${mt.video_url}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
}
function calLinks(mt, points) {
  const [s, e] = mtTimes(mt); const t = encodeURIComponent('POMODORO · ' + mt.title), d = encodeURIComponent(mtDetails(mt, points)), l = encodeURIComponent(mt.location || mt.video_url || '');
  return { google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${t}&dates=${icsDate(s)}/${icsDate(e)}&details=${d}&location=${l}`,
    outlook: `https://outlook.office.com/calendar/0/deeplink/compose?subject=${t}&startdt=${encodeURIComponent(s.toISOString())}&enddt=${encodeURIComponent(e.toISOString())}&body=${d}&location=${l}` };
}
const inviteesOf = (mt) => (mt.invitees || []).length ? mt.invitees.map(person).filter(Boolean) : S.people.filter((p) => p.active && p.approved);

export async function meetingsPage(view, args) {
  if (args[0] && args[1] === 'live') return liveMeeting(view, args[0]);
  const [meetings, actions] = await Promise.all([q(sb.from('meetings').select('*').order('held_on', { ascending: false })), q(sb.from('action_items').select('*'))]);
  if (args[0]) {
    const mt = meetings.find((x) => x.id === args[0]); if (!mt) { location.hash = '#/riunioni'; return; }
    const points = await q(sb.from('meeting_points').select('*').eq('meeting_id', mt.id).order('sort'));
    setTitle(mt.title, mtWhen(mt));
    const acts = actions.filter((a) => a.meeting_id === mt.id), inv = inviteesOf(mt), links = calLinks(mt, points);
    view.innerHTML = `<div class="stack"><div class="row no-print"><a class="btn small" href="#/riunioni">← Riunioni</a><span class="spacer"></span>${isRU() ? '<button class="btn" id="edit">Modifica</button>' : ''}${mt.status !== 'conclusa' ? `<a class="btn primary" href="#/riunioni/${mt.id}/live">${isRU() ? 'Avvia il verbale in diretta' : 'Segui il verbale in diretta'}</a>` : ''}</div>
      <div class="card no-print"><div class="grid g2"><dl class="kv"><dt>Quando</dt><dd>${esc(mtWhen(mt))}</dd>${mt.location ? `<dt>Luogo</dt><dd>${esc(mt.location)}</dd>` : ''}<dt>Invitati</dt><dd class="small">${(mt.invitees || []).length ? inv.map((p) => esc(p.full_name)).join(', ') : 'tutto il consorzio'}</dd><dt>Stato</dt><dd>${statusBadge(mt.status)}</dd></dl>
        <div class="stack" style="gap:10px">${mt.video_url && /^https?:\/\//.test(mt.video_url) ? `<a class="btn primary" href="${esc(mt.video_url)}" target="_blank" rel="noopener">Entra nella videochiamata</a>` : ''}
          <div class="row"><span class="small muted">Aggiungi al calendario:</span><button class="btn small" id="ics">File .ics</button><a class="btn small" href="${esc(links.outlook)}" target="_blank" rel="noopener">Outlook</a><a class="btn small" href="${esc(links.google)}" target="_blank" rel="noopener">Google</a></div>
          <p class="tiny muted">Chi ha collegato il calendario dal Profilo la vede già comparire da solo, con orario e link.</p></div></div></div>
      ${mt.minutes ? `<div class="card"><div class="card-head"><h2>Verbale</h2><button class="btn small no-print" onclick="window.print()">Stampa o PDF</button></div><div class="small" style="white-space:pre-wrap;line-height:1.6">${esc(mt.minutes)}</div></div>`
        : `<div class="card"><h2>Ordine del giorno</h2>${points.length ? `<ol class="small">${points.map((p) => `<li>${esc(p.title)}</li>`).join('')}</ol>` : `<div class="small" style="white-space:pre-wrap">${esc(mt.agenda || '-')}</div>`}</div>`}
      <div class="card"><div class="card-head"><h2>Azioni</h2></div><div class="list">${acts.map((a) => `<div class="li"><input type="checkbox" data-a="${a.id}" ${a.done ? 'checked' : ''} ${isRU() || a.assignee === S.me.id ? '' : 'disabled'} aria-label="Fatto"><div style="flex:1"><div class="small" style="${a.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(a.text.replace(/^\[(\d+)\] /, 'Punto $1: '))}</div><div class="tiny muted">${esc(person(a.assignee)?.full_name || 'non assegnata')}${a.due_date ? ' · entro ' + fmtDate(a.due_date) : ''}</div></div></div>`).join('') || '<div class="empty">Nessuna azione</div>'}</div></div></div>`;
    $('#edit')?.addEventListener('click', () => meetingForm(mt, points));
    $('#ics').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsFile(mt, points)], { type: 'text/calendar' })); a.download = `riunione-${mt.held_on}.ics`; a.click(); };
    $$('[data-a]', view).forEach((c) => c.onchange = async () => { try { await q(sb.from('action_items').update({ done: c.checked }).eq('id', c.dataset.a)); } catch (e) { fail(e); c.checked = !c.checked; } });
    return;
  }
  setTitle('Riunioni', 'Inviti con link alla videochiamata, verbale compilato durante la riunione');
  const today = iso(new Date());
  const row = (mt) => { const a = actions.filter((x) => x.meeting_id === mt.id); const d = new Date(mt.held_on + 'T00:00:00'); return `<a class="li" href="#/riunioni/${mt.id}" style="color:inherit"><div class="date-chip"><b>${d.getDate()}</b><small>${d.toLocaleDateString('it-IT', { month: 'short' })} ${String(d.getFullYear()).slice(2)}</small></div><div style="flex:1;min-width:0"><div><b>${esc(mt.title)}</b></div><div class="tiny muted">${mt.starts_at ? timeOf(mt.starts_at) + (mt.ends_at ? '-' + timeOf(mt.ends_at) : '') + ' · ' : ''}${mt.video_url ? 'online · ' : ''}${mt.location ? esc(mt.location) + ' · ' : ''}${a.filter((x) => !x.done).length} azioni aperte</div></div>${mt.video_url && /^https?:\/\//.test(mt.video_url) && mt.status !== 'conclusa' ? `<span class="btn small primary" data-join="${esc(mt.video_url)}" role="link" tabindex="0">Entra</span>` : ''}${statusBadge(mt.status)}</a>`; };
  const next = meetings.filter((x) => x.held_on >= today && x.status !== 'conclusa').reverse(), past = meetings.filter((x) => !(x.held_on >= today && x.status !== 'conclusa'));
  view.innerHTML = `<div class="stack"><div class="card"><div class="card-head"><h2>In programma</h2>${isRU() ? '<button class="btn primary" id="add">Nuova riunione</button>' : ''}</div><div class="list">${next.map(row).join('') || '<div class="empty">Nessuna riunione in programma</div>'}</div></div>
    ${past.length ? `<div class="card"><h2>Passate</h2><div class="list">${past.map(row).join('')}</div></div>` : ''}</div>`;
  $('#add')?.addEventListener('click', () => meetingForm({ held_on: today, status: 'programmata', invitees: [] }, []));
  $$('[data-join]', view).forEach((b) => { const go = (e) => { e.preventDefault(); e.stopPropagation(); window.open(b.dataset.join, '_blank', 'noopener'); }; b.onclick = go; b.onkeydown = (e) => e.key === 'Enter' && go(e); });
}

function meetingForm(mt, points) {
  const isNew = !mt.id, all = !(mt.invitees || []).length;
  const ppl = S.people.filter((p) => p.active && p.approved);
  modal({ title: isNew ? 'Nuova riunione' : 'Modifica riunione', wide: true, body: `<form id="f" class="form-grid">
    <label class="field full"><span>Titolo</span><input type="text" name="title" required value="${esc(mt.title || '')}" placeholder="es. Riunione di consorzio, kick-off WP2…"></label>
    <label class="field"><span>Data</span><input type="date" name="held_on" required value="${esc(mt.held_on || '')}"></label>
    <div class="field"><span>Orario</span><div class="row" style="flex-wrap:nowrap"><input type="time" name="t0" value="${mt.starts_at ? timeOf(mt.starts_at) : '10:00'}" aria-label="Inizio"><span>-</span><input type="time" name="t1" value="${mt.ends_at ? timeOf(mt.ends_at) : '11:00'}" aria-label="Fine"></div></div>
    <label class="field"><span>Link videochiamata (Teams, Zoom, Meet)</span><input type="url" name="video_url" value="${esc(mt.video_url || '')}" placeholder="https://teams.microsoft.com/…"></label>
    <label class="field"><span>Luogo (se in presenza)</span><input type="text" name="location" value="${esc(mt.location || '')}"></label>
    <div class="field full"><span>Invitati</span><label class="row" style="gap:6px;color:var(--text)"><input type="checkbox" id="all" ${all ? 'checked' : ''}> Tutto il consorzio</label>
      <div class="checks" id="who" style="margin-top:6px;${all ? 'display:none' : ''}">${ppl.map((p) => `<label><input type="checkbox" data-multi name="invitees" value="${p.id}" ${(mt.invitees || []).includes(p.id) ? 'checked' : ''}>${esc(p.full_name)}</label>`).join('')}</div></div>
    <label class="field full"><span>Ordine del giorno, un punto per riga</span><textarea name="agenda">${esc(points.length ? points.map((p) => p.title).join('\n') : mt.agenda || '')}</textarea></label>
    ${isNew ? '' : `<label class="field full"><span>Verbale</span><textarea name="minutes" style="min-height:160px">${esc(mt.minutes || '')}</textarea></label>`}
    </form><p class="tiny muted" style="margin-top:8px">Al salvataggio gli invitati ricevono una notifica nell'app e la riunione compare nel loro calendario collegato.</p>`,
    foot: `${delBtn(!isNew)}<button class="btn" data-close>Annulla</button><button class="btn primary" id="s">${isNew ? 'Crea e invita' : 'Salva'}</button>`,
    onMount: (el, close) => {
      $('#all', el).onchange = (e) => { $('#who', el).style.display = e.target.checked ? 'none' : ''; };
      $('#s', el).onclick = async () => {
        const f = formData($('#f', el)); if (!f.title || !f.held_on) return toast('Titolo e data sono obbligatori', true);
        const rec = { title: f.title, held_on: f.held_on, video_url: f.video_url, location: f.location, agenda: f.agenda,
          starts_at: f.t0 ? new Date(`${f.held_on}T${f.t0}`).toISOString() : null, ends_at: f.t1 ? new Date(`${f.held_on}T${f.t1}`).toISOString() : null,
          invitees: $('#all', el).checked ? [] : (f.invitees || []) };
        if (!isNew) rec.minutes = f.minutes;
        const lines = (f.agenda || '').split('\n').map((x) => x.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
        try {
          let id = mt.id;
          if (isNew) id = (await q(sb.from('meetings').insert({ ...rec, created_by: S.me.id }).select('id')))[0].id; else await q(sb.from('meetings').update(rec).eq('id', mt.id));
          const have = points.map((p) => p.title);
          const toAdd = lines.filter((l) => !have.includes(l));
          if (toAdd.length) await q(sb.from('meeting_points').insert(toAdd.map((t) => ({ meeting_id: id, title: t, sort: lines.indexOf(t) }))));
          close(); toast(isNew ? 'Riunione creata, invitati avvisati' : 'Salvato'); if (isNew) location.hash = `#/riunioni/${id}`; else rerender();
        } catch (e) { fail(e); }
      };
      armDelete(el, async () => { try { await q(sb.from('meetings').delete().eq('id', mt.id)); close(); location.hash = '#/riunioni'; } catch (e) { fail(e); } });
    } });
}

async function liveMeeting(view, id) {
  const mt = (await q(sb.from('meetings').select('*').eq('id', id)))[0]; if (!mt) { location.hash = '#/riunioni'; return; }
  let points = await q(sb.from('meeting_points').select('*').eq('meeting_id', id).order('sort'));
  let acts = await q(sb.from('action_items').select('*').eq('meeting_id', id));
  const can = isRU(), inv = inviteesOf(mt);
  let present = new Set(mt.present || []);
  setTitle(`Verbale in diretta · ${mt.title}`, `${esc(mtWhen(mt))}${can ? ' · le note si salvano da sole' : ' · sola lettura, si aggiorna da solo'}`);
  const ppl = S.people.filter((p) => p.active && p.approved);
  const draw = () => {
    view.innerHTML = `<div class="stack">
      <div class="row"><a class="btn small" href="#/riunioni/${id}">← Scheda riunione</a>${mt.video_url && /^https?:\/\//.test(mt.video_url) ? `<a class="btn small" href="${esc(mt.video_url)}" target="_blank" rel="noopener">Apri la videochiamata</a>` : ''}<span class="spacer"></span><span class="tiny muted" id="saved"></span>${can ? '<button class="btn primary" id="close">Chiudi e genera il verbale</button>' : ''}</div>
      <div class="card"><h2>Presenti</h2><div class="checks">${inv.map((p) => `<label><input type="checkbox" data-pres="${p.id}" ${present.has(p.id) ? 'checked' : ''} ${can ? '' : 'disabled'}>${esc(p.full_name)}</label>`).join('')}</div></div>
      ${points.map((p, i) => `<div class="card" data-pt="${p.id}"><div class="row" style="margin-bottom:10px"><span class="badge gold">${i + 1}</span><input type="text" data-f="title" value="${esc(p.title)}" ${can ? '' : 'disabled'} style="font-weight:600;flex:1" aria-label="Titolo del punto"></div>
        <div class="grid g2"><label class="field"><span>Discussione</span><textarea data-f="notes" ${can ? '' : 'disabled'} style="min-height:120px">${esc(p.notes || '')}</textarea></label><label class="field"><span>Decisioni</span><textarea data-f="decisions" ${can ? '' : 'disabled'} style="min-height:120px">${esc(p.decisions || '')}</textarea></label></div>
        <div style="margin-top:12px"><div class="small muted" style="margin-bottom:6px">Azioni</div>${acts.filter((a) => a.text.startsWith(`[${i + 1}] `)).map((a) => `<div class="small">· ${esc(a.text.replace(/^\[\d+\] /, ''))} <span class="muted">→ ${esc(person(a.assignee)?.full_name || 'non assegnata')}${a.due_date ? ', entro ' + fmtDate(a.due_date) : ''}</span></div>`).join('')}
        ${can ? `<form class="row" data-act="${i + 1}" style="margin-top:8px;flex-wrap:wrap"><input type="text" name="text" placeholder="Nuova azione" style="flex:2;min-width:180px"><select name="assignee" style="flex:1;min-width:150px">${opt('', 'chi?')}${ppl.map((x) => opt(x.id, x.full_name)).join('')}</select><input type="date" name="due_date" style="width:auto"><button class="btn small">Aggiungi</button></form>` : ''}</div></div>`).join('')}
      ${can ? '<button class="btn" id="addpt">+ Aggiungi un punto</button>' : ''}</div>`;
    bind();
  };
  const timers = {};
  const save = (pid, field, value) => {
    clearTimeout(timers[pid + field]); $('#saved').textContent = 'Salvataggio…';
    timers[pid + field] = setTimeout(async () => { try { await q(sb.from('meeting_points').update({ [field]: value, updated_at: new Date().toISOString(), updated_by: S.me.id }).eq('id', pid)); const pt = points.find((x) => x.id === pid); if (pt) pt[field] = value; $('#saved').textContent = 'Salvato alle ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); } catch (e) { fail(e); } }, 700);
  };
  function bind() {
    $$('[data-pt]', view).forEach((card) => $$('[data-f]', card).forEach((inp) => inp.addEventListener('input', () => save(card.dataset.pt, inp.dataset.f, inp.value))));
    $$('[data-pres]', view).forEach((c) => c.onchange = async () => { c.checked ? present.add(c.dataset.pres) : present.delete(c.dataset.pres); try { await q(sb.from('meetings').update({ present: [...present], status: 'in corso' }).eq('id', id)); } catch (e) { fail(e); } });
    $$('form[data-act]', view).forEach((f) => f.onsubmit = async (e) => {
      e.preventDefault(); const d = formData(f); if (!d.text) return;
      try { const r = await q(sb.from('action_items').insert({ meeting_id: id, text: `[${f.dataset.act}] ${d.text}`, assignee: d.assignee, due_date: d.due_date }).select()); acts.push(r[0]); draw(); } catch (er) { fail(er); }
    });
    $('#addpt')?.addEventListener('click', async () => { try { const r = await q(sb.from('meeting_points').insert({ meeting_id: id, title: 'Varie ed eventuali', sort: points.length }).select()); points.push(r[0]); draw(); } catch (e) { fail(e); } });
    $('#close')?.addEventListener('click', async (e) => {
      const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Conferma: chiudi e genera'; return; }
      const names = inv.filter((p) => present.has(p.id)).map((p) => p.full_name);
      const txt = [`VERBALE · ${mt.title}`, `Data: ${mtWhen(mt)}`, mt.location || mt.video_url ? `Modalità: ${[mt.location, mt.video_url ? 'videochiamata' : ''].filter(Boolean).join(' e ')}` : '',
        `Presenti (${names.length}): ${names.join(', ') || '-'}`, '', 'ORDINE DEL GIORNO', ...points.map((p, i) => `${i + 1}. ${p.title}`), '',
        ...points.flatMap((p, i) => { const pa = acts.filter((a) => a.text.startsWith(`[${i + 1}] `)); return [`${i + 1}. ${p.title.toUpperCase()}`, p.notes ? `Discussione: ${p.notes}` : '', p.decisions ? `Decisioni: ${p.decisions}` : '', ...pa.map((a) => `Azione: ${a.text.replace(/^\[\d+\] /, '')} → ${person(a.assignee)?.full_name || 'da assegnare'}${a.due_date ? ', entro ' + fmtDate(a.due_date) : ''}`), '']; }),
        `Verbale generato il ${new Date().toLocaleString('it-IT')} da ${S.me.full_name}.`].filter((x, i, arr) => x !== '' || arr[i - 1] !== '').join('\n');
      try { await q(sb.from('meetings').update({ minutes: txt, status: 'conclusa', minutes_at: new Date().toISOString(), present: [...present] }).eq('id', id)); toast('Verbale generato e inviato agli invitati'); location.hash = `#/riunioni/${id}`; } catch (er) { fail(er); }
    });
  }
  draw();
  const rt = sb.channel('live-' + id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'meeting_points', filter: `meeting_id=eq.${id}` }, (p) => {
      if (p.eventType === 'INSERT' && !points.some((x) => x.id === p.new.id)) { points.push(p.new); points.sort((a, b) => a.sort - b.sort); draw(); return; }
      if (p.eventType !== 'UPDATE') return;
      const i = points.findIndex((x) => x.id === p.new.id); if (i < 0) return; points[i] = p.new;
      const card = $(`[data-pt="${p.new.id}"]`, view); if (!card) return;
      $$('[data-f]', card).forEach((inp) => { if (document.activeElement !== inp) inp.value = p.new[inp.dataset.f] || ''; });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'action_items', filter: `meeting_id=eq.${id}` }, (p) => { if (!acts.some((a) => a.id === p.new.id)) { acts.push(p.new); draw(); } })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'meetings', filter: `id=eq.${id}` }, (p) => { if (p.new.status === 'conclusa' && !can) location.hash = `#/riunioni/${id}`; present = new Set(p.new.present || []); $$('[data-pres]', view).forEach((c) => c.checked = present.has(c.dataset.pres)); })
    .subscribe();
  return () => sb.removeChannel(rt);
}

/* =============== ARCHIVE =============== */
const DOC_CATS = ['Convenzioni e accordi', 'Contratti', 'Delibere e decreti', 'Verbali', 'Modelli (slide, poster, ringraziamenti)', 'Comunicazioni MUR', 'Altro'];
export async function archivePage(view) {
  setTitle('Archivio', 'Documenti del consorzio e delle unità');
  const docs = await q(sb.from('documents').select('*').order('created_at', { ascending: false }));
  const fc = sessionStorage.getItem('doc-cat') || '';
  const list = docs.filter((d) => !fc || d.category === fc);
  view.innerHTML = `<div class="card"><div class="card-head"><select id="fc" aria-label="Categoria">${opt('', 'Tutte le categorie')}${DOC_CATS.map((c) => opt(c, c, c === fc)).join('')}</select>${isRU() ? '<button class="btn primary" id="add">Carica documento</button>' : ''}</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Documento</th><th>Categoria</th><th>Visibile a</th><th>Caricato</th><th></th></tr></thead><tbody>
    ${list.map((d) => `<tr><td><b>${esc(d.title)}</b>${d.notes ? `<div class="tiny muted">${esc(d.notes)}</div>` : ''}</td><td class="small">${esc(d.category || '')}</td><td>${d.unit_id ? unitTag(d.unit_id) : '<span class="badge gold">tutto il consorzio</span>'}</td><td class="small muted">${esc(person(d.created_by)?.full_name || '')}<br>${fmtDate(d.created_at.slice(0, 10))}</td>
      <td class="num"><button class="btn small" data-open="${d.id}">Apri</button>${(d.unit_id ? canManageUnit(d.unit_id) : isRU()) ? ` <button class="btn small ghost danger" data-rm="${d.id}" aria-label="Elimina">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nessun documento</td></tr>'}
    </tbody></table></div><p class="tiny muted" style="margin-top:10px">I documenti di un'unità (contratti, delibere) li vedono solo quell'unità e il PI. Spazio disponibile sul piano gratuito: 1 GB in tutto.</p></div>`;
  $('#fc').onchange = (e) => { sessionStorage.setItem('doc-cat', e.target.value); rerender(); };
  $$('[data-open]', view).forEach((b) => b.onclick = async () => {
    const d = docs.find((x) => x.id === b.dataset.open);
    if (d.url) return window.open(d.url, '_blank', 'noopener');
    const { data, error } = await sb.storage.from('archivio').createSignedUrl(d.storage_path, 300); if (error) return fail(error); window.open(data.signedUrl, '_blank', 'noopener');
  });
  $$('[data-rm]', view).forEach((b) => b.onclick = async () => {
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Conferma'; return; }
    const d = docs.find((x) => x.id === b.dataset.rm);
    try { if (d.storage_path) await sb.storage.from('archivio').remove([d.storage_path]); await q(sb.from('documents').delete().eq('id', d.id)); rerender(); } catch (e) { fail(e); }
  });
  $('#add')?.addEventListener('click', () => modal({ title: 'Carica documento', body: `<form id="f" class="form-grid"><label class="field full"><span>Titolo</span><input type="text" name="title" required></label>
    <label class="field"><span>Categoria</span><select name="category">${DOC_CATS.map((c) => opt(c, c)).join('')}</select></label>
    <label class="field"><span>Visibile a</span><select name="unit_id">${opt('', 'Tutto il consorzio')}${S.units.filter((u) => canManageUnit(u.id)).map((u) => opt(u.id, 'Solo ' + u.name, u.id === S.me.unit_id)).join('')}</select></label>
    <label class="field full"><span>File (max 50 MB)</span><input type="file" name="file"></label><label class="field full"><span>Oppure link esterno</span><input type="url" name="url" placeholder="https://"></label>
    <label class="field full"><span>Note</span><input type="text" name="notes"></label></form>`,
    foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" id="s">Carica</button>',
    onMount: (el, close) => $('#s', el).onclick = async () => {
      const form = $('#f', el), f = formData(form), file = form.file.files[0]; delete f.file;
      if (!f.title) return toast('Serve un titolo', true); if (!file && !f.url) return toast('Scegli un file o un link', true);
      $('#s', el).disabled = true;
      try {
        if (file) { const path = `${f.unit_id || 'consorzio'}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, '_')}`; const { error } = await sb.storage.from('archivio').upload(path, file); if (error) throw error; f.storage_path = path; }
        await q(sb.from('documents').insert({ ...f, created_by: S.me.id })); close(); toast('Caricato'); rerender();
      } catch (e) { fail(e); $('#s', el).disabled = false; }
    } }));
}

/* =============== CHAT =============== */
export async function chatPage(view, args) {
  const chId = args[0] || 'generale';
  const ch = S.channels.find((c) => c.id === chId) || S.channels[0];
  setTitle('Chat', `#${esc(ch.name)}${ch.task_id ? ' · resp. ' + esc(unit(S.tasks.find((t) => t.id === ch.task_id)?.resp_unit)?.name || '-') : ''}`);
  const groups = [['Consorzio', S.channels.filter((c) => ['general', 'social'].includes(c.kind))], ['Task', S.channels.filter((c) => c.kind === 'task')]];
  view.innerHTML = `<div class="chat" id="chat"><div class="chans">${groups.map(([g, cs]) => `<div class="grp">${g}</div>${cs.map((c) => `<a href="#/chat/${c.id}" title="${esc(c.name)}" class="${c.id === ch.id ? 'on' : ''} ${S.unreadChans[c.id] ? 'unread' : ''}"><span class="cn"># ${esc(c.name)}</span>${S.unreadChans[c.id] && c.id !== ch.id ? `<span class="count">${S.unreadChans[c.id]}</span>` : ''}</a>`).join('')}`).join('')}</div>
    <div class="pane"><div class="pane-head row"><button class="btn small" id="show-chans" style="display:none">Canali</button><b># ${esc(ch.name)}</b><span class="tiny muted">Scrivi @ per menzionare una persona, @${esc(S.me.unit_id)} per un'unità, @tutti per tutti</span></div>
      <div class="msgs" id="msgs"><div class="empty">Caricamento…</div></div>
      <form class="composer" id="cf"><div class="row" style="flex-wrap:nowrap;align-items:flex-end"><textarea id="ct" placeholder="Scrivi in #${esc(ch.name)}…" aria-label="Messaggio" rows="1"></textarea><button class="btn primary" type="submit">Invia</button></div></form></div></div>`;
  if (matchMedia('(max-width:760px)').matches) { $('#show-chans').style.display = ''; $('#show-chans').onclick = () => $('#chat').classList.add('show-chans'); }
  let msgs = await q(sb.from('messages').select('*').eq('channel_id', ch.id).order('created_at', { ascending: true }).limit(500));
  const box = $('#msgs');
  const nameRe = S.people.map((p) => p.full_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|');
  const unitRe = S.units.map((u) => u.id.replace(/-/g, '\\-')).join('|');
  const fmt = (body) => esc(body).replace(new RegExp(`@(${nameRe}|${unitRe}|tutti)`, 'g'), '<span class="mention">@$1</span>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const draw = () => {
    if (!msgs.length) { box.innerHTML = `<div class="empty">Nessun messaggio in #${esc(ch.name)}. Scrivi il primo.</div>`; return; }
    let last = '';
    box.innerHTML = msgs.map((m) => { const a = person(m.author); const day = new Date(m.created_at).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }); const sep = day !== last ? `<div class="tiny faint" style="text-align:center">${day}</div>` : ''; last = day;
      return `${sep}<div class="msg ${(m.mentions || []).includes(S.me.id) ? 'me-mentioned' : ''}">${avatar(a)}<div class="b"><div class="meta"><b>${esc(a?.full_name || '?')}</b>${new Date(m.created_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}${m.author === S.me.id || isPI() ? ` <button class="btn ghost small" data-rm="${m.id}" style="min-height:22px;padding:0 6px" aria-label="Elimina messaggio">✕</button>` : ''}</div><div class="txt">${fmt(m.body)}</div></div></div>`; }).join('');
    box.scrollTop = box.scrollHeight;
    $$('[data-rm]', box).forEach((b) => b.onclick = async () => { if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Elimina?'; return; } try { await q(sb.from('messages').delete().eq('id', b.dataset.rm)); msgs = msgs.filter((x) => x.id !== b.dataset.rm); draw(); } catch (e) { fail(e); } });
  };
  draw();
  const markRead = async () => { await sb.from('channel_reads').upsert({ person_id: S.me.id, channel_id: ch.id, last_read: new Date().toISOString() }); delete S.unreadChans[ch.id]; renderChrome(); };
  markRead();

  // mention autocomplete
  const ta = $('#ct'); let pop = null, sel = 0, items = [];
  const close = () => { pop?.remove(); pop = null; };
  ta.addEventListener('input', () => {
    ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
    const m = ta.value.slice(0, ta.selectionStart).match(/@([\p{L} .'-]{0,30})$/u);
    if (!m) return close();
    const term = m[1].toLowerCase();
    items = [...S.people.filter((p) => p.active).map((p) => ({ label: p.full_name, sub: unit(p.unit_id)?.name, p })), ...S.units.map((u) => ({ label: u.id, sub: 'tutta l’unità' })), { label: 'tutti', sub: 'tutto il consorzio' }]
      .filter((x) => x.label.toLowerCase().includes(term)).slice(0, 8);
    if (!items.length) return close();
    sel = 0; close(); pop = document.createElement('div'); pop.className = 'mention-pop';
    pop.innerHTML = items.map((x, i) => `<button type="button" data-i="${i}" class="${i === 0 ? 'on' : ''}">${x.p ? avatar(x.p, 22) : ''}<span>${esc(x.label)}</span><span class="tiny muted">${esc(x.sub || '')}</span></button>`).join('');
    $('#cf').appendChild(pop);
    $$('button', pop).forEach((b) => b.onmousedown = (e) => { e.preventDefault(); pick(+b.dataset.i); });
  });
  const pick = (i) => { const x = items[i]; const before = ta.value.slice(0, ta.selectionStart).replace(/@([\p{L} .'-]{0,30})$/u, `@${x.label} `); ta.value = before + ta.value.slice(ta.selectionStart); ta.focus(); ta.selectionStart = ta.selectionEnd = before.length; close(); };
  ta.addEventListener('keydown', (e) => {
    if (pop) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; $$('button', pop).forEach((b, i) => b.classList.toggle('on', i === sel)); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(sel); return; }
      if (e.key === 'Escape') { close(); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#cf').requestSubmit(); }
  });
  $('#cf').onsubmit = async (e) => {
    e.preventDefault(); const body = ta.value.trim(); if (!body) return;
    const mentions = new Set();
    S.people.forEach((p) => { if (body.includes('@' + p.full_name)) mentions.add(p.id); });
    S.units.forEach((u) => { if (new RegExp(`@${u.id.replace(/-/g, '\\-')}(?![\\w-])`).test(body)) S.people.filter((p) => p.unit_id === u.id).forEach((p) => mentions.add(p.id)); });
    if (/@tutti\b/.test(body)) S.people.forEach((p) => mentions.add(p.id));
    mentions.delete(S.me.id);
    ta.value = ''; ta.style.height = 'auto';
    try { const r = await q(sb.from('messages').insert({ channel_id: ch.id, author: S.me.id, body, mentions: [...mentions] }).select()); if (!msgs.some((x) => x.id === r[0].id)) { msgs.push(r[0]); draw(); } } catch (er) { fail(er); ta.value = body; }
  };
  const rt = sb.channel('chat-' + ch.id).on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `channel_id=eq.${ch.id}` }, (p) => {
    if (p.eventType === 'INSERT' && !msgs.some((x) => x.id === p.new.id)) { msgs.push(p.new); draw(); markRead(); }
    if (p.eventType === 'DELETE') { msgs = msgs.filter((x) => x.id !== p.old.id); draw(); }
  }).subscribe();
  return () => sb.removeChannel(rt);
}
