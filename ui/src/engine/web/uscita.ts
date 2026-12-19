// Versione web: niente documenti salvati (decisione 9), quindi prima di chiudere o ricaricare la pagina con del testo che non
// è stato esportato in PDF il browser chiede conferma. «Esportato» = il documento com'era al momento dell'ultimo PDF
// (solo il PDF): se si scrive ancora, l'avviso torna.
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

/** Il documento com'è adesso (da prendere PRIMA di cominciare a preparare il PDF). */
export function documentoAttuale(): PMNode | null {
  return vista ? vista.state.doc : null;
}

/** Da chiamare quando il PDF è stato creato: `doc` è il documento che nel PDF c'è davvero (preso prima di misurarlo). Se nel
 *  frattempo si è scritto altro, quel testo non è esportato e l'avviso resta. */
export function segnaEsportato(doc: PMNode | null): void {
  esportato = doc;
}

export function installaAvvisoUscita(view: EditorView): void {
  vista = view;
  window.addEventListener("beforeunload", (e) => {
    if (!haTestoNonEsportato()) return;
    // Il testo del messaggio lo decide il browser; basta chiedere la conferma.
    e.preventDefault();
    e.returnValue = "";
  });
  // La stampa del browser NON vale come esportazione: non si può sapere se l'utente ha stampato o annullato (`afterprint` arriva
  // in entrambi i casi), e un avviso in più è innocuo mentre un testo perso no.
}
