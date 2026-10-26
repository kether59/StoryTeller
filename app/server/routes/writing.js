import { Router } from 'express'
import { byProject, db, insert, remove, update } from '../store.js'
import { badRequest, wrap } from '../utils/http.js'
import { num, oneOf, requireId, str } from '../utils/validate.js'
import { project, scopedEntity, sortedChapters, chapterWords, dailySeries, projectSummary, sessionsFor, streak, todayKey } from '../helpers.js'
import { evaluate, syncUnlocks, CARDS } from '../achievements.js'
import { extractFromText } from '../ai/integrated.js'

const router = Router()

export const CHAPTER_STATUS = ['a-ecrire', 'brouillon', 'relu', 'termine']

function chapterPayload(body, { partial = false } = {}) {
  const data = {}
  const set = (key, value) => {
    if (!partial || body[key] !== undefined) data[key] = value
  }

  if (!partial || body.title !== undefined) {
    data.title = str(body.title, { required: true, max: 200, field: 'titre du chapitre' })
  }
  set('summary', str(body.summary, { max: 4000, field: 'synopsis du chapitre' }))
  set('text', str(body.text, { max: 400_000, trim: false, field: 'texte' }))
  set('status', oneOf(body.status, CHAPTER_STATUS, { fallback: 'brouillon', field: 'statut' }))
  set('pov', str(body.pov, { max: 120, field: 'point de vue' }))
  set('location', str(body.location, { max: 120, field: 'lieu' }))
  set('actId', body.actId ? String(body.actId) : null)
  set('wordGoal', num(body.wordGoal, { min: 0, max: 200_000, fallback: 0, field: 'objectif du chapitre' }))
  set('place', str(body.place, { max: 120, field: 'repère' }))
  return data
}

/* ── Chapitres ──────────────────────────────────────────────────── */

router.get(
  '/projects/:projectId/chapters',
  wrap(async (req, res) => {
    const chapters = sortedChapters(req.params.projectId).map((c) => ({
      ...c,
      words: chapterWords(c),
    }))
    res.json(chapters)
  })
)

router.post(
  '/projects/:projectId/chapters',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = chapterPayload(req.body ?? {}, { partial: true })
    if (!data.title) throw badRequest('Le titre du chapitre est obligatoire.', 'validation')
    const existing = byProject('chapters', projectId)
    const maxPosition = existing.reduce((max, c) => Math.max(max, c.position ?? 0), 0)

    const row = insert('chapters', {
      projectId,
      actId: null,
      summary: '',
      text: '',
      status: 'a-ecrire',
      pov: '',
      location: '',
      wordGoal: 2500,
      place: '',
      position: maxPosition + 1,
      ...data,
    })
    res.status(201).json({ ...row, words: chapterWords(row) })
  })
)

router.get(
  '/chapters/:chapterId',
  wrap(async (req, res) => {
    const chapter = requireId(req.params.chapterId)
    const row = db().chapters.find((c) => c.id === chapter)
    if (!row) throw badRequest('Chapitre introuvable.', 'not_found')
    res.json({ ...row, words: chapterWords(row) })
  })
)

router.put(
  '/chapters/:chapterId',
  wrap(async (req, res) => {
    const row = update('chapters', requireId(req.params.chapterId), chapterPayload(req.body ?? {}, { partial: true }), 'Chapitre')
    res.json({ ...row, words: chapterWords(row) })
  })
)

router.delete(
  '/chapters/:chapterId',
  wrap(async (req, res) => {
    const id = requireId(req.params.chapterId)
    const row = db().chapters.find((c) => c.id === id)
    if (!row) throw badRequest('Chapitre introuvable.', 'not_found')
    remove('chapters', id)
    // Les annotations liées au chapitre disparaissent avec lui.
    db().annotations = db().annotations.filter((a) => a.chapterId !== id)
    res.json({ ok: true })
  })
)

/** Réordonnancement par glisser-déposer (liste d'identifiants dans l'ordre). */
router.post(
  '/projects/:projectId/chapters/reorder',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : null
    if (!ids) throw badRequest('Liste « ids » attendue.', 'validation')
    const chapters = byProject('chapters', projectId)
    const known = new Set(chapters.map((c) => c.id))
    if (ids.some((id) => !known.has(id))) throw badRequest('Identifiant de chapitre inconnu.', 'validation')
    ids.forEach((id, index) => {
      const row = chapters.find((c) => c.id === id)
      row.position = index + 1
      row.updatedAt = new Date().toISOString()
    })
    res.json({ ok: true, order: ids })
  })
)

/* ── Actes ──────────────────────────────────────────────────────── */

router.get(
  '/projects/:projectId/acts',
  wrap(async (req, res) => {
    res.json(byProject('acts', req.params.projectId).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)))
  })
)

router.post(
  '/projects/:projectId/acts',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const existing = byProject('acts', projectId)
    const row = insert('acts', {
      projectId,
      title: str(req.body?.title, { required: true, max: 160, field: "titre de l'acte" }),
      summary: str(req.body?.summary, { max: 2000, field: 'résumé' }),
      position: existing.reduce((max, a) => Math.max(max, a.position ?? 0), 0) + 1,
    })
    res.status(201).json(row)
  })
)

router.put(
  '/acts/:actId',
  wrap(async (req, res) => {
    const data = {}
    if (req.body?.title !== undefined) data.title = str(req.body.title, { required: true, max: 160, field: "titre de l'acte" })
    if (req.body?.summary !== undefined) data.summary = str(req.body.summary, { max: 2000, field: 'résumé' })
    if (req.body?.position !== undefined) data.position = num(req.body.position, { min: 0, max: 999, fallback: 0, field: 'position' })
    res.json(update('acts', requireId(req.params.actId), data, 'Acte'))
  })
)

router.delete(
  '/acts/:actId',
  wrap(async (req, res) => {
    const id = requireId(req.params.actId)
    const act = db().acts.find((a) => a.id === id)
    if (!act) throw badRequest('Acte introuvable.', 'not_found')
    for (const chapter of db().chapters) {
      if (chapter.actId === id) chapter.actId = null
    }
    remove('acts', id)
    res.json({ ok: true })
  })
)

/* ── Sessions d'écriture ────────────────────────────────────────── */

router.post(
  '/chapters/:chapterId/session',
  wrap(async (req, res) => {
    const chapterId = requireId(req.params.chapterId)
    const chapter = db().chapters.find((c) => c.id === chapterId)
    if (!chapter) throw badRequest('Chapitre introuvable.', 'not_found')

    const words = num(req.body?.words, { min: 0, max: 50_000, fallback: 0, field: 'mots' })
    const minutes = num(req.body?.minutes, { min: 0, max: 24 * 60, fallback: 0, field: 'minutes' })
    if (!words && !minutes) throw badRequest('Session vide : indiquez des mots ou des minutes.', 'validation')

    const row = insert('sessions', {
      projectId: chapter.projectId,
      chapterId,
      date: todayKey(),
      words,
      minutes,
      sprint: Boolean(req.body?.sprint),
    })
    const { cards, fresh } = syncUnlocks(chapter.projectId)
    res.status(201).json({ session: row, cards, fresh })
  })
)

router.post(
  '/projects/:projectId/sessions',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const date = str(req.body?.date, { max: 10, field: 'date' }) || todayKey()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('Date attendue au format AAAA-MM-JJ.', 'validation')
    const words = num(req.body?.words, { min: 0, max: 100_000, fallback: 0, field: 'mots' })
    const minutes = num(req.body?.minutes, { min: 0, max: 1440, fallback: 0, field: 'minutes' })
    if (!words && !minutes) throw badRequest('Session vide.', 'validation')
    const row = insert('sessions', { projectId, chapterId: null, date, words, minutes, sprint: Boolean(req.body?.sprint) })
    const { cards, fresh } = syncUnlocks(projectId)
    res.status(201).json({ session: row, cards, fresh })
  })
)

router.delete(
  '/sessions/:sessionId',
  wrap(async (req, res) => {
    const removed = remove('sessions', requireId(req.params.sessionId))
    res.json({ ok: removed })
  })
)

/* ── Objectifs, historique, cartes ──────────────────────────────── */

router.get(
  '/projects/:projectId/goals',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    const summary = projectSummary(project(req.params.projectId))
    const sessions = sessionsFor(projectId).slice(-60).reverse()
    const { cards } = syncUnlocks(projectId)
    res.json({
      stats: summary.stats,
      dailyGoal: summary.dailyGoal,
      wordGoal: summary.wordGoal,
      series: dailySeries(projectId, 30),
      streak: streak(projectId),
      sessions,
      cards,
      cardCatalog: CARDS,
    })
  })
)

/* ── Sprint : extraction locale immédiate ───────────────────────── */

router.get(
  '/chapters/:chapterId/analyse-local',
  wrap(async (req, res) => {
    const chapterId = requireId(req.params.chapterId)
    const chapter = db().chapters.find((c) => c.id === chapterId)
    if (!chapter) throw badRequest('Chapitre introuvable.', 'not_found')
    const { analyseText } = await import('../ai/integrated.js')
    res.json(analyseText(chapter.text, { pov: chapter.pov, knownCharacters: [] }))
  })
)

/* ── Extraction locale sans IA (aperçu dans l'éditeur) ──────────── */

router.get(
  '/chapters/:chapterId/candidates',
  wrap(async (req, res) => {
    const chapterId = requireId(req.params.chapterId)
    const chapter = db().chapters.find((c) => c.id === chapterId)
    if (!chapter) throw badRequest('Chapitre introuvable.', 'not_found')
    const known = byProject('characters', chapter.projectId).map((c) => c.name.toLowerCase())
    const found = extractFromText(chapter.text ?? '')
    res.json({
      ...found,
      characters: found.characters.map((c) => ({ ...c, known: known.includes(c.name.toLowerCase()) })),
    })
  })
)

export default router
