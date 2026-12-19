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
