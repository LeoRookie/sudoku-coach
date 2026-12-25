import { BOXES, boxOf, colOf, COLS, has, PEERS, rowOf, ROWS, type Grid, type Unit } from '../engine/board'
import { createState, findNextStep } from '../engine/solver'
import { TECHNIQUE_BY_ID, type CellDigit, type SolverState, type Step } from '../engine/techniques'

/** Was das Brett zu einem Lösungsschritt farbig zeigt. */
export interface Highlight {
  /** Eingefärbte Regionen; Zeilen, Spalten und Blöcke bekommen je eine eigene Farbe */
  units: Unit[]
  /** Zellen, die das Muster bilden */
  cells: number[]
  /** Gesetzte Ziffern, die andere Plätze ausschließen */
  causes: number[]
  /** Ziffern, die eingetragen werden können */
  targets: CellDigit[]
  /** Kandidaten, die das Muster ausmachen */
  keep: CellDigit[]
  /** Kandidaten, die gestrichen werden können */
  remove: CellDigit[]
  /** Kandidaten, die das Brett in den beteiligten Zellen einblendet */
  candidates: Map<number, number>
}

const UNIT_WORD = { row: 'Zeile', col: 'Spalte', box: 'Block' }
export const unitName = (unit: Unit) => `${UNIT_WORD[unit.kind]} ${unit.index + 1}`
export const cellName = (cell: number) => `Z${rowOf(cell) + 1} S${colOf(cell) + 1}`
const list = (items: (string | number)[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} und ${items.at(-1)}`
const COUNT_WORD = ['', '', 'zwei', 'drei', 'vier']

const sharedUnit = (a: number, b: number): Unit =>
  rowOf(a) === rowOf(b) ? ROWS[rowOf(a)] : colOf(a) === colOf(b) ? COLS[colOf(a)] : BOXES[boxOf(a)]

/** Region, in der ein Schritt spielt; beim Nackten Single der Block der Zelle. */
export const mainUnit = (step: Step): Unit => step.units[0] ?? BOXES[boxOf(step.cells[0])]

/**
 * Begründet einen Versteckten Single: Zu jeder freien Zelle der Region wird eine gesetzte Ziffer gesucht,
 * die den Platz dort ausschließt, samt der Region, über die sie wirkt.
 */
function blockers(state: SolverState, unit: Unit, digit: number, target: number) {
  const causes: number[] = []
  const units: Unit[] = []
  for (const cell of unit.cells) {
    if (state.values[cell] || cell === target) continue
    let cause = causes.find((c) => PEERS[cell].includes(c))
    if (cause === undefined) {
      cause = PEERS[cell].find((p) => state.values[p] === digit)
      if (cause === undefined) continue
      causes.push(cause)
    }
    const via = sharedUnit(cell, cause)
    if (via !== unit && !units.includes(via)) units.push(via)
  }
  return { causes, units }
}

const EMPTY: Highlight = { units: [], cells: [], causes: [], targets: [], keep: [], remove: [], candidates: new Map() }

/** Stufe 2 zeigt nur die Region, Stufe 3 die vollständige Begründung. */
export function highlightFor(step: Step, state: SolverState, stage: 2 | 3): Highlight {
  if (stage === 2) return { ...EMPTY, units: [mainUnit(step)] }
  const [cell] = step.cells
  if (step.technique === 'naked-single') {
    return { ...EMPTY, units: [BOXES[boxOf(cell)], ROWS[rowOf(cell)], COLS[colOf(cell)]], cells: [cell], targets: step.placements }
  }
  if (step.placements.length > 0) {
    const { causes, units } = blockers(state, step.units[0], step.digits[0], cell)
    return { ...EMPTY, units: [step.units[0], ...units], cells: [cell], causes, targets: step.placements }
  }
  const shown = new Set([...step.units[0].cells, ...step.eliminations.map((e) => e.cell)])
  return {
    ...EMPTY,
    units: step.units,
    cells: step.cells,
    keep: step.cells.flatMap((c) => step.digits.filter((d) => has(state.candidates[c], d)).map((digit) => ({ cell: c, digit }))),
    remove: step.eliminations,
    candidates: new Map([...shown].filter((c) => !state.values[c]).map((c) => [c, state.candidates[c]])),
  }
}

/** Stufe 2: lenkt den Blick auf die Region, ohne die Lösung zu verraten. */
export function regionHint(step: Step): string {
  const where = unitName(mainUnit(step))
  const n = COUNT_WORD[step.cells.length]
  switch (step.technique) {
    case 'naked-single':
      return `Schau dir ${where} an: In einer Zelle ist nur noch eine einzige Ziffer möglich.`
    case 'hidden-single-box':
    case 'hidden-single-line':
      return `Schau dir ${where} an: Eine Ziffer hat dort nur noch einen möglichen Platz.`
    case 'pointing':
      return `Schau dir ${where} an: Eine Ziffer ist dort nur noch in einer einzigen Zeile oder Spalte möglich.`
    case 'claiming':
      return `Schau dir ${where} an: Eine Ziffer ist dort nur noch innerhalb eines einzigen Blocks möglich.`
    case 'naked-pair':
    case 'naked-triple':
    case 'naked-quad':
      return `Schau dir ${where} an: ${n} Zellen teilen sich dort genau ${n} Kandidaten.`
    case 'hidden-pair':
    case 'hidden-triple':
      return `Schau dir ${where} an: ${n} Ziffern kommen dort nur noch in ${n} Zellen vor.`
  }
}

/** Stufe 3: die Begründung des Schritts in Worten. */
export function explain(step: Step): string {
  const cells = list(step.cells.map(cellName))
  const digits = list(step.digits)
  const [digit] = step.digits
  const where = unitName(mainUnit(step))
  const n = COUNT_WORD[step.cells.length]
  switch (step.technique) {
    case 'naked-single':
      return `In ${cells} ist nur noch die ${digit} möglich. Alle anderen Ziffern stehen bereits in derselben Zeile, derselben Spalte oder demselben Block.`
    case 'hidden-single-box':
    case 'hidden-single-line':
      return `In ${where} kann die ${digit} nur noch in ${cells} stehen. In allen anderen freien Zellen dieser Region ist sie durch eine bereits gesetzte ${digit} ausgeschlossen.`
    case 'pointing':
      return `In ${where} ist die ${digit} nur noch in ${cells} möglich, und diese Zellen liegen alle in ${unitName(step.units[1])}. Die ${digit} von ${unitName(step.units[1])} steht also sicher in diesem Block und kann im Rest von ${unitName(step.units[1])} gestrichen werden.`
    case 'claiming':
      return `In ${where} ist die ${digit} nur noch in ${cells} möglich, und diese Zellen liegen alle in ${unitName(step.units[1])}. Die ${digit} von ${unitName(step.units[1])} steht also sicher in ${where} und kann im Rest des Blocks gestrichen werden.`
    case 'naked-pair':
    case 'naked-triple':
    case 'naked-quad':
      return `Die Zellen ${cells} in ${where} enthalten zusammen nur die Kandidaten ${digits}. Diese ${n} Ziffern verteilen sich also auf genau diese ${n} Zellen und können in allen anderen Zellen von ${where} gestrichen werden.`
    case 'hidden-pair':
    case 'hidden-triple':
      return `In ${where} kommen ${digits} nur noch in den Zellen ${cells} vor. Diese ${n} Zellen sind damit für diese ${n} Ziffern reserviert, alle anderen Kandidaten darin können gestrichen werden.`
  }
}

export const techniqueName = (step: Step) => TECHNIQUE_BY_ID[step.technique].name

export type Hint =
  | { kind: 'errors'; cells: number[] }
  | { kind: 'step'; step: Step; state: SolverState }
  | { kind: 'none' }

/** Nächster logischer Schritt für den aktuellen Spielstand. Mit Fehlern auf dem Brett wäre jeder Hinweis falsch. */
export function findHint(game: { values: Grid; solution: Grid; eliminated: readonly number[] }): Hint {
  const wrong = game.values.flatMap((v, c) => (v !== 0 && v !== game.solution[c] ? [c] : []))
  if (wrong.length > 0) return { kind: 'errors', cells: wrong }
  const state = createState(game.values, game.eliminated)
  const step = findNextStep(state)
  return step ? { kind: 'step', step, state } : { kind: 'none' }
}

