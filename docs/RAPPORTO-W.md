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

*(vedi sotto, aggiunta dopo la revisione)*
