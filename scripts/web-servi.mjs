// Un piccolo server per provare il sito COSÌ COM'È (web/sito): serve i file e applica le regole di `_headers` come fa
// Cloudflare (tutte le regole che corrispondono, `*` = qualsiasi testo). Serve alle prove con le intestazioni vere
// (CSP, cache), non è pensato per altro. Uso: node scripts/web-servi.mjs [cartella] [porta]
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TIPI = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8", ".tsv": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json",
  ".gz": "application/gzip", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
};

/** Le regole di `_headers`: `[{ re, headers: [[nome, valore]] }]`. */
export function leggiRegole(testo) {
  const regole = [];
  let corrente = null;
  for (const riga of testo.split("\n")) {
    if (!riga.trim() || riga.trim().startsWith("#")) continue;
    if (!/^\s/.test(riga)) {
      const esc = riga.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
      corrente = { re: new RegExp(`^${esc}$`), headers: [] };
      regole.push(corrente);
    } else if (corrente) {
      const i = riga.indexOf(":");
      corrente.headers.push([riga.slice(0, i).trim(), riga.slice(i + 1).trim()]);
    }
  }
  return regole;
}

export function avvia(cartella, porta) {
  const radice = path.resolve(cartella);
  const regole = existsSync(path.join(radice, "_headers")) ? leggiRegole(readFileSync(path.join(radice, "_headers"), "utf8")) : [];
  const server = http.createServer((req, res) => {
    const [grezzo, ricerca = ""] = (req.url ?? "/").split("?");
    const url = decodeURIComponent(grezzo);
    // Come Cloudflare (`html_handling: "auto-trailing-slash"`, il predefinito): «/pagina.html» e «/cartella/index.html» rimandano
    // (307) all'indirizzo senza estensione; «/pagina» serve il file «pagina.html». Il service worker deve saperlo gestire.
    const senzaHtml = url.endsWith("/index.html") ? url.slice(0, -"index.html".length) : url.endsWith(".html") ? url.slice(0, -".html".length) : null;
    if (senzaHtml !== null) {
      res.statusCode = 307;
      res.setHeader("location", encodeURI(senzaHtml) + (ricerca ? `?${ricerca}` : ""));
      return res.end();
    }
    let rel = url.endsWith("/") ? `${url}index.html` : url;
    if (!path.extname(rel) && existsSync(path.join(radice, `${rel}.html`))) rel = `${rel}.html`;
    let file = path.join(radice, rel);
    // Come Cloudflare: i file di configurazione del sito non si servono.
    if (!file.startsWith(radice) || !existsSync(file) || statSync(file).isDirectory() || ["/_headers", "/_redirects"].includes(url)) {
      res.statusCode = 404;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      return res.end("non trovato");
    }
    const intest = new Map();
    for (const r of regole) {
      if (!r.re.test(url) && !r.re.test(rel)) continue;
      for (const [k, v] of r.headers) intest.set(k, intest.has(k) ? `${intest.get(k)}, ${v}` : v);
    }
    for (const [k, v] of intest) res.setHeader(k, v);
    res.setHeader("content-type", TIPI[path.extname(file)] ?? "application/octet-stream");
    res.setHeader("content-length", statSync(file).size);
    res.statusCode = 200;
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(porta, () => ok(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const porta = Number(process.argv[3] ?? 1424);
  await avvia(process.argv[2] ?? "web/sito", porta);
  console.log(`http://localhost:${porta}`);
}
