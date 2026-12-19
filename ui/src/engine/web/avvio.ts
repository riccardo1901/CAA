// L'avvio della versione web: crea il client, mostra «sto caricando» finché il lessico non è pronto e poi passa
// all'interfaccia con il motore (la stessa strada dell'app desktop, `enterEngineMode`).
import type { EngineClient, EngineInfo } from "../client";
import { webClient } from "./client";

export function avviaWeb(root: HTMLElement, entra: (client: EngineClient | null, info: EngineInfo | null) => void): void {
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
    },
    (e: unknown) => {
      finito();
      client.chiudi();
      entra(null, {
        ok: false,
        dir: null,
        error: `non riesco a caricare i simboli (${e instanceof Error ? e.message : String(e)}): controlla la connessione e ricarica la pagina`,
        tagger: false,
        expressions: false,
      });
    },
  );
}
