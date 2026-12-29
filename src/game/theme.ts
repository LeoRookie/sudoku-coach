import { readLocal, writeLocal } from './storage'

/** Farbschemata der App. Die Farbwerte selbst stehen in `src/ui/styles.css` unter `[data-theme=…]`. */
export type Theme = 'light' | 'beige' | 'dark' | 'apricot'

export const THEMES: readonly { id: Theme; name: string }[] = [
  { id: 'light', name: 'Hell' },
  { id: 'beige', name: 'Beige' },
  { id: 'dark', name: 'Dunkel' },
  { id: 'apricot', name: 'Apricot' },
]

export const isTheme = (value: unknown): value is Theme => THEMES.some((theme) => theme.id === value)

/** Ohne eigene Wahl richtet sich die App nach dem Gerät: Dunkel im Dunkelmodus, sonst Apricot. */
export function deviceTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'apricot'
}

/** Das zuletzt auf diesem Gerät genutzte Schema; gilt, bevor ein Profil geladen ist. */
export function rememberedTheme(): Theme | null {
  const stored = readLocal('theme')
  return isTheme(stored) ? stored : null
}

/** Stellt das Farbschema der Seite ein; `null` folgt dem Gerät. */
export function applyTheme(theme: Theme | null): void {
  const root = document.documentElement
  if (theme) root.dataset.theme = theme
  else delete root.dataset.theme
  writeLocal('theme', theme)
  // Färbt die Leiste des Browsers passend zum Hintergrund.
  const ground = getComputedStyle(document.body).backgroundColor
  if (!ground.endsWith(', 0)')) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', ground)
}
