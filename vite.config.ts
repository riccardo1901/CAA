import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { elencoImmagini, FILE_LESSICO, idImmagini, manifesto } from "./scripts/web-pacchetto-lib.mjs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as { version: string };

/** Solo per lo sviluppo e le prove della versione web: serve `/lessico/…` e `/img/…` dalla cartella dei dati (`CAA_WEB_DATA`,
 *  di solito `data/build`). Nel sito vero i file li prepara `scripts/web-pacchetto.mjs`. */
function datiWeb(dir: string): Plugin {
  const inverso = new Map<string, string>([["immagini.bin", "images"], ...Object.entries(FILE_LESSICO).map(([n, f]) => [f, n] as [string, string])]);
  const middleware = (req: { url?: string }, res: import("node:http").ServerResponse, next: () => void): void => {
    const url = (req.url ?? "").split("?")[0];
    const fine = (code: number, tipo: string, corpo?: Buffer | string): void => {
      res.statusCode = code;
      res.setHeader("content-type", tipo);
      res.end(corpo);
    };
    if (url === "/lessico/manifest.json") return fine(200, "application/json", JSON.stringify(manifesto(dir)));
    const l = /^\/lessico\/(.+)$/.exec(url);
    if (l && inverso.has(l[1])) {
      const nome = inverso.get(l[1])!;
      const buf = nome === "images" ? elencoImmagini(idImmagini(dir)) : existsSync(path.join(dir, l[1])) ? readFileSync(path.join(dir, l[1])) : null;
      return buf ? fine(200, "application/octet-stream", buf) : fine(404, "text/plain", "non trovato");
    }
    const i = /^\/img\/(\d+)\.webp$/.exec(url);
    if (i) {
      const f = path.join(dir, "arasaac/images", `${i[1]}.webp`);
      if (!existsSync(f)) return fine(404, "text/plain", "non trovato");
      res.statusCode = 200;
      res.setHeader("content-type", "image/webp");
      res.setHeader("content-length", statSync(f).size);
      createReadStream(f).pipe(res);
      return;
    }
    next();
  };
  return {
    name: "caa-dati-web",
    configureServer: (s) => void s.middlewares.use(middleware),
    configurePreviewServer: (s) => void s.middlewares.use(middleware),
  };
}

/** Solo nella versione web: il manifesto dell'app installabile e il colore della barra del browser. */
function manifestoWeb(): Plugin {
  return {
    name: "caa-manifesto-web",
    transformIndexHtml: () => [
      { tag: "link", attrs: { rel: "manifest", href: "/manifest.webmanifest" }, injectTo: "head" },
      { tag: "meta", attrs: { name: "theme-color", content: "#2456b3" }, injectTo: "head" },
    ],
  };
}

// Il frontend sta in ui/. App desktop: la build finisce in ui/dist (letta da Tauri). Versione web (`--mode web`): ui/dist-web.
export default defineConfig(({ mode }) => {
  const web = mode === "web";
  const dati = process.env.CAA_WEB_DATA;
  return {
    root: "ui",
    clearScreen: false,
    define: { __APP_VERSION__: JSON.stringify(pkg.version), __CAA_WEB__: JSON.stringify(web) },
    plugins: [...(web ? [manifestoWeb()] : []), ...(web && dati ? [datiWeb(path.resolve(dati))] : [])],
    server: { port: 1420, strictPort: true },
    worker: { format: "es" as const },
    build: { outDir: web ? "dist-web" : "dist", emptyOutDir: true, target: "es2021" },
  };
});
