import { ALL, bit, CELLS, findConflicts, PEERS, type Grid } from './board'
import { TECHNIQUE_BY_ID, TECHNIQUES, type Level, type SolverState, type Step, type Technique } from './techniques'

/**
 * Startzustand: Kandidaten ergeben sich aus den gesetzten Ziffern.
 * `eliminated` nimmt zusätzlich Kandidaten heraus, die schon früher logisch ausgeschlossen wurden.
 */
export function createState(grid: Grid, eliminated?: readonly number[]): SolverState {
  const candidates = CELLS.map((c) =>
    grid[c] ? 0 : PEERS[c].reduce((mask, p) => (grid[p] ? mask & ~bit(grid[p]) : mask), ALL & ~(eliminated?.[c] ?? 0)),
  )
  return { values: [...grid], candidates }
}

/** Nächster logischer Schritt mit der einfachsten passenden Technik. */
export function findNextStep(state: SolverState, techniques: readonly Technique[] = TECHNIQUES): Step | null {
  for (const technique of techniques) {
    const { value } = technique.steps(state).next()
    if (value) return value
  }
  return null
}

/** Wendet einen Schritt auf den Zustand an (verändert ihn). */
export function applyStep(state: SolverState, step: Step): void {
  for (const { cell, digit } of step.placements) {
    state.values[cell] = digit
    state.candidates[cell] = 0
    for (const p of PEERS[cell]) state.candidates[p] &= ~bit(digit)
  }
  for (const { cell, digit } of step.eliminations) state.candidates[cell] &= ~bit(digit)
}

export interface LogicalSolution {
  solved: boolean
  values: number[]
  steps: Step[]
  /** Höchste benötigte Stufe; ohne Schritte 1 */
  level: Level
}

/**
 * Löst ein Rätsel ohne Raten. Gelingt das, ist die Lösung zugleich eindeutig,
 * weil jeder Schritt zwingend ist.
 */
export function solveLogically(grid: Grid, techniques: readonly Technique[] = TECHNIQUES): LogicalSolution {
  const state = createState(grid)
  const steps: Step[] = []
  let level: Level = 1
  for (let step = findNextStep(state, techniques); step; step = findNextStep(state, techniques)) {
    applyStep(state, step)
    steps.push(step)
    const used = TECHNIQUE_BY_ID[step.technique].level
    if (used > level) level = used
  }
  const solved = state.values.every((v) => v !== 0) && findConflicts(state.values).size === 0
  return { solved, values: state.values, steps, level }
}
