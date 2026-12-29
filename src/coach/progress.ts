import { TECHNIQUES, type TechniqueId } from '../engine/techniques'

/** So viele selbst gelöste Übungen gelten als sicher beherrscht. */
export const GOAL = 5

/** Gelöste Übungen je Technik */
export type Progress = Partial<Record<TechniqueId, number>>

/** Prüft einen gespeicherten Lernfortschritt; Unlesbares wird verworfen. */
export function parseProgress(stored: unknown): Progress {
  if (typeof stored !== 'object' || stored === null) return {}
  const values = stored as Record<string, unknown>
  return Object.fromEntries(
    TECHNIQUES.flatMap(({ id }) => {
      const n = values[id]
      return typeof n === 'number' && Number.isInteger(n) && n > 0 ? [[id, n]] : []
    }),
  )
}
