import { Router } from 'express'
import { byProject, db, insert, remove, update } from '../store.js'
import { badRequest, wrap } from '../utils/http.js'
import { num, oneOf, requireId, str, strList } from '../utils/validate.js'
import { project } from '../helpers.js'

const router = Router()

export const GRIMOIRE_CATEGORIES = ['univers', 'regle', 'lieu', 'inspiration', 'recherche', 'personnage']
export const RELATION_TYPES = ['alliance', 'famille', 'amour', 'rivalite', 'mentor', 'dette', 'trahison', 'autre']
export const RELATION_LABELS = {
  alliance: 'Alliance',
  famille: 'Famille',
  amour: 'Amour',
  rivalite: 'Rivalité',
  mentor: 'Mentorat',
  dette: 'Dette',
  trahison: 'Trahison',
  autre: 'Autre',
}

function ensureProjectScoped(collection, projectId, id, label) {
  const row = db()[collection].find((r) => r.id === id)
  if (!row || row.projectId !== projectId) throw badRequest(`${label} introuvable dans ce projet.`, 'not_found')
  return row
}

/* ── Personnages ────────────────────────────────────────────────── */

function characterPayload(body, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.name !== undefined) data.name = str(body.name, { required: true, max: 120, field: 'nom' })
  if (always || body.role !== undefined) data.role = str(body.role, { max: 80, field: 'rôle' })
  if (always || body.archetype !== undefined) data.archetype = str(body.archetype, { max: 120, field: 'archétype' })
  if (always || body.age !== undefined) data.age = str(body.age, { max: 40, field: 'âge' })
  if (always || body.occupation !== undefined) data.occupation = str(body.occupation, { max: 120, field: 'métier' })
  if (always || body.description !== undefined) data.description = str(body.description, { max: 4000, field: 'description' })
  if (always || body.consciousDesire !== undefined) data.consciousDesire = str(body.consciousDesire, { max: 600, field: 'désir conscient' })
  if (always || body.deepNeed !== undefined) data.deepNeed = str(body.deepNeed, { max: 600, field: 'besoin profond' })
  if (always || body.flaw !== undefined) data.flaw = str(body.flaw, { max: 600, field: 'faille' })
  if (always || body.obstacles !== undefined) data.obstacles = str(body.obstacles, { max: 1000, field: 'obstacles' })
  if (always || body.arc !== undefined) data.arc = str(body.arc, { max: 2000, field: 'arc' })
  if (always || body.secret !== undefined) data.secret = str(body.secret, { max: 600, field: 'secret' })
  if (always || body.notes !== undefined) data.notes = str(body.notes, { max: 6000, field: 'notes' })
  if (always || body.traits !== undefined) data.traits = strList(body.traits, { max: 16, field: 'caractéristiques' })
  if (always || body.color !== undefined) {
    const color = str(body.color, { max: 20, field: 'couleur' })
    data.color = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#8d8aff'
  }
  return data
}

router.get(
  '/projects/:projectId/characters',
  wrap(async (req, res) => {
    res.json(byProject('characters', req.params.projectId).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)))
  })
)

router.post(
  '/projects/:projectId/characters',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = characterPayload(req.body ?? {})
    const position = byProject('characters', projectId).length
    res.status(201).json(
      insert('characters', {
        projectId,
        role: '',
        archetype: '',
        age: '',
        occupation: '',
        description: '',
        consciousDesire: '',
        deepNeed: '',
        flaw: '',
        obstacles: '',
        arc: '',
        secret: '',
        notes: '',
        traits: [],
        color: '#8d8aff',
        ...data,
        position,
      })
    )
  })
)

router.put(
  '/characters/:characterId',
  wrap(async (req, res) => {
    const id = requireId(req.params.characterId)
    const row = db().characters.find((c) => c.id === id)
    if (!row) throw badRequest('Personnage introuvable.', 'not_found')
    res.json(update('characters', id, characterPayload(req.body ?? {}, { partial: true }), 'Personnage'))
  })
)

router.delete(
  '/characters/:characterId',
  wrap(async (req, res) => {
    const id = requireId(req.params.characterId)
    const row = db().characters.find((c) => c.id === id)
    if (!row) throw badRequest('Personnage introuvable.', 'not_found')
    remove('characters', id)
    db().relationships = db().relationships.filter((r) => r.fromId !== id && r.toId !== id)
    res.json({ ok: true })
  })
)

/* ── Relations (personnages ↔ personnages, personnages ↔ lieux) ── */

function relationshipPayload(body, projectId) {
  const fromId = requireId(str(body.fromId, { required: true, max: 64, field: 'source' }))
  const toId = requireId(str(body.toId, { required: true, max: 64, field: 'cible' }))
  if (fromId === toId) throw badRequest('Un élément ne peut pas être relié à lui-même.', 'validation')

  const nodes = [
    ...byProject('characters', projectId).map((c) => ({ id: c.id, kind: 'character' })),
    ...byProject('locations', projectId).map((l) => ({ id: l.id, kind: 'location' })),
  ]
  const from = nodes.find((n) => n.id === fromId)
  const to = nodes.find((n) => n.id === toId)
  if (!from || !to) throw badRequest('Relation vers un élément inexistant.', 'validation')

  const duplicate = byProject('relationships', projectId).find(
    (r) =>
      (r.fromId === fromId && r.toId === toId) ||
      (r.bidirectional && r.fromId === toId && r.toId === fromId)
  )

  return {
    fromId,
    toId,
    fromKind: from.kind,
    toKind: to.kind,
    type: oneOf(body.type, RELATION_TYPES, { fallback: 'autre', field: 'type de relation' }),
    label: str(body.label, { max: 160, field: 'libellé' }),
    intensity: num(body.intensity, { min: 1, max: 5, fallback: 3, field: 'intensité' }),
    bidirectional: body.bidirectional !== false,
    notes: str(body.notes, { max: 2000, field: 'notes' }),
    duplicateOf: duplicate?.id ?? null,
  }
}

router.get(
  '/projects/:projectId/relationships',
  wrap(async (req, res) => {
    res.json(byProject('relationships', req.params.projectId))
  })
)

router.post(
  '/projects/:projectId/relationships',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const { duplicateOf, ...data } = relationshipPayload(req.body ?? {}, projectId)
    if (duplicateOf) throw badRequest('Cette relation existe déjà.', 'duplicate')
    res.status(201).json(insert('relationships', { projectId, ...data }))
  })
)

router.put(
  '/relationships/:relationshipId',
  wrap(async (req, res) => {
    const id = requireId(req.params.relationshipId)
    const row = db().relationships.find((r) => r.id === id)
    if (!row) throw badRequest('Relation introuvable.', 'not_found')
    const { duplicateOf: _ignored, ...data } = relationshipPayload({ ...row, ...req.body }, row.projectId)
    res.json(update('relationships', id, data, 'Relation'))
  })
)

router.delete(
  '/relationships/:relationshipId',
  wrap(async (req, res) => {
    res.json({ ok: remove('relationships', requireId(req.params.relationshipId)) })
  })
)

/* ── Lieux ──────────────────────────────────────────────────────── */

function locationPayload(body, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.name !== undefined) data.name = str(body.name, { required: true, max: 120, field: 'nom' })
  if (always || body.category !== undefined) data.category = str(body.category, { max: 80, field: 'catégorie' })
  if (always || body.description !== undefined) data.description = str(body.description, { max: 4000, field: 'description' })
  if (always || body.mood !== undefined) data.mood = str(body.mood, { max: 240, field: 'atmosphère' })
  if (always || body.notes !== undefined) data.notes = str(body.notes, { max: 4000, field: 'notes' })
  if (body.position !== undefined && body.position !== null) {
    data.position = {
      x: num(body.position.x, { min: 0, max: 100, fallback: 50, field: 'x' }),
      y: num(body.position.y, { min: 0, max: 100, fallback: 50, field: 'y' }),
    }
  }
  return data
}

router.get(
  '/projects/:projectId/locations',
  wrap(async (req, res) => {
    res.json(byProject('locations', req.params.projectId).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0)))
  })
)

router.post(
  '/projects/:projectId/locations',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = locationPayload(req.body ?? {})
    const order = byProject('locations', projectId).length
    const jitter = () => 20 + Math.round(Math.random() * 60)
    res.status(201).json(
      insert('locations', {
        projectId,
        category: 'lieu',
        description: '',
        mood: '',
        notes: '',
        position: { x: jitter(), y: jitter() },
        ...data,
        order,
      })
    )
  })
)

router.put(
  '/locations/:locationId',
  wrap(async (req, res) => {
    const id = requireId(req.params.locationId)
    const row = db().locations.find((l) => l.id === id)
    if (!row) throw badRequest('Lieu introuvable.', 'not_found')
    res.json(update('locations', id, locationPayload(req.body ?? {}, { partial: true }), 'Lieu'))
  })
)

router.delete(
  '/locations/:locationId',
  wrap(async (req, res) => {
    const id = requireId(req.params.locationId)
    if (!db().locations.some((l) => l.id === id)) throw badRequest('Lieu introuvable.', 'not_found')
    remove('locations', id)
    db().relationships = db().relationships.filter((r) => r.fromId !== id && r.toId !== id)
    res.json({ ok: true })
  })
)

/** Carte du monde : positions des lieux + liens. */
router.put(
  '/projects/:projectId/locations/positions',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    const items = Array.isArray(req.body?.items) ? req.body.items : null
    if (!items) throw badRequest('Liste « items » attendue.', 'validation')
    const locations = byProject('locations', projectId)
    for (const item of items) {
      const row = locations.find((l) => l.id === item.id)
      if (!row) continue
      row.position = {
        x: num(item.x, { min: 0, max: 100, fallback: 50, field: 'x' }),
        y: num(item.y, { min: 0, max: 100, fallback: 50, field: 'y' }),
      }
    }
    res.json({ ok: true })
  })
)

/* ── Grimoire ───────────────────────────────────────────────────── */

function grimoirePayload(body, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.title !== undefined) data.title = str(body.title, { required: true, max: 160, field: 'titre' })
  if (always || body.category !== undefined) {
    data.category = oneOf(body.category, GRIMOIRE_CATEGORIES, { fallback: 'univers', field: 'catégorie' })
  }
  if (always || body.content !== undefined) data.content = str(body.content, { max: 20_000, field: 'contenu' })
  if (always || body.tags !== undefined) data.tags = strList(body.tags, { max: 12, field: 'étiquettes' })
  if (always || body.source !== undefined) data.source = str(body.source, { max: 300, field: 'source' })
  return data
}

router.get(
  '/projects/:projectId/grimoire',
  wrap(async (req, res) => {
    const rows = byProject('grimoire', req.params.projectId)
    res.json(rows.slice().sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')))
  })
)

router.post(
  '/projects/:projectId/grimoire',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = grimoirePayload(req.body ?? {})
    res.status(201).json(insert('grimoire', { projectId, content: '', tags: [], source: '', ...data }))
  })
)

router.put(
  '/grimoire/:entryId',
  wrap(async (req, res) => {
    const id = requireId(req.params.entryId)
    if (!db().grimoire.some((g) => g.id === id)) throw badRequest('Fiche introuvable.', 'not_found')
    res.json(update('grimoire', id, grimoirePayload(req.body ?? {}, { partial: true }), 'Fiche'))
  })
)

router.delete(
  '/grimoire/:entryId',
  wrap(async (req, res) => {
    res.json({ ok: remove('grimoire', requireId(req.params.entryId)) })
  })
)

/* ── Chronologie ────────────────────────────────────────────────── */

function timelinePayload(body, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.date !== undefined) data.date = str(body.date, { max: 40, field: 'date' })
  if (always || body.title !== undefined) data.title = str(body.title, { required: true, max: 180, field: 'titre' })
  if (always || body.description !== undefined) data.description = str(body.description, { max: 4000, field: 'description' })
  if (always || body.kind !== undefined) {
    data.kind = oneOf(body.kind, ['passe', 'recit', 'projet'], { fallback: 'recit', field: 'type' })
  }
  if (always || body.chapterId !== undefined) data.chapterId = body.chapterId ? String(body.chapterId) : null
  return data
}

router.get(
  '/projects/:projectId/timeline',
  wrap(async (req, res) => {
    const rows = byProject('timeline', req.params.projectId)
    res.json(
      rows.slice().sort((a, b) => {
        const da = sortableDate(a.date)
        const dbb = sortableDate(b.date)
        return da - dbb
      })
    )
  })
)

function sortableDate(value) {
  const text = String(value ?? '').trim()
  const year = text.match(/\b(-?\d{1,4})\b/)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return Date.parse(text) || 0
  if (year) return Number(year[1]) * 1000
  return Number.MAX_SAFE_INTEGER
}

router.post(
  '/projects/:projectId/timeline',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = timelinePayload(req.body ?? {})
    res.status(201).json(insert('timeline', { projectId, description: '', kind: 'recit', chapterId: null, ...data }))
  })
)

router.put(
  '/timeline/:eventId',
  wrap(async (req, res) => {
    const id = requireId(req.params.eventId)
    if (!db().timeline.some((t) => t.id === id)) throw badRequest('Événement introuvable.', 'not_found')
    res.json(update('timeline', id, timelinePayload(req.body ?? {}, { partial: true }), 'Événement'))
  })
)

router.delete(
  '/timeline/:eventId',
  wrap(async (req, res) => {
    res.json({ ok: remove('timeline', requireId(req.params.eventId)) })
  })
)

export default router
