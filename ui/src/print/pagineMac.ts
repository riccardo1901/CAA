// Stampa su Mac: le pagine le fa il programma. WebKit (il motore del Mac) non scrive il piè di pagina nel margine e non
// ripete su ogni pagina né `thead`/`tfoot` né `position: fixed` (bug WebKit 17205, aperto dal 2008). Quello che WebKit fa
// di sicuro è: salto pagina forzato, altezza fissa, ritaglio (`overflow: hidden`) e posizione assoluta. Quindi, solo su
// Mac e solo quando si stampa:
//   1. si misurano le righe di simboli del foglio a schermo (che ha già la larghezza della stampa: 794 px meno i margini);
//   2. le righe si distribuiscono in pagine di altezza fissa;
//   3. ogni pagina è una «finestra» (ritagliata) su una copia del testo, con il suo piè (attribuzione ARASAAC) in fondo.
// Il testo non viene spezzato: la copia ha la stessa larghezza, quindi gli a capo sono quelli dello schermo.
// Il resto (classi e regole) è in sheet.css, sotto `.p-nofooter.p-mac.pp-ready`.

const PX_PER_MM = 96 / 25.4;

/** Quanto meno dell'area utile (A4 meno i margini) si usa per ogni pagina. Su un Mac vero la stampa ha mostrato che WebKit
 *  dà a ogni pagina circa 18 mm in meno di quanto dicono carta e margini (a circa 249 mm invece di 267 con margini da
 *  15 mm); non sapendo da dove vengono, si lascia più di quello: una pagina fatta dal programma più alta di quella vera
 *  trabocca sulla successiva e il piè finisce in cima alla pagina dopo. Il piè sta in fondo alla pagina fatta dal
 *  programma, quindi un po' sopra il bordo. Da stringere quando si sa il valore vero (vedi docs/PROVE-MACOS.md). */
export const MARGINE_PAGINA_MM = 24;

export interface OpzioniPagineMac {
  /** Orizzontale (A4 297 × 210 mm) o verticale (210 × 297). */
  orizzontale: boolean;
  /** Margine della pagina in mm (lo stesso di `@page`). */
  margineMm: number;
  /** Il piè di pagina di ogni pagina: righe di testo, con `{p}` al posto del numero di pagina e `{n}` del totale. */
  piede: string[];
}

interface Riga {
  top: number;
  bottom: number;
}

/** Le righe del testo (coordinate rispetto alla cima del testo): una riga è l'insieme di parole e testo che si
 *  sovrappongono in verticale. Un blocco vuoto (paragrafo vuoto, titolo senza parole) è una riga sola. */
export function misuraRighe(pm: HTMLElement): Riga[] {
  const base = pm.getBoundingClientRect().top;
  const out: Riga[] = [];
  for (const blocco of Array.from(pm.children) as HTMLElement[]) {
    const rects: DOMRect[] = [];
    blocco.querySelectorAll<HTMLElement>(".w").forEach((w) => {
      const r = w.getBoundingClientRect();
      if (r.height > 0) rects.push(r);
    });
    // Il testo fuori dalle parole con simbolo (punteggiatura, testo senza pittogramma).
    const giro = document.createTreeWalker(blocco, NodeFilter.SHOW_TEXT);
    for (let n = giro.nextNode(); n; n = giro.nextNode()) {
      if ((n as Text).data.trim() === "") continue;
      if ((n.parentElement as HTMLElement | null)?.closest(".w")) continue;
      const rg = document.createRange();
      rg.selectNodeContents(n);
      for (const r of Array.from(rg.getClientRects())) if (r.height > 0) rects.push(r);
    }
    if (rects.length === 0) {
      const r = blocco.getBoundingClientRect();
      if (r.height <= 0) continue;
      rects.push(r);
    }
    rects.sort((a, b) => a.top - b.top);
    let cur: Riga | null = null;
    for (const r of rects) {
      const t = r.top - base;
      const b = r.bottom - base;
      if (cur && t < cur.bottom - 1) {
        cur.top = Math.min(cur.top, t);
        cur.bottom = Math.max(cur.bottom, b);
      } else {
        if (cur) out.push(cur);
        cur = { top: t, bottom: b };
      }
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.top - b.top);
}

/** Distribuisce le righe in pagine alte al massimo `utile` px: ogni pagina parte dalla cima della sua prima riga e finisce
 *  in fondo all'ultima. Una riga più alta di una pagina sta da sola (e viene ritagliata). Sempre almeno una pagina. */
export function distribuisci(righe: Riga[], utile: number): Array<{ top: number; height: number }> {
  const pagine: Array<{ top: number; height: number }> = [];
  let i = 0;
  while (i < righe.length) {
    const top = Math.max(0, righe[i].top - 1);
    let j = i;
    while (j + 1 < righe.length && righe[j + 1].bottom + 1 - top <= utile) j++;
    pagine.push({ top, height: Math.min(righe[j].bottom + 1 - top, utile) });
    i = j + 1;
  }
  if (pagine.length === 0) pagine.push({ top: 0, height: 0 });
  return pagine;
}

/** Toglie le pagine fatte per la stampa (e la classe che le mostra): a schermo non si vedono mai, ma restano nella pagina
 *  finché il dialogo di stampa è aperto, perché lo rimpagina quando si cambia un'opzione. */
export function togliPagineMac(): void {
  document.querySelector(".pp-pages")?.remove();
  document.documentElement.classList.remove("pp-ready", "pp-misura");
}

let pulizia: (() => void) | null = null;

/** Prepara le pagine per la stampa. Dopo un errore non resta niente di mezzo e la stampa ripiega sull'attribuzione in
 *  fondo al testo (la regola `.pp-ready` non scatta). Ritorna se le pagine sono pronte. */
export function preparaPagineMac(o: OpzioniPagineMac): boolean {
  togliPagineMac();
  const root = document.documentElement;
  try {
    const sheet = document.querySelector<HTMLElement>(".sheet");
    const pm = sheet?.querySelector<HTMLElement>(".ProseMirror:not(.pp-copy)");
    if (!sheet || !pm) return false;

    const larghezza = pm.getBoundingClientRect().width;
    const altezzaPaginaMm = o.orizzontale ? 210 : 297;
    const contenutoMm = altezzaPaginaMm - 2 * o.margineMm - MARGINE_PAGINA_MM;
    const contenutoPx = contenutoMm * PX_PER_MM;

    const pp = document.createElement("div");
    pp.className = "pp-pages";
    sheet.append(pp);
    root.classList.add("pp-misura"); // i contenitori si misurano anche se a schermo sono nascosti

    // Il piè: lo si misura con la larghezza vera, poi si fanno le pagine.
    const prova = piedeDiPagina(o.piede, 1, 1, larghezza);
    pp.append(prova);
    const altezzaPiede = prova.getBoundingClientRect().height;
    prova.remove();
    const stacco = 3 * PX_PER_MM; // aria tra l'ultima riga e il piè
    const sicurezza = 1 * PX_PER_MM; // arrotondamenti tra schermo e stampa
    const utile = contenutoPx - altezzaPiede - stacco - sicurezza;

    const pagine = distribuisci(misuraRighe(pm), utile);
    const n = pagine.length;
    pagine.forEach((p, i) => {
      const pagina = document.createElement("div");
      pagina.className = "pp-page";
      pagina.style.height = `${contenutoMm - 1}mm`; // 1 mm in meno: la pagina non deve mai debordare nella successiva
      const finestra = document.createElement("div");
      finestra.className = "pp-clip";
      finestra.style.height = `${p.height}px`;
      const copia = pm.cloneNode(true) as HTMLElement;
      copia.classList.remove("ProseMirror", "ProseMirror-focused");
      copia.classList.add("pp-copy");
      for (const a of ["contenteditable", "id", "spellcheck", "translate", "tabindex"]) copia.removeAttribute(a);
      copia.style.top = `${-p.top}px`;
      copia.style.width = `${larghezza}px`;
      finestra.append(copia);
      pagina.append(finestra, piedeDiPagina(o.piede, i + 1, n, larghezza));
      pp.append(pagina);
    });
    root.classList.remove("pp-misura");
    root.classList.add("pp-ready");

    // Le pagine restano finché il dialogo è aperto; si tolgono alla prima azione dell'utente dopo che si è chiuso.
    pulizia?.();
    const toglila = (): void => {
      pulizia?.();
      togliPagineMac();
    };
    const t = window.setTimeout(() => {
      for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, toglila, { capture: true, once: true });
    }, 1500);
    pulizia = () => {
      window.clearTimeout(t);
      for (const ev of ["pointerdown", "keydown"]) window.removeEventListener(ev, toglila, { capture: true });
      pulizia = null;
    };
    return true;
  } catch (e) {
    console.error("Pagine per la stampa su Mac non riuscite, si ripiega sull'attribuzione in fondo al testo:", e);
    togliPagineMac();
    return false;
  }
}

function piedeDiPagina(righe: string[], pagina: number, totale: number, larghezza: number): HTMLElement {
  const f = document.createElement("div");
  f.className = "pp-foot";
  f.style.width = `${larghezza}px`;
  for (const r of righe) {
    const riga = document.createElement("div");
    riga.textContent = r.replace("{p}", String(pagina)).replace("{n}", String(totale));
    f.append(riga);
  }
  return f;
}
