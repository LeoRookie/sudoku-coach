import { readLocal, writeLocal } from '../game/storage'

export interface ProfileInfo {
  /** Maschinell vergeben, z. B. P-7K3F */
  id: string
  name: string
  /** Zeitpunkt der letzten Speicherung (ISO 8601) */
  updatedAt: string
  /** Zeitpunkt der Anlage (ISO 8601); fehlt bei Profilen, die ihn nie gespeichert haben */
  createdAt?: string
}

export type DataKey = 'game' | 'seconds' | 'settings' | 'progress' | 'kids'
export const DATA_KEYS: readonly DataKey[] = ['game', 'seconds', 'settings', 'progress', 'kids']
/** Alles, was zu einem Profil gehört: laufendes Spiel, Spielzeit, Einstellungen, Lernfortschritt, Stand des Kindermodus. */
export type ProfileData = Partial<Record<DataKey, unknown>>

export interface StoredProfile {
  info: ProfileInfo
  data: ProfileData
}

/** Fehler mit einem Text, der dem Nutzer gezeigt werden kann. */
export class ProfileError extends Error {}
export class NameTakenError extends ProfileError {
  constructor() {
    super('Diesen Namen gibt es schon. Wähle ihn aus der Liste oder nimm einen anderen.')
  }
}
export class IdTakenError extends Error {}
export class ProfileGoneError extends ProfileError {
  constructor() {
    super('Dieses Profil gibt es nicht mehr.')
  }
}

/**
 * Ablage der Profile: die zentrale Tabelle auf dem Server oder, solange keiner eingerichtet ist,
 * eine Tabelle in diesem Browser. Eine Zugangskontrolle gibt es nicht.
 */
export interface ProfileStore {
  /** true: zentrale Tabelle, alle Nutzer der App sehen und wählen dieselben Profile */
  readonly shared: boolean
  list(): Promise<ProfileInfo[]>
  /** Alle Profile samt ihren Daten, für die Profilverwaltung. */
  listAll(): Promise<StoredProfile[]>
  /** Wirft NameTakenError oder IdTakenError, wenn Name oder ID schon vergeben sind. */
  create(id: string, name: string, data: ProfileData): Promise<ProfileInfo>
  read(id: string): Promise<StoredProfile | null>
  /** `lastChance`: Die Seite wird gerade verlassen, die Anfrage muss das überleben. */
  /** Wirft ProfileGoneError, wenn es das Profil nicht mehr gibt. */
  write(id: string, data: ProfileData, lastChance?: boolean): Promise<ProfileInfo>
  /** Löscht das Profil endgültig. Ein schon gelöschtes Profil ist kein Fehler. */
  remove(id: string): Promise<void>
}

export const NAME_MAX = 30

/** Bereinigt eine Namenseingabe und prüft sie. */
export function cleanName(input: string): string {
  const name = input.trim().replace(/\s+/g, ' ')
  if (!name) throw new ProfileError('Gib einen Namen ein.')
  if (name.length > NAME_MAX) throw new ProfileError(`Der Name darf höchstens ${NAME_MAX} Zeichen haben.`)
  return name
}

/** Suche in Name und ID, ohne Rücksicht auf Groß- und Kleinschreibung. Ein leerer Suchtext passt auf alles. */
export function matchesSearch(profile: ProfileInfo, search: string): boolean {
  const term = search.trim().toLowerCase()
  return !term || profile.name.toLowerCase().includes(term) || profile.id.toLowerCase().includes(term)
}

/** Ohne 0, O, 1 und I, damit sich eine ID gut ablesen lässt. */
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function newProfileId(random: () => number = Math.random): string {
  return `P-${Array.from({ length: 4 }, () => ID_CHARS[Math.floor(random() * ID_CHARS.length)]).join('')}`
}

/** Profile nur in diesem Browser; Ersatz, solange kein Server eingerichtet ist. */
export class LocalStore implements ProfileStore {
  readonly shared = false

  private all(): Record<string, StoredProfile> {
    const stored = readLocal('profiles')
    return typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as Record<string, StoredProfile>) : {}
  }

  async listAll() {
    return Object.values(this.all()).sort((a, b) => a.info.name.localeCompare(b.info.name, 'de'))
  }

  async list() {
    return (await this.listAll()).map((p) => p.info)
  }

  async create(id: string, name: string, data: ProfileData) {
    const all = this.all()
    if (all[id]) throw new IdTakenError()
    if (Object.values(all).some((p) => p.info.name.toLowerCase() === name.toLowerCase())) throw new NameTakenError()
    const now = new Date().toISOString()
    const info = { id, name, updatedAt: now, createdAt: now }
    writeLocal('profiles', { ...all, [id]: { info, data } })
    return info
  }

  async read(id: string) {
    return this.all()[id] ?? null
  }

  async write(id: string, data: ProfileData) {
    const all = this.all()
    if (!all[id]) throw new ProfileGoneError()
    const info = { ...all[id].info, updatedAt: new Date().toISOString() }
    writeLocal('profiles', { ...all, [id]: { info, data } })
    return info
  }

  async remove(id: string) {
    const { [id]: _removed, ...rest } = this.all()
    writeLocal('profiles', rest)
  }
}
