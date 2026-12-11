# Prove a mano su Mac

Serve un Mac (meglio due: uno con processore Intel e uno Apple, se la scuola li ha) e il file `.dmg` completo (vedi `docs/INSTALLER-MACOS.md`; non quello della CI di prova «senza dati»). Segui l'installazione e il primo avvio descritti lì. Su Mac la stampa è diversa da Windows (comando di stampa nativo, attribuzione ARASAAC in un piè di tabella ripetuto su ogni pagina): se vedi un simbolo, una parola o un margine strano, annota esattamente cosa.

Prima di cominciare scrivi la **versione di macOS** (menu  → Informazioni su questo Mac) e se il Mac è **Intel o Apple** (stesso posto: «Chip»).

| # | Cosa fare | Cosa deve succedere |
| --- | --- | --- |
| 1 | Apri il `.dmg`, trascina Editor CAA in Applicazioni, poi superi l'avviso del primo avvio: su **macOS 15 o più recente Impostazioni di Sistema → Privacy e sicurezza → Apri comunque**, su macOS 14 o precedenti **clic destro → Apri** (vedi `INSTALLER-MACOS.md`). Annota quale dei due hai dovuto usare e se i nomi dei pulsanti erano diversi. | L'app si apre dopo l'avviso del primo avvio. La seconda volta si apre con il doppio clic, senza avvisi. Non compare «danneggiata». |
| 2 | Guarda la finestra e la barra dei menu in alto. | Finestra centrata, non più grande dello schermo. In alto i menu **Editor CAA**, **Modifica** (Taglia, Copia, Incolla, Seleziona tutto) e **Finestra**, in italiano. Annulla e Ripeti non sono nel menu: si usano con ⌘Z e con i pulsanti della barra. |
| 3 | Primo avvio: scrivi il tuo nome e premi **Continua**. | Foglio vuoto con tre suggerimenti. Nessun messaggio «dati non trovati». |
| 4 | Scrivi: «Metti il sale nell'acqua. I bambini mangiano la mela.» | I pittogrammi compaiono sopra le parole (sale, acqua, mela…), anche quelle accentate o flesse. Vuol dire che lessico e immagini sono stati caricati. |
| 5 | **Altro › Informazioni**. | Compaiono le attribuzioni (ARASAAC, Morph-it!, treebank) e la versione. |
| 6 | Clicca il simbolo di una parola e scegline un altro (anche con i tasti 1–8). | Il pannello laterale si apre, il simbolo cambia. **Esc** richiude. |
| 7 | Prova le scorciatoie con **⌘**: ⌘Z (annulla), ⇧⌘Z o ⌘Y (ripeti), ⌘C, ⌘V, ⌘X, ⌘A (seleziona tutto). | Funzionano nel foglio e anche con il fuoco nel pannello laterale. |
| 8 | Passa il mouse su un pulsante della barra e leggi il suggerimento; apri **Altro › Scorciatoie da tastiera** (o premi F1). | I tasti sono scritti come **⌘ ⇧ ⌥**, non «Ctrl». Annota se qualche testo parla ancora di «Ctrl» (e dove). |
| 9 | Premi **F8** (prossima parola da controllare). Se non succede nulla, prova **fn+F8**. | Funziona, forse con **fn**: annota quale dei due serve. Sul Mac i tasti F spesso fanno altro (luminosità, volume). |
| 10 | Premi **⌘P** (o **Stampa…** in alto e poi **Stampa…** nel pannello). | Dopo un attimo si apre **Anteprima** con un PDF del foglio (non la finestra di stampa del sistema). Se compare un messaggio di errore o non si apre niente, annotalo. |
| 11 | In Anteprima guarda il PDF: formato, margini, pittogrammi, piè di pagina. | Pagina **A4**, margini come nel programma. I **pittogrammi ci sono** (non quadrati vuoti), con le parole sotto (o sopra, se hai scelto «testo sopra»), il bordo se l'hai attivato, il segno di plurale/passato/futuro dove serve. In fondo a **ogni pagina**, una volta sola, c'è l'attribuzione ARASAAC (e titolo, nome e «pag. N di M» se li hai attivati). Gli a capo sono quelli che vedi nel programma. Il testo è **selezionabile**. |
| 12 | In Anteprima: **File → Esporta come PDF…** (o **Salva**). Guarda il nome del file proposto. | Il nome viene dal **titolo** del documento (senza titolo: «Editor CAA»). Il file salvato è uguale a quello visto. |
| 13 | Prova una storia **lunga** (almeno 3 pagine). Poi scegli **Orizzontale** nella scheda Pagina del programma e premi di nuovo **Stampa…**. | Le pagine si spezzano senza tagliare una riga di simboli a metà e senza ripetere righe; l'attribuzione c'è su tutte, in fondo; **nessuna pagina bianca** in più (a meno di righe vuote che hai scritto tu). In orizzontale il PDF è orizzontale. |
| 14 | In Anteprima premi **⌘P** e stampa davvero una pagina (se hai una stampante). Scegli **dimensione reale** (non «adatta»). | Uguale al PDF. |
| 15 | Premi **Salva** (o ⌘S) con una storia scritta, poi apri il Finder → **Documenti**. Se macOS chiede il permesso di accedere ai file, premi **Consenti** (e annota che è comparso). | C'è la cartella **CAA** con la storia dentro. Chiudi il programma, riaprilo e riapri la storia da **Documenti**: è uguale. |
| 16 | **Simboli personali**: importa un'immagine tua per una parola, scrivi la parola. | Compare il tuo simbolo. Chiudi e riapri il programma: c'è ancora. |
| 17 | Collega la biblioteca con Google Drive per computer installato sul Mac (`docs/COLLEGARE-DRIVE.md`, con la cartella `CAA/biblioteca` dentro «Il mio Drive»). In **Documenti › Biblioteca** guarda «Ho trovato queste cartelle». | Se macOS chiede il permesso per la cartella del Drive, premi **Consenti**. Il programma **trova da solo** la cartella (sta in `~/Library/CloudStorage/GoogleDrive-…`). Se non la trova ma il percorso scritto a mano funziona, annota il percorso esatto. In alto compare **● Biblioteca**. |
| 18 | Pubblica una storia nella biblioteca; guarda nel Drive. | Compare un file `.caa` nella cartella `biblioteca`. |
| 19 | Apri un documento di **Word** (o Pages), seleziona un paragrafo, copia, incolla nel foglio. | Il testo arriva senza formattazione strana (niente caratteri, colori o righe a capo in più) e i simboli compaiono. |
| 20 | Guarda i **caratteri** dell'interfaccia (menu, pulsanti, titolo) e del foglio. | Leggibili e nitidi, di forma normale per Mac (non un carattere «da macchina da scrivere» o con parti mancanti). Le lettere accentate (à è ì ò ù) sono giuste. Annota se qualcosa ti sembra strano. |
| 21 | Cambia **Altro › Dimensione dell'interfaccia › Molto grande**, chiudi e riapri. | Barre e pannelli più grandi, foglio uguale; la scelta resta. Poi torna a «Normale». |
| 22 | Chiudi la finestra con il pallino rosso, poi riapri dall'icona nel Dock. Prova anche **⌘Q** e **Editor CAA › Esci**. | Con ⌘Q o con «Esci» il programma si chiude passando dalla chiusura normale. Con una storia non salvata (scrivi e premi ⌘Q **subito**, entro 3 secondi) chiede cosa fare, o salva da solo: non si perde il testo. Annota anche cosa succede con **Esci dal Dock** (tasto destro sull'icona): di proposito non è coperto. |
| 23 | Riapri il programma. | Ritrovi nome, impostazioni e ultima scelta come li avevi lasciati; nessuna richiesta del nome. |
| 24 | Guarda in Finder (⇧⌘G): `~/Library/Application Support/Editor CAA`. | La cartella esiste, con le impostazioni e (se fatta la prova 16) `simboli-personali`. Se invece trovi cartelle in `~/.local/share`, annotalo. |

## Se qualcosa non va
- «L'app è danneggiata»: `xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"` (vedi `INSTALLER-MACOS.md`), poi riprova.
- Finestra vuota o bianca all'avvio: aspetta 10 secondi, poi annota e, se puoi, fai una foto dello schermo.

## La stampa: cosa guardare per decidere il passo dopo
Su Mac `window.print()` non apre niente. «Stampa…» e ⌘P **misurano il foglio, scrivono un PDF** (libreria `caa-pdf`, caratteri Atkinson Hyperlegible o Lexend incorporati) in una cartella temporanea e lo **aprono in Anteprima**; da lì stampi o salvi. Così il piè di pagina, i margini e le pagine non dipendono dal motore di stampa del Mac (WebKit non ripete il piè e perde altezza sulle pagine). Se il PDF non riesce, il programma ripiega sulla stampa nativa di prima (le pagine le fa lui): è il ripiego, non la strada normale. Annota con cura nelle prove 10–14:
1. **⌘P non fa nulla**, oppure Anteprima non si apre, oppure si aprono **due** PDF, oppure compare un errore.
2. **Pittogrammi mancanti** o quadrati vuoti (soprattutto quelli **personali**: devono comparire anche loro, senza stirarsi).
3. **Attribuzione ARASAAC** assente, tagliata, **solo sull'ultima pagina**, sovrapposta all'ultima riga di simboli, o ripetuta due volte nella stessa pagina.
4. **Differenze dal foglio a schermo**: a capo diversi, parole sfalsate rispetto al simbolo, testo sopra/sotto sbagliato, maiuscolo non rispettato, bordo mancante o troppo spesso/sottile, segni di plurale/passato/futuro fuori posto (sono approssimati: dimmi se sono illeggibili).
5. **Carattere**: nel PDF il carattere «Normale» diventa Atkinson Hyperlegible (quello «di sistema» non si può incorporare). Annota se ti pare diverso da Lexend/Atkinson scelti, o se mancano lettere (accenti, apostrofi).
6. **Salto pagina**: una riga di simboli spezzata a metà, pagine vuote in più (senza righe vuote scritte da te).
7. Il programma **smette di rispondere** mentre prepara il PDF (con storie molto lunghe), oppure il PDF è molto **pesante** (decine di MB).
8. Il PDF appare ma Anteprima mostra la **pagina vuota**, o le immagini compaiono solo dopo qualche secondo.

Se tutto va bene: «stampa Mac ok». Altrimenti riportami il numero dell'elenco (1–8), la versione di macOS, Intel o Apple, e una foto o il PDF.

**Cosa non si stampa** (come su Windows): il segnaposto tratteggiato delle parole senza pittogramma, la sottolineatura ondulata delle parole da controllare, l'evidenziazione della parola corrente.

## Come mi riporti il risultato
- Se tutto va bene: "Mac ok" (con versione di macOS e tipo di processore).
- Altrimenti: il numero della prova, il Mac e cosa hai visto; se puoi, una foto dello schermo.
