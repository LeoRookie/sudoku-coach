import { IdTakenError, NameTakenError, type ProfileData, type ProfileInfo, type ProfileStore, type StoredProfile } from './store'

interface Row {
  id: string
  name: string
  updated_at: string
  data?: ProfileData
}

const toInfo = (row: Row): ProfileInfo => ({ id: row.id, name: row.name, updatedAt: row.updated_at })
const TIMEOUT_MS = 8000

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
    if (!response.ok) throw new Error(`Server antwortet mit ${response.status}`)
    return (await response.json()) as Row[]
  }

  async list() {
    return (await this.call('?select=id,name,updated_at&order=name.asc')).map(toInfo)
  }

  async create(id: string, name: string, data: ProfileData) {
    const [row] = await this.call('?select=id,name,updated_at', { method: 'POST', body: JSON.stringify({ id, name, data }) })
    return toInfo(row)
  }

  async read(id: string): Promise<StoredProfile | null> {
    const [row] = await this.call(`?id=eq.${encodeURIComponent(id)}&select=id,name,updated_at,data`)
    return row ? { info: toInfo(row), data: row.data ?? {} } : null
  }

  async write(id: string, data: ProfileData, lastChance = false) {
    const [row] = await this.call(`?id=eq.${encodeURIComponent(id)}&select=id,name,updated_at`, {
      method: 'PATCH',
      body: JSON.stringify({ data, updated_at: new Date().toISOString() }),
      keepalive: lastChance,
    })
    if (!row) throw new Error('Profil nicht gefunden')
    return toInfo(row)
  }
}
