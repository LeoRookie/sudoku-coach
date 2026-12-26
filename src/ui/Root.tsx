import { useState } from 'react'
import { flushSync } from 'react-dom'
import { resumeProfile } from '../profiles/session'
import type { ProfileInfo } from '../profiles/store'
import { App } from './App'
import { Dialog } from './Dialog'
import { Profiles } from './Profiles'

/** Sorgt dafür, dass immer ein Profil aktiv ist, bevor die App ihre Daten liest. */
export function Root() {
  const [profile, setProfile] = useState(resumeProfile)
  const [choosing, setChoosing] = useState(false)

  const open = (task: () => ProfileInfo) => {
    // Erst die App aushängen: Sie darf nichts mehr speichern, während das Profil wechselt.
    flushSync(() => setProfile(null))
    try {
      setProfile(task())
      setChoosing(false)
    } catch (error) {
      setProfile(profile)
      throw error
    }
  }

  return (
    <>
      {profile ? (
        <App key={profile.id} profile={profile} suspended={choosing} onProfiles={() => setChoosing(true)} />
      ) : (
        <main>
          <header>
            <h1>Sudoku-Coach</h1>
          </header>
        </main>
      )}
      {(choosing || !profile) && (
        <Dialog title={choosing ? 'Profile' : 'Wer spielt?'} onClose={() => setChoosing(false)}>
          <Profiles active={profile} onOpen={open} />
          {profile && (
            <div className="dialog-actions">
              <button type="button" onClick={() => setChoosing(false)}>
                Schließen
              </button>
            </div>
          )}
        </Dialog>
      )}
    </>
  )
}
