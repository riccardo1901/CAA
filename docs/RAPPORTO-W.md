# Rapporto della versione web (milestone W)

Ramo: `claude/versione-web-analisi`. Piano e decisioni: [`VERSIONE-WEB.md`](VERSIONE-WEB.md). Ogni milestone riporta: cosa è stato fatto, i controlli eseguiti con i numeri, la revisione indipendente (Opus) e cosa resta da fare a mano.

Base di riferimento prima di cominciare (stesso computer di prova, 19/12/2026): `npx playwright test --grep-invert @perf` → **475 superate, 108 saltate** (583 in elenco; le saltate sono le immagini «al pixel» della prova del foglio congelato, che hanno riferimenti solo per alcune macchine); `caa-eval`: dorati 48/48, strutture 20/20, corpus sviluppo 6,9 (134/1945), prova 13,4 (86/643).

---

## W1 — Motore nel browser

### Cosa è stato fatto

- **`crates/caa-bridge`** (nuovo): il collegamento fra interfaccia e motore (`TokenDto`, politica, scelte del docente, alternative, ricerca, tetti di sicurezza) è stato **spostato** da `src-tauri/src/bridge.rs` con `git mv`, senza cambiare una riga di logica; `src-tauri/src/bridge.rs` ora è `pub use caa_bridge::*;`. Le sue **11 prove** (non 17: nell'analisi avevo contato male) sono passate nel nuovo posto, compresa quella con i dati veri.
- **`caa_engine::load`** (nuovo, nel motore): `build_engine(LexiconFiles)` assembla il motore da byte già in memoria, controllando che morfologia, indice dei pittogrammi, espressioni e tagger vengano dalla stessa build. **`caa-store::open_engine` ora lo usa**: desktop e web hanno la *stessa* logica di assemblaggio e gli stessi messaggi di errore (le prove di `caa-store` sugli errori sono rimaste identiche e passano). `caa-engine` resta puro (nessun I/O).
- **`crates/caa-web`** (nuovo): `WebEngine` (Rust puro: `symbolize`, `alternatives`, `search`, `info`; richieste e risposte in JSON identiche ai comandi dell'app) più lo strato `wasm-bindgen` `Motore` (solo `wasm32`). L'elenco delle immagini disponibili è un file di interi (`has_image` non può controllare un file su disco nel browser).
- **`crates/caa-web-pdf`** (nuovo): `scrivi(documento_json, chiavi, offset, blob)` → byte del PDF (`caa-pdf`), pronto per W5.
- **Profilo `web`** (`Cargo.toml`): `opt-level="s"`, LTO, `panic="abort"`, per i moduli WebAssembly.
- **Script**: `scripts/web-wasm.mjs` (compila e prepara i file JS), `scripts/web-parita.mjs` (parità nativo ↔ WebAssembly sul corpus). `crates/caa-web/examples/dump.rs` scrive la risposta nativa.
- **CI** (`ci.yml`): il controllo `wasm32` ora copre `caa-engine`, `caa-bridge`, `caa-web`, `caa-web-pdf`, `caa-doc`, `caa-pdf`.

### Controlli (19/12/2026)

| Controllo | Esito |
| --- | --- |
| `cargo fmt --all --check` | ok |
| `cargo clippy --workspace --all-targets -- -D warnings` (con le librerie di sistema di Tauri installate) | nessun avviso |
| clippy per `wasm32` (`caa-engine`, `caa-bridge`, `caa-web`, `caa-web-pdf`) | nessun avviso |
| `cargo test --workspace` (compresa l'app) | tutto verde (app: 48 prove; `caa-web`: 4; `caa-web-pdf`: 3; `caa-bridge`: 11) |
| `caa-eval dorati` / `strutture` | **48 su 48** / **20 su 20** (come prima) |
| `caa-eval corpus` | **6,9 (134/1945)** e **13,4 (86/643)** (come prima) |
| `npm run controlla:attribuzioni` | ok |
| **Parità WebAssembly ↔ nativo** (`node scripts/web-parita.mjs`) | **216 paragrafi (2.995 parole): 0 differenze** su tutti i campi. Il numero `confidence` ha l'ultima cifra diversa in 107 valori (differenza massima 2·10⁻⁷, per l'esponenziale/logaritmo diversi fra WebAssembly e sistema); **nessun valore attraversa la soglia del dubbio** (0,6). La parità è dunque esatta nelle scelte, non nei decimali. |
| Avvio del motore dai byte (Node 22, qui) | 19,7 ms (criterio: < 300 ms) |
| Tutto il corpus (2.995 parole) | 88 ms in totale (≈ 29 µs a parola; criterio: 200 parole < 50 ms → ≈ 6 ms) |
| Modulo del motore | 705 KB (253 KB compressi) |
| Modulo del PDF | 3,79 MB (1,04 MB compressi) |

Note: il modulo del motore è più grosso del prototipo dell'analisi (399 KB) perché ora comprende la conversione JSON (`serde_json`); resta piccolo. I tempi sono di Node su questo computer: sul tablet vanno misurati (W5/W8).

### Divergenze trovate

- Le prove del ponte erano **11**, non 17 (errore mio nell'analisi, corretto in `VERSIONE-WEB.md`).
- Prove dell'editor: **583** in elenco, **475 superate e 108 saltate** su questo computer; il «478» della richiesta si avvicina al numero di prove superate.

### Revisione indipendente (Opus)

Revisore: agente Opus indipendente, che non ha modificato niente e ha provato anche **circa 11.000 input ostili** sul modulo WebAssembly vero (offset fuori dal testo o a metà di un'emoji, scelte con valori limite, JSON malformato o annidato, ricerche strane) e **2.400 lessici troncati o con byte cambiati**: nessun arresto del modulo. Non ha trovato difetti gravi né regressioni sul desktop (`bridge.rs` identico tranne il percorso dei dati nella prova; `open_engine` con gli stessi controlli e messaggi). Sei punti, tutti trattati:

| # | Gravità | Punto | Esito |
| --- | --- | --- | --- |
| 1 | media | I tetti dell'app (2 MB, 1000 paragrafi) sono troppo larghi per il browser: un paragrafo da 2 MB richiede ≈ 8 s e 1000 paragrafi producono 135 MB di risposta; in WebAssembly un'allocazione fallita ferma il modulo | **Corretto**: tetto proprio del web di **300 KB** per richiesta (`WEB_MAX_BYTES`, con prova); il worker, se il modulo si ferma (`RuntimeError`), viene buttato e ricreato al prossimo uso |
| 2 | media-bassa | `ui/src/engine/web/pkg/` non era in `.gitignore` | **Corretto** (in W2, prima del commit) |
| 3 | media-bassa | Manca l'attribuzione di `wasm-bindgen` (lo script delle licenze guarda solo `caa-app`) | **Rimandato a W7**, che estende lo script ai crate web e rigenera le attribuzioni; **bloccante prima di pubblicare** |
| 4 | bassa | La parità copriva solo `symbolize` «complete» | **Esteso**: 1.440 richieste (866 simbolizzazioni con tre politiche, scelte del docente — simbolo, «nessuno», unione, divisione — e blocchi di senso; 561 alternative; 13 ricerche; 2 richieste sbagliate): **0 differenze** |
| 5 | bassa | Cambia l'ordine degli errori di `open_engine` solo se i guasti sono più d'uno | **Accettato**: con un guasto solo il risultato è identico |
| 6 | bassa | L'elenco delle immagini accettava id ≥ 2³¹ (simboli personali) | **Corretto** (filtrati, con prova) |

Osservazioni accolte: i «surrogati» isolati (testo tagliato a metà di un'emoji) fanno rifiutare l'intera richiesta: il client web ora li sostituisce prima dell'invio.


---

## W2 — Client web e interfaccia senza Tauri

### Cosa è stato fatto

- **Interfaccia separata da Tauri.** `ui/src/engine/client.ts` ora contiene solo i tipi (e `inTauri()`/`inWeb()`); il codice di Tauri è in **`ui/src/engine/tauri.ts`**, caricato con import dinamico solo dentro l'app. `app.ts` e `print/print.ts` non importano più `@tauri-apps` in modo statico.
- **Client web** (`ui/src/engine/web/`): `worker.ts` (scarica il lessico, costruisce il motore WebAssembly, risponde ai messaggi), `client.ts` (`webClient()`: stessa interfaccia `EngineClient`; ricrea il worker se il modulo si ferma; toglie i surrogati isolati dal testo), `avvio.ts` («Sto caricando i simboli…» finché il motore non è pronto; se il lessico non arriva, avviso chiaro e niente simboli finti).
- **Costruzione web**: `vite build --mode web` (`npm run web:build`) → `ui/dist-web`; `__CAA_WEB__` elimina dal pacchetto tutto il resto (nessun codice Tauri). `scripts/web-controlla-pacchetto.mjs` lo verifica.
- **Parti che nella versione web non ci sono** (decisioni 9 e 11): niente documenti salvati né biblioteca né correzioni anonime (il client non li ha: l'interfaccia li nasconde da sé, come nelle prove senza archivio); niente scheda «Memoria», niente «ricorda per sempre», niente «Simbolo personale…» (`client.web`).
- **Server di sviluppo/prove**: `vite.config.ts` serve `/lessico/…` e `/img/…` da `CAA_WEB_DATA` (solo sviluppo); `scripts/web-pacchetto-lib.mjs` definisce i nomi dei file del lessico (lo userà anche la costruzione del pacchetto, W3).
- **Prove della versione web** (`tests/web/web.spec.ts`, `playwright.web.config.ts`, `npm run test:web`): 9 prove con il **motore vero**.

### Controlli (19/12/2026)

| Controllo | Esito |
| --- | --- |
| Prove dell'editor esistenti (`npx playwright test --grep-invert @perf`) | **475 superate, 108 saltate, 0 fallite** (identico alla base di riferimento); il «foglio congelato» non cambia |
| Prove della versione web con i dati veri (`data/build`) | **9 su 9** |
| Prove della versione web con i dati di prova (senza `data/build`, come in una CI semplice) | 8 superate, 1 saltata (la frase vera) |
| `npm run build` (app desktop) | ok; il pacchetto desktop **non contiene WebAssembly** |
| `npm run web:build` + `npm run web:controlla` | ok: 26 file, nessun codice Tauri, nessuna richiesta esterna |
| `cargo fmt`, `clippy` (nativo e wasm32) | nessun avviso |
| Avvio nel browser vero (Chromium, locale) | pronto in **0,4 s**; simboli e immagini dal sito |
| Le richieste del browser | solo `GET` di file del sito; **nessuna parola del testo negli indirizzi**; nessun indirizzo esterno |

Quel che la prova mostra a occhio: la schermata della versione web (barra degli strumenti, pannello «Simbolo» e «Pagina», niente pulsante «Documenti») è la stessa dell'app, senza le parti di archivio.
