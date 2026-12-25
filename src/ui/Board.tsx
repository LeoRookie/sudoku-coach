import { boxOf, CELLS, colOf, DIGITS, digitsOf, has, PEERS, rowOf, type Grid } from '../engine/board'
import type { Highlight } from '../coach/hints'

interface Props {
  values: Grid
  givens: Grid
  /** Notizen je Zelle als Bitmaske */
  notes: readonly number[]
  selected: number | null
  errors?: ReadonlySet<number>
  /** In einer Übung angetippte Zellen */
  picked?: ReadonlySet<number>
  /** Farbige Darstellung eines Lösungsschritts; ersetzt die üblichen Markierungen */
  highlight?: Highlight | null
  highlightRegions?: boolean
  highlightSame?: boolean
  onSelect(cell: number): void
}

const key = (cell: number, digit: number) => cell * 10 + digit

export function Board({ values, givens, notes, selected, errors, picked, highlight, highlightRegions, highlightSame, onSelect }: Props) {
  const plain = !highlight
  const activeDigit = plain && highlightSame && selected !== null ? values[selected] : 0
  const tints = new Map<number, string[]>()
  for (const unit of highlight?.units ?? []) {
    for (const cell of unit.cells) tints.set(cell, [...(tints.get(cell) ?? ['tint']), `in-${unit.kind}`])
  }
  const targets = new Map(highlight?.targets.map((t) => [t.cell, t.digit]))
  const keep = new Set(highlight?.keep.map((k) => key(k.cell, k.digit)))
  const remove = new Set(highlight?.remove.map((r) => key(r.cell, r.digit)))

  const describe = (cell: number) => {
    const place = `Zeile ${rowOf(cell) + 1}, Spalte ${colOf(cell) + 1}`
    if (!values[cell]) {
      const marks = digitsOf(notes[cell])
      return `${place}, leer${marks.length ? `, Notizen ${marks.join(' ')}` : ''}${picked?.has(cell) ? ', ausgewählt' : ''}`
    }
    return `${place}, ${values[cell]}${givens[cell] ? ', vorgegeben' : ''}${errors?.has(cell) ? ', Fehler' : ''}`
  }

  return (
    <div className="board" role="group" aria-label="Sudoku-Brett">
      {CELLS.map((cell) => {
        const value = values[cell] || targets.get(cell) || 0
        const marks = highlight?.candidates.get(cell) ?? notes[cell]
        const classes = ['cell', ...(tints.get(cell) ?? [])]
        if (colOf(cell) % 3 === 2 && colOf(cell) < 8) classes.push('box-right')
        if (rowOf(cell) % 3 === 2 && rowOf(cell) < 8) classes.push('box-bottom')
        if (boxOf(cell) % 2 === 1) classes.push('alt')
        if (givens[cell]) classes.push('given')
        if (plain && highlightRegions && selected !== null && PEERS[selected].includes(cell)) classes.push('peer')
        if (activeDigit && value === activeDigit) classes.push('same')
        if (highlight?.cells.includes(cell)) classes.push('pattern')
        if (highlight?.causes.includes(cell)) classes.push('cause')
        if (targets.has(cell)) classes.push('target')
        if (picked?.has(cell)) classes.push('picked')
        if (cell === selected && !highlight?.cells.length) classes.push('selected')
        if (errors?.has(cell)) classes.push('error')
        return (
          <button
            key={cell}
            type="button"
            className={classes.join(' ')}
            aria-label={describe(cell)}
            aria-pressed={cell === selected || picked?.has(cell) === true}
            tabIndex={cell === (selected ?? 0) ? 0 : -1}
            onClick={() => onSelect(cell)}
          >
            {value ? (
              value
            ) : marks ? (
              <span className="notes">
                {DIGITS.map((d) => (
                  <i key={d} className={remove.has(key(cell, d)) ? 'remove' : keep.has(key(cell, d)) || d === activeDigit ? 'hit' : undefined}>
                    {has(marks, d) ? d : ''}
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

const LEGEND = { row: 'Zeile', col: 'Spalte', box: 'Block' }

/** Erklärt die Farben, die das Brett für einen Schritt gerade verwendet. */
export function Legend({ highlight }: { highlight: Highlight }) {
  const kinds = (['row', 'col', 'box'] as const).filter((kind) => highlight.units.some((u) => u.kind === kind))
  return (
    <ul className="legend">
      {kinds.map((kind) => (
        <li key={kind}>
          <span className={`swatch tint in-${kind}`} />
          {LEGEND[kind]}
        </li>
      ))}
      {highlight.cells.length > 0 && (
        <li>
          <span className="swatch pattern" />
          {highlight.targets.length > 0 ? 'Gesuchte Zelle' : 'Muster'}
        </li>
      )}
      {highlight.causes.length > 0 && (
        <li>
          <span className="swatch cause" />
          Sperrt Plätze
        </li>
      )}
      {highlight.remove.length > 0 && (
        <li>
          <span className="swatch"><i className="remove">5</i></span>
          Streichen
        </li>
      )}
    </ul>
  )
}
