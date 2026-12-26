import { useState, type FormEvent } from 'react'
import { createProfile, openProfile } from '../profiles/session'
import { listProfiles, NAME_MAX, ProfileError, type ProfileInfo } from '../profiles/store'

interface Props {
  active: ProfileInfo | null
  /** Führt den Wechsel aus; die App wird dafür kurz ausgehängt. */
  onOpen(task: () => ProfileInfo): void
}

export const initial = (name: string) => [...name][0]?.toUpperCase() ?? '?'

/** Profil auswählen oder neu anlegen. */
export function Profiles({ active, onOpen }: Props) {
  const [profiles, setProfiles] = useState(listProfiles)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const run = (task: () => ProfileInfo) => {
    try {
      onOpen(task)
    } catch (problem) {
      setError(problem instanceof ProfileError ? problem.message : 'Das hat nicht geklappt. Versuche es noch einmal.')
      setProfiles(listProfiles())
    }
  }
  const create = (event: FormEvent) => {
    event.preventDefault()
    run(() => createProfile(name))
  }

  return (
    <div className="profiles">
      <p className="aside">
        Die Profile liegen in einer Tabelle in diesem Browser. Jeder, der die App hier öffnet, kann jedes Profil auswählen.
      </p>
      {profiles.length === 0 ? (
        <p>Noch gibt es kein Profil. Lege das erste an.</p>
      ) : (
        <ul>
          {profiles.map((profile) => (
            <li key={profile.id}>
              <button type="button" className="profile" disabled={profile.id === active?.id} onClick={() => run(() => openProfile(profile.id))}>
                <span className="avatar">{initial(profile.name)}</span>
                <b>{profile.name}</b>
                <small>{profile.id}</small>
                {profile.id === active?.id && <span className="when">aktiv</span>}
              </button>
            </li>
          ))}
        </ul>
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
          <button type="submit" className="primary">
            Anlegen
          </button>
        </div>
      </form>
      <p className="feedback" role="alert">
        {error}
      </p>
    </div>
  )
}
