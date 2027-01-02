import { useEffect, useState, type CSSProperties } from 'react'
import { load, save } from '../profiles/session'
import { CellPad, useCellPadDismiss } from '../ui/CellPad'
import { Icon } from '../ui/icons'
import { PrintButton, PUZZLES_PER_SHEET, type PrintJob } from '../ui/PrintSheet'
import { Fireworks } from './Fireworks'
import { seededRandom } from '../engine/random'
import { clashes, findStep, generateKidsPuzzle, isLevel, isSize, SHAPES, sharedUnit, type KidsPuzzle, type Level, type Size, type Step, type Unit } from './engine'

/** Spielstand des Kindermodus; er gehört zum Profil. */
export interface KidsState {
  puzzle: KidsPuzzle
  values: number[]
  /** Wie viele Rätsel das Kind schon gelöst hat */
  solved: number
  /** Gesammelte Sterne: Jedes gelöste Rätsel bringt so viele, wie seine Stufe hat (1 bis 3). */
  stars: number
}

/** Sterne für ein gelöstes Rätsel */
export const starsFor = (level: Level): number => level

/** Der Stand nach einer Eingabe; mit der letzten richtigen Zahl kommen die Sterne dazu. */
export function afterEntry(state: KidsState, cell: number, digit: number): KidsState {
  const values = state.values.map((d, i) => (i === cell ? digit : d))
  const finished = values.every((d, i) => d === state.puzzle.solution[i])
  return finished
    ? { puzzle: state.puzzle, values, solved: state.solved + 1, stars: state.stars + starsFor(state.puzzle.level) }
    : { ...state, values }
}

const fresh = (size: Size, level: Level, solved: number, stars: number): KidsState => {
  const puzzle = generateKidsPuzzle(size, level)
  return { puzzle, values: [...puzzle.givens], solved, stars }
}

/** Prüft einen gespeicherten Stand; Unlesbares wird verworfen. */
export function restoreKids(stored: unknown): KidsState | null {
  if (typeof stored !== 'object' || stored === null) return null
  const { puzzle, values, solved, stars } = stored as Partial<KidsState>
  if (!puzzle || !isSize(puzzle.size) || !isLevel(puzzle.level)) return null
  const cells = puzzle.size * puzzle.size
  const isGrid = (grid: unknown, min: number): grid is number[] =>
    Array.isArray(grid) && grid.length === cells && grid.every((d) => Number.isInteger(d) && d >= min && d <= puzzle.size)
  if (!isGrid(puzzle.givens, 0) || !isGrid(puzzle.solution, 1) || !isGrid(values, 0)) return null
  if (puzzle.givens.some((d, i) => d !== 0 && (d !== puzzle.solution[i] || d !== values[i]))) return null
  const count = (n: unknown) => (typeof n === 'number' && n >= 0 ? Math.floor(n) : null)
  const puzzles = count(solved) ?? 0
  // Früher zählte jedes gelöste Rätsel als ein Stern; solche Stände behalten ihre Sterne.
  return { puzzle, values, solved: puzzles, stars: count(stars) ?? puzzles }
}

/** So lange leuchtet ein richtig gefülltes Feld: eine Sekunde grün, zwei Sekunden Ausblenden. */
const RIGHT_MS = 3000
const calmMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const HERE: Record<Unit['kind'], string> = { row: 'dieser Zeile', col: 'dieser Spalte', box: 'diesem Block' }
const PRAISE = ['Super, geschafft!', 'Toll gemacht!', 'Klasse, alles richtig!', 'Prima gelöst!']

interface Props {
  /** false, solange ein Fenster offen ist: Die Tastatur gehört dann nicht dem Brett. */
  active: boolean
  /** Einstellung „Ziffernblock am Feld“: Ein zweiter Tipp auf das ausgewählte Feld öffnet dort die Zahlen. */
  cellPad: boolean
}

/** Kindermodus: kleine Bretter, große Felder, keine Uhr, kein Fehlerzähler, Hilfe in einfachen Worten. */
export function Kids({ active, cellPad }: Props) {
  const [state, setState] = useState<KidsState>(() => restoreKids(load('kids')) ?? fresh(4, 1, 0, 0))
  const { puzzle, values, solved, stars } = state
  const { size, level, givens, solution } = puzzle
  const shape = SHAPES[size]
  const [selected, setSelected] = useState(() => Math.max(0, values.indexOf(0)))
  /** Die Hilfe zeigt gerade, wo man schauen soll. */
  const [helping, setHelping] = useState(false)
  useEffect(() => save('kids', state), [state])

  const done = values.every((d, i) => d === solution[i])
  const wrong = values.flatMap((d, i) => (d !== 0 && d !== solution[i] ? [i] : []))
  // Die falsche Zahl, um die es gerade geht: die ausgewählte, sonst die erste.
  const wrongCell = wrong.includes(selected) ? selected : (wrong[0] ?? -1)
  const clash = wrongCell >= 0 ? (clashes(shape, values, wrongCell, values[wrongCell])[0] ?? -1) : -1
  const clashUnit = clash >= 0 ? sharedUnit(shape, wrongCell, clash) : null
  const step: Step | null = helping && wrong.length === 0 && !done ? findStep(shape, values) : null

  /** Wie oft eine Zahl schon richtig auf dem Brett steht; ist sie vollständig, wird ihre Taste gesperrt. */
  const placed = (digit: number) => values.filter((d, i) => d === digit && d === solution[i]).length

  /** Gerade richtig gefüllte Felder leuchten grün; `turn` startet das Leuchten bei jeder Eingabe neu. */
  const [right, setRight] = useState<{ cell: number; turn: number; until: number }[]>([])
  useEffect(() => {
    if (right.length === 0) return
    const next = Math.min(...right.map((r) => r.until))
    const timeout = setTimeout(() => setRight((all) => all.filter((r) => r.until > Date.now())), Math.max(0, next - Date.now()) + 20)
    return () => clearTimeout(timeout)
  }, [right])
  /** Das Rätsel wurde gerade eben gelöst (nicht: ein gelöstes Rätsel wurde wieder geöffnet). */
  const [party, setParty] = useState(false)
  /** Gerade eben gab es Sterne: Der Text nennt sie, der Zähler hüpft. */
  const [gained, setGained] = useState(false)

  const [padOpen, setPadOpen] = useState(false)
  const showPad = padOpen && cellPad && !done && givens[selected] === 0
  useCellPadDismiss(showPad, () => setPadOpen(false))
  useEffect(() => setPadOpen(false), [selected, puzzle])
  const select = (cell: number) => {
    setPadOpen(cellPad && cell === selected && givens[cell] === 0 && !padOpen)
    setSelected(cell)
  }

  /** Blatt zum Ausdrucken: neue Rätsel in der gewählten Größe und Stufe. */
  const printJob = (pages: number): PrintJob => ({
    title: `Sudoku ${size}x${size}, Stufe`,
    stars: { earned: level, of: 3 },
    size,
    boxRows: shape.boxRows,
    boxCols: shape.boxCols,
    // Jedes Rätsel bekommt einen eigenen Startwert, sonst wären alle auf dem Blatt gleich.
    grids: Array.from({ length: pages * PUZZLES_PER_SHEET[size] }, (_, i) => generateKidsPuzzle(size, level, seededRandom(Date.now() + i * 7919)).givens),
  })

  const start = (nextSize: Size, nextLevel: Level) => {
    const next = fresh(nextSize, nextLevel, solved, stars)
    setState(next)
    setSelected(Math.max(0, next.values.indexOf(0)))
    setHelping(false)
    setRight([])
    setParty(false)
    setGained(false)
  }

  const enter = (cell: number, digit: number) => {
    if (done || givens[cell] !== 0 || values[cell] === digit || (digit !== 0 && placed(digit) >= size)) return
    const next = afterEntry(state, cell, digit)
    const finished = next.solved > solved
    setState(next)
    setGained(finished)
    const others = right.filter((r) => r.cell !== cell)
    const turn = Math.max(0, ...right.map((r) => r.turn)) + 1
    setRight(digit !== 0 && digit === solution[cell] ? [...others, { cell, turn, until: Date.now() + RIGHT_MS }] : others)
    if (finished && !calmMotion()) setParty(true)
    setSelected(cell)
    setHelping(false)
    setPadOpen(false)
  }

  const help = () => {
    setPadOpen(false)
    if (wrong.length > 0) setSelected(wrongCell)
    else if (helping && step) return enter(step.cell, step.digit)
    else {
      const found = findStep(shape, values)
      // Bei Stufe 3 soll das Kind das Feld selbst finden, sonst wird es gezeigt.
      if (found && found.level < 3) setSelected(found.cell)
    }
    setHelping(true)
  }

  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      // Tasten in einem offenen Fenster (z. B. der Seitenauswahl beim Drucken) gehören nicht dem Brett.
      if (event.target instanceof Element && event.target.closest('dialog')) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -size, ArrowDown: size }
      if (/^[1-9]$/.test(event.key) && Number(event.key) <= size) enter(selected, Number(event.key))
      else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') enter(selected, 0)
      else if (event.key in moves) setSelected((selected + moves[event.key] + size * size) % (size * size))
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Was farbig hervorgehoben wird: der Bereich der Hilfe oder der Bereich mit der doppelten Zahl.
  const shown: Unit[] = step ? (step.unit ? [step.unit] : shape.units.filter((u) => u.cells.includes(step.cell))) : clashUnit ? [clashUnit] : []
  const tint = (cell: number) => shown.filter((u) => u.cells.includes(cell)).map((u) => `in-${u.kind}`)

  let message = 'Tippe ein leeres Feld an und dann eine Zahl.'
  if (done) {
    const earned = starsFor(level)
    message = PRAISE[solved % PRAISE.length]
    if (gained) message += earned === 1 ? ' Dafür bekommst du einen Stern.' : ` Dafür bekommst du ${earned} Sterne.`
  }
  else if (wrongCell >= 0) {
    const digit = values[wrongCell]
    message = clashUnit
      ? `Die ${digit} gibt es in ${HERE[clashUnit.kind]} schon. Probier eine andere Zahl.`
      : `Die ${digit} passt hier nicht. Probier eine andere Zahl.`
    if (helping && wrong.length > 1) message = `Schau dir zuerst die roten Zahlen an. ${message}`
  } else if (step?.level === 1) message = `In ${HERE[step.unit!.kind]} fehlt nur noch eine Zahl. Welche ist es?`
  else if (step?.level === 2) message = 'In das markierte Feld passt nur noch eine Zahl. Schau, welche Zahlen es in der Zeile, der Spalte und dem Block schon gibt.'
  else if (step) message = `Wo kann die ${step.digit} in ${HERE[step.unit!.kind]} stehen? Dafür gibt es nur ein Feld.`

  return (
    <section className="kids" style={{ '--n': size } as CSSProperties}>
      {party && <Fireworks onDone={() => setParty(false)} />}
      <div className="kids-choice">
        <div className="tabs" role="group" aria-label="Größe">
          {([4, 6] as Size[]).map((s) => (
            <button key={s} type="button" aria-pressed={size === s} onClick={() => size !== s && start(s, level)}>
              {s}x{s}
            </button>
          ))}
        </div>
        <div className="tabs" role="group" aria-label="Stufe">
          {([1, 2, 3] as Level[]).map((l) => (
            <button key={l} type="button" aria-pressed={level === l} aria-label={`Stufe ${l}`} title={l === 1 ? '1 Stern je gelöstem Rätsel' : `${l} Sterne je gelöstem Rätsel`} onClick={() => level !== l && start(size, l)}>
              {'★'.repeat(l)}
            </button>
          ))}
        </div>
        <PrintButton make={printJob} />
        <span className={gained ? 'kids-score gain' : 'kids-score'} aria-label={stars === 1 ? '1 Stern gesammelt' : `${stars} Sterne gesammelt`}>
          <b>★</b> {stars}
        </span>
      </div>

      <div className="kboard-wrap">
        <div className={done ? 'kboard done' : 'kboard'} role="grid" aria-label={`Sudoku ${size} mal ${size}`}>
          {values.map((digit, cell) => {
            const row = Math.floor(cell / size)
            const col = cell % size
            const classes = ['kcell', 'tint', ...tint(cell)]
            if (givens[cell] !== 0) classes.push('given')
            if (wrong.includes(cell)) classes.push('error')
            if (cell === selected && !done) classes.push('selected')
            if (cell === clash) classes.push('cause')
            // Zwei gleiche Animationen im Wechsel, damit das Leuchten auf demselben Feld neu beginnt.
            const glow = right.find((r) => r.cell === cell)
            if (glow) classes.push(glow.turn % 2 ? 'right-a' : 'right-b')
            if (step && step.level < 3 && cell === step.cell) classes.push('target')
            if ((col + 1) % shape.boxCols === 0 && col < size - 1) classes.push('box-right')
            if ((row + 1) % shape.boxRows === 0 && row < size - 1) classes.push('box-bottom')
            return (
              <button
                key={cell}
                type="button"
                role="gridcell"
                className={classes.join(' ')}
                aria-label={`Zeile ${row + 1}, Spalte ${col + 1}, ${digit === 0 ? 'leer' : digit}${givens[cell] ? ', vorgegeben' : ''}`}
                onClick={() => select(cell)}
              >
                {digit || ''}
              </button>
            )
          })}
        </div>
        {showPad && (
          <CellPad
            cell={selected}
            size={size}
            locked={new Set(Array.from({ length: size }, (_, i) => i + 1).filter((d) => placed(d) >= size))}
            active={(d) => values[selected] === d}
            onDigit={(d) => {
              enter(selected, d)
              setPadOpen(false)
            }}
            onErase={() => enter(selected, 0)}
            canErase={values[selected] !== 0}
          />
        )}
      </div>

      <p className="kids-message" role="status">
        {message}
      </p>

      {done ? (
        <div className="kids-actions">
          <button type="button" className="primary" onClick={() => start(size, level)}>
            Nächstes Rätsel
          </button>
        </div>
      ) : (
        <>
          <div className="kids-pad">
            {Array.from({ length: size }, (_, i) => i + 1).map((digit) => (
              <button key={digit} type="button" disabled={placed(digit) >= size} onClick={() => enter(selected, digit)}>
                {digit}
              </button>
            ))}
          </div>
          <div className="kids-actions">
            <button type="button" disabled={givens[selected] !== 0 || values[selected] === 0} onClick={() => enter(selected, 0)}>
              <Icon name="erase" />
              Löschen
            </button>
            <button type="button" onClick={help}>
              <Icon name="hint" />
              {helping && step ? 'Zeig es mir' : 'Hilfe'}
            </button>
            <button type="button" onClick={() => start(size, level)}>
              Neues Rätsel
            </button>
          </div>
        </>
      )}
    </section>
  )
}
