# Editor CAA su Mac (il .dmg)

Il programma per Mac è un file **`Editor-CAA_<versione>_macos-universal.dmg`** (circa 250 MB). Va bene sia sui Mac con processore Intel sia su quelli Apple (M1, M2…), con **macOS 11 (Big Sur) o più recente**. Dentro ci sono programma, lessico e pittogrammi: non serve portare cartelle a mano.

Stato: **in prova**. Non è nella specifica della versione 1 (vedi `docs/PIANO-MACOS.md`); le prove vere su un Mac sono in `docs/PROVE-MACOS.md`.

## Per chi installa
1. Copia il `.dmg` sul Mac (dal Drive o da una chiavetta). Doppio clic: si apre una finestra.
2. Trascina **Editor CAA** sulla cartella **Applicazioni**.
3. **Primo avvio (il programma non è firmato da Apple).** Compare l'avviso «Apple non è in grado di verificare che Editor CAA non contenga malware…». Si supera **una volta sola**:
   - **macOS 15 (Sequoia) e più recenti**: il clic destro → Apri **non basta più**. Premi **Fine** nell'avviso, poi apri **Impostazioni di Sistema → Privacy e sicurezza**, scorri in basso fino a «Editor CAA è stato bloccato» e premi **Apri comunque** (password o Touch ID, poi **Apri**).
   - **macOS 14 e precedenti**: in Applicazioni, **clic destro** (o Ctrl + clic) su **Editor CAA** → **Apri** → nella finestra di avviso premi **Apri**.
   Dopo basta il doppio clic.
   - Se compare «**L'app è danneggiata e non può essere aperta**» (succede soprattutto con il file scaricato da un browser), apri **Terminale** e scrivi:
     `xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"`
     poi riprova. Il file copiato da una chiavetta o dal Drive per computer di solito non dà l'avviso.
4. **Permessi di macOS.** La prima volta che salvi una storia (cartella «Documenti») e quando cerchi la biblioteca (cartella di Google Drive), macOS può chiedere «Editor CAA vorrebbe accedere ai file…»: premi **Consenti**. Se rispondi «Non consentire», il salvataggio automatico non riesce («Non salvato: riprovo…») e la biblioteca non si trova; per rimediare apri **Impostazioni di Sistema → Privacy e sicurezza → Cartelle e file** (o **Accesso completo al disco**) e accendi Editor CAA. Con la firma «ad hoc» il permesso può essere richiesto di nuovo dopo un aggiornamento dell'app.
5. Al primo avvio chiede il nome. Poi collega la biblioteca (`docs/COLLEGARE-DRIVE.md`; su Mac la cartella del Drive sta in `~/Library/CloudStorage/GoogleDrive-<account>/Il mio Drive`).

**Aggiornare**: trascina la nuova app in Applicazioni e scegli «Sostituisci». Documenti, impostazioni, memoria e simboli personali non si toccano (stanno fuori dall'app, vedi sotto).

**Chiudere**: ⌘Q (o **Editor CAA › Esci**) e il pallino rosso passano dalla chiusura del programma: se c'è una storia non salvata, chiede cosa fare. **Esci dal Dock** e lo spegnimento del Mac chiudono il programma senza chiedere: il salvataggio automatico copre gli ultimi 3 secondi, quindi prima di spegnere usa ⌘Q.

**Disinstallare**: trascina Editor CAA dalla cartella Applicazioni nel Cestino. Non c'è un programma di disinstallazione: impostazioni e documenti restano dove sono (sotto). Per toglierli, cancella a mano le cartelle indicate qui sotto (compresi `~/Library/WebKit/it.sraffa.caa-editor` e `~/Library/Caches/it.sraffa.caa-editor`, dove il programma tiene la dimensione dell'interfaccia); **i documenti nella cartella `CAA` dentro «Documenti» sono tuoi: cancellali solo se sei sicura**. Le storie nella biblioteca del Drive non si toccano mai.

## Dove stanno le cose
| Cosa | Dove (Mac) |
| --- | --- |
| Il programma, il lessico, i pittogrammi | `/Applications/Editor CAA.app` (dati in `Contents/Resources/dati`) |
| Impostazioni, memoria delle scelte, copia della biblioteca, correzioni raccolte | `~/Library/Application Support/Editor CAA` |
| Simboli personali | `~/Library/Application Support/Editor CAA/simboli-personali` |
| Documenti | cartella `CAA` dentro «Documenti» (`~/Documents/CAA`) |
| Config del tecnico (per tutti i Mac della scuola) | `/Library/Application Support/CAA/config.json` (la variabile `CAA_CONFIG`, se c'è, ha sempre la precedenza) |
| Dimensione dell'interfaccia (preferenza del motore web) | `~/Library/WebKit/it.sraffa.caa-editor` e `~/Library/Caches/it.sraffa.caa-editor` |

`~` è la cartella personale dell'utente. In Finder: menu **Vai → Vai alla cartella…** (⇧⌘G) e incolla il percorso; la cartella «Library» personale è nascosta, quindi serve questo modo.

(Percorsi previsti dal piano: se la prova a mano mostra che il programma usa altre cartelle, correggi questa tabella.)

## Installazione per tutti i Mac della scuola (per il tecnico)
- Copia **Editor CAA.app** in `/Applications` di ogni Mac (a mano, con Apple Remote Desktop o con lo strumento di gestione che la scuola usa). L'app non scrive mai dentro se stessa: ogni utente ha le sue impostazioni in `~/Library/Application Support/Editor CAA`.
- Per togliere l'avviso del primo avvio su molti Mac, dopo la copia: `sudo xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"`.
- Per impostazioni comuni (per esempio la cartella della biblioteca), crea `/Library/Application Support/CAA/config.json` (stesso formato di quello di Windows, vedi `docs/COLLEGARE-DRIVE.md`, ma con valori da Mac: `library_path` è un percorso Mac, per esempio `/Users/<utente>/Library/CloudStorage/GoogleDrive-<account>/Drive condivisi/<nome>/CAA`, e `admins` contiene i **nomi utente brevi** del Mac, quelli di `whoami`). Serve la password di amministratore.
- Firmare e «notarizzare» l'app con un account Apple Developer (99 euro l'anno) eliminerebbe ogni avviso; per ora non è previsto (progetto non commerciale, nessun costo).

## Per chi prepara il .dmg (tu)
Il `.dmg` lo costruisce la CI, non il tuo computer:
- **«Installer completo»** (`.github/workflows/installer.yml`): dopo il lavoro dei dati (lo stesso del Windows) parte «Installer — macOS», su un Mac di GitHub (`macos-latest`). Compila l'app **universal** (Intel + Apple Silicon) con `src-tauri/tauri.mac-bundle.conf.json`, controlla che il file pesi almeno 150 MB e lo pubblica come artifact **`editor-caa-installer-macos`**. La bozza di release su GitHub nasce **appena è pronto il Windows**, senza aspettare il Mac (i Mac di GitHub possono essere in coda); il lavoro «Release — allega il .dmg per Mac» lo carica dopo, con il suo SHA-256, e aggiorna la riga «Per Mac» della nota.
- Se il lavoro Mac fallisce, **la bozza resta con il solo Windows** e la nota dice che manca il `.dmg`. Il lavoro Mac ha `continue-on-error`, quindi l'esecuzione risulta verde anche in quel caso: **guarda la nota della bozza**, non il colore.
- **«CI»** (`.github/workflows/ci.yml`), lavoro «macOS»: a ogni modifica prova `cargo test`, compila l'app universal e produce un `.dmg` **senza dati** (artifact `editor-caa-macos`): serve solo a vedere che l'app si compili per Mac; per provare davvero usa il `.dmg` completo. Non è obbligatorio per gli altri lavori.
- Il numero di versione è lo stesso del Windows (`src-tauri/tauri.conf.json`).

Costruire sul proprio Mac (facoltativo; servono Rust, Node, gli strumenti da riga di comando di Xcode e la cartella `data/build` già costruita):
```bash
rustup target add x86_64-apple-darwin aarch64-apple-darwin
npm install
npx tauri build --target universal-apple-darwin --config src-tauri/tauri.mac-bundle.conf.json
# il file è in target/universal-apple-darwin/release/bundle/dmg/
```

## Cose da sapere
- **Firma ad hoc.** La configurazione chiede una firma «ad hoc» (`signingIdentity: "-"`), senza account Apple: serve perché i Mac con processore Apple rifiutano del tutto programmi senza alcuna firma. Non toglie l'avviso del primo avvio.
- **Licenze.** Come per Windows: pittogrammi CC BY-NC-SA, `LICENZE.txt` dentro l'app, attribuzione nella schermata Informazioni e nel piè di pagina di ogni stampa. Il `.dmg` della release è scaricabile da chiunque abbia accesso al repository: vedi la nota in `docs/INSTALLER.md`.
- **Motore web.** Il programma usa WebKit, già dentro macOS: non serve installare altro.
- **Stampa.** Su Mac «Stampa…» usa il comando di stampa nativo di Tauri (`window.print()` in WebKit non apre niente). WebKit non sa scrivere il piè di pagina nel margine e non ripete niente su ogni pagina (bug WebKit 17205, aperto dal 2008): quando premi «Stampa…» il programma **fa lui le pagine** (`ui/src/print/pagineMac.ts`): misura le righe di simboli, le distribuisce in pagine di altezza fissa e mette in fondo a ognuna il piè con l'attribuzione ARASAAC (e titolo, nome e numero di pagina, se attivati). Le righe non si spezzano e gli a capo sono quelli dello schermo. Il piè sta un po' sopra il bordo della pagina (il motore del Mac dà a ogni pagina meno altezza di quella attesa, e il programma tiene un margine di sicurezza). Nella finestra di stampa scegli tu **A4** e l'**orientamento** (il dialogo di sistema può non seguire le impostazioni del programma: vedi le prove 11–13 di `docs/PROVE-MACOS.md`).
