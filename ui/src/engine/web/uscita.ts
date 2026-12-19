// Versione web: niente documenti salvati (decisione 9), quindi prima di chiudere o ricaricare la pagina con del testo che non
// è stato esportato (PDF o stampa) il browser chiede conferma. «Esportato» = il documento com'era al momento dell'ultimo PDF
// o dell'ultima stampa: se si scrive ancora, l'avviso torna.
import type { Node as PMNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

let esportato: PMNode | null = null;
let vista: EditorView | null = null;

/** C'è testo scritto dopo l'ultima esportazione? */
export function haTestoNonEsportato(): boolean {
  if (!vista) return false;
  const doc = vista.state.doc;
  if (doc.textContent.trim() === "") return false;
  return !(esportato && doc.eq(esportato));
}

/** Da chiamare quando il PDF è stato creato o la stampa è partita. */
export function segnaEsportato(): void {
  if (vista) esportato = vista.state.doc;
}

export function installaAvvisoUscita(view: EditorView): void {
  vista = view;
  window.addEventListener("beforeunload", (e) => {
    if (!haTestoNonEsportato()) return;
    // Il testo del messaggio lo decide il browser; basta chiedere la conferma.
    e.preventDefault();
    e.returnValue = "";
  });
  // La stampa del browser (Ctrl+P o menu) vale come esportazione.
  window.addEventListener("afterprint", segnaEsportato);
}
