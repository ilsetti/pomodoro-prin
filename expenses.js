import { sb, S, $, $$, esc, eur, eur2, fmtDate, iso, clamp, toast, fail, q, modal, formData, opt, unit, canManageUnit, statusBadge, rerender, mEnd } from './app.js';
import { CONFIG } from './config.js';
import { hireForm, missionForm } from './pages2.js';

/* Registro spese: acquisti e prelievi (expenses), missioni e contratti confluiscono nella vista «ledger».
   Regole dalle Linee guida MUR per la rendicontazione PRIN 2026 HYBRID (All. 2). */
export const VOCI = { 'A2.1': 'A.2.1 · Personale reclutato', B: 'B · Spese generali (overhead)', C: 'C · Attrezzature e software', D: 'D · Consulenze e servizi', E: 'E · Altri costi operativi' };
// categoria: [voce suggerita, bene con ammortamento, promemoria]
const CAT = {
  'Attrezzatura inventariabile': ['C', true, 'Solo beni nuovi di fabbrica. Mobili e arredi non sono ammessi.'],
  'Software': ['C', true, 'Solo software strettamente necessario al progetto.'],
  'Noleggio o leasing': ['C', false, 'È ammessa solo la quota capitale dei canoni nel periodo del progetto.'],
  'Consumo specifico': ['E', false, 'Componenti, reagenti e materie prime per il progetto. Minuteria, vetreria ordinaria, carta e toner stanno nelle spese generali.'],
  'Materiale minuto e cancelleria': ['B', false, 'È già coperto dalle spese generali: non va in E.'],
  'Consulenza o servizio esterno': ['D', false, 'Serve la selezione del fornitore e un contratto con CUP.'],
  'Pubblicazione e open access': ['E', false, 'Autori del gruppo di ricerca, con loghi e riferimento al PRIN 2026 HYBRID.'],
  'Iscrizione a convegno': ['E', false, 'Per i convegni in Italia sono ammessi in E solo iscrizione e materiale.'],
  'Organizzazione di eventi': ['E', false, 'Evento gratuito. Non sono ammesse cene sociali, gadget né viaggi di chi non è relatore.'],
  'Prelievo di Ateneo o Ente': ['B', false, 'Quota trattenuta dall’ente sugli overhead.'],
  'Prelievo di Dipartimento': ['B', false, 'Quota trattenuta dal dipartimento sugli overhead.'],
  'Manutenzione': ['B', false, 'La manutenzione di strumenti e impianti è una spesa generale.'],
  'Altre spese generali': ['B', false, ''],
  'Altro': [null, false, ''],
};
const isLevy = (c) => /^Prelievo/.test(c);
export const loadLedger = () => q(sb.from('ledger').select('*').limit(5000)).then((l) => l.map((x) => ({ ...x, total: +x.total, spent: +x.spent, committed: +x.committed, eligible: +x.eligible })));

/* speso e impegnato di una voce; la quota data alla sottounità pesa sulla voce B dell'unità principale */
export function usage(led, u, item, ub = []) {
  const r = led.filter((x) => x.unit_id === u && x.item === item); let spent = r.reduce((a, x) => a + x.spent, 0), committed = r.reduce((a, x) => a + x.committed, 0), sub = 0;
  if (item === 'B') for (const c of S.units.filter((x) => x.parent_id === u)) { const al = +(ub.find((b) => b.unit_id === c.id)?.allocation_from_parent_b || 0), sp = led.filter((x) => x.unit_id === c.id).reduce((a, x) => a + x.spent, 0); spent += sp; committed += Math.max(0, al - sp); sub += al; }
  return { spent, committed, sub };
}
/* scelta obbligatoria della voce, con il disponibile di ciascuna */
export function voceSelect(u, items, led, ub, value, name = 'item') {
  const its = items.filter((i) => i.unit_id === u && i.item !== 'A1');
  return `<select name="${name}" required>${opt('', 'Scegli da quale voce prelevare…')}${Object.keys(VOCI).filter((k) => its.some((i) => i.item === k)).map((k) => { const g = usage(led, u, k, ub), free = +its.find((i) => i.item === k).planned - g.spent - g.committed; return opt(k, `${VOCI[k]} - disponibili ${eur(free)}`, k === value); }).join('')}</select>`;
}
export const loadBudget = async () => { const [items, ub, led] = await Promise.all([q(sb.from('budget_items').select('*')), q(sb.from('unit_budget').select('*')), loadLedger()]); return { items, ub, led }; };

/* sincronizza l'elenco delle voci quando cambia l'unità e mostra il suggerimento */
export function bindVoce(form, bud, suggest) {
  const box = $('[data-voce]', form), hint = $('[data-hint]', form); let u0 = form.unit_id.value;
  const upd = () => { const v = form.item.value; if (form.unit_id.value !== u0) { u0 = form.unit_id.value; box.innerHTML = voceSelect(u0, bud.items, bud.led, bud.ub, v); }
    const s = suggest(); hint.innerHTML = s.item ? `Di solito: <b>${esc(VOCI[s.item])}</b>. ${esc(s.note || '')}${form.item.value && form.item.value !== s.item ? ' <span style="color:var(--warn)">Hai scelto una voce diversa: verifica con l’amministrazione.</span>' : ''}` : esc(s.note || ''); };
  form.addEventListener('change', upd); upd();
}

export async function expenseForm(e, onDone = rerender) {
  let bud; try { bud = await loadBudget(); } catch (er) { return fail(er); }
  const isNew = !e.id, can = isNew || canManageUnit(e.unit_id), units = S.units.filter((u) => canManageUnit(u.id) || u.id === e.unit_id);
  const n = (k, l, t = 'text', x = '') => `<label class="field"><span>${l}</span><input type="${t}" name="${k}" value="${esc(e[k] ?? '')}" ${t === 'number' ? 'step="0.01" min="0"' : ''} ${x}></label>`;
  modal({ title: isNew ? (isLevy(e.category || '') ? 'Nuovo prelievo' : 'Nuova spesa') : 'Spesa', wide: true, body: `<form id="xf" class="form-grid" ${can ? '' : 'inert'}>
    <label class="field"><span>Tipo di spesa</span><select name="category" required>${opt('', 'Scegli…')}${Object.keys(CAT).map((c) => opt(c, c, c === e.category)).join('')}</select></label>
    <label class="field"><span>Unità</span><select name="unit_id">${units.map((u) => opt(u.id, u.name, u.id === e.unit_id)).join('')}</select></label>
    <div class="field full"><span>Da quale voce prelevare</span><div data-voce>${voceSelect(e.unit_id, bud.items, bud.led, bud.ub, e.item)}</div><div class="tiny muted" data-hint></div></div>
    <label class="field full"><span>Descrizione</span><input type="text" name="description" required value="${esc(e.description || '')}"></label>
    <div class="field full" id="levy" hidden><span>Calcola da una percentuale (facoltativo)</span><div class="row" style="flex-wrap:nowrap"><input type="number" id="lp" min="0" max="100" step="0.01" placeholder="%" aria-label="Percentuale" style="max-width:110px"><span>di</span><select id="lb" aria-label="Base di calcolo"></select></div></div>
    ${n('amount', 'Importo senza IVA (€)', 'number', 'required')}${n('vat', 'IVA non recuperabile (€)', 'number')}
    <label class="field"><span>Stato</span><select name="status">${opt('impegnata', 'Impegnata (ordine fatto, da pagare)', e.status !== 'pagata')}${opt('pagata', 'Pagata', e.status === 'pagata')}</select></label>${n('paid_on', 'Pagata il', 'date')}
    <div class="full form-grid" id="buy">${n('supplier', 'Fornitore')}${n('doc_number', 'Numero fattura o documento')}${n('doc_date', 'Data fattura', 'date')}
      <label class="field"><span>Task</span><select name="task_id">${opt('', '-')}${S.tasks.map((t) => opt(t.id, `${t.id} · ${t.title}`, t.id === e.task_id)).join('')}</select></label>
      <label class="row small full" style="gap:8px"><input type="checkbox" name="cup_ok" ${e.cup_ok ? 'checked' : ''}> La fattura riporta il CUP <b id="cup"></b></label></div>
    <div class="full form-grid" id="asset" style="background:var(--surface-2);border-radius:12px;padding:14px"><b class="full small">Inventario e ammortamento</b>${n('inventory_no', 'Numero di inventario')}${n('location', 'Dove si trova')}${n('use_start', 'In uso sul progetto dal', 'date')}
      <label class="field"><span>Mesi di uso, se diversi dal calcolo</span><input type="number" name="use_months" min="0" step="0.5" value="${e.use_months ?? ''}"></label>
      <label class="row small full" style="gap:8px"><input type="checkbox" name="full_life" ${e.full_life ? 'checked' : ''}> La vita utile non supera la durata del progetto: costo rendicontabile al 100%, con dichiarazione del responsabile</label><div class="full small" id="dep"></div></div>
    <label class="field full"><span>Allegato (fattura, ordine, ricevuta)</span><input type="file" name="file">${e.storage_path ? `<button type="button" class="btn small" id="xo" style="align-self:flex-start">Apri l'allegato</button>` : ''}</label>
    <label class="field full"><span>Note</span><textarea name="notes" style="min-height:60px">${esc(e.notes || '')}</textarea></label></form><div id="xw"></div>`,
    foot: can ? `${isNew ? '' : '<button class="btn danger" id="xd">Elimina</button><span class="spacer"></span>'}<button class="btn" data-close>Annulla</button><button class="btn primary" id="xs">Salva</button>` : '<button class="btn" data-close>Chiudi</button>',
    onMount: (el, close) => {
      const f = $('#xf', el), tot = () => (+f.amount.value || 0) + (+f.vat.value || 0);
      const months = () => f.use_months.value !== '' ? +f.use_months.value : f.use_start.value ? monthsLeft(f.use_start.value) : null;
      const upd = () => {
        const c = f.category.value, a = !!CAT[c]?.[1], lv = isLevy(c), u = f.unit_id.value; $('#asset', el).hidden = !a; $('#asset', el).style.display = a ? '' : 'none'; $('#buy', el).style.display = lv ? 'none' : ''; $('#levy', el).hidden = !lv; f.vat.closest('label').style.display = lv ? 'none' : ''; $('#cup', el).textContent = unit(u)?.cup || '';
        if (lv) { const its = bud.items.filter((i) => i.unit_id === u), b = bud.ub.find((x) => x.unit_id === u), sel = $('#lb', el), v = sel.value; sel.innerHTML = [['b', 'voce B', its.find((i) => i.item === 'B')?.planned], ['m', 'contributo MUR', b?.mur_contribution], ['t', 'totale dell’unità', b?.total_locked]].filter((x) => +x[2] > 0).map(([k, l, x]) => `<option value="${x}" ${v === String(x) ? 'selected' : ''}>${l} (${eur(x)})</option>`).join(''); }
        if (a) { const m = months(); $('#dep', el).innerHTML = f.full_life.checked ? `Rendicontabile: <b>${eur2(tot())}</b>` : m == null ? '<span class="muted">Indica da quando è in uso per calcolare la quota rendicontabile.</span>' : `Rendicontabile: <b>${eur2(tot() * Math.min(1, m / 36))}</b> <span class="muted">= ${String(m).replace('.', ',')} mesi di uso / 36 × ${eur2(tot())}</span>${m < 36 ? ` · resta fuori ${eur2(tot() * (1 - Math.min(1, m / 36)))}` : ''}`; }
        const w = [], d = f.doc_date.value; if (!lv && d && d < CONFIG.start) w.push(`La fattura è precedente all'inizio del progetto (${fmtDate(CONFIG.start)}): la spesa non è ammissibile.`); if (!lv && d && d > iso(mEnd(CONFIG.months))) w.push('La fattura è successiva alla fine del progetto.');
        const lim = mEnd(CONFIG.months); lim.setDate(lim.getDate() + 30); if (f.paid_on.value > iso(lim)) w.push(`I pagamenti sono ammessi entro il ${fmtDate(iso(lim))}.`);
        const it = bud.items.find((i) => i.unit_id === u && i.item === f.item.value); if (it) { const g = usage(bud.led, u, it.item, bud.ub), was = !isNew && e.unit_id === u && e.item === it.item ? +e.amount + +e.vat : 0, over = tot() - (+it.planned - g.spent - g.committed + was); if (over > 0.005) w.push(`Supera di ${eur2(over)} il disponibile della voce ${it.item === 'A2.1' ? 'A.2.1' : it.item}: puoi salvarla, ma dovrai spostare budget da un'altra voce.`); }
        $('#xw', el).innerHTML = w.map((x) => `<div class="alert" style="margin-top:12px">${esc(x)}</div>`).join('');
      };
      bindVoce(f, bud, () => { const c = CAT[f.category.value]; return c ? { item: bud.items.some((i) => i.unit_id === f.unit_id.value && i.item === c[0]) ? c[0] : null, note: c[2] } : { note: 'Scegli prima il tipo di spesa.' }; });
      f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
      const lev = () => { const p = +$('#lp', el).value; if (p) { f.amount.value = (Math.round(p * +$('#lb', el).value) / 100).toFixed(2); upd(); } }; $('#lp', el).oninput = lev; $('#lb', el).onchange = lev;
      $('#xo', el)?.addEventListener('click', () => openFile(e.storage_path));
      $('#xs', el)?.addEventListener('click', async (ev) => {
        if (!f.reportValidity()) return; const b = ev.currentTarget, d = formData(f), file = f.file.files[0]; delete d.file; d.vat ??= 0; d.asset = !!CAT[d.category]?.[1];
        if (isLevy(d.category)) Object.assign(d, { vat: 0, supplier: null, doc_number: null, doc_date: null, cup_ok: false }); if (!d.asset) Object.assign(d, { inventory_no: null, location: null, use_start: null, use_months: null, full_life: false });
        if (d.status === 'pagata' && !d.paid_on) return toast('Indica la data di pagamento', true); if (d.status !== 'pagata') d.paid_on = null;
        b.disabled = true;
        try {
          if (file) { const path = `${d.unit_id}/spese/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, '_').slice(-80)}`; const { error } = await sb.storage.from('archivio').upload(path, file); if (error) throw error; d.storage_path = path; }
          if (isNew) await q(sb.from('expenses').insert({ ...d, created_by: S.me.id })); else { await q(sb.from('expenses').update(d).eq('id', e.id)); if (file && e.storage_path) sb.storage.from('archivio').remove([e.storage_path]); }
          close(); toast('Spesa registrata nel budget'); onDone();
        } catch (er) { fail(er); b.disabled = false; }
      });
      $('#xd', el)?.addEventListener('click', async (ev) => { const b = ev.currentTarget; if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Conferma eliminazione'; return; } try { await q(sb.from('expenses').delete().eq('id', e.id)); if (e.storage_path) await sb.storage.from('archivio').remove([e.storage_path]); close(); onDone(); } catch (er) { fail(er); } });
    } });
}
function monthsLeft(d) { const s = new Date((d < CONFIG.start ? CONFIG.start : d) + 'T00:00:00'), e = mEnd(CONFIG.months); e.setDate(e.getDate() + 1); let m = (e.getFullYear() - s.getFullYear()) * 12 + e.getMonth() - s.getMonth(); if (e.getDate() < s.getDate()) m--; return Math.max(0, m); }
async function openFile(p) { const w = window.open('', '_blank'); const { data, error } = await sb.storage.from('archivio').createSignedUrl(p, 300); if (error) { w?.close(); return fail(error); } if (w) { w.opener = null; w.location = data.signedUrl; } }

/* sezione nella pagina Budget di un'unità */
export async function expensesSection(host, u, led) {
  const can = canManageUnit(u), rows = led.filter((x) => x.unit_id === u).sort((a, b) => (b.day || '9').localeCompare(a.day || '9')), exp = await q(sb.from('expenses').select('*').eq('unit_id', u)), assets = exp.filter((e) => e.asset);
  const key = 'xp-' + u, flt = JSON.parse(sessionStorage.getItem(key) || '{}'), list = rows.filter((x) => (!flt.item || x.item === flt.item) && (!flt.src || (flt.src === 'prelievo' ? isLevy(x.category) : flt.src === 'spesa' ? x.source === 'spesa' && !isLevy(x.category) : x.source === flt.src)));
  const sum = (k) => list.reduce((a, x) => a + x[k], 0), sl = (i) => i === 'A2.1' ? 'A.2.1' : i;
  host.innerHTML = `<div class="card" id="spese"><div class="card-head"><h2>Spese</h2>${can ? `<div class="row"><button class="btn primary" data-n="spesa">Acquisto o altra spesa</button><button class="btn" data-n="missione">Missione</button><button class="btn" data-n="contratto">Contratto</button><button class="btn" data-n="prelievo">Prelievo</button></div>` : ''}</div>
    <div class="row" style="margin-bottom:10px"><select id="fi" aria-label="Voce" style="width:auto">${opt('', 'Tutte le voci')}${Object.entries(VOCI).map(([k, v]) => opt(k, v, k === flt.item)).join('')}</select><select id="fs" aria-label="Tipo" style="width:auto">${[['', 'Tutti i tipi'], ['spesa', 'Acquisti e altre spese'], ['missione', 'Missioni'], ['contratto', 'Contratti'], ['prelievo', 'Prelievi']].map(([k, l]) => opt(k, l, k === (flt.src || ''))).join('')}</select><span class="spacer"></span>${list.length ? '<button class="btn small" id="xc">Scarica CSV</button>' : ''}</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Cosa</th><th>Voce</th><th>Stato</th><th class="num">Importo</th><th class="num">Impegnato</th><th class="num">Speso</th></tr></thead><tbody>${list.map((x) => { const e = exp.find((y) => y.id === x.id), bad = e && !isLevy(e.category) && e.doc_date && !e.cup_ok; return `<tr class="click" data-x="${x.source}:${x.id}"><td class="small">${fmtDate(x.day)}</td><td><b>${esc(x.description)}</b><div class="tiny muted">${[x.category, x.who, x.task_id].filter(Boolean).map(esc).join(' · ')}${bad ? ' · <span style="color:var(--bad)">CUP da verificare</span>' : ''}</div></td><td>${sl(x.item)}</td><td>${statusBadge(x.status)}</td><td class="num">${eur2(x.total)}</td><td class="num">${eur2(x.committed)}</td><td class="num">${eur2(x.spent)}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Nessuna spesa registrata</td></tr>'}</tbody>${list.length ? `<tfoot><tr><td colspan="4">Totale</td><td class="num">${eur2(sum('total'))}</td><td class="num">${eur2(sum('committed'))}</td><td class="num">${eur2(sum('spent'))}</td></tr></tfoot>` : ''}</table></div>
    <p class="tiny muted" style="margin-top:10px">Contratti e missioni sono gli stessi delle pagine Personale e Missioni: basta inserirli una volta. Un contratto in servizio risulta speso in proporzione ai giorni trascorsi, il resto è impegnato; finché è previsto o a bando non pesa sul budget.</p></div>
    ${assets.length ? `<div class="card"><h2>Beni inventariabili e ammortamento</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Bene</th><th>Inventario</th><th>In uso dal</th><th class="num">Mesi di uso</th><th class="num">Costo</th><th class="num">Rendicontabile</th><th class="num">Fuori</th></tr></thead><tbody>${assets.map((e) => { const x = rows.find((r) => r.id === e.id), m = e.use_months ?? (e.use_start ? monthsLeft(e.use_start) : null); return `<tr class="click" data-x="spesa:${e.id}"><td><b>${esc(e.description)}</b><div class="tiny muted">${esc(e.location || '')}</div></td><td class="small">${esc(e.inventory_no || 'da inserire')}</td><td class="small">${fmtDate(e.use_start)}</td><td class="num">${e.full_life ? '100%' : m == null ? 'da inserire' : `${String(m).replace('.', ',')} / 36`}</td><td class="num">${eur2(x.total)}</td><td class="num">${eur2(x.eligible)}</td><td class="num">${eur2(x.total - x.eligible)}</td></tr>`; }).join('')}</tbody></table></div><p class="tiny muted" style="margin-top:10px">Quota rendicontabile secondo le Linee guida MUR: mesi di uso sul progetto / 36 × costo. Quello che resta fuori non viene riconosciuto dal MUR.</p></div>` : ''}`;
  const setF = (k, v) => { sessionStorage.setItem(key, JSON.stringify({ ...flt, [k]: v })); expensesSection(host, u, led).catch(fail); };
  $('#fi', host).onchange = (e) => setF('item', e.target.value); $('#fs', host).onchange = (e) => setF('src', e.target.value);
  $$('[data-n]', host).forEach((b) => b.onclick = () => ({ spesa: () => expenseForm({ unit_id: u }), prelievo: () => expenseForm({ unit_id: u, category: 'Prelievo di Ateneo o Ente', description: 'Prelievo sugli overhead' }), missione: () => missionForm({ unit_id: u, status: 'svolta' }), contratto: () => hireForm({ unit_id: u, status: 'in servizio', task_ids: [] }, null) }[b.dataset.n]()));
  $$('[data-x]', host).forEach((tr) => tr.onclick = async () => { const [s, id] = tr.dataset.x.split(':'); try {
    if (s === 'spesa') expenseForm(exp.find((e) => e.id === id)); if (s === 'missione') missionForm((await q(sb.from('missions').select('*').eq('id', id)))[0]);
    if (s === 'contratto') hireForm((await q(sb.from('hires').select('*').eq('id', id)))[0], (await q(sb.from('hire_costs').select('*').eq('hire_id', id)))[0]); } catch (e) { fail(e); } });
  $('#xc', host)?.addEventListener('click', () => { const c = (v) => { let t = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : String(v ?? ''); if (/^[=+@]/.test(t) || /^-\D/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const out = [['Data', 'Tipo', 'Categoria', 'Descrizione', 'Fornitore o persona', 'Voce', 'Task', 'Stato', 'Documento', 'Data documento', 'Importo', 'Impegnato', 'Speso', 'Rendicontabile'], ...list.map((x) => { const e = exp.find((y) => y.id === x.id) || {}; return [x.day, x.source, x.category, x.description, x.who, sl(x.item), x.task_id, x.status, e.doc_number, e.doc_date, x.total, x.committed, x.spent, x.item === 'B' ? '' : x.eligible]; })];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map((r) => r.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = `spese-${u}.csv`; a.click(); });
}
