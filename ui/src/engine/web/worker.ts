// Il motore della versione web: gira in un worker, così scrivere non si blocca mentre il motore lavora (stessa idea dei
// comandi `async` dell'app). Il worker scarica il lessico (una volta; poi lo tiene il browser nella sua cache), costruisce
// il motore WebAssembly e risponde ai messaggi. Niente rete dopo l'avvio: il testo non esce mai dal browser.
import init, { Motore } from "./pkg/caa_web.js";
import wasmUrl from "./pkg/caa_web_bg.wasm?url";

/** `/lessico/manifest.json`: nomi dei file del lessico (con l'impronta nel nome) e identificativo della build. */
interface Manifesto {
  schema: number;
  build_id: string;
  files: Record<string, string>;
}

const BASE = import.meta.env.BASE_URL;
let motore: Motore | null = null;
/** L'avvio si fa una volta sola: una seconda richiesta «init» riceve la stessa risposta (niente due istanze del motore). */
let avvio: Promise<string> | null = null;

/** Scarica un file del lessico. I file del sito sono compressi con gzip (estensione «.gz»; Cloudflare non comprime i file
 *  binari generici): si decomprimono qui. Se il server li ha già decompressi da sé (nessuna firma gzip), si usano così. */
async function scarica(url: string): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!url.endsWith(".gz") || bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const flusso = new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")));
  return new Uint8Array(await flusso.arrayBuffer());
}

async function avvia(): Promise<string> {
  const iniziato = init({ module_or_path: wasmUrl });
  // Se il manifesto fallisce prima di `await iniziato`, questo rifiuto non deve restare senza gestore.
  iniziato.catch(() => undefined);
  const r = await fetch(`${BASE}lessico/manifest.json`, { cache: "no-cache" });
  if (!r.ok) throw new Error(`lessico non raggiungibile (${r.status})`);
  const m = (await r.json()) as Manifesto;
  if (m.schema !== 1) throw new Error("versione del lessico non riconosciuta: ricarica la pagina");
  const f = (nome: string, facoltativo = false): Promise<Uint8Array> => {
    const file = m.files[nome];
    if (!file) {
      if (facoltativo) return Promise.resolve(new Uint8Array());
      throw new Error(`nel lessico manca ${nome}`);
    }
    return scarica(`${BASE}lessico/${file}`);
  };
  const testo = async (nome: string): Promise<string> => new TextDecoder().decode(await f(nome, true));
  const [morphFst, lemmasFst, morphFeats, pictoIndex, mwe, tagger, lemmaPicto, blocklist, priors, images] = await Promise.all([
    f("morph_fst"), f("lemmas_fst"), f("morph_feats"), f("picto_index"), f("mwe", true), f("tagger", true),
    testo("lemma_picto"), testo("blocklist"), testo("priors"), f("images", true),
  ]);
  await iniziato;
  // L'elenco delle immagini è obbligatorio: senza, nessun pittogramma avrebbe l'immagine e nessuno se ne accorgerebbe.
  if (images.length === 0) throw new Error("nel lessico manca l'elenco delle immagini");
  motore = new Motore(morphFst, lemmasFst, morphFeats, pictoIndex, mwe, tagger, lemmaPicto, blocklist, priors, images);
  return motore.info();
}

type Richiesta =
  | { id: number; op: "init" }
  | { id: number; op: "symbolize"; paras: string; policy: string; locks: string }
  | { id: number; op: "alternatives"; para: string; policy: string; locks: string; s: number; e: number }
  | { id: number; op: "search"; query: string };

self.onmessage = async (ev: MessageEvent<Richiesta>) => {
  const r = ev.data;
  try {
    let json: string;
    if (r.op === "init") json = await (avvio ??= avvia().catch((e: unknown) => {
      avvio = null;
      throw e;
    }));
    else {
      if (!motore) throw new Error("il motore non è ancora pronto");
      if (r.op === "symbolize") json = motore.symbolize(r.paras, r.policy, r.locks);
      else if (r.op === "alternatives") json = motore.alternatives(r.para, r.policy, r.locks, r.s, r.e);
      else json = motore.search(r.query);
    }
    // Il risultato è già JSON: si interpreta qui, nel worker, così il thread della pagina non lo fa.
    (self as unknown as Worker).postMessage({ id: r.id, ok: true, result: JSON.parse(json) as unknown });
  } catch (e) {
    // Un arresto del modulo (`RuntimeError`, per esempio memoria esaurita) lo lascia in uno stato non affidabile: lo si segnala,
    // e la pagina ricrea il worker al prossimo uso.
    const fatale = e instanceof WebAssembly.RuntimeError;
    (self as unknown as Worker).postMessage({ id: r.id, ok: false, error: e instanceof Error ? e.message : String(e), fatale });
  }
};
