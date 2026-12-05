// Piattaforma (piano macOS, punto 5): su Mac le scorciatoie si mostrano con i simboli del Mac (⌘ ⇧ ⌥).
// I tasti funzionano già con ⌘ (metaKey è accettato ovunque): qui cambia solo come si SCRIVONO.

let forzata: boolean | null = null;

/** Per le prove: forza il risultato di èMac() (null = torna a leggere il browser). */
export function impostaMac(valore: boolean | null): void {
  forzata = valore;
}

/** Il programma gira su un Mac? (navigator.platform, con ripiego sullo userAgent; sostituibile nelle prove). */
export function èMac(): boolean {
  if (forzata !== null) return forzata;
  if (typeof navigator === "undefined") return false;
  return /^Mac/i.test(navigator.platform || "") || /\bMacintosh\b|\bMac OS X\b/.test(navigator.userAgent || "");
}

/** «Ctrl+Maiusc+U» → su Mac «⌘+⇧+U»; altrove il testo resta com'è. Restano i «+» tra i tasti. */
export function tastiVisibili(testo: string): string {
  if (!èMac()) return testo;
  return testo.replace(/\bCtrl\b/g, "⌘").replace(/\bMaiusc\b/g, "⇧").replace(/\bAlt\b/g, "⌥");
}
