// Stampa su Mac, strada del PDF (docs/PIANO-PDF-MAC.md, fase 4). Non impagina: misura il foglio a schermo, che ha già gli
// a capo della stampa (794 px meno i margini), e ne ricava un elenco di cose da disegnare pagina per pagina: pittogrammi,
// testi, riquadri, frecce. Il programma (crates/caa-pdf) le scrive in un PDF. Le coordinate sono in px (96 dpi) rispetto
// all'angolo in alto a sinistra dell'area di stampa, cioè del testo: il contratto è in crates/caa-pdf/src/lib.rs.
//
// Quello che il foglio disegna con il CSS (simboli come sfondo dei ::before, bordo, segni di plurale/passato/futuro) si
// legge dagli stili calcolati, così segue le regole del foglio senza duplicarle. Quello che non si stampa (segnaposto
// tratteggiato, sottolineatura ondulata, parola corrente) qui non si disegna: sono le stesse esclusioni di `@media print`.

import { distribuisci, misuraRighe } from "./pagineMac";
import { FOOTER_MM } from "./print";

const PX_PER_MM = 96 / 25.4;

export type ElementoPdf =
  | { tipo: "immagine"; chiave: number; x: number; y: number; w: number; h: number }
  | { tipo: "testo"; x: number; y: number; corpo: number; grassetto: boolean; colore: string; testo: string }
  | {
      tipo: "riquadro";
      x: number;
      y: number;
      w: number;
      h: number;
      raggio: number;
      bordo: number;
      colore_bordo: string;
      riempimento?: string;
    }
  | { tipo: "poligono"; punti: Array<[number, number]>; riempimento: string };

/** Come lo riceve `caa_pdf::Documento`. */
export interface DocumentoPdf {
  orizzontale: boolean;
  margine_mm: number;
  carattere: "atkinson" | "lexend";
  titolo: string;
  pagine: Array<{ elementi: ElementoPdf[] }>;
  piede: string[];
}

export interface OpzioniPdf {
  orizzontale: boolean;
  margineMm: number;
  /** Il carattere scelto per la stampa: quello «di sistema» non si può incorporare nel PDF, si usa Atkinson. */
  font: "system" | "atkinson" | "lexend";
  titolo: string;
  /** Piè di pagina (righe), con `{p}` e `{n}`. */
  piede: string[];
}

type Num = number;

/** «12px» → 12; «50%» → la metà di `base`; «auto» o altro → NaN. */
function misura(v: string, base = 0): Num {
  if (v.endsWith("%")) return (parseFloat(v) * base) / 100;
  return v.endsWith("px") ? parseFloat(v) : NaN;
}

/** «rgb(0, 0, 0)» o «rgba(…)» → «#000000»; trasparente o illeggibile → null. */
function esadecimale(c: string): string | null {
  const m = c.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/);
  if (!m) return null;
  if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
  const h = (n: string): string => Math.max(0, Math.min(255, Math.round(parseFloat(n)))).toString(16).padStart(2, "0");
  return `#${h(m[1])}${h(m[2])}${h(m[3])}`;
}

/** L'identificativo del pittogramma dall'indirizzo dello sfondo: «url("picto://localhost/123")» → 123 (nelle prove
 *  automatiche l'indirizzo finisce con «#123»). */
export function chiaveDaSfondo(bg: string): number | null {
  // Tra virgolette l'indirizzo può contenere parentesi (nelle prove: «hsl(…)»); senza, finisce alla prima.
  const m = bg.match(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/);
  if (!m) return null;
  // «…/123» (app), «…#123» (prove), «…/img/123.webp» (versione web).
  const n = (m[1] ?? m[2] ?? m[3] ?? "").match(/[/#](\d+)(?:\.webp)?(?:\?.*)?$/);
  return n ? Number(n[1]) : null;
}

interface Scatola {
  x: number;
  y: number;
  w: number;
  h: number;
  bordo: { t: number; r: number; b: number; l: number };
}

/** La scatola (bordo compreso) di un ::before o ::after assoluto dentro la parola `w`, in coordinate della finestra.
 *  Le percentuali e `auto` si risolvono come le risolve il CSS, rispetto al riquadro di padding della parola. */
function scatolaPseudo(rect: DOMRect, cs: CSSStyleDeclaration, ps: CSSStyleDeclaration): Scatola | null {
  const bl = parseFloat(cs.borderLeftWidth) || 0;
  const br = parseFloat(cs.borderRightWidth) || 0;
  const bt = parseFloat(cs.borderTopWidth) || 0;
  const bb = parseFloat(cs.borderBottomWidth) || 0;
  const baseW = rect.width - bl - br;
  const baseH = rect.height - bt - bb;
  const num = (v: string): number => parseFloat(v) || 0;
  const bordo = { t: num(ps.borderTopWidth), r: num(ps.borderRightWidth), b: num(ps.borderBottomWidth), l: num(ps.borderLeftWidth) };
  const dentro = ps.boxSizing === "border-box" ? 0 : 1;
  const w = misura(ps.width, baseW) + dentro * (num(ps.paddingLeft) + num(ps.paddingRight) + bordo.l + bordo.r);
  const h = misura(ps.height, baseH) + dentro * (num(ps.paddingTop) + num(ps.paddingBottom) + bordo.t + bordo.b);
  if (!(w > 0) || !(h > 0)) return null;
  const sinistra = misura(ps.left, baseW);
  const destra = misura(ps.right, baseW);
  const alto = misura(ps.top, baseH);
  const basso = misura(ps.bottom, baseH);
  let x: number;
  if (Number.isFinite(sinistra)) x = rect.left + bl + sinistra + num(ps.marginLeft);
  else if (Number.isFinite(destra)) x = rect.right - br - destra - num(ps.marginRight) - w;
  else return null;
  let y: number;
  if (Number.isFinite(alto)) y = rect.top + bt + alto + num(ps.marginTop);
  else if (Number.isFinite(basso)) y = rect.bottom - bb - basso - num(ps.marginBottom) - h;
  else return null;
  return { x, y, w, h, bordo };
}

/** Un elemento con la sua posizione verticale in pagina (cima del testo = 0), per assegnarlo alla pagina giusta. */
interface Pezzo {
  centroY: number;
  el: ElementoPdf;
}

function triangolo(x: number, y: number, lato: number, verso: "sinistra" | "destra"): Array<[number, number]> {
  return verso === "destra"
    ? [
        [x, y],
        [x + lato, y + lato / 2],
        [x, y + lato],
      ]
    : [
        [x + lato, y],
        [x, y + lato / 2],
        [x + lato, y + lato],
      ];
}

/** Il segno di plurale, passato o futuro (::after della parola): pastiglia colorata con «+», ◀ o ▶ dentro. */
function segno(rect: DOMRect, w: HTMLElement, dx: number, dy: number, aggiungi: (centroY: number, e: ElementoPdf) => void): void {
  const ap = getComputedStyle(w, "::after");
  const contenuto = ap.content.replace(/^["']|["']$/g, "");
  if (!contenuto || ap.content === "none" || ap.content === "normal") return;
  const sc = scatolaPseudo(rect, getComputedStyle(w), ap);
  const sfondo = esadecimale(ap.backgroundColor);
  if (!sc || !sfondo) return;
  const colore = esadecimale(ap.color) ?? "#ffffff";
  const corpo = parseFloat(ap.fontSize) || sc.h * 0.7;
  const x = sc.x - dx;
  const y = sc.y - dy;
  aggiungi(y + sc.h / 2, {
    tipo: "riquadro",
    x,
    y,
    w: sc.w,
    h: sc.h,
    raggio: parseFloat(ap.borderTopLeftRadius) || sc.h / 2,
    bordo: 0,
    colore_bordo: sfondo,
    riempimento: sfondo,
  });
  // Contenuto: «+», ◀ e ▶ in fila, centrati nella pastiglia (larghezze approssimate: sono segni provvisori).
  const LATO = corpo * 0.8;
  const PIU = corpo * 0.62;
  const SPAZIO = corpo * 0.3;
  const parti = Array.from(contenuto).map((c) => ({ c, w: c === "+" ? PIU : c === " " ? SPAZIO : LATO }));
  const totale = parti.reduce((s, p) => s + p.w, 0);
  let cx = x + (sc.w - totale) / 2;
  for (const p of parti) {
    if (p.c === "◀" || p.c === "▶") {
      aggiungi(y + sc.h / 2, {
        tipo: "poligono",
        punti: triangolo(cx, y + (sc.h - LATO) / 2, LATO, p.c === "▶" ? "destra" : "sinistra"),
        riempimento: colore,
      });
    } else if (p.c === "+") {
      // Cima del riquadro del testo: la riga è alta quanto la pastiglia, il testo sta al centro (Atkinson: 0,95 + 0,29 em).
      aggiungi(y + sc.h / 2, {
        tipo: "testo",
        x: cx,
        y: y + (sc.h - corpo * 1.24) / 2,
        corpo,
        grassetto: true,
        colore,
        testo: "+",
      });
    }
    cx += p.w;
  }
}

/** Il testo di un nodo di testo, parola per parola: ogni parola nel punto esatto in cui il browser l'ha messa. */
function testoDelNodo(nodo: Text, dx: number, dy: number, aggiungi: (centroY: number, e: ElementoPdf) => void): void {
  const padre = nodo.parentElement;
  if (!padre) return;
  const stile = getComputedStyle(padre);
  const corpo = parseFloat(stile.fontSize);
  if (!(corpo > 0)) return;
  const grassetto = (parseInt(stile.fontWeight, 10) || 400) >= 600;
  const maiuscolo = stile.textTransform === "uppercase";
  const dati = nodo.data;
  const rg = document.createRange();
  for (const m of dati.matchAll(/\S+/g)) {
    const da = m.index ?? 0;
    const parola = m[0];
    rg.setStart(nodo, da);
    rg.setEnd(nodo, da + parola.length);
    const rette = Array.from(rg.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
    // Una parola che il browser ha dovuto spezzare (più lunga della riga): si guarda lettera per lettera.
    const pezzi: Array<{ r: DOMRect; testo: string }> = [];
    if (rette.length <= 1) {
      if (rette[0]) pezzi.push({ r: rette[0], testo: parola });
    } else {
      let corrente: { r: DOMRect; testo: string } | null = null;
      for (let i = 0; i < parola.length; i++) {
        rg.setStart(nodo, da + i);
        rg.setEnd(nodo, da + i + 1);
        const r = rg.getClientRects()[0];
        if (!r || r.width <= 0.1) continue;
        if (corrente && Math.abs(r.top - corrente.r.top) < 2) {
          corrente.testo += parola[i];
        } else {
          corrente = { r, testo: parola[i] };
          pezzi.push(corrente);
        }
      }
    }
    for (const p of pezzi) {
      aggiungi(p.r.top - dy + p.r.height / 2, {
        tipo: "testo",
        x: p.r.left - dx,
        y: p.r.top - dy,
        corpo,
        grassetto,
        colore: "#000000",
        testo: maiuscolo ? p.testo.toUpperCase() : p.testo,
      });
    }
  }
}

/** Una parola del foglio (`.w`): contorno della card, simbolo (con il suo bordo) e segno di plurale/passato/futuro. */
function paroleConSimbolo(pm: HTMLElement, dx: number, dy: number, aggiungi: (centroY: number, e: ElementoPdf) => void): void {
  pm.querySelectorAll<HTMLElement>(".w").forEach((w) => {
    const rect = w.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cs = getComputedStyle(w);
    // Contorno della parola («card»): il bordo è della parola stessa.
    const bw = parseFloat(cs.borderTopWidth) || 0;
    const bc = esadecimale(cs.borderTopColor);
    if (bw > 0 && cs.borderTopStyle !== "none" && bc && !w.classList.contains("wc") && !w.classList.contains("txt")) {
      aggiungi(rect.top - dy + rect.height / 2, {
        tipo: "riquadro",
        x: rect.left - dx,
        y: rect.top - dy,
        w: rect.width,
        h: rect.height,
        raggio: parseFloat(cs.borderTopLeftRadius) || 0,
        bordo: bw,
        colore_bordo: bc,
      });
    }
    // Il segnaposto tratteggiato (`.ph`) a stampa non c'è.
    if (!w.classList.contains("ph")) {
      const ps = getComputedStyle(w, "::before");
      const sc = scatolaPseudo(rect, cs, ps);
      if (sc) {
        const chiave = ps.backgroundImage !== "none" ? chiaveDaSfondo(ps.backgroundImage) : null;
        if (chiave !== null) {
          aggiungi(sc.y - dy + sc.h / 2, {
            tipo: "immagine",
            chiave,
            x: sc.x - dx + sc.bordo.l,
            y: sc.y - dy + sc.bordo.t,
            w: sc.w - sc.bordo.l - sc.bordo.r,
            h: sc.h - sc.bordo.t - sc.bordo.b,
          });
        }
        const bs = Math.max(sc.bordo.t, 0);
        const colore = esadecimale(ps.borderTopColor);
        if (bs > 0 && ps.borderTopStyle !== "none" && colore) {
          aggiungi(sc.y - dy + sc.h / 2, {
            tipo: "riquadro",
            x: sc.x - dx,
            y: sc.y - dy,
            w: sc.w,
            h: sc.h,
            raggio: parseFloat(ps.borderTopLeftRadius) || 0,
            bordo: bs,
            colore_bordo: colore,
          });
        }
      }
    }
    segno(rect, w, dx, dy, aggiungi);
  });
}

/** Il carattere della stampa: quello «di sistema» non si incorpora nel PDF, al suo posto Atkinson. */
function carattereDelPdf(font: OpzioniPdf["font"]): "atkinson" | "lexend" {
  return font === "lexend" ? "lexend" : "atkinson";
}

/** Misura il foglio e ne ricava il documento da scrivere. Asincrona: aspetta che il carattere sia caricato, perché le
 *  larghezze delle parole (e quindi gli a capo) dipendono da quello. Il foglio non cambia (le classi provvisorie sono
 *  tolte prima di restituire il controllo). */
export async function raccogliPagine(o: OpzioniPdf): Promise<DocumentoPdf> {
  const root = document.documentElement;
  const pm = document.querySelector<HTMLElement>(".sheet .ProseMirror:not(.pp-copy)");
  if (!pm) throw new Error("foglio non trovato");
  const carattere = carattereDelPdf(o.font);
  const famiglia = carattere === "lexend" ? "Lexend" : "Atkinson Hyperlegible";
  // I caratteri del foglio si caricano al primo uso: prima di misurare devono esserci tutti e due i pesi.
  const campione = "àèéìòù Aa";
  // Si aspetta solo se serve: ogni attesa dà all'editor il tempo di ridisegnare, e la misura deve fotografare il foglio com'è.
  const pronti = document.fonts.check(`400 20px "${famiglia}"`, campione) && document.fonts.check(`700 20px "${famiglia}"`, campione);
  if (!pronti) {
    await Promise.all([document.fonts.load(`400 20px "${famiglia}"`, campione), document.fonts.load(`700 20px "${famiglia}"`, campione)]);
  }

  const classiPrima = { sistema: root.classList.contains("pf-system"), atkinson: root.classList.contains("pf-atkinson") };
  try {
    // Con il carattere di sistema si misura (e si disegna) con Atkinson, così il PDF ha le stesse larghezze che usa.
    if (o.font === "system") {
      root.classList.remove("pf-system");
      root.classList.add("pf-atkinson");
    }
    root.classList.add("pp-misura"); // «una frase per riga»: gli a capo segnaposto contano solo mentre si stampa

    const base = pm.getBoundingClientRect();
    const dx = base.left;
    const dy = base.top;
    const altezzaCartaMm = o.orizzontale ? 210 : 297;
    const utile = (altezzaCartaMm - 2 * o.margineMm - FOOTER_MM) * PX_PER_MM;
    const pagine = distribuisci(misuraRighe(pm), utile);

    const pezzi: Pezzo[] = [];
    const aggiungi = (centroY: number, el: ElementoPdf): void => void pezzi.push({ centroY, el });
    paroleConSimbolo(pm, dx, dy, aggiungi);
    const giro = document.createTreeWalker(pm, NodeFilter.SHOW_TEXT);
    for (let n = giro.nextNode(); n; n = giro.nextNode()) {
      const t = n as Text;
      if (t.data.trim() === "") continue;
      if (t.parentElement?.closest(".snl, .print-attr-flow")) continue;
      testoDelNodo(t, dx, dy, aggiungi);
    }

    // Ogni pezzo va alla pagina in cui cade il suo centro; le coordinate diventano relative alla cima di quella pagina.
    const out: DocumentoPdf = {
      orizzontale: o.orizzontale,
      margine_mm: o.margineMm,
      carattere,
      titolo: o.titolo,
      pagine: pagine.map(() => ({ elementi: [] })),
      piede: o.piede,
    };
    for (const p of pezzi) {
      let i = pagine.length - 1;
      while (i > 0 && p.centroY < pagine[i].top) i--;
      spostaY(p.el, -pagine[i].top);
      out.pagine[i].elementi.push(p.el);
    }
    return out;
  } finally {
    root.classList.remove("pp-misura");
    if (o.font === "system") {
      root.classList.toggle("pf-system", classiPrima.sistema);
      root.classList.toggle("pf-atkinson", classiPrima.atkinson);
    }
  }
}

function spostaY(e: ElementoPdf, d: number): void {
  if (e.tipo === "poligono") e.punti = e.punti.map(([x, y]) => [x, y + d]);
  else e.y += d;
}
