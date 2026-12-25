/** Lokaler Speicher im Browser. Ist er gesperrt oder voll, läuft die App ohne Speichern weiter. */
export type StorageKey = 'game' | 'seconds' | 'instant-check' | 'settings' | 'progress'

const PREFIX = 'sudoku-coach:'

export function load(key: StorageKey): unknown {
  try {
    const text = localStorage.getItem(PREFIX + key)
    return text === null ? null : JSON.parse(text)
  } catch {
    return null
  }
}

export function save(key: StorageKey, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Ohne Speicher bleibt das Spiel spielbar, es übersteht nur kein Neuladen.
  }
}
