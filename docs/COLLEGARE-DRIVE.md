# Collegare Google Drive al programma (Windows)

Il programma **non parla con Google**: usa **Google Drive per computer**, che fa comparire il tuo Drive come una cartella di Windows (per esempio `G:\Il mio Drive\`). Per il programma la biblioteca è una normale cartella, quindi non servono password né Internet dentro il programma.

## Una sola volta: preparare il Drive (circa 10 minuti)

1. **Installa Google Drive per computer** dentro Windows (se usi Windows su Mac, installalo nella parte Windows, non sul Mac): <https://www.google.com/drive/download/> → «Scarica Drive per computer». Accedi con l'**account Google che userete tutti** (o con il tuo, per la prova).
   - Su un Mac con processore Apple (M1, M2…) Windows gira in versione per ARM: Drive per computer e `caa-app.exe` funzionano lo stesso (Windows emula i programmi normali), solo un po' più lenti.
2. Nelle impostazioni di Drive per computer (icona nella barra accanto all'orologio → ingranaggio → Preferenze → Google Drive) scegli **«Mirror dei file»** se vuoi che le storie restino anche senza connessione, oppure «Streaming» (la scelta di partenza, risparmia spazio). Per le prove tieni quella che preferisci, ma **annotala**: mi serve per i tempi di sincronizzazione.
3. Apri **Esplora file**: compare una nuova unità, di solito `G:`, con dentro la cartella **«Il mio Drive»** (o **«My Drive»**, se Windows è in inglese). Se l'account ha dei Drive condivisi compare anche **«Drive condivisi»** (o «Shared drives»).
4. Dentro **«Il mio Drive»** crea una cartella chiamata esattamente **`CAA`**. (Se usate un Drive condiviso della scuola: crea `CAA` dentro il Drive condiviso.)
5. Dentro `CAA` crea una cartella chiamata esattamente **`biblioteca`** (minuscolo, senza accento). Le altre cartelle (`archivio`, `simboli`, `correzioni`, `aggiornamenti`) le crea il programma.

Il percorso finale è quindi, per esempio: `G:\Il mio Drive\CAA\biblioteca`.

## Nel programma: collegare la biblioteca

6. Apri **Editor CAA**. Al primo avvio scrivi il tuo nome (è il nome che comparirà come autore).
7. In alto clicca **Documenti** e poi la scheda **Biblioteca**.
8. Due casi:
   - **Il programma ha trovato la cartella da solo**: compare «Collegata al Drive» e l'elenco (vuoto all'inizio). In alto compare **● Biblioteca**. Fatto.
   - **Compare «non è ancora collegata»**: guarda l'elenco «Ho trovato queste cartelle». Se c'è la tua, clicca **Usa questa**. Se non c'è, scrivi il percorso nel campo e clicca **Usa questo percorso**: scrivi la cartella `CAA` (non `biblioteca`), per esempio `G:\Il mio Drive\CAA`.
9. Solo se la cartella `CAA` **esiste ma è vuota** (hai saltato il punto 5): scrivi il suo percorso e premi **Crea la biblioteca qui**. Crea tutte le sottocartelle. Si fa **una volta sola**, da una persona sola.
10. Controlla: in alto, vicino al nome del documento, deve comparire **● Biblioteca** (verde). Se compare «○ Biblioteca non raggiungibile» (arancione), Google Drive per computer non è aperto o non è ancora sincronizzato.

## Provare che funziona

11. Scrivi una storia breve. Nella sua riga di **Documenti** apri il menu **⋯** e scegli **Pubblica…**; compila titolo e materia e conferma.
12. Apri la cartella `G:\Il mio Drive\CAA\biblioteca` con Esplora file: c'è un nuovo file `.caa`. Sul sito di Google Drive lo vedi dopo pochi secondi o minuti (**annota quanto ci mette**).

## Per la parte «due computer» del giro di prova (parte C)

Hai bisogno di due «computer» che vedano la stessa cartella `CAA` del Drive. Se hai un solo Windows (per esempio la macchina virtuale sul Mac):
- Crea un **secondo utente Windows** (Impostazioni → Account → Altri utenti → Aggiungi account → senza account Microsoft, utente locale).
- Cambia utente (menu Start → il tuo nome → l'altro utente) e, dentro l'altro utente, **installa Google Drive per computer e accedi con lo stesso account**, poi scarica/decomprimi di nuovo `caa-app.exe` e la cartella `dati` (ogni utente ha i suoi file e le sue impostazioni).
- Per il programma sono due computer diversi: documenti, impostazioni e simboli sono separati, la biblioteca nel Drive è la stessa.
- Metti **nomi da mostrare diversi** nei due utenti; per la prova «omonimi» (C7) mettine uno uguale.

## Se qualcosa non va
| Cosa vedi | Cosa fare |
| --- | --- |
| Non trova la cartella da solo | Controlla che Drive per computer sia aperto e che nella cartella ci sia proprio `CAA\biblioteca`; poi scrivi il percorso a mano. |
| «Drive non raggiungibile» | Apri Drive per computer (icona accanto all'orologio) e aspetta che finisca di sincronizzare; poi **Documenti → Biblioteca → Aggiorna**. |
| Un documento appena pubblicato non compare sull'altro computer | È normale attendere: Drive sincronizza con ritardo (secondi o minuti). Premi **Aggiorna**. In modalità «Streaming» il file può arrivare solo quando lo apri. |
| «ancora in sincronizzazione» | Il file è arrivato a metà: aspetta e premi **Aggiorna**. |
| Il percorso con le lettere cambia (G: oppure H:) | Non è un problema: il programma ricorda la cartella; se cambia lettera, usa **Cambia cartella**. |
