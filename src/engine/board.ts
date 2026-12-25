/**
 * Grundlagen des 9x9-Bretts.
 * Zellen sind von 0 bis 80 durchnummeriert (zeilenweise), 0 steht für eine leere Zelle.
 * Kandidaten sind Bitmasken: Bit 0 steht für die 1, Bit 8 für die 9.
 */
export type Grid = readonly number[]
export type UnitKind = 'row' | 'col' | 'box'
export interface Unit {
  kind: UnitKind
  /** 0 bis 8 */
  index: number
  cells: readonly number[]
}

export const ALL = 0b111_111_111
export const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export const CELLS: readonly number[] = Array.from({ length: 81 }, (_, i) => i)

export const rowOf = (cell: number) => Math.floor(cell / 9)
export const colOf = (cell: number) => cell % 9
export const boxOf = (cell: number) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3)

const makeUnits = (kind: UnitKind, unitOf: (cell: number) => number): Unit[] =>
  Array.from({ length: 9 }, (_, index) => ({ kind, index, cells: CELLS.filter((c) => unitOf(c) === index) }))

export const ROWS = makeUnits('row', rowOf)
export const COLS = makeUnits('col', colOf)
export const BOXES = makeUnits('box', boxOf)
export const LINES: readonly Unit[] = [...ROWS, ...COLS]
export const UNITS: readonly Unit[] = [...BOXES, ...LINES]

/** Alle 20 Zellen, die mit einer Zelle Zeile, Spalte oder Block teilen. */
export const PEERS: readonly (readonly number[])[] = CELLS.map((a) =>
  CELLS.filter((b) => a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b))),
)

export const bit = (digit: number) => 1 << (digit - 1)
export const has = (mask: number, digit: number) => (mask & bit(digit)) !== 0
export const digitsOf = (mask: number): number[] => DIGITS.filter((d) => has(mask, d))
export function countBits(mask: number): number {
  let n = 0
  for (let m = mask; m; m &= m - 1) n++
  return n
}

/** Liest ein Brett aus 81 Zeichen; Punkt oder 0 bedeutet leer. */
export function parseGrid(text: string): number[] {
  const chars = text.replace(/\s/g, '')
  if (!/^[0-9.]{81}$/.test(chars)) throw new Error('Ein Brett braucht genau 81 Zeichen aus 0-9 oder Punkt.')
  return [...chars].map((c) => (c === '.' ? 0 : Number(c)))
}

/** Zellen, deren Ziffer in Zeile, Spalte oder Block doppelt vorkommt. */
export function findConflicts(grid: Grid): Set<number> {
  return new Set(CELLS.filter((c) => grid[c] !== 0 && PEERS[c].some((p) => grid[p] === grid[c])))
}
