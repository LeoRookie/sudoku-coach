import { ALL, boxOf, CELLS, colOf, countBits, digitsOf, findConflicts, rowOf, bit, type Grid } from './board'
import { shuffle, type Random } from './random'

/**
 * Vollständige Suche (Backtracking). Sie erklärt nichts, liefert aber sicher alle Lösungen
 * und dient deshalb als Prüfinstanz für die Eindeutigkeit.
 * Bricht ab, sobald `limit` Lösungen gefunden sind.
 */
export function findSolutions(grid: Grid, limit: number, random?: Random): number[][] {
  if (findConflicts(grid).size > 0) return []
  const work = [...grid]
  const rows = new Array<number>(9).fill(0)
  const cols = new Array<number>(9).fill(0)
  const boxes = new Array<number>(9).fill(0)
  const toggle = (cell: number, mask: number) => {
    rows[rowOf(cell)] ^= mask
    cols[colOf(cell)] ^= mask
    boxes[boxOf(cell)] ^= mask
  }
  for (const c of CELLS) if (work[c]) toggle(c, bit(work[c]))

  const solutions: number[][] = []
  const visit = () => {
    // Immer die Zelle mit den wenigsten Möglichkeiten zuerst.
    let best = -1
    let bestMask = 0
    let bestCount = 10
    for (const c of CELLS) {
      if (work[c]) continue
      const mask = ALL & ~(rows[rowOf(c)] | cols[colOf(c)] | boxes[boxOf(c)])
      const count = countBits(mask)
      if (count < bestCount) [best, bestMask, bestCount] = [c, mask, count]
      if (count <= 1) break
    }
    if (best === -1) {
      solutions.push([...work])
      return
    }
    const digits = digitsOf(bestMask)
    for (const d of random ? shuffle(digits, random) : digits) {
      work[best] = d
      toggle(best, bit(d))
      visit()
      toggle(best, bit(d))
      work[best] = 0
      if (solutions.length >= limit) return
    }
  }
  visit()
  return solutions
}

export const hasUniqueSolution = (grid: Grid) => findSolutions(grid, 2).length === 1
