# CLAUDE.md — Editor CAA in simboli

Programma desktop (Tauri 2) per docenti: scrivono un testo italiano e vedono sopra ogni parola il pittogramma ARASAAC corretto, già flesso, pronto da stampare. Alternativa gratuita e non commerciale a SymWriter.

## Documenti di riferimento

- `SPEC.md`: specifica completa della v1. È la fonte di verità.
- `docs/IDEE.md`: idee per V2 e V3. **Non implementarle** senza richiesta esplicita.

## Come lavoriamo

- Si procede **una milestone alla volta** (M0–M12, sezione "Piano di sviluppo" di `SPEC.md`).
- Prima di scrivere codice per una milestone: rileggi la sezione pertinente di `SPEC.md`, proponi un piano e **aspetta l'approvazione**.
- Una milestone è chiusa solo quando il suo criterio di accettazione è verificato e mostrato.
- Se la specifica e il codice divergono, o la specifica è ambigua, **segnalalo** invece di scegliere da solo.
- L'utente non è uno sviluppatore di professione: spiega in italiano, in modo semplice, cosa stai per fare prima dei comandi che installano software o modificano il sistema.

## Regole tecniche

- `caa-engine` è una libreria pura: nessun I/O, nessuna rete, nessuna dipendenza dall'interfaccia.
- Offset dei token sempre in **unità UTF-16** verso l'interfaccia; test con parole accentate fin dal primo giorno.
- Ogni modifica al motore: output di `caa-eval` **prima e dopo** nella descrizione del commit. Una modifica che peggiora le metriche si scarta.
- I 20 test dorati di `SPEC.md` (sezione Valutazione) devono restare verdi.
- Per ogni bug trovato: prima il test che lo riproduce, poi la correzione.
- Nessuna dipendenza di rete in esecuzione: pittogrammi e lessico sono locali.

## Dati e licenze

- I dati grezzi (ARASAAC, Morph-it!, treebank) **non vanno mai in git**: solo gli script che li scaricano, in `data/raw/` (in `.gitignore`).
- I file compilati restano **separati per licenza** (ARASAAC = CC BY-NC-SA, Morph-it! = CC BY-SA/LGPL): non fonderli in un unico file.
- Il treebank (ISDT, CC BY-NC-SA 3.0) alimenta `treebank/tagger.bin`, file separato; attribuzione nella schermata Informazioni.
- Attribuzione ARASAAC obbligatoria nella schermata Informazioni e nel piè di pagina di ogni stampa e PDF.
- **Ogni risorsa nuova** (dati, caratteri, icone, immagini, codice copiato, libreria) va attribuita **ovunque**, nello stesso commit: `docs/LICENZE-TERZE-PARTI.txt`, schermata Informazioni (`ui/src/about.ts`), `README.md`, testo della licenza in `docs/licenze/` se serve, voce in `docs/RISORSE.json`; le librerie si rigenerano con `node scripts/licenze-dipendenze.mjs`. Il controllo è `npm run controlla:attribuzioni` (gira in CI, deve passare). Dopo ogni merge che cambia le dipendenze (es. ramo macOS) rilancia lo script.
- Il progetto è non commerciale: niente pubblicità, niente funzioni a pagamento.

## Comandi

Struttura: `crates/` (motore, build del lessico, valutazione, archivio), `src-tauri/` (app), `ui/` (frontend Vite + TypeScript), `scripts/` (scarico dei dati), `lexicon/overrides/` (correzioni curate in TSV, versionate), `corpus/` (testi e annotazioni di M7), `lexicon/golden/` (tokenizzazione, analisi, limiti noti) e `lexicon/lessico_base*.tsv` (casi e parole per misurare il motore), `docs/` (rapporti di milestone e idee).

```bash
# Test Rust (motore, lessico, valutazione, archivio; esclude l'app Tauri)
cargo test

# Controlli di formato e qualità, gli stessi della CI
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings

# Frontend: installazione e build (controllo TypeScript + Vite)
npm install
npm run build

# Prove automatiche dell'editor (Playwright + Chromium; M3). Prima volta fuori dal container:
#   npx playwright install --with-deps chromium
npx playwright test                  # resa A (quella scelta); in CI senza @perf
npm run test:e2e:confronto           # resa A e B
npx playwright test --grep @perf     # velocità (dipende dalla macchina)

# M11 (interfaccia): il foglio e la stampa non devono cambiare di un pixel (tests/e2e/foglio.spec.ts; impronta dello
# stile ovunque, immagini al pixel dove ci sono i riferimenti per la macchina). Rigenerare SOLO per un cambio voluto:
CAA_FOGLIO_AGGIORNA=1 npx playwright test foglio
CAA_SCHERMI_RAPPORTO=1 npx playwright test schermi   # matrice dei 19 schermi senza i «fallimenti attesi»
CAA_ASPETTO=m11-0 npx playwright test aspetto        # schermate in aspetto/m11-0/ (fuori da git)
node scripts/confronto-ui.mjs m10 m11-0              # pagina aspetto/confronto-m10-m11-0/index.html

# App in sviluppo (richiede Rust, Node e, su Windows, WebView2). Cerca i dati in CAA_DATA, dati/ o data/build/
npm run tauri dev
cargo run --release -q -p caa-eval -- pacchetto /percorso/dati   # lessico + solo le immagini dei testi di prova (~30 MB)

# App compilata senza installer (target/release/caa-app, su Windows caa-app.exe)
npx tauri build --no-bundle

# App per Mac (universal, .dmg non firmato; serve data/build; vedi docs/INSTALLER-MACOS.md). Su un Mac:
npx tauri build --target universal-apple-darwin --config src-tauri/tauri.mac-bundle.conf.json

# Valutazione del motore (M4: test dorati, copertura delle parole di base, velocità; le metriche
# sul corpus arrivano in M7). Servono i dati: prima si costruisce il lessico (vedi sotto).
cargo run -q -p caa-eval -- dorati                       # test dorati di tokenizzazione
cargo run -q -p caa-eval -- copertura                    # parole di base con pittogramma
cargo run --release -q -p caa-eval -- velocita           # tempo per un paragrafo di ~100 parole
cargo run -q -p caa-eval -- mostra "Metti il sale nell'acqua."   # cosa decide il motore

# Disambiguazione (M5): serve data/build con treebank/tagger.bin (il treebank va scaricato prima)
node scripts/fetch-treebank.mjs                          # ISDT e MarkIT in data/raw/treebank/ (fuori da git)
cargo run --release -q -p caa-eval -- tagger             # categoria e lemma contro ISDT dev (--conllu FILE per test)
cargo run --release -q -p caa-eval -- analisi            # test dorati di analisi (lexicon/golden/analisi.tsv)
cargo run --release -q -p caa-eval -- tara               # taratura, ablazione, calibrazione (solo su dev)

# Corpus (M7): 20 testi annotati in corpus/ (vedi corpus/LEGGIMI.md); sviluppo si usa per correggere, prova solo per misurare
cargo run --release -q -p caa-eval -- corpus             # correzioni per 100 parole, metriche, errori per causa
cargo run --release -q -p caa-eval -- corpus --gruppo prova
cargo run --release -q -p caa-eval -- prepara corpus/testi/X.txt   # bozza TSV da correggere a mano
cargo run --release -q -p caa-eval -- candidati sale     # pittogrammi dell'indice per una parola
cargo run -q -p caa-eval -- correzioni /percorso/correzioni   # (M9c) registri anonimi dei docenti: scelte ricorrenti da portare nei file curati

# Strutture (M6): clitici, tempi composti, pronominali, multiparola (serve data/build con arasaac/mwe.bin)
cargo run --release -q -p caa-eval -- strutture          # i 20 test dorati di SPEC.md, parola per parola

# Build del lessico: data/raw + lexicon/overrides -> data/build (fuori da git, ~15 s)
cargo run --release -p caa-lexicon-build
#   rapporto di copertura:  data/build/report/report.md
#   chiavi senza lemma:     data/build/report/keys_without_lemma.tsv
#   multiparola con parole sconosciute: data/build/report/multiword_unknown_words.tsv

# Misura del caricamento del lessico (criterio di M2: < 300 ms)
cargo run --release -p caa-store --example load_lexicon -- data/build

# Acquisizione dati (M1): tutto finisce in data/raw/, fuori da git. Gli script sono riprendibili.
node scripts/fetch-arasaac-keywords.mjs   # parole chiave italiane ARASAAC (api.arasaac.org)
node scripts/fetch-morphit.mjs            # Morph-it! (usa curl) convertito in UTF-8
node scripts/fetch-arasaac-images.mjs     # ~14.000 pittogrammi a 500 px in WebP (~20 min); --limit N per provare
node scripts/report-m1.mjs                # rapporto con conteggi, etichette Morph-it!, categorie ARASAAC

# Versione web (ramo `claude/versione-web-analisi`; piano in docs/VERSIONE-WEB.md, rapporti in docs/RAPPORTO-W.md)
node scripts/web-wasm.mjs                  # motore e PDF in WebAssembly -> ui/src/engine/web/pkg/ (serve wasm-bindgen-cli 0.2.130)
npm run web:build                          # interfaccia web -> ui/dist-web (senza codice Tauri)
cargo run --release -p caa-lexicon-build -- --treebank markit --out target/web-dati   # lessico del sito (tagger su MarkIT, CC BY 4.0)
node scripts/web-parita.mjs                # parità motore nativo ↔ WebAssembly (1.440 richieste; serve data/build)
node scripts/web-pacchetto.mjs --dati target/web-dati   # prepara web/sito (impronte, gzip, _headers, service worker) e controlla i limiti
npm run test:web                           # prove con il motore vero (Chromium); CAA_WEB_BROWSERS=chromium,firefox,webkit per tutti
CAA_WEB_SITO=web/sito npm run test:web     # le stesse sul sito PREPARATO, con le sue intestazioni (CSP, cache) e il service worker
npm run test:web:script                    # prove degli script del pacchetto
# La versione web non salva niente nel browser (decisione 9) e non ha biblioteca, Drive, correzioni, simboli personali, memoria.
# L'attribuzione ARASAAC deve stare su OGNI pagina di PDF e stampa anche nel web; i testi non lasciano mai il browser.
```

Nota per gli script di scarico: dentro il container cloud Node ha bisogno di `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`; sul PC normale non serve nulla. Il sito di Unibo (Morph-it!) rifiuta con 402 ogni User-Agent diverso da quello di curl, per questo `fetch-morphit.mjs` chiama `curl`.

Su Linux, per compilare l'app servono le librerie di sistema elencate nel job `linux` di `.github/workflows/ci.yml`.

La CI (GitHub Actions) gira su Linux, Windows e macOS; il job Windows pubblica `caa-app.exe` come artifact per la prova manuale, il job macOS un `.dmg` di prova senza dati (non obbligatorio).
