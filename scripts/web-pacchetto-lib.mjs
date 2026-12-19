// Come i file del lessico entrano nel sito web: nomi logici (quelli che il worker legge nel manifesto) e file della
// cartella `data/build`. Lo usano il server di sviluppo (vite.config.ts), la costruzione del pacchetto (web-pacchetto.mjs)
// e le prove: una definizione sola.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** Nome logico → file in `data/build`. `images` non è un file: è l'elenco degli id con immagine (interi u32 little-endian). */
export const FILE_LESSICO = {
  morph_fst: "morphit/morph.fst",
  lemmas_fst: "morphit/lemmas.fst",
  morph_feats: "morphit/morph_feats.bin",
  picto_index: "arasaac/picto_index.bin",
  mwe: "arasaac/mwe.bin",
  tagger: "treebank/tagger.bin",
  lemma_picto: "overrides/lemma_picto.tsv",
  blocklist: "overrides/blocklist.tsv",
  priors: "overrides/ambiguity_priors.tsv",
};

/** Gli id dei pittogrammi con immagine in `<dir>/arasaac/images`, ordinati. */
export function idImmagini(dir) {
  const d = path.join(dir, "arasaac/images");
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => /^\d+\.webp$/.test(f))
    .map((f) => parseInt(f, 10))
    .sort((a, b) => a - b);
}

/** L'elenco degli id come byte (u32 little-endian), il formato che `caa-web` si aspetta. */
export function elencoImmagini(ids) {
  const b = Buffer.alloc(ids.length * 4);
  ids.forEach((id, i) => b.writeUInt32LE(id, i * 4));
  return b;
}

/** Il contenuto di un file logico del lessico (`null` se facoltativo e assente). */
export function leggiFile(dir, nome) {
  if (nome === "images") return elencoImmagini(idImmagini(dir));
  const rel = FILE_LESSICO[nome];
  const p = path.join(dir, rel);
  return existsSync(p) ? readFileSync(p) : null;
}

export const impronta = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 12);

/** Il nome di un file con l'impronta del contenuto: `morph.fst` → `morph.1a2b3c4d5e6f.fst`. */
export function nomeConImpronta(rel, buf) {
  const e = path.extname(rel);
  return `${path.basename(rel, e)}.${impronta(buf)}${e}`;
}

export function buildId(dir) {
  const m = path.join(dir, "manifest.json");
  return existsSync(m) ? JSON.parse(readFileSync(m, "utf8")).build_id : "";
}

/** Il manifesto del sito: `{schema, build_id, files:{nome logico: percorso sotto /lessico/}}`. Con `conImpronta` i nomi cambiano
 *  quando cambia il contenuto (cache per sempre); altrimenti restano quelli del disco (sviluppo e prove). */
export function manifesto(dir, conImpronta = false) {
  const files = {};
  for (const nome of [...Object.keys(FILE_LESSICO), "images"]) {
    const buf = leggiFile(dir, nome);
    if (!buf) continue;
    files[nome] = conImpronta ? nomeConImpronta(nome === "images" ? "immagini.bin" : FILE_LESSICO[nome], buf) : nome === "images" ? "immagini.bin" : FILE_LESSICO[nome];
  }
  return { schema: 1, build_id: buildId(dir), files };
}
