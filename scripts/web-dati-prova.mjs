// Dati minimi per provare la versione web quando il lessico vero (data/build) non c'è (per esempio nella CI delle prove
// dell'editor): costruisce il lessico di prova dei test di `caa-lexicon-build` in target/web-test-data e sostituisce
// i segnaposto delle immagini (8 byte) con piccoli WebP veri. Stampa la cartella.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const out = "target/web-test-data";
if (!existsSync(`${out}/manifest.json`)) {
  const fx = "crates/caa-lexicon-build/tests/fixtures";
  execFileSync("cargo", ["run", "-q", "-p", "caa-lexicon-build", "--", "--raw", `${fx}/raw`, "--overrides", `${fx}/overrides`, "--treebank", "markit", "--out", out], { stdio: ["ignore", "ignore", "inherit"] });
}
const sharp = createRequire(import.meta.url)("sharp");
const dir = `${out}/arasaac/images`;
for (const f of readdirSync(dir).filter((n) => n.endsWith(".webp"))) {
  const id = parseInt(f, 10);
  // I file del lessico sono collegamenti ai file grezzi: si scrive un file nuovo, senza toccare quelli in git.
  const img = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: (id * 37) % 256, g: (id * 91) % 256, b: (id * 53) % 256 } } }).webp().toBuffer();
  const p = `${dir}/${f}`;
  execFileSync("rm", ["-f", p]);
  writeFileSync(p, img);
}
console.log(out);
