# Prove a mano su Mac

Serve un Mac (meglio due: uno con processore Intel e uno Apple, se la scuola li ha) e il file `.dmg` completo (vedi `docs/INSTALLER-MACOS.md`; non quello della CI di prova «senza dati»). Segui l'installazione e il primo avvio descritti lì. **Il foglio e la stampa non sono stati modificati**: se vedi un simbolo, una parola o un margine strano, annota esattamente cosa.

Prima di cominciare scrivi la **versione di macOS** (menu  → Informazioni su questo Mac) e se il Mac è **Intel o Apple** (stesso posto: «Chip»).

| # | Cosa fare | Cosa deve succedere |
| --- | --- | --- |
| 1 | Apri il `.dmg`, trascina Editor CAA in Applicazioni, poi **clic destro → Apri** (vedi `INSTALLER-MACOS.md`). | L'app si apre dopo l'avviso del primo avvio. La seconda volta si apre con il doppio clic, senza avvisi. Non compare «danneggiata». |
| 2 | Guarda la finestra e la barra dei menu in alto. | Finestra centrata, non più grande dello schermo. In alto il menu «Editor CAA» con **Modifica** (Annulla, Copia, Incolla…). |
| 3 | Primo avvio: scrivi il tuo nome e premi **Continua**. | Foglio vuoto con tre suggerimenti. Nessun messaggio «dati non trovati». |
| 4 | Scrivi: «Metti il sale nell'acqua. I bambini mangiano la mela.» | I pittogrammi compaiono sopra le parole (sale, acqua, mela…), anche quelle accentate o flesse. Vuol dire che lessico e immagini sono stati caricati. |
| 5 | **Altro › Informazioni**. | Compaiono le attribuzioni (ARASAAC, Morph-it!, treebank) e la versione. |
| 6 | Clicca il simbolo di una parola e scegline un altro (anche con i tasti 1–8). | Il pannello laterale si apre, il simbolo cambia. **Esc** richiude. |
| 7 | Prova le scorciatoie con **⌘**: ⌘Z (annulla), ⇧⌘Z o ⌘Y (ripeti), ⌘C, ⌘V, ⌘X, ⌘A (seleziona tutto). | Funzionano nel foglio e anche con il fuoco nel pannello laterale. |
| 8 | Passa il mouse su un pulsante della barra e leggi il suggerimento; apri **Altro › Scorciatoie da tastiera** (o premi F1). | I tasti sono scritti come **⌘ ⇧ ⌥**, non «Ctrl». Annota se qualche testo parla ancora di «Ctrl» (e dove). |
| 9 | Premi **F8** (prossima parola da controllare). Se non succede nulla, prova **fn+F8**. | Funziona, forse con **fn**: annota quale dei due serve. Sul Mac i tasti F spesso fanno altro (luminosità, volume). |
| 10 | Premi **⌘P** (o **Stampa…** in alto e poi **Stampa…** nel pannello). | Si apre la finestra di stampa di macOS con l'anteprima. |
| 11 | Nella finestra di stampa guarda l'anteprima: formato carta, margini, immagini, piè di pagina. | Carta **A4**. Margini regolari, nessun taglio. I **simboli ci sono** (non quadrati vuoti). In fondo a **ogni pagina** c'è l'attribuzione ARASAAC (e il tuo nome se l'hai attivato). Niente barre o pannelli del programma. |
| 12 | In basso a sinistra, **PDF → Salva come PDF**. Salva e apri il file con Anteprima. | Il PDF ha lo stesso aspetto dell'anteprima: A4, simboli presenti, attribuzione su ogni pagina, testo selezionabile. |
| 13 | Prova una storia **lunga** (almeno 3 pagine) e l'orientamento **orizzontale**. | Le pagine si spezzano senza tagliare una riga di simboli a metà; il piè di pagina c'è su tutte. |
| 14 | (Se hai una stampante) stampa davvero una pagina. | Uguale all'anteprima. |
| 15 | Premi **Salva** (o ⌘S) con una storia scritta, poi apri il Finder → **Documenti**. | C'è la cartella **CAA** con la storia dentro. Chiudi il programma, riaprilo e riapri la storia da **Documenti**: è uguale. |
| 16 | **Simboli personali**: importa un'immagine tua per una parola, scrivi la parola. | Compare il tuo simbolo. Chiudi e riapri il programma: c'è ancora. |
| 17 | Collega la biblioteca con Google Drive per computer installato sul Mac (`docs/COLLEGARE-DRIVE.md`, con la cartella `CAA/biblioteca` dentro «Il mio Drive»). In **Documenti › Biblioteca** guarda «Ho trovato queste cartelle». | Il programma **trova da solo** la cartella (sta in `~/Library/CloudStorage/GoogleDrive-…`). Se non la trova ma il percorso scritto a mano funziona, annota il percorso esatto. In alto compare **● Biblioteca**. |
| 18 | Pubblica una storia nella biblioteca; guarda nel Drive. | Compare un file `.caa` nella cartella `biblioteca`. |
| 19 | Apri un documento di **Word** (o Pages), seleziona un paragrafo, copia, incolla nel foglio. | Il testo arriva senza formattazione strana (niente caratteri, colori o righe a capo in più) e i simboli compaiono. |
| 20 | Guarda i **caratteri** dell'interfaccia (menu, pulsanti, titolo) e del foglio. | Leggibili e nitidi, di forma normale per Mac (non un carattere «da macchina da scrivere» o con parti mancanti). Le lettere accentate (à è ì ò ù) sono giuste. Annota se qualcosa ti sembra strano. |
| 21 | Cambia **Altro › Dimensione dell'interfaccia › Molto grande**, chiudi e riapri. | Barre e pannelli più grandi, foglio uguale; la scelta resta. Poi torna a «Normale». |
| 22 | Chiudi la finestra con il pallino rosso, poi riapri dall'icona nel Dock. Prova anche **⌘Q**. | Con ⌘Q il programma si chiude. Con una storia non salvata chiede «Resta nel programma» o «Esci senza salvare», e non si chiude da solo. |
| 23 | Riapri il programma. | Ritrovi nome, impostazioni e ultima scelta come li avevi lasciati; nessuna richiesta del nome. |
| 24 | Guarda in Finder (⇧⌘G): `~/Library/Application Support/Editor CAA`. | La cartella esiste, con le impostazioni e (se fatta la prova 16) `simboli-personali`. Se invece trovi cartelle in `~/.local/share`, annotalo. |

## Se qualcosa non va
- «L'app è danneggiata»: `xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"` (vedi `INSTALLER-MACOS.md`), poi riprova.
- Finestra vuota o bianca all'avvio: aspetta 10 secondi, poi annota e, se puoi, fai una foto dello schermo.

## La stampa: cosa guardare per decidere il passo dopo
La stampa **non è stata cambiata**: il programma usa la finestra di stampa del motore web (WebKit), la stessa idea di Windows. Su Mac WebKit può comportarsi in modo diverso. **Non cambieremo niente finché non vediamo le prove.** Per decidere se serve passare al comando di stampa nativo di Tauri, annota con cura nelle prove 10–14:
1. **⌘P non fa nulla**, oppure il pulsante **Stampa…** non apre la finestra. (Sarebbe il motivo più forte per cambiare.)
2. **Immagini mancanti** o ancora in caricamento nell'anteprima/PDF (quadrati vuoti, simboli che compaiono solo dopo qualche secondo).
3. **Piè di pagina** (attribuzione ARASAAC) assente, tagliato, o solo sulla prima pagina.
4. **Formato carta** diverso da A4 (Letter) o orientamento orizzontale ignorato.
5. **Margini** diversi da quelli visti in anteprima sul foglio, o contenuto tagliato a destra/in basso.
6. **Salto pagina**: una riga di simboli spezzata a metà, pagine vuote in più.
7. Colori e **riquadri** (bordo attorno a simbolo e parola) diversi da quelli mostrati a schermo.
8. La finestra di stampa si apre ma **si blocca** o **si chiude da sola**, oppure il programma smette di rispondere dopo la stampa.
9. Il PDF ha **testo non selezionabile** o è fatto di una sola immagine (pesante).

Se tutto va bene: «stampa Mac ok». Altrimenti riportami il numero dell'elenco (1–9), la versione di macOS, Intel o Apple, e una foto o il PDF.

## Come mi riporti il risultato
- Se tutto va bene: "Mac ok" (con versione di macOS e tipo di processore).
- Altrimenti: il numero della prova, il Mac e cosa hai visto; se puoi, una foto dello schermo.
