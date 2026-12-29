import { useEffect, type CSSProperties } from 'react'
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
  /** Kantenlänge des Bretts; die kleinen Bretter des Kindermodus haben 4 oder 6. */
  size?: number
  /** false: In der Zelle steht nichts, das sich löschen ließe. */
  canErase?: boolean
}

/** Ziffernblock, der direkt über der ausgewählten Zelle liegt. */
export function CellPad({ cell, locked, active, noteMode, onDigit, onErase, onToggleNotes, size = 9, canErase = true }: Props) {
  // Mittelpunkt der Zelle in Prozent des Bretts; das Stylesheet hält den Block im Brett.
  const style = { '--x': ((cell % size) + 0.5) * (100 / size), '--y': (Math.floor(cell / size) + 0.5) * (100 / size) } as CSSProperties
  const classes = ['cell-pad', noteMode ? 'pad-notes' : '', onErase ? '' : 'digits-only', size === 9 ? '' : `pad-small pad-${size}`]
  return (
    <div className={classes.join(' ')} style={style} role="group" aria-label="Ziffernblock am Feld">
      {Array.from({ length: size }, (_, i) => i + 1).map((d) => (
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
        <button type="button" className="erase" aria-label="Löschen" disabled={!canErase} onClick={onErase}>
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
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !(event.target as Element).closest('.cell-pad, .cell, .kcell')) close()
    }
    document.addEventListener('pointerdown', onEvent)
    document.addEventListener('keydown', onEvent)
    return () => {
      document.removeEventListener('pointerdown', onEvent)
      document.removeEventListener('keydown', onEvent)
    }
  })
}
