# Editor CAA in simboli

Programma desktop **gratuito e non commerciale** per docenti: si scrive un testo italiano e sopra ogni parola compare il **pittogramma ARASAAC corretto, già flesso** (plurale, passato, futuro), pronto da stampare. È un'alternativa gratuita a programmi come SymWriter, pensata per preparare materiali di Comunicazione Aumentativa e Alternativa (CAA) per alunni con bisogni comunicativi complessi.

> Stato: **versione di prova per il pilota** (0.1.0). Funziona su Windows 10 e 11. Le milestone M1–M11 sono scritte e provate; il pilota con le colleghe deve ancora partire. Vedi [Stato del progetto](#stato-del-progetto).

## Cosa fa

- **Scrivi come in Word**: i simboli compaiono mentre scrivi. Il motore capisce la grammatica (verbi flessi, articoli, espressioni come «ferro da stiro», «andare a scuola») e sceglie il pittogramma giusto.
- **Correggi in un clic**: un clic sul simbolo apre il pannello laterale con le alternative, la ricerca libera e le scelte «usa per tutto il testo» e «ricorda per sempre». F8 porta alla prossima parola dubbia.
- **Decidi cosa mostrare**: articoli, preposizioni, congiunzioni e «che» si possono mostrare, ridurre, scrivere solo come testo o nascondere (tre preset e una tabella personalizzata). Si possono unire o dividere parole.
- **Simboli tuoi**: importa un'immagine, ritagliala, usala; si può condividere con la scuola.
- **Stampa e PDF**: A4 verticale o orizzontale, simboli da 12 a 40 mm, testo sopra o sotto, bordo, una frase per riga, tutto maiuscolo, caratteri ad alta leggibilità (Atkinson Hyperlegible, Lexend). In fondo a ogni pagina c'è sempre l'attribuzione ARASAAC.
- **Documenti e biblioteca condivisa**: i documenti si salvano da soli in `Documenti\CAA`. La biblioteca dell'istituto sta in una cartella di **Google Drive per computer**: si pubblicano le storie, le colleghe ne fanno una copia da adattare, si vede quando l'originale è stato aggiornato.
- **Senza Internet**: il programma non si collega alla rete. Pittogrammi e lessico sono sul computer; è Google Drive per computer a sincronizzare la biblioteca.
- **Pensato per tutti gli schermi**: da 1024×600 a 3840×2160, con il ridimensionamento di Windows dal 100% al 200%; interfaccia regolabile e navigabile da tastiera.

## Per chi lo usa

1. **Installare**: un solo file, `Editor CAA_<versione>_x64-setup.exe` (circa 250 MB, con tutti i pittogrammi dentro). Non servono permessi di amministratore. Istruzioni: [`docs/INSTALLER.md`](docs/INSTALLER.md).
2. **Primi passi**: al primo avvio il programma chiede il nome. Poi basta scrivere. F1 (o Ctrl+/) mostra le scorciatoie.
3. **Collegare la biblioteca**: [`docs/COLLEGARE-DRIVE.md`](docs/COLLEGARE-DRIVE.md).
4. **Provarlo con le colleghe e segnalare problemi**: [`docs/GIRO-DI-PROVA.md`](docs/GIRO-DI-PROVA.md), [`docs/pilota/`](docs/pilota/).

Windows può mostrare «Windows ha protetto il PC» perché il programma non è firmato: «Ulteriori informazioni → Esegui comunque». Un file copiato dal Drive o da una chiavetta di solito non dà l'avviso.

## Documentazione

| Documento | Cosa c'è |
| --- | --- |
| [`SPEC.md`](SPEC.md) | La specifica completa: fonte di verità del progetto (motore, editor, biblioteca, stampa, piano delle milestone). |
| [`docs/RAPPORTO-M*.md`](docs) | Un rapporto per milestone: cosa è stato fatto, misure, difetti trovati e corretti. |
| [`docs/PIANO-M11.md`](docs/PIANO-M11.md) | Il piano del rifacimento dell'interfaccia. |
| [`docs/VERSIONE-WEB.md`](docs/VERSIONE-WEB.md), [`docs/RAPPORTO-W.md`](docs/RAPPORTO-W.md) | La versione web (sito statico su Cloudflare, motore in WebAssembly, senza biblioteca né dati nel browser): analisi, decisioni, rapporti W1–W8. |
| [`docs/PUBBLICARE-IL-SITO.md`](docs/PUBBLICARE-IL-SITO.md), [`docs/GIRO-DI-PROVA-WEB.md`](docs/GIRO-DI-PROVA-WEB.md) | Come pubblicare il sito e come provarlo sui dispositivi veri. |
| [`docs/GIRO-DI-PROVA.md`](docs/GIRO-DI-PROVA.md) | Le prove a mano su Windows, in ordine di rischio. |
| [`docs/IDEE.md`](docs/IDEE.md) | Idee per le versioni future (non implementate). |
| [`CLAUDE.md`](CLAUDE.md) | Regole di lavoro e comandi (il progetto è sviluppato con Claude Code). |

## Per chi sviluppa

Il nucleo è in **Rust**, l'interfaccia in **TypeScript** (Vite + ProseMirror) dentro la webview di sistema, il tutto impacchettato con **Tauri 2**.

```text
crates/
  caa-engine         il motore (libreria pura: niente I/O né rete; compilabile anche in WebAssembly)
  caa-store          apertura dei file del lessico (mmap)
  caa-lexicon-build  costruzione del lessico da ARASAAC, Morph-it! e treebank
  caa-eval           valutazione: test dorati, metriche sul corpus, confronto con gli annotatori
  caa-doc            il formato dei documenti .caa (ZIP con scrittura atomica)
  caa-lib            la biblioteca nel Drive, simboli della scuola, correzioni anonime
src-tauri/           l'applicazione (comandi Tauri, protocollo picto://)
ui/                  l'interfaccia (editor, pannello laterale, stampa)
scripts/             download dei dati (ARASAAC, Morph-it!, treebank) e strumenti
lexicon/             correzioni curate (TSV) e test dorati
corpus/              testi di valutazione annotati
tests/e2e/           prove automatiche dell'interfaccia (Playwright, Chromium)
docs/                specifiche di dettaglio, rapporti, guide
```

```bash
cargo test                          # test Rust
cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings
npm install && npm run build        # interfaccia
npx playwright test                 # prove dell'interfaccia (anche stampa e PDF veri)
npm run tauri dev                   # app in sviluppo
```

I **dati non stanno in git** (licenze diverse): si scaricano con gli script in `scripts/` e si costruiscono con `cargo run --release -p caa-lexicon-build`. L'installer completo lo costruisce la CI (azione «Installer completo»). Tutti i comandi, comprese le valutazioni del motore, sono in [`CLAUDE.md`](CLAUDE.md).

Regole: ogni modifica al motore va misurata con `caa-eval` prima e dopo; per ogni difetto prima la prova che lo riproduce, poi la correzione; il foglio e la stampa non cambiano senza volerlo (prova del «foglio congelato»).

## Licenze e crediti

Il **codice** è sotto licenza **MIT oppure Apache-2.0** (a scelta): [`LICENSE-MIT`](LICENSE-MIT), [`LICENSE-APACHE`](LICENSE-APACHE).

I **dati** che il programma usa hanno licenze proprie, **non commerciali**, e restano in file separati:

| Cosa | Fonte | Licenza |
| --- | --- | --- |
| Pittogrammi | Sergio Palao per [ARASAAC](https://arasaac.org), proprietà del Governo d'Aragona | CC BY-NC-SA |
| Lessico delle forme | [Morph-it!](http://sslmit.unibo.it/morphit) (Baroni, Zanchetta) | CC BY-SA 2.0 / LGPL |
| Statistiche di disambiguazione | Treebank ISDT di [Universal Dependencies](https://universaldependencies.org/treebanks/it_isdt/) (Bosco, Lenci, Montemagni, Simi; [pagina ISDT](http://medialab.di.unipi.it/wiki/ISDT/)) | CC BY-NC-SA 3.0 |
| Statistiche di disambiguazione (solo versione web) | Treebank MarkIT di [Universal Dependencies](https://universaldependencies.org/treebanks/it_markit/) (Paccosi, Palmero Aprosio, Tonelli) | CC BY 4.0 |
| Caratteri | Atkinson Hyperlegible, Lexend | SIL OFL 1.1 |
| Icone | [Lucide](https://lucide.dev) | ISC |
| Icona del programma | Prof. Riccardo Ceo | MIT OR Apache-2.0 |
| Autore | «Vibecoded» con Claude (Anthropic) da Prof. Riccardo Ceo | — |

Dettagli, citazioni obbligatorie e librerie di terzi: [`docs/LICENZE-TERZE-PARTI.txt`](docs/LICENZE-TERZE-PARTI.txt), [`docs/LICENZE-DIPENDENZE.txt`](docs/LICENZE-DIPENDENZE.txt), [`docs/licenze/`](docs/licenze). **Quindi l'installer completo, con i pittogrammi dentro, si può usare e condividere solo senza scopo di lucro e citando la fonte.** Niente pubblicità, niente funzioni a pagamento. Non usare foto di alunni come simboli senza l'autorizzazione della scuola.

## Stato del progetto

- Milestone **M1–M10 chiuse**, tranne **M9b-2** e **M9c-2** (servono due computer sullo stesso Drive: si provano nel pilota). **M11** (nuova interfaccia) è fatta; resta la prova con una collega che non ha mai visto il programma.
- Prossimo passo: il **pilota** con 3–5 colleghe per due settimane (M12).
- Dopo il pilota: aggiornamenti dal programma, firma di Windows, valutazione di Mac.
