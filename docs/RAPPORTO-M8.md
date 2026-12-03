# Rapporto M8a — Motore collegato all'editor

## Cosa è stato fatto
- Comandi Tauri `engine_info` e `symbolize` (limiti: 1000 paragrafi / 2 MB), protocollo `picto://localhost/<id>` per le immagini locali, ricerca dei dati in `CAA_DATA`, `dati/` accanto al programma, `data/build/`.
- Editor: simboli veri dal motore con cache per paragrafo, ricostruzione solo dei paragrafi toccati, risposte vecchie innocue, ripetizione con attesa crescente in caso di errore, segnaposto tratteggiato, sottolineatura ondulata arancione per le parole dubbie, contatori in barra di stato.
- Politica parole funzionali (Completo/Essenziale), quattro grandezze (Ctrl+1–4), segni ◀ ▶ + per passato, futuro, plurale.
- "Nuovo" e "Testo di esempio" chiedono conferma se c'è testo.

## Bug trovati nelle prove e corretti
- Dopo "Testo di esempio" tornavano le forme finte: `replaceDoc` perdeva il client del motore. Corretto, con prova automatica.
- Il segnaposto su "fatto" ("Ho fatto colazione") era un limite del pacchetto di prova: mancava l'immagine 4625. Pacchetto rigenerato (1.600 immagini).

## Esito delle prove a mano (Windows)
Tutte le prove di `docs/PROVE-M8a.md` superate. I segni ◀ ▶ + sono accettati dall'utente.

## Limiti noti
- "che" esclamativo nascosto in Essenziale.
- Nessun segnaposto per i nomi propri.
- Seconda passata di Viterbi non implementata.
- Gli errori di senso del pittogramma dominano (circa 83% sulle parole piene), con calibrazione debole della confidenza.

## Prossimi passi
M8b editor (menu alternative, "Cerca…", scelte come marcature con annulla/ripeti, Tab/F8 alla parola dubbia, "usa per tutto il testo"), poi M8c.

---

# Rapporto M8b — Correggere un simbolo

## Cosa è stato fatto
- **Motore (solo aggiunte)**: `PictoIndex::search` e `Engine::search_pictos` ("Cerca…": chiave esatta, poi per inizio di parola, poi lemma), `alternatives_of_token`. Metriche invariate: test dorati 48/48, strutture 20/20, corpus sviluppo 6,9 e prova 13,4 correzioni per 100 parole.
- **Ponte Tauri**: `symbolize` riceve per ogni paragrafo le scelte del docente e per il documento i blocchi di senso; nuovi comandi `alternatives` e `search_pictos`; `TokenDto` porta `lemma`, `cat`, `teacher`, `why`. Tetti su scelte e blocchi.
- **Editor**: mark `pick` (parola, pittogramma, blocco, lemma, categoria) che segue il testo e rientra in annulla/ripeti; cache per paragrafo con chiave testo + scelte + blocchi di senso; "Solo testo" (la parola perde lo spazio del simbolo) e "Nessun simbolo" (spazio vuoto, senza segnaposto).
- **Barra laterale fissa** (scelta dell'utente al posto del menu a comparsa): si riempie con clic sul simbolo, Alt+↓, F8 o clic sul contatore; parola evidenziata, foglio che scorre fino a lei; ricerca in cima; 1–8 scelgono solo con il fuoco nella barra; la spunta "usa per tutto il testo" resta com'è.
- **Impostazione "Contorna simbolo e parola"** (card per ogni coppia, ricordata sul computer); pulsanti Annulla e Ripeti.

## Bug trovati nelle prove a mano e corretti (con prova automatica)
- Annulla/ripeti di una scelta non ridisegnava il paragrafo (i mark non hanno mappa di passo).
- La barra si svuotava passando da una parola all'altra e F8 ripetuto si fermava.
- La spunta "usa per tutto il testo" tornava attiva a ogni scelta.
- Il blocco di senso non sostituiva le scelte singole fatte prima sulle parole uguali.

## Esito delle prove a mano (Windows)
Tutte le prove di `docs/PROVE-M8b.md` superate dopo le correzioni sopra ("M8b ok"). Il Ctrl+Y non funzionava all'inizio e non è stato riprodotto in Chromium: aggiunti Ctrl-y esplicito, Ctrl+Maiusc+Z e i pulsanti Annulla/Ripeti.

## Revisione indipendente (Opus) e correzioni
Sei difetti confermati, cinque riprodotti con una prova prima della correzione:
- **Alta**: la barra teneva le posizioni vecchie; scrivendo prima della parola mostrata la scelta finiva su testo sbagliato. Ora la posizione si legge al momento della scelta.
- **Copia e incolla** perdeva le scelte (il mark non aveva `parseDOM`): ora le scelte seguono il testo copiato o spostato.
- **Ricerca**: le alternative arrivate mentre si cercava andavano perse; il ritardo della ricerca vecchia rovinava la parola nuova; Invio poteva scegliere il risultato della ricerca precedente.
- **Ricerca per prefissi corti** saltava parole comuni ("ca" non trovava "casa"): il taglio a 500 chiavi era alfabetico, prima dell'ordine per lunghezza.
- **Motore**: il blocco di senso non toglieva la sottolineatura di dubbio; "Nessun simbolo" rendeva visibile un articolo nascosto in "Essenziale". Metriche invariate (dorati 48/48, strutture 20/20, corpus 6,9 e 13,4).

Rimandati o accettati:
- **Blocco di senso legato a una parola** (divergenza da `SPEC.md`, dove `sense_locks` è un dato del documento): se si cancella la parola su cui si è fatta la scelta "per tutto il testo", le altre tornano automatiche. Si risolve con il formato del documento di M9 (`sense_locks` nel manifest).
- Una lettera scritta davanti a una parola scelta e poi cancellata fa perdere la scelta (annulla la rimette): l'allineamento dei mark alle parole intere è quello che evita i simboli separati dalla parola (M3).
- Il costo della chiave di cache cresce con paragrafi per lunghezza della firma: oggi trascurabile (0,3 ms a battuta), da memorizzare per nodo se i documenti diventano molto lunghi.
- **Ctrl+Y** non riprodotto né spiegato dal codice: restano le ipotesi "il tasto non arriva alla pagina in WebView2" o "il fuoco non era nell'editor". Restano Ctrl+Maiusc+Z e i pulsanti; se torna a dare problemi si aggiunge un registro dei tasti nella build Windows.

## Decisioni
- Il blocco di senso porta la parola a confidenza 1 (il docente ha deciso il senso): non resta "da controllare".
- "Nessun simbolo" e "Solo testo" valgono per la sola parola scelta (la spunta si applica solo ai pittogrammi veri).
- La correzione vale nel documento aperto; la memoria fra documenti arriva con M9.
- "Tab fuori dal testo" per la parola dubbia non c'è: F8 e clic sul contatore.

## Limiti noti
- Una parola nascosta dalla politica (articoli in "Essenziale") non ha menu.
- Dopo un cambio di politica la barra può restare ferma finché non si sceglie un'altra parola.
- L'impostazione delle card non è ancora in una finestra delle impostazioni, né nella stampa (M10).

---

# Rapporto M8c — Politica personalizzata, unisci e dividi, simboli personali

**Stato**: scritto e provato con prove automatiche; **M8a, M8b e M8c sono chiusi il 3 dicembre 2026**: prove a mano su Windows fatte (M8c-1, -2, -3 con il giro di prova, parte A; la prima prova dei simboli personali ha trovato un difetto, già corretto). Il rapporto si completa con l'esito delle prove e con la revisione indipendente.

## M8c-1 — Politica «Personalizzato»
- Motore: `FunctionRule` (simbolo, ridotto, solo testo, nascosto) e `PolicyTable` per cinque categorie (articoli, clitici non riflessivi, «che», preposizioni, congiunzioni); «Completo» ed «Essenziale» sono due tabelle e i risultati non cambiano (prove di equivalenza su sei frasi). Scelte senza senso (preposizioni nascoste, simbolo ridotto fuori dagli articoli) riportate alla più vicina.
- Editor: opzione «Personalizzato» con tabella che vale subito, aperta da sola solo la prima volta, poi «Modifica…».
- Una scelta del docente su una parola nascosta dalla politica la mostra (pittogramma o solo testo); i membri di un gruppo restano nascosti.

## M8c-2 — Unisci e dividi
- Motore: `ForcedPick::MERGE` e `::SPLIT`. Unione: la prima parola porta il simbolo della frase intera (se ARASAAC lo ha), le altre si nascondono; unioni impossibili (punteggiatura, una parola, gruppo che esce dall'intervallo) non fanno niente. Divisione: le espressioni che toccano l'intervallo non si formano. Alternative della testa di un gruppo: prima i simboli della frase.
- Editor: mark `group` (merge/split, con `parseDOM`), Unisci (Ctrl+Maiusc+U), Dividi/Riunisci (Ctrl+Maiusc+D), pulsanti in barra, barra laterale con la frase intera, parola nascosta di un gruppo → testa, messaggio quando non si può unire. Scrivere dentro un'unione la scioglie.

## M8c-3 — Simboli personali
- Importazione e ritaglio nella pagina (scelta del file, spostamento e ingrandimento, quadrato → WebP 500 px); nota sulle foto di studenti (DPO); niente va in rete.
- Salvataggio locale (`%APPDATA%\Editor CAA\simboli-personali`, `CAA_CUSTOM` per cambiarla): file `<uuid>.webp` più `index.json`, scritture atomiche, indice rovinato messo da parte e non sovrascritto, tetti su dimensione e numero.
- Id numerici da 2^31 in su (mai in conflitto con ARASAAC, sotto i valori di unisci/dividi); il motore li tratta come pittogrammi; servono tramite `picto://`. Il mark `pick` porta l'`uuid` (che con M9 viaggerà nel documento).
- Barra laterale: «Simbolo personale…», «I miei simboli» (riuso con un clic), il simbolo personale con l'etichetta della parola è la prima alternativa, la ricerca li trova per etichetta.
- Non c'è ancora: cancellare un simbolo salvato, raccolta della scuola, memoria fra documenti (M9).

## Revisione indipendente (Opus) e correzioni
Dieci osservazioni; otto corrette con una prova prima della correzione:
- Un blocco di senso sul lemma della prima parola sostituiva il simbolo di un gruppo (unione o espressione): ora le teste di gruppo non lo subiscono (c'era già prima, pesava di più con M8c).
- Un simbolo personale scelto dalla griglia o dalla ricerca perdeva l'`uuid`: ora lo porta sempre.
- «Unisci» cancellava in silenzio un «per tutto il testo»: ora lo dice. «Dividi» e «Riunisci» tolgono le scelte fatte sul gruppo (altrimenti la prima parola teneva il simbolo della frase).
- «Unisci» dentro una divisione già fatta accorciava la divisione e perdeva tutto: ora si rifiuta con un messaggio («Riunisci» prima).
- I valori speciali di unisci/dividi non possono più arrivare come pittogramma di un blocco di senso (né da un HTML incollato).
- Due copie dell'app aperte insieme: salvataggi che si pestavano; ora l'indice si rilegge prima di assegnare un id, i file temporanei hanno il numero del processo, e un indice perso non fa riusare gli id (il contatore parte dal numero di file).
- «Unisci» su una parola sola con l'apostrofo («dell'acqua») non è più possibile; un numero che apre un gruppo senza simbolo mostra il segnaposto.

Accettati come limiti noti:
- Se il motore rifiuta un'unione (per esempio «la scuola» dentro l'espressione «scuola media»), il segno resta e la barra offre «Dividi» senza spiegare.
- Dopo Riunisci/Dividi la barra può svuotarsi o la vecchia evidenziazione restare un attimo: solo estetico.
- Su Linux/macOS WebKit di solito non codifica WebP dal canvas (l'importazione fallirebbe) e Ctrl+Maiusc+U può essere preso da IBus: fuori dall'ambito v1 (solo Windows).

## Metriche del motore
Invariate in tutto M8c: dorati 48/48, strutture 20/20, corpus sviluppo 6,9 e prova 13,4 correzioni per 100 parole.
