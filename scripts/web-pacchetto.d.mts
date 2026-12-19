export const LIMITE_FILE: number;
export const LIMITE_BYTE_PER_FILE: number;
export const AVVISO_FILE: number;
export function intestazioni(o: { pubblico: boolean }): string;
export function controllaLimiti(dir: string, o?: { limiteFile?: number; limiteByte?: number }): { files: number; piuGrande: { size: number; file: string }; totale: number; avvisi: string[]; errori: string[] };
export function costruisci(o: { dati: string; ui: string; out: string; pubblico: boolean; testiLicenze?: boolean }): Promise<{ manifesto: { schema: number; build_id: string; files: Record<string, string> }; immagini: number }>;
export function controllaUscita(out: string, o: { dati: string; ui: string; cwd: string }): void;
export function scriviServiceWorker(out: string, radice: string): { versione: string; file: number } | undefined;
export function controllaLicenzeDelTagger(dati: string, out: string): void;
