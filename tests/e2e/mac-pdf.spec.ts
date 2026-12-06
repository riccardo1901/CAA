// Stampa su Mac, strada del PDF · fase 4: la raccolta delle posizioni dal foglio (ui/src/print/pdfMac.ts).
// Chromium; la raccolta legge solo misure e stili calcolati, quindi non dipende dalla piattaforma. La scrittura del PDF
// (crates/caa-pdf) ha i suoi test in Rust; qui si controlla che quello che esce dal foglio coincida con quello che si vede.
import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { MOCK_CON_ID, open as apriBase } from "./fixtures";

const open = (page: Page, testo: string) => apriBase(page, testo, false, false, MOCK_CON_ID);

type El = { tipo: string; x: number; y: number; w?: number; h?: number; corpo?: number; testo?: string; chiave?: number; grassetto?: boolean; bordo?: number; raggio?: number; riempimento?: string; punti?: number[][] };
type Doc = { orizzontale: boolean; margine_mm: number; carattere: string; titolo: string; piede: string[]; pagine: Array<{ elementi: El[] }> };
type Opz = { orizzontale: boolean; margineMm: number; font: "system" | "atkinson" | "lexend"; titolo: string; piede: string[] };

const OPZ: Opz = { orizzontale: false, margineMm: 15, font: "atkinson", titolo: "Prova", piede: ["pag. {p} di {n}", "ARASAAC"] };

// Il modulo si carica dal server di sviluppo della pagina (percorso in una variabile: tsc non lo risolve, il browser sì).
type Modulo = { raccogliPagine(o: Opz): Promise<Doc> };
const MODULO = "/src/print/pdfMac.ts";

const raccogli = (page: Page, o: Partial<Opz> = {}): Promise<Doc> =>
  page.evaluate(async ([opz, modulo]) => ((await import(/* @vite-ignore */ modulo)) as Modulo).raccogliPagine(opz), [{ ...OPZ, ...o }, MODULO] as const);

const tutti = (d: Doc): El[] => d.pagine.flatMap((p) => p.elementi);
const PARAGRAFO = "Marco mangia il pane. La mamma beve il latte. Il gatto dorme sul divano. Anna legge un libro. Il cane corre nel parco.";

test("ogni pittogramma sta dove il foglio lo disegna e ogni parola è un testo nel suo punto", async ({ page }) => {
  await open(page, "Marco mangia il pane.");
  const d = await raccogli(page);
  expect(d.pagine.length).toBe(1);
  expect(d.carattere).toBe("atkinson");
  expect(d.piede).toEqual(OPZ.piede);
  // Il vero, ricavato dalla pagina in modo indipendente: simbolo di 68 px al centro in alto di ogni parola; la parola
  // (testo) nel punto in cui il browser la mette.
  const vero = await page.evaluate(() => {
    const pm = document.querySelector(".sheet .ProseMirror") as HTMLElement;
    const b = pm.getBoundingClientRect();
    const sym = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sym")) || 68;
    const img: Array<{ x: number; y: number; w: number }> = [];
    document.querySelectorAll<HTMLElement>(".w[style*='--img']").forEach((w) => {
      const r = w.getBoundingClientRect();
      // Gli articoli («il») hanno il simbolo ridotto al 60%, un po' più in basso (classe `red`).
      const k = w.classList.contains("red") ? 0.6 : 1;
      const top = w.classList.contains("red") ? sym * 0.4 : 0;
      img.push({ x: r.left + r.width / 2 - (sym * k) / 2 - b.left, y: r.top + top - b.top, w: sym * k });
    });
    return img;
  });
  const imgs = tutti(d).filter((e) => e.tipo === "immagine");
  expect(imgs.length).toBe(vero.length);
  expect(imgs.length).toBeGreaterThanOrEqual(4);
  expect(vero.some((v) => v.w < 68), "c'è almeno un articolo ridotto").toBe(true);
  for (const [i, v] of vero.entries()) {
    expect(imgs[i].x, `x ${i}`).toBeCloseTo(v.x, 0);
    expect(imgs[i].y, `y ${i}`).toBeCloseTo(v.y, 0);
    expect(imgs[i].w).toBeCloseTo(v.w, 0);
    expect(imgs[i].h).toBeCloseTo(v.w, 0);
    expect(Number.isInteger(imgs[i].chiave)).toBe(true);
  }
  const parole = tutti(d)
    .filter((e) => e.tipo === "testo")
    .map((e) => e.testo);
  expect(parole).toEqual(expect.arrayContaining(["Marco", "mangia", "il", "pane"]));
  // Ogni parola del testo compare una sola volta (con la punteggiatura attaccata, come nel testo).
  expect(parole.filter((t) => t === "Marco").length).toBe(1);
});

test("il testo di una parola sta sotto il simbolo; con «testo sopra» sta sopra", async ({ page }) => {
  await open(page, "Marco mangia");
  let d = await raccogli(page);
  let img = tutti(d).find((e) => e.tipo === "immagine")!;
  let txt = tutti(d).find((e) => e.tipo === "testo" && e.testo === "Marco")!;
  expect(txt.y).toBeGreaterThan(img.y + img.h! - 1);
  await page.evaluate(() => document.documentElement.classList.add("p-above"));
  d = await raccogli(page);
  img = tutti(d).find((e) => e.tipo === "immagine")!;
  txt = tutti(d).find((e) => e.tipo === "testo" && e.testo === "Marco")!;
  expect(txt.y + txt.corpo!).toBeLessThan(img.y + 1);
});

test("il bordo del simbolo si disegna solo quando è attivo, con il suo raggio, e l'immagine sta dentro il bordo", async ({ page }) => {
  await open(page, "Marco mangia");
  expect(tutti(await raccogli(page)).filter((e) => e.tipo === "riquadro")).toHaveLength(0);
  await page.evaluate(() => document.documentElement.classList.add("p-border"));
  const d = await raccogli(page);
  const quadri = tutti(d).filter((e) => e.tipo === "riquadro");
  const imgs = tutti(d).filter((e) => e.tipo === "immagine");
  expect(quadri.length).toBe(imgs.length);
  for (const [i, q] of quadri.entries()) {
    expect(q.bordo!).toBeGreaterThanOrEqual(1); // 0,4 mm ≈ 1,5 px (il browser lo arrotonda ai pixel del suo schermo)
    expect(q.raggio!).toBeGreaterThan(3);
    // L'immagine è dentro il riquadro, inset dello spessore del bordo.
    expect(imgs[i].x).toBeGreaterThanOrEqual(q.x + q.bordo! - 0.01);
    expect(imgs[i].x + imgs[i].w!).toBeLessThanOrEqual(q.x + q.w! - q.bordo! + 0.01);
  }
});

test("maiuscolo: il testo esce in maiuscolo; i segni di plurale e passato diventano pastiglie con «+» e frecce", async ({ page }) => {
  await open(page, "Marco mangia");
  // Le classi si mettono e si misura nella stessa valutazione: l'editor ridisegna le parole appena può.
  const d = (await page.evaluate(
    async ([opz, modulo]) => {
      const { raccogliPagine } = (await import(/* @vite-ignore */ modulo)) as Modulo;
      await raccogliPagine(opz); // a caratteri caricati la raccolta non aspetta niente: le classi che seguono restano
      document.documentElement.classList.add("p-upper");
      document.querySelectorAll<HTMLElement>(".w")[1].classList.add("mp", "mpast"); // «mangia»: plurale + passato
      return raccogliPagine(opz);
    },
    [OPZ, MODULO] as const,
  )) as Doc;
  const testi = tutti(d).filter((e) => e.tipo === "testo");
  expect(testi.map((e) => e.testo)).toEqual(expect.arrayContaining(["MARCO", "MANGIA"]));
  const pastiglia = tutti(d).find((e) => e.tipo === "riquadro" && e.riempimento === "#1f3a6b");
  expect(pastiglia, "pastiglia del segno").toBeTruthy();
  expect(testi.some((e) => e.testo === "+" && e.grassetto)).toBe(true);
  const freccia = tutti(d).find((e) => e.tipo === "poligono")!;
  expect(freccia.punti).toHaveLength(3);
  // La pastiglia sta in alto a destra del simbolo di quella parola, e la freccia dentro la pastiglia.
  const imgs = tutti(d).filter((e) => e.tipo === "immagine");
  expect(pastiglia!.y).toBeCloseTo(imgs[1].y, 0);
  expect(pastiglia!.x + pastiglia!.w!).toBeCloseTo(imgs[1].x + imgs[1].w!, 0);
  const xs = freccia.punti!.map((q) => q[0]);
  expect(Math.min(...xs)).toBeGreaterThan(pastiglia!.x);
  expect(Math.max(...xs)).toBeLessThan(pastiglia!.x + pastiglia!.w!);
});

test("le pagine: nessun elemento fuori dall'area utile, niente perso né doppio, la cima di ogni pagina è 0", async ({ page }) => {
  await open(page, Array.from({ length: 16 }, () => PARAGRAFO).join("\n"));
  await page.keyboard.press("Meta+4"); // simboli molto grandi: più pagine
  const d = await raccogli(page);
  expect(d.pagine.length).toBeGreaterThanOrEqual(3);
  const utile = (297 - 2 * 15 - 9) * (96 / 25.4);
  for (const [i, p] of d.pagine.entries()) {
    expect(p.elementi.length, `pagina ${i + 1} vuota`).toBeGreaterThan(0);
    const alte = p.elementi.map((e) => (e.tipo === "poligono" ? Math.max(...e.punti!.map((q) => q[1])) : e.y + (e.h ?? e.corpo ?? 0)));
    const basse = p.elementi.map((e) => (e.tipo === "poligono" ? Math.min(...e.punti!.map((q) => q[1])) : e.y));
    expect(Math.min(...basse), `cima pagina ${i + 1}`).toBeGreaterThanOrEqual(-1.5);
    expect(Math.max(...alte), `fondo pagina ${i + 1}`).toBeLessThanOrEqual(utile + 1);
  }
  const parole = tutti(d).filter((e) => e.tipo === "testo");
  expect(parole.filter((e) => e.testo === "Marco").length).toBe(16);
  expect(parole.filter((e) => e.testo === "parco").length).toBe(16);
  // Una sola raccolta del foglio per ogni pittogramma: tante immagini quante parole con simbolo.
  const nSimboli = await page.locator(".w[style*='--img']").count();
  expect(tutti(d).filter((e) => e.tipo === "immagine").length).toBe(nSimboli);
});

test("orizzontale: l'area utile è più bassa e il foglio, rimisurato, ha più pagine", async ({ page }) => {
  await open(page, Array.from({ length: 6 }, () => PARAGRAFO).join("\n"));
  const v = await raccogli(page);
  await page.evaluate(() => document.documentElement.classList.add("p-landscape"));
  const o = await raccogli(page, { orizzontale: true });
  expect(o.orizzontale).toBe(true);
  expect(o.pagine.length).toBeGreaterThanOrEqual(v.pagine.length);
});

test("il carattere di sistema si misura con Atkinson e le classi del foglio tornano com'erano", async ({ page }) => {
  await open(page, "Marco mangia il pane.");
  await page.evaluate(() => {
    document.documentElement.classList.remove("pf-atkinson", "pf-lexend");
    document.documentElement.classList.add("pf-system");
  });
  const d = await raccogli(page, { font: "system" });
  expect(d.carattere).toBe("atkinson");
  const classi = await page.evaluate(() => document.documentElement.className);
  expect(classi).toContain("pf-system");
  expect(classi).not.toContain("pf-atkinson");
  expect(classi).not.toContain("pp-misura");
  const l = await raccogli(page, { font: "lexend" });
  expect(l.carattere).toBe("lexend");
});

test("«una frase per riga»: gli a capo segnaposto spezzano le righe e non lasciano testo", async ({ page }) => {
  await open(page, PARAGRAFO);
  const senza = await raccogli(page);
  await page.evaluate(() => {
    document.documentElement.classList.add("p-oneper");
    (window as unknown as { caaProto: { setOneLine(on: boolean): void } }).caaProto.setOneLine(true);
  });
  const con = await raccogli(page);
  const righe = (d: Doc) => new Set(tutti(d).filter((e) => e.tipo === "testo").map((e) => Math.round(e.y / 4))).size;
  expect(righe(con)).toBeGreaterThan(righe(senza));
  expect(tutti(con).filter((e) => e.tipo === "testo").length).toBe(tutti(senza).filter((e) => e.tipo === "testo").length);
  expect(await page.evaluate(() => document.documentElement.className)).not.toContain("pp-misura");
});

test("il documento raccolto è JSON valido per caa-pdf (scarico opzionale per guardarlo con l'esempio Rust)", async ({ page }) => {
  await open(page, `Il sale e l'acqua.\n${PARAGRAFO}`);
  const d = await raccogli(page);
  const json = JSON.stringify(d);
  expect(() => JSON.parse(json)).not.toThrow();
  expect(json).not.toMatch(/NaN|null/);
  if (process.env.CAA_PDF_SCARICA) writeFileSync(process.env.CAA_PDF_SCARICA, json);
});
