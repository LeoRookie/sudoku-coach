import { describe, expect, test } from 'vitest'
import { seededRandom } from '../src/engine/random'
import { candidates, clashes, fillGrid, findStep, GAPS, generateKidsPuzzle, SHAPES, sharedUnit, solveBySteps, type Level, type Shape, type Size } from '../src/kids/engine'
import { afterEntry, restoreKids, starsFor, type KidsState } from '../src/kids/Kids'

/** Zählt alle Lösungen durch Ausprobieren, unabhängig vom Löser des Kindermodus. */
function countSolutions(shape: Shape, grid: number[]): number {
  const cell = grid.indexOf(0)
  if (cell === -1) return 1
  let count = 0
  for (const digit of candidates(shape, grid, cell)) {
    grid[cell] = digit
    count += countSolutions(shape, grid)
    grid[cell] = 0
  }
  return count
}

const isValid = (shape: Shape, grid: number[]) =>
  shape.units.every((unit) => new Set(unit.cells.map((c) => grid[c])).size === shape.size) && grid.every((d) => d >= 1 && d <= shape.size)

test('Formen: 4x4 mit Blöcken 2x2, 6x6 mit Blöcken aus 2 Zeilen und 3 Spalten', () => {
  expect(SHAPES[4].units).toHaveLength(12)
  expect(SHAPES[4].units.find((u) => u.kind === 'box' && u.index === 3)?.cells).toEqual([10, 11, 14, 15])
  expect(SHAPES[6].units).toHaveLength(18)
  expect(SHAPES[6].units.find((u) => u.kind === 'box' && u.index === 1)?.cells).toEqual([3, 4, 5, 9, 10, 11])
  expect(SHAPES[4].peers[0]).toHaveLength(7)
  expect(SHAPES[6].peers[0]).toHaveLength(12)
})

test('gefüllte Bretter halten alle Regeln ein', () => {
  for (const size of [4, 6] as Size[]) {
    for (let seed = 1; seed <= 20; seed++) expect(isValid(SHAPES[size], fillGrid(SHAPES[size], seededRandom(seed)))).toBe(true)
  }
})

describe('Lösungsschritte', () => {
  const shape = SHAPES[4]
  // 1 2 | 3 4
  // 3 4 | 1 2
  // 2 1 | 4 3
  // 4 3 | 2 1
  const full = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1]
  const without = (...cells: number[]) => full.map((d, i) => (cells.includes(i) ? 0 : d))

  test('Stufe 1: in einer Zeile fehlt nur noch eine Zahl', () => {
    expect(findStep(shape, without(2))).toMatchObject({ level: 1, cell: 2, digit: 3, unit: { kind: 'row', index: 0 } })
  })
  test('Stufe 2: in ein Feld passt nur eine Zahl', () => {
    // Der Block oben links ist leer: zwei Zeilen, zwei Spalten und ein Block mit je mehr als einer Lücke.
    const grid = without(0, 1, 4, 5)
    expect(findStep(shape, grid, 1)).toBeNull()
    expect(findStep(shape, grid, 2)).toMatchObject({ level: 2, unit: null })
  })
  test('ohne Lücken oder ohne erkennbaren Schritt gibt es keinen Schritt', () => {
    expect(findStep(shape, full)).toBeNull()
    expect(findStep(shape, new Array(16).fill(0))).toBeNull()
  })
  test('Konflikte und gemeinsame Bereiche', () => {
    expect(clashes(shape, full, 5, 1)).toEqual([0, 6, 9])
    expect(sharedUnit(shape, 5, 6)).toMatchObject({ kind: 'row', index: 1 })
    expect(sharedUnit(shape, 5, 9)).toMatchObject({ kind: 'col', index: 1 })
    expect(sharedUnit(shape, 0, 5)).toMatchObject({ kind: 'box', index: 0 })
    expect(sharedUnit(shape, 0, 15)).toBeNull()
  })
})

describe.each([4, 6] as Size[])('Rätsel %ix%i', (size) => {
  test.each([1, 2, 3] as Level[])('Stufe %i: eindeutig, mit den erlaubten Schritten lösbar, genug Lücken', (level) => {
    const shape = SHAPES[size]
    let gapsTotal = 0
    for (let seed = 1; seed <= 40; seed++) {
      const puzzle = generateKidsPuzzle(size, level, seededRandom(seed * 977 + size + level))
      expect(isValid(shape, puzzle.solution)).toBe(true)
      expect(puzzle.givens.every((d, i) => d === 0 || d === puzzle.solution[i])).toBe(true)
      expect(solveBySteps(shape, puzzle.givens, level)).toEqual(puzzle.solution)
      expect(countSolutions(shape, [...puzzle.givens])).toBe(1)
      const gaps = puzzle.givens.filter((d) => d === 0).length
      expect(gaps).toBeLessThanOrEqual(GAPS[size][level])
      expect(gaps).toBeGreaterThanOrEqual(GAPS[size][1] - 1)
      gapsTotal += gaps
    }
    console.log(`${size}x${size} Stufe ${level}: im Mittel ${(gapsTotal / 40).toFixed(1)} von höchstens ${GAPS[size][level]} Lücken`)
  })
})

describe('Sterne', () => {
  /** Ein Rätsel, dem nur noch die letzte Zahl fehlt. */
  const almostDone = (size: Size, level: Level, solved: number, stars: number): { state: KidsState; cell: number } => {
    const puzzle = generateKidsPuzzle(size, level, seededRandom(7))
    const cell = puzzle.givens.indexOf(0)
    return { state: { puzzle, values: puzzle.solution.map((d, i) => (i === cell ? 0 : d)), solved, stars }, cell }
  }

  test.each([1, 2, 3] as Level[])('ein gelöstes Rätsel der Stufe %i bringt so viele Sterne wie die Stufe', (level) => {
    const { state, cell } = almostDone(6, level, 2, 5)
    expect(starsFor(level)).toBe(level)
    expect(afterEntry(state, cell, state.puzzle.solution[cell])).toMatchObject({ solved: 3, stars: 5 + level })
  })
  test('eine falsche oder gelöschte Zahl bringt keine Sterne', () => {
    const { state, cell } = almostDone(4, 3, 2, 5)
    const wrong = (state.puzzle.solution[cell] % 4) + 1
    expect(afterEntry(state, cell, wrong)).toMatchObject({ solved: 2, stars: 5 })
    expect(afterEntry(afterEntry(state, cell, wrong), cell, 0)).toMatchObject({ solved: 2, stars: 5, values: state.values })
  })
  test('ein Stand aus der Zeit vor den Sternen behält je gelöstem Rätsel einen Stern', () => {
    const { state } = almostDone(4, 1, 4, 0)
    const { stars: _stars, ...old } = state
    expect(restoreKids(old)).toMatchObject({ solved: 4, stars: 4 })
    expect(restoreKids({ ...old, stars: 9 })).toMatchObject({ solved: 4, stars: 9 })
    expect(restoreKids({ ...old, stars: -1 })).toMatchObject({ solved: 4, stars: 4 })
  })
})
