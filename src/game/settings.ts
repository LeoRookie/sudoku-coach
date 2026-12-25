import { load } from './storage'

export interface Settings {
  instantCheck: boolean
  markDuplicates: boolean
  highlightRegions: boolean
  highlightSame: boolean
  lockComplete: boolean
  cleanNotes: boolean
}

export const SETTINGS: readonly { key: keyof Settings; name: string; description: string }[] = [
  { key: 'instantCheck', name: 'Fehler sofort zeigen', description: 'Markiert jede Ziffer, die nicht zur Lösung passt. Ohne diese Option prüfst du auf Knopfdruck.' },
  { key: 'markDuplicates', name: 'Doppelte Ziffern markieren', description: 'Markiert Ziffern, die in Zeile, Spalte oder Block zweimal stehen.' },
  { key: 'highlightRegions', name: 'Zeile, Spalte und Block hervorheben', description: 'Hebt die Bereiche der ausgewählten Zelle hervor.' },
  { key: 'highlightSame', name: 'Gleiche Ziffern hervorheben', description: 'Hebt alle Zellen und Notizen mit der Ziffer der ausgewählten Zelle hervor.' },
  { key: 'lockComplete', name: 'Vollständige Ziffern sperren', description: 'Sperrt eine Zifferntaste, sobald die Ziffer neunmal auf dem Brett steht.' },
  { key: 'cleanNotes', name: 'Notizen automatisch aufräumen', description: 'Entfernt eine eingetragene Ziffer aus den Notizen in Zeile, Spalte und Block.' },
]

/** Alles eingeschaltet; gespeicherte Werte überschreiben das, Unbekanntes wird ignoriert. */
export function loadSettings(): Settings {
  const stored = load('settings')
  const values: Partial<Record<string, unknown>> = typeof stored === 'object' && stored !== null ? stored : {}
  // Früher gab es nur diese eine Option unter eigenem Schlüssel.
  const legacy: Partial<Record<string, unknown>> = load('instant-check') === false ? { instantCheck: false } : {}
  return Object.fromEntries(SETTINGS.map(({ key }) => [key, (values[key] ?? legacy[key]) !== false])) as unknown as Settings
}
