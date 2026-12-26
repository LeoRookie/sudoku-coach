import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { openProfile, rememberedProfileId } from '../profiles/session'
import type { ProfileInfo } from '../profiles/store'
import { App } from './App'
import { Dialog } from './Dialog'
import { Profiles } from './Profiles'

/** Sorgt dafür, dass immer ein Profil aktiv ist, bevor die App ihre Daten liest. */
export function Root() {
  const [profile, setProfile] = useState<ProfileInfo | null>(null)
  const [starting, setStarting] = useState(() => rememberedProfileId() !== null)
  const [choosing, setChoosing] = useState(false)

  // Beim Start das zuletzt gewählte Profil fortsetzen.
  useEffect(() => {
    const id = rememberedProfileId()
    if (!id) return
    let current = true
    openProfile(id)
      .then((info) => current && setProfile(info))
      .catch(() => {})
      .finally(() => current && setStarting(false))
    return () => {
      current = false
    }
  }, [])

  const open = async (task: () => Promise<ProfileInfo>) => {
    // Erst die App aushängen: Sie darf nichts mehr speichern, während das Profil wechselt.
    flushSync(() => setProfile(null))
    try {
      setProfile(await task())
      setChoosing(false)
    } catch (error) {
      setProfile(profile)
      throw error
    }
  }

  if (starting) {
    return (
      <main>
        <p className="splash" role="status">
          Profil wird geladen …
        </p>
      </main>
    )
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
