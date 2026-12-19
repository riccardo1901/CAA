export const FILE_LESSICO: Record<string, string>;
export function idImmagini(dir: string): number[];
export function elencoImmagini(ids: number[]): Buffer;
export function leggiFile(dir: string, nome: string): Buffer | null;
export function impronta(buf: Buffer): string;
export function nomeConImpronta(rel: string, buf: Buffer): string;
export function buildId(dir: string): string;
export function manifesto(dir: string, conImpronta?: boolean): { schema: number; build_id: string; files: Record<string, string> };
