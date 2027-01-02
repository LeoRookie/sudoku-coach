import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Dialog } from './Dialog'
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

/** Die Abfrage vor dem Drucken bietet 1 bis 10 Seiten an. */
export const MAX_PAGES = 10

interface Props {
  /** Erzeugt die Rätsel für `pages` Blätter mit den gerade eingestellten Werten. */
  make(pages: number): Promise<PrintJob> | PrintJob
}

/** Knopf „Drucken“: fragt nach der Seitenzahl, erzeugt neue Rätsel und öffnet den Druckdialog des Browsers. */
export function PrintButton({ make }: Props) {
  const [job, setJob] = useState<PrintJob | null>(null)
  const [asking, setAsking] = useState(false)
  const [pages, setPages] = useState(1)
  const [busy, setBusy] = useState(false)

  // Die Blätter müssen im Dokument stehen, bevor der Druckdialog aufgeht.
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
      const next = await make(pages)
      setAsking(false)
      setJob(next)
    } catch {
      // Ohne Rätsel gibt es nichts zu drucken; die Abfrage bleibt offen.
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="print-button"
        aria-label="Drucken"
        title="Rätsel auf A4-Blätter drucken"
        onClick={() => {
          setPages(1)
          setAsking(true)
        }}
      >
        <Icon name="print" />
      </button>
      {asking && (
        <Dialog title="Drucken" onClose={() => !busy && setAsking(false)}>
          <label className="print-pages">
            Anzahl der Seiten
            <select value={pages} disabled={busy} onChange={(event) => setPages(Number(event.target.value))}>
              {Array.from({ length: MAX_PAGES }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <p className="aside" role="status">
            {busy ? 'Die Rätsel werden erzeugt …' : 'Jede Seite bekommt eigene Rätsel. Im Druckdialog lässt sich statt eines Druckers auch „Als PDF speichern“ wählen.'}
          </p>
          <div className="dialog-actions">
            <button type="button" className="primary" disabled={busy} onClick={() => void print()}>
              Drucken
            </button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)}>
              Abbrechen
            </button>
          </div>
        </Dialog>
      )}
      {job && createPortal(<Sheets job={job} />, document.body)}
    </>
  )
}

/** Teilt die Rätsel auf Blätter auf. */
function Sheets({ job }: { job: PrintJob }) {
  const perSheet = PUZZLES_PER_SHEET[job.size]
  const count = Math.ceil(job.grids.length / perSheet)
  return (
    <div className="print-sheets" aria-hidden="true">
      {Array.from({ length: count }, (_, page) => (
        <Sheet key={page} job={{ ...job, grids: job.grids.slice(page * perSheet, (page + 1) * perSheet) }} page={count > 1 ? `Seite ${page + 1} von ${count}` : ''} />
      ))}
    </div>
  )
}

function Sheet({ job, page }: { job: PrintJob; page: string }) {
  const { size, boxRows, boxCols } = job
  return (
    <section className={`print-sheet print-${size}`}>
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
          <div key={index} className="print-grid">
            {grid.map((digit, cell) => {
              const row = Math.floor(cell / size)
              const col = cell % size
              const classes = [
                (col + 1) % boxCols === 0 && col < size - 1 ? 'box-right' : '',
                (row + 1) % boxRows === 0 && row < size - 1 ? 'box-bottom' : '',
                col === size - 1 ? 'last-col' : '',
                row === size - 1 ? 'last-row' : '',
              ]
              return (
                <span key={cell} className={classes.filter(Boolean).join(' ') || undefined}>
                  {digit || ''}
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <footer>
        <span>{page}</span>
        <span>Sudoku-Coach</span>
      </footer>
    </section>
  )
}
