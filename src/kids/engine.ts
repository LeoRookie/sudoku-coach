import { seededRandom, shuffle, type Random } from '../engine/random'

/**
 * Kleine Bretter für Kinder: 4x4 (Blöcke 2x2) und 6x6 (Blöcke 2 Zeilen x 3 Spalten).
 * Eigenständig und bewusst einfach gehalten; das 9x9-Spiel in `src/engine` bleibt davon unberührt.
 * Zellen sind zeilenweise nummeriert, 0 steht für ein leeres Feld.
 */
export type Size = 4 | 6
/** 1 = nur „hier fehlt noch eine Zahl“, 2 = dazu „in dieses Feld passt nur eine Zahl“, 3 = dazu „die Zahl hat nur einen Platz“ */
export type Level = 1 | 2 | 3
export type UnitKind = 'row' | 'col' | 'box'

export interface Unit {
  kind: UnitKind
  index: number
  cells: readonly number[]
}

export interface Shape {
  size: Size
  boxRows: number
  boxCols: number
  units: readonly Unit[]
  /** Je Zelle alle Zellen, die Zeile, Spalte oder Block mit ihr teilen */
  peers: readonly (readonly number[])[]
}

function makeShape(size: Size, boxRows: number, boxCols: number): Shape {
  const cells = Array.from({ length: size * size }, (_, i) => i)
  const row = (c: number) => Math.floor(c / size)
  const col = (c: number) => c % size
  const box = (c: number) => Math.floor(row(c) / boxRows) * boxRows + Math.floor(col(c) / boxCols)
  const group = (kind: UnitKind, of: (c: number) => number): Unit[] =>
    Array.from({ length: size }, (_, index) => ({ kind, index, cells: cells.filter((c) => of(c) === index) }))
  const units = [...group('row', row), ...group('col', col), ...group('box', box)]
  const peers = cells.map((a) => cells.filter((b) => a !== b && (row(a) === row(b) || col(a) === col(b) || box(a) === box(b))))
  return { size, boxRows, boxCols, units, peers }
}

export const SHAPES: Record<Size, Shape> = { 4: makeShape(4, 2, 2), 6: makeShape(6, 2, 3) }
export const isSize = (value: unknown): value is Size => value === 4 || value === 6
export const isLevel = (value: unknown): value is Level => value === 1 || value === 2 || value === 3

/** Zahlen, die in einem leeren Feld noch möglich sind. */
export function candidates(shape: Shape, grid: readonly number[], cell: number): number[] {
  const used = new Set(shape.peers[cell].map((p) => grid[p]))
  return Array.from({ length: shape.size }, (_, i) => i + 1).filter((d) => !used.has(d))
}

/** Ein Lösungsschritt, den ein Kind nachvollziehen kann. */
export interface Step {
  level: Level
  cell: number
  digit: number
  /** Die Zeile, die Spalte oder der Block, an dem man den Schritt sieht (bei Stufe 2: keine) */
  unit: Unit | null
}

/** Sucht den einfachsten nächsten Schritt bis zur angegebenen Stufe. */
export function findStep(shape: Shape, grid: readonly number[], maxLevel: Level = 3): Step | null {
  // Stufe 1: In einer Zeile, einer Spalte oder einem Block fehlt nur noch eine Zahl.
  for (const unit of shape.units) {
    const empty = unit.cells.filter((c) => grid[c] === 0)
    if (empty.length === 1) {
      const [digit] = candidates(shape, grid, empty[0])
      if (digit) return { level: 1, cell: empty[0], digit, unit }
    }
  }
  if (maxLevel < 2) return null
  // Stufe 2: In ein Feld passt nur noch eine Zahl.
  for (let cell = 0; cell < grid.length; cell++) {
    if (grid[cell] !== 0) continue
    const options = candidates(shape, grid, cell)
    if (options.length === 1) return { level: 2, cell, digit: options[0], unit: null }
  }
  if (maxLevel < 3) return null
  // Stufe 3: Eine Zahl hat in einer Zeile, einer Spalte oder einem Block nur noch einen Platz.
  for (const unit of shape.units) {
    for (let digit = 1; digit <= shape.size; digit++) {
      if (unit.cells.some((c) => grid[c] === digit)) continue
      const places = unit.cells.filter((c) => grid[c] === 0 && candidates(shape, grid, c).includes(digit))
      if (places.length === 1) return { level: 3, cell: places[0], digit, unit }
    }
  }
  return null
}

/** Löst das Brett nur mit Schritten bis zur angegebenen Stufe; liefert das Ergebnis, auch wenn es Lücken behält. */
export function solveBySteps(shape: Shape, grid: readonly number[], maxLevel: Level): number[] {
  const work = [...grid]
  for (let step = findStep(shape, work, maxLevel); step; step = findStep(shape, work, maxLevel)) work[step.cell] = step.digit
  return work
}

/** Ein vollständig und regelgerecht gefülltes Brett. */
export function fillGrid(shape: Shape, random: Random): number[] {
  const grid = new Array<number>(shape.size * shape.size).fill(0)
  const place = (cell: number): boolean => {
    if (cell === grid.length) return true
    for (const digit of shuffle(candidates(shape, grid, cell), random)) {
      grid[cell] = digit
      if (place(cell + 1)) return true
    }
    grid[cell] = 0
    return false
  }
  place(0)
  return grid
}

/** Wie viele Felder je Größe und Stufe höchstens frei bleiben. */
export const GAPS: Record<Size, Record<Level, number>> = {
  4: { 1: 5, 2: 8, 3: 10 },
  6: { 1: 10, 2: 16, 3: 22 },
}

export interface KidsPuzzle {
  size: Size
  level: Level
  givens: number[]
  solution: number[]
}

/**
 * Erzeugt ein Rätsel: Aus einem gefüllten Brett werden Zahlen entfernt, solange es sich allein mit
 * Schritten bis zur gewählten Stufe lösen lässt. Damit ist die Lösung immer eindeutig.
 * Von mehreren Versuchen gewinnt der mit den meisten Lücken.
 */
export function generateKidsPuzzle(size: Size, level: Level, random: Random = seededRandom(Date.now())): KidsPuzzle {
  const shape = SHAPES[size]
  const target = GAPS[size][level]
  let best: KidsPuzzle | null = null
  let bestGaps = -1
  for (let attempt = 0; attempt < 12 && bestGaps < target; attempt++) {
    const solution = fillGrid(shape, random)
    const givens = [...solution]
    let gaps = 0
    for (const cell of shuffle(givens.map((_, i) => i), random)) {
      if (gaps >= target) break
      const digit = givens[cell]
      givens[cell] = 0
      if (solveBySteps(shape, givens, level).includes(0)) givens[cell] = digit
      else gaps++
    }
    if (gaps > bestGaps) [best, bestGaps] = [{ size, level, givens, solution }, gaps]
  }
  return best!
}

/** Felder, die verbieten, dass `digit` in `cell` steht (gleiche Zahl in Zeile, Spalte oder Block). */
export function clashes(shape: Shape, grid: readonly number[], cell: number, digit: number): number[] {
  return shape.peers[cell].filter((p) => grid[p] === digit)
}

/** Die Zeile, die Spalte oder der Block, den zwei Felder gemeinsam haben. */
export function sharedUnit(shape: Shape, a: number, b: number): Unit | null {
  return shape.units.find((u) => u.cells.includes(a) && u.cells.includes(b)) ?? null
}
