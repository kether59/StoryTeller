import { Router } from 'express'
import { db, insert, byProject } from '../store.js'
import { wrap, badRequest } from '../utils/http.js'
import { str, strList } from '../utils/validate.js'
import { rateLimit } from '../utils/rateLimit.js'
import { PROVIDER_LIST, normaliseSettings, testProvider, describeProvider } from '../ai/providers.js'
import { rewrite, extract, consistency, brainstorm } from '../ai/assistant.js'
import { project, scopedEntity } from '../helpers.js'
import { analyseText } from '../ai/integrated.js'

const router = Router()

/** Limite les appels payants involontaires (rafales de clics, boucles). */
const aiLimit = rateLimit({ windowMs: 60_000, max: 40, message: 'Trop de sollicitations de l’assistant. Patientez une minute.' })

function settings() {
  return db().settings.assistant
}

function publicSettings() {
  const current = settings()
  const cfg = normaliseSettings(current)
  return {
    provider: cfg.provider,
    model: cfg.model,
    baseUrl: cfg.baseUrl,
    temperature: cfg.temperature,
    maxTokens: cfg.maxTokens,
    hasApiKey: Boolean(cfg.apiKey),
    apiKeyHint: cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : '',
    local: describeProvider(cfg.provider).local,
    providers: PROVIDER_LIST,
  }
}

router.get(
  '/assistant/settings',
  wrap(async (_req, res) => {
    res.json(publicSettings())
  })
)

router.put(
  '/assistant/settings',
  wrap(async (req, res) => {
    const body = req.body ?? {}
    const state = db()
    const current = state.settings.assistant

    const allowed = new Set(PROVIDER_LIST.map((p) => p.id))
    const next = {
      ...current,
      provider: allowed.has(body.provider) ? body.provider : current.provider,
      model: body.model !== undefined ? str(body.model, { max: 120, field: 'modèle' }) : current.model,
      baseUrl: body.baseUrl !== undefined ? str(body.baseUrl, { max: 300, field: 'URL' }) : current.baseUrl,
      temperature: body.temperature !== undefined ? Number(body.temperature) : current.temperature,
      maxTokens: body.maxTokens !== undefined ? Number(body.maxTokens) : current.maxTokens,
    }
    if (body.temperature !== undefined && (!Number.isFinite(next.temperature) || next.temperature < 0 || next.temperature > 2)) {
      throw badRequest('La température doit être comprise entre 0 et 2.', 'validation')
    }
    if (body.maxTokens !== undefined && (!Number.isInteger(next.maxTokens) || next.maxTokens < 64 || next.maxTokens > 8000)) {
      throw badRequest('Le nombre de jetons doit être un entier entre 64 et 8000.', 'validation')
    }
    // apiKey absente => inchangée ; chaîne vide => effacée.
    if (body.apiKey !== undefined) {
      next.apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim().slice(0, 400) : ''
    }
    if (next.baseUrl && !/^https?:\/\//i.test(next.baseUrl)) {
      throw badRequest('URL invalide : http(s):// attendu.', 'validation')
    }
    state.settings.assistant = next
    res.json(publicSettings())
  })
)

router.post(
  '/assistant/test',
  aiLimit,
  wrap(async (req, res) => {
    const payload = req.body?.settings ?? settings()
    const result = await testProvider({ ...settings(), ...payload })
    res.json(result)
  })
)

router.get(
  '/assistant/providers',
  wrap(async (_req, res) => {
    res.json(PROVIDER_LIST)
  })
)

function projectContext(projectId) {
  if (!projectId) return { knownCharacters: [], knownLocations: [], title: '' }
  const row = project(projectId)
  return {
    knownCharacters: byProject('characters', projectId).map((c) => c.name),
    knownLocations: byProject('locations', projectId).map((l) => l.name),
    title: row.title,
    genre: row.genre,
    tone: row.tone,
  }
}

router.post(
  '/assistant/rewrite',
  aiLimit,
  wrap(async (req, res) => {
    const text = str(req.body?.text, { required: true, max: 20_000, trim: false, field: 'texte' })
    const style = str(req.body?.style, { max: 20, field: 'style' }) || 'sobre'
    const context = str(req.body?.context, { max: 500, field: 'contexte' })
    const result = await rewrite({ text, style, context, settings: settings() })
    res.json(result)
  })
)

router.post(
  '/assistant/extract',
  aiLimit,
  wrap(async (req, res) => {
    const text = str(req.body?.text, { required: true, max: 60_000, trim: false, field: 'texte' })
    const projectId = req.body?.projectId
    const ctx = projectContext(projectId)
    const known = [...ctx.knownCharacters, ...ctx.knownLocations]
    const result = await extract({ text, knownNames: known, settings: settings() })
    res.json(result)
  })
)

router.post(
  '/assistant/consistency',
  aiLimit,
  wrap(async (req, res) => {
    const text = str(req.body?.text, { required: true, max: 60_000, trim: false, field: 'texte' })
    const pov = str(req.body?.pov, { max: 120, field: 'point de vue' })
    const projectId = req.body?.projectId
    const ctx = projectContext(projectId)
    const result = await consistency({ text, knownCharacters: ctx.knownCharacters, pov, settings: settings() })
    res.json(result)
  })
)

router.post(
  '/assistant/brainstorm',
  aiLimit,
  wrap(async (req, res) => {
    const count = Math.min(6, Math.max(1, Number(req.body?.count) || 3))
    const seed = Number(req.body?.seed) || Date.now()
    const result = await brainstorm({ seed, count, settings: settings() })
    res.json(result)
  })
)

/** Analyse locale immédiate (sans IA, sans réseau) d'un chapitre. */
router.get(
  '/chapters/:chapterId/analyse',
  wrap(async (req, res) => {
    const { chapterId } = req.params
    const chapter = db().chapters.find((c) => c.id === chapterId)
    if (!chapter) throw badRequest('Chapitre introuvable.', 'not_found')
    const characters = byProject('characters', chapter.projectId).map((c) => c.name)
    res.json(analyseText(chapter.text ?? '', { pov: chapter.pov, knownCharacters: characters }))
  })
)

/**
 * Import groupé d'une extraction validée par l'auteur.
 * Les doublons (même nom, insensible à la casse) sont ignorés.
 */
router.post(
  '/projects/:projectId/import-extraction',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const body = req.body ?? {}
    const created = { characters: [], locations: [], grimoire: [], timeline: [] }

    const existingCharacters = new Set(byProject('characters', projectId).map((c) => c.name.toLowerCase()))
    for (const item of Array.isArray(body.characters) ? body.characters.slice(0, 30) : []) {
      const name = str(item?.name, { max: 120, field: 'nom' }).trim()
      if (!name || existingCharacters.has(name.toLowerCase())) continue
      existingCharacters.add(name.toLowerCase())
      created.characters.push(
        insert('characters', {
          projectId,
          name,
          role: 'secondaire',
          archetype: '',
          age: '',
          occupation: '',
          description: str(item?.note, { max: 500, field: 'note' }),
          consciousDesire: '',
          deepNeed: '',
          flaw: '',
          obstacles: '',
          arc: '',
          secret: '',
          notes: '',
          traits: [],
          color: '#8d8aff',
          position: byProject('characters', projectId).length,
        })
      )
    }

    const existingLocations = new Set(byProject('locations', projectId).map((l) => l.name.toLowerCase()))
    for (const item of Array.isArray(body.locations) ? body.locations.slice(0, 30) : []) {
      const name = str(item?.name, { max: 120, field: 'nom' }).trim()
      if (!name || existingLocations.has(name.toLowerCase())) continue
      existingLocations.add(name.toLowerCase())
      created.locations.push(
        insert('locations', {
          projectId,
          name,
          category: 'lieu',
          description: str(item?.note, { max: 500, field: 'note' }),
          mood: '',
          notes: '',
          position: { x: 20 + Math.round(Math.random() * 60), y: 20 + Math.round(Math.random() * 60) },
          order: byProject('locations', projectId).length,
        })
      )
    }

    const existingLore = new Set(byProject('grimoire', projectId).map((g) => g.title.toLowerCase()))
    for (const item of Array.isArray(body.lore) ? body.lore.slice(0, 20) : []) {
      const title = str(item?.title, { max: 120, field: 'titre' }).trim()
      if (!title || existingLore.has(title.toLowerCase())) continue
      existingLore.add(title.toLowerCase())
      created.grimoire.push(
        insert('grimoire', {
          projectId,
          title,
          category: 'recherche',
          content: str(item?.excerpt, { max: 4000, field: 'extrait' }),
          tags: strList(item?.tags, { max: 6 }),
          source: 'Extraction du manuscrit',
        })
      )
    }

    const existingEvents = new Set(byProject('timeline', projectId).map((t) => `${t.title}|${t.date}`))
    for (const item of Array.isArray(body.timeline) ? body.timeline.slice(0, 20) : []) {
      const event = str(item?.event, { max: 200, field: 'événement' }).trim()
      const when = str(item?.when, { max: 40, field: 'date' }).trim()
      if (!event || existingEvents.has(`${event}|${when}`)) continue
      existingEvents.add(`${event}|${when}`)
      created.timeline.push(
        insert('timeline', {
          projectId,
          date: when,
          title: event.slice(0, 180),
          description: '',
          kind: 'recit',
          chapterId: null,
        })
      )
    }

    res.status(201).json({
      created,
      counts: Object.fromEntries(Object.entries(created).map(([key, rows]) => [key, rows.length])),
    })
  })
)

export default router
