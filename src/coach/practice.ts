import { CELLS, DIGITS, parseGrid, type Grid } from '../engine/board'
import { shuffle, type Random } from '../engine/random'
import { findSolutions } from '../engine/search'
import { createState } from '../engine/solver'
import { TECHNIQUE_BY_ID, type SolverState, type Step, type TechniqueId } from '../engine/techniques'
import { POSITIONS } from './positions'

/** Eine Übungsstellung: In ihr lässt sich die Technik mindestens einmal anwenden. */
export interface Exercise {
  technique: TechniqueId
  values: number[]
  solution: number[]
  state: SolverState
  /** Alle Anwendungen der Technik in dieser Stellung */
  steps: Step[]
}

/** Bei diesen Techniken trägt man eine Ziffer ein, bei den übrigen sucht man die Zellen des Musters. */
export const isPlacement = (id: TechniqueId) => id.includes('single')
/** Ab den Kandidaten-Techniken blendet die Übung alle Kandidaten ein. */
export const showsCandidates = (id: TechniqueId) => !isPlacement(id)

/**
 * Spiegelt das Brett und vertauscht die Ziffern. Das ergibt ein gleichwertiges Sudoku,
 * sieht aber jedes Mal anders aus.
 */
export function disguise(grid: Grid, random: Random): number[] {
  const digits = [0, ...shuffle(DIGITS, random)]
  const [transpose, flipRows, flipCols] = [random() < 0.5, random() < 0.5, random() < 0.5]
  const out = new Array<number>(81)
  for (const cell of CELLS) {
    let [row, col] = [Math.floor(cell / 9), cell % 9]
    if (transpose) [row, col] = [col, row]
    if (flipRows) row = 8 - row
    if (flipCols) col = 8 - col
    out[row * 9 + col] = digits[grid[cell]]
  }
  return out
}

export function exerciseFrom(technique: TechniqueId, values: number[]): Exercise {
  const state = createState(values)
  const [solution] = findSolutions(values, 1)
  return { technique, values, solution, state, steps: [...TECHNIQUE_BY_ID[technique].steps(state)] }
}

export const positionCount = (technique: TechniqueId) => POSITIONS[technique].length

/** Übung aus dem Vorrat; ohne `random` unverändert (für das Beispiel in der Lektion). */
export function createExercise(technique: TechniqueId, index: number, random?: Random): Exercise {
  const grid = parseGrid(POSITIONS[technique][index % POSITIONS[technique].length])
  return exerciseFrom(technique, random ? disguise(grid, random) : grid)
}

/** Eingetragene Ziffer: richtig mit dieser Technik, richtig auf anderem Weg oder falsch. */
export function checkPlacement(exercise: Exercise, cell: number, digit: number): Step | 'other' | 'wrong' {
  const step = exercise.steps.find((s) => s.placements.some((p) => p.cell === cell && p.digit === digit))
  return step ?? (exercise.solution[cell] === digit ? 'other' : 'wrong')
}

/** Ausgewählte Zellen: Treffer, wenn sie genau ein Muster der Technik bilden. */
export function checkCells(exercise: Exercise, cells: ReadonlySet<number>): Step | null {
  return exercise.steps.find((s) => s.cells.length === cells.size && s.cells.every((c) => cells.has(c))) ?? null
}
