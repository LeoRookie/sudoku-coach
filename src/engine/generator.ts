import { CELLS, type Grid } from './board'
import { shuffle, type Random } from './random'
import { findSolutions, hasUniqueSolution } from './search'
import { solveLogically } from './solver'
import { TECHNIQUES, type Level } from './techniques'

export type Difficulty = 'leicht' | 'mittel' | 'schwer' | 'experte'

interface DifficultySpec {
  id: Difficulty
  name: string
  description: string
  level: Level
  /** So viele Vorgaben bleiben mindestens stehen. */
  minClues: number
}

/** Die Schwierigkeit richtet sich nach der schwersten benötigten Technik, nicht nach der Zahl der Vorgaben. */
export const DIFFICULTIES: readonly DifficultySpec[] = [
  { id: 'leicht', name: 'Leicht', description: 'Es genügt, Block für Block zu schauen.', level: 1, minClues: 36 },
  { id: 'mittel', name: 'Mittel', description: 'Auch Zeilen, Spalten und einzelne Zellen zählen.', level: 2, minClues: 28 },
  { id: 'schwer', name: 'Schwer', description: 'Notizen helfen: Kandidaten wirken über Blockgrenzen hinweg.', level: 3, minClues: 0 },
  { id: 'experte', name: 'Experte', description: 'Verlangt Paare, Drillinge oder Vierlinge in den Notizen.', level: 4, minClues: 0 },
]

export const isDifficulty = (value: unknown): value is Difficulty => DIFFICULTIES.some((d) => d.id === value)
export const difficultySpec = (id: Difficulty) => DIFFICULTIES.find((d) => d.id === id)!

export interface Puzzle {
  givens: number[]
  solution: number[]
  difficulty: Difficulty
}

/**
 * Entfernt punktsymmetrisch Ziffern aus einem gelösten Brett, solange das Rätsel lösbar bleibt.
 * Zuerst wird mit den leichteren Techniken ausgereizt, was geht. Erst dann kommt die Zielstufe dazu:
 * Was sich jetzt noch entfernen lässt, macht deren Techniken zwingend nötig.
 */
function carve(solution: Grid, spec: DifficultySpec, random: Random): number[] {
  const givens = [...solution]
  let clues = 81
  let cells = shuffle(CELLS.slice(0, 41), random)
  for (const level of spec.level > 1 ? [spec.level - 1, spec.level] : [spec.level]) {
    const allowed = TECHNIQUES.filter((t) => t.level <= level)
    cells = cells.filter((cell) => {
      const pair = new Set([cell, 80 - cell])
      if (clues - pair.size < spec.minClues) return true
      for (const c of pair) givens[c] = 0
      if (solveLogically(givens, allowed).solved) {
        clues -= pair.size
        return false
      }
      for (const c of pair) givens[c] = solution[c]
      return true
    })
  }
  return givens
}

/** Erzeugt ein eindeutig lösbares Rätsel, das genau die gewünschte Stufe verlangt. */
export function generatePuzzle(difficulty: Difficulty, random: Random = Math.random): Puzzle {
  const spec = difficultySpec(difficulty)
  for (;;) {
    const [solution] = findSolutions(new Array<number>(81).fill(0), 1, random)
    const givens = carve(solution, spec, random)
    if (solveLogically(givens).level === spec.level && hasUniqueSolution(givens)) {
      return { givens, solution, difficulty }
    }
  }
}
