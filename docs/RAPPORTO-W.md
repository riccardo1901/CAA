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

### Revisione indipendente di W2 (Opus) e come è stata trattata

Il revisore ha eseguito 22 prove Mac (tutte verdi con l'import dinamico di Tauri), ha riprodotto la build desktop su una copia pulita e non ha trovato regressioni gravi sul desktop. Ha trovato però una promessa non mantenuta e vari difetti minori:

| # | Gravità | Punto | Esito |
| --- | --- | --- | --- |
| 1 | **alta** | La versione web scriveva in `localStorage` (`caa.cards`, `caa.dimensioneInterfaccia`), contro la decisione «niente dati nel browser» | **Corretto**: tutto l'accesso passa da `ui/src/ui/memoriaLocale.ts`, che nel web non legge né scrive niente; **prova automatica** (`localStorage`, `sessionStorage`, IndexedDB, cookie, Cache: tutti vuoti dopo aver usato le impostazioni che il desktop ricorda); il controllo del pacchetto ora vieta anche le parole `localStorage`, `indexedDB`, `document.cookie`… |
| 2 | media | In stampa, fuori da Chromium, l'attribuzione ARASAAC non è su ogni pagina | **Previsto in W5** (PDF per tutti i browser). **Il sito non si pubblica prima di W5** |
| 3 | media | Testi falsi nella versione web (pannello di stampa: «Anteprima», «Microsoft Print to PDF», «WebView2», casella del nome inutile; «Informazioni»: «cartella del programma», «funziona senza Internet», ISDT al posto di MarkIT) | **Stampa: W5. Informazioni e licenze: W7.** Elenco completo in fondo a questa sezione |
| 4 | media-bassa | La catena di avvio desktop è più fragile (se l'ascolto della chiusura fallisce, il motore non parte) | **Corretto**: l'ascolto non blocca più l'avvio; se l'import fallisce, avviso e non foglio vuoto |
| 5 | media-bassa | Espressione regolare con «lookbehind» in `pulito()`: errore di sintassi su iPad con Safari < 16.4, proprio quelli che usano il ripiego | **Corretto**: ciclo con `charCodeAt` |
| 6 | bassa | Senza lessico compare la scheda «Memoria» | **Corretto** |
| 7 | bassa | File facoltativi mancanti accettati in silenzio (elenco immagini, tagger) | **Corretto**: elenco immagini obbligatorio e non vuoto nel worker; `mwe`, `tagger` e `images` obbligatori nel pacchetto del sito |
| 8 | bassa | Robustezza del worker (avvio doppio, rifiuti non gestiti, worker lasciato vivo se l'avvio fallisce) | **Corretto** (avvio una sola volta; `chiudi()`; rifiuto gestito; guardia su `info`) |
| 9 | bassa | `BASE_URL` relativo romperebbe i percorsi | **Documentato**: il sito sta alla radice del suo indirizzo (vale per `*.workers.dev`) |
| 10 | media-bassa | Il controllo del pacchetto aveva falsi negativi (`new URL("https://…")`, `sendBeacon`, indirizzi in variabili, CSS senza virgolette) | **Corretto e provato**: ora si cercano tutti gli indirizzi con un elenco di eccezioni ammesse (solo testo nelle schermate «Informazioni»), le API di memoria e di rete; 12 prove con pacchetti finti, una per ogni caso del revisore; e le prove girano anche sul **sito preparato** con le sue intestazioni |
| 11 | bassa | Prove web deboli | **Rafforzate**: «Nessun simbolo»/«Automatico» cambiano proprio quel simbolo; alternative vere con i dati veri; il testo non viene spedito nemmeno dopo clic e ricerca; server sempre nuovo, mai uno rimasto da prima; riconoscimento dei dati veri sul percorso reale |

Testi da correggere in W5/W7 (elenco del revisore, per non perderli): `print/panel.ts:143-160` (note su Anteprima, «Microsoft Print to PDF», WebView2, casella del nome), `about.ts:21` (ISDT → MarkIT), `about.ts:24` («cartella del programma»), `about.ts:26` («funziona senza Internet… documenti e correzioni sul tuo computer»), `ui/help.ts:34` («Documenti»), `ui/licenze-dipendenze.json` (mostra i crate desktop).

---

## W3 — Pacchetto dati, intestazioni di sicurezza, flusso di pubblicazione

### Cosa è stato fatto

- **`caa-lexicon-build --treebank markit`** (nuova opzione; predefinito `isdt`, quindi il desktop non cambia): addestra il tagger su MarkIT e scrive nel manifesto la licenza giusta («CC BY 4.0 (UD Italian MarkIT)»). Prova automatica; misura rifatta con questa strada: **corpus sviluppo 7,5 (146/1945), prova 13,4 (86/643)**, uguale a quella dell'analisi.
- **`scripts/web-pacchetto.mjs`** → `web/sito`: interfaccia, lessico con l'**impronta del contenuto nel nome** (`lessico/f/morph.dbde6b3def00.fst.gz`) e un `manifest.json` che si ricontrolla a ogni apertura (così arriva un aggiornamento), 13.947 pittogrammi in `/img/`, testi delle licenze in `/licenze/`, `_headers`, `robots.txt`. Il lessico è **già compresso con gzip** e il worker lo decomprime: Cloudflare **non comprime `application/octet-stream`** (pagina [Compression](https://developers.cloudflare.com/speed/optimization/content/compression/), 25/11/2026), quindi senza questo passo i file binari viaggerebbero in 9,5 MB invece di 2,6 MB.
- **Intestazioni** (`_headers`, 5 regole su 100 consentite): CSP stretta (`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; … frame-ancestors 'none'`, nessun indirizzo esterno), `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP, `X-Frame-Options`, cache di un anno per i file con impronta, `must-revalidate` per l'elenco e un mese per i pittogrammi. **Senza `--pubblico` il sito non si lascia indicizzare** (robots.txt e `X-Robots-Tag`) finché non risponde ARASAAC.
- **Controllo dei limiti del piano gratuito** nello script (errore oltre 20.000 file o 25 MiB per file; avviso oltre 18.000).
- **`web/wrangler.jsonc`**: solo file statici, nessun codice.
- **`.github/workflows/web.yml`**: lavoro «prove» (WebAssembly, pacchetto, prove con il lessico di prova) e lavoro «sito» (dati veri con la **stessa cache** dell'installer, lessico con MarkIT, parità nativo ↔ WebAssembly, prove con il lessico vero, pacchetto, limiti, artifact e, **solo se si accende «pubblica» e ci sono i segreti**, la pubblicazione con `wrangler`). Non è stato possibile eseguirlo su GitHub da qui: il file è controllato come YAML e i suoi passi sono stati eseguiti a mano uno per uno in locale.
- **`scripts/web-servi.mjs`**: serve `web/sito` applicando `_headers` come Cloudflare, per provare il sito PREPARATO (CSP, cache) in un browser vero.

### Controlli (19/12/2026)

| Controllo | Esito |
| --- | --- |
| Sito preparato con i dati veri e MarkIT | **13.992 file** (70% dei 20.000), **225 MB**, il file più grosso 1,4 MB (limite 25 MiB), lessico 2,6 MB compresso |
| Prove sul sito preparato, servito con le sue intestazioni (`CAA_WEB_SITO=web/sito`) | **13 su 13**: la CSP vera non blocca niente (nessuna violazione), le cache sono giuste, `robots`/`X-Robots-Tag` presenti |
| La prova della CSP si accorge se la CSP è sbagliata | **Sì**: togliendo `'wasm-unsafe-eval'` le prove falliscono |
| Prove dello script del pacchetto (`npm run test:web:script`) | *(rettificato, vedi sotto: la prima volta avevo scritto «15 su 15» senza rilanciarle dopo l'ultima modifica; una falliva)* |
| `cargo test`/`clippy`/`fmt` (nativo e wasm32) | verdi |

### Revisione indipendente di W3 (Opus) e come è stata trattata

Prima nota, **un mio errore**: nella prima versione di questo rapporto avevo scritto «15 su 15» per le prove dello script del pacchetto **senza rilanciarle** dopo aver reso obbligatori il tagger e le espressioni nel pacchetto: ne falliva una (il lessico di prova non aveva il tagger) e la CI «prove» sarebbe stata rossa, bloccando tutto. L'ha trovato il revisore. Ora le prove si rilanciano sempre prima di scrivere un numero.

| # | Gravità | Punto | Esito |
| --- | --- | --- | --- |
| 1 | **alta** | La CI «prove» falliva (lessico di prova senza tagger) | **Corretto**: il lessico di prova ora ha un piccolo treebank MarkIT di prova (`crates/caa-lexicon-build/tests/fixtures/raw/treebank/markit/`) e si costruisce con `--treebank markit`; **17 su 17** prove dello script (rilanciate) |
| 2 | media-alta | Il token Cloudflare era nell'ambiente di tutto il lavoro (`npm install`, build script…) e dei `push` | **Corretto**: nessun segreto a livello di lavoro; compaiono solo nel passo che controlla se ci sono e in quello che pubblica, che parte **solo** con `workflow_dispatch` + «pubblica» + segreti presenti |
| 3 | media | Versione di `wrangler` non fissata; nessun controllo dopo la pubblicazione (un `wrangler` che ignora `_headers` metterebbe il sito online senza CSP) | **Corretto**: `wranglerVersion: 4.20.0`; dopo la pubblicazione un passo controlla CSP, `X-Robots-Tag`, manifesto e che `/_headers` non sia scaricabile (e fallisce se no). **Non verificabile qui** (nessun account): è la prima cosa da guardare alla prima pubblicazione |
| 4 | media | Le prove sul sito preparato (CSP) non giravano in CI | **Corretto**: il lavoro «sito» ora esegue `web-controlla-pacchetto` su `web/sito` e `CAA_WEB_SITO=web/sito npm run test:web` |
| 5 | media | Browser senza `DecompressionStream` (Safari < 16.4, Firefox < 113): errore tecnico | **Corretto**: messaggio chiaro «browser troppo vecchio…» (`browserNonAdatto`); browser minimo documentato: **Safari/iPadOS 16.4, Firefox 113, Chrome/Edge 80+** |
| 6 | media-bassa | `import.meta.url === file://${argv[1]}` non parte con percorsi con spazi né su Windows (e dice «ok» senza fare niente) | **Corretto** con `pathToFileURL`; prova con cartella con spazi |
| 7 | media-bassa | `cancel-in-progress` poteva interrompere una pubblicazione | **Corretto**: annulla solo per i `push` |
| 8 | bassa | Pagina vecchia aperta dopo una nuova pubblicazione (file con impronta spariti) | **Corretto**: se un file non c'è più, il messaggio è «è uscita una nuova versione del sito: ricarica la pagina» (avvio e PDF) |
| 9 | bassa | `copia()` poteva scrivere dentro un file sorgente (collegamento fisico); `rmSync(out)` senza guardia | **Corretto**: si toglie sempre la destinazione prima; `controllaUscita()` rifiuta una cartella di uscita che sia o contenga i dati, l'interfaccia o la cartella corrente. **La prova della guardia ha trovato un difetto mio** (con `/` la guardia non scattava) e l'ho corretto. La prova lavora solo su percorsi di testo: una versione precedente della prova indicava come uscita la cartella del progetto e quella madre, e il sistema di sicurezza ha giustamente bloccato il comando (se la guardia avesse avuto un difetto avrebbe cancellato dati veri) |
| 10 | bassa | Licenze cercate rispetto alla cartella corrente e facoltative | **Corretto**: rispetto alla radice del progetto e obbligatorie |
| 11 | bassa | Il pacchetto pubblica le licenze di ISDT e il tagger è MarkIT | **W7** (previsto) |
| 12 | bassa | `Disallow: /` impedisce di leggere `noindex` | **Corretto**: `robots.txt` permissivo + `X-Robots-Tag: noindex` su ogni file |
| 13 | bassa | Prove sul sito: solo la pagina, non gli altri file | **Corretto** (JavaScript, immagini, `/_headers` = 404) |
| 14 | bassa | `wasm-bindgen` in cache di versione sbagliata; percorsi del lavoro incompleti | **Corretto** |

---

## W4 — Nessun dato nel browser

Il grosso è stato fatto in W2 (decisione 9): ora c'è la prova completa. In più:

- **Avviso prima di chiudere o ricaricare la pagina** (`ui/src/engine/web/uscita.ts`): se c'è testo non esportato, il browser chiede conferma. «Esportato» = il documento com'era all'ultimo PDF o all'ultima stampa; se si scrive ancora, l'avviso torna.
- **«Nuovo»** chiede conferma se c'è testo (già così nell'app).
- **Prove** (Chromium, Firefox, WebKit): foglio vuoto → nessun avviso; testo → avviso; dopo il PDF → nessun avviso; testo nuovo dopo il PDF → avviso di nuovo; `localStorage`, `sessionStorage`, IndexedDB, cookie e Cache **vuoti** dopo aver usato dimensione dell'interfaccia, riquadro e PDF.
- **Non entra nella prima versione**: salvare o aprire file `.caa`, simboli personali, memoria «per sempre», nome di chi scrive. (Il piè di pagina può avere titolo e numero di pagina; il titolo del documento web è vuoto finché non c'è un modo di scriverlo: da decidere con l'uso.)

## W5 — Stampa e PDF nel browser

### Cosa è stato fatto

- **`ui/src/print/pdfWeb.ts`**: il documento impaginato dall'interfaccia (`raccogliPagine`, lo stesso codice del Mac) va a **`caa-pdf` in WebAssembly** (`crates/caa-web-pdf`, caricato solo quando serve); le immagini dei simboli si prendono dal sito (cache del browser); il file si scarica. L'attribuzione ARASAAC è nel piè di **ogni** pagina (la scrive `caa-pdf`, non il browser).
- **Chromium** (sa il piè di pagina nel margine): «Stampa…» apre la stampa del browser come su Windows, e «Salva come PDF» scrive il file. **Firefox, Safari, iPad**: l'unico pulsante è «Crea il PDF» (la stampa passa dal PDF). Testi del pannello corretti per il web (niente più «Anteprima», «Microsoft Print to PDF», «WebView2»; la casella «il tuo nome» non c'è).
- **Chiave dell'immagine**: l'estrazione dell'id dal CSS ora riconosce anche `/img/123.webp`.
- Il pacchetto **desktop non contiene** il modulo del PDF (controllato: nessun `.wasm` in `ui/dist`; il corpo della funzione è dentro `if (__CAA_WEB__)`; ho aggiunto il controllo in CI).

### Controlli (19/12/2026)

| Controllo | Chromium | Firefox 155 | WebKit (Safari) |
| --- | --- | --- | --- |
| Prove della versione web (con i dati veri): motore, simboli, alternative, ricerca, niente dati nel browser, niente richieste esterne… | 19 superate | 19 superate | 19 superate |
| PDF valido, con simboli e testo | sì | sì | sì |
| **Attribuzione su ogni pagina** (PDF di più pagine, lette una per una con `pdftotext`) | sì | sì | sì |
| Numero di pagina se scelto; A4 verticale e orizzontale | sì | sì | sì |
| Tablet (810 × 1080, tocco): scrivere, correggere, PDF | sì | sì | sì |
| Immagine mancante: il PDF si crea lo stesso | sì | sì | sì |

Sul sito **preparato** (`web/sito`, con la CSP vera): 21 prove superate. Prove dell'editor esistenti: **475 superate, 108 saltate, 0 fallite** (come all'inizio). **Non provato qui**: iPad e telefoni veri (WebKit su Linux non è Safari su iPad: va provato a mano in W8), Safari su Mac, Edge, tablet Android.

Il PDF visto in immagine: simboli con le loro marche di plurale, passato e futuro, parole sotto, attribuzione nel piè di pagina.

### Limiti noti, detti chiaro

- Se si stampa con il menu del browser (non con i pulsanti del programma) su Firefox/Safari, il browser non scrive l'attribuzione su ogni pagina: c'è solo quella in fondo al testo (`print-attr-flow`). Il percorso corretto è «Crea il PDF» o Ctrl+P del programma, che passa dal PDF.
- Il PDF si scrive sul thread della pagina (≈ 1,5 s per un documento di 90 frasi con ≈ 540 simboli, qui): su tablet lenti va misurato.
- Sul tablet il file va in «Download» (non si apre da solo): il programma lo dice.

### Revisione indipendente di W4 e W5 (Opus) e come è stata trattata

Il revisore ha verificato, tra l'altro, che l'attribuzione non venga tagliata (titolo di 200 caratteri, margine di 40 mm, foglio vuoto, orizzontale), che i testi e i comportamenti di Windows e Mac in `panel.ts` restino identici, e che la nuova regola per l'id dell'immagine non cambi nessun caso esistente (23 prove Mac/Pagina verdi). Punti trovati:

| # | Gravità | Punto | Esito |
| --- | --- | --- | --- |
| 1 | **media-alta** | Stampando dal **menu** del browser su Firefox, Safari, iPad, l'attribuzione ARASAAC non è su ogni pagina (solo in fondo al testo): contro la regola «ogni stampa» | **Corretto**: in quei browser, se si stampa dal menu esce **una sola pagina di avviso** («Per stampare i simboli usa “Crea il PDF”») con l'attribuzione, e il foglio non si stampa; i pittogrammi senza attribuzione non escono mai. Prova automatica (stile `print`, senza `CSSMarginRule`). Scoperta durante la correzione: una regola esistente di `sheet.css` («`body > :not(#app)`», con un id) batteva la mia; risolto con un id |
| 2 | media | `afterprint` segnava «esportato» anche se la stampa era annullata → testo perso senza avviso | **Corretto**: solo il PDF scaricato conta; prova |
| 3 | media | `segnaEsportato()` guardava il documento a fine lavoro: testo scritto mentre il PDF si prepara non era nel PDF ma l'avviso spariva | **Corretto**: si segna il documento preso **prima** di misurare; prova con immagini rallentate |
| 4 | media-bassa | La concorrenza del flusso poteva annullare una pubblicazione con un push | **Corretto**: gruppi separati per evento |
| 5 | media-bassa | PDF scritto sul thread della pagina; memoria del modulo mai liberata; errori criptici | **Corretto**: worker usa-e-getta (`terminate()` dopo ogni PDF); errori in italiano («documento troppo grande per questo dispositivo: dividilo in più parti»; «è uscita una nuova versione: ricarica») |
| 6 | bassa | Il download parte dopo varie attese, fuori dal gesto dell'utente (Safari) | **Corretto**: dopo il PDF compare il link **«Scarica il PDF»** (nuovo tocco); prova. *Da provare su iPad vero in W8* |
| 7 | bassa | Su iPad `beforeunload` non avvisa | **Dichiarato** nel pannello: «Questo programma non salva niente nel browser: crea il PDF prima di chiudere la pagina» |
| 8 | bassa | `printNow` senza impostazioni faceva `window.print()` senza piè | **Corretto** (impostazioni di partenza) |
| 9 | bassa | Controllo dopo la pubblicazione con indirizzo vuoto | **Corretto** |
| 10 | bassa | Prove deboli (solo «Sergio Palao per ARASAAC»; tablet senza piattaforma iPad) | **Rafforzate**: confronto con l'attribuzione **intera** su ogni pagina; prova «iPad» con piattaforma `MacIntel` e tocco |
| 11 | stile | Commento finito sulla riga sbagliata in `app.ts` | **Corretto** |

---

## W6 — Uso senza rete

### Cosa è stato fatto

- **Service worker** (`web/sw.template.js` → `sw.js`, scritto da `scripts/web-pacchetto.mjs`): precarica i file del programma (pagina, script, caratteri, motore, PDF, lessico: ≈ 4,4 MB) e tiene i pittogrammi già visti. **Mai testi**: nessuna richiesta li contiene. Versione = impronta di tutti i file precaricati: cambia a ogni modifica.
- **Aggiornamento**: una versione nuova installa la sua cache, prende il controllo (`skipWaiting` + `clients.claim`) e cancella le cache vecchie dei file del programma. I file hanno l'impronta nel nome: non si mescolano versioni; solo la pagina (`index.html`) e l'elenco del lessico si ricontrollano in rete (con ritorno alla copia se non c'è rete).
- **App installabile**: `manifest.webmanifest`, icone (l'icona del programma di Prof. Riccardo Ceo), colore del tema. **`ui/src/engine/web/offline.ts`**: registrazione del service worker (solo nel sito vero) e `cancellaDatiDelSito()`.
- Scelta di progetto: i pittogrammi si caricano a richiesta (decisione 6), quindi senza rete funzionano le **parole già viste**; «Scarica tutto» non c'è.

### Controlli

| Controllo | Esito |
| --- | --- |
| Aggiornamento da una versione A a una B (due pacchetti veri, stessa porta, collegamento spostato): installa, prende il controllo, **cancella la cache di A**, la pagina nuova si vede, senza rete si apre dalla cache | Chromium, Firefox, WebKit (la parte «senza rete» in WebKit non si può simulare con Playwright: «internal error») |
| La prova si accorge se il service worker non cancella le cache vecchie | **Sì** (mutazione: la prova fallisce) |
| Sito vero preparato: dopo il primo caricamento, senza rete, ricaricare e riscrivere le stesse parole → stessi simboli, **nessuna richiesta fallita** | Chromium e Firefox (6 esecuzioni su 6 dopo aver tolto una instabilità della prova, che scriveva lettera per lettera e chiedeva ogni volta immagini di parole a metà diverse) |
| Quel che il browser tiene: solo `index.html`, manifesto, `/assets/`, `/lessico/`, `/icone/`, `/img/<numero>.webp`; mai testi, mai richieste con parole nell'indirizzo; `localStorage` e IndexedDB vuoti | Chromium, Firefox, WebKit |

---

## W7 — Licenze, informativa, sicurezza

### Cosa è stato fatto

- **MarkIT attribuito ovunque, nello stesso commit** (regola di `CLAUDE.md`): voce in `docs/RISORSE.json`, sezione 4b e 7a di `docs/LICENZE-TERZE-PARTI.txt`, testo `docs/licenze/MarkIT-LICENSE.txt` (con la citazione di Paccosi, Palmero Aprosio, Tonelli), riga in `README.md`, voce nella schermata Informazioni. `npm run controlla:attribuzioni` (8 risorse) verde.
- **Elenco delle librerie del sito** (`scripts/licenze-dipendenze-web.mjs` → `docs/LICENZE-DIPENDENZE-WEB.txt` e JSON per la schermata): 80 crate Rust (WebAssembly) e 14 pacchetti JavaScript, **senza Tauri**; tutte MIT/Apache/BSD/Zlib/Unlicense/Unicode, caratteri OFL; nessuna GPL/AGPL. Il controllo delle attribuzioni in CI ora controlla anche questo elenco.
- **Informazioni (versione web)**: MarkIT al posto di ISDT; niente più «cartella del programma», «funziona senza Internet… i documenti restano sul tuo computer»; collegamenti a informativa, licenze, librerie; il pulsante «Cancella i file tenuti da questo sito» (service worker e cache).
- **In fondo alla pagina**, sempre visibile: «Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), CC BY-NC-SA · Privacy».
- **Informativa** (`web/informativa.html`, in italiano semplice): che cosa non lascia il dispositivo, che cosa vede il servizio di hosting (IP, file richiesti, **numeri dei pittogrammi**, non il testo), che cosa tiene il browser, bambini, licenze, diritti. Ha due segnaposto espliciti «DA COMPLETARE» (chi pubblica, contatti): **con quei segnaposto lo script rifiuta `--pubblico`** (prova automatica).
- **Il pacchetto controlla che le licenze corrispondano ai dati**: tagger MarkIT ⇒ nel sito c'è il testo di MarkIT e **non** quello di ISDT (con «research purposes only»); sito senza licenze ⇒ errore.
- **Sicurezza** (già in W3, ora provata anche sul sito vero con tutte le funzioni): CSP stretta senza host esterni, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP, `X-Frame-Options`, `noindex`, `/_headers` non scaricabile, nessuna richiesta esterna, nessuna API di memoria nel pacchetto (tranne la Cache API del service worker, e solo lì).
- **`CLAUDE.md`, `README.md`, `docs/VERSIONE-WEB.md`** aggiornati (comandi web, stato). **`docs/PUBBLICARE-IL-SITO.md`** (guida passo passo per l'account Cloudflare, il gettone, i segreti, la prima pubblicazione e il controllo dopo) e **`docs/GIRO-DI-PROVA-WEB.md`** (prove a mano sui dispositivi).

### Controlli (19/12/2026)

| Controllo | Esito |
| --- | --- |
| Prove dell'editor esistenti (`--grep-invert @perf`) | **475 superate, 108 saltate, 0 fallite** (come all'inizio; il foglio congelato non cambia) |
| `cargo test --workspace` (compresa l'app) / `fmt` / `clippy` (nativo e wasm32) | 373 prove, 0 fallite / ok / nessun avviso |
| Prove della versione web, server di sviluppo, dati veri | Chromium 27, Firefox 26, WebKit 26 superate (le saltate sono quelle del sito preparato o specifiche di un browser) |
| Prove sul **sito preparato** con le sue intestazioni e il service worker (`CAA_WEB_SITO=web/sito`) | Chromium 33 superate; Firefox 32; WebKit 31 |
| Prove degli script (`npm run test:web:script`) | 18 su 18 |
| Pacchetto: file / limite | 14.000 su 20.000; il più grosso 3,7 MB su 25 MiB; 229 MB |
| `controlla-pacchetto` sul sito finito | nessun codice Tauri, nessuna richiesta esterna, nessuna API di memoria (eccetto `sw.js`) |
| `controlla:attribuzioni` | in regola (8 risorse + librerie app + librerie sito) |

### Revisione indipendente di W6 e W7 (Opus) e come è stata trattata

Il revisore ha riprodotto i problemi con prove vere (anche con un proxy che imita i reindirizzamenti di Cloudflare) e ha confermato che il desktop non cambia (68 prove di stile e barre verdi; nessun `wasm`, `sw`, «informativa», «web-fonti» in `ui/dist`). Punti:

| # | Gravità | Punto | Esito |
| --- | --- | --- | --- |
| 1 | **alta** | Il service worker salvava **qualunque** pagina come «/index.html»: aprire l'informativa e poi, senza rete, «/» mostrava l'informativa e l'editor non partiva | **Corretto**: solo «/» è la pagina dell'app (le altre vanno in rete); prova (informativa → rete spenta → «/») e **mutazione** (la prova fallisce se si rimette il difetto) |
| 2 | **alta** | **Su Cloudflare l'uso senza rete non funzionava dopo la prima visita**: Cloudflare risponde a `/index.html` con un 307 verso «/», `addAll` salva una risposta «reindirizzata» e il browser la rifiuta per una pagina (`ERR_FAILED`). Le mie prove non lo vedevano perché il mio server non reindirizzava | **Corretto**: si precarica «/», le risposte reindirizzate si ricostruiscono «pulite»; `web-servi.mjs` ora **imita Cloudflare** (307 per `/index.html` e `/pagina.html`, `/pagina` serve `pagina.html`); mutazione (senza la correzione la prova fallisce). *Resta da vedere alla prima pubblicazione vera* |
| 3 | **alta** (licenze) | Il pacchetto poteva uscire con il tagger ISDT ma con i crediti di MarkIT (se `data/build` è costruito con ISDT) | **Corretto**: il pacchetto **rifiuta** dati con un tagger che non sia MarkIT, con il messaggio su come ricostruire; prova |
| 4 | media (licenze) | Nel sito restava la sezione ISDT («for research purposes only») di `LICENZE-TERZE-PARTI.txt` e rimandi a file assenti; mancavano LICENSE-MIT/APACHE e gli avvisi di copyright delle librerie (il modulo WebAssembly è una copia) | **Corretto**: elenco **specifico del sito** (`docs/LICENZE-TERZE-PARTI-WEB.txt`), `LICENSE-MIT.txt` e `LICENSE-APACHE.txt`, e **`LICENZE-DIPENDENZE-TESTI.txt`** (819 KB: i testi di licenza e gli avvisi di copyright di tutte le 94 librerie, presi dai loro file; una sola senza file di licenza, segnalata come tale); nessun file pubblicato contiene «research purposes» (controllo e prova); frase di MarkIT corretta («la distribuiamo sotto CC BY 4.0», non «quindi derivata») |
| 5 | media | Dopo un aggiornamento una **scheda vecchia perdeva il PDF** (i suoi pezzi caricati a richiesta non esistevano più né sul sito né in cache) | **Corretto**: niente `skipWaiting`: il nuovo service worker **aspetta** che le schede vecchie si chiudano, e finché ci sono le schede vecchie trovano i loro pezzi nella cache; prova A→B con una scheda vecchia che carica un pezzo che sul sito dà 404. Messaggio d'errore chiaro con «copia il testo, ricarica, incolla» |
| 6 | media (privacy) | «Cancella i file…» non cancellava tutto (il service worker continuava a controllare la pagina e ricreava la cache; la copia HTTP del browser restava 30 giorni) | **Corretto**: il service worker riceve «fermati» prima; poi si cancellano registrazioni e cache; infine `cancella.txt` risponde con `Clear-Site-Data: "cache", "storage"` (Chrome, Edge, Firefox). Safari non lo supporta: lo dicono il pulsante e l'informativa. Prova: dopo «Cancella» e nuovo uso, cache e service worker restano vuoti |
| 7 | media (GDPR) | Informativa incompleta (responsabile del trattamento, trasferimento negli USA, base giuridica, tempi di conservazione) | **Corretto per quanto si può senza decidere io**: Cloudflare e il possibile trasferimento fuori UE dichiarati; «il sito non imposta cookie»; i punti che dipendono da chi pubblica sono nel blocco «DA COMPLETARE» (che blocca `--pubblico`) |
| 8 | bassa-media | URL del PDF mai liberato; «Scarica il PDF» offriva un PDF vecchio | **Corretto** (si libera il precedente; il link sparisce se il testo è cambiato) |
| 9 | bassa | `cache.put` fuori da `waitUntil`; cache delle immagini senza limite | **Corretto**: scrittura dentro `waitUntil`, errori di quota ignorati, **al massimo 3.000 immagini** (le più vecchie si tolgono) |
| 10 | bassa | Prova senza asserzioni (`legale.spec`); prove che non vedevano i problemi 1, 2, 6 | **Corretto** (prova inutile tolta; prove nuove con mutazioni) |
| 11 | bassa | Segreti di repository leggibili da qualunque flusso; token con troppi permessi | **Corretto**: lavoro `pubblica` a parte con l'**ambiente GitHub `cloudflare`** (i segreti stanno solo lì, con ramo ammesso e, se vuoi, approvazione); guida aggiornata: token personalizzato con il solo «Workers Scripts: Edit» e scadenza; modo più leggero di togliere il sito |
| 12 | bassa | Frase «Dati e pittogrammi hanno licenze proprie, non commerciali» falsa per MarkIT e Morph-it | **Corretto** |

Nota aperta: `build_id` del lessico è uguale con ISDT e con MarkIT (si calcola dalla morfologia e dai pittogrammi, non dal tagger). Non crea errori (i file hanno l'impronta del contenuto nel nome), ma il numero non distingue i due lessici: lo sapevo dalla misura; non l'ho cambiato per non toccare il formato del desktop.

---

## W8 — Materiali per la prova con le colleghe e riepilogo

**La prova con le colleghe e la pubblicazione non si possono fare da qui** (servono dispositivi veri, un account Cloudflare che ancora non c'è, e persone). Sono pronti:

- [`docs/PUBBLICARE-IL-SITO.md`](PUBBLICARE-IL-SITO.md): account gratuito, gettone con permessi minimi, ambiente GitHub protetto, prima pubblicazione, cosa guardare, come toglierlo, come renderlo pubblico.
- [`docs/GIRO-DI-PROVA-WEB.md`](GIRO-DI-PROVA-WEB.md): le prove a mano su PC, iPad, Mac, Chromebook, tablet Android, Firefox (scrivere, correggere, PDF e stampa, chiudere, senza rete, privacy, aggiornamento).
- [`docs/LETTERA-ARASAAC.md`](LETTERA-ARASAAC.md): bozza in italiano e spagnolo (la firma e l'invio sono tuoi).

### Il quadro, in numeri (19/12/2026)

| Misura | Valore |
| --- | --- |
| Motore in WebAssembly | 705 KB (253 KB compressi); avvio 20 ms; tutte le 1.440 richieste di parità in 0,5 s; **0 differenze** col motore nativo (cambia solo l'ultima cifra della confidenza, mai una scelta) |
| PDF in WebAssembly | 3,8 MB (1,05 MB compressi), in un worker usa-e-getta |
| Lessico del sito (compresso) | 2,6 MB; con interfaccia e motore, **≈ 4,4 MB al primo caricamento** (poi senza rete) |
| Sito | 14.004 file su 20.000; 230 MB; il file più grosso 3,7 MB su 25 MiB |
| Prove dell'editor desktop | **475 superate, 108 saltate, 0 fallite** dall'inizio alla fine; il foglio congelato non è mai cambiato |
| `cargo test --workspace` (compresa l'app Tauri) | 373 prove, 0 fallite; `fmt` e `clippy` (nativo e wasm32) senza avvisi |
| `caa-eval` | dorati 48/48, strutture 20/20, corpus 6,9 (sviluppo) e 13,4 (prova) **invariati** (desktop con ISDT); con MarkIT (sito) 7,5 e 13,4 |
| Prove della versione web | server di sviluppo: Chromium 27, Firefox 26, WebKit 26; **sito preparato** con CSP e service worker: Chromium 32, Firefox 31, WebKit 30 |
| Prove degli script | 19 su 19 |
| Revisioni indipendenti (Opus) | 6 (W1, W2, W3, W4+W5, W6+W7, e la seconda su W6/W7): ~60 punti trovati, tutti trattati o assegnati; i difetti più seri li ha trovati la revisione, non le mie prove (vedi sotto) |

### Cosa ha trovato la revisione che le mie prove non vedevano (per ricordare perché si fa)

1. La CI sarebbe stata rossa per una mia dimenticanza (W3).
2. L'uso senza rete su Cloudflare non funzionava dopo la prima visita per i reindirizzamenti 307 (W6): il mio server di prova non li faceva.
3. Il service worker scambiava l'informativa con l'app senza rete (W6).
4. Stampando dal menu di Firefox/Safari l'attribuzione ARASAAC non era su ogni pagina (W5).
5. Il pacchetto poteva uscire con il treebank sbagliato e i crediti giusti (W7).
6. La versione web scriveva due preferenze in `localStorage`, contro la tua decisione (W2).

### Cosa resta a te (e a nessun altro)

1. **Scrivere ad ARASAAC** (bozza pronta) e decidere in base alla risposta.
2. **Creare l'account Cloudflare** gratuito e seguire `PUBBLICARE-IL-SITO.md`; guardare con attenzione l'ultimo passo del primo flusso (controlla CSP, `noindex`, `/_headers`): è la parte che non ho potuto provare.
3. **Completare l'informativa** (chi pubblica, contatti, base giuridica, tempi di conservazione dei registri del fornitore, accordo con il fornitore): con quei segnaposto lo script rifiuta di rendere il sito pubblico.
4. **Il giro di prova** su dispositivi veri, soprattutto **iPad e Safari** (WebKit su Linux non è Safari su iPad: download del PDF, rete spenta e tocco non sono provati su hardware vero).
5. Le decisioni aperte: accesso pubblico o riservato; fare il merge su `main` (e come: il ramo tocca `bridge.rs`, `caa-store`, `caa-lexicon-build`, `ui/src/app.ts`, `print/*`, `toolbar.ts`, `sidebar.ts`, `about.ts`); MarkIT anche nel desktop.

### Limiti noti e rischi che restano (detti chiari)

- **Mai provato su Cloudflare vero**: il sito si è provato con un server che ne imita le intestazioni e i reindirizzamenti, e con wrangler non c'è nessuna prova locale. Può esserci una differenza (per esempio come `_headers` tratta `/*` e le regole specifiche, o `Clear-Site-Data`); il controllo dopo la pubblicazione è lì per questo.
- **Safari/iPad reali non provati**: l'avviso prima di chiudere non esiste su iPad (lo dice il pannello); il download automatico può essere rifiutato (c'è «Scarica il PDF appena creato»).
- **Senza `skipWaiting`** una nuova versione si attiva solo quando le schede aperte si chiudono: chi tiene una scheda aperta per giorni resta sulla versione vecchia (funziona, ma non si aggiorna).
- **Il PDF con molti simboli diversi è pesante** (≈ 70 KB di memoria per pittogramma): documenti molto lunghi su tablet lenti possono fallire; il messaggio dice di dividerli.
- **Instabilità osservata una volta**: in una corsa completa su Firefox una prova di download del PDF è risultata rossa, poi 5 corse e 3 ripetizioni isolate sono state verdi; la causa probabile è la lentezza della macchina (timeout), non è stata riprodotta.
- Nel sito le immagini si caricano a richiesta: senza rete funzionano solo le **parole già viste** (decisione 6).
- `build_id` del lessico non distingue ISDT da MarkIT (vedi sopra).

## Seconda revisione Opus di W6/W7 — esito e correzioni

Nessuna regressione grave. Corretto: (1) il service worker non ricrea più cache dopo «Cancella» anche se il browser lo riavvia (scrive solo se la cache del programma esiste); (2) un nuovo tentativo per Firefox nelle prove (COOP fa bloccare `goto` nel motore di Playwright, non è un difetto del sito); (4) risposta reindirizzata già letta e intestazioni di codifica; (6) il controllo del tagger MarkIT avviene prima di cancellare la cartella di uscita; (7) nuovi tentativi nel controllo post-pubblicazione; (9) frase sui cookie dell'informativa più precisa.
Da sapere, non corretto: in Firefox le prove «senza rete» passano anche senza cache (falso positivo noto); su Safari «Cancella» resta non provato; per prendere una versione nuova bisogna chiudere tutte le schede del sito; «Privacy» e «Licenze» non funzionano senza rete; krilla e la libreria standard di Rust senza avviso di copyright nel file licenze.
