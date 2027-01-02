import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'

/** Ein A4-Blatt mit mehreren Rätseln derselben Größe. */
export interface PrintJob {
  /** Überschrift, z. B. „Sudoku 9x9, Mittel“ */
  title: string
  /** Kindermodus: Stufe als Sterne hinter der Überschrift; die nicht gewählten Stufen erscheinen hellgrau. */
  stars?: { earned: number; of: number }
  size: 4 | 6 | 9
  /** Zeilen und Spalten eines Blocks */
  boxRows: number
  boxCols: number
  /** Vorgaben je Rätsel, zeilenweise, 0 für ein leeres Feld */
  grids: number[][]
}

/** So viele Rätsel passen in gut lesbarer Größe auf ein Blatt: vier 4x4 im Rechteck, drei 6x6 oder zwei 9x9 untereinander. */
export const PUZZLES_PER_SHEET = { 4: 4, 6: 3, 9: 2 } as const

interface Props {
  /** Erzeugt die Rätsel für das Blatt mit den gerade eingestellten Werten. */
  make(): Promise<PrintJob> | PrintJob
}

/** Knopf „Drucken“: erzeugt neue Rätsel und öffnet den Druckdialog des Browsers. */
export function PrintButton({ make }: Props) {
  const [job, setJob] = useState<PrintJob | null>(null)
  const [busy, setBusy] = useState(false)

  // Das Blatt muss im Dokument stehen, bevor der Druckdialog aufgeht.
  useEffect(() => {
    if (!job) return
    const done = () => setJob(null)
    window.addEventListener('afterprint', done)
    window.print()
    return () => window.removeEventListener('afterprint', done)
  }, [job])

  const print = async () => {
    setBusy(true)
    try {
      setJob(await make())
    } catch {
      // Ohne Rätsel gibt es nichts zu drucken; der Knopf bleibt nutzbar.
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="print-button" disabled={busy} aria-label="Drucken" title="Rätsel auf ein A4-Blatt drucken" onClick={() => void print()}>
        <Icon name="print" />
      </button>
      {job && createPortal(<Sheet job={job} />, document.body)}
    </>
  )
}

function Sheet({ job }: { job: PrintJob }) {
  const { size, boxRows, boxCols } = job
  return (
    <section className={`print-sheet print-${size}`} aria-hidden="true">
      <header>
        <b>
          {job.title}
          {job.stars && (
            <>
              {' '}
              {'★'.repeat(job.stars.earned)}
              <i>{'★'.repeat(job.stars.of - job.stars.earned)}</i>
            </>
          )}
        </b>
        <span>Name: ____________________</span>
      </header>
      <div className="print-grids">
        {job.grids.map((grid, index) => (
          <div key={index} className="print-grid" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
            {grid.map((digit, cell) => {
              const row = Math.floor(cell / size)
              const col = cell % size
              const classes = [(col + 1) % boxCols === 0 && col < size - 1 ? 'box-right' : '', (row + 1) % boxRows === 0 && row < size - 1 ? 'box-bottom' : '']
              return (
                <span key={cell} className={classes.join(' ').trim() || undefined}>
                  {digit || ''}
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <footer>Sudoku-Coach</footer>
    </section>
  )
}
