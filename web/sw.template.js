// Service worker della versione web: dopo il primo caricamento il programma si apre e funziona anche senza rete.
// Il file vero (`sw.js`) lo scrive scripts/web-pacchetto.mjs da questo modello: mette la versione e l'elenco dei file di base.
//
// Che cosa tiene (e che cosa no):
//  - i file del PROGRAMMA (pagina, script, caratteri, motore, lessico): sono gli stessi per tutti, hanno l'impronta nel nome;
//  - i pittogrammi già visti (immagini ARASAAC, per numero).
//  Non tiene MAI testi, documenti o altro che l'utente scriva: quelli non passano da qui (nessuna richiesta li contiene).
//
// Aggiornamento: ogni nuova versione ha un `VERSIONE` diverso → il browser installa il nuovo service worker, che prepara la sua
// cache, prende subito il controllo e cancella le cache vecchie dei file del programma. I file hanno l'impronta nel nome:
// non si possono mescolare versioni diverse; solo il «tipo di pagina» (index.html) e l'elenco del lessico si ricontrollano in rete.
const VERSIONE = "__VERSIONE__";
const CACHE_APP = `caa-app-${VERSIONE}`;
const CACHE_IMMAGINI = "caa-immagini";
const PRECACHE = __PRECACHE__;

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_APP);
      // `reload`: si prende dalla rete, non dalla cache HTTP del browser (che potrebbe avere una versione vecchia).
      await cache.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })));
      await self.skipWaiting();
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

async function reteConRitorno(richiesta, chiave) {
  try {
    const risposta = await fetch(richiesta);
    if (risposta.ok) (await caches.open(CACHE_APP)).put(chiave ?? richiesta, risposta.clone());
    return risposta;
  } catch (errore) {
    const salvata = await (await caches.open(CACHE_APP)).match(chiave ?? richiesta);
    if (salvata) return salvata;
    throw errore;
  }
}

async function primaLaCache(richiesta, nomeCache) {
  const cache = await caches.open(nomeCache);
  const salvata = await cache.match(richiesta);
  if (salvata) return salvata;
  const risposta = await fetch(richiesta);
  // Solo risposte buone e complete: mai un 404 o una risposta parziale.
  if (risposta.ok && risposta.status === 200) cache.put(richiesta, risposta.clone());
  return risposta;
}

self.addEventListener("fetch", (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== "GET") return;
  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (richiesta.mode === "navigate") {
    // La pagina: sempre l'ultima se c'è rete, altrimenti quella tenuta.
    evento.respondWith(reteConRitorno(richiesta, "/index.html"));
  } else if (p === "/lessico/manifest.json") {
    evento.respondWith(reteConRitorno(richiesta));
  } else if (p.startsWith("/assets/") || p.startsWith("/lessico/f/") || p.startsWith("/icone/")) {
    evento.respondWith(primaLaCache(richiesta, CACHE_APP));
  } else if (p.startsWith("/img/")) {
    evento.respondWith(primaLaCache(richiesta, CACHE_IMMAGINI));
  }
});
