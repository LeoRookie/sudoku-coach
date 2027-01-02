import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import { createProfile, openProfile, profileStore, subscribeSync, syncStatus } from '../profiles/session'
import { matchesSearch, NAME_MAX, ProfileError, type ProfileInfo } from '../profiles/store'

interface Props {
  active: ProfileInfo | null
  /** Führt den Wechsel aus; die App wird dafür kurz ausgehängt. */
  onOpen(task: () => Promise<ProfileInfo>): Promise<void>
}

export const initial = (name: string) => [...name][0]?.toUpperCase() ?? '?'
export const useSyncStatus = () => useSyncExternalStore(subscribeSync, syncStatus)

const NO_CONNECTION = 'Das hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.'

/** Profil auswählen oder neu anlegen. */
export function Profiles({ active, onOpen }: Props) {
  const store = profileStore()
  const [profiles, setProfiles] = useState<ProfileInfo[] | null>(null)
  const [name, setName] = useState('')
  const [search, setSearch] = useState('')
  const [kids, setKids] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const offline = useSyncStatus() === 'offline'

  const refresh = () => {
    store
      .list()
      .then(setProfiles)
      .catch(() => {
        setProfiles([])
        setError('Die Profile konnten nicht geladen werden. Prüfe die Internetverbindung.')
      })
  }
  useEffect(refresh, [store])

  const run = async (task: () => Promise<ProfileInfo>) => {
    setBusy(true)
    setError('')
    try {
      await onOpen(task)
    } catch (problem) {
      setError(problem instanceof ProfileError ? problem.message : NO_CONNECTION)
      refresh()
    } finally {
      setBusy(false)
    }
  }
  const create = (event: FormEvent) => {
    event.preventDefault()
    void run(() => createProfile(name, kids))
  }

  const shown = profiles?.filter((profile) => matchesSearch(profile, search)) ?? []
  return (
    <div className="profiles">
      <p className="aside">
        {store.shared
          ? 'Die Profile liegen in einer zentralen Tabelle auf dem Server. Jeder Nutzer der App sieht sie und kann jedes auswählen.'
          : 'Es ist kein Server eingerichtet. Die Profile liegen in einer Tabelle in diesem Browser.'}
      </p>
      {offline && <p className="aside">Der Server ist gerade nicht erreichbar. Änderungen bleiben auf diesem Gerät und werden nachgereicht.</p>}
      {profiles === null ? (
        <p role="status">Profile werden geladen …</p>
      ) : profiles.length === 0 ? (
        !error && <p>Noch gibt es kein Profil. Lege das erste an.</p>
      ) : (
        <>
          {/* Die Liste folgt jeder Tasteneingabe; einen Knopf zum Suchen braucht es nicht. */}
          <input
            type="search"
            className="search"
            value={search}
            placeholder="Suchen (Name oder ID)"
            aria-label="Profil suchen"
            autoComplete="off"
            onChange={(event) => setSearch(event.target.value)}
          />
          {shown.length === 0 && <p>Kein Profil passt zu „{search.trim()}“.</p>}
          <ul hidden={shown.length === 0}>
          {shown.map((profile) => (
            <li key={profile.id}>
              <button
                type="button"
                className="profile"
                disabled={busy || profile.id === active?.id}
                onClick={() => void run(() => openProfile(profile.id))}
              >
                <span className="avatar">{initial(profile.name)}</span>
                <b>{profile.name}</b>
                <small>{profile.id}</small>
                <span className="when">
                  {profile.id === active?.id ? 'aktiv' : new Date(profile.updatedAt).toLocaleDateString('de-DE')}
                </span>
              </button>
            </li>
          ))}
          </ul>
        </>
      )}
      <form onSubmit={create}>
        <label htmlFor="profile-name">Neues Profil</label>
        <div>
          <input
            id="profile-name"
            value={name}
            maxLength={NAME_MAX}
            placeholder="Name"
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="primary" disabled={busy}>
            Anlegen
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={kids} onChange={(event) => setKids(event.target.checked)} />
          Kinderprofil (kleine Bretter 4x4 und 6x6)
        </label>
      </form>
      <p className="feedback" role="alert">
        {error}
      </p>
    </div>
  )
}
