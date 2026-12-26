import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createProfile, load, openProfile, resumeProfile, save } from '../src/profiles/session'
import { addProfile, listProfiles, newProfileId, ProfileError } from '../src/profiles/store'

/** Ersatz für den Speicher eines Browsers. */
function useBrowser(items = new Map<string, string>()) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  })
  return items
}

beforeEach(() => {
  useBrowser()
  resumeProfile()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Profiltabelle', () => {
  test('ID hat das Format P-XXXX ohne verwechselbare Zeichen', () => {
    for (let i = 0; i < 200; i++) expect(newProfileId()).toMatch(/^P-[A-HJ-NP-Z2-9]{4}$/)
  })

  test('anlegen und nach Namen sortiert auflisten', () => {
    const zoe = addProfile('Zoe')
    addProfile('  Anna   Maria ')
    expect(listProfiles().map((p) => p.name)).toEqual(['Anna Maria', 'Zoe'])
    expect(listProfiles()[1]).toEqual(zoe)
    expect(zoe.id).toMatch(/^P-/)
  })

  test('leere, zu lange und doppelte Namen werden abgelehnt', () => {
    addProfile('Leo')
    expect(() => addProfile('   ')).toThrow(ProfileError)
    expect(() => addProfile('x'.repeat(31))).toThrow(ProfileError)
    expect(() => addProfile('LEO')).toThrow('Diesen Namen gibt es schon')
    expect(listProfiles()).toHaveLength(1)
  })

  test('eine schon vergebene ID wird neu gewürfelt', () => {
    const first = addProfile('Leo')
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    // Die ersten vier Zufallszahlen ergeben die vergebene ID, die nächsten eine freie.
    const rolls = [...first.id.slice(2)].map((c) => (letters.indexOf(c) + 0.5) / 32).concat([0.01, 0.01, 0.01, 0.01])
    vi.spyOn(Math, 'random').mockImplementation(() => rolls.shift() ?? 0.5)
    expect(addProfile('Mia').id).toBe('P-AAAA')
  })

  test('eine beschädigte Tabelle gilt als leer', () => {
    useBrowser(new Map([['sudoku-coach:profiles', '{"kaputt":1}']]))
    expect(listProfiles()).toEqual([])
  })
})

describe('Sitzung', () => {
  test('ohne Profil wird nichts gelesen oder gespeichert', () => {
    save('seconds', 5)
    expect(load('seconds')).toBeNull()
  })

  test('jedes Profil hat eigenen Spielstand und eigenen Lernfortschritt', () => {
    const leo = createProfile('Leo')
    save('game', { values: [1] })
    save('progress', { pointing: 2 })
    const mia = createProfile('Mia')
    expect(load('game')).toBeNull()
    save('game', { values: [2] })

    openProfile(leo.id)
    expect(load('game')).toEqual({ values: [1] })
    expect(load('progress')).toEqual({ pointing: 2 })
    openProfile(mia.id)
    expect(load('game')).toEqual({ values: [2] })
    expect(load('progress')).toBeNull()
  })

  test('nach einem Neustart ist das zuletzt gewählte Profil wieder aktiv', () => {
    const leo = createProfile('Leo')
    createProfile('Mia')
    openProfile(leo.id)
    save('seconds', 42)
    expect(resumeProfile()).toEqual(leo)
    expect(load('seconds')).toBe(42)
  })

  test('ein unbekanntes Profil lässt sich nicht öffnen', () => {
    const leo = createProfile('Leo')
    expect(() => openProfile('P-XXXX')).toThrow(ProfileError)
    expect(resumeProfile()).toEqual(leo)
  })

  test('der Spielstand aus der Zeit vor den Profilen geht ins erste Profil über', () => {
    const browser = useBrowser(
      new Map([
        ['sudoku-coach:game', '{"values":[7]}'],
        ['sudoku-coach:progress', '{"naked-single":3}'],
        ['sudoku-coach:instant-check', 'false'],
      ]),
    )
    createProfile('Leo')
    expect(load('game')).toEqual({ values: [7] })
    expect(load('progress')).toEqual({ 'naked-single': 3 })
    expect(load('settings')).toEqual({ instantCheck: false })
    expect(browser.has('sudoku-coach:game')).toBe(false)

    createProfile('Mia')
    expect(load('game')).toBeNull()
    expect(load('progress')).toBeNull()
  })
})
