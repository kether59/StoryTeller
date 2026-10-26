import { Router } from 'express'
import { db, insert, remove, update, mustFind } from '../store.js'
import { wrap, notFound } from '../utils/http.js'
import { num, oneOf, str, requireId } from '../utils/validate.js'
import { chapterWords, deleteProjectCascade, project, projectSummary, scoped } from '../helpers.js'

const router = Router()

export const STAGES = ['idee', 'structure', 'premier-jet', 'relecture', 'beta', 'publication']
export const STATUSES = ['en-cours', 'pause', 'termine', 'abandonne']

function readProjectBody(body, { partial = false } = {}) {
  const data = {}
  if (!partial || body.title !== undefined) {
    data.title = str(body.title, { required: true, max: 160, field: 'titre' })
  }
  if (!partial || body.synopsis !== undefined) data.synopsis = str(body.synopsis, { max: 8000, field: 'résumé' })
  if (!partial || body.blurb !== undefined) data.blurb = str(body.blurb, { max: 2000, field: 'accroche' })
  if (!partial || body.genre !== undefined) data.genre = str(body.genre, { max: 80, field: 'genre' })
  if (!partial || body.tone !== undefined) data.tone = str(body.tone, { max: 80, field: 'tonalité' })
  if (!partial || body.wordGoal !== undefined) {
    data.wordGoal = num(body.wordGoal, { min: 0, max: 5_000_000, fallback: partial ? undefined : 80_000, field: 'objectif de mots' })
  }
  if (!partial || body.dailyGoal !== undefined) {
    data.dailyGoal = num(body.dailyGoal, { min: 0, max: 20_000, fallback: partial ? undefined : 500, field: 'objectif quotidien' })
  }
  if (!partial || body.stage !== undefined) data.stage = oneOf(body.stage, STAGES, { fallback: partial ? undefined : 'idee', field: 'étape' })
  if (!partial || body.status !== undefined) data.status = oneOf(body.status, STATUSES, { fallback: partial ? undefined : 'en-cours', field: 'statut' })

  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key]
  }
  return data
}

router.get(
  '/',
  wrap(async (_req, res) => {
    const projects = db().projects.map(projectSummary)
    res.json(projects)
  })
)

router.post(
  '/',
  wrap(async (req, res) => {
    const data = readProjectBody(req.body ?? {})
    const row = insert('projects', {
      synopsis: '',
      blurb: '',
      genre: '',
      tone: '',
      wordGoal: 80_000,
      dailyGoal: 500,
      stage: 'idee',
      status: 'en-cours',
      ...data,
      demo: false,
    })
    db().activeProjectId = row.id
    res.status(201).json(projectSummary(row))
  })
)

router.get(
  '/:projectId',
  wrap(async (req, res) => {
    const row = project(req.params.projectId)
    res.json(projectSummary(row))
  })
)

router.put(
  '/:projectId',
  wrap(async (req, res) => {
    project(req.params.projectId)
    const patch = readProjectBody(req.body ?? {}, { partial: true })
    const row = update('projects', req.params.projectId, patch, 'Projet')
    res.json(projectSummary(row))
  })
)

router.delete(
  '/:projectId',
  wrap(async (req, res) => {
    const id = requireId(req.params.projectId)
    if (!mustFind('projects', id, 'Projet')) throw notFound('Projet introuvable.')
    deleteProjectCascade(id)
    res.json({ ok: true })
  })
)

/** Chapitres et actes du projet (structure + compteurs). */
router.get(
  '/:projectId/structure',
  wrap(async (req, res) => {
    const chapters = scoped('chapters', req.params.projectId)
    const acts = scoped('acts', req.params.projectId)
    res.json({
      acts: acts.slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
      chapters: chapters
        .slice()
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((c) => ({ ...c, words: chapterWords(c), excerpt: (c.text ?? '').slice(0, 160) })),
    })
  })
)

export default router
