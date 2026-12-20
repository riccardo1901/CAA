// «Informazioni» (M10): crediti e licenze. L'attribuzione ARASAAC è obbligatoria (licenza CC BY-NC-SA); lo stesso vale per
// i dati linguistici e per i caratteri inclusi nel programma.
import { ATTRIBUTION } from "./print/print";
import { finestra } from "./ui/dialog";
import LIBRERIE_APP from "./ui/licenze-dipendenze.json";
import LIBRERIE_WEB from "./ui/licenze-dipendenze-web.json";
import { cancellaDatiDelSito } from "./engine/web/offline";

/** Le librerie incluse: quelle dell'app o quelle del sito (senza Tauri, con wasm-bindgen). */
const LIBRERIE = __CAA_WEB__ ? LIBRERIE_WEB : LIBRERIE_APP;

declare const __APP_VERSION__: string;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export const CREDITS: Array<[string, string]> = [
  // La voce si chiama già «Pittogrammi»: il testo non lo ripete (K18). L'attribuzione stampata resta ATTRIBUTION, intera.
  ["Pittogrammi", `${ATTRIBUTION.replace(/^Pittogrammi:\s*/, "")} I pittogrammi non si possono usare a scopo commerciale.`],
  ["Lessico delle forme (Morph-it!)", "Morph-it! 0.4.8, Marco Baroni ed Eros Zanchetta: licenza CC BY-SA 2.0 oppure LGPL."],
  ["Disambiguazione (treebank ISDT)", "Italian Stanford Dependency Treebank (ISDT) di Universal Dependencies: Bosco, Lenci, Montemagni, Simi. Licenza CC BY-NC-SA 3.0. Da citare: Bosco, Montemagni, Simi (2013), «Converting Italian Treebanks: Towards an Italian Stanford Dependency Treebank», 7th Linguistic Annotation Workshop, ACL. Pagina del treebank: http://medialab.di.unipi.it/wiki/ISDT/"],
  ["Caratteri", "Atkinson Hyperlegible (Braille Institute) e Lexend (Bonnie Shaver-Troup, Thomas Jockin, Santiago Orozco, Hector Gomez, Superunion): licenza SIL Open Font License 1.1."],
  ["Icone", "Lucide (lucide.dev, Lucide Icons and Contributors): licenza ISC."],
  ["Icona del programma", "Immagine fornita da Prof. Riccardo Ceo per questo programma, distribuita con la stessa licenza del codice (MIT OR Apache-2.0)."],
  ["Programma", "Il codice è MIT OR Apache-2.0. Dati e pittogrammi hanno licenze proprie, non commerciali: i testi completi sono nella cartella del programma (LICENZE.txt e cartella «licenze»)."],
  ["Autore", "Programma «vibecoded» con Claude (intelligenza artificiale di Anthropic) da Prof. Riccardo Ceo."],
  ["Uso", "Programma gratuito e non commerciale, senza pubblicità. Funziona senza collegamento a Internet: i documenti e le correzioni restano sul tuo computer finché non scegli di pubblicarli o inviarli."],
];

/** I crediti da mostrare: nell'app quelli di sempre; nella versione web il tagger è addestrato su MarkIT (non ISDT), i testi delle
 *  licenze stanno nel sito, i dati non lasciano il browser. */
export function crediti(): Array<[string, string]> {
  if (!__CAA_WEB__) return CREDITS;
  return CREDITS.map(([k, v]): [string, string] => {
    if (k.startsWith("Disambiguazione")) {
      return ["Disambiguazione (treebank MarkIT)", "UD Italian MarkIT (Universal Dependencies): Teresa Paccosi, Alessio Palmero Aprosio, Sara Tonelli, Fondazione Bruno Kessler. Licenza CC BY 4.0. Da citare: Paccosi, Palmero Aprosio, Tonelli (2022), «It is MarkIT That is New: An Italian Treebank of Marked Constructions», CLiC-it 2021. Dai testi si ricavano solo frequenze aggregate."];
    }
    if (k === "Programma") return [k, "Il codice è MIT OR Apache-2.0. I pittogrammi ARASAAC sono CC BY-NC-SA (non commerciale); gli altri dati e le librerie hanno ciascuno la propria licenza. I testi completi sono nella cartella «licenze» del sito (collegamenti qui sotto)."];
    if (k === "Uso") return [k, "Programma gratuito e non commerciale, senza pubblicità. Il testo che scrivi resta nel tuo browser: non viene inviato a nessun server né salvato, e il sito non usa cookie né statistiche. I PDF e le stampe con pittogrammi ARASAAC restano con licenza CC BY-NC-SA: non si possono usare a scopo commerciale."];
    return [k, v];
  });
}

/** Apre la finestra; restituisce la funzione che la chiude. */
export function openAbout(): () => void {
  const overlay = el("div", "about-overlay");
  const dialog = el("div", "about-dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", "Informazioni");
  dialog.append(el("h2", "", "Editor CAA in simboli"));
  dialog.append(el("p", "about-version", `Versione ${typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "di prova"}`));
  const dl = el("dl");
  for (const [k, v] of crediti()) {
    dl.append(el("dt", "", k), el("dd", "", v));
  }
  // Tutte le librerie incluse nel programma, con la loro licenza (generate da scripts/licenze-dipendenze.mjs).
  const det = el("details", "about-libs");
  det.append(el("summary", "", `Librerie incluse (${LIBRERIE.length})`));
  const ul = el("ul");
  for (const l of LIBRERIE) ul.append(el("li", "", `${l.n} ${l.v} — ${l.l}`));
  det.append(ul);
  const close = el("button", "", "Chiudi");
  close.type = "button";
  dialog.append(dl, det);
  if (__CAA_WEB__) dialog.append(webSezione());
  dialog.append(close);
  overlay.append(dialog);
  document.body.append(overlay);
  // Comportamento unico delle finestre (M11-3): Tab dentro, Esc e clic fuori chiudono, il fuoco torna a chi l'ha aperta.
  const finish = finestra({ overlay, box: dialog, fuoco: close });
  close.addEventListener("click", finish);
  return finish;
}

/** Versione web: collegamenti a informativa e licenze, e il modo di cancellare quello che il sito ha tenuto nel browser. */
function webSezione(): HTMLElement {
  const box = el("div", "about-web");
  const link = (testo: string, href: string): HTMLAnchorElement => {
    const a = el("a", "", testo);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };
  const p = el("p", "about-links");
  p.append(link("Informativa sulla privacy", "/informativa.html"), " · ", link("Testi delle licenze", "/licenze/LICENZE-TERZE-PARTI.txt"), " · ", link("Elenco delle librerie", "/licenze/LICENZE-DIPENDENZE-WEB.txt"), " · ", link("Licenze delle librerie", "/licenze/LICENZE-DIPENDENZE-TESTI.txt"));
  const pulisci = el("button", "", "Cancella i file tenuti da questo sito");
  pulisci.type = "button";
  const esito = el("span", "about-esito");
  esito.setAttribute("role", "status");
  pulisci.addEventListener("click", () => {
    void cancellaDatiDelSito().then(
      (r) => (esito.textContent = r.cache + r.registrazioni > 0 ? " Fatto: la prossima volta il sito riscarica i file. Se usi Safari, per togliere anche la copia temporanea delle immagini usa le impostazioni del browser (dati dei siti)." : " Non c'era niente da cancellare."),
      () => (esito.textContent = " Non sono riuscito a cancellare: usa le impostazioni del browser (dati dei siti)."),
    );
  });
  box.append(p, pulisci, esito);
  return box;
}
