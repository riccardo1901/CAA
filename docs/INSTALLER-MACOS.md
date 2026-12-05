# Editor CAA su Mac (il .dmg)

Il programma per Mac è un file **`Editor-CAA_<versione>_macos-universal.dmg`** (circa 250 MB). Va bene sia sui Mac con processore Intel sia su quelli Apple (M1, M2…), con **macOS 11 (Big Sur) o più recente**. Dentro ci sono programma, lessico e pittogrammi: non serve portare cartelle a mano.

Stato: **in prova**. Non è nella specifica della versione 1 (vedi `docs/PIANO-MACOS.md`); le prove vere su un Mac sono in `docs/PROVE-MACOS.md`.

## Per chi installa
1. Copia il `.dmg` sul Mac (dal Drive o da una chiavetta). Doppio clic: si apre una finestra.
2. Trascina **Editor CAA** sulla cartella **Applicazioni**.
3. **Primo avvio (il programma non è firmato da Apple).** Apri Applicazioni, **clic destro** (o Ctrl + clic) su **Editor CAA** → **Apri** → nella finestra di avviso premi **Apri**. Si fa **una volta sola**: dopo basta il doppio clic.
   - Su macOS 15 (Sequoia) e più recenti il clic destro può non bastare: premi **Fine** nell'avviso, poi apri **Impostazioni di Sistema → Privacy e sicurezza**, scorri in basso fino a «Editor CAA è stato bloccato» e premi **Apri comunque**.
   - Se compare «**L'app è danneggiata e non può essere aperta**» (succede soprattutto con il file scaricato da un browser), apri **Terminale** e scrivi:
     `xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"`
     poi riprova. Il file copiato da una chiavetta o dal Drive per computer di solito non dà l'avviso.
4. Al primo avvio chiede il nome. Poi collega la biblioteca (`docs/COLLEGARE-DRIVE.md`; su Mac la cartella del Drive sta in `~/Library/CloudStorage/GoogleDrive-<account>/Il mio Drive`).

**Aggiornare**: trascina la nuova app in Applicazioni e scegli «Sostituisci». Documenti, impostazioni, memoria e simboli personali non si toccano (stanno fuori dall'app, vedi sotto).

**Disinstallare**: trascina Editor CAA dalla cartella Applicazioni nel Cestino. Non c'è un programma di disinstallazione: impostazioni e documenti restano dove sono (sotto). Per toglierli, cancella a mano le cartelle indicate qui sotto; **i documenti nella cartella `CAA` dentro «Documenti» sono tuoi: cancellali solo se sei sicura**. Le storie nella biblioteca del Drive non si toccano mai.

## Dove stanno le cose
| Cosa | Dove (Mac) |
| --- | --- |
| Il programma, il lessico, i pittogrammi | `/Applications/Editor CAA.app` (dati in `Contents/Resources/dati`) |
| Impostazioni, memoria delle scelte, copia della biblioteca, correzioni raccolte | `~/Library/Application Support/Editor CAA` |
| Simboli personali | `~/Library/Application Support/Editor CAA/simboli-personali` |
| Documenti | cartella `CAA` dentro «Documenti» (`~/Documents/CAA`) |
| Config del tecnico (per tutti i Mac della scuola) | `/Library/Application Support/CAA/config.json` (la variabile `CAA_CONFIG`, se c'è, ha sempre la precedenza) |

`~` è la cartella personale dell'utente. In Finder: menu **Vai → Vai alla cartella…** (⇧⌘G) e incolla il percorso; la cartella «Library» personale è nascosta, quindi serve questo modo.

(Percorsi previsti dal piano: se la prova a mano mostra che il programma usa altre cartelle, correggi questa tabella.)

## Installazione per tutti i Mac della scuola (per il tecnico)
- Copia **Editor CAA.app** in `/Applications` di ogni Mac (a mano, con Apple Remote Desktop o con lo strumento di gestione che la scuola usa). L'app non scrive mai dentro se stessa: ogni utente ha le sue impostazioni in `~/Library/Application Support/Editor CAA`.
- Per togliere l'avviso del primo avvio su molti Mac, dopo la copia: `sudo xattr -dr com.apple.quarantine "/Applications/Editor CAA.app"`.
- Per impostazioni comuni (per esempio la cartella della biblioteca), crea `/Library/Application Support/CAA/config.json` (stesso formato di quello di Windows, vedi `docs/COLLEGARE-DRIVE.md`). Serve la password di amministratore.
- Firmare e «notarizzare» l'app con un account Apple Developer (99 euro l'anno) eliminerebbe ogni avviso; per ora non è previsto (progetto non commerciale, nessun costo).

## Per chi prepara il .dmg (tu)
Il `.dmg` lo costruisce la CI, non il tuo computer:
- **«Installer completo»** (`.github/workflows/installer.yml`): dopo il lavoro dei dati (lo stesso del Windows) parte «Installer — macOS», su un Mac di GitHub (`macos-latest`). Compila l'app **universal** (Intel + Apple Silicon) con `src-tauri/tauri.mac-bundle.conf.json`, controlla che il file pesi almeno 150 MB e lo pubblica come artifact **`editor-caa-installer-macos`**. La bozza di release su GitHub lo allega accanto all'installer Windows (con il suo SHA-256).
- Se il lavoro Mac fallisce, **la bozza esce lo stesso, solo con il Windows**, e la nota lo dice.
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
