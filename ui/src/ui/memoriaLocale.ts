// La memoria del browser per le piccole preferenze (dimensione dell'interfaccia, riquadro attorno ai simboli). Nell'app desktop è
// `localStorage`; **nella versione web non si scrive e non si legge niente** (decisione 9 di docs/VERSIONE-WEB.md: nessun dato
// nel browser): le scelte valgono finché la pagina è aperta. Tutto l'accesso a `localStorage` dell'interfaccia passa da qui.

export function leggiLocale(chiave: string): string | null {
  if (__CAA_WEB__) return null;
  try {
    return localStorage.getItem(chiave);
  } catch {
    return null;
  }
}

export function scriviLocale(chiave: string, valore: string): void {
  if (__CAA_WEB__) return;
  try {
    localStorage.setItem(chiave, valore);
  } catch {
    /* senza memoria del browser la scelta vale finché il programma è aperto */
  }
}

export function togliLocale(chiave: string): void {
  if (__CAA_WEB__) return;
  try {
    localStorage.removeItem(chiave);
  } catch {
    /* come sopra */
  }
}
