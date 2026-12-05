// Elenco delle librerie che stanno nel programma (Rust per Windows e JavaScript dell'interfaccia) con la loro licenza.
// Uscita: docs/LICENZE-DIPENDENZE.txt (entra nell'installer). Da rifare a ogni rilascio: node scripts/licenze-dipendenze.mjs
// Non include gli strumenti di sviluppo (prove, compilatore, sharp per convertire le immagini): non stanno nel programma.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// Rust: le dipendenze «normali» del programma per Windows.
const rust = new Map();
for (const line of run("cargo", ["tree", "-p", "caa-app", "-e", "normal", "--target", "x86_64-pc-windows-msvc", "--prefix", "none", "-f", "{p}|{l}"]).split("\n")) {
  if (!line.includes("|")) continue;
  const [p, l] = line.split("|");
  const m = /^(\S+) v(\S+)/.exec(p);
  if (!m || m[1].startsWith("caa-")) continue; // i nostri crate non sono «di terzi»
  rust.set(`${m[1]} ${m[2]}`, l.replace(/\s*\(\*\)\s*$/, "").trim() || "(nessuna licenza dichiarata)");
}

// JavaScript: le dipendenze di produzione dell'interfaccia.
const npm = new Map();
const tree = JSON.parse(run("npm", ["ls", "--omit=dev", "--omit=optional", "--all", "--json"]));
(function walk(d) {
  for (const [name, v] of Object.entries(d.dependencies ?? {})) {
    if (name.startsWith("@img/") || name === "sharp") continue;
    try {
      const j = JSON.parse(readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8"));
      npm.set(`${name} ${j.version}`, String(j.license ?? j.licenses ?? "(nessuna licenza dichiarata)"));
    } catch {
      /* non installato: si salta */
    }
    walk(v);
  }
})(tree);

const gruppi = (m) => {
  const per = new Map();
  for (const [k, l] of [...m].sort()) per.set(l, [...(per.get(l) ?? []), k]);
  return [...per].sort((a, b) => b[1].length - a[1].length);
};
const out = [];
out.push("LIBRERIE DI TERZI NEL PROGRAMMA");
out.push("===============================");
out.push("");
out.push("Elenco generato da scripts/licenze-dipendenze.mjs. Ogni libreria è usata secondo la sua licenza; quando una libreria");
out.push("offre due licenze («MIT OR Apache-2.0») si usa quella che si preferisce. I testi completi delle licenze sono nei siti dei");
out.push("rispettivi progetti (crates.io e npmjs.com) e nel codice sorgente di ciascuna libreria.");
out.push("");
out.push("Note:");
out.push("- Cinque librerie Rust sono sotto MPL-2.0 (cssparser, cssparser-macros, dtoa-short, option-ext, selectors): licenza a livello di");
out.push("  file; il loro codice sorgente è pubblico su crates.io e non è stato modificato.");
out.push("- Nessuna libreria è sotto GPL o AGPL. Sharp (con una parte LGPL) serve solo a convertire le immagini quando si prepara il");
out.push("  pacchetto dati e non entra nel programma.");
out.push("");
for (const [titolo, m] of [["RUST (programma per Windows)", rust], ["JAVASCRIPT (interfaccia)", npm]]) {
  out.push(`${titolo}: ${m.size} librerie`);
  out.push("-".repeat(titolo.length + 20));
  for (const [lic, nomi] of gruppi(m)) {
    out.push("");
    out.push(`${lic}  (${nomi.length})`);
    const righe = [];
    let riga = "  ";
    for (const n of nomi) {
      if ((riga + n + ", ").length > 118) { righe.push(riga.trimEnd()); riga = "  "; }
      riga += n + ", ";
    }
    righe.push(riga.replace(/, $/, ""));
    out.push(...righe);
  }
  out.push("");
}
writeFileSync(path.join(root, "docs/LICENZE-DIPENDENZE.txt"), out.join("\n") + "\n");
console.log(`Rust: ${rust.size}, JavaScript: ${npm.size} -> docs/LICENZE-DIPENDENZE.txt`);
