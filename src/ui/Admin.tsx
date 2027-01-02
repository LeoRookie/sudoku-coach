import { useEffect, useState } from 'react'
import { SETTINGS } from '../game/settings'
import { THEMES } from '../game/theme'
import { allProfiles, deleteProfile, profileStore } from '../profiles/session'
import { matchesSearch, ProfileError, type ProfileInfo } from '../profiles/store'
import { summarize, type ProfileSummary } from '../profiles/summary'
import { Dialog } from './Dialog'
import { formatTime } from './useTimer'

interface Props {
  /** Das Profil, mit dem gerade gespielt wird */
  activeId: string | null
  onDeleted(id: string): void
  onBack(): void
}

/** Kurze Spaltentitel für die Schalter; der volle Name steht im Tooltip. */
const SHORT: Record<(typeof SETTINGS)[number]['key'], string> = {
  instantCheck: 'Fehler sofort',
  markDuplicates: 'Doppelte',
  highlightRegions: 'Bereiche',
  highlightSame: 'Gleiche Ziffern',
  lockComplete: 'Ziffern sperren',
  cleanNotes: 'Notizen aufräumen',
  cellPad: 'Ziffernblock',
}

const NONE = '–'
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('de-DE', { dateStyle: 'medium' }) : NONE)
const moment = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
const onOff = (on: boolean) => (on ? 'An' : 'Aus')
const themeName = (profile: ProfileSummary) => THEMES.find((t) => t.id === profile.settings.theme)?.name ?? 'wie Gerät'

/** Profilverwaltung: alle Profile mit ihren Einstellungen und Ständen, dazu das Löschen. */
export function Admin({ activeId, onDeleted, onBack }: Props) {
  const shared = profileStore().shared
  const [profiles, setProfiles] = useState<ProfileSummary[] | null>(null)
  const [search, setSearch] = useState('')
  const [doomed, setDoomed] = useState<ProfileInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = () => {
    allProfiles()
      .then((all) => setProfiles(all.map(summarize)))
      .catch(() => {
        setProfiles([])
        setError('Die Profile konnten nicht geladen werden. Prüfe die Internetverbindung.')
      })
  }
  useEffect(refresh, [])

  const remove = async (profile: ProfileInfo) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await deleteProfile(profile.id)
      setNotice(`Profil „${profile.name}“ (${profile.id}) wurde gelöscht.`)
      onDeleted(profile.id)
    } catch (problem) {
      setError(problem instanceof ProfileError ? problem.message : 'Das Löschen hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.')
    } finally {
      setBusy(false)
      setDoomed(null)
      refresh()
    }
  }

  const shown = profiles?.filter((profile) => matchesSearch(profile.info, search)) ?? []
  return (
    <main className="admin">
      <header>
        <h1>Profilverwaltung</h1>
        <a
          href="#"
          onClick={(event) => {
            event.preventDefault()
            onBack()
          }}
        >
          Zurück zur App
        </a>
      </header>
      <p className="aside">
        {shared
          ? 'Alle Profile aus der zentralen Tabelle auf dem Server. Es gibt keine Zugangskontrolle: Jeder Nutzer der App kann diese Seite öffnen und Profile löschen.'
          : 'Es ist kein Server eingerichtet. Die Tabelle zeigt die Profile aus diesem Browser.'}
      </p>
      <div className="admin-tools">
        <input
          type="search"
          className="search"
          value={search}
          placeholder="Suchen (Name oder ID)"
          aria-label="Profil suchen"
          autoComplete="off"
          onChange={(event) => setSearch(event.target.value)}
        />
        <span className="aside" role="status">
          {profiles === null ? 'Profile werden geladen …' : `${shown.length} von ${profiles.length} Profilen`}
        </span>
      </div>
      {notice && <p role="status">{notice}</p>}
      <p className="feedback" role="alert">
        {error}
      </p>
      {profiles !== null && shown.length === 0 && !error && <p>{profiles.length === 0 ? 'Noch gibt es kein Profil.' : `Kein Profil passt zu „${search.trim()}“.`}</p>}
      {shown.length > 0 && (
        <div className="admin-table">
          <table>
            <thead>
              <tr>
                <th colSpan={4} scope="colgroup">
                  Profil
                </th>
                <th colSpan={5} scope="colgroup">
                  Spiel 9x9
                </th>
                <th colSpan={2} scope="colgroup">
                  Lernen
                </th>
                <th colSpan={4} scope="colgroup">
                  Kindermodus
                </th>
                <th colSpan={SETTINGS.length + 1} scope="colgroup">
                  Einstellungen
                </th>
                <th />
              </tr>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">ID</th>
                <th scope="col">Angelegt</th>
                <th scope="col">Zuletzt gespeichert</th>
                <th scope="col">Schwierigkeit</th>
                <th scope="col">Zellen gefüllt</th>
                <th scope="col">Spielzeit</th>
                <th scope="col">Fehler</th>
                <th scope="col">Hinweise</th>
                <th scope="col">Übungen gelöst</th>
                <th scope="col">Techniken sicher</th>
                <th scope="col">Aktiv</th>
                <th scope="col">Brett</th>
                <th scope="col">Sterne</th>
                <th scope="col">Rätsel gelöst</th>
                <th scope="col">Farbschema</th>
                {SETTINGS.map(({ key, name }) => (
                  <th key={key} scope="col" title={name}>
                    {SHORT[key]}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr">Löschen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((profile) => {
                const { info, game, kids, settings } = profile
                return (
                  <tr key={info.id} className={info.id === activeId ? 'current' : undefined}>
                    <th scope="row">
                      {info.name}
                      {info.id === activeId && <small> (aktiv)</small>}
                    </th>
                    <td>{info.id}</td>
                    <td>{day(info.createdAt)}</td>
                    <td>{moment(info.updatedAt)}</td>
                    <td>{game ? game.difficulty : NONE}</td>
                    <td>{game ? `${game.filled} von 81${game.solved ? ' (gelöst)' : ''}` : NONE}</td>
                    <td>{game ? formatTime(game.seconds) : NONE}</td>
                    <td>{game ? game.mistakes : NONE}</td>
                    <td>{game ? game.hints : NONE}</td>
                    <td>{profile.exercises}</td>
                    <td>
                      {profile.mastered} von {profile.techniques}
                    </td>
                    <td>{onOff(settings.kidsMode)}</td>
                    <td>{kids ? `${kids.size}x${kids.size}, Stufe ${kids.level}` : NONE}</td>
                    <td>{kids ? kids.stars : NONE}</td>
                    <td>{kids ? kids.solved : NONE}</td>
                    <td>{themeName(profile)}</td>
                    {SETTINGS.map(({ key }) => (
                      <td key={key}>{onOff(settings[key])}</td>
                    ))}
                    <td>
                      <button type="button" className="danger" disabled={busy} aria-label={`Profil ${info.name} löschen`} onClick={() => setDoomed(info)}>
                        Löschen
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {doomed && (
        <Dialog title="Profil löschen?" onClose={() => setDoomed(null)}>
          <p>
            Das Profil <b>{doomed.name}</b> ({doomed.id}) wird mit Spielstand, Lernfortschritt und Einstellungen endgültig gelöscht.
            {shared && ' Das gilt für alle Geräte.'} Das lässt sich nicht rückgängig machen.
          </p>
          {doomed.id === activeId && <p>Mit diesem Profil spielst du gerade. Danach wählst du ein anderes oder legst ein neues an.</p>}
          <div className="dialog-actions">
            <button type="button" className="primary danger" disabled={busy} onClick={() => void remove(doomed)}>
              Endgültig löschen
            </button>
            <button type="button" disabled={busy} onClick={() => setDoomed(null)}>
              Abbrechen
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
