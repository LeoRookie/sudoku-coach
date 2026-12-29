import { IdTakenError, NameTakenError, ProfileError, ProfileGoneError, type ProfileData, type ProfileInfo, type ProfileStore, type StoredProfile } from './store'

interface Row {
  id: string
  name: string
  created_at: string
  updated_at: string
  data?: ProfileData
}

const INFO = 'id,name,created_at,updated_at'
const toInfo = (row: Row): ProfileInfo => ({ id: row.id, name: row.name, updatedAt: row.updated_at, createdAt: row.created_at })
const toStored = (row: Row): StoredProfile => ({ info: toInfo(row), data: row.data ?? {} })
const TIMEOUT_MS = 8000

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Server antwortet mit ${status}`)
  }
}

/** Die Tabelle lässt das Löschen erst zu, wenn die Regel aus `server/profiles-loeschen.sql` eingespielt ist. */
const DELETE_LOCKED = 'Löschen ist auf dem Server noch nicht freigeschaltet. Dafür fehlt die Zugriffsregel aus server/profiles-loeschen.sql.'

/**
 * Zentrale Tabelle `profiles` in einem Supabase-Projekt, angesprochen über dessen REST-Schnittstelle.
 * Tabelle und Zugriffsregeln stehen in `server/profiles.sql`.
 */
export class RemoteStore implements ProfileStore {
  readonly shared = true

  constructor(
    private readonly url: string,
    /** Öffentlicher Schlüssel (publishable key); gehört in den Kopf `apikey`, nicht in `Authorization`. */
    private readonly key: string,
    private readonly request: typeof fetch = (...args) => fetch(...args),
  ) {}

  private async call(query: string, init: RequestInit = {}): Promise<Row[]> {
    const response = await this.request(`${this.url.replace(/\/$/, '')}/rest/v1/profiles${query}`, {
      ...init,
      headers: { apikey: this.key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.status === 409) {
      const { message = '' } = (await response.json().catch(() => ({}))) as { message?: string }
      throw message.includes('profiles_pkey') ? new IdTakenError() : new NameTakenError()
    }
    if (!response.ok) throw new HttpError(response.status)
    return (await response.json()) as Row[]
  }

  private one = (id: string, select: string) => `?id=eq.${encodeURIComponent(id)}&select=${select}`

  async list() {
    return (await this.call(`?select=${INFO}&order=name.asc`)).map(toInfo)
  }

  async listAll() {
    return (await this.call(`?select=${INFO},data&order=name.asc`)).map(toStored)
  }

  async create(id: string, name: string, data: ProfileData) {
    const [row] = await this.call(`?select=${INFO}`, { method: 'POST', body: JSON.stringify({ id, name, data }) })
    return toInfo(row)
  }

  async read(id: string): Promise<StoredProfile | null> {
    const [row] = await this.call(this.one(id, `${INFO},data`))
    return row ? toStored(row) : null
  }

  async write(id: string, data: ProfileData, lastChance = false) {
    const [row] = await this.call(this.one(id, INFO), {
      method: 'PATCH',
      body: JSON.stringify({ data, updated_at: new Date().toISOString() }),
      keepalive: lastChance,
    })
    if (!row) throw new ProfileGoneError()
    return toInfo(row)
  }

  async remove(id: string) {
    let removed: Row[]
    try {
      removed = await this.call(this.one(id, 'id'), { method: 'DELETE' })
    } catch (error) {
      // Ohne Löschrecht für die Rolle `anon` lehnt der Server die Anfrage ab.
      throw error instanceof HttpError && (error.status === 401 || error.status === 403) ? new ProfileError(DELETE_LOCKED) : error
    }
    // Mit Löschrecht, aber ohne passende Zugriffsregel meldet der Server Erfolg und löscht nichts.
    if (removed.length === 0 && (await this.read(id))) throw new ProfileError(DELETE_LOCKED)
  }
}
