# Piano: Editor CAA su macOS

Fuori dalla specifica v1 (`SPEC.md` riga 69, `docs/IDEE.md`), ma richiesto esplicitamente dall'utente.
Le prove su Mac vere le fa l'utente a mano; qui si prepara il codice, il pacchetto e la CI.

## Decisioni già prese

- Mac supportati: **universal** (Intel + Apple Silicon, `universal-apple-darwin`). Minimo macOS 11.
- Nessuna firma Apple per ora: documentare «clic destro → Apri» al primo avvio.
- Stampa: all'inizio si lasciava `window.print()`. **Aggiornamento dopo la prima prova a mano**: su Mac non apriva nessun dialogo, quindi «Stampa…» usa
  il comando nativo di Tauri (`stampa_nativa`, `Webview::print`); altrove resta `window.print()`.
- Attribuzione ARASAAC su Mac: WebKit non scrive il piè di pagina nel margine e non ripete `thead`, `tfoot` né `position: fixed` (bug WebKit 17205), e
  perde altezza sulle pagine in modo imprevedibile. Dopo due tentativi di impaginazione in JavaScript (`pagineMac.ts`), la strada principale è un **PDF scritto
  dal programma** (`docs/PIANO-PDF-MAC.md`: `crates/caa-pdf`, `ui/src/print/pdfMac.ts`, comando `stampa_pdf`), aperto in Anteprima; con numero di pagina e
  attribuzione su ogni pagina. Windows e Linux non cambiano. Il vecchio percorso resta come ripiego finché la prova su un Mac vero non lo rende inutile.
- ⌘Q: menu proprio per Mac (`menu_mac` in `main.rs`) con «Esci» che chiude la finestra, così passa dal salvataggio.
- Regole di CLAUDE.md valide: test prima della correzione, `caa-engine` intoccato, il foglio/stampa non cambia di un pixel
  (`tests/e2e/foglio.spec.ts`), nessuna rigenerazione dei riferimenti del foglio, niente dati grezzi in git.

## I 5 punti

### 1. Dati non trovati (`src-tauri/src/bridge.rs`, `data_candidates`)
Su Mac Tauri mette le risorse in `Editor CAA.app/Contents/Resources/`. L'eseguibile sta in `Contents/MacOS/`.
Aggiungere ai candidati `<exe_dir>/../Resources/dati` (e `../Resources/resources/dati` per simmetria con il ripiego esistente).
Test: la funzione è pura, un test con `exe_dir = /x/Editor CAA.app/Contents/MacOS` deve contenere il percorso atteso.
Il percorso è innocuo su Windows/Linux (non esiste), quindi nessun `cfg`.

### 2. Biblioteca nel Drive (`crates/caa-lib/src/detect.rs`, `drive_roots`)
Oggi su non-Windows ritorna `[]`. Su macOS Google Drive per computer si monta in
`~/Library/CloudStorage/GoogleDrive-<account>/` (contiene «Il mio Drive»/«My Drive» e «Drive condivisi»/«Shared drives»),
e le versioni vecchie in `/Volumes/GoogleDrive/`. `find_candidates` funziona già se riceve queste cartelle come radici.
- Scrivere una funzione **pura e testabile su Linux** che, data una cartella `CloudStorage` (e un'eventuale radice `/Volumes/GoogleDrive`), elenca le radici
  (cartelle `GoogleDrive-*`, ordinate). Test con cartelle temporanee: più account, nessuna cartella, file sparsi ignorati.
- `drive_roots()` la chiama con `$HOME/Library/CloudStorage` sotto `#[cfg(target_os = "macos")]`.
- Aggiornare i commenti/doc del modulo (ora parlano solo di `<lettera>:\`).
- Controllare dove la UI/messaggi dicono «lettera dell'unità» o simili e dirlo nel rapporto (non cambiare testi senza segnalarlo).

### 3. Cartelle dell'utente e config del tecnico
Su Mac oggi finirebbero in `~/.local/share/editor-caa` e `/etc/caa/config.json`.
- Impostazioni, cache, simboli personali, memoria, correzioni: `~/Library/Application Support/Editor CAA`
  (simboli personali in `.../Editor CAA/simboli-personali`, come su Windows dentro `%APPDATA%\Editor CAA`).
- Config del tecnico: `/Library/Application Support/CAA/config.json` (variabile `CAA_CONFIG` ha sempre la precedenza).
- Mantenere le firme pure e testabili (`app_dir`, `custom_dir` in `src-tauri/src/custom.rs`, `config_path` in `crates/caa-lib/src/config.rs`).
  Soluzione suggerita: in `main.rs` calcolare il parametro «appdata» su macOS come `$HOME/Library/Application Support`
  (così `app_dir` produce già `.../Editor CAA`), e dare a `config_path` un ramo `cfg!(target_os = "macos")` oppure un parametro in più.
  L'agente può scegliere un'altra forma se i test restano puri. I test esistenti devono restare verdi.
- Verificare `docs_dir` (cartella Documenti): `dirs::document_dir()` su Mac dà `~/Documents`, dovrebbe già andare. Dirlo nel rapporto.
- Aggiornare i commenti con i percorsi Mac.

### 4. Stampa (aggiornato: vedi «Decisioni già prese»)
Nessuna modifica. Solo la lista di prove su Mac (vedi `docs/PROVE-MACOS.md`): Cmd+P, anteprima, PDF, piè di pagina con l'attribuzione ARASAAC, A4, margini, immagini presenti.

### 5. Scorciatoie mostrate come «Ctrl» (`ui/src`)
I tasti già funzionano con ⌘ (`metaKey` accettato ovunque). Va cambiata solo la **visualizzazione**.
- Nuovo piccolo modulo (es. `ui/src/ui/piattaforma.ts`): `èMac()` (da `navigator.platform` / `userAgent`, sostituibile nei test) e
  `tastiVisibili(testo)` che su Mac converte `Ctrl`→`⌘`, `Maiusc`→`⇧`, `Alt`→`⌥` (e lascia invariato altrove).
  Esempio Mac: «Ctrl+Maiusc+U» → «⌘+⇧+U» (restano `+` tra i tasti, così `help.ts` continua a spezzarli in `<kbd>`).
- `aria-keyshortcuts` (`tooltip.ts`, `perAria`): su Mac `Control`→`Meta`, `Alt` resta `Alt`.
- Applicarlo a tutti i punti con «Ctrl» nel testo mostrato: `help.ts` (finestra scorciatoie, 9 voci), `tooltip.ts`, `toolbar.ts` (12),
  `sidebar.ts`, `panel.ts` (testo di prova «premi Ctrl+C… Ctrl+V»), `print/panel.ts`, `editor/menuHooks.ts` (solo commenti: ignorare).
- Il testo «Ctrl+/ se i tasti F fanno altro, come sul portatile» e F1/F8: su Mac i tasti F spesso fanno altro, lasciare, ma
  controllare che le istruzioni restino sensate.
- Test e2e esistenti (Chromium su Linux, non-Mac) devono restare verdi senza cambiarli. Aggiungere un test nuovo che simula Mac
  (`page.addInitScript` che imposta `navigator.platform = "MacIntel"`) e controlla: finestra scorciatoie mostra «⌘», un suggerimento
  mostra «⌘», `aria-keyshortcuts` contiene `Meta`. E un test unitario di `tastiVisibili` se c'è già un modo semplice di farlo; altrimenti solo e2e.
- **Non toccare** gli stili del foglio e della stampa: `tests/e2e/foglio.spec.ts` deve restare verde senza `CAA_FOGLIO_AGGIORNA`.

## Verifiche extra (da fare nell'ambito dei punti sopra e riportare)

- **Protocollo dei pittogrammi**: su Windows le immagini vengono da `http://picto.localhost/`, su macOS/Linux Tauri usa `picto://localhost/`.
  Controllare come la UI costruisce l'URL (cerca `picto` in `ui/src` e `src-tauri/src`) e che la CSP in `src-tauri/tauri.conf.json`
  copra entrambi (c'è già `picto:`). Se manca qualcosa, correggere con un test o segnalarlo.
- **Menu**: su Mac l'app deve avere il menu di modifica (⌘C/⌘V/⌘X/⌘A/⌘Z nella webview). Tauri 2 crea un menu predefinito; verificare che
  `main.rs` non lo tolga.
- **Caratteri**: guardare le pile `--f-ui`, `--f-title` (cerca in `ui/src/css`): se citano solo caratteri Windows senza ripiego
  (`system-ui`, `-apple-system`), segnalarlo. **Non** cambiare nulla che sposti l'impronta del foglio.
- Percorsi con `\\` o `C:` in codice non-Windows: segnalare se ne trovi di nuovi.

## Pacchetto e CI (agente C)

- `src-tauri/tauri.mac-bundle.conf.json` (stile di `tauri.installer.conf.json`, passato con `--config`; non deve cambiare la build di Windows/Linux):
  `bundle.active: true`, `targets: ["app", "dmg"]`, icone con `icons/icon.icns`, stesse risorse
  (`../data/build/` → `dati/`, licenze), `macOS.minimumSystemVersion: "11.0"`, categoria Education.
- Controllare come il Windows installer ottiene `data/build` in CI/release (cerca in `.github/workflows` e `docs/INSTALLER.md`) e replicare per Mac.
- `.github/workflows/ci.yml`: job `macos` (runner `macos-latest`): rustup target `x86_64-apple-darwin` e `aarch64-apple-darwin`,
  `cargo test --workspace`, `npm install`, `npm run build`, build universal, upload del `.dmg` come artifact `editor-caa-macos`.
  Non rendere il job obbligatorio per gli altri. Non toccare i job esistenti.
- Se esiste un workflow di release per Windows, estenderlo per allegare anche il `.dmg` alla bozza (stessa logica «solo chi ha accesso in scrittura»).
- `docs/INSTALLER.md` (o nuovo `docs/INSTALLER-MACOS.md`): come si costruisce, primo avvio non firmato (clic destro → Apri; in alternativa
  `xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"`), dove stanno impostazioni, simboli, config del tecnico, installazione per tutti i Mac della scuola.
- `docs/PROVE-MACOS.md`: lista di prove a mano per l'utente, in italiano semplice, stile degli altri `docs/PROVE-*.md`: avvio, lessico caricato,
  scrittura e simboli, scorciatoie con ⌘, stampa e PDF (Cmd+P, anteprima, piè di pagina), salvataggio documenti in Documenti,
  simboli personali, Google Drive (biblioteca trovata in `~/Library/CloudStorage`), copia/incolla da Word, aspetto dei caratteri, chiusura e riapertura.
- Aggiornare `SPEC.md` riga 69 (macOS ora supportato, con rimando a questo piano) e togliere la voce da `docs/IDEE.md` (o segnarla «fatto»).
  Aggiungere a `CLAUDE.md` la riga di comando per la build Mac.

## Ripartizione tra agenti (file disgiunti, stesso ramo, **nessun commit**: committo io dopo la revisione)

| Agente | Punti | File che può toccare |
| --- | --- | --- |
| A — Rust | 1, 2, 3 + verifiche picto/menu | `src-tauri/src/*.rs`, `crates/caa-lib/src/*.rs` |
| B — Interfaccia | 5 + verifica caratteri | `ui/src/**`, `tests/e2e/**` (solo nuovo file di test, es. `mac.spec.ts`) |
| C — Pacchetto/CI/doc | pacchetto, CI, 4 (prove) | `src-tauri/tauri.mac-bundle.conf.json`, `.github/**`, `docs/**`, `SPEC.md`, `CLAUDE.md` |

## Criteri di accettazione (verificati dalla revisione)

1. `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace` verdi.
2. `npm run build` verde; `npx playwright test --grep-invert @perf` verde (incluso `foglio`), senza rigenerare riferimenti.
3. I test nuovi falliscono prima della correzione (l'agente lo dice nel rapporto) e passano dopo.
4. Nessun cambio al comportamento su Windows/Linux (i test esistenti non vengono modificati, salvo commenti).
5. `caa-engine` e il foglio/stampa intatti (`git diff --stat` lo mostra).
6. Il job CI `macos` è sintatticamente valido (controllo YAML) e non dipende da dati fuori git senza scaricarli.
