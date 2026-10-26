import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DATA_DIR, STORE_FILE } from './config.js'
import { notFound } from './utils/http.js'

/**
 * Magasin de données JSON local (un seul fichier, écriture atomique).
 *
 * Choix assumé : un atelier d'écriture personnel n'a pas besoin d'un SGBD.
 * Le fichier reste lisible et sauvegardable par simple copie, ce qui est un
 * avantage pour la confidentialité. Les écritures sont sérialisées et
 * atomiques (fichier temporaire + rename).
 */

export const COLLECTIONS = [
  'projects',
  'chapters',
  'acts',
  'characters',
  'relationships',
  'locations',
  'grimoire',
  'timeline',
  'annotations',
  'betaReaders',
  'betaFeedback',
  'sessions',
  'unlocks',
]

const STATE_VERSION = 1

function emptyState() {
  return {
    version: STATE_VERSION,
    activeProjectId: null,
    settings: {
      assistant: {
        mode: 'integrated',
        provider: 'integrated',
        model: '',
        baseUrl: '',
        apiKey: '',
        temperature: 0.8,
        maxTokens: 1200,
      },
    },
    projects: [],
    chapters: [],
    acts: [],
    characters: [],
    relationships: [],
    locations: [],
    grimoire: [],
    timeline: [],
    annotations: [],
    betaReaders: [],
    betaFeedback: [],
    sessions: [],
    unlocks: [],
  }
}

export function newId() {
  return crypto.randomUUID()
}

export function nowIso() {
  return new Date().toISOString()
}

let state = null
let persistTimer = null
let persistChain = Promise.resolve()

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 })
}

function normalise(loaded) {
  const base = emptyState()
  const merged = { ...base, ...loaded }
  for (const name of COLLECTIONS) {
    if (!Array.isArray(merged[name])) merged[name] = []
  }
  merged.settings = {
    ...base.settings,
    ...(loaded.settings ?? {}),
    assistant: { ...base.settings.assistant, ...(loaded.settings?.assistant ?? {}) },
  }
  merged.version = STATE_VERSION
  return merged
}

export function loadState() {
  if (state) return state
  ensureDir()
  if (!fs.existsSync(STORE_FILE)) {
    state = emptyState()
    return state
  }
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8')
    state = normalise(raw.trim() ? JSON.parse(raw) : {})
  } catch (err) {
    // Ne jamais écraser silencieusement un fichier corrompu : on le met de côté.
    const backup = `${STORE_FILE}.corrupt-${Date.now()}`
    try {
      fs.copyFileSync(STORE_FILE, backup)
    } catch {
      /* ignore */
    }
    console.error(`[store] fichier illisible, sauvegarde dans ${backup}`, err.message)
    state = emptyState()
  }
  return state
}

export function flushNow() {
  if (!state) return Promise.resolve()
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  persistChain = persistChain.then(async () => {
    ensureDir()
    const tmp = `${STORE_FILE}.${process.pid}.tmp`
    await fs.promises.writeFile(tmp, JSON.stringify(state, null, 2), { mode: 0o600 })
    await fs.promises.rename(tmp, STORE_FILE)
  }).catch((err) => {
    console.error('[store] échec de persistance', err)
  })
  return persistChain
}

/** Persistance différée (200 ms) pour ne pas écrire à chaque frappe. */
export function schedulePersist() {
  if (persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    flushNow()
  }, 200)
  if (typeof persistTimer.unref === 'function') persistTimer.unref()
}

export function db() {
  return loadState()
}

export function list(collection, predicate = () => true) {
  const rows = loadState()[collection]
  return predicate ? rows.filter(predicate) : rows
}

export function byProject(collection, projectId) {
  return list(collection, (row) => row.projectId === projectId)
}

export function find(collection, id) {
  return loadState()[collection].find((row) => row.id === id) ?? null
}

export function mustFind(collection, id, label = 'Ressource') {
  const row = find(collection, id)
  if (!row) throw notFound(`${label} introuvable.`)
  return row
}

export function insert(collection, data) {
  const row = { id: data.id ?? newId(), createdAt: nowIso(), updatedAt: nowIso(), ...data }
  loadState()[collection].push(row)
  schedulePersist()
  return row
}

export function update(collection, id, patch, label = 'Ressource') {
  const row = mustFind(collection, id, label)
  const clean = { ...patch }
  delete clean.id
  delete clean.createdAt
  Object.assign(row, clean, { updatedAt: nowIso() })
  schedulePersist()
  return row
}

export function remove(collection, id) {
  const rows = loadState()[collection]
  const index = rows.findIndex((row) => row.id === id)
  if (index === -1) return false
  rows.splice(index, 1)
  schedulePersist()
  return true
}

export function removeWhere(collection, predicate) {
  const rows = loadState()[collection]
  let removed = 0
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (predicate(rows[i])) {
      rows.splice(i, 1)
      removed += 1
    }
  }
  if (removed) schedulePersist()
  return removed
}

/** Remplace l'état complet (utilisé par la restauration de sauvegarde). */
export async function replaceState(next) {
  state = normalise(next)
  await flushNow()
  return state
}

export async function resetStore() {
  state = emptyState()
  await flushNow()
  return state
}

export function mutate(fn) {
  const result = fn(loadState())
  schedulePersist()
  return result
}
