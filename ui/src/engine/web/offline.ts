// Uso senza rete (W6): un service worker (generato dal pacchetto, vedi web/sw.template.js) tiene i file del programma e i
// pittogrammi già visti. Non tiene testi né documenti. Qui: registrarlo, e il modo di cancellare tutto quello che il sito ha tenuto.

/** Registra il service worker (solo nel sito vero: nello sviluppo non c'è). Mai un errore verso l'utente: senza, il programma
 *  funziona lo stesso, solo non senza rete. */
export function registraServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const avvia = (): void => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((e: unknown) => console.warn("service worker non attivo:", e));
  if (document.readyState === "complete") avvia();
  else window.addEventListener("load", avvia, { once: true });
}

/** Cancella quello che il sito ha tenuto nel browser: il service worker (prima lo si ferma, così la pagina aperta non ricrea le copie),
 *  le cache dei file e dei pittogrammi, e (Chrome, Edge, Firefox) la copia temporanea normale del browser e i dati del sito, chiesti con la
 *  risposta di `cancella.txt` (intestazione `Clear-Site-Data`). Il testo scritto non c'entra: non è mai salvato. */
export async function cancellaDatiDelSito(): Promise<{ registrazioni: number; cache: number }> {
  let registrazioni = 0;
  let cache = 0;
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.controller?.postMessage({ tipo: "ferma" });
    for (const r of await navigator.serviceWorker.getRegistrations()) if (await r.unregister()) registrazioni++;
  }
  if ("caches" in window) {
    for (const nome of await caches.keys()) if (nome.startsWith("caa-") && (await caches.delete(nome))) cache++;
  }
  // Fuori dal sito vero (sviluppo) il file non c'è: nessun problema.
  await fetch(`${import.meta.env.BASE_URL}cancella.txt`, { cache: "no-store" }).catch(() => undefined);
  return { registrazioni, cache };
}
