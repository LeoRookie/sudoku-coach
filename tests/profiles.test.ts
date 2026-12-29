import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { loadSettings } from '../src/game/settings'
import { RemoteStore } from '../src/profiles/remoteStore'
import { allProfiles, createProfile, deleteProfile, load, openProfile, push, rememberedProfileId, resetSession, save, syncStatus } from '../src/profiles/session'
import { cleanName, LocalStore, matchesSearch, NameTakenError, newProfileId, ProfileError, type ProfileStore } from '../src/profiles/store'
import { summarize } from '../src/profiles/summary'

/** Ersatz für den Browser-Speicher eines Geräts. */
function useDevice(items = new Map<string, string>()) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  })
  return items
}

/** Bildet die REST-Schnittstelle der Tabelle `profiles` nach, samt Eindeutigkeitsregeln. */
function fakeServer() {
  const rows = new Map<string, { id: string; name: string; created_at: string; updated_at: string; data: unknown }>()
  /** Löschen: erlaubt, ohne Löschrecht abgelehnt oder ohne Zugriffsregel wirkungslos */
  let deleting: 'allowed' | 'no-grant' | 'no-policy' = 'allowed'
  const calls: { method: string; url: string; headers: Record<string, string> }[] = []
  let online = true
  let clock = 0
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
  const request = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    if (!online) throw new TypeError('Failed to fetch')
    const url = new URL(String(input))
    const method = init.method ?? 'GET'
    calls.push({ method, url: String(input), headers: init.headers as Record<string, string> })
    const id = url.searchParams.get('id')?.replace('eq.', '')
    const pick = (row: Record<string, unknown>) =>
      Object.fromEntries(url.searchParams.get('select')!.split(',').map((column) => [column, row[column]]))
    if (method === 'POST') {
      const body = JSON.parse(String(init.body))
      if (rows.has(body.id)) return reply(409, { message: 'duplicate key value violates unique constraint "profiles_pkey"' })
      if ([...rows.values()].some((r) => r.name.toLowerCase() === body.name.toLowerCase())) {
        return reply(409, { message: 'duplicate key value violates unique constraint "profiles_name_unique"' })
      }
      rows.set(body.id, { ...body, created_at: `t${++clock}`, updated_at: `t${clock}` })
      return reply(201, [pick(rows.get(body.id)!)])
    }
    if (method === 'PATCH') {
      const row = rows.get(id!)
      if (!row) return reply(200, [])
      Object.assign(row, JSON.parse(String(init.body)), { updated_at: `t${++clock}` })
      return reply(200, [pick(row)])
    }
    if (method === 'DELETE') {
      if (deleting === 'no-grant') return reply(401, { message: 'permission denied for table profiles' })
      const row = deleting === 'allowed' ? rows.get(id!) : undefined
      if (row) rows.delete(id!)
      return reply(200, row ? [pick(row)] : [])
    }
    const found = id ? [...rows.values()].filter((r) => r.id === id) : [...rows.values()].sort((a, b) => a.name.localeCompare(b.name))
    return reply(200, found.map(pick))
  }) as typeof fetch
  return { rows, calls, request, setOnline: (value: boolean) => void (online = value), setDeleting: (value: typeof deleting) => void (deleting = value) }
}

const remote = (server: ReturnType<typeof fakeServer>) => new RemoteStore('https://projekt.example/', 'sb_publishable_test', server.request)

beforeEach(() => void useDevice())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Namen und IDs', () => {
  test('ID hat das Format P-XXXX ohne verwechselbare Zeichen', () => {
    for (let i = 0; i < 200; i++) expect(newProfileId()).toMatch(/^P-[A-HJ-NP-Z2-9]{4}$/)
  })
  test('Name wird bereinigt und geprüft', () => {
    expect(cleanName('  Leo   der  Erste ')).toBe('Leo der Erste')
    expect(() => cleanName('   ')).toThrow(ProfileError)
    expect(() => cleanName('x'.repeat(31))).toThrow(ProfileError)
  })
})

describe.each([
  ['Server', () => remote(fakeServer())],
  ['nur dieser Browser', () => new LocalStore()],
] as [string, () => ProfileStore][])('Profilablage: %s', (_, makeStore) => {
  test('anlegen, auflisten, lesen, schreiben', async () => {
    const store = makeStore()
    await store.create('P-BBBB', 'Zoe', { seconds: 5 })
    await store.create('P-AAAA', 'Anna', {})
    expect((await store.list()).map((p) => p.name)).toEqual(['Anna', 'Zoe'])
    expect(await store.read('P-BBBB')).toMatchObject({ info: { id: 'P-BBBB', name: 'Zoe' }, data: { seconds: 5 } })
    expect(await store.read('P-XXXX')).toBeNull()
    await store.write('P-BBBB', { seconds: 9 })
    expect((await store.read('P-BBBB'))?.data).toEqual({ seconds: 9 })
    await expect(store.write('P-XXXX', {})).rejects.toThrow('gibt es nicht mehr')
  })
  test('alle Profile samt Daten und Anlagezeitpunkt, löschen', async () => {
    const store = makeStore()
    await store.create('P-BBBB', 'Zoe', { seconds: 5 })
    await store.create('P-AAAA', 'Anna', {})
    const all = await store.listAll()
    expect(all.map((p) => [p.info.name, p.data])).toEqual([
      ['Anna', {}],
      ['Zoe', { seconds: 5 }],
    ])
    expect(all[0].info.createdAt).toBeTruthy()
    await store.remove('P-BBBB')
    expect((await store.list()).map((p) => p.name)).toEqual(['Anna'])
    expect(await store.read('P-BBBB')).toBeNull()
    await store.remove('P-BBBB')
    // Der Name ist danach wieder frei.
    await store.create('P-CCCC', 'zoe', {})
  })
  test('Namen sind eindeutig, unabhängig von Groß- und Kleinschreibung', async () => {
    const store = makeStore()
    await store.create('P-AAAA', 'Leo', {})
    await expect(store.create('P-BBBB', 'LEO', {})).rejects.toBeInstanceOf(NameTakenError)
    expect(await store.list()).toHaveLength(1)
  })
})

test('Anfragen an den Server tragen den Schlüssel nur im Kopf apikey', async () => {
  const server = fakeServer()
  await remote(server).list()
  expect(server.calls[0].url).toBe('https://projekt.example/rest/v1/profiles?select=id,name,created_at,updated_at&order=name.asc')
  expect(server.calls[0].headers).toMatchObject({ apikey: 'sb_publishable_test' })
  expect(server.calls[0].headers).not.toHaveProperty('Authorization')
})

test.each(['no-grant', 'no-policy'] as const)('ohne Freischaltung auf dem Server bleibt das Profil erhalten (%s)', async (mode) => {
  const server = fakeServer()
  server.setDeleting(mode)
  const store = remote(server)
  await store.create('P-AAAA', 'Anna', {})
  await expect(store.remove('P-AAAA')).rejects.toThrow(ProfileError)
  await expect(store.remove('P-AAAA')).rejects.toThrow('noch nicht freigeschaltet')
  expect(server.rows.has('P-AAAA')).toBe(true)
})

test('die Suche findet Namen und IDs unabhängig von Groß- und Kleinschreibung', () => {
  const leo = { id: 'P-7K3F', name: 'Leo der Erste', updatedAt: '' }
  expect(['', '  ', 'leo', 'ERSTE', 'o d', 'p-7k', '7K3F '].every((search) => matchesSearch(leo, search))).toBe(true)
  expect(['Lea', 'P-8', 'der  Erste'].some((search) => matchesSearch(leo, search))).toBe(false)
})

describe('Profilverwaltung', () => {
  test('das aktive Profil löschen: Server, Gerät und Sitzung vergessen es', async () => {
    vi.useFakeTimers()
    const device = useDevice()
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    save('seconds', 42)
    await deleteProfile(info.id)
    expect(server.rows.size).toBe(0)
    expect(load('seconds')).toBeNull()
    expect(rememberedProfileId()).toBeNull()
    expect([...device.keys()].filter((key) => key.includes(info.id))).toEqual([])
    // Die noch offene Änderung wird nicht nachgereicht.
    const calls = server.calls.length
    await vi.advanceTimersByTimeAsync(60_000)
    expect(server.calls.length).toBe(calls)
    expect(syncStatus()).toBe('ok')
  })
  test('ein anderes Profil löschen lässt das aktive unberührt', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    const other = await createProfile('Mia')
    const leo = await createProfile('Leo')
    save('seconds', 7)
    await deleteProfile(other.id)
    expect([...server.rows.keys()]).toEqual([leo.id])
    expect(load('seconds')).toBe(7)
    expect(rememberedProfileId()).toBe(leo.id)
    await push()
    expect(server.rows.get(leo.id)?.data).toMatchObject({ seconds: 7 })
  })
  test('scheitert das Löschen, bleibt das Profil aktiv und wird weiter übertragen', async () => {
    vi.useFakeTimers()
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    save('seconds', 3)
    server.setDeleting('no-grant')
    await expect(deleteProfile(info.id)).rejects.toThrow('noch nicht freigeschaltet')
    expect(load('seconds')).toBe(3)
    expect(rememberedProfileId()).toBe(info.id)
    await vi.advanceTimersByTimeAsync(5000)
    expect(server.rows.get(info.id)?.data).toMatchObject({ seconds: 3 })
  })
  test('wurde das Profil auf einem anderen Gerät gelöscht, hören die Übertragungsversuche auf', async () => {
    vi.useFakeTimers()
    const server = fakeServer()
    resetSession(remote(server))
    await createProfile('Leo')
    server.rows.clear()
    save('seconds', 3)
    await vi.advanceTimersByTimeAsync(40_000)
    expect(syncStatus()).toBe('offline')
    const calls = server.calls.length
    await vi.advanceTimersByTimeAsync(120_000)
    expect(server.calls.length).toBe(calls)
    expect(load('seconds')).toBe(3)
  })
  test('die Übersicht überträgt erst den eigenen Stand und liest Einstellungen und Stände aus', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    await createProfile('Kind', true)
    await createProfile('Leo')
    save('settings', { theme: 'beige', cellPad: false })
    save('seconds', 125)
    save('progress', { 'naked-single': 6, 'hidden-single-box': 2, unsinn: 9 })
    const [kind, leo] = (await allProfiles()).map(summarize)
    expect(kind).toMatchObject({ info: { name: 'Kind' }, settings: { kidsMode: true, theme: null, cellPad: true }, game: null, kids: null, exercises: 0 })
    expect(leo).toMatchObject({ info: { name: 'Leo' }, settings: { kidsMode: false, theme: 'beige', cellPad: false, instantCheck: true }, game: null, exercises: 8, mastered: 1 })
    expect(leo.techniques).toBeGreaterThanOrEqual(10)
    expect(leo.info.createdAt).toBeTruthy()
  })
})

describe('Sitzung', () => {
  const game = { values: [1, 2, 3], past: [{ values: [0] }], future: [] }

  test('ohne Profil wird nichts gelesen oder gespeichert', () => {
    resetSession(new LocalStore())
    save('seconds', 5)
    expect(load('seconds')).toBeNull()
  })

  test('jedes Profil hat eigenen Spielstand und eigenen Lernfortschritt', async () => {
    resetSession(new LocalStore())
    const leo = await createProfile('Leo')
    save('game', game)
    save('progress', { pointing: 2 })
    const mia = await createProfile('Mia')
    expect(load('game')).toBeNull()
    save('seconds', 3)
    await openProfile(leo.id)
    expect(load('game')).toEqual(game)
    expect(load('progress')).toEqual({ pointing: 2 })
    expect(load('seconds')).toBeNull()
    await openProfile(mia.id)
    expect(load('seconds')).toBe(3)
    expect(load('progress')).toBeNull()
  })

  test('Änderungen landen verzögert auf dem Server, ohne den Rückgängig-Verlauf', async () => {
    vi.useFakeTimers()
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile(' Leo ')
    expect(info.name).toBe('Leo')
    expect(rememberedProfileId()).toBe(info.id)

    save('game', game)
    save('progress', { pointing: 2 })
    expect(server.rows.get(info.id)?.data).toEqual({})
    await vi.advanceTimersByTimeAsync(3000)
    expect(server.rows.get(info.id)?.data).toEqual({ game: { ...game, past: [], future: [] }, progress: { pointing: 2 } })
    expect(load('game')).toEqual(game)

    // Unveränderte Werte lösen keine Übertragung aus, die Spielzeit allein nur selten.
    const before = server.calls.length
    save('progress', { pointing: 2 })
    save('seconds', 7)
    await vi.advanceTimersByTimeAsync(5000)
    expect(server.calls.length).toBe(before)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(server.rows.get(info.id)?.data).toMatchObject({ seconds: 7 })
  })

  test('ein zweites Gerät findet das Profil mit Spielstand und Fortschritt', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    save('game', game)
    save('progress', { pointing: 2 })
    await push()

    useDevice()
    resetSession(remote(server))
    expect(rememberedProfileId()).toBeNull()
    expect((await openProfile(info.id)).name).toBe('Leo')
    expect(load('progress')).toEqual({ pointing: 2 })
    expect(load('game')).toEqual({ ...game, past: [], future: [] })
  })

  test('auf demselben Gerät bleibt der Rückgängig-Verlauf nach dem Neuladen erhalten', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    save('game', game)
    await push()
    resetSession(remote(server))
    await openProfile(info.id)
    expect(load('game')).toEqual(game)
  })

  test('war ein anderes Gerät zuletzt aktiv, gilt dessen Stand', async () => {
    const server = fakeServer()
    const first = useDevice()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    save('seconds', 10)
    save('progress', { pointing: 1 })
    await push()

    useDevice()
    resetSession(remote(server))
    await openProfile(info.id)
    save('seconds', 99)
    save('progress', undefined)
    await push()

    useDevice(first)
    resetSession(remote(server))
    await openProfile(info.id)
    expect(load('seconds')).toBe(99)
    expect(load('progress')).toBeNull()
  })

  test('ohne Verbindung wird auf dem Gerät weitergespielt und später nachgereicht', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    server.setOnline(false)
    save('seconds', 42)
    await push()
    expect(syncStatus()).toBe('offline')
    expect(server.rows.get(info.id)?.data).toEqual({})

    // Neustart der App ohne Verbindung: Die Kopie auf dem Gerät trägt.
    resetSession(remote(server))
    await openProfile(info.id)
    expect(syncStatus()).toBe('offline')
    expect(load('seconds')).toBe(42)

    server.setOnline(true)
    await push()
    expect(syncStatus()).toBe('ok')
    expect(server.rows.get(info.id)?.data).toEqual({ seconds: 42 })
  })

  test('ein unbekanntes Gerät ohne Verbindung kann kein Profil öffnen', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    useDevice()
    resetSession(remote(server))
    server.setOnline(false)
    await expect(openProfile(info.id)).rejects.toThrow(ProfileError)
  })

  test('ein nicht mehr vorhandenes Profil lässt sich nicht öffnen', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    const info = await createProfile('Leo')
    server.rows.clear()
    resetSession(remote(server))
    await expect(openProfile(info.id)).rejects.toThrow('gibt es nicht mehr')
    expect(rememberedProfileId()).toBeNull()
  })

  test('der Spielstand aus der Zeit vor den Profilen geht ins erste Profil über', async () => {
    const device = useDevice(
      new Map([
        ['sudoku-coach:game', JSON.stringify(game)],
        ['sudoku-coach:progress', '{"naked-single":3}'],
        ['sudoku-coach:instant-check', 'false'],
      ]),
    )
    const server = fakeServer()
    resetSession(remote(server))
    const first = await createProfile('Leo')
    expect(load('game')).toEqual(game)
    expect(load('settings')).toEqual({ instantCheck: false })
    expect(server.rows.get(first.id)?.data).toMatchObject({ progress: { 'naked-single': 3 } })
    expect(device.has('sudoku-coach:game')).toBe(false)

    await createProfile('Mia')
    expect(load('game')).toBeNull()
    expect(load('progress')).toBeNull()
  })

  test('Einstellungen samt Farbschema gehören zum Profil, Unbekanntes fällt auf die Vorgabe zurück', async () => {
    resetSession(new LocalStore())
    const leo = await createProfile('Leo')
    save('settings', { theme: 'beige', cellPad: false, instantCheck: 'ja' })
    expect(loadSettings()).toMatchObject({ theme: 'beige', cellPad: false, instantCheck: true })
    await createProfile('Mia')
    expect(loadSettings()).toMatchObject({ theme: null, cellPad: true })
    save('settings', { theme: 'neon' })
    expect(loadSettings().theme).toBeNull()
    await openProfile(leo.id)
    expect(loadSettings().theme).toBe('beige')
  })

  test('vergebener Name wird abgelehnt, vergebene ID neu gewürfelt', async () => {
    const server = fakeServer()
    resetSession(remote(server))
    await createProfile('Leo')
    await expect(createProfile('leo')).rejects.toBeInstanceOf(NameTakenError)

    const taken = [...server.rows.keys()][0]
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    // Die ersten vier Zufallszahlen ergeben die vergebene ID, die nächsten eine freie.
    const rolls = [...taken.slice(2)].map((c) => (letters.indexOf(c) + 0.5) / 32).concat([0.01, 0.01, 0.01, 0.01])
    vi.spyOn(Math, 'random').mockImplementation(() => rolls.shift() ?? 0.5)
    expect((await createProfile('Mia')).id).toBe('P-AAAA')
  })
})
