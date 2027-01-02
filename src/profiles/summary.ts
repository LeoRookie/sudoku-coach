import { GOAL, parseProgress } from '../coach/progress'
import { difficultySpec } from '../engine/generator'
import { TECHNIQUES } from '../engine/techniques'
import { isSolved, restoreGame } from '../game/game'
import { parseSettings, type Settings } from '../game/settings'
import { restoreKids } from '../kids/Kids'
import type { ProfileInfo, StoredProfile } from './store'

/** Was die Profilverwaltung zu einem Profil zeigt, aus den gespeicherten Daten gelesen. */
export interface ProfileSummary {
  info: ProfileInfo
  settings: Settings
  /** Laufendes 9x9-Spiel; null, wenn noch keines begonnen wurde */
  game: { difficulty: string; filled: number; seconds: number; mistakes: number; hints: number; solved: boolean } | null
  /** Im Bereich „Lernen“ gelöste Übungen */
  exercises: number
  /** Techniken, deren Übungsziel erreicht ist */
  mastered: number
  techniques: number
  /** Stand des Kindermodus; null, wenn er nie genutzt wurde */
  kids: { size: number; level: number; solved: number; stars: number } | null
}

export function summarize({ info, data }: StoredProfile): ProfileSummary {
  const game = restoreGame(data.game)
  const progress = Object.values(parseProgress(data.progress))
  const kids = restoreKids(data.kids)
  const seconds = typeof data.seconds === 'number' && data.seconds > 0 ? Math.floor(data.seconds) : 0
  return {
    info,
    settings: parseSettings(data.settings),
    game: game && {
      difficulty: difficultySpec(game.difficulty).name,
      filled: game.values.filter((value) => value !== 0).length,
      seconds,
      mistakes: game.mistakes,
      hints: game.hints,
      solved: isSolved(game),
    },
    exercises: progress.reduce((sum, n) => sum + n, 0),
    mastered: progress.filter((n) => n >= GOAL).length,
    techniques: TECHNIQUES.length,
    kids: kids && { size: kids.puzzle.size, level: kids.puzzle.level, solved: kids.solved, stars: kids.stars },
  }
}
