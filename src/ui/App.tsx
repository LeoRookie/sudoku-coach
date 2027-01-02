import { useEffect, useReducer, useRef, useState } from 'react'
import { explain, findHint, highlightFor, regionHint, techniqueName } from '../coach/hints'
import { LESSONS } from '../coach/lessons'
import { DIGITS, has } from '../engine/board'
import { DIFFICULTIES, difficultySpec, type Difficulty, type Puzzle } from '../engine/generator'
import { createPuzzle } from '../game/createPuzzle'
import { gameReducer, isFull, isSolved, restoreGame, visibleErrors, type GameAction } from '../game/game'
import { loadSettings, SETTINGS, type SwitchKey } from '../game/settings'
import { applyTheme, deviceTheme, THEMES } from '../game/theme'
import { load, save } from '../profiles/session'
import type { ProfileInfo } from '../profiles/store'
import { Board, Legend } from './Board'
import { CellPad, useCellPadDismiss } from './CellPad'
import { PrintButton, PUZZLES_PER_SHEET, type PrintJob } from './PrintSheet'
import { Dialog } from './Dialog'
import { Icon } from './icons'
import { Kids } from '../kids/Kids'
import { Learn } from './Learn'
import { initial, useSyncStatus } from './Profiles'
import { formatTime, useTimer } from './useTimer'

const ARROWS: Record<string, [rows: number, cols: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

function actionForKey(event: KeyboardEvent, cleanNotes: boolean): GameAction | null {
  const key = event.key.toLowerCase()
  if (event.ctrlKey || event.metaKey) {
    if (key === 'z') return { type: event.shiftKey ? 'redo' : 'undo' }
    if (key === 'y') return { type: 'redo' }
    return null
  }
  if (event.altKey) return null
  const arrow = ARROWS[event.key]
  if (arrow) return { type: 'move', rows: arrow[0], cols: arrow[1] }
  if (/^[1-9]$/.test(key)) return { type: 'digit', digit: Number(key), cleanNotes }
  if (key === 'backspace' || key === 'delete' || key === '0') return { type: 'erase' }
  if (key === 'n') return { type: 'toggle-notes' }
  return null
}

interface Props {
  profile: ProfileInfo
  /** Ein Fenster außerhalb der App ist offen; Spielzeit und Tastatur ruhen. */
  suspended: boolean
  onProfiles(): void
  /** Öffnet die Seite „Profilverwaltung“. */
  onAdmin(): void
}

export function App({ profile, suspended, onProfiles, onAdmin }: Props) {
  const offline = useSyncStatus() === 'offline'
  const [game, dispatch] = useReducer(gameReducer, null, () => restoreGame(load('game')))
  const [settings, setSettings] = useState(loadSettings)
  const { instantCheck, cleanNotes, kidsMode } = settings
  const [dialog, setDialog] = useState<'new' | 'solved' | 'settings' | null>(null)
  const [paused, setPaused] = useState(false)
  const [creating, setCreating] = useState<Difficulty | null>(null)
  const [failed, setFailed] = useState(false)
  const [padOpen, setPadOpen] = useState(false)
  const [view, setView] = useState<'play' | 'learn'>('play')
  /** 0 = kein Hinweis offen, 1 = Technik, 2 = Region, 3 = Lösung mit Begründung */
  const [hintStage, setHintStage] = useState<0 | 1 | 2 | 3>(0)

  const solved = game !== null && isSolved(game)
  const playing = game !== null && !solved && !paused && !creating && dialog === null && view === 'play' && !suspended && !kidsMode
  const timer = useTimer(playing)

  /** Blatt zum Ausdrucken: neue 9x9-Rätsel in der Schwierigkeit des laufenden Spiels. */
  const printJob = async (pages: number): Promise<PrintJob> => {
    const difficulty = game?.difficulty ?? 'leicht'
    const puzzles: Puzzle[] = []
    // Immer nur ein paar Rätsel gleichzeitig erzeugen, damit das Gerät nicht überlastet wird.
    while (puzzles.length < pages * PUZZLES_PER_SHEET[9]) {
      const batch = Math.min(4, pages * PUZZLES_PER_SHEET[9] - puzzles.length)
      puzzles.push(...(await Promise.all(Array.from({ length: batch }, () => createPuzzle(difficulty)))))
    }
    return { title: `Sudoku 9x9, ${difficultySpec(difficulty).name}`, size: 9, boxRows: 3, boxCols: 3, grids: puzzles.map((p) => p.givens) }
  }

  const start = async (difficulty: Difficulty, closeDialog = true) => {
    if (closeDialog) setDialog(null)
    setFailed(false)
    setCreating(difficulty)
    try {
      const puzzle = await createPuzzle(difficulty)
      dispatch({ type: 'start', puzzle })
      timer.reset()
      setPaused(false)
    } catch {
      setFailed(true)
    } finally {
      setCreating(null)
    }
  }

  const restart = () => {
    dispatch({ type: 'restart' })
    timer.reset()
    setPaused(false)
    setDialog(null)
  }

  // Beim allerersten Besuch sofort ein Rätsel zeigen (im Kindermodus erst, wenn er verlassen wird).
  const booted = useRef(false)
  useEffect(() => {
    if (booted.current || kidsMode) return
    booted.current = true
    // Ein gerade offenes Fenster bleibt dabei offen.
    if (!game) void start('leicht', false)
  })

  useEffect(() => {
    if (game) save('game', game)
  }, [game])
  useEffect(() => save('settings', settings), [settings])
  useEffect(() => applyTheme(settings.theme), [settings.theme])

  const wasSolved = useRef(solved)
  useEffect(() => {
    if (solved && !wasSolved.current) setDialog('solved')
    wasSolved.current = solved
  }, [solved])

  useEffect(() => {
    if (!playing) return
    const onKey = (event: KeyboardEvent) => {
      // Tasten in einem offenen Fenster (z. B. der Seitenauswahl beim Drucken) gehören nicht dem Brett.
      if (event.target instanceof Element && event.target.closest('dialog')) return
      const action = actionForKey(event, cleanNotes)
      if (!action) return
      event.preventDefault()
      dispatch(action)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing, cleanNotes])

  // Tastatur-Fokus folgt der Auswahl, wenn er schon auf dem Brett liegt.
  const selected = game?.selected
  useEffect(() => {
    if (document.activeElement?.classList.contains('cell')) {
      document.querySelector<HTMLElement>('.cell.selected')?.focus()
    }
  }, [selected])

  // Ziffernblock am Feld: Ein Tipp auf die schon ausgewählte, freie Zelle öffnet ihn, jeder andere Tipp schließt ihn.
  const select = (cell: number) => {
    const reopen = settings.cellPad && cell === game?.selected && !game.givens[cell] && !padOpen
    setPadOpen(reopen)
    dispatch({ type: 'select', cell })
  }
  const showPad = padOpen && playing && settings.cellPad && !game.givens[game.selected]
  useCellPadDismiss(showPad, () => setPadOpen(false))
  useEffect(() => setPadOpen(false), [selected])

  // Ein Hinweis gilt für genau einen Brettstand; jede Änderung der Ziffern schließt ihn.
  const values = game?.values
  useEffect(() => setHintStage(0), [values])
  const hint = hintStage > 0 && playing ? findHint(game) : null
  const highlight = hint?.kind === 'step' && hintStage >= 2 ? highlightFor(hint.step, hint.state, hintStage === 2 ? 2 : 3) : null
  const openHint = () => {
    setPadOpen(false)
    setHintStage(1)
    dispatch({ type: 'count-hint' })
  }

  const errors = hint?.kind === 'errors' ? new Set(hint.cells) : game ? visibleErrors(game, settings) : new Set<number>()
  const toggle = (key: SwitchKey) => setSettings((s) => ({ ...s, [key]: !s[key] }))
  const remaining = (digit: number) => 9 - (game?.values.filter((v) => v === digit).length ?? 0)
  const locked = new Set(settings.lockComplete ? DIGITS.filter((d) => remaining(d) <= 0) : [])

  let status = ''
  if (failed) status = 'Das Rätsel konnte nicht erstellt werden. Bitte versuche es noch einmal.'
  else if (game && solved) status = 'Gelöst.'
  else if (game?.checked) {
    const n = game.checked.length
    status = n === 0 ? 'Bisher ist alles richtig.' : n === 1 ? 'Eine Ziffer ist falsch.' : `${n} Ziffern sind falsch.`
  } else if (game && isFull(game)) status = 'Das Brett ist voll, aber es steckt noch ein Fehler darin.'
  else if (game && instantCheck && game.mistakes > 0) status = `Fehler bisher: ${game.mistakes}`

  return (
    <main>
      <header>
        <h1>Sudoku-Coach</h1>
        <button type="button" className="icon" aria-label="Einstellungen" onClick={() => setDialog('settings')}>
          <Icon name="settings" />
        </button>
        <button
          type="button"
          className={offline ? 'avatar offline' : 'avatar'}
          aria-label={`Profil ${profile.name}${offline ? ', nicht mit dem Server abgeglichen' : ''}. Profile öffnen`}
          onClick={onProfiles}
        >
          {initial(profile.name)}
        </button>
      </header>
      <nav className="modes" aria-label="Bereich">
        {!kidsMode && (
          <div className="tabs">
            <button type="button" aria-pressed={view === 'play'} onClick={() => setView('play')}>
              Spielen
            </button>
            <button type="button" aria-pressed={view === 'learn'} onClick={() => setView('learn')}>
              Lernen
            </button>
          </div>
        )}
        {!kidsMode && <PrintButton make={printJob} />}
        <button
          type="button"
          className="kids-toggle"
          aria-pressed={kidsMode}
          aria-label="Kindermodus"
          title="Kindermodus: kleine Bretter 4x4 und 6x6"
          onClick={() => setSettings((s) => ({ ...s, kidsMode: !s.kidsMode }))}
        >
          <Icon name="kids" />
          <span>Kinder</span>
        </button>
      </nav>

      {kidsMode && <Kids active={dialog === null && !suspended} cellPad={settings.cellPad} />}
      {!kidsMode && view === 'learn' && <Learn cellPad={settings.cellPad} />}

      <section className="play" hidden={kidsMode || view !== 'play'} aria-busy={creating !== null}>
        <div className="info">
          <button type="button" className="primary" disabled={creating !== null} onClick={() => setDialog('new')}>
            Neues Spiel
          </button>
          <span>{game ? difficultySpec(game.difficulty).name : ''}</span>
          <button
            type="button"
            className="timer"
            disabled={!game || solved || creating !== null}
            aria-label={`${paused ? 'Weiterspielen' : 'Pause'}, Spielzeit ${formatTime(timer.seconds)}`}
            onClick={() => setPaused(!paused)}
          >
            {formatTime(timer.seconds)}
            <Icon name={paused ? 'play' : 'pause'} />
          </button>
        </div>

        <div className="stage">
          {game && !paused && !creating ? (
            <div className="board-wrap">
              <Board
                values={game.values}
                givens={game.givens}
                notes={game.notes}
                selected={game.selected}
                errors={errors}
                highlight={highlight}
                highlightRegions={settings.highlightRegions}
                highlightSame={settings.highlightSame}
                onSelect={select}
              />
              {showPad && (
                <CellPad
                  cell={game.selected}
                  locked={locked}
                  active={(d) => (game.noteMode ? has(game.notes[game.selected], d) : game.values[game.selected] === d)}
                  noteMode={game.noteMode}
                  onDigit={(digit) => {
                    dispatch({ type: 'digit', digit, cleanNotes })
                    setPadOpen(false)
                  }}
                  onErase={() => {
                    dispatch({ type: 'erase' })
                    setPadOpen(false)
                  }}
                  onToggleNotes={() => dispatch({ type: 'toggle-notes' })}
                />
              )}
            </div>
          ) : (
            <div className="board cover">
              {creating ? (
                <p role="status">Rätsel wird erstellt …</p>
              ) : paused ? (
                <button type="button" className="primary" onClick={() => setPaused(false)}>
                  Weiterspielen
                </button>
              ) : null}
            </div>
          )}
        </div>

        {hint ? (
          <div className="controls coach">
            <h2>{hint.kind === 'step' ? techniqueName(hint.step) : 'Hinweis'}</h2>
            {hint.kind === 'errors' && (
              <p role="status">
                {hint.cells.length === 1 ? 'Eine Ziffer auf dem Brett ist falsch.' : `${hint.cells.length} Ziffern auf dem Brett sind falsch.`}{' '}
                Sie sind markiert. Korrigiere sie zuerst, sonst führt jeder Hinweis in die Irre.
              </p>
            )}
            {hint.kind === 'none' && <p role="status">Für diesen Stand kenne ich keinen logischen Schritt mit den Techniken der App.</p>}
            {hint.kind === 'step' && (
              <>
                <p role="status">
                  {hintStage === 1 && `Der nächste Schritt gelingt mit dieser Technik: ${LESSONS[hint.step.technique].summary}`}
                  {hintStage === 2 && regionHint(hint.step)}
                  {hintStage === 3 && explain(hint.step)}
                </p>
                {highlight && hintStage === 3 && <Legend highlight={highlight} />}
              </>
            )}
            <div className="coach-actions">
              {hint.kind === 'step' && hintStage < 3 && (
                <button type="button" className="primary" onClick={() => setHintStage(hintStage === 1 ? 2 : 3)}>
                  Mehr zeigen
                </button>
              )}
              {hint.kind === 'step' && hintStage === 3 && (
                <button type="button" className="primary" onClick={() => dispatch({ type: 'apply-hint', step: hint.step })}>
                  {hint.step.placements.length > 0 ? 'Ziffer eintragen' : 'Kandidaten streichen'}
                </button>
              )}
              <button type="button" onClick={() => setHintStage(0)}>
                Schließen
              </button>
              {hint.kind === 'step' && <span className="aside">Hinweis {hintStage} von 3</span>}
            </div>
          </div>
        ) : (
        <div className="controls">
          <p className="status" role="status">{status}</p>
          <div className="tools">
            <button type="button" disabled={!playing || !game.past.length} onClick={() => dispatch({ type: 'undo' })}>
              <Icon name="undo" />
              Zurück
            </button>
            <button type="button" disabled={!playing || !game.future.length} onClick={() => dispatch({ type: 'redo' })}>
              <Icon name="redo" />
              Vor
            </button>
            <button type="button" disabled={!playing} onClick={() => dispatch({ type: 'erase' })}>
              <Icon name="erase" />
              Löschen
            </button>
            <button
              type="button"
              disabled={!playing}
              aria-pressed={game?.noteMode ?? false}
              onClick={() => dispatch({ type: 'toggle-notes' })}
            >
              <Icon name="notes" />
              Notizen
            </button>
            <button type="button" disabled={!playing} onClick={openHint}>
              <Icon name="hint" />
              Hinweis
            </button>
          </div>
          <div className={game?.noteMode ? 'pad pad-notes' : 'pad'}>
            {DIGITS.map((d) => (
              <button
                key={d}
                type="button"
                disabled={!playing || locked.has(d)}
                aria-label={`${d}, noch ${Math.max(0, remaining(d))} übrig`}
                onClick={() => dispatch({ type: 'digit', digit: d, cleanNotes })}
              >
                {d}
                <small>{Math.max(0, remaining(d))}</small>
              </button>
            ))}
          </div>
          {!instantCheck && (
            <div className="options">
              <button type="button" disabled={!playing} onClick={() => dispatch({ type: 'check' })}>
                <Icon name="check" />
                Prüfen
              </button>
            </div>
          )}
        </div>
        )}
      </section>

      {dialog === 'new' && (
        <Dialog title="Neues Spiel" onClose={() => setDialog(null)}>
          <ul className="levels">
            {DIFFICULTIES.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => void start(d.id)}>
                  <b>{d.name}</b>
                  {d.description}
                </button>
              </li>
            ))}
          </ul>
          <div className="dialog-actions">
            {game && (
              <button type="button" onClick={restart}>
                Dieses Rätsel neu beginnen
              </button>
            )}
            <button type="button" onClick={() => setDialog(null)}>
              Abbrechen
            </button>
          </div>
        </Dialog>
      )}

      {dialog === 'settings' && (
        <Dialog title="Einstellungen" onClose={() => setDialog(null)}>
          <fieldset className="themes">
            <legend>Farbschema</legend>
            {THEMES.map(({ id, name }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="theme"
                  checked={(settings.theme ?? deviceTheme()) === id}
                  onChange={() => setSettings((s) => ({ ...s, theme: id }))}
                />
                <span className="theme-sample" data-theme={id} aria-hidden="true">
                  <i>5</i>
                  <i>3</i>
                  <i>8</i>
                </span>
                {name}
              </label>
            ))}
          </fieldset>
          <div className="settings">
            {SETTINGS.map(({ key, name, description }) => (
              <label key={key}>
                <b>{name}</b>
                <small>{description}</small>
                <input id={`setting-${key}`} type="checkbox" role="switch" checked={settings[key]} onChange={() => toggle(key)} />
              </label>
            ))}
          </div>
          <div className="dialog-actions">
            <button type="button" className="primary" onClick={() => setDialog(null)}>
              Fertig
            </button>
            <a
              href="#verwaltung"
              onClick={(event) => {
                event.preventDefault()
                onAdmin()
              }}
            >
              Profilverwaltung
            </a>
          </div>
        </Dialog>
      )}

      {dialog === 'solved' && game && (
        <Dialog title="Gelöst!" onClose={() => setDialog(null)}>
          <p>
            {difficultySpec(game.difficulty).name}, Zeit {formatTime(timer.seconds)},{' '}
            {game.mistakes === 0 ? 'ohne Fehler' : game.mistakes === 1 ? 'mit einem Fehler' : `mit ${game.mistakes} Fehlern`},{' '}
            {game.hints === 0 ? 'ohne Hinweis' : game.hints === 1 ? 'mit einem Hinweis' : `mit ${game.hints} Hinweisen`}.
          </p>
          <div className="dialog-actions">
            <button type="button" className="primary" onClick={() => setDialog('new')}>
              Neues Spiel
            </button>
            <button type="button" onClick={() => setDialog(null)}>
              Brett ansehen
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
