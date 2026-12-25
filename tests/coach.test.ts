import { describe, expect, test } from 'vitest'
import { explain, findHint, highlightFor, regionHint } from '../src/coach/hints'
import { LESSONS } from '../src/coach/lessons'
import { checkCells, checkPlacement, createExercise, isPlacement, positionCount } from '../src/coach/practice'
import { findConflicts, has, parseGrid } from '../src/engine/board'
import { seededRandom } from '../src/engine/random'
import { TECHNIQUES } from '../src/engine/techniques'
import { gameReducer, isSolved, newGame, type Game } from '../src/game/game'

describe.each(TECHNIQUES)('Übungen: $name', ({ id }) => {
  const random = seededRandom(1)
  const exercises = Array.from({ length: positionCount(id) }, (_, i) => [createExercise(id, i), createExercise(id, i, random)]).flat()

  test('hat Lektion und Vorrat', () => {
    expect(LESSONS[id].idea.length).toBeGreaterThan(40)
    expect(positionCount(id)).toBeGreaterThanOrEqual(15)
  })
  test('jede Stellung ist gültig und enthält die Technik, auch gespiegelt', () => {
    for (const exercise of exercises) {
      expect(findConflicts(exercise.values).size).toBe(0)
      expect(exercise.solution).toHaveLength(81)
      expect(exercise.steps.length).toBeGreaterThan(0)
      for (const step of exercise.steps) {
        expect(step.technique).toBe(id)
        expect(step.placements.every((p) => exercise.solution[p.cell] === p.digit)).toBe(true)
        expect(step.eliminations.some((e) => exercise.solution[e.cell] === e.digit)).toBe(false)
      }
    }
  })
  test('Antworten werden richtig bewertet', () => {
    for (const exercise of exercises) {
      const [step] = exercise.steps
      if (isPlacement(id)) {
        const { cell, digit } = step.placements[0]
        expect(checkPlacement(exercise, cell, digit)).toBe(step)
        expect(checkPlacement(exercise, cell, (digit % 9) + 1)).toBe('wrong')
      } else {
        expect(checkCells(exercise, new Set(step.cells))).toBe(step)
        expect(checkCells(exercise, new Set(step.cells.slice(1)))).toBeNull()
      }
    }
  })
  test('Darstellung und Texte passen zum Schritt', () => {
    for (const exercise of exercises) {
      const [step] = exercise.steps
      expect(regionHint(step)).toMatch(/^Schau dir (Zeile|Spalte|Block) \d an/)
      expect(explain(step)).toContain(String(step.digits[0]))
      expect(highlightFor(step, exercise.state, 2)).toMatchObject({ cells: [], targets: [], remove: [] })
      const full = highlightFor(step, exercise.state, 3)
      expect(full.cells).toEqual(step.cells)
      expect(full.targets).toEqual(step.placements)
      expect(full.remove).toEqual(step.eliminations)
      expect(full.units.length).toBeGreaterThan(0)
      // Gezeigte Kandidaten decken alles ab, was gestrichen oder hervorgehoben wird.
      for (const { cell, digit } of [...full.remove, ...full.keep]) expect(has(full.candidates.get(cell) ?? 0, digit)).toBe(true)
      // Beim Versteckten Single ist jede sperrende Zelle eine gesetzte gleiche Ziffer.
      for (const cause of full.causes) expect(exercise.values[cause]).toBe(step.digits[0])
    }
  })
})

describe('Hinweise im Spiel', () => {
  const givens = parseGrid('530070000600195000098000060800060003400803001700020006060000280000419005000080079')
  const solution = parseGrid('534678912672195348198342567859761423426853791713924856961537284287419635345286179')
  const play = (game: Game, ...actions: Parameters<typeof gameReducer>[1][]) => actions.reduce((g, a) => gameReducer(g, a)!, game)

  test('falsche Ziffern werden vor jedem Hinweis gemeldet', () => {
    const game = play(newGame({ givens, solution, difficulty: 'mittel' }), { type: 'select', cell: 2 }, { type: 'digit', digit: 1, cleanNotes: true })
    expect(findHint(game)).toEqual({ kind: 'errors', cells: [2] })
  })
  test('Hinweise nacheinander zu übernehmen löst das Rätsel', () => {
    let game = newGame({ givens, solution, difficulty: 'mittel' })
    for (let i = 0; i < 200 && !isSolved(game); i++) {
      const hint = findHint(game)
      if (hint.kind !== 'step') throw new Error(`Kein Schritt: ${hint.kind}`)
      game = play(game, { type: 'count-hint' }, { type: 'apply-hint', step: hint.step })
    }
    expect(isSolved(game)).toBe(true)
    expect(game.hints).toBe(game.past.length)
    expect(play(game, { type: 'undo' }).values).toEqual(solution)
  })
  test('gestrichene Kandidaten werden gemerkt und als Notizen gezeigt', () => {
    const exercise = createExercise('pointing', 0)
    let game = newGame({ givens: exercise.values, solution: exercise.solution, difficulty: 'schwer' })
    const first = findHint(game)
    if (first.kind !== 'step') throw new Error('Kein Schritt')
    expect(first.step.technique).toBe('pointing')
    game = play(game, { type: 'apply-hint', step: first.step })
    for (const { cell, digit } of first.step.eliminations) {
      expect(has(game.eliminated[cell], digit)).toBe(true)
      expect(game.notes[cell]).not.toBe(0)
      expect(has(game.notes[cell], digit)).toBe(false)
    }
    const second = findHint(game)
    expect(second.kind === 'step' && second.step).not.toEqual(first.step)
    expect(play(game, { type: 'undo' }).notes).toEqual(new Array(81).fill(0))
  })
})
