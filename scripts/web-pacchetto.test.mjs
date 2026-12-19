// Prove dello script che prepara il sito (node --test scripts/web-pacchetto.test.mjs).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { controllaLimiti, costruisci, intestazioni } from "./web-pacchetto.mjs";

test("intestazioni: CSP stretta, nessun indirizzo esterno, entro i limiti di Cloudflare", () => {
  for (const pubblico of [false, true]) {
    const h = intestazioni({ pubblico });
    assert.match(h, /Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'/);
    assert.match(h, /frame-ancestors 'none'/);
    assert.match(h, /object-src 'none'/);
    assert.doesNotMatch(h, /unsafe-eval(?!')|'unsafe-eval'/, "niente eval di JavaScript");
    assert.doesNotMatch(h, /https?:\/\//, "nessun host esterno nelle regole");
    assert.doesNotMatch(h, /script-src[^;]*'unsafe-inline'/, "nessuno script in linea");
    assert.equal(/X-Robots-Tag: noindex/.test(h), !pubblico);
    // Limiti di `_headers`: 100 regole, 2.000 caratteri per riga.
    const regole = h.split("\n").filter((r) => r && !r.startsWith(" "));
    assert.ok(regole.length <= 100);
    assert.ok(h.split("\n").every((r) => r.length <= 2000));
    // I file con l'impronta si tengono un anno; l'elenco e la pagina si ricontrollano sempre.
    assert.match(h, /\/lessico\/f\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
    assert.match(h, /\/lessico\/manifest\.json\n  Cache-Control: public, max-age=0, must-revalidate/);
  }
});

test("controllaLimiti segnala troppi file e file troppo grossi", () => {
  const d = mkdtempSync(path.join(tmpdir(), "caa-limiti-"));
  for (const n of ["a", "b", "c"]) writeFileSync(path.join(d, n), "x".repeat(10));
  assert.deepEqual(controllaLimiti(d).errori, []);
  assert.match(controllaLimiti(d, { limiteFile: 2 }).errori[0], /troppi file: 3/);
  assert.match(controllaLimiti(d, { limiteByte: 5 }).errori[0], /file troppo grosso/);
});

test("costruisci: lessico con impronta, pittogrammi, licenze, intestazioni", () => {
  const dati = execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim();
  const ui = mkdtempSync(path.join(tmpdir(), "caa-ui-"));
  mkdirSync(path.join(ui, "assets"));
  writeFileSync(path.join(ui, "index.html"), "<!doctype html><title>prova</title>");
  writeFileSync(path.join(ui, "assets/app-abc.js"), "1");
  const out = path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito");
  const r = costruisci({ dati: path.resolve(dati), ui, out, pubblico: false });
  const m = JSON.parse(readFileSync(path.join(out, "lessico/manifest.json"), "utf8"));
  assert.equal(m.schema, 1);
  assert.equal(m.build_id.length, 16);
  for (const nome of ["morph_fst", "lemmas_fst", "morph_feats", "picto_index", "lemma_picto", "blocklist", "priors", "images"]) {
    const rel = m.files[nome];
    assert.match(rel, /^f\/.+\.[0-9a-f]{12}\.[a-z]+\.gz$/, `${nome}: ${rel}`);
    const buf = gunzipSync(readFileSync(path.join(out, "lessico", rel)));
    // L'impronta nel nome è quella del contenuto (decompresso): se il contenuto cambia, cambia il nome.
    assert.equal(rel.split(".").at(-3), createHash("sha256").update(buf).digest("hex").slice(0, 12));
  }
  const immagini = readdirSync(path.join(out, "img"));
  assert.equal(immagini.length, r.immagini);
  assert.ok(immagini.every((f) => /^\d+\.webp$/.test(f)));
  assert.equal(gunzipSync(readFileSync(path.join(out, "lessico", m.files.images))).length, immagini.length * 4);
  assert.ok(existsSync(path.join(out, "licenze")));
  assert.match(readFileSync(path.join(out, "robots.txt"), "utf8"), /Disallow: \//);
  assert.match(readFileSync(path.join(out, "_headers"), "utf8"), /X-Robots-Tag: noindex/);
  assert.ok(existsSync(path.join(out, "index.html")));
  // Una seconda costruzione dà gli stessi nomi.
  const out2 = path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito");
  costruisci({ dati: path.resolve(dati), ui, out: out2, pubblico: true });
  const m2 = JSON.parse(readFileSync(path.join(out2, "lessico/manifest.json"), "utf8"));
  assert.deepEqual(m2.files, m.files);
  assert.match(readFileSync(path.join(out2, "robots.txt"), "utf8"), /Allow: \//);
});
