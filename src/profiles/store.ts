import { readLocal, removeLocal, writeLocal } from '../game/storage'

/**
 * Profiltabelle im Browser. Eine Zeile je Profil unter `profiles`, die Daten eines Profils
 * liegen getrennt davon unter `profile:<ID>:<Schlüssel>`. Es gibt keine Zugangskontrolle:
 * Wer die App in diesem Browser öffnet, kann jedes Profil auswählen.
 */
export interface ProfileInfo {
  /** Maschinell vergeben, z. B. P-7K3F */
  id: string
  name: string
  /** Zeitpunkt des Anlegens (ISO 8601) */
  createdAt: string
}

/** Was zu einem Profil gehört: laufendes Spiel, Spielzeit, Einstellungen, Lernfortschritt. */
export type DataKey = 'game' | 'seconds' | 'settings' | 'progress'
const DATA_KEYS: DataKey[] = ['game', 'seconds', 'settings', 'progress']

export class ProfileError extends Error {}

export const NAME_MAX = 30
const TABLE = 'profiles'
const ACTIVE = 'active-profile'
const dataKey = (id: string, key: DataKey) => `profile:${id}:${key}`

/** Ohne 0, O, 1 und I, damit sich eine ID gut ablesen lässt. */
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function newProfileId(random: () => number = Math.random): string {
  return `P-${Array.from({ length: 4 }, () => ID_CHARS[Math.floor(random() * ID_CHARS.length)]).join('')}`
}

const isInfo = (row: unknown): row is ProfileInfo =>
  typeof row === 'object' && row !== null && typeof (row as ProfileInfo).id === 'string' && typeof (row as ProfileInfo).name === 'string'

/** Alle Profile, nach Namen sortiert. */
export function listProfiles(): ProfileInfo[] {
  const stored = readLocal(TABLE)
  return (Array.isArray(stored) ? stored.filter(isInfo) : []).sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

/** Legt ein Profil an. Der Name muss eindeutig sein; Groß- und Kleinschreibung zählt dabei nicht. */
export function addProfile(input: string): ProfileInfo {
  const name = input.trim().replace(/\s+/g, ' ')
  if (!name) throw new ProfileError('Gib einen Namen ein.')
  if (name.length > NAME_MAX) throw new ProfileError(`Der Name darf höchstens ${NAME_MAX} Zeichen haben.`)
  const profiles = listProfiles()
  if (profiles.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new ProfileError('Diesen Namen gibt es schon. Wähle ihn aus der Liste oder nimm einen anderen.')
  }
  let id = newProfileId()
  while (profiles.some((p) => p.id === id)) id = newProfileId()
  const info = { id, name, createdAt: new Date().toISOString() }
  if (profiles.length === 0) adoptLegacyData(id)
  writeLocal(TABLE, [...profiles, info])
  return info
}

/** Spielstand aus der Zeit vor den Profilen; er geht in das erste angelegte Profil über. */
function adoptLegacyData(id: string) {
  for (const key of DATA_KEYS) {
    const value = readLocal(key)
    if (value !== null) writeLocal(dataKey(id, key), value)
    removeLocal(key)
  }
  if (readLocal('instant-check') === false && readLocal(dataKey(id, 'settings')) === null) {
    writeLocal(dataKey(id, 'settings'), { instantCheck: false })
  }
  removeLocal('instant-check')
}

export const readProfileData = (id: string, key: DataKey) => readLocal(dataKey(id, key))
export const writeProfileData = (id: string, key: DataKey, value: unknown) => writeLocal(dataKey(id, key), value)

/** Das zuletzt gewählte Profil, falls es noch in der Tabelle steht. */
export function rememberedProfile(): ProfileInfo | null {
  const id = readLocal(ACTIVE)
  return listProfiles().find((p) => p.id === id) ?? null
}

export const rememberProfile = (id: string) => writeLocal(ACTIVE, id)
