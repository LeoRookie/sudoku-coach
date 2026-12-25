import { boxOf, CELLS, colOf, DIGITS, digitsOf, has, PEERS, rowOf } from '../engine/board'
import type { Game } from '../game/game'

interface Props {
  game: Game
  errors: Set<number>
  highlightRegions: boolean
  highlightSame: boolean
  onSelect(cell: number): void
}

function describe(game: Game, cell: number, isError: boolean): string {
  const place = `Zeile ${rowOf(cell) + 1}, Spalte ${colOf(cell) + 1}`
  const value = game.values[cell]
  if (!value) {
    const notes = digitsOf(game.notes[cell])
    return `${place}, leer${notes.length ? `, Notizen ${notes.join(' ')}` : ''}`
  }
  return `${place}, ${value}${game.givens[cell] ? ', vorgegeben' : ''}${isError ? ', Fehler' : ''}`
}

export function Board({ game, errors, highlightRegions, highlightSame, onSelect }: Props) {
  const { selected, values, notes, givens } = game
  const activeDigit = highlightSame ? values[selected] : 0

  return (
    <div className="board" role="group" aria-label="Sudoku-Brett">
      {CELLS.map((cell) => {
        const value = values[cell]
        const classes = ['cell']
        if (colOf(cell) % 3 === 2 && colOf(cell) < 8) classes.push('box-right')
        if (rowOf(cell) % 3 === 2 && rowOf(cell) < 8) classes.push('box-bottom')
        if (boxOf(cell) % 2 === 1) classes.push('alt')
        if (givens[cell]) classes.push('given')
        if (highlightRegions && PEERS[selected].includes(cell)) classes.push('peer')
        if (activeDigit && value === activeDigit) classes.push('same')
        if (cell === selected) classes.push('selected')
        if (errors.has(cell)) classes.push('error')
        return (
          <button
            key={cell}
            type="button"
            className={classes.join(' ')}
            aria-label={describe(game, cell, errors.has(cell))}
            aria-pressed={cell === selected}
            tabIndex={cell === selected ? 0 : -1}
            onClick={() => onSelect(cell)}
          >
            {value ? (
              value
            ) : notes[cell] ? (
              <span className="notes">
                {DIGITS.map((d) => (
                  <i key={d} className={d === activeDigit ? 'hit' : undefined}>
                    {has(notes[cell], d) ? d : ''}
                  </i>
                ))}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
