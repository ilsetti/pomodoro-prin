# POMODORO · app di gestione del PRIN 2026 HYBRID

Web app del consorzio POMODORO (Prot. 2026HS3N55): work plan, prodotti, KPI, personale, budget, missioni, registro dei papiri, riunioni, workshops, archivio, relazione e chat (canali pubblici e privati, messaggi diretti, thread, ricerca).

- **Interfaccia:** pagina statica (HTML, CSS, JavaScript senza build) pubblicata con GitHub Pages.
- **Dati, accessi, file:** Supabase (progetto `pomodoro-prin`, regione eu-central-1). Le regole di accesso sono nel database (RLS): la chiave in `config.js` è pubblica per progetto e non dà accesso ai dati.

## Ruoli
| Ruolo | Cosa può fare |
|---|---|
| PI | tutto |
| Responsabile di unità | stato dei task e deliverable di cui è responsabile (e del suo WP se ne è leader), budget, personale, missioni e documenti della sua unità, validazione dei prodotti |
| Responsabile sottounità | come sopra, per la sottounità |
| Membro | consulta, scrive in chat, inserisce i propri prodotti (validati poi dal responsabile) |

Si registra solo chi è già presente nella tabella delle persone.

## Feed
- Calendario personale: `…/functions/v1/ical?token=…` (link nel Profilo).
- Feed pubblico per il sito: `…/functions/v1/public-feed` (JSON) o `?format=rss`; riquadro incorporabile: `widget.html`.

## Budget
Totale e A.1 per unità dall'Allegato A del MUR (rimodulato). B = 45% di (A.1 + A.2.1), calcolata dal database. La sottounità UNIMI-Papiri riceve una quota della voce B di UNIMI.
