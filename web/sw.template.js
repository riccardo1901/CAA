// Service worker della versione web: dopo il primo caricamento il programma si apre e funziona anche senza rete.
// Il file vero (`sw.js`) lo scrive scripts/web-pacchetto.mjs da questo modello: mette la versione e l'elenco dei file di base.
//
// Che cosa tiene (e che cosa no):
//  - i file del PROGRAMMA (pagina, script, caratteri, motore, lessico): sono gli stessi per tutti, hanno l'impronta nel nome;
//  - i pittogrammi già visti (immagini ARASAAC, per numero).
//  Non tiene MAI testi, documenti o altro che l'utente scriva: quelli non passano da qui (nessuna richiesta li contiene).
//
// Aggiornamento: ogni nuova versione ha un `VERSIONE` diverso → il browser installa il nuovo service worker, che prepara la sua
// cache e RESTA IN ATTESA finché le schede aperte con la versione vecchia non si chiudono (niente `skipWaiting`): una scheda
// vecchia, che carica pezzi solo quando servono (per esempio il modulo del PDF), continua a trovarli nella sua cache anche se il
// sito ne ha già pubblicati di nuovi. Quando il nuovo service worker si attiva toglie le cache vecchie. I file hanno l'impronta nel
// nome: non si mescolano versioni; solo la pagina («/») e l'elenco del lessico si ricontrollano in rete.
const VERSIONE = "__VERSIONE__";
const CACHE_APP = `caa-app-${VERSIONE}`;
const CACHE_IMMAGINI = "caa-immagini";
/** Al massimo tante immagini nella cache: le più vecchie si tolgono (il sito ne ha ~14.000, 221 MB). */
const MAX_IMMAGINI = 3000;
const PRECACHE = __PRECACHE__;
/** «Cancella i file tenuti da questo sito» ha chiesto di fermarsi: niente più copie fino alla prossima apertura. */
let fermato = false;

/** Una risposta «pulita»: Cloudflare risponde a `/index.html` con un reindirizzamento; una risposta con `redirected: true` il
 *  browser la rifiuta se la dà a una navigazione. Si ricostruisce senza quel segno (stessi byte, stesse intestazioni). */
async function pulita(risposta) {
  if (!risposta.redirected) return risposta;
  const intestazioni = new Headers(risposta.headers);
  intestazioni.delete("content-encoding");
  intestazioni.delete("content-length");
  return new Response(await risposta.blob(), { status: risposta.status, statusText: risposta.statusText, headers: intestazioni });
}

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_APP);
      for (const url of PRECACHE) {
        // `reload`: dalla rete, non dalla cache HTTP del browser (che potrebbe avere una versione vecchia).
        const risposta = await fetch(new Request(url, { cache: "reload" }));
        if (!risposta.ok) throw new Error(`${url}: ${risposta.status}`);
        await cache.put(url, await pulita(risposta));
      }
    })(),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    (async () => {
      for (const nome of await caches.keys()) {
        if (nome.startsWith("caa-app-") && nome !== CACHE_APP) await caches.delete(nome);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (evento) => {
  if (evento.data && evento.data.tipo === "ferma") fermato = true;
});

/** Si scrive in cache DENTRO `waitUntil`: il browser non ferma il service worker a metà; e se la quota è piena non è un errore. */
function salva(evento, nomeCache, chiave, risposta, massimo) {
  if (fermato) return;
  evento.waitUntil(
    (async () => {
      try {
        // Dopo «Cancella» la cache del programma non c'è più: il service worker, anche se riavviato dal browser (lo stop in
        // memoria si perde), non deve ricrearne altre.
        if (!(await caches.has(CACHE_APP))) return;
        const cache = await caches.open(nomeCache);
        await cache.put(chiave, risposta);
        if (massimo) {
          const chiavi = await cache.keys();
          for (const k of chiavi.slice(0, Math.max(0, chiavi.length - massimo))) await cache.delete(k);
        }
      } catch {
        /* quota piena o cache già cancellata: il programma funziona lo stesso */
      }
    })(),
  );
}

async function reteConRitorno(evento, richiesta, chiave) {
  try {
    const risposta = await fetch(richiesta);
    const r = await pulita(risposta);
    if (r.ok) salva(evento, CACHE_APP, chiave, r.clone());
    return r;
  } catch (errore) {
    const salvata = await caches.match(chiave, { cacheName: CACHE_APP });
    if (salvata) return salvata;
    throw errore;
  }
}

async function primaLaCache(evento, richiesta, nomeCache, massimo) {
  // Per i file del programma si cerca in TUTTE le cache `caa-app-*` (una scheda vecchia trova i suoi pezzi anche dopo un aggiornamento).
  const salvata = nomeCache === CACHE_APP ? await caches.match(richiesta) : await (await caches.open(nomeCache)).match(richiesta);
  if (salvata) return salvata;
  const risposta = await fetch(richiesta);
  // Solo risposte buone e complete: mai un 404 o una risposta parziale.
  if (risposta.ok && risposta.status === 200) salva(evento, nomeCache, richiesta, risposta.clone(), massimo);
  return risposta;
}

self.addEventListener("fetch", (evento) => {
  const richiesta = evento.request;
  if (fermato || richiesta.method !== "GET") return;
  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (richiesta.mode === "navigate") {
    // Solo la pagina dell'app («/», o «/index.html» che il sito rimanda a «/»): le altre pagine (informativa, licenze) vanno in rete e
    // non si scambiano mai con l'app.
    if (p === "/" || p === "/index.html") evento.respondWith(reteConRitorno(evento, richiesta, "/"));
  } else if (p === "/lessico/manifest.json") {
    evento.respondWith(reteConRitorno(evento, richiesta, "/lessico/manifest.json"));
  } else if (p.startsWith("/assets/") || p.startsWith("/lessico/f/") || p.startsWith("/icone/")) {
    evento.respondWith(primaLaCache(evento, richiesta, CACHE_APP));
  } else if (p.startsWith("/img/")) {
    evento.respondWith(primaLaCache(evento, richiesta, CACHE_IMMAGINI, MAX_IMMAGINI));
  }
});
