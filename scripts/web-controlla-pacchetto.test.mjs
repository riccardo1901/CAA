// Il controllo del pacchetto deve davvero fermare ciò che dice di fermare (prove con pacchetti finti).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

function pacchetto(extra = {}) {
  const d = mkdtempSync(path.join(tmpdir(), "caa-pk-"));
  mkdirSync(path.join(d, "assets"));
  writeFileSync(path.join(d, "index.html"), "<!doctype html><title>x</title>");
  writeFileSync(path.join(d, "assets/worker-abc.js"), "1");
  writeFileSync(path.join(d, "assets/caa_web_bg-abc.wasm"), "\0asm");
  for (const [nome, testo] of Object.entries(extra)) writeFileSync(path.join(d, "assets", nome), testo);
  return d;
}
const controlla = (d) => spawnSync("node", ["scripts/web-controlla-pacchetto.mjs", d], { encoding: "utf8" });

test("un pacchetto pulito passa", () => {
  const r = controlla(pacchetto({ "app.js": 'const a = "https://www.w3.org/2000/svg"; fetch("/lessico/manifest.json");' }));
  assert.equal(r.status, 0, r.stderr);
});

for (const [nome, codice] of Object.entries({
  "new URL con indirizzo esterno": 'new URL("https://cdn.example.com/x.js")',
  "sendBeacon": 'navigator.sendBeacon("/x", "y")',
  "indirizzo in una variabile": 'const u = "https://tracker.example.net/p"; fetch(u + "?q=1")',
  "protocollo relativo": 'import("//cdn.example.org/m.js")',
  "WebSocket": 'new WebSocket("wss://x.example.com")',
  "localStorage": 'localStorage.setItem("a", "b")',
  "indexedDB": "indexedDB.open('db')",
  "cookie": 'document.cookie = "a=b"',
  "codice di Tauri": 'window.__TAURI_INTERNALS__.invoke("stampa_pdf")',
})) {
  test(`respinge: ${nome}`, () => {
    const r = controlla(pacchetto({ "app.js": codice }));
    assert.equal(r.status, 1, `doveva fallire: ${codice}`);
  });
}

test("respinge un CSS che carica un indirizzo esterno senza virgolette", () => {
  const r = controlla(pacchetto({ "s.css": "body{background:url(https://x.example.com/a.png)}" }));
  assert.equal(r.status, 1);
});

test("respinge un pacchetto senza worker o senza WebAssembly", () => {
  const d = mkdtempSync(path.join(tmpdir(), "caa-pk-"));
  writeFileSync(path.join(d, "index.html"), "x");
  assert.equal(controlla(d).status, 1);
});
