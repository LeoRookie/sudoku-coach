import { readLocal, removeLocal, writeLocal } from '../game/storage'
import { SERVER_KEY, SERVER_URL } from './config'
import { RemoteStore } from './remoteStore'
import { cleanName, DATA_KEYS, IdTakenError, LocalStore, newProfileId, ProfileError, type DataKey, type ProfileData, type ProfileInfo, type ProfileStore } from './store'

/**
 * Das aktive Profil dieser Sitzung. Der Rest der App liest und schreibt nur über `load` und `save`;
 * dieses Modul hält eine Kopie auf dem Gerät und gleicht sie mit der Profilablage ab.
 */
interface Session {
  info: ProfileInfo
  data: ProfileData
  /** Es gibt Änderungen, die die Ablage noch nicht kennt. */
  dirty: boolean
}

export type SyncStatus = 'ok' | 'offline'

const ACTIVE = 'active-profile'
const metaKey = (id: string) => `cache:${id}`
const dataKey = (id: string, key: DataKey) => `cache:${id}:${key}`
const CHANGE_DELAY_MS = 2500
/** Die Spielzeit ändert sich jede Sekunde; sie allein wird nur selten übertragen. */
const CLOCK_DELAY_MS = 30_000
const RETRY_DELAY_MS = 15_000

let store: ProfileStore = SERVER_URL && SERVER_KEY ? new RemoteStore(SERVER_URL, SERVER_KEY) : new LocalStore()
let active: Session | null = null
let status: SyncStatus = 'ok'
let timer: ReturnType<typeof setTimeout> | undefined
let due = Infinity
let queue: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

export const profileStore = () => store
export const syncStatus = () => status
export const rememberedProfileId = () => {
  const id = readLocal(ACTIVE)
  return typeof id === 'string' ? id : null
}
export function subscribeSync(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Nur für Tests: andere Ablage, frische Sitzung. */
export function resetSession(next: ProfileStore) {
  clearTimeout(timer)
  ;[store, active, status, timer, due, queue] = [next, null, 'ok', undefined, Infinity, Promise.resolve()]
}

function setStatus(next: SyncStatus) {
  if (status === next) return
  status = next
  for (const listener of listeners) listener()
}

// Kopie auf dem Gerät: Kopfdaten und jeder Datenschlüssel einzeln, damit die Spielzeit nicht jede Sekunde alles neu schreibt.
const writeMeta = ({ info, dirty }: Session) => writeLocal(metaKey(info.id), { info, dirty })

function readCache(id: string): Session | null {
  const meta = readLocal(metaKey(id)) as Pick<Session, 'info' | 'dirty'> | null
  if (!meta?.info) return null
  const data: ProfileData = {}
  for (const key of DATA_KEYS) {
    const value = readLocal(dataKey(id, key))
    if (value !== null) data[key] = value
  }
  return { info: meta.info, dirty: Boolean(meta.dirty), data }
}

function writeCache(session: Session) {
  writeMeta(session)
  for (const key of DATA_KEYS) {
    if (session.data[key] === undefined) removeLocal(dataKey(session.info.id, key))
    else writeLocal(dataKey(session.info.id, key), session.data[key])
  }
}

/** Der Verlauf für „Rückgängig“ ist groß und bleibt deshalb auf dem Gerät. */
function forStore(data: ProfileData): ProfileData {
  const { game } = data
  return typeof game === 'object' && game !== null ? { ...data, game: { ...game, past: [], future: [] } } : data
}

function schedule(delay: number) {
  const at = Date.now() + delay
  if (timer !== undefined && due <= at) return
  clearTimeout(timer)
  due = at
  timer = setTimeout(() => void push(), delay)
}

/** Überträgt offene Änderungen. Schlägt das fehl, bleiben sie auf dem Gerät und werden nachgereicht. */
export function push(lastChance = false): Promise<void> {
  clearTimeout(timer)
  ;[timer, due] = [undefined, Infinity]
  const session = active
  if (!session?.dirty) return queue
  session.dirty = false
  queue = queue.then(async () => {
    try {
      session.info = await store.write(session.info.id, forStore(session.data), lastChance)
      setStatus('ok')
    } catch {
      session.dirty = true
      setStatus('offline')
      if (session === active) schedule(RETRY_DELAY_MS)
    }
    writeMeta(session)
  })
  return queue
}

export function load(key: DataKey): unknown {
  return active?.data[key] ?? null
}

export function save(key: DataKey, value: unknown): void {
  if (!active || JSON.stringify(active.data[key]) === JSON.stringify(value)) return
  active.data[key] = value
  writeLocal(dataKey(active.info.id, key), value)
  if (!active.dirty) {
    active.dirty = true
    writeMeta(active)
  }
  schedule(key === 'seconds' ? CLOCK_DELAY_MS : CHANGE_DELAY_MS)
}

function activate(session: Session, cached: boolean): ProfileInfo {
  active = session
  if (cached) writeMeta(session)
  else writeCache(session)
  writeLocal(ACTIVE, session.info.id)
  if (session.dirty) schedule(0)
  return session.info
}

/**
 * Öffnet ein Profil. Es gilt der Stand der Ablage, außer dieses Gerät hat noch nicht übertragene
 * Änderungen oder kennt den Stand schon (dann bleibt der Verlauf für „Rückgängig“ erhalten).
 * Ist die Ablage nicht erreichbar, wird mit der Kopie auf dem Gerät weitergespielt.
 */
export async function openProfile(id: string): Promise<ProfileInfo> {
  await push()
  const cached = readCache(id)
  let stored
  try {
    stored = await store.read(id)
  } catch {
    if (!cached) throw new ProfileError('Das Profil konnte nicht geladen werden. Prüfe die Internetverbindung.')
    setStatus('offline')
    return activate(cached, true)
  }
  if (!stored) {
    if (rememberedProfileId() === id) removeLocal(ACTIVE)
    throw new ProfileError('Dieses Profil gibt es nicht mehr.')
  }
  setStatus('ok')
  return cached && (cached.dirty || cached.info.updatedAt === stored.info.updatedAt)
    ? activate({ ...cached, info: stored.info }, true)
    : activate({ ...stored, dirty: false }, false)
}

/** Spielstand aus der Zeit vor den Profilen; er geht in das erste auf diesem Gerät angelegte Profil über. */
function legacyData(): ProfileData {
  const data: ProfileData = {}
  for (const key of DATA_KEYS) {
    const value = readLocal(key)
    if (value !== null) data[key] = value
  }
  if (data.settings === undefined && readLocal('instant-check') === false) data.settings = { instantCheck: false }
  return data
}

/** `kids`: Das Profil startet im Kindermodus. */
export async function createProfile(input: string, kids = false): Promise<ProfileInfo> {
  const name = cleanName(input)
  await push()
  const data = legacyData()
  if (kids) data.settings = { ...(typeof data.settings === 'object' ? data.settings : null), kidsMode: true }
  for (let attempt = 0; ; attempt++) {
    try {
      const info = await store.create(newProfileId(), name, forStore(data))
      for (const key of [...DATA_KEYS, 'instant-check']) removeLocal(key)
      return activate({ info, data, dirty: false }, false)
    } catch (error) {
      if (!(error instanceof IdTakenError) || attempt >= 5) throw error
    }
  }
}

// Beim Verlassen oder Wegschalten der Seite sofort übertragen.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void push(true)
  })
  window.addEventListener('pagehide', () => void push(true))
}
