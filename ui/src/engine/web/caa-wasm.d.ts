// I moduli WebAssembly (`caa_web`, `caa_web_pdf`) si generano con `node scripts/web-wasm.mjs` in `./pkg/` (fuori da git).
// Queste dichiarazioni servono a far passare il controllo dei tipi anche quando i moduli non sono stati ancora costruiti
// (per esempio nella costruzione dell'app desktop); quando ci sono, valgono quelle generate da wasm-bindgen.
declare module "*/pkg/caa_web.js" {
  export default function init(module_or_path?: unknown): Promise<unknown>;
  export class Motore {
    constructor(
      morphFst: Uint8Array, lemmasFst: Uint8Array, morphFeats: Uint8Array, pictoIndex: Uint8Array,
      mwe: Uint8Array, tagger: Uint8Array, lemmaPicto: string, blocklist: string, priors: string, images: Uint8Array,
    );
    info(): string;
    symbolize(paras: string, policy: string, locks: string): string;
    alternatives(para: string, policy: string, locks: string, s: number, e: number): string;
    search(query: string): string;
    free(): void;
  }
}
declare module "*/pkg/caa_web_pdf.js" {
  export default function init(module_or_path?: unknown): Promise<unknown>;
  export function scrivi(docJson: string, chiavi: Uint32Array, offset: Uint32Array, blob: Uint8Array): Uint8Array;
}
