import { bit, CELLS, findConflicts, has, PEERS } from '../engine/board'
import { isDifficulty, type Puzzle } from '../engine/generator'
import { applyStep, createState } from '../engine/solver'
import type { Step } from '../engine/techniques'

interface Snapshot {
  values: number[]
  /** Notizen je Zelle als Bitmaske */
  notes: number[]
}

export interface Game extends Snapshot, Puzzle {
  past: Snapshot[]
  future: Snapshot[]
  selected: number
  noteMode: boolean
  /** Eingetragene Ziffern, die nicht zur Lösung passen; wird durch Rückgängig nicht kleiner */
  mistakes: number
  /** Ergebnis der letzten Prüfung auf Knopfdruck, null solange nicht geprüft */
  checked: number[] | null
  /** Kandidaten je Zelle, die ein übernommener Hinweis schon ausgeschlossen hat (Bitmaske) */
  eliminated: number[]
  /** Angeforderte Hinweise */
  hints: number
}

export type GameAction =
  | { type: 'start'; puzzle: Puzzle }
  | { type: 'restart' }
  | { type: 'select'; cell: number }
  | { type: 'move'; rows: number; cols: number }
  | { type: 'digit'; digit: number; cleanNotes: boolean }
  | { type: 'erase' }
  | { type: 'toggle-notes' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'check' }
  | { type: 'count-hint' }
  | { type: 'apply-hint'; step: Step }

const HISTORY_LIMIT = 200

export function newGame(puzzle: Puzzle): Game {
  return {
    ...puzzle,
    values: [...puzzle.givens],
    notes: new Array<number>(81).fill(0),
    past: [],
    future: [],
    selected: puzzle.givens.indexOf(0),
    noteMode: false,
    mistakes: 0,
    checked: null,
    eliminated: new Array<number>(81).fill(0),
    hints: 0,
  }
}

export const isSolved = (game: Game) => game.values.every((v, c) => v === game.solution[c])
export const isFull = (game: Game) => game.values.every((v) => v !== 0)
export const wrongCells = (game: Game) => CELLS.filter((c) => game.values[c] !== 0 && game.values[c] !== game.solution[c])

/**
 * Zu markierende Fehler: doppelte Ziffern (sichtbarer Regelverstoß) und Ziffern, die nicht zur Lösung
 * passen. Letztere entweder sofort oder erst nach einer Prüfung auf Knopfdruck.
 */
export function visibleErrors(game: Game, show: { instantCheck: boolean; markDuplicates: boolean }): Set<number> {
  const errors = show.markDuplicates ? findConflicts(game.values) : new Set<number>()
  for (const c of show.instantCheck ? wrongCells(game) : (game.checked ?? [])) errors.add(c)
  return errors
}

const change = (game: Game, next: Snapshot): Game => ({
  ...game,
  ...next,
  past: [...game.past, { values: game.values, notes: game.notes }].slice(-HISTORY_LIMIT),
  future: [],
  checked: null,
})

function enterDigit(game: Game, digit: number, cleanNotes: boolean): Game {
  const cell = game.selected
  if (game.givens[cell]) return game
  const values = [...game.values]
  const notes = [...game.notes]
  if (game.noteMode) {
    if (values[cell]) return game
    notes[cell] ^= bit(digit)
    return change(game, { values, notes })
  }
  if (values[cell] === digit) {
    values[cell] = 0
    return change(game, { values, notes })
  }
  values[cell] = digit
  notes[cell] = 0
  if (cleanNotes) for (const p of PEERS[cell]) if (has(notes[p], digit)) notes[p] &= ~bit(digit)
  const next = change(game, { values, notes })
  return digit === game.solution[cell] ? next : { ...next, mistakes: game.mistakes + 1 }
}

/**
 * Übernimmt einen Hinweis: Ziffern werden eingetragen, gestrichene Kandidaten gemerkt.
 * Bei Streichungen zeigen die beteiligten Zellen danach ihre verbliebenen Kandidaten als Notizen.
 */
function applyHint(game: Game, step: Step): Game {
  const state = createState(game.values, game.eliminated)
  applyStep(state, step)
  const notes = [...game.notes]
  for (const { cell, digit } of step.placements) {
    notes[cell] = 0
    for (const p of PEERS[cell]) notes[p] &= ~bit(digit)
  }
  const eliminated = [...game.eliminated]
  for (const { cell, digit } of step.eliminations) eliminated[cell] |= bit(digit)
  if (step.eliminations.length > 0) {
    for (const cell of [...step.cells, ...step.eliminations.map((e) => e.cell)]) notes[cell] = state.candidates[cell]
  }
  return { ...change(game, { values: state.values, notes }), eliminated }
}

export function gameReducer(game: Game | null, action: GameAction): Game | null {
  if (action.type === 'start') return newGame(action.puzzle)
  if (!game) return game
  if (action.type === 'restart') return newGame(game)
  if (action.type === 'select') return { ...game, selected: action.cell }
  if (action.type === 'move') {
    const row = (Math.floor(game.selected / 9) + action.rows + 9) % 9
    const col = ((game.selected % 9) + action.cols + 9) % 9
    return { ...game, selected: row * 9 + col }
  }
  if (isSolved(game)) return game

  switch (action.type) {
    case 'digit':
      return enterDigit(game, action.digit, action.cleanNotes)
    case 'erase': {
      const cell = game.selected
      if (game.givens[cell] || (!game.values[cell] && !game.notes[cell])) return game
      const clear = (list: number[]) => list.map((v, c) => (c === cell ? 0 : v))
      return change(game, { values: clear(game.values), notes: clear(game.notes) })
    }
    case 'toggle-notes':
      return { ...game, noteMode: !game.noteMode }
    case 'undo': {
      const previous = game.past.at(-1)
      if (!previous) return game
      const current = { values: game.values, notes: game.notes }
      return { ...game, ...previous, past: game.past.slice(0, -1), future: [current, ...game.future], checked: null }
    }
    case 'redo': {
      const [next, ...future] = game.future
      if (!next) return game
      const current = { values: game.values, notes: game.notes }
      return { ...game, ...next, past: [...game.past, current], future, checked: null }
    }
    case 'check':
      return { ...game, checked: wrongCells(game) }
    case 'count-hint':
      return { ...game, hints: game.hints + 1 }
    case 'apply-hint':
      return applyHint(game, action.step)
  }
}

const isCellList = (value: unknown, max: number): value is number[] =>
  Array.isArray(value) && value.length === 81 && value.every((v) => Number.isInteger(v) && v >= 0 && v <= max)
const isSnapshot = (value: unknown): value is Snapshot => {
  const s = value as Snapshot | null
  return typeof s === 'object' && s !== null && isCellList(s.values, 9) && isCellList(s.notes, 511)
}

/** Prüft einen gespeicherten Spielstand; Unlesbares ergibt null statt eines kaputten Bretts. */
export function restoreGame(data: unknown): Game | null {
  if (!isSnapshot(data)) return null
  const g = data as Game
  if (!isCellList(g.givens, 9) || !isCellList(g.solution, 9) || !isDifficulty(g.difficulty)) return null
  if (g.solution.includes(0) || findConflicts(g.solution).size > 0) return null
  const list = (value: unknown) => (Array.isArray(value) && value.every(isSnapshot) ? value : [])
  return {
    ...newGame({ givens: g.givens, solution: g.solution, difficulty: g.difficulty }),
    values: g.values,
    notes: g.notes,
    past: list(g.past),
    future: list(g.future),
    selected: Number.isInteger(g.selected) && g.selected >= 0 && g.selected < 81 ? g.selected : 0,
    noteMode: g.noteMode === true,
    mistakes: Number.isInteger(g.mistakes) && g.mistakes >= 0 ? g.mistakes : 0,
    eliminated: isCellList(g.eliminated, 511) ? g.eliminated : new Array<number>(81).fill(0),
    hints: Number.isInteger(g.hints) && g.hints >= 0 ? g.hints : 0,
  }
}

