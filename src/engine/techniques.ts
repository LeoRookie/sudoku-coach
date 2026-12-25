import {
  bit, BOXES, boxOf, CELLS, colOf, COLS, countBits, DIGITS, digitsOf, has, LINES, rowOf, ROWS, UNITS, type Unit,
} from './board'

/** Stand beim logischen Lösen: gesetzte Ziffern und verbliebene Kandidaten je Zelle. */
export interface SolverState {
  values: number[]
  candidates: number[]
}

export interface CellDigit {
  cell: number
  digit: number
}

export type TechniqueId =
  | 'hidden-single-box'
  | 'naked-single'
  | 'hidden-single-line'
  | 'pointing'
  | 'claiming'
  | 'naked-pair'
  | 'hidden-pair'
  | 'naked-triple'
  | 'hidden-triple'
  | 'naked-quad'

/**
 * Ein begründeter Lösungsschritt. Er enthält alles, was ein Hinweis später zeigen muss:
 * Technik, betroffene Regionen, auslösende Zellen und Ziffern sowie die Folge.
 */
export interface Step {
  technique: TechniqueId
  /** Zellen, die das Muster bilden */
  cells: number[]
  /** Ziffern, um die es geht */
  digits: number[]
  /** Regionen: zuerst die, in der das Muster liegt, danach ggf. die, in der es wirkt */
  units: Unit[]
  placements: CellDigit[]
  eliminations: CellDigit[]
}

/** 1 = leicht bis 4 = Experte; bestimmt die Schwierigkeit eines Rätsels. */
export type Level = 1 | 2 | 3 | 4

export interface Technique {
  id: TechniqueId
  name: string
  level: Level
  /** Findet die erste Anwendung, die das Brett tatsächlich weiterbringt. */
  find(state: SolverState): Step | null
}

const eliminationsFor = (state: SolverState, cells: readonly number[], mask: number): CellDigit[] =>
  cells.flatMap((cell) => digitsOf(state.candidates[cell] & mask).map((digit) => ({ cell, digit })))

function* combinations<T>(items: readonly T[], size: number, start = 0): Generator<T[]> {
  if (size === 0) {
    yield []
    return
  }
  for (let i = start; i <= items.length - size; i++) {
    for (const rest of combinations(items, size - 1, i + 1)) yield [items[i], ...rest]
  }
}

function nakedSingle(state: SolverState): Step | null {
  for (const cell of CELLS) {
    if (state.values[cell] || countBits(state.candidates[cell]) !== 1) continue
    const [digit] = digitsOf(state.candidates[cell])
    return {
      technique: 'naked-single', cells: [cell], digits: [digit], units: [],
      placements: [{ cell, digit }], eliminations: [],
    }
  }
  return null
}

const hiddenSingle = (technique: TechniqueId, units: readonly Unit[]) => (state: SolverState): Step | null => {
  for (const unit of units) {
    for (const digit of DIGITS) {
      const places = unit.cells.filter((c) => has(state.candidates[c], digit))
      if (places.length !== 1) continue
      return {
        technique, cells: places, digits: [digit], units: [unit],
        placements: [{ cell: places[0], digit }], eliminations: [],
      }
    }
  }
  return null
}

const regionOf = { row: rowOf, col: colOf, box: boxOf }

/** Alle Plätze einer Ziffer in einer Region liegen auch in einer zweiten Region. */
const lockedCandidates =
  (technique: TechniqueId, from: readonly Unit[], targets: (cell: number) => Unit[]) =>
  (state: SolverState): Step | null => {
    for (const unit of from) {
      for (const digit of DIGITS) {
        const places = unit.cells.filter((c) => has(state.candidates[c], digit))
        if (places.length < 2) continue
        for (const target of targets(places[0])) {
          if (!places.every((c) => regionOf[target.kind](c) === target.index)) continue
          const eliminations = eliminationsFor(state, target.cells.filter((c) => !places.includes(c)), bit(digit))
          if (eliminations.length > 0) {
            return { technique, cells: places, digits: [digit], units: [unit, target], placements: [], eliminations }
          }
        }
      }
    }
    return null
  }

/** n Zellen einer Region enthalten zusammen nur n Kandidaten. */
const nakedSubset = (technique: TechniqueId, size: number) => (state: SolverState): Step | null => {
  for (const unit of UNITS) {
    const open = unit.cells.filter((c) => {
      const n = countBits(state.candidates[c])
      return n >= 2 && n <= size
    })
    for (const cells of combinations(open, size)) {
      const mask = cells.reduce((m, c) => m | state.candidates[c], 0)
      if (countBits(mask) !== size) continue
      const eliminations = eliminationsFor(state, unit.cells.filter((c) => !cells.includes(c)), mask)
      if (eliminations.length > 0) {
        return { technique, cells, digits: digitsOf(mask), units: [unit], placements: [], eliminations }
      }
    }
  }
  return null
}

/** n Ziffern haben in einer Region zusammen nur n mögliche Zellen. */
const hiddenSubset = (technique: TechniqueId, size: number) => (state: SolverState): Step | null => {
  for (const unit of UNITS) {
    const placesOf = (digit: number) => unit.cells.filter((c) => has(state.candidates[c], digit))
    const open = DIGITS.filter((d) => {
      const n = placesOf(d).length
      return n >= 2 && n <= size
    })
    for (const digits of combinations(open, size)) {
      const cells = unit.cells.filter((c) => digits.some((d) => has(state.candidates[c], d)))
      if (cells.length !== size) continue
      const keep = digits.reduce((m, d) => m | bit(d), 0)
      const eliminations = eliminationsFor(state, cells, ~keep)
      if (eliminations.length > 0) {
        return { technique, cells, digits: [...digits], units: [unit], placements: [], eliminations }
      }
    }
  }
  return null
}

/**
 * Vom Einfachen zum Schweren. Der Solver nimmt immer die erste passende Technik,
 * neue Techniken (z. B. X-Wing) werden hier einfach ergänzt.
 */
export const TECHNIQUES: readonly Technique[] = [
  { id: 'hidden-single-box', name: 'Versteckter Single im Block', level: 1, find: hiddenSingle('hidden-single-box', BOXES) },
  { id: 'hidden-single-line', name: 'Versteckter Single in Zeile oder Spalte', level: 2, find: hiddenSingle('hidden-single-line', LINES) },
  { id: 'naked-single', name: 'Nackter Single', level: 2, find: nakedSingle },
  { id: 'pointing', name: 'Zeigende Kandidaten', level: 3, find: lockedCandidates('pointing', BOXES, (c) => [ROWS[rowOf(c)], COLS[colOf(c)]]) },
  { id: 'claiming', name: 'Block-Linien-Kandidaten', level: 3, find: lockedCandidates('claiming', LINES, (c) => [BOXES[boxOf(c)]]) },
  { id: 'naked-pair', name: 'Nacktes Paar', level: 4, find: nakedSubset('naked-pair', 2) },
  { id: 'hidden-pair', name: 'Verstecktes Paar', level: 4, find: hiddenSubset('hidden-pair', 2) },
  { id: 'naked-triple', name: 'Nacktes Tripel', level: 4, find: nakedSubset('naked-triple', 3) },
  { id: 'hidden-triple', name: 'Verstecktes Tripel', level: 4, find: hiddenSubset('hidden-triple', 3) },
  { id: 'naked-quad', name: 'Nacktes Quartett', level: 4, find: nakedSubset('naked-quad', 4) },
]

export const TECHNIQUE_BY_ID = Object.fromEntries(TECHNIQUES.map((t) => [t.id, t])) as Record<TechniqueId, Technique>
