// Il client della versione web: stessa interfaccia (`EngineClient`) dell'app, ma il motore è un modulo WebAssembly in un
// worker (worker.ts). Niente documenti salvati, niente memoria, niente simboli personali, niente biblioteca: è uno
// strumento di lavoro immediato (si scrive, si esporta in PDF o si stampa) e non lascia dati nel browser.
import type { CandidateDto, CustomSymbol, EngineClient, EngineInfo, LockReq, ParaReq, Policy, TokenDto } from "../client";

type Risposta = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string; fatale?: boolean };

/** Il testo senza «surrogati» isolati (restano da un taglio a metà di un'emoji): JSON li scriverebbe in un modo che il motore rifiuta. */
function pulito(t: string): string {
  const w = (t as string & { toWellFormed?: () => string }).toWellFormed;
  if (typeof w === "function") return w.call(t);
  // Ripiego per i browser senza `toWellFormed` (iPad con Safari < 16.4: niente espressioni regolari con «lookbehind»).
  let out = "";
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const n = t.charCodeAt(i + 1);
      if (n >= 0xdc00 && n <= 0xdfff) {
        out += t[i] + t[i + 1];
        i++;
      } else out += "\ufffd";
    } else if (c >= 0xdc00 && c <= 0xdfff) out += "\ufffd";
    else out += t[i];
  }
  return out;
}
const parapulito = (p: ParaReq): ParaReq => ({ ...p, text: pulito(p.text) });

export interface WebClient extends EngineClient {
  /** Si risolve quando il lessico è scaricato e il motore pronto; si rifiuta se il lessico non è raggiungibile. */
  pronto: Promise<EngineInfo>;
  /** Chiude il worker. */
  chiudi(): void;
}

export function webClient(): WebClient {
  let worker: Worker | null = null;
  let seq = 0;
  const attese = new Map<number, { ok: (v: unknown) => void; err: (e: Error) => void }>();
  let info: Promise<EngineInfo> | null = null;

  const svuota = (e: Error): void => {
    for (const a of attese.values()) a.err(e);
    attese.clear();
  };
  const crea = (): Worker => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (ev: MessageEvent<Risposta>) => {
      const a = attese.get(ev.data.id);
      if (!a) return;
      attese.delete(ev.data.id);
      if (ev.data.ok) a.ok(ev.data.result);
      else {
        a.err(new Error(ev.data.error));
        if (ev.data.fatale) {
          // Il modulo si è fermato: si butta il worker (le altre richieste in corso falliscono) e il prossimo uso riparte.
          svuota(new Error("il motore si è fermato: riprova"));
          w.terminate();
          if (worker === w) {
            worker = null;
            info = null;
          }
        }
      }
    };
    // Un errore fuori dai messaggi (il modulo si è fermato): le richieste in corso falliscono e il prossimo uso riparte.
    w.onerror = (ev) => {
      svuota(new Error(ev.message || "il motore si è fermato"));
      w.terminate();
      if (worker === w) {
        worker = null;
        info = null;
      }
    };
    return w;
  };
  const chiama = <T>(msg: Record<string, unknown>): Promise<T> => {
    const w = (worker ??= crea());
    const id = ++seq;
    return new Promise<T>((ok, err) => {
      attese.set(id, { ok: ok as (v: unknown) => void, err });
      w.postMessage({ id, ...msg });
    });
  };
  /** Il motore è pronto (si ricrea se il worker si era fermato). */
  const avvia = (): Promise<EngineInfo> => {
    if (info) return info;
    const p: Promise<EngineInfo> = chiama<{ tagger: boolean; expressions: boolean; lexicon: string }>({ op: "init" }).then(
      (i) => ({ ok: true, dir: null, error: null, tagger: i.tagger, expressions: i.expressions, lexicon: i.lexicon }),
      (e: Error) => {
        // Solo se nel frattempo non è già ripartita un'altra avvio.
        if (info === p) info = null;
        throw e;
      },
    );
    info = p;
    return p;
  };
  const pronto = avvia();
  // Nessuno deve restare con un rifiuto non gestito se l'avvio fallisce (l'avviso lo mostra l'interfaccia).
  pronto.catch(() => undefined);

  const j = (v: unknown): string => JSON.stringify(v);
  const base = import.meta.env.BASE_URL;
  return {
    web: true,
    pronto,
    /** Libera il worker (e la memoria del lessico): si usa quando l'avvio fallisce e non si riprova. */
    chiudi: () => {
      svuota(new Error("il motore è stato chiuso"));
      worker?.terminate();
      worker = null;
      info = null;
    },
    symbolize: async (paras: ParaReq[], policy: Policy, locks: LockReq[]) => {
      await avvia();
      return chiama<TokenDto[][]>({ op: "symbolize", paras: j(paras.map(parapulito)), policy, locks: j(locks) });
    },
    alternatives: async (para, policy, locks, s, e) => {
      await avvia();
      return chiama<CandidateDto[]>({ op: "alternatives", para: j(parapulito(para)), policy, locks: j(locks), s, e });
    },
    search: async (query) => {
      await avvia();
      return chiama<CandidateDto[]>({ op: "search", query: pulito(query) });
    },
    // Niente simboli personali nella versione web.
    listCustom: async (): Promise<CustomSymbol[]> => [],
    importCustom: () => Promise.reject(new Error("I simboli personali non ci sono nella versione web.")),
    url: (picto) => `${base}img/${picto}.webp`,
  };
}
