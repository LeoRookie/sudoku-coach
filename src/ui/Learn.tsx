import { useEffect, useMemo, useState } from 'react'
import { explain, highlightFor, regionHint } from '../coach/hints'
import { LESSONS, LEVEL_TITLES } from '../coach/lessons'
import { checkCells, checkPlacement, createExercise, isPlacement, positionCount, showsCandidates } from '../coach/practice'
import { DIGITS } from '../engine/board'
import { TECHNIQUE_BY_ID, TECHNIQUES, type Step, type TechniqueId } from '../engine/techniques'
import { load, save } from '../profiles/session'
import { Board, Legend } from './Board'
import { CellPad, useCellPadDismiss } from './CellPad'

/** So viele selbst gelöste Übungen gelten als sicher beherrscht. */
const GOAL = 5
const NO_NOTES: readonly number[] = new Array<number>(81).fill(0)

type Progress = Partial<Record<TechniqueId, number>>

function loadProgress(): Progress {
  const stored = load('progress')
  if (typeof stored !== 'object' || stored === null) return {}
  const values = stored as Record<string, unknown>
  return Object.fromEntries(
    TECHNIQUES.flatMap(({ id }) => {
      const n = values[id]
      return typeof n === 'number' && Number.isInteger(n) && n > 0 ? [[id, n]] : []
    }),
  )
}

/** `cellPad`: Einstellung „Ziffernblock am Feld“, gilt auch für Übungen mit Zifferneingabe. */
export function Learn({ cellPad }: { cellPad: boolean }) {
  const [open, setOpen] = useState<{ id: TechniqueId; practice: boolean } | null>(null)
  const [progress, setProgress] = useState(loadProgress)
  useEffect(() => save('progress', progress), [progress])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [open])

  if (!open) return <LessonList progress={progress} onOpen={(id) => setOpen({ id, practice: false })} />
  if (!open.practice) {
    return <LessonView id={open.id} onBack={() => setOpen(null)} onPractice={() => setOpen({ id: open.id, practice: true })} />
  }
  return (
    <Practice
      key={open.id}
      id={open.id}
      cellPad={cellPad}
      solved={progress[open.id] ?? 0}
      onSolved={() => setProgress((p) => ({ ...p, [open.id]: (p[open.id] ?? 0) + 1 }))}
      onBack={() => setOpen({ id: open.id, practice: false })}
    />
  )
}

function LessonList({ progress, onOpen }: { progress: Progress; onOpen(id: TechniqueId): void }) {
  return (
    <section className="learn-list">
      <p>
        Jede Lektion erklärt eine Lösungstechnik an einem Beispiel und bietet dazu Übungsrätsel. Die Reihenfolge führt
        vom Einfachen zum Schweren.
      </p>
      {[1, 2, 3, 4].map((level) => (
        <div key={level}>
          <h2>{LEVEL_TITLES[level]}</h2>
          <ul>
            {TECHNIQUES.filter((t) => t.level === level).map((t) => {
              const done = Math.min(progress[t.id] ?? 0, GOAL)
              return (
                <li key={t.id}>
                  <button type="button" className="lesson-item" onClick={() => onOpen(t.id)}>
                    <b>{t.name}</b>
                    <small>{LESSONS[t.id].summary}</small>
                    <span className="meter" aria-label={`${done} von ${GOAL} Übungen gelöst`}>
                      <span style={{ width: `${(done / GOAL) * 100}%` }} />
                    </span>
                    <span className="count">
                      {done} von {GOAL}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}

function LessonView({ id, onBack, onPractice }: { id: TechniqueId; onBack(): void; onPractice(): void }) {
  const technique = TECHNIQUE_BY_ID[id]
  const lesson = LESSONS[id]
  const example = useMemo(() => createExercise(id, 0), [id])
  const [step] = example.steps
  const highlight = highlightFor(step, example.state, 3)
  return (
    <section className="play">
      <div className="info">
        <button type="button" className="back" onClick={onBack}>
          Alle Lektionen
        </button>
      </div>
      <div className="stage">
        <Board values={example.values} givens={example.values} notes={NO_NOTES} selected={null} highlight={highlight} onSelect={() => {}} />
      </div>
      <div className="controls coach">
        <h2>{technique.name}</h2>
        <p className="aside">Englisch: {technique.english}</p>
        <p>{lesson.idea}</p>
        <h3>So findest du das Muster</h3>
        <p>{lesson.search}</p>
        <h3>Im Beispiel</h3>
        <p>{explain(step)}</p>
        <Legend highlight={highlight} />
        <p className="aside">Z3 S4 steht für Zeile 3, Spalte 4.</p>
        <div className="coach-actions">
          <button type="button" className="primary" onClick={onPractice}>
            Üben
          </button>
        </div>
      </div>
    </section>
  )
}

interface PracticeProps {
  id: TechniqueId
  cellPad: boolean
  solved: number
  onSolved(): void
  onBack(): void
}

function Practice({ id, cellPad, solved, onSolved, onBack }: PracticeProps) {
  const technique = TECHNIQUE_BY_ID[id]
  const [first] = useState(() => Math.floor(Math.random() * positionCount(id)))
  const [round, setRound] = useState(0)
  const exercise = useMemo(() => createExercise(id, first + round, Math.random), [id, first, round])
  const [selected, setSelected] = useState<number | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set())
  const [tip, setTip] = useState(false)
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<{ step: Step; own: boolean } | null>(null)
  const placement = isPlacement(id)
  const [padOpen, setPadOpen] = useState(false)
  const showPad = padOpen && cellPad && placement && !result && selected !== null
  useCellPadDismiss(showPad, () => setPadOpen(false))

  const finish = (step: Step, own: boolean) => {
    setResult({ step, own })
    setMessage('')
    if (own) onSolved()
  }
  const next = () => {
    setRound(round + 1)
    setSelected(null)
    setPadOpen(false)
    setPicked(new Set())
    setTip(false)
    setMessage('')
    setResult(null)
  }
  const select = (cell: number) => {
    if (result || exercise.values[cell]) return
    setMessage('')
    if (placement) {
      // Wie im Spiel: Ein zweiter Tipp auf die ausgewählte Zelle öffnet den Ziffernblock am Feld.
      setPadOpen(cellPad && cell === selected && !padOpen)
      return setSelected(cell)
    }
    const cells = new Set(picked)
    if (!cells.delete(cell)) cells.add(cell)
    setPicked(cells)
  }
  const enter = (digit: number) => {
    if (result) return
    setPadOpen(false)
    if (selected === null) return setMessage('Tippe zuerst die Zelle an, in die die Ziffer gehört.')
    const answer = checkPlacement(exercise, selected, digit)
    if (answer === 'wrong') setMessage(`Die ${digit} passt hier nicht. Prüfe Zeile, Spalte und Block noch einmal.`)
    else if (answer === 'other') setMessage(`Die ${digit} stimmt, lässt sich hier aber nicht mit dieser Technik begründen. Such weiter.`)
    else finish(answer, true)
  }
  const check = () => {
    const step = checkCells(exercise, picked)
    if (step) finish(step, true)
    else setMessage('Diese Zellen bilden das gesuchte Muster noch nicht. Du kannst Zellen durch Antippen wieder abwählen.')
  }

  useEffect(() => {
    if (!placement) return
    const onKey = (event: KeyboardEvent) => {
      // Tippen in einem Fenster (z. B. Profilname) gehört nicht zur Übung.
      if (event.target instanceof Element && event.target.closest('dialog')) return
      if (/^[1-9]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) enter(Number(event.key))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const [answer] = exercise.steps
  const highlight = result ? highlightFor(result.step, exercise.state, 3) : tip ? highlightFor(answer, exercise.state, 2) : null
  return (
    <section className="play">
      <div className="info">
        <button type="button" className="back" onClick={onBack}>
          Zur Lektion
        </button>
        <span>
          Gelöst: {Math.min(solved, GOAL)} von {GOAL}
        </span>
      </div>
      <div className="stage">
        <div className="board-wrap">
          <Board
            values={exercise.values}
            givens={exercise.values}
            notes={showsCandidates(id) ? exercise.state.candidates : NO_NOTES}
            selected={selected}
            picked={picked}
            highlight={highlight}
            onSelect={select}
          />
          {showPad && <CellPad cell={selected} onDigit={enter} />}
        </div>
      </div>
      <div className="controls coach">
        <h2>{technique.name}</h2>
        {result ? (
          <>
            <p role="status">
              <b>{result.own ? 'Richtig.' : 'Lösung:'}</b> {explain(result.step)}
            </p>
            <Legend highlight={highlightFor(result.step, exercise.state, 3)} />
            <div className="coach-actions">
              <button type="button" className="primary" onClick={next}>
                Nächste Übung
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{LESSONS[id].task}</p>
            <p className="feedback" role="status">
              {message || (tip ? regionHint(answer) : '')}
            </p>
            {placement && (
              <div className="pad">
                {DIGITS.map((d) => (
                  <button key={d} type="button" onClick={() => enter(d)}>
                    {d}
                  </button>
                ))}
              </div>
            )}
            <div className="coach-actions">
              {!placement && (
                <button type="button" className="primary" disabled={picked.size === 0} onClick={check}>
                  Prüfen
                </button>
              )}
              <button type="button" onClick={() => (tip ? finish(answer, false) : setTip(true))}>
                {tip ? 'Lösung zeigen' : 'Tipp'}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
