import { load } from './storage'

export interface Settings {
  instantCheck: boolean
  markDuplicates: boolean
  highlightRegions: boolean
  highlightSame: boolean
  lockComplete: boolean
  cleanNotes: boolean
  cellPad: boolean
}

export const SETTINGS: readonly { key: keyof Settings; name: string; description: string; default: boolean }[] = [
  { key: 'instantCheck', name: 'Fehler sofort zeigen', description: 'Markiert jede Ziffer, die nicht zur Lösung passt. Ohne diese Option prüfst du auf Knopfdruck.', default: true },
  { key: 'markDuplicates', name: 'Doppelte Ziffern markieren', description: 'Markiert Ziffern, die in Zeile, Spalte oder Block zweimal stehen.', default: true },
  { key: 'highlightRegions', name: 'Zeile, Spalte und Block hervorheben', description: 'Hebt die Bereiche der ausgewählten Zelle hervor.', default: true },
  { key: 'highlightSame', name: 'Gleiche Ziffern hervorheben', description: 'Hebt alle Zellen und Notizen mit der Ziffer der ausgewählten Zelle hervor.', default: true },
  { key: 'lockComplete', name: 'Vollständige Ziffern sperren', description: 'Sperrt eine Zifferntaste, sobald die Ziffer neunmal auf dem Brett steht.', default: true },
  { key: 'cleanNotes', name: 'Notizen automatisch aufräumen', description: 'Entfernt eine eingetragene Ziffer aus den Notizen in Zeile, Spalte und Block.', default: true },
  { key: 'cellPad', name: 'Ziffernblock am Feld', description: 'Ein zweiter Tipp auf die ausgewählte Zelle öffnet dort einen Ziffernblock für Ziffern und Notizen.', default: false },
]

/** Gespeicherte Werte überschreiben die Vorgaben, Unbekanntes wird ignoriert. */
export function loadSettings(): Settings {
  const stored = load('settings')
  const values: Partial<Record<string, unknown>> = typeof stored === 'object' && stored !== null ? stored : {}
  // Früher gab es nur diese eine Option unter eigenem Schlüssel.
  const legacy: Partial<Record<string, unknown>> = load('instant-check') === false ? { instantCheck: false } : {}
  return Object.fromEntries(
    SETTINGS.map((setting) => {
      const value = values[setting.key] ?? legacy[setting.key]
      return [setting.key, typeof value === 'boolean' ? value : setting.default]
    }),
  ) as unknown as Settings
}
