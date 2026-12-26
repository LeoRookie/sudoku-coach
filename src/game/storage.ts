/** Lokaler Speicher im Browser. Ist er gesperrt oder voll, läuft die App ohne Speichern weiter. */
const PREFIX = 'sudoku-coach:'

export function readLocal(key: string): unknown {
  try {
    const text = localStorage.getItem(PREFIX + key)
    return text === null ? null : JSON.parse(text)
  } catch {
    return null
  }
}

export function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Ohne Speicher bleibt das Spiel spielbar, es übersteht nur kein Neuladen.
  }
}

export function removeLocal(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // siehe writeLocal
  }
}
