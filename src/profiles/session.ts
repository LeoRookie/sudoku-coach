import { addProfile, listProfiles, ProfileError, readProfileData, rememberedProfile, rememberProfile, writeProfileData, type DataKey, type ProfileInfo } from './store'

/**
 * Das aktive Profil dieser Sitzung. Der Rest der App liest und schreibt Spielstand, Spielzeit,
 * Einstellungen und Lernfortschritt nur über `load` und `save` und landet damit immer beim aktiven Profil.
 */
let active: ProfileInfo | null = null

function activate(info: ProfileInfo): ProfileInfo {
  active = info
  rememberProfile(info.id)
  return info
}

/** Setzt beim Start der App das zuletzt gewählte Profil fort. */
export function resumeProfile(): ProfileInfo | null {
  active = rememberedProfile()
  return active
}

export function openProfile(id: string): ProfileInfo {
  const info = listProfiles().find((p) => p.id === id)
  if (!info) throw new ProfileError('Dieses Profil gibt es nicht mehr.')
  return activate(info)
}

export function createProfile(name: string): ProfileInfo {
  return activate(addProfile(name))
}

export function load(key: DataKey): unknown {
  return active ? readProfileData(active.id, key) : null
}

export function save(key: DataKey, value: unknown): void {
  if (active) writeProfileData(active.id, key, value)
}
