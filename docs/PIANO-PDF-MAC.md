# Piano: PDF scritto dal programma per la stampa su Mac (strada A)

Fuori dalla specifica v1, come tutto il porting Mac. Sostituisce l'impaginazione JS di `pagineMac.ts` (che dipende da WebKit,
non verificabile qui). Windows e Linux non cambiano: restano `window.print()` e il foglio identico al pixel.

## Idea
Il foglio a schermo ha già la larghezza della stampa (794 px meno i margini), quindi gli a capo sono quelli giusti. **Non si rifà
l'impaginazione: si misurano le posizioni nel foglio e si disegnano in un PDF.**

1. **Interfaccia (TS)**, solo su Mac e solo quando si stampa: dal foglio si ricava un elenco di «cose da disegnare» in px:
   immagini (id del pittogramma, x, y, lato), testi (stringa, x, y della linea di base, corpo, grassetto), riquadri (bordo del
   simbolo, tondini dei segni di plurale/passato/futuro). Le righe si distribuiscono in pagine con `distribuisci` (già testata).
2. **Comando Rust `stampa_pdf`**: riceve pagine + opzioni (orientamento, margini, piè di pagina, carattere), scrive il PDF
   in una cartella temporanea e lo apre con Anteprima (`open`). Da Anteprima: ⌘P o «Salva come PDF».
3. **Piè di pagina** su ogni pagina: titolo · autore · «pag. N», e sempre l'attribuzione ARASAAC (obbligatoria).
4. Se qualcosa fallisce: ripiego sul percorso attuale (`stampa_nativa`), senza perdere la stampa.

## Librerie (licenze compatibili, non commerciale)
- `krilla` 0.8 (MIT/Apache-2.0): scrive il PDF, incorpora i caratteri, disegna immagini e tracciati. Da verificare subito:
  legge WebP direttamente; altrimenti `image` (MIT/Apache) per decodificare.
- Caratteri: già nel programma (`@fontsource`: Atkinson Hyperlegible e Lexend, 400 e 700, latin + latin-ext). Servono TTF/OTF:
  si convertono una volta da WOFF e si mettono in `src-tauri/fonts/` (licenza OFL, aggiungere al file delle licenze).
  La scelta «carattere di sistema» (Segoe UI) su Mac nel PDF diventa Atkinson: da dire nel pannello di stampa.

## Cosa resta fuori (come oggi in stampa)
Segnaposto tratteggiato, sottolineatura ondulata «da controllare», evidenziazione della parola corrente: non si stampano.

## Fasi (ognuna con test; prima il test, poi la correzione)
1. **Modulo `crates/caa-pdf`** (libreria pura: nessuna rete, nessuna interfaccia; `caa-engine` intoccato). Ingresso: struttura
   dati (JSON) con pagine ed elementi; uscita: byte del PDF. Test: PDF valido, N pagine, A4 verticale/orizzontale, accenti
   (è, à, ù, ’), piè su ogni pagina con l'attribuzione.
2. **Controllo visivo qui su Linux**: PDF → immagine (poppler, se c'è; altrimenti pdf.js/Chromium di Playwright) per vedere
   pagine, piè, immagini, bordo, segni; confronto con lo schermo del foglio. È il punto che rende la strada verificabile.
3. **Comando Tauri `stampa_pdf`** (`src-tauri`): risolve gli id in immagini (`resolve_image` esiste già), chiama il modulo,
   scrive e apre. Solo `#[cfg(target_os = "macos")]` per l'apertura; il resto compila ovunque (testabile).
4. **Raccolta dal foglio (TS)** `ui/src/print/pdfMac.ts`: misura e produce la struttura; test Playwright che confrontano posizioni
   e numero di pagine con il foglio (stessa simulazione Mac già usata in `mac-stampa.spec.ts`).
5. **Collegamento in `printNow`** e pulizia: tolgo `pagineMac.ts` e le regole `.pp-*` / `p-mac` di `sheet.css` solo a prova
   riuscita sul Mac (altrimenti restano come ripiego). Aggiorno il testo del pannello di stampa su Mac (oggi dice che il numero
   di pagina non si stampa: è superato).
6. **CI**: i test nuovi in `cargo test` e Playwright; il PDF di prova come artifact per guardarlo. `docs/PROVE-MACOS.md`
   aggiornato; nuova build `.dmg` (workflow «Installer completo») per la tua prova.

## Criteri di accettazione
- `cargo fmt/clippy/test` e `npm run build` verdi; `foglio.spec.ts` verde **senza** rigenerare i riferimenti.
- PDF di prova (testo lungo, 3 pagine, verticale e orizzontale, con e senza bordo, testo sopra, maiuscolo): lo mostro come immagini.
- Su ogni pagina: attribuzione ARASAAC; con le opzioni attive anche titolo, autore, «pag. N».
- Prova a mano sul tuo Mac con il `.dmg` nuovo (la fai tu): PDF che si apre in Anteprima, si stampa, si salva.

## Rischi e limiti noti
- Le decorazioni disegnate dal CSS vanno ridisegnate (poche: bordo, segni, riduzione degli articoli).
- Nessun dialogo di stampa dentro l'app: si stampa da Anteprima.
- Carattere di sistema non incorporabile (vedi sopra).
- La misura dal foglio dipende dai caratteri caricati: va fatta con `document.fonts.ready`.
