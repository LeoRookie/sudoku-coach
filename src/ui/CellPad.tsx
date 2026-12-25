import type { CSSProperties } from 'react'
import { colOf, DIGITS, has, rowOf } from '../engine/board'
import type { Game } from '../game/game'
import { Icon } from './icons'

interface Props {
  game: Game
  /** Ziffern, die schon neunmal stehen und deshalb gesperrt sind */
  locked: ReadonlySet<number>
  onDigit(digit: number): void
  onErase(): void
  onToggleNotes(): void
}

/** Ziffernblock, der direkt über der ausgewählten Zelle liegt. */
export function CellPad({ game, locked, onDigit, onErase, onToggleNotes }: Props) {
  const cell = game.selected
  const active = (digit: number) => (game.noteMode ? has(game.notes[cell], digit) : game.values[cell] === digit)
  // Mittelpunkt der Zelle in Prozent des Bretts; das Stylesheet hält den Block im Brett.
  const style = { '--x': (colOf(cell) + 0.5) / 0.09, '--y': (rowOf(cell) + 0.5) / 0.09 } as CSSProperties
  return (
    <div className={game.noteMode ? 'cell-pad pad-notes' : 'cell-pad'} style={style} role="group" aria-label="Ziffernblock am Feld">
      {DIGITS.map((d) => (
        <button key={d} type="button" disabled={locked.has(d)} aria-pressed={active(d)} onClick={() => onDigit(d)}>
          {d}
        </button>
      ))}
      <button type="button" className="wide" aria-pressed={game.noteMode} onClick={onToggleNotes}>
        <Icon name="notes" />
        Notizen
      </button>
      <button type="button" aria-label="Löschen" onClick={onErase}>
        <Icon name="erase" />
      </button>
    </div>
  )
}
