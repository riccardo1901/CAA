// L'avvio della versione web: crea il client, mostra «sto caricando» finché il lessico non è pronto e poi passa
// all'interfaccia con il motore (la stessa strada dell'app desktop, `enterEngineMode`).
import type { EngineClient, EngineInfo } from "../client";
import { webClient } from "./client";
import { registraServiceWorker } from "./offline";

/** I browser più vecchi non hanno WebAssembly, i worker o `DecompressionStream` (Safari prima della 16.4, Firefox prima della 113):
 *  un messaggio chiaro invece di un errore tecnico. Restituisce il motivo, o `null` se va tutto bene. */
export function browserNonAdatto(): string | null {
  const manca: string[] = [];
  if (typeof WebAssembly === "undefined") manca.push("WebAssembly");
  if (typeof Worker === "undefined") manca.push("i worker");
  if (typeof DecompressionStream === "undefined") manca.push("la decompressione dei file");
  return manca.length ? `Questo browser è troppo vecchio: non ha ${manca.join(", ")}. Serve una versione recente di Chrome, Edge, Firefox (113 o più) o Safari (16.4 o più, anche su iPad).` : null;
}

/** Un errore di caricamento che dice «file non trovato» di solito vuol dire che è uscita una versione nuova del sito. */
export function messaggioDiErrore(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/\b404\b|Failed to fetch dynamically imported module|Importing a module script failed/i.test(m)) {
    return "è uscita una nuova versione del sito: ricarica la pagina";
  }
  return m;
}

export function avviaWeb(root: HTMLElement, entra: (client: EngineClient | null, info: EngineInfo | null) => void): void {
  const vecchio = browserNonAdatto();
  if (vecchio) {
    entra(null, { ok: false, dir: null, error: vecchio, tagger: false, expressions: false });
    return;
  }
  const carico = document.createElement("div");
  carico.className = "web-carico";
  carico.setAttribute("role", "status");
  carico.textContent = "Sto caricando i simboli…";
  document.body.append(carico);
  const finito = (): void => carico.remove();
  void root; // il resto dell'interfaccia la monta `entra`, come nell'app
  const client = webClient();
  client.pronto.then(
    (info) => {
      finito();
      entra(client, info);
      // Dopo che tutto è pronto: il service worker prepara in sottofondo l'uso senza rete.
      registraServiceWorker();
    },
    (e: unknown) => {
      finito();
      client.chiudi();
      entra(null, {
        ok: false,
        dir: null,
        error: `non riesco a caricare i simboli (${messaggioDiErrore(e)}): controlla la connessione e ricarica la pagina`,
        tagger: false,
        expressions: false,
      });
    },
  );
}
