import { expect, test } from 'vitest'
import { digitsOf, parseGrid } from '../src/engine/board'
import { loadSettings } from '../src/game/settings'
import { gameReducer, isSolved, newGame, restoreGame, visibleErrors, type Game, type GameAction } from '../src/game/game'

const givens = parseGrid('530070000600195000098000060800060003400803001700020006060000280000419005000080079')
const solution = parseGrid('534678912672195348198342567859761423426853791713924856961537284287419635345286179')
const start = () => newGame({ givens, solution, difficulty: 'mittel' })
const play = (game: Game, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, a)!, game)
const select = (cell: number): GameAction => ({ type: 'select', cell })
const digit = (d: number, cleanNotes = true): GameAction => ({ type: 'digit', digit: d, cleanNotes })
const notes: GameAction = { type: 'toggle-notes' }

test('Ziffer eintragen, erneut antippen entfernt sie, Vorgaben bleiben fest', () => {
  const game = play(start(), select(2), digit(4))
  expect(game.values[2]).toBe(4)
  expect(play(game, digit(4)).values[2]).toBe(0)
  expect(play(game, select(0), digit(9)).values[0]).toBe(5)
  expect(play(game, select(0), { type: 'erase' }).values[0]).toBe(5)
})

test('Eintrag räumt passende Notizen in Zeile, Spalte und Block auf, Rückgängig stellt sie wieder her', () => {
  const noted = play(start(), notes, select(3), digit(4), digit(6), select(2), digit(4), notes)
  const entered = play(noted, digit(4))
  expect(digitsOf(entered.notes[3])).toEqual([6])
  expect(entered.notes[2]).toBe(0)
  const undone = play(entered, { type: 'undo' })
  expect(undone.notes).toEqual(noted.notes)
  expect(undone.values).toEqual(noted.values)
  expect(play(undone, { type: 'redo' }).values).toEqual(entered.values)
  expect(play(undone, digit(1)).future).toEqual([])
  expect(digitsOf(play(noted, digit(4, false)).notes[3])).toEqual([4, 6])
})

test('Fehlerprüfung: Doppelte immer, andere Fehler nur sofort oder auf Knopfdruck', () => {
  const duplicate = play(start(), select(2), digit(5))
  const quiet = { instantCheck: false, markDuplicates: true }
  const instant = { instantCheck: true, markDuplicates: true }
  expect([...visibleErrors(duplicate, quiet)].sort()).toEqual([0, 2])
  expect(visibleErrors(duplicate, { instantCheck: false, markDuplicates: false }).size).toBe(0)
  expect([...visibleErrors(duplicate, { instantCheck: true, markDuplicates: false })]).toEqual([2])
  // 1 in Zelle 2 verletzt keine Regel, passt aber nicht zur Lösung.
  const wrong = play(start(), select(2), digit(1))
  expect(wrong.mistakes).toBe(1)
  expect(visibleErrors(wrong, quiet).size).toBe(0)
  expect([...visibleErrors(wrong, instant)]).toEqual([2])
  const checked = play(wrong, { type: 'check' })
  expect([...visibleErrors(checked, quiet)]).toEqual([2])
  expect(play(checked, { type: 'erase' }).checked).toBeNull()
})

test('gelöstes Brett wird erkannt und ist danach gesperrt', () => {
  const done = solution.reduce((g, d, c) => (givens[c] ? g : play(g, select(c), digit(d))), start())
  expect(isSolved(done)).toBe(true)
  expect(play(done, { type: 'erase' }, { type: 'undo' }).values).toEqual(solution)
})

test('Pfeiltasten laufen über den Rand', () => {
  expect(play(start(), select(0), { type: 'move', rows: -1, cols: -1 }).selected).toBe(80)
})

test('Spielstand übersteht Speichern, Unlesbares wird verworfen', () => {
  const game = play(start(), select(2), digit(1), notes, select(3), digit(6))
  expect(restoreGame(JSON.parse(JSON.stringify(game)))).toEqual(game)
  for (const bad of [null, 'x', {}, { ...game, values: [1] }, { ...game, difficulty: 'xyz' }]) {
    expect(restoreGame(bad)).toBeNull()
  }
})

test('Einstellungen: Vorgaben ohne gespeicherte Werte', () => {
  expect(loadSettings()).toMatchObject({ instantCheck: true, highlightSame: true, cellPad: false, theme: null })
})
