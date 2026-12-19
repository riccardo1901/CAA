// Scrive il PDF fuori dal thread della pagina (versione web). Un worker nuovo per ogni PDF: il chiamante lo butta a lavoro finito.
import init, { scrivi } from "../engine/web/pkg/caa_web_pdf.js";
import wasmUrl from "../engine/web/pkg/caa_web_pdf_bg.wasm?url";

interface Richiesta {
  doc: string;
  chiavi: Uint32Array;
  offset: Uint32Array;
  blob: Uint8Array;
}

self.onmessage = async (ev: MessageEvent<Richiesta>) => {
  try {
    await init({ module_or_path: wasmUrl });
    const r = ev.data;
    const bytes = scrivi(r.doc, r.chiavi, r.offset, r.blob);
    (self as unknown as Worker).postMessage({ ok: true, bytes }, [bytes.buffer]);
  } catch (e) {
    (self as unknown as Worker).postMessage({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
};
