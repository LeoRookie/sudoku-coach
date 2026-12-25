import { useEffect, type CSSProperties } from 'react'
import { colOf, DIGITS, rowOf } from '../engine/board'
import { Icon } from './icons'

interface Props {
  cell: number
  /** Ziffern, die sich gerade nicht eingeben lassen */
  locked?: ReadonlySet<number>
  /** Ziffern, die in der Zelle schon stehen oder notiert sind */
  active?(digit: number): boolean
  noteMode?: boolean
  onDigit(digit: number): void
  /** Ohne diese beiden zeigt der Block nur die Ziffern (in den Übungen). */
  onErase?(): void
  onToggleNotes?(): void
}

/** Ziffernblock, der direkt über der ausgewählten Zelle liegt. */
export function CellPad({ cell, locked, active, noteMode, onDigit, onErase, onToggleNotes }: Props) {
  // Mittelpunkt der Zelle in Prozent des Bretts; das Stylesheet hält den Block im Brett.
  const style = { '--x': (colOf(cell) + 0.5) / 0.09, '--y': (rowOf(cell) + 0.5) / 0.09 } as CSSProperties
  const classes = ['cell-pad', noteMode ? 'pad-notes' : '', onErase ? '' : 'digits-only']
  return (
    <div className={classes.join(' ')} style={style} role="group" aria-label="Ziffernblock am Feld">
      {DIGITS.map((d) => (
        <button key={d} type="button" disabled={locked?.has(d)} aria-pressed={active?.(d) ?? false} onClick={() => onDigit(d)}>
          {d}
        </button>
      ))}
      {onToggleNotes && (
        <button type="button" className="wide" aria-pressed={noteMode} onClick={onToggleNotes}>
          <Icon name="notes" />
          Notizen
        </button>
      )}
      {onErase && (
        <button type="button" aria-label="Löschen" onClick={onErase}>
          <Icon name="erase" />
        </button>
      )}
    </div>
  )
}

/** Schließt den offenen Ziffernblock bei Escape oder einem Tipp außerhalb von Block und Brettzellen. */
export function useCellPadDismiss(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onEvent = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !(event.target as Element).closest('.cell-pad, .cell')) close()
    }
    document.addEventListener('pointerdown', onEvent)
    document.addEventListener('keydown', onEvent)
    return () => {
      document.removeEventListener('pointerdown', onEvent)
      document.removeEventListener('keydown', onEvent)
    }
  })
}
