// Compila in WebAssembly il motore (caa-web) e il PDF (caa-web-pdf) e prepara i file JavaScript per il browser.
//   node scripts/web-wasm.mjs                  -> ui/src/engine/web/pkg/ (per Vite, bersaglio «web»)
//   node scripts/web-wasm.mjs --nodejs DIR     -> DIR/ (bersaglio «nodejs», per le prove di parità)
// Serve `rustup target add wasm32-unknown-unknown` e `cargo install wasm-bindgen-cli --version 0.2.130 --locked`
// (la versione deve essere uguale a quella della libreria `wasm-bindgen` in Cargo.lock).
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";

const VERSIONE = "0.2.130";
const args = process.argv.slice(2);
const nodejs = args[0] === "--nodejs" ? args[1] : null;
const crates = [
  ["caa-web", "caa_web"],
  ["caa-web-pdf", "caa_web_pdf"],
];

function esegui(cmd, argv) {
  const r = spawnSync(cmd, argv, { stdio: "inherit" });
  if (r.status !== 0) {
    console.error(`errore: ${cmd} ${argv.join(" ")}`);
    process.exit(r.status ?? 1);
  }
}

const v = spawnSync("wasm-bindgen", ["--version"], { encoding: "utf8" });
if (v.status !== 0 || !v.stdout.includes(VERSIONE)) {
  console.error(`Serve wasm-bindgen-cli ${VERSIONE}: cargo install wasm-bindgen-cli --version ${VERSIONE} --locked`);
  process.exit(1);
}
if (!readFileSync("Cargo.lock", "utf8").includes(`name = "wasm-bindgen"\nversion = "${VERSIONE}"`)) {
  console.error(`Cargo.lock non usa wasm-bindgen ${VERSIONE}: aggiorna VERSIONE in scripts/web-wasm.mjs e nei Cargo.toml`);
  process.exit(1);
}

const out = nodejs ?? "ui/src/engine/web/pkg";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const [pacchetto, nome] of crates) {
  esegui("cargo", ["build", "--profile", "web", "-p", pacchetto, "--target", "wasm32-unknown-unknown", "--locked"]);
  esegui("wasm-bindgen", [
    "--target", nodejs ? "nodejs" : "web",
    "--out-dir", out,
    "--no-typescript",
    `target/wasm32-unknown-unknown/web/${nome}.wasm`,
  ]);
}
// Il pacchetto principale è «type: module»: i file «nodejs» sono CommonJS e vanno dichiarati tali.
if (nodejs) writeFileSync(`${out}/package.json`, '{"type":"commonjs"}\n');
console.log(`WebAssembly pronto in ${out}`);
