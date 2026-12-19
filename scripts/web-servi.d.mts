import type { Server } from "node:http";
export function leggiRegole(testo: string): Array<{ re: RegExp; headers: Array<[string, string]> }>;
export function avvia(cartella: string, porta: number): Promise<Server>;
