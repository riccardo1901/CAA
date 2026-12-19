# Versione web dell'Editor CAA su Cloudflare (piano gratuito): analisi e piano

Data dell'analisi: **18 dicembre 2026**. Ramo di lavoro: `claude/versione-web-analisi` (nessuna modifica a `main`, nessun codice di produzione, nessuna pull request).
Stato: **analisi approvata il 19/12/2026 con le decisioni della sezione 10; milestone W1–W7 eseguite sul ramo** (rapporti, misure e revisioni indipendenti in [`RAPPORTO-W.md`](RAPPORTO-W.md); guide in [`PUBBLICARE-IL-SITO.md`](PUBBLICARE-IL-SITO.md) e [`GIRO-DI-PROVA-WEB.md`](GIRO-DI-PROVA-WEB.md)). Dove il codice ha poi divergito da questa analisi (documenti nel browser eliminati, lessico compresso con gzip, PDF in un worker, pagina di avviso per la stampa dal menu), vale il rapporto.

Come leggerlo: la sezione 0 riassume tutto in una pagina; le sezioni 1–9 seguono le nove domande della richiesta; in fondo ci sono le divergenze trovate, le decisioni che spettano a te e le misure ripetibili.

---

## 0. In breve

**Si può fare, a costo zero, con poco lavoro rispetto alle dimensioni del progetto.** Tre fatti misurati rendono l'idea concreta:

1. **Il motore gira già nel browser.** Ho compilato `caa-engine` in WebAssembly (`wasm32`), l'ho fatto girare con i dati veri e ho ottenuto **gli stessi pittogrammi** del programma desktop sulla frase di prova. Pesa **399 KB** (186 KB compressi), parte in **18 ms** e simbolizza 200 parole in **5,8 ms** (misure su questo computer di prova, sezione 1.3).
2. **Il lessico pesa poco; sono i pittogrammi a pesare.** Lessico compilato: **9,5 MB** (**2,8 MB** compressi). Pittogrammi: **13.947 file, 221 MB**. Entrambi stanno nei limiti gratuiti di Cloudflare per file statici (massimo 20.000 file e 25 MiB per file: usiamo circa il 70% dei file e meno dello 0,3% della dimensione massima per file).
3. **Anche il PDF gira nel browser.** `caa-pdf` compila in WebAssembly e ha scritto un PDF A4 con tre simboli, il testo e l'attribuzione ARASAAC nel piè di pagina in **83 ms** (2,9 MB di modulo, 0,93 MB compressi, caricato solo quando si stampa). È la strada giusta per avere lo stesso PDF su Chrome, Edge, Firefox, Safari, tablet.

**Il vero lavoro non è tecnico, è di licenze e di privacy** (sezione 5):

- ARASAAC ammette l'uso **non commerciale con attribuzione**, quindi un sito gratuito e senza pubblicità è nello spirito della licenza. Ho letto il testo ufficiale (sezione 5.1). Rimane una scelta tua: scriverne ad ARASAAC prima di mettere online l'intera raccolta.
- Il treebank ISDT: la scheda di UD dice solo «CC BY-NC-SA 3.0», ma il `LICENSE.txt` nel repository del treebank (che noi scarichiamo e distribuiamo) aggiunge «for research purposes only»; l'incertezza vale già per l'installer e online pesa di più (sezione 5.3). **MarkIT (CC BY 4.0) l'ho rimisurato: sullo sviluppo 7,5 correzioni per 100 parole contro 6,9; sulla prova 13,4 contro 13,4.** Per il web consiglio MarkIT (sezione 5.3).
- **Privacy:** i testi non devono mai lasciare il browser. Con le immagini caricate «a richiesta», però, le richieste dei file `5579.webp`, `8476.webp`… raccontano a Cloudflare *quali pittogrammi* servono (non il testo, ma un indizio). Esiste una soluzione (modalità «tutto sul tuo dispositivo»); va deciso quale default (sezione 5.5).

**Raccomandazione:** costruire la versione web **nello stesso repository**, con un secondo «client» (`webClient`) accanto a quello Tauri e a quello finto dei test, motore e PDF in WebAssembly, sito statico su **Cloudflare Workers con file statici** (o Pages), documenti nel browser più file `.caa` da esportare. Nove milestone piccole, **W0…W8** (sezione 9). Il programma desktop resta com'è e i suoi **583 test** (più 3 di velocità) e la prova del «foglio congelato» restano il cancello: nessuna milestone web si chiude se uno di essi diventa rosso.

---

## 1. Architettura: dal livello Tauri al browser

### 1.1 Quanto è già separata l'interfaccia

Controllato nel codice:

- Solo **tre file** dell'interfaccia importano Tauri: `ui/src/engine/client.ts`, `ui/src/app.ts` (chiusura finestra: `close_ack`, `exit_app`, evento `caa-close-request`) e `ui/src/print/print.ts` (`stampa_pdf`, `stampa_nativa`). Il resto dell'interfaccia parla solo con l'interfaccia TypeScript `EngineClient`.
- `EngineClient` (396 righe in `client.ts`) ha **3 funzioni obbligatorie** (`symbolize`, `alternatives`, `search`), più `listCustom`, `importCustom`, `url(picto)` e **cinque gruppi facoltativi**: `docs`, `library`, `corrections`, `shared`, `memory` (più `settings` e `deleteCustom`). «Facoltativo» è già un caso provato: le prove automatiche costruiscono il client senza biblioteca (`window.__withLibrary`) e senza documenti (`window.__withDocs`).
- Il client finto delle prove (`tests/e2e/fixtures.ts`, costante `MOCK`) implementa la stessa interfaccia in JavaScript. Quindi **un secondo client reale (web) è un caso già previsto dall'architettura**, non un adattamento.
- L'interfaccia che decide «sono nell'app o nel browser» è una sola funzione, `inTauri()` (usata in `app.ts` in due punti). Oggi, fuori da Tauri, il programma parte con il **prototipo** (forme colorate e pannello di prova) usato solo dalle prove. La versione web avrà una terza modalità: «browser con motore vero».

### 1.2 Cosa fa oggi ogni comando Tauri e cosa lo sostituisce

Elenco dei comandi in `src-tauri/src/main.rs` (41 funzioni `#[tauri::command]`) raggruppati per destino nella versione web:

| Gruppo (comandi Tauri) | Cosa fa oggi | Nel web | Portare nella prima versione? |
| --- | --- | --- | --- |
| `symbolize`, `alternatives`, `search_pictos`, `engine_info` | Chiamano `caa-engine` (Rust, file in `mmap`). | Stessa logica, compilata in WebAssembly, dentro un **web worker**. | **Sì** |
| `picto://` (immagini) | Protocollo che legge `arasaac/images/<id>.webp` da disco; i simboli personali (id da 2^31) da una cartella. | `url(picto)` restituisce un indirizzo del sito (`/img/<id>.webp`); per i simboli personali un indirizzo `blob:` creato dal browser. | **Sì** |
| `doc_list`, `doc_save`, `doc_open`, `doc_delete` | Cartella `Documenti\CAA`, file `.caa`, scrittura atomica. | **IndexedDB** per l'elenco e il salvataggio automatico; **Esporta/Importa `.caa`** per portare i documenti fuori e dentro (stessa libreria `caa-doc`, compilata in WebAssembly). | **Sì** |
| `memory_*` (4) | `memoria.json` in `%APPDATA%`. | Stesse voci in IndexedDB; il motore riceve ancora una `UserMemory` già pronta (`insert_lemma`, `insert_form`). | **Sì** |
| `settings_get`, `settings_set_name` | Nome da mostrare, nel profilo utente. | `localStorage`/IndexedDB. | **Sì** |
| `list_custom_symbols`, `save_custom_symbol`, `custom_symbol_delete` | Immagini personali in cartella locale. | IndexedDB (blob WebP). | **Sì**, con avviso sulle foto (5.5) |
| `stampa_pdf`, `stampa_nativa` | PDF scritto da `caa-pdf` e aperto in Anteprima (Mac); stampa di sistema. | `caa-pdf` in WebAssembly → file scaricato; `window.print()` solo come comodità su Chromium. | **Sì** |
| `close_ack`, `exit_app`, evento di chiusura | Salva prima di uscire. | `beforeunload` + salvataggio automatico. | **Sì** (semplificato) |
| `library_*` (11), `shared_*` (4), `corrections_*` (6) | Biblioteca nel Drive, simboli della scuola, registri anonimi. | Niente. | **No** (sezione 6) |

### 1.3 Il motore in WebAssembly: fattibilità misurata

**Cosa dice il codice.**

- `crates/caa-engine/Cargo.toml` ha solo due dipendenze (`fst`, `unicode-normalization`), «nessun I/O, nessuna rete». `Engine<D: AsRef<[u8]>>` è **già generico sul tipo dei dati**: con `Vec<u8>` al posto di `Mmap` funziona uguale. Nei test lo fa già (commento in `lexicon.rs`: «o da un `Vec<u8>` nei test»).
- `caa-store` (237 righe) fa **solo due cose**: apre i file del lessico con `memmap2` (`open_lexicon`) e li assembla con i file curati (`open_engine`: legge `overrides/lemma_picto.tsv`, `blocklist.tsv`, `ambiguity_priors.tsv`, e carica in modo facoltativo `arasaac/mwe.bin` e `treebank/tagger.bin`, controllando che abbiano lo stesso `build_id`). `memmap2` non esiste su `wasm32`: nel web quella funzione va riscritta come «costruisci il motore da questi byte», cioè le stesse righe senza `mmap` né `Path`. Non serve toccare `caa-engine`.
- La conversione dei token nel formato dell'interfaccia (`TokenDto`, `to_dto`, `parse_policy`, tetti di sicurezza) sta in `src-tauri/src/bridge.rs` (864 righe, 11 prove). Il file dice di sé «Niente di Tauri qui, così si prova da solo»: ma è dentro il pacchetto dell'app. **Va spostato in un pacchetto condiviso** (nome provvisorio `caa-bridge`) usato sia da `src-tauri` sia dal modulo web. È l'unica modifica al lato desktop, e i suoi test già esistono.
- CI già controlla `cargo check -p caa-engine --target wasm32-unknown-unknown` (`ci.yml`, riga 30). Ho verificato che passa **anche per `caa-doc`** (formato `.caa`, con `zip`) e **per `caa-pdf`** (con `krilla`).

**Prototipo (fuori dal repository, solo per misurare).** Un piccolo modulo `wasm-bindgen` che riceve i sei file del lessico e i tre file curati come byte, costruisce `Engine<Vec<u8>>` e simbolizza. Codice nell'appendice A. Risultati su questo computer di prova (Linux, Node 22, modalità release con `opt-level="s"` e `lto`):

| Misura | Valore |
| --- | --- |
| Modulo `.wasm` del motore | **399.408 byte** (186.483 compressi con gzip) |
| Avvio: costruzione del motore dai byte (lessico già in memoria) | **18,2 ms** |
| Simbolizzare 20 parole | 0,9 ms |
| Simbolizzare 200 parole | 5,8 ms |
| Memoria del processo con tutto caricato | circa 80 MB |
| Frase «Metti il sale nell'acqua.» | token e pittogrammi **identici** al desktop (5579, 8476, 25576, 7034, 6889), con `caa-eval mostra` |

Cautele oneste: (a) è una frase, non una prova di parità; la parità completa (corpus, test dorati, strutture) è il criterio di W1; (b) i tempi in un tablet economico possono essere diversi: vanno misurati lì (W5/W8); (c) l'avvio reale nel browser comprende anche il download dei file (2,8 MB compressi) e la copia nella memoria del modulo.

**Web worker.** Tutte le funzioni di `EngineClient` restituiscono già `Promise`: mettere il motore in un worker non cambia l'interfaccia e non blocca la scrittura. La cache per paragrafo e gli annullamenti restano com'è.

**Come si legge il lessico dal browser** (cosa serve): i 6 file binari + i 3 file `.tsv` curati, scaricati una volta, tenuti nella cache del browser (sezione 2.3) e dati al modulo come byte. Una risorsa in più: `has_image` (oggi controlla che il file esista su disco) → nel web si risolve dall'indice dei pittogrammi (tutti i 13.947 hanno l'immagine) più un piccolo elenco degli id con immagine mancante, se ce ne sono.

---

## 2. Dati e limiti del piano gratuito Cloudflare

### 2.1 Limiti verificati (consultati il 18 dicembre 2026)

| Voce (piano gratuito) | Valore | Fonte (data di ultima modifica indicata dalla pagina) |
| --- | --- | --- |
| File per sito (Pages) | **20.000** | [Pages: limiti](https://developers.cloudflare.com/pages/platform/limits/) (28/11/2026) |
| File per versione con file statici su Workers | **20.000** | [Static assets: limiti](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) (12/11/2026) |
| Dimensione massima di un file | **25 MiB** | stesse pagine |
| Richieste di file statici | **gratuite e illimitate** | Static assets, «Billing» (12/11/2026) |
| Richieste Workers (solo se c'è codice) | 100.000 al giorno; tempo CPU 10 ms | [Workers: limiti](https://developers.cloudflare.com/workers/platform/limits/) (17/12/2026) |
| Build su Cloudflare (Pages) | 500 al mese (a noi non servono: costruiamo su GitHub) | Pages: limiti |
| Regole `_headers` | 100 regole, 2.000 caratteri per riga | Pages: limiti; [Headers](https://developers.cloudflare.com/workers/static-assets/headers/) (16/12/2026) |
| Dominio gratuito | `<nome>.workers.dev` (pensato per progetti «personal or hobby»); un dominio proprio richiede che la zona DNS sia gestita da Cloudflare | [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) (6/11/2026); [migrazione da Pages](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/) (30/11/2026) |
| Sito solo statico, senza scrivere codice | sì (basta indicare la cartella); cartella «single page app» con `not_found_handling` | [Static assets](https://developers.cloudflare.com/workers/static-assets/) (30/11/2026); [SPA](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) (12/10/2026) |
| R2: spazio | **10 GB-mese** gratuiti | [R2: prezzi](https://developers.cloudflare.com/r2/pricing/) (15/12/2026) |
| R2: operazioni | **1 milione** di classe A e **10 milioni** di classe B (le letture) al mese | R2: prezzi |
| R2: uscita dati (egress) | **gratuita** | R2: prezzi |
| KV: letture / scritture / spazio | 100.000 al giorno / 1.000 al giorno / 1 GB; valore massimo 25 MiB | [KV: limiti](https://developers.cloudflare.com/kv/platform/limits/) (30/10/2026), [KV: prezzi](https://developers.cloudflare.com/kv/platform/pricing/) (24/11/2026) |

**Cose che NON ho potuto verificare** (le pagine lette non lo dicono): se R2 richieda una carta di pagamento anche per il piano gratuito; se Pages sia ancora raccomandato per i nuovi progetti (la guida di migrazione dice che Workers ha «un insieme più ampio di funzioni» e non parla di Pages come deprecato); il costo di un dominio proprio. Vanno chiariti in W0/W3.

**Avvertenza da non dimenticare:** se un giorno si aggiungesse codice davanti ai file (`run_worker_first`) e si superassero le 100.000 richieste al giorno, quei percorsi darebbero errore 429. Per questo la scelta è **nessun codice: solo file statici**.

I termini generali di Cloudflare ([servizi per sviluppatori](https://www.cloudflare.com/service-specific-terms-developer-platform/), 14/12/2026) non vietano di servire immagini; permettono di limitare temporaneamente chi mette «un carico eccessivo sulla rete». Il piano gratuito non dà garanzie di servizio (punto 2.6 del [contratto](https://www.cloudflare.com/terms/)). La clausola sui contenuti non-HTML che si cita a volte per Pages **non compare** in quei testi.

### 2.2 Dimensioni reali (misurate)

Pittogrammi scaricati oggi con `scripts/fetch-arasaac-images.mjs` (13.947 scaricati, 0 errori) e lessico costruito con `cargo run --release -p caa-lexicon-build` (13,5 s):

| Elemento | File | Dimensione | Compressa (gzip) |
| --- | --- | --- | --- |
| Pittogrammi WebP 500 px | **13.947** | **221,2 MB** (media 15,9 KB, mediana 14,8 KB, 95° percentile 29,5 KB, massimo 73,1 KB) | già compressi |
| `morphit/morph_feats.bin` | 1 | 6.517.782 B | 1.458.654 B |
| `morphit/morph.fst` | 1 | 747.826 B | 412.980 B |
| `morphit/lemmas.fst` | 1 | 222.244 B | 151.126 B |
| `arasaac/picto_index.bin` | 1 | 644.061 B | 266.334 B |
| `arasaac/mwe.bin` | 1 | 543.263 B | 199.292 B |
| `treebank/tagger.bin` (da ISDT) | 1 | 780.784 B | 291.865 B |
| File curati `overrides/*.tsv` | 5 | ≈ 30 KB | trascurabile |
| **Lessico, totale** | 11 | **9,46 MB** | **≈ 2,78 MB** |
| Interfaccia (`npm run build`) | ≈ 15 | 672 KB (JS 123 KB compressi, CSS 8 KB, caratteri ≈ 100 KB) | |
| Motore WebAssembly | 1 | 399 KB | 186 KB |
| PDF WebAssembly (si carica solo alla stampa) | 1 | 2,88 MB | 0,93 MB |

Conseguenze:

- **Primo caricamento (senza immagini): circa 3,2 MB compressi** (interfaccia + motore + lessico). Poi tutto resta nella cache del browser.
- **File del sito: circa 14.000 su 20.000 consentiti (70%).** Margine di circa 6.000 file. ARASAAC è cresciuto di 23 pittogrammi in un mese (13.924 nella specifica, novembre 2026; 13.947 oggi): il margine basta per anni. Non si può però raddoppiare i file (per esempio due risoluzioni) senza ripensarci.
- **Il file più grosso (73 KB) è lontano 340 volte dal limite di 25 MiB.**
- Ridurre le immagini non è necessario. Provato su un campione di 349 file: a 300 px (WebP qualità 80) pesano il 64% (≈ 141 MB), a 250 px il 49%, a 200 px il 39%. Ma SPEC.md sceglie 500 px perché serve alla stampa «molto grande» (40 mm): **non lo cambierei**.
- **Una pagina di testo** (100–300 parole) usa di solito poche decine o un centinaio di simboli diversi: **1–2,5 MB** di immagini, una sola volta; le volte dopo sono nella cache del browser.

### 2.3 Le ipotesi a confronto

| Ipotesi | Come funziona | Pro | Contro | Giudizio |
| --- | --- | --- | --- | --- |
| **A. Tutte le immagini come file statici**, caricate **a richiesta** | I 13.947 file stanno nel sito; il browser chiede solo quelli che compaiono nel testo; la cache HTTP li tiene. | Nessun codice, nessun conto da pagare, richieste illimitate e gratuite, cache automatica. Il limite di 20.000 file basta. | Un deploy completo carica 14.000 file (la prima volta; poi solo quelli cambiati, **da verificare**). Le richieste di immagini rivelano quali simboli si usano (5.5). | **Consigliata come base** |
| **B. Immagini in R2** | Un «contenitore» R2 con le immagini, servito da un sito/dominio. | Nessun limite di 20.000 file; 10 GB gratuiti bastano. | Per servirle serve codice (Worker) o dominio; più parti da amministrare; carta di pagamento non verificata. | Solo se i file superassero 20.000 |
| **C. Cache nel browser** (Cache API / IndexedDB) | Un *service worker* tiene ciò che si è già scaricato. | Dopo il primo uso, funziona anche senza rete. | Safari cancella dopo 7 giorni senza uso i dati dei siti non installati; il limite per sito varia (sotto). | **Sì, in aggiunta ad A** |
| **D. PWA completa offline** | Opzione «Scarica tutti i simboli (221 MB)» per usare il sito senza rete. | Vera modalità offline; nessuna richiesta di rete durante l'uso (e quindi nessuna fuga di indizi). | 221 MB sul dispositivo; su iPad/iPhone va installata come app e può non bastare lo spazio. | **Facoltativa**, dopo W6 |

Fatti sul browser (fonti: [MDN: quote e cancellazioni](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria), [WebKit: storage policy](https://webkit.org/?p=14403), [web.dev](https://web.dev/articles/storage-for-the-web)): per Safari recente (macOS 14, iOS 17) il limite è circa il 60% del disco per sito; ma da iOS 13.4/Safari 13.1 c'è un **tetto di 7 giorni senza uso** per tutta la memoria scrivibile dagli script (IndexedDB, Cache API, service worker), che **non vale per le app installate nella schermata Home**. Questa regola ha una conseguenza pesante per i documenti (sezione 3).

---

## 3. Salvataggio dei documenti: nel browser, senza account

**Schema proposto.**

- **Salvataggio automatico in IndexedDB**, come oggi in `Documenti\CAA` ma nel browser: stessa struttura dei dati (il `SavePayload` esistente), stesso comportamento di «salvato / non salvato» di `session.ts`.
- **Esporta / Importa il file `.caa`** (stesso formato di oggi, crate `caa-doc`: ZIP con `manifest.json`, `document.json`, `render.json`, `media/…`). Un documento esportato dal web si apre nel programma desktop e viceversa. `caa-doc` compila già in WebAssembly; in lettura (`read_from`) funziona già su byte; la scrittura è oggi legata a un percorso su disco (scrittura atomica con file temporaneo): serve una piccola funzione pubblica che scriva in un `Vec<u8>` (la parte interna, `write_zip`, è già generica).
- **Niente documenti sul server**, niente account, nessun cookie.

**Cosa si perde rispetto al desktop, e come si rimpiazza:**

| Funzione desktop | Nel web | Rimedio |
| --- | --- | --- |
| Cartella `Documenti\CAA` (i file sono tuoi, li vedi in Esplora risorse) | I documenti stanno nel browser, che può cancellarli (cache pulita, spazio scarso, Safari dopo 7 giorni) | `navigator.storage.persist()` dove disponibile; **avviso fisso «i documenti stanno in questo browser»**; pulsante «Salva su file (.caa)» in evidenza; promemoria di esportare; su Chromium si può proporre il salvataggio diretto su file (**da verificare in W4**) |
| Salvataggio atomico su disco con controllo dell'integrità | IndexedDB è transazionale; l'esportazione `.caa` conserva i controlli di `caa-doc` | stessi test di `caa-doc` |
| Memoria «ricorda per sempre» (`memoria.json`) | Stesse voci in IndexedDB, **legate a quel browser** | Esporta/Importa «Cosa ricordo» in un piccolo file (la funzione esiste come elenco in `side/memory.ts`) |
| Simboli personali / foto (cartella locale, viaggiano dentro il `.caa`) | Immagini in IndexedDB; dentro il `.caa` restano come oggi (`media/<uuid>.webp`) | invariato; avviso su foto di alunni (5.5) |
| Dimensione massima dei documenti | I tetti di `caa-doc` (32 MiB per voce, 128 MiB totali, 2.000 immagini) restano | invariato |
| Più computer | Niente sincronizzazione | si passa dal file `.caa` (chiavetta, e-mail): come la «copia personale» di oggi |

**Rischio numero uno della versione web:** un docente che lavora per settimane solo nel browser e un giorno perde tutto. È un rischio di **perdita di dati**, quindi va trattato come tale (criterio di accettazione di W4: prova di perdita simulata, con ripristino da `.caa`).

---

## 4. Stampa e PDF

### 4.1 Come funziona oggi

- Windows/Linux: CSS `@media print`; il piè di pagina con l'attribuzione ARASAAC è scritto nel **riquadro del margine** (`@bottom-center` in `ui/src/print/print.ts`, `pageRule`). Serve un motore che sappia i riquadri del margine: Chromium ≥ 131 (`footerSupported()` controlla `CSSMarginRule`).
- Mac: WebKit non lo sa fare; per questo esistono `ui/src/print/pdfMac.ts` (misura il foglio e produce un elenco di «cose da disegnare»: immagini, testi, riquadri, poligoni, con le coordinate in px) e **`crates/caa-pdf`** (Rust, `krilla`): `scrivi_pdf(documento, funzione_immagini)`. Il PDF ha il piè su ogni pagina con l'attribuzione (`piede`, ultima riga) e incorpora Atkinson e Lexend; il carattere «di sistema» diventa Atkinson.

### 4.2 Cosa dicono le tabelle di compatibilità dei browser

Da [Can I use: CSS Paged Media](https://caniuse.com/paged-media) e le sue voci per i riquadri del margine (consultate il 18/12/2026; le tabelle non sono perfettamente coerenti fra loro, ma la direzione è chiara):

| Browser | `@page` base | Riquadri del margine (`@bottom-center`…) |
| --- | --- | --- |
| Chrome / Edge | da sempre | sì, **da 131** (verificato per `@bottom-left` e `@bottom-right`) |
| Firefox | piena da 95 | **no** (fino alle versioni più recenti elencate) |
| Safari | da 18.2 | **no** |
| Tablet e telefoni | seguono il motore del sistema (iPad: sempre WebKit; Android: Chrome) | iPad **no** |

**Conclusione:** su Firefox, Safari e iPad **il piè di pagina via CSS non c'è**, e l'attribuzione ARASAAC su ogni pagina è obbligatoria. Quindi nel web il **PDF scritto dal programma deve essere la strada principale per tutti**, e `window.print()` resta solo una comodità su Chromium (dove `footerSupported()` è vero) con avviso chiaro altrove. È la stessa scelta già fatta per il Mac, resa generale.

### 4.3 Il PDF in WebAssembly: provato

Modulo di prova che riceve il documento in JSON e i byte delle immagini: in 83 ms ha scritto un PDF A4 da **177 KB** con 3 pittogrammi, 3 parole e il piè «Prova · pag. 1 / Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), proprietà del Governo d'Aragona, licenza CC BY-NC-SA.» (controllato con `pdftotext` e `pdfinfo`: 1 pagina, 595 × 842 pt). Le immagini le prepara il lato JavaScript (le conosce già dal documento: nel web vengono dalla cache del browser).

**Cosa serve per un PDF affidabile con l'attribuzione su ogni pagina, in ogni browser:**

1. `caa-pdf` compilato in WebAssembly, caricato solo al primo «Stampa/PDF» (0,93 MB compressi).
2. La misura del foglio (`raccogliPagine` in `pdfMac.ts`) funziona con le API standard del DOM; va provata in Firefox, Safari e a larghezze di tablet (il foglio ha la larghezza della carta, 794 px meno i margini: su schermi stretti va mostrato o misurato fuori schermo). Attenzione: il testo deve essere misurato dopo `document.fonts.ready` (già indicato in `PIANO-PDF-MAC.md`).
3. Il file si scarica (o si condivide su iPad con il foglio di condivisione) e si stampa dal visualizzatore del dispositivo. L'attribuzione sta nel PDF, non dipende dal browser.
4. Prove automatiche già esistenti da riusare: `tests/e2e/mac-pdf.spec.ts`, `mac-stampa.spec.ts`. Playwright sa lanciare anche **Firefox e WebKit** (oggi la CI usa solo Chromium): servirebbe aggiungere quei due «progetti» per le sole prove di stampa e del motore.

Limiti da dire all'utente: nessun dialogo di stampa dentro la pagina (come su Mac), carattere di sistema → Atkinson nel PDF.

---

## 5. Licenze e privacy (la parte decisiva)

### 5.1 ARASAAC (testo ufficiale letto il 18/12/2026)

Letto con un browser vero (il sito si disegna con JavaScript e un semplice scaricamento non vede il testo) su [arasaac.org/terms-of-use](https://arasaac.org/terms-of-use):

- Le risorse (pittogrammi, immagini, locuzioni, video) e i materiali basati su di esse «are published under Creative Commons License BY-NC-SA, authorizing their use for non-profit purposes providing the source and the author». «The use of these resources within any product or publication for commercial purposes is excluded».
- «Any work derived from the resources contained in the ARASAAC catalogs […] must be distributed with the same Creative Commons License BY-NC-SA. The author (Sergio Palao), the owner (Gobierno de Aragón), their origin (ARASAAC) and the license […] must be cited.»
- Formula suggerita: *«Pictograms author: Sergio Palao. Origin: ARASAAC (http://www.arasaac.org). License: CC (BY-NC-SA). Owner: Government of Aragon (Spain)»*, oppure la versione lunga («The pictographic symbols used are the property of the Government of Aragón and have been created by Sergio Palao for ARASAAC … that distributes them under Creative Commons License BY-NC-SA»). La nostra `ATTRIBUTION` (`ui/src/print/print.ts`) contiene autore, origine, proprietario e licenza: **è già conforme**.
- Per altri usi: «contact us». Pagina sviluppatori ([arasaac.org/developers](https://arasaac.org/developers)): «The ARASAAC API is only available for non-commercial applications». **La versione web non usa l'API in esecuzione** (l'API è usata solo dagli script di scarico, al momento della costruzione dei dati).
- L'altro sito ARASAAC (Aula Abierta, [termini](https://aulaabierta.arasaac.org/en/terms-of-use)) conferma che la raccolta dei pittogrammi è registrata come **opera collettiva** a nome del Governo d'Aragona.

**Cosa ne segue per un sito pubblico:**

1. Servire i pittogrammi online, gratis, senza pubblicità, con attribuzione: **è nello spirito dei termini** (uso non commerciale, citazione, stessa licenza). Anche la specifica (sezione Deployment) lo prevedeva: «la ridistribuzione non commerciale dei pittogrammi è consentita con l'attribuzione».
2. «Condividi allo stesso modo»: i materiali prodotti con il programma (stampe e PDF) restano **CC BY-NC-SA**: va scritto nell'informativa e nella schermata Informazioni.
3. Un sito che contiene **tutti** i 13.947 pittogrammi diventa di fatto una copia della raccolta. Non è vietato dai termini che ho letto, ma è la cosa più «visibile» del progetto. **Consiglio di scrivere ad ARASAAC** (modulo di contatto) per informarli e chiedere conferma prima del lancio pubblico: non rallenta il lavoro tecnico, ma è una tua decisione (sezione 10).
4. La versione web deve restare **non commerciale**: nessuna pubblicità, nessuna funzione a pagamento, nessuna raccolta di dati da vendere. Cloudflare gratuito non impone niente in contrario.
5. Divergenza da annotare: i nostri documenti (`LICENZE-TERZE-PARTI.txt`, `SPEC.md`, `docs/RISORSE.json`) scrivono «CC BY-NC-SA **4.0**»; il testo ufficiale ARASAAC dice solo «Creative Commons License BY-NC-SA», **senza numero di versione**. Vedi sezione 11.

### 5.2 Morph-it!

CC BY-SA 2.0 **oppure** LGPL, a scelta. Servire `morph.fst`, `lemmas.fst`, `morph_feats.bin` (derivati da Morph-it!) è ridistribuzione sotto la stessa licenza con attribuzione. Va mantenuta la separazione per licenza (non fondere con i file ARASAAC): nel sito restano **file separati con nomi e cartelle distinti**, come in `data/build`.

### 5.3 Treebank: ISDT o MarkIT

- **ISDT** (`tagger.bin`, 781 KB): CC BY-NC-SA 3.0. **Cosa dicono le fonti (controllato il 18/12/2026):**
  - La **pagina di UD** ([universaldependencies.org/treebanks/it_isdt](https://universaldependencies.org/treebanks/it_isdt/index.html), versione UD 2.19) e i metadati del `README.md` del treebank scrivono solo «License: CC BY-NC-SA 3.0». **Lì «research purposes» non compare** (è quello che ricordavi).
  - Il file **`LICENSE.txt` dentro il repository del treebank** (quello che `scripts/fetch-treebank.mjs` scarica, versione r2.17, e che noi copiamo in `docs/licenze/ISDT-LICENSE.txt`) invece contiene la frase «These data are released for research purposes only», subito dopo la dichiarazione CC BY-NC-SA 3.0. In quello stesso file, il testo legale allegato è «Attribution-ShareAlike 3.0» (senza NonCommercial): il file è incoerente con se stesso.
  - Quindi la clausola esiste in un file che distribuiamo con il programma, ma non nella scheda pubblica di UD. Se avevate chiuso la questione leggendo la pagina di UD, la conclusione è ragionevole; resta il fatto che il `LICENSE.txt` che mettiamo in `docs/licenze/` la contiene e chi lo legge la vede. Il programma desktop distribuito alle colleghe e un sito pubblico mostrano lo stesso file.
- **MarkIT** (UD_Italian-MarkIT, versione r2.17): **CC BY 4.0**, nessuna clausola di ricerca, nessuna clausola non commerciale. Contiene circa 1.300 frasi di temi di studenti.

**Misura fatta oggi** (ricostruito il lessico con `tagger.bin` addestrato sul solo `it_markit-ud-train.conllu`, stesso motore, stessi file curati; confronto con `cargo run --release -p caa-eval -- corpus`):

| Misura | ISDT (oggi) | MarkIT |
| --- | --- | --- |
| Correzioni per 100 parole, **sviluppo** (20 testi, 1.945 parole) | **6,9** (134) | **7,5** (146) |
| Correzioni per 100 parole, **prova** (6 testi, 643 parole) | **13,4** (86) | **13,4** (86) |
| Test dorati di tokenizzazione | 48 su 48 | 48 su 48 |
| Strutture (20 casi) | 20 su 20 | 20 su 20 |
| `tagger.bin` | 781 KB | **149 KB** |

Il numero dello sviluppo è «gonfiato» perché i file curati derivano da quei testi (`docs/RAPPORTO-M7.md`): **il numero da citare è quello della prova, uguale**. La peggiore differenza è di 12 correzioni su 1.945 parole sullo sviluppo. **Raccomandazione: usare MarkIT nella versione web** (e valutare lo stesso per il desktop: è una decisione tua, non di questo piano). Nota: anche con MarkIT il sito resta non commerciale per via di ARASAAC; ciò che si evita è la clausola «solo per ricerca». Questa è una misura mia, fatta oggi: le cifre «7,5 contro 6,9» che hai citato coincidono; il `RAPPORTO-M5.md` descrive MarkIT solo come «+0,1 punti sullo sviluppo» (vedi sezione 11).

### 5.4 Obblighi di attribuzione online

La regola di `CLAUDE.md` («ogni risorsa va attribuita ovunque, nello stesso commit») vale anche per il web:

- Schermata **Informazioni** (`ui/src/about.ts`) identica nei contenuti, raggiungibile da un link **sempre visibile** nella pagina (non solo dentro un menu). L'attribuzione ARASAAC breve va anche in un **piè di pagina fisso** del sito.
- `docs/LICENZE-TERZE-PARTI.txt`, `docs/licenze/*`, `docs/RISORSE.json`, `README.md` e `npm run controlla:attribuzioni` (in CI) coprono anche i file serviti dal sito; **i testi delle licenze si pubblicano nel sito** (cartella `/licenze/`). Ogni nuovo elemento del sito (service worker, manifest, icone dell'app installabile, eventuali librerie nuove come il generatore del PDF in WebAssembly, `krilla` e le sue dipendenze) richiede la sua voce e la rigenerazione `node scripts/licenze-dipendenze.mjs`.
- Nel PDF, l'attribuzione ARASAAC su ogni pagina (4.3).

### 5.5 Privacy e GDPR

**Principio:** il testo scritto dagli alunni/docenti non lascia mai il browser. Il motore, il lessico, il PDF sono locali (WebAssembly). Nessun server riceve il testo.

Cosa vede comunque l'infrastruttura (da dire nell'informativa):

| Dato | Chi lo vede | Nota |
| --- | --- | --- |
| Indirizzo IP, browser, orario di ogni richiesta di file | Cloudflare (registri normali del servizio) | Nessun codice nostro, nessun cookie, nessun tracciamento; **non attivare Web Analytics né altro**. |
| **Quali pittogrammi vengono richiesti** (`/img/5579.webp`…) | Cloudflare | **Non è il testo, ma è un indizio**: una sequenza di richieste «mettere, sale, acqua» dallo stesso indirizzo dice qualcosa. Con le immagini caricate a richiesta questo non si evita. |
| Documenti, memoria, foto | Solo il browser dell'utente (IndexedDB) | Mai sul server. |

**Scelta di progetto da fare (sezione 10):** (a) default «a richiesta» + informativa onesta, oppure (b) pacchetto completo scaricato una sola volta (221 MB, opzione D) che dopo il download **non fa più alcuna richiesta di immagini**. Una via di mezzo: richiedere le immagini a gruppi di centinaia (per esempio per «blocchi» di id) dà meno indizi, ma complica la cache e non li elimina.

Altre voci:

- **Informativa breve** (in italiano semplice, nella schermata Informazioni e al primo avvio): cosa resta nel browser; cosa vede il servizio (IP e richieste di file); niente cookie, niente account; i materiali stampati restano CC BY-NC-SA; come cancellare i dati (pulsante «Cancella tutto da questo browser»).
- **Foto di alunni come simboli personali** (SPEC: DPO): oggi c'è un promemoria; nel web resta, e le foto stanno solo nel browser dell'utente e nei `.caa` che lui stesso esporta. Chi condivide un `.caa` con foto lo fa fuori dal sito.
- Titolare del trattamento e riferimenti: **da definire con te e, se serve, con il DPO** (chi pubblica il sito: tu a titolo personale o la scuola?). Non è una questione tecnica.
- Nessuna funzione che invii dati: **le correzioni anonime e la biblioteca restano disattivate** nella prima versione, ed è anche per questo.

---

## 6. Cosa non portare nella prima versione e cosa nascondere

**Fuori dalla prima versione web:** biblioteca nel Drive (`library_*`), simboli della scuola (`shared_*`), correzioni anonime (`corrections_*`), avviso di versione nuova del programma da Drive (`library_version`), cartella `Documenti\CAA`, configurazione del tecnico (`config.json`), nome utente di Windows per riconoscere gli amministratori.

**Dove sta il codice da nascondere o adattare** (numero di righe che citano «Drive» o «biblioteca», contate con `grep` il 18/12/2026):

| File | Riferimenti | Cosa fare |
| --- | --- | --- |
| `ui/src/docs/library.ts` | 35 | Scheda Biblioteca: non si crea (il client web non ha `library`). |
| `ui/src/docs/panel.ts` | 20 | Il pannello Documenti già controlla `opts.library` (righe 136, 147, 194): senza biblioteca resta solo «I miei documenti»; da adattare testi che dicono «cartella», «Documenti\CAA», «Drive». |
| `ui/src/docs/session.ts` | 9 | Salvataggio e apertura: stessi flussi, `docs` diventa IndexedDB; adattare testi. |
| `ui/src/docs/firstrun.ts` | 4 | Primo avvio (nome da mostrare): resta; togliere i riferimenti al Drive. |
| `ui/src/docs/originalbar.ts` | 2 | «Originale aggiornato»: non serve. |
| `ui/src/sidebar.ts`, `toolbar.ts` | 4 + 4 | Pulsanti e dicitura da rivedere. |
| `ui/src/side/memory.ts` | 3 | «Cosa ricordo»: resta, con Esporta/Importa. |
| `ui/src/customDialog.ts`, `print/panel.ts`, `ui/icons.ts` | 1+1+2 | Aggiustare i testi. |
| `ui/src/print/panel.ts` | – | Il testo su Mac («la stampa passa da un PDF») diventa il testo generale. |

Il meccanismo è già quello giusto: **un client senza `library`, `shared`, `corrections` non mostra quelle parti.** Il lavoro vero è riscrivere i *testi* che parlano di Windows, di cartelle e di Drive.

---

## 7. Compatibilità: una base di codice, tre «client»

**Proposta:** un'unica interfaccia (`ui/`), tre implementazioni di `EngineClient`:

1. `tauriClient()` (desktop, invariato);
2. `webClient()` (nuovo: worker WebAssembly, IndexedDB, immagini dal sito);
3. il client finto delle prove (invariato).

La scelta avviene **in fase di costruzione** con un'impostazione di Vite (`vite build --mode web`) più un controllo a runtime (`inTauri()`), così il pacchetto web **non contiene** le funzioni di Tauri (oggi `app.ts` e `print.ts` importano `@tauri-apps/api` in modo statico: vanno isolati in un piccolo modulo «piattaforma» caricato solo nel desktop). Cartelle: `crates/caa-web` (modulo WebAssembly), `crates/caa-bridge` (estratto da `src-tauri/src/bridge.rs`), `web/` (configurazione di deploy, intestazioni, service worker). `src-tauri/` resta com'è.

**Come non rompere le prove esistenti:**

- Playwright oggi (`playwright.config.ts`) avvia `vite` sulla porta 1421 e usa il client finto: **non cambia**. Conto reale con `npx playwright test --list`: **586 prove in 18 file** (583 senza `@perf`, 3 di velocità). *(Nella richiesta si parlava di 478: vedi sezione 11.)*
- Il «foglio congelato» (`tests/e2e/foglio.spec.ts`, impronta dello stile e immagini al pixel) resta intatto finché nessun CSS del foglio cambia. Regola per le milestone web: **vietato toccare `ui/src/css/sheet.css` e le regole di stampa** senza rigenerare i riferimenti di proposito (`CAA_FOGLIO_AGGIORNA=1`), come per M11.
- Nuove prove solo per il web, in una cartella separata (`tests/web/`), con un secondo gruppo di Playwright: per la prima volta si prova l'editor **con il motore vero** (finora il client finto simulava tutto).
- Il motore desktop non cambia: ogni modifica a `caa-engine` resta soggetta alla regola «`caa-eval` prima e dopo». Il web non dovrebbe averne bisogno.
- **Parità fra desktop e web**: una prova automatica confronta, per i 26 testi del corpus, **token per token** l'uscita del motore nativo e quella del modulo WebAssembly (stesso `TokenDto`). È il cancello di W1.

---

## 8. Distribuzione e costi

- **Costo: 0 €** per file statici, richieste, banda, certificato HTTPS, indirizzo `*.workers.dev` (o `*.pages.dev`, da verificare quale offra oggi il flusso consigliato). Un **dominio proprio** (per esempio `editorcaa.it`) ha un costo annuo (non verificato) e richiede la zona DNS su Cloudflare.
- **Build automatica:** un nuovo flusso GitHub Actions `web.yml`, sul modello del job `dati` di `.github/workflows/installer.yml`: scarica i dati con la cache di `data/raw` (la chiave `dati-grezzi-…` esiste già; **evita di riscaricare 14.000 pittogrammi dal server di ARASAAC a ogni pubblicazione**, che sarebbe anche scortese verso ARASAAC), costruisce il lessico, compila WebAssembly, costruisce l'interfaccia, prepara la cartella del sito (nomi dei file con impronta del contenuto, `_headers`) e la pubblica con lo strumento di Cloudflare (`wrangler`) usando un *segreto* del repository. Una pubblicazione di anteprima per ogni ramo e una «di produzione» solo da `main`, a mano (come l'installer: «Run workflow»).
- **Traffico se le colleghe aumentano:** i file statici non hanno limite di richieste né quota giornaliera; non c'è codice, quindi **non si applica il limite di 100.000 richieste al giorno dei Workers**. La banda per file statici non risulta limitata nelle pagine lette. Se ARASAAC non volesse un sito pubblico, si può passare a un sito con accesso protetto senza cambiare il programma (non verificato come, né a che costo).
- **Sicurezza (intestazioni `_headers`, 100 regole al massimo):**
  - `Content-Security-Policy` stretta, proposta: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` (nessun host esterno: nessuna terza parte, niente font da fuori, niente analytics). Oggi la CSP di Tauri è già simile (`tauri.conf.json`); l'unica aggiunta è `'wasm-unsafe-eval'` per WebAssembly.
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` vuota, HSTS dal servizio.
  - Cache: `immutable` per i file con impronta nel nome (`/assets/*`, lessico), `must-revalidate` per `index.html` e per il file della versione.
- **Come si aggiorna il lessico:** nuovo `manifest.json` con `build_id` e versione del lessico (esistono già: i `.caa` scrivono `lexicon_version`, e l'interfaccia ha l'avviso «lessico nuovo, simboli vecchi finché non si decide», M9a); i file del lessico cambiano nome a ogni build; il service worker scarica il nuovo pacchetto in sottofondo e lo attiva alla prossima apertura. Un documento salvato con un lessico vecchio continua a comportarsi come oggi.
- **Prove su più motori:** Chromium nella CI normale, Firefox e WebKit solo per i test di stampa/PDF e motore (sezione 4.3).

---

## 9. Rischi, alternative, raccomandazione e piano

### 9.1 Rischi

| # | Rischio | Gravità | Mitigazione |
| --- | --- | --- | --- |
| R1 | Perdita dei documenti (browser che cancella i dati, soprattutto Safari/iPad) | Alta | Promemoria fisso, esportazione `.caa` in evidenza, `storage.persist()`, installazione come app, prova di ripristino (W4) |
| R2 | ARASAAC non gradisce un sito pubblico con tutta la raccolta | Media | Scrivere prima (W0); accesso protetto come ripiego |
| R3 | ISDT: frase «solo ricerca» nel `LICENSE.txt` del treebank (assente nella scheda UD) | Bassa/media | MarkIT per il web (misurato) |
| R4 | Indizi di privacy dalle richieste di immagini | Media | Informativa, modalità «tutto sul dispositivo» (W6) |
| R5 | PDF diverso fra browser | Media | PDF scritto da `caa-pdf` per tutti; prove su Chromium, Firefox, WebKit; prova a mano su iPad e Android |
| R6 | Si rompe il desktop con il refactoring (`bridge.rs` → `caa-bridge`) | Media | Fare il solo spostamento, con le stesse 11 prove; cancello: 583 prove + foglio congelato + `cargo test` |
| R7 | Tablet lenti per il motore (memoria ≈ 80 MB, tempi non misurati) | Bassa/media | Misura a W5/W8; worker per non bloccare la scrittura |
| R8 | Cloudflare cambia limiti o termini | Bassa | Pagina dei limiti con data (questo documento); il sito è statico e si sposta ovunque (anche GitHub Pages, che però ha altri limiti da verificare) |
| R9 | Interfaccia pensata per schermi da 1024×600 in su: telefoni | Bassa | Fuori perimetro: la prima versione è per PC e tablet |
| R10 | Manutenzione doppia (desktop e web) | Media | Una base di codice, stessi test; il web riusa tutto tranne il client |

### 9.2 Alternative

| Alternativa | Pro | Contro |
| --- | --- | --- |
| **Solo desktop (stato attuale)** | Nessun rischio nuovo | Non raggiunge chi non ha Windows/Mac; installazione da 250 MB |
| **Motore sul server** (Worker o container) | Nessun download di lessico | Il testo lascerebbe il browser (viola il vincolo privacy); i Workers gratuiti hanno 10 ms di CPU e 100.000 richieste/giorno: **non adatto** |
| **R2 per le immagini** | Oltre 20.000 file | Più parti, più complessità, carta non verificata |
| **Pagine solo «lettura/stampa» (senza editor)** | Più semplice | Perde il valore del programma |
| **Un repository separato** | Isolamento totale del desktop | Duplica il codice e le prove; ogni correzione al motore andrebbe fatta due volte (sezione 10) |

### 9.3 Raccomandazione

Procedere con la **versione web statica su Cloudflare, nello stesso repository, a milestone piccole**, partendo da una verifica di fattibilità sulle licenze (W0) e dal motore in WebAssembly con parità dimostrata (W1). Niente codice di produzione prima della tua approvazione. Il desktop resta il prodotto di riferimento; il web è un secondo «client» dello stesso programma.

### 9.4 Piano a milestone (dopo M12)

Ogni milestone si chiude solo quando il criterio è verificato e mostrato, come in `SPEC.md`. **Cancello permanente** per tutte: `cargo fmt/clippy/test` verdi; `npm run build` verde; `npx playwright test` (583 prove) e `foglio.spec.ts` **senza rigenerare i riferimenti**; `npm run controlla:attribuzioni` verde.

| Milestone | Cosa si fa | Criterio di accettazione |
| --- | --- | --- |
| **W0 — Decisioni e permessi** | Risposte alle decisioni della sezione 10; scrivere ad ARASAAC; scegliere nome e indirizzo; stabilire chi è titolare dell'informativa. | Decisioni scritte in questo file (sezione 10 compilata); risposta o scelta consapevole su ARASAAC; nome/indirizzo scelti. Nessun codice. |
| **W1 — Motore nel browser** | Estrarre `bridge.rs` in `caa-bridge`; funzione «motore dai byte» (senza `mmap`); modulo `caa-web` con `wasm-bindgen`; CI `cargo check` per `caa-web`, `caa-doc`, `caa-pdf` su `wasm32`. | **Parità completa**: sui 26 testi del corpus, token, pittogrammi, fiducia e motivi identici fra nativo e WebAssembly; test dorati 48/48 e strutture 20/20 anche via WebAssembly; avvio < 300 ms e 200 parole < 50 ms in Chromium (come i criteri di M2/M4); desktop invariato (583 prove verdi, `bridge.rs` con le stesse 11 prove nel nuovo posto). |
| **W2 — Client web e interfaccia** | `webClient` con worker; `vite --mode web` senza `@tauri-apps`; isolare le chiamate Tauri in `app.ts`/`print.ts`; nascondere biblioteca, scuola, correzioni; riscrivere i testi. | L'editor gira in Chromium con il **motore vero** (frase di prova → simboli corretti); nel pacchetto web non c'è codice Tauri; nuove prove in `tests/web/` verdi; le 583 esistenti e il foglio congelato invariati. |
| **W3 — Dati e pubblicazione di anteprima** | Pacchetto dati per il web (nomi con impronta, `_headers`, MarkIT se deciso); flusso `web.yml` con cache dei dati; pubblicazione su indirizzo di anteprima. | Anteprima online raggiungibile; **file < 20.000**; nessun file > 25 MiB; intestazioni di sicurezza verificate con una prova; primo caricamento ≤ 4 MB compressi; il flusso gira da zero in CI senza riscaricare i pittogrammi se la cache c'è. |
| **W4 — Nessun dato nel browser** *(rivista il 19/12/2026: niente documenti salvati, vedi decisione 9)* | Nessun `IndexedDB`, `localStorage`, cookie; avviso prima di chiudere o ricaricare con testo; «Nuovo testo» e «Cancella tutto»; niente simboli personali/foto; memoria solo di sessione. | **Prova automatica**: dopo una sessione di lavoro completa (scrivere, correggere, esportare in PDF) `localStorage`, `sessionStorage`, `indexedDB.databases()` e i cookie sono vuoti; l'avviso di chiusura compare solo se c'è testo. |
| **W5 — Stampa e PDF** | `caa-pdf` in WebAssembly; `printNow` web: PDF per tutti, `window.print()` solo su Chromium con piè nel margine; adattare `pdfMac.ts` ai browser. | PDF A4 verticale e orizzontale con **attribuzione ARASAAC su ogni pagina** letta con `pdftotext` in Chromium, Firefox e WebKit (Playwright); prova a mano su Safari/Mac, iPad, tablet Android e Edge; tempi misurati su un tablet; stampe di prova mostrate. |
| **W6 — Uso senza rete** *(rivista: immagini a richiesta, niente «Scarica tutto»)* | Service worker (cache dell'interfaccia, del lessico e dei pittogrammi già visti), manifesto «installabile»; aggiornamento della versione in sottofondo. | Dopo un primo caricamento il sito si apre e scrive **senza rete** con i simboli già visti; un aggiornamento di versione non lascia mai una combinazione incoerente (lessico e motore dello stesso `build_id`). |
| **W7 — Licenze, informativa, sicurezza** | Informazioni web, piè fisso, cartella `/licenze/`, informativa, «Cancella tutto»; voci in `RISORSE.json`; rigenerare le licenze delle librerie; CSP stretta. | `npm run controlla:attribuzioni` verde con le nuove voci; revisione del testo dell'informativa da parte tua (e DPO se vuoi); prova che il sito non fa nessuna richiesta a host esterni. |
| **W8 — Prova con le colleghe** | Giro di prova breve sul web (PC, Chromebook, iPad), sul modello di `docs/GIRO-DI-PROVA.md`. | 3–5 colleghe su almeno 3 dispositivi diversi; nessuna perdita di dati; stampa riuscita con attribuzione; difetti trovati corretti o elencati; tua decisione sul lancio pubblico. |

**Dopo:** biblioteca nel web (richiederebbe un servizio di condivisione e quindi dati sul server: non gratuita né semplice), simboli della scuola, aggiornamenti: da decidere separatamente.

---

## 10. Decisioni

Prese dal Prof. Riccardo Ceo il 19 dicembre 2026 (messaggio in sessione); la numerazione è quella della bozza precedente.

| # | Tema | Decisione | Effetto sul piano |
| --- | --- | --- | --- |
| 1 | Repository | **Nessun fork** dallo stesso account (GitHub non lo permette). **Si lavora sul ramo `claude/versione-web-analisi`** nello stesso repository; se fare il merge su `main` si decide più avanti. | Nessuna modifica a `main`; le milestone si accumulano sul ramo. |
| 2 | ARASAAC | **Si parte subito con il lavoro tecnico**; la lettera ad ARASAAC la scrive e la invia l'utente (la bozza è stata tolta dal repository dopo l'ok di ARASAAC). | Il lancio pubblico resta in attesa della risposta o di una scelta consapevole. |
| 3 | Account Cloudflare | **Lo crea l'utente quando serve.** | W3 prepara pacchetto e flusso, ma **non può pubblicare** finché non ci sono account e segreti. |
| 4 | Treebank | **MarkIT per il web** (si prova). Desktop invariato (ISDT). | W3 costruisce il pacchetto web con `tagger.bin` da MarkIT. |
| 5 | Nome e indirizzo | **Indirizzo gratuito** (`*.workers.dev`) per cominciare. | Nessun dominio da gestire. |
| 6 | Immagini | **Caricate a richiesta.** | Niente «Scarica tutto» nella prima versione. |
| 7 | Chi pubblica | Si decide dopo. | Informativa con riferimenti da completare (segnaposto esplicito). |
| 8 | Dispositivi | **PC e tablet**; telefoni no. | Prove su larghezze da tablet. |
| 9 | Documenti | **Niente documenti nel browser**: è un'app «di lavoro immediato»: si scrive, si esporta in PDF o si stampa. | **W4 cambia**: niente salvataggio in IndexedDB né in `localStorage`; avviso prima di chiudere con testo non esportato. Niente simboli personali e niente foto nel web (nessuna memoria dove tenerle). La «memoria» resta solo nella sessione. L'esportazione di file `.caa` non entra nella prima versione. |
| 10 | Accesso | Si decide in seguito. | Il sito nasce pubblico a indirizzo non annunciato. |
| 11 | Perimetro | **Prima versione senza biblioteca, Drive, correzioni anonime**: uno strumento più semplice. | Come da sezione 6. |
| 12 | Modo di lavorare | Le milestone W1–W8 si eseguono **di seguito, senza aspettare l'approvazione di ognuna**; ogni milestone è controllata con le prove automatiche e da un **revisore indipendente (Opus)**. I punti che richiedono l'utente (account Cloudflare, lettera ad ARASAAC, prova con le colleghe) restano a lui. | Il rapporto finale elenca ogni controllo, le revisioni e cosa resta da fare a mano. |

**Aggiornamento (dicembre 2026): ARASAAC ha dato l'ok** (comunicato a voce dall'utente) alla pubblicazione online e al programma desktop, e ha confermato la licenza CC BY-NC-SA 4.0. Restano le condizioni di sempre: non commerciale, nessuna pubblicità, attribuzione su ogni pagina. Rimangono aperti, e saranno ripresi con l'utente: chi pubblica e firma l'informativa; accesso pubblico o riservato; la decisione di fare il merge su `main`; se usare MarkIT anche nel desktop.

---

## 11. Divergenze fra specifica, documenti e codice

Segnalate, non risolte (come richiede `CLAUDE.md`):

1. **Numero delle prove Playwright.** La richiesta parlava di 478. `npx playwright test --list` dà **586 prove in 18 file** (583 senza `@perf`, 3 `@perf`). Non so da dove venga 478 (forse un conteggio vecchio, di una milestone precedente).
2. **Versione della licenza ARASAAC.** `docs/LICENZE-TERZE-PARTI.txt`, `SPEC.md` e `docs/RISORSE.json` scrivono «CC BY-NC-SA 4.0»; il testo ufficiale letto oggi dice solo «Creative Commons License BY-NC-SA», senza numero di versione. **Chiarito:** ARASAAC ha confermato di persona (colloquio dell'utente, dicembre 2026) che la versione è la **4.0**: il «4.0» scritto nel repository è giusto, nessuna correzione. Fonte scritta ufficiale: da ottenere (una riga di conferma via email da citare qui).
3. **MarkIT.** `docs/RAPPORTO-M5.md` dice «+0,1 punti su sviluppo, +0,0 su prova e faceva fallire un caso dorato»; la misura di oggi (stesso motore, stessi file curati) dà sviluppo **6,9 → 7,5** (peggio di 0,6), prova **13,4 → 13,4**, dorati 48/48 e strutture 20/20 (nessun caso fallito). Possibile causa: i file curati sono cambiati dopo M5. La decisione di `SPEC.md` («MarkIT provato e scartato perché non migliora») resta valida come numeri, ma «non migliora» non è «non è accettabile» e la clausola «solo ricerca» cambia il peso.
4. **Regole «nessuna rete» e «versione web fuori dalla v1».** `CLAUDE.md` («Nessuna dipendenza di rete in esecuzione: pittogrammi e lessico sono locali»), la sezione Privacy di `SPEC.md` («nessuna connessione a Internet in esecuzione») e il perimetro (`SPEC.md` riga 68: «Versione web o mobile» fuori dalla v1; `docs/IDEE.md` riga 66, taglia M, «Biblioteca e privacy da ripensare») valgono per il desktop. Il web **per natura scarica dati dal sito** al primo uso. Va dichiarato come eccezione voluta per il solo client web: dopo il primo scaricamento (o con «Scarica tutto») il programma lavora in locale. Questo non è da implementare finché non approvi (`IDEE.md`: «non implementare senza richiesta esplicita»: qui la richiesta è tua).
5. **Dimensioni.** `SPEC.md` riporta 13.924 pittogrammi e 239 MB misurati; oggi i dati scaricati sono 13.947 file e 221,2 MB (la differenza non è stata indagata). L'installer indicato nel `README` è «circa 250 MB» (comprende altro).
6. **Posto di `bridge.rs`.** Il file si dichiara indipendente da Tauri ma sta in `src-tauri`; è l'unico spostamento di codice desktop che il web richiede.
7. **Prove su altri browser.** `CLAUDE.md` e la CI descrivono prove solo su Chromium; il web ne richiede anche su Firefox e WebKit (solo motore e stampa).
8. **`mac-pdf` e `caa-pdf` come strada generale.** `docs/PIANO-PDF-MAC.md` li descrive «solo Mac»; qui diventano la strada normale del web. Non cambia il desktop.

---

## Appendice A — Come ho misurato (ripetibile)

Nessun file di produzione è stato modificato; i prototipi stanno fuori dal repository (nella cartella temporanea di lavoro).

```bash
# Dati (container: serve NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt)
node scripts/fetch-arasaac-keywords.mjs
node scripts/fetch-morphit.mjs
node scripts/fetch-treebank.mjs
node scripts/fetch-arasaac-images.mjs          # 13947 scaricati, 0 errori
cargo run --release -p caa-lexicon-build       # 13,5 s -> data/build

# Compilazione in WebAssembly dei tre pacchetti già puri
rustup target add wasm32-unknown-unknown
cargo check -p caa-engine -p caa-doc -p caa-pdf --target wasm32-unknown-unknown

# Prototipo del motore: una libreria wasm-bindgen (cdylib), opt-level "s", lto, panic "abort"
cargo install wasm-bindgen-cli --locked        # 0.2.130
cargo build --release --target wasm32-unknown-unknown
wasm-bindgen --target nodejs --out-dir pkg target/wasm32-unknown-unknown/release/<nome>.wasm

# MarkIT al posto di ISDT (copia dei dati con il file del treebank sostituito)
cargo run --release -p caa-lexicon-build -- --raw <cartella> --out <uscita>
cargo run --release -p caa-eval -- corpus --lexicon <uscita>
cargo run --release -p caa-eval -- corpus --gruppo prova --lexicon <uscita>
```

Cuore del prototipo del motore (≈ 25 righe; i nomi dei tipi sono quelli di `caa-engine`):

```rust
#[wasm_bindgen]
pub struct Motore { e: Engine<Vec<u8>> }

#[wasm_bindgen]
impl Motore {
    #[wasm_bindgen(constructor)]
    pub fn new(fst: Vec<u8>, lem: Vec<u8>, feats: Vec<u8>, picto: Vec<u8>, mwe: Vec<u8>,
               tagger: Vec<u8>, lemma_picto: &str, blocklist: &str, priors: &str) -> Result<Motore, JsError> {
        let m = MorphLexicon::new(fst, lem, feats)?;           // errori convertiti in JsError
        let p = PictoIndex::new(picto)?;
        let c = Curated::parse(lemma_picto, blocklist).and_then(|c| c.with_priors(priors))?;
        let e = Engine::new(m, p, c).with_mwe(MweIndex::new(mwe)?).with_tagger(Tagger::new(tagger)?);
        Ok(Motore { e })
    }
    pub fn simbolizza(&self, testo: &str) -> String { /* Request { text, prefs, forced: &[], sense_locks, memory } */ }
}
```

Prototipo del PDF: una funzione `scrivi(doc_json, chiavi, offset, blob)` che chiama `caa_pdf::scrivi_pdf(&documento, &|k| immagini.get(&k).cloned())`.

## Appendice B — Fonti e data di consultazione (18 dicembre 2026)

- Cloudflare: [Pages, limiti](https://developers.cloudflare.com/pages/platform/limits/); [Workers, limiti](https://developers.cloudflare.com/workers/platform/limits/); [Static assets: costi e limiti](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/); [Static assets](https://developers.cloudflare.com/workers/static-assets/); [intestazioni](https://developers.cloudflare.com/workers/static-assets/headers/); [single page app](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/); [migrare da Pages](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/); [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/); [R2, prezzi](https://developers.cloudflare.com/r2/pricing/); [KV, limiti](https://developers.cloudflare.com/kv/platform/limits/); [KV, prezzi](https://developers.cloudflare.com/kv/platform/pricing/); [termini per sviluppatori](https://www.cloudflare.com/service-specific-terms-developer-platform/); [contratto](https://www.cloudflare.com/terms/).
- ARASAAC: [termini d'uso](https://arasaac.org/terms-of-use); [sviluppatori](https://arasaac.org/developers); [Aula Abierta, termini](https://aulaabierta.arasaac.org/en/terms-of-use).
- Browser: [Can I use, CSS Paged Media](https://caniuse.com/paged-media); [MDN, quote e cancellazione](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria); [WebKit, Storage Policy](https://webkit.org/?p=14403); [web.dev, storage](https://web.dev/articles/storage-for-the-web).
- Nel repository: `SPEC.md`, `CLAUDE.md`, `README.md`, `docs/PIANO-PDF-MAC.md`, `docs/RAPPORTO-M5.md`, `docs/RAPPORTO-M7.md`, `docs/LICENZE-TERZE-PARTI.txt`, `docs/licenze/ISDT-LICENSE.txt`, `docs/IDEE.md`.
