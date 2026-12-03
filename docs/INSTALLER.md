# L'installer completo (pittogrammi e lessico dentro)

Per il pilota (M12) il programma si installa con **un solo file**: `Editor CAA_<versione>_x64-setup.exe` (circa 250 MB). Dentro ci sono il programma, il lessico, i 13.924 pittogrammi ARASAAC, i file delle licenze e l'attribuzione. **Non serve portare cartelle a mano.**

## Per chi installa (le colleghe)
1. Copia l'installer dal Drive (o da una chiavetta) sul computer. Un file copiato dalla cartella di Google Drive per computer, o da una chiavetta, **non dà avvisi** di Windows; scaricato da un browser sì (vedi sotto).
2. Doppio clic sull'installer. **Non servono permessi di amministratore**: si installa solo per l'utente, in `%LOCALAPPDATA%\Editor CAA`, con un collegamento nel menu Start.
3. Se compare «Windows ha protetto il PC»: **Ulteriori informazioni → Esegui comunque**. Se non compare «Esegui comunque», controlla Smart App Control (Sicurezza di Windows → Controllo di app e browser).
4. Apri **Editor CAA** dal menu Start. Al primo avvio chiede il nome. Poi collega la biblioteca (`docs/COLLEGARE-DRIVE.md`).

**Aggiornare**: si esegue il nuovo installer sopra il vecchio; documenti, impostazioni, memoria e simboli personali **non si toccano** (stanno nella cartella `CAA` dentro «Documenti» e in `%APPDATA%\Editor CAA`).

**Disinstallare**: Impostazioni → App → Editor CAA → Disinstalla. Alla fine il programma fa **due domande separate**, con «No» come risposta di partenza:
1. «Vuoi eliminare anche le impostazioni?» (memoria delle scelte, simboli personali, copia della biblioteca, correzioni raccolte: `%APPDATA%\Editor CAA`).
2. «Vuoi eliminare anche i tuoi documenti?» (la cartella `CAA` dentro «Documenti»; è definitivo).
Non chiede e non cancella mai niente quando si **aggiorna** e quando si disinstalla in **modo silenzioso**. Le storie pubblicate nella **biblioteca del Drive** non si toccano mai.

## Per chi prepara l'installer (tu)
L'installer lo costruisce la CI, non il tuo computer: azione **«Installer completo»** (`.github/workflows/installer.yml`).
- **Parte da sola** quando si cambia il file del flusso o `src-tauri/tauri.installer.conf.json`.
- **A mano**: GitHub → Actions → «Installer completo» → **Run workflow**. (Il pulsante compare quando il file sta nel ramo principale `main`.)
- Fa due lavori: (1) scarica ARASAAC, Morph-it! e il treebank ISDT, costruisce il lessico e controlla che ci siano almeno 13.000 pittogrammi; (2) compila l'app per Windows e prepara l'installer con i dati dentro (cartella `dati` accanto al programma).
- **La prima volta ci mette parecchio** (circa 30–60 minuti: scarica 14.000 immagini). I dati grezzi restano in cache: le volte dopo bastano pochi minuti. Per riscaricare tutto cambia il numero «versione_dati» quando lanci l'azione.
- Alla fine nella pagina della corsa, in fondo, ci sono due file: **`editor-caa-installer`** (lo zip con l'installer: è quello da distribuire) e **`dati-caa`** (solo i dati, per le prove).
- Il numero di versione sta in `src-tauri/tauri.conf.json` (e in `package.json`).

## Prove a mano sull'installer (Windows)
| # | Cosa fare | Cosa deve succedere |
| --- | --- | --- |
| 1 | Installa. Apri Editor CAA dal menu Start, scrivi una storia, scegli un simbolo, importa un simbolo personale. | Parte con tutti i pittogrammi, senza cartelle messe a mano. |
| 2 | Esegui di nuovo lo stesso installer (o uno più nuovo) sopra. | Nessuna domanda sull'eliminazione; storia, memoria e simbolo personale ci sono ancora. |
| 3 | Disinstalla; alle due domande rispondi **No**. | Il programma sparisce. `%APPDATA%\Editor CAA` e la cartella `CAA` in «Documenti» ci sono ancora. |
| 4 | Reinstalla. Disinstalla; alla prima domanda **Sì**, alla seconda **No**. | `%APPDATA%\Editor CAA` sparisce; i documenti restano. |
| 5 | Reinstalla, scrivi una storia, disinstalla; a tutte e due **Sì**. | Anche la cartella `CAA` in «Documenti» sparisce. Una cartella o un file tuo fuori da `CAA` non si tocca. |
| 6 | Con «Documenti» spostata in OneDrive (se ce l'hai): salva una storia e controlla dove sta. | Sta nella cartella `CAA` dentro la **«Documenti» che vedi in Esplora file** (anche in OneDrive), non in una cartella nascosta del profilo. |
| 7 | (Facoltativo) Disinstalla da riga di comando in silenzio: `"%LOCALAPPDATA%\Editor CAA\uninstall.exe" /S`. | Niente domande e **niente** documenti o impostazioni cancellati. |

## Decisioni (3 dicembre 2026)
- **Un solo installer**, con i dati dentro. Programma e dati divisi in due installer (programma da 10 MB, dati da 240 MB che si rifanno di rado) sarebbero più comodi per gli aggiornamenti, ma per le colleghe meno pratiche un solo file è più semplice e sicuro.
- **Immagini com'erano**: WebP a 500 px, qualità 80 (circa 17 KB l'una). L'installer pesa circa 226 MB: sono già compresse, non si può ridurre molto senza peggiorare la stampa.
- Ogni aggiornamento, per ora, è l'installer completo. Se un giorno faremo gli aggiornamenti dal programma, la divisione si potrà nascondere (il programma scarica solo la parte cambiata) senza far scegliere nulla all'utente.

## Cose da sapere
- **Licenze.** I pittogrammi sono CC BY-NC-SA (uso non commerciale, con attribuzione): l'installer li contiene con `LICENZE.txt` (anche nella schermata Informazioni e nel piè di pagina di ogni stampa). Il repository è pubblico e gli artifact della CI di un repository pubblico sono scaricabili da chi ha un account GitHub: l'installer completo è quindi di fatto scaricabile pubblicamente. È consentito dalla licenza (non commerciale, con attribuzione), ma se non vuoi che sia pubblico distribuiscilo dal Drive e cancella gli artifact dalla pagina della corsa.
- **Non firmato.** Vedi `docs/GIRO-DI-PROVA.md` («Per il pilota»): finché non c'è una firma di Windows può comparire l'avviso SmartScreen.
- **WebView2.** Il programma usa il motore di Edge (WebView2), già presente su Windows 10 e 11. Se manca, l'installer lo scarica (serve Internet solo in quel momento).
- **MSI per la scuola**: se un giorno il tecnico vorrà installare per tutti i computer, si può produrre anche l'MSI (basta aggiungere `msi` ai formati in `tauri.installer.conf.json`).
