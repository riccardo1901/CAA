// Prove dello script che prepara il sito (node --test scripts/web-pacchetto.test.mjs).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { controllaInformativa, controllaLimiti, controllaUscita, costruisci, intestazioni } from "./web-pacchetto.mjs";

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

test("costruisci: lessico con impronta, pittogrammi, licenze, intestazioni", async () => {
  const dati = execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim();
  const ui = mkdtempSync(path.join(tmpdir(), "caa-ui-"));
  mkdirSync(path.join(ui, "assets"));
  writeFileSync(path.join(ui, "index.html"), "<!doctype html><title>prova</title>");
  writeFileSync(path.join(ui, "assets/app-abc.js"), "1");
  const out = path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito");
  const r = await costruisci({ dati: path.resolve(dati), ui, out, pubblico: false });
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
  assert.match(readFileSync(path.join(out, "robots.txt"), "utf8"), /Allow: \//);
  assert.match(readFileSync(path.join(out, "_headers"), "utf8"), /X-Robots-Tag: noindex/);
  assert.ok(existsSync(path.join(out, "index.html")));
  // Una seconda costruzione dà gli stessi nomi.
  const out2 = path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito");
  await costruisci({ dati: path.resolve(dati), ui, out: out2, pubblico: false });
  const m2 = JSON.parse(readFileSync(path.join(out2, "lessico/manifest.json"), "utf8"));
  assert.deepEqual(m2.files, m.files);
  // Finché l'informativa ha parti «DA COMPLETARE» il sito non si può rendere pubblico; quella vera è completa.
  assert.throws(() => controllaInformativa("<p>[DA COMPLETARE: chi pubblica]</p>", true), /DA COMPLETARE/);
  controllaInformativa("<p>[DA COMPLETARE]</p>", false);
  controllaInformativa(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../web/informativa.html"), "utf8"), true);
  // Le licenze pubblicate corrispondono ai dati: tagger MarkIT → testo di MarkIT, non quello di ISDT.
  assert.ok(existsSync(path.join(out, "licenze/MarkIT-LICENSE.txt")));
  assert.ok(!existsSync(path.join(out, "licenze/ISDT-LICENSE.txt")));
  assert.ok(existsSync(path.join(out, "informativa.html")));
});

test("controllaUscita: la cartella di uscita non può essere né contenere dati, interfaccia o cartella corrente (solo percorsi, niente disco)", () => {
  const o = { dati: "/p/data/build", ui: "/p/ui/dist-web", cwd: "/p/progetto" };
  for (const out of ["/p/data/build", "/p/data", "/p/ui/dist-web", "/p/ui", "/p/progetto", "/p", "/"]) {
    assert.throws(() => controllaUscita(out, o), /non può essere o contenere/, out);
  }
  // Va bene una cartella a parte (anche dentro il progetto, come web/sito).
  for (const out of ["/p/progetto/web/sito", "/altrove/sito", "/p/data/build-altro"]) {
    assert.doesNotThrow(() => controllaUscita(out, { ...o, cwd: "/p/progetto" }), out);
  }
});

test("lo script parte anche da un percorso con spazi (confronto fra indirizzi file)", () => {
  const d = mkdtempSync(path.join(tmpdir(), "caa con spazi-"));
  mkdirSync(path.join(d, "scripts"));
  // Una copia dello script in una cartella con spazi: se non partisse uscirebbe con 0 e senza messaggi.
  for (const f of ["web-pacchetto.mjs", "web-pacchetto-lib.mjs"]) writeFileSync(path.join(d, "scripts", f), readFileSync(path.join("scripts", f)));
  const r = spawnSync("node", [path.join(d, "scripts/web-pacchetto.mjs"), "--dati", path.join(d, "non-esiste"), "--ui", d, "--out", path.join(d, "out")], { encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /manca il lessico/);
});

test("service worker: versione, elenco dei file di base, icone e manifesto", async () => {
  const dati = path.resolve(execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim());
  const crea = (marca) => {
    const ui = mkdtempSync(path.join(tmpdir(), "caa-ui-"));
    mkdirSync(path.join(ui, "assets"));
    writeFileSync(path.join(ui, "index.html"), `<!doctype html><title>${marca}</title>`);
    writeFileSync(path.join(ui, "assets/app-abc.js"), `//${marca}`);
    return ui;
  };
  const una = async (marca) => {
    const out = path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito");
    await costruisci({ dati, ui: crea(marca), out, pubblico: false });
    return out;
  };
  const a = await una("uno");
  const sw = readFileSync(path.join(a, "sw.js"), "utf8");
  assert.match(sw, /const VERSIONE = "[0-9a-f]{16}";/);
  const precarica = JSON.parse(/const PRECACHE = (\[[\s\S]*?\]);/.exec(sw)[1]);
  for (const u of ["/", "/manifest.webmanifest", "/lessico/manifest.json", "/assets/app-abc.js", "/icone/icona-512.png"]) assert.ok(precarica.includes(u), u);
  for (const u of precarica) assert.ok(existsSync(path.join(a, u === "/" ? "index.html" : u.slice(1))), `manca ${u}`);
  // «/» e non «/index.html» (Cloudflare lo rimanda a «/» con un 307: una risposta reindirizzata il browser la rifiuta per le pagine).
  assert.ok(!precarica.includes("/index.html"));
  // Né pittogrammi né licenze nel precaricamento (si prendono quando servono).
  assert.ok(precarica.every((u) => !u.startsWith("/img/") && !u.startsWith("/licenze/")));
  assert.ok(existsSync(path.join(a, "manifest.webmanifest")));
  // La versione cambia se cambia anche un solo file del programma, e resta uguale se non cambia niente.
  const versione = (d) => /const VERSIONE = "([0-9a-f]+)"/.exec(readFileSync(path.join(d, "sw.js"), "utf8"))[1];
  assert.notEqual(versione(a), versione(await una("due")));
  assert.equal(versione(a), versione(await una("uno")));
  // Le intestazioni del service worker e del manifesto: sempre ricontrollati.
  assert.match(readFileSync(path.join(a, "_headers"), "utf8"), /\/sw\.js\n  Cache-Control: public, max-age=0, must-revalidate/);
});

test("licenze del sito: elenco del sito (MarkIT), testi del codice, niente ISDT né «research purposes»", async () => {
  const dati = path.resolve(execFileSync("node", ["scripts/web-dati-prova.mjs"], { encoding: "utf8" }).trim());
  const ui = mkdtempSync(path.join(tmpdir(), "caa-ui-"));
  writeFileSync(path.join(ui, "index.html"), "x");
  const out = path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito");
  await costruisci({ dati, ui, out, pubblico: false });
  const lic = (f) => path.join(out, "licenze", f);
  const terze = readFileSync(lic("LICENZE-TERZE-PARTI.txt"), "utf8");
  assert.match(terze, /VERSIONE WEB/);
  assert.match(terze, /MarkIT/);
  for (const f of ["MarkIT-LICENSE.txt", "LICENSE-MIT.txt", "LICENSE-APACHE.txt", "LICENZE-DIPENDENZE-WEB.txt", "Morph-it-licenza.txt", "OFL-Lexend.txt"]) assert.ok(existsSync(lic(f)), f);
  assert.ok(!existsSync(lic("ISDT-LICENSE.txt")));
  for (const f of readdirSync(path.join(out, "licenze"))) assert.doesNotMatch(readFileSync(lic(f), "utf8"), /research purposes/i, f);
  assert.doesNotMatch(terze, /ISDT/);
  // I dati con un altro tagger (ISDT) non diventano un sito: licenze e crediti sarebbero sbagliati.
  const isdt = mkdtempSync(path.join(tmpdir(), "caa-isdt-"));
  cpSync(dati, isdt, { recursive: true });
  const man = JSON.parse(readFileSync(path.join(isdt, "manifest.json"), "utf8"));
  man.tagger.license = "CC BY-NC-SA 3.0 (UD Italian ISDT)";
  writeFileSync(path.join(isdt, "manifest.json"), JSON.stringify(man));
  await assert.rejects(() => costruisci({ dati: isdt, ui, out: path.join(mkdtempSync(path.join(tmpdir(), "caa-sito-")), "sito"), pubblico: false }), /non è addestrato su MarkIT/);
  // Il file con i testi delle licenze delle librerie contiene davvero i testi.
  const { libreriePerWeb, raccogliTestiLicenze } = await import("./licenze-dipendenze-web.mjs");
  const t = raccogliTestiLicenze(libreriePerWeb());
  assert.ok(t.testo.length > 100_000);
  assert.match(t.testo, /wasm-bindgen 0\.2\.\d+ — /);
  assert.match(t.testo, /Permission is hereby granted, free of charge/);
  assert.ok(t.senza <= 5, `librerie senza file di licenza: ${t.senza}`);
});
