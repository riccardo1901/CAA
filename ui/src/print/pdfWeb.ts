// Versione web: il PDF si scrive nel browser con `caa-pdf` compilato in WebAssembly (crates/caa-web-pdf), lo stesso che
// scrive il PDF dell'app su Mac. Il modulo si carica solo quando serve (pesa più del motore) e funziona uguale in ogni
// browser: non dipende dal piè di pagina CSS che solo Chromium sa fare, quindi l'attribuzione ARASAAC è su ogni pagina.
import type { DocumentoPdf } from "./pdfMac";

/** Le immagini dei pittogrammi usati nel documento, dal sito (di solito dalla cache del browser). */
async function scaricaImmagini(doc: DocumentoPdf): Promise<{ chiavi: Uint32Array; offset: Uint32Array; blob: Uint8Array }> {
  const ids = new Set<number>();
  for (const p of doc.pagine) for (const e of p.elementi) if (e.tipo === "immagine") ids.add(e.chiave);
  const lista = [...ids];
  const base = import.meta.env.BASE_URL;
  const pezzi: Array<Uint8Array | null> = new Array(lista.length).fill(null);
  // Pochi scaricamenti alla volta: un documento può avere centinaia di simboli diversi.
  let prossimo = 0;
  const lavora = async (): Promise<void> => {
    for (let i = prossimo++; i < lista.length; i = prossimo++) {
      try {
        const r = await fetch(`${base}img/${lista[i]}.webp`);
        if (r.ok) pezzi[i] = new Uint8Array(await r.arrayBuffer());
      } catch {
        /* immagine non raggiungibile: nel PDF resta il riquadro della parola (caa-pdf la segnala come mancante) */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, lista.length) }, lavora));
  const chiavi: number[] = [];
  const offset: number[] = [0];
  const parti: Uint8Array[] = [];
  let tot = 0;
  pezzi.forEach((b, i) => {
    if (!b) return;
    chiavi.push(lista[i]);
    parti.push(b);
    tot += b.length;
    offset.push(tot);
  });
  const blob = new Uint8Array(tot);
  let pos = 0;
  for (const b of parti) {
    blob.set(b, pos);
    pos += b.length;
  }
  return { chiavi: Uint32Array.from(chiavi), offset: Uint32Array.from(offset), blob };
}

/** Scrive il PDF del documento (già impaginato da `raccogliPagine`). Il lavoro lo fa un worker usa-e-getta: la pagina non si blocca e la
 *  memoria del modulo WebAssembly (decine di MB per un documento con molti simboli) torna al sistema a lavoro finito. */
export async function creaPdfWeb(doc: DocumentoPdf): Promise<Blob> {
  const imm = await scaricaImmagini(doc);
  const w = new Worker(new URL("./pdfWorker.ts", import.meta.url), { type: "module" });
  try {
    const bytes = await new Promise<Uint8Array>((ok, err) => {
      w.onmessage = (ev: MessageEvent<{ ok: true; bytes: Uint8Array } | { ok: false; error: string }>) => {
        if (ev.data.ok) ok(ev.data.bytes);
        else err(new Error(ev.data.error));
      };
      w.onerror = (ev) => err(new Error(ev.message || "il modulo del PDF non si è caricato: potrebbe essere uscita una nuova versione del sito"));
      w.postMessage({ doc: JSON.stringify(doc), chiavi: imm.chiavi, offset: imm.offset, blob: imm.blob }, [imm.blob.buffer]);
    });
    return new Blob([bytes as BlobPart], { type: "application/pdf" });
  } finally {
    w.terminate();
  }
}

/** Un nome di file sicuro dal titolo del documento. */
export function nomeFilePdf(titolo: string): string {
  const base = titolo.trim().replace(/[^\p{L}\p{N} _.-]+/gu, "_").replace(/\s+/g, " ").slice(0, 80).trim();
  return `${base || "documento"}.pdf`;
}

/** Fa scaricare il PDF (nell'iPad finisce nei Download e si apre da lì per stamparlo o condividerlo). */
export function scaricaPdf(blob: Blob, titolo: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeFilePdf(titolo);
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
