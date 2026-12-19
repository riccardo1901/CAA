// Stampa (M10): le impostazioni si traducono in classi, variabili CSS e una regola `@page` generata; il foglio
// dell'editor è lo stesso che si stampa (le regole `@media print` stanno in css/sheet.css). L'attribuzione ARASAAC nel
// piè di pagina c'è sempre e non dipende da nessuna impostazione.
import type { PrintPrefs } from "../docs/prefs";
import { èMac } from "../ui/piattaforma";
import { preparaPagineMac } from "./pagineMac";
import { raccogliPagine } from "./pdfMac";
import { hooks } from "../editor/menuHooks";
import { segnaEsportato } from "../engine/web/uscita";

export const ATTRIBUTION =
  "Pittogrammi: Sergio Palao per ARASAAC (arasaac.org), proprietà del Governo d'Aragona, licenza CC BY-NC-SA.";

export interface PrintMeta {
  title: string;
  author: string;
}

/** Spazio sotto il testo per il piè di pagina (mm): il margine in fondo alla pagina lo include. */
export const FOOTER_MM = 9;

/** Un a capo dentro un `content:` di CSS. */
const CSS_NEWLINE = '"\\A "';

let pageStyle: HTMLStyleElement | null = null;

/** Un testo dentro una stringa CSS: barre, virgolette e a capo non devono poter uscire dalla stringa. */
export function cssString(t: string): string {
  return `"${t.replace(/[\\"]/g, "\\$&").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")}"`;
}

/** Il piè di pagina: sempre l'attribuzione; titolo, autore e numero di pagina se richiesti. Sono righe di testo. */
export function footerLines(p: PrintPrefs, meta: PrintMeta): { meta: string; pageNumber: boolean; attribution: string } {
  const parts: string[] = [];
  if (p.footerTitle && meta.title.trim()) parts.push(meta.title.trim());
  if (p.footerAuthor && meta.author.trim()) parts.push(meta.author.trim());
  return { meta: parts.join(" · "), pageNumber: p.footerPage, attribution: ATTRIBUTION };
}

/** La regola `@page`: formato A4, orientamento, margini (sotto, in più, lo spazio del piè di pagina) e il piè di
 *  pagina stesso, scritto nel riquadro del margine: così si ripete su ogni pagina. L'attribuzione è fissa. */
export function pageRule(p: PrintPrefs, meta: PrintMeta = { title: "", author: "" }, pieNelMargine = true): string {
  const m = p.margin;
  const f = footerLines(p, meta);
  const first: string[] = [];
  if (f.meta) first.push(cssString(f.meta));
  if (f.pageNumber) first.push(cssString(f.meta ? " · pag. " : "pag. "), "counter(page)");
  const content = (first.length ? [...first, CSS_NEWLINE] : []).concat(cssString(f.attribution)).join(" ");
  // Senza piè di pagina nel margine (WebKit, sul Mac) niente riquadro del margine: le pagine con il loro piè le fa il
  // programma (pagineMac.ts) e il margine sotto resta quello scelto.
  if (!pieNelMargine) return `@page { size: A4 ${p.orientation}; margin: ${m}mm; }`;
  return (
    `@page { size: A4 ${p.orientation}; margin: ${m}mm ${m}mm ${m + FOOTER_MM}mm ${m}mm; ` +
    `@bottom-center { content: ${content}; white-space: pre; text-align: center; vertical-align: top; ` +
    `padding-top: 2.5mm; font: 7.5pt "Segoe UI", system-ui, sans-serif; color: #666; } }`
  );
}

/** Applica le impostazioni alla pagina (anche sullo schermo: font, maiuscolo, testo sopra e bordo si vedono subito). */
export function applyPrintPrefs(p: PrintPrefs, meta: PrintMeta): void {
  if (!pageStyle) {
    pageStyle = document.createElement("style");
    pageStyle.id = "caa-page";
    document.head.append(pageStyle);
  }
  const root = document.documentElement;
  for (const f of ["system", "atkinson", "lexend"]) root.classList.toggle(`pf-${f}`, p.font === f);
  root.classList.toggle("p-above", p.textAbove);
  root.classList.toggle("p-border", p.border);
  root.classList.toggle("p-upper", p.uppercase);
  root.classList.toggle("p-oneper", p.onePerLine);
  root.classList.toggle("p-landscape", p.orientation === "landscape");
  root.style.setProperty("--p-margin", `${p.margin}mm`);
  // Motore vecchio: l'attribuzione va in fondo al testo (altrimenti non comparirebbe).
  const noFooter = !footerSupported();
  // Mac (WebKit): le pagine le fa il programma, con il piè su ognuna (pagineMac.ts, solo quando si stampa); se non riescono,
  // come negli altri motori vecchi l'attribuzione va in fondo al testo.
  const mac = èMac();
  root.classList.toggle("p-nofooter", noFooter);
  root.classList.toggle("p-mac", mac);
  if (noFooter) ensureFlowAttribution();
  pageStyle.textContent = pageRule(p, meta, !(noFooter && mac));
}

/** Il motore di pagine sa scrivere il piè di pagina nel margine (Chromium 131+, che ha la regola dei riquadri)? */
export function footerSupported(): boolean {
  return typeof (window as unknown as { CSSMarginRule?: unknown }).CSSMarginRule !== "undefined";
}

/** L'attribuzione in fondo al testo: serve solo se il motore non scrive il piè di pagina nel margine (si vede solo in stampa). */
function ensureFlowAttribution(): void {
  const sheet = document.querySelector(".sheet");
  if (!sheet || sheet.querySelector(".print-attr-flow")) return;
  const d = document.createElement("div");
  d.className = "print-attr-flow";
  d.textContent = ATTRIBUTION;
  sheet.append(d);
}

/** Il piè di pagina di ogni pagina, come righe di testo (con `{p}` al posto del numero di pagina): titolo, nome e pagina
 *  se scelti, e sempre l'attribuzione ARASAAC. Lo stesso per il PDF di Mac e per le pagine di ripiego. */
function pieMac(p: PrintPrefs, meta: PrintMeta): string[] {
  const f = footerLines(p, meta);
  const prima = [f.meta, f.pageNumber ? (f.meta ? " · pag. {p}" : "pag. {p}") : ""].join("");
  return [...(prima ? [prima] : []), f.attribution];
}

/** Mac, strada principale: il programma misura il foglio, scrive un PDF (crates/caa-pdf) e lo apre in Anteprima, da dove
 *  si stampa o si salva. WebKit non ripete il piè di pagina e perde altezza sulle pagine: qui non conta. */
async function stampaMacPdf(p: PrintPrefs, meta: PrintMeta): Promise<void> {
  const doc = await raccogliPagine({
    orizzontale: p.orientation === "landscape",
    margineMm: p.margin,
    font: p.font,
    titolo: meta.title.trim(),
    piede: pieMac(p, meta),
  });
  const { finestra } = await import("../engine/tauri");
  await finestra.stampaPdf(doc);
}

/** Mac, ripiego se il PDF non riesce: le pagine le fa il programma (pagineMac.ts) e si usa la stampa nativa di Tauri
 *  (`Webview::print`); se anche quella fallisce, `window.print()`. */
function stampaMacDiRipiego(p: PrintPrefs | undefined, meta: PrintMeta): void {
  // WebKit non scrive il piè di pagina nel margine: le pagine, con l'attribuzione su ognuna, le fa il programma.
  if (p && !footerSupported()) {
    preparaPagineMac({ orizzontale: p.orientation === "landscape", margineMm: p.margin, piede: pieMac(p, meta) });
  }
  void import("../engine/tauri")
    .then(({ finestra }) => finestra.stampaNativa())
    .catch(() => window.print());
}

/** Versione web: il PDF scritto dal programma (`caa-pdf` in WebAssembly) è la strada per i browser che non scrivono il piè di
 *  pagina nel margine (Firefox, Safari, iPad…): l'attribuzione ARASAAC è su ogni pagina. Si scarica il file. */
let pdfWebInCorso = false;
export async function salvaPdfWeb(p: PrintPrefs, meta: PrintMeta): Promise<void> {
  // Il corpo sta DENTRO `if (__CAA_WEB__)`: nell'app desktop Vite lo elimina del tutto e nel pacchetto non finisce il modulo del PDF.
  if (__CAA_WEB__) {
    if (pdfWebInCorso) return;
    pdfWebInCorso = true;
    hooks.notice?.("Preparo il PDF…", "info");
    try {
      const doc = await raccogliPagine({
        orizzontale: p.orientation === "landscape",
        margineMm: p.margin,
        font: p.font,
        titolo: meta.title.trim(),
        piede: pieMac(p, meta),
      });
      const { creaPdfWeb, scaricaPdf } = await import("./pdfWeb");
      scaricaPdf(await creaPdfWeb(doc), meta.title);
      segnaEsportato();
      hooks.notice?.("PDF pronto: lo trovi nei file scaricati. Aprilo per stamparlo o salvarlo.", "ok");
    } catch (e) {
      console.error("PDF non riuscito:", e);
      const m = e instanceof Error ? e.message : String(e);
      const nuova = /\b404\b|Failed to fetch dynamically imported module|Importing a module script failed/i.test(m);
      hooks.notice?.(nuova ? "È uscita una nuova versione del sito: ricarica la pagina e riprova." : `Non sono riuscito a preparare il PDF: ${m}`, "errore");
    } finally {
      pdfWebInCorso = false;
    }
  }
}

/** Stampa. Su Windows e Linux si apre il dialogo di sistema (gli a capo di «una frase per riga» ci sono già nella pagina e
 *  si vedono solo in stampa). Su Mac `window.print()` non apre nulla nella webview (WKWebView): si scrive un PDF e si
 *  apre in Anteprima; se non riesce, il ripiego di prima. Un secondo clic (o Invio) mentre si lavora non ne accoda un altro. */
let stampaMacInCorso = false;
export function printNow(p?: PrintPrefs, meta: PrintMeta = { title: "", author: "" }): void {
  // Versione web: dove il browser sa scrivere il piè di pagina nel margine (Chromium) si stampa come su Windows; altrove la
  // stampa passa dal PDF scritto dal programma, che ha l'attribuzione su ogni pagina.
  if (__CAA_WEB__) {
    if (p && !footerSupported()) void salvaPdfWeb(p, meta);
    else window.print();
    return;
  }
  if (èMac()) {
    if (stampaMacInCorso) return;
    stampaMacInCorso = true;
    const finito = (): void => void setTimeout(() => (stampaMacInCorso = false), 1500);
    if (!p) {
      stampaMacDiRipiego(p, meta);
      finito();
      return;
    }
    stampaMacPdf(p, meta)
      .catch((e: unknown) => {
        console.error("PDF per la stampa su Mac non riuscito, si ripiega sulla stampa nativa:", e);
        stampaMacDiRipiego(p, meta);
      })
      .finally(finito);
    return;
  }
  window.print();
}
