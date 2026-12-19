# Pubblicare la versione web su Cloudflare (guida per Prof. Ceo)

Cosa serve **da te** perché il sito vada online. Il resto (costruzione, controlli, caricamento) lo fa il flusso automatico «Sito web (Cloudflare)» di GitHub Actions (`.github/workflows/web.yml`). **Nessun passo di questa guida si può fare da qui:** richiedono il tuo account.

> I nomi dei menu di Cloudflare e di GitHub possono cambiare: se una voce non si trova, cerca quella più simile. Le parti segnate con ⚠ non le ho potute verificare perché non c'è ancora un account Cloudflare.

## 0. Prima di tutto: cosa NON fare finché non è pronto

- Non annunciare l'indirizzo e non accendere «pubblico» (indicizzazione) finché: (1) non hai la risposta di ARASAAC o una scelta consapevole; (2) l'informativa `web/informativa.html` non ha più i segnaposto «DA COMPLETARE» (chi pubblica, contatti). Lo script rifiuta comunque `--pubblico` se i segnaposto ci sono.
- Il sito nasce **non indicizzabile** (intestazione `X-Robots-Tag: noindex`): chi non conosce l'indirizzo non lo trova.

## 1. Creare l'account Cloudflare gratuito

1. Vai su <https://dash.cloudflare.com/sign-up> e crea un account (e-mail e password). Il piano è **gratuito**.
2. ⚠ Non serve aggiungere un dominio. Non attivare R2 né altri prodotti: il sito usa solo **Workers con file statici**.
3. Nella pagina dell'account, in **Workers & Pages**, la prima volta Cloudflare chiede di scegliere un **sottodominio `workers.dev`** (per esempio `scuola-rossi`): sarà l'indirizzo `https://editor-caa.scuola-rossi.workers.dev`. Il nome `editor-caa` è in `web/wrangler.jsonc` (campo `name`): se è già preso, cambialo lì.
4. Annota l'**Account ID** (in Workers & Pages, a destra, o nell'indirizzo della dashboard).

## 2. Creare il «gettone» (API token) con permessi minimi

1. In Cloudflare: **My Profile → API Tokens → Create Token**.
2. ⚠ Scegli il modello **«Edit Cloudflare Workers»** (o crea un token personalizzato con il solo permesso *Workers Scripts: Edit* sul tuo account). Non dare permessi di più.
3. Copia il gettone: **si vede una volta sola**. Non incollarlo in chat, e-mail o file.

## 3. Metterlo in GitHub come segreto

1. Nel repository su GitHub: **Settings → Secrets and variables → Actions → New repository secret**.
2. Crea due segreti: `CLOUDFLARE_API_TOKEN` (il gettone) e `CLOUDFLARE_ACCOUNT_ID` (l'Account ID).
3. I segreti li usano solo due passi del flusso, e solo quando premi «Run workflow» con «pubblica» acceso (non a ogni modifica).

## 4. La prima pubblicazione

1. In GitHub: **Actions → «Sito web (Cloudflare)» → Run workflow**, scegli il ramo, accendi **«Pubblica il sito su Cloudflare»**, lascia **spento** «Consenti l'indicizzazione».
2. Il flusso scarica i dati (la prima volta ~20 minuti: i 14.000 pittogrammi; poi usa la copia in cache), costruisce, controlla, e pubblica.
3. ⚠ **Guarda l'ultimo passo, «Controllo del sito pubblicato»**: verifica che il sito abbia davvero la CSP e `noindex`, e che `/_headers` non sia scaricabile. Se è rosso, il sito è già online senza quelle protezioni: **toglilo subito** (Cloudflare → Workers & Pages → `editor-caa` → Settings → Delete) e scrivi qui. È la verifica che non ho potuto fare io.
4. L'indirizzo compare nei messaggi del flusso. Aprilo e fai il «giro di prova» (`docs/GIRO-DI-PROVA-WEB.md`).

## 5. Quando vorrai renderlo pubblico

1. Risposta (o scelta) su ARASAAC, informativa completata (chi pubblica, contatti: il DPO se serve).
2. Rilancia il flusso con **«Consenti l'indicizzazione»** acceso: toglie `noindex`.
3. Decidere l'accesso (pubblico o riservato) è ancora aperto: vedi `docs/VERSIONE-WEB.md`, sezione 10.

## Costi e limiti

Gratuito: file statici illimitati nelle richieste, 20.000 file e 25 MiB per file (il sito ne usa ~14.000 e il più grosso è 3,7 MB). Il controllo dei limiti lo fa lo script a ogni pubblicazione. Un dominio proprio (non necessario) avrebbe un costo annuo.
