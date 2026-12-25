import { describe, expect, test } from 'vitest'
import { bit, BOXES, CELLS, COLS, findConflicts, has, parseGrid, ROWS } from '../src/engine/board'
import { DIFFICULTIES, generatePuzzle } from '../src/engine/generator'
import { seededRandom } from '../src/engine/random'
import { findSolutions, hasUniqueSolution } from '../src/engine/search'
import { applyStep, createState, findNextStep, solveLogically } from '../src/engine/solver'
import { TECHNIQUE_BY_ID, type SolverState, type TechniqueId } from '../src/engine/techniques'

const PUZZLE = parseGrid('530070000600195000098000060800060003400803001700020006060000280000419005000080079')
const SOLUTION = parseGrid('534678912672195348198342567859761423426853791713924856961537284287419635345286179')
const EMPTY = new Array<number>(81).fill(0)

describe('Suche', () => {
  test('findet die Lösung eines bekannten Rätsels', () => {
    expect(findSolutions(PUZZLE, 2)).toEqual([SOLUTION])
    expect(hasUniqueSolution(PUZZLE)).toBe(true)
  })
  test('erkennt mehrdeutige und unlösbare Bretter', () => {
    expect(findSolutions(EMPTY, 2)).toHaveLength(2)
    expect(hasUniqueSolution(EMPTY)).toBe(false)
    const broken = [...PUZZLE]
    broken[2] = 5
    expect(findSolutions(broken, 2)).toEqual([])
  })
})

describe('Logischer Solver', () => {
  test('löst ein bekanntes Rätsel ohne Raten', () => {
    const result = solveLogically(PUZZLE)
    expect(result.solved).toBe(true)
    expect(result.values).toEqual(SOLUTION)
  })
  test('meldet ein nicht lösbares Brett als ungelöst', () => {
    expect(solveLogically(EMPTY)).toMatchObject({ solved: false, steps: [] })
  })
})

/** Leeres Brett, auf dem einzelne Kandidaten gezielt gestrichen sind. */
function stateWith(edit: (remove: (cells: readonly number[], digits: number[]) => void) => void): SolverState {
  const state = createState(EMPTY)
  edit((cells, digits) => {
    for (const c of cells) for (const d of digits) state.candidates[c] &= ~bit(d)
  })
  return state
}
const without = (cells: readonly number[], ...skip: number[]) => cells.filter((c) => !skip.includes(c))
const find = (id: TechniqueId, state: SolverState) => findNextStep(state, [TECHNIQUE_BY_ID[id]])
const cellsOf = (list: { cell: number }[]) => [...new Set(list.map((e) => e.cell))].sort((a, b) => a - b)

describe('Techniken erkennen ihr Muster', () => {
  test('Versteckter Single im Block und in der Zeile', () => {
    const inBox = stateWith((remove) => remove(without(BOXES[4].cells, 40), [7]))
    expect(find('hidden-single-box', inBox)?.placements).toEqual([{ cell: 40, digit: 7 }])
    const inRow = stateWith((remove) => remove(without(ROWS[2].cells, 20), [3]))
    expect(find('hidden-single-line', inRow)?.placements).toEqual([{ cell: 20, digit: 3 }])
  })
  test('Nackter Single', () => {
    const state = stateWith((remove) => remove([10], [1, 2, 3, 4, 5, 6, 7, 8]))
    expect(find('naked-single', state)?.placements).toEqual([{ cell: 10, digit: 9 }])
  })
  test('Zeigende Kandidaten streichen im Rest der Zeile', () => {
    const state = stateWith((remove) => remove(without(BOXES[0].cells, 0, 1), [5]))
    const step = find('pointing', state)
    expect(step?.units.map((u) => u.kind)).toEqual(['box', 'row'])
    expect(step?.eliminations).toEqual([3, 4, 5, 6, 7, 8].map((cell) => ({ cell, digit: 5 })))
  })
  test('Block-Linien-Kandidaten streichen im Rest des Blocks', () => {
    const state = stateWith((remove) => remove(without(COLS[0].cells, 0, 9), [5]))
    const step = find('claiming', state)
    expect(cellsOf(step!.eliminations)).toEqual([1, 2, 10, 11, 19, 20])
  })
  test.each([
    ['naked-pair', 2],
    ['naked-triple', 3],
    ['naked-quad', 4],
  ] as const)('%s', (id, size) => {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    const cells = [0, 3, 6, 8].slice(0, size)
    const state = stateWith((remove) => remove(cells, digits.slice(size)))
    const step = find(id, state)
    expect(step).toMatchObject({ cells, digits: digits.slice(0, size) })
    expect(cellsOf(step!.eliminations)).toEqual(without(ROWS[0].cells, ...cells))
  })
  test.each([
    ['hidden-pair', 2],
    ['hidden-triple', 3],
  ] as const)('%s', (id, size) => {
    const digits = [1, 2, 3].slice(0, size)
    const cells = [0, 3, 6].slice(0, size)
    const state = stateWith((remove) => remove(without(ROWS[0].cells, ...cells), digits))
    const step = find(id, state)
    expect(step).toMatchObject({ cells, digits })
    expect(cellsOf(step!.eliminations)).toEqual(cells)
    expect(step!.eliminations.every((e) => e.digit > size)).toBe(true)
  })
})

describe('Generator', () => {
  test.each(DIFFICULTIES)('$name: eindeutig, passende Stufe, jeder Schritt korrekt', ({ id, level, minClues }) => {
    const random = seededRandom(2026)
    for (let i = 0; i < 8; i++) {
      const { givens, solution } = generatePuzzle(id, random)
      expect(findConflicts(solution).size).toBe(0)
      expect(findSolutions(givens, 2)).toEqual([solution])
      expect(givens.filter(Boolean).length).toBeGreaterThanOrEqual(minClues)
      expect(CELLS.every((c) => (givens[c] === 0) === (givens[80 - c] === 0))).toBe(true)

      const result = solveLogically(givens)
      expect(result).toMatchObject({ solved: true, level })
      // Kein Schritt darf je einen Kandidaten streichen, der zur Lösung gehört.
      const state = createState(givens)
      for (const step of result.steps) {
        expect(step.placements.every((p) => solution[p.cell] === p.digit)).toBe(true)
        expect(step.eliminations.some((e) => solution[e.cell] === e.digit)).toBe(false)
        expect(step.eliminations.every((e) => has(state.candidates[e.cell], e.digit))).toBe(true)
        applyStep(state, step)
      }
    }
  }, 60_000)
  test('gleicher Startwert ergibt das gleiche Rätsel', () => {
    expect(generatePuzzle('mittel', seededRandom(5))).toEqual(generatePuzzle('mittel', seededRandom(5)))
  })
})
