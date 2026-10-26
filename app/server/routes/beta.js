import { Router } from 'express'
import { byProject, db, insert, remove, update } from '../store.js'
import { badRequest, wrap } from '../utils/http.js'
import { oneOf, requireId, str } from '../utils/validate.js'
import { project } from '../helpers.js'

const router = Router()

export const READER_STATUS = ['invite', 'en-cours', 'termine', 'abandonne']
export const FEEDBACK_STATUS = ['nouveau', 'traite', 'archive']
export const FEEDBACK_KINDS = ['remarque', 'coquille', 'incomprehension', 'suggestion', 'encouragement']

function readerPayload(body, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.name !== undefined) data.name = str(body.name, { required: true, max: 120, field: 'nom du lecteur' })
  if (always || body.email !== undefined) data.email = str(body.email, { max: 200, field: 'courriel' })
  if (always || body.status !== undefined) {
    data.status = oneOf(body.status, READER_STATUS, { fallback: 'invite', field: 'statut' })
  }
  if (always || body.dueDate !== undefined) data.dueDate = str(body.dueDate, { max: 20, field: 'échéance' })
  if (always || body.notes !== undefined) data.notes = str(body.notes, { max: 4000, field: 'notes' })
  return data
}

router.get(
  '/projects/:projectId/readers',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const feedback = byProject('betaFeedback', projectId)
    const readers = byProject('betaReaders', projectId).map((r) => ({
      ...r,
      feedbackCount: feedback.filter((f) => f.readerId === r.id).length,
      openFeedback: feedback.filter((f) => f.readerId === r.id && f.status === 'nouveau').length,
    }))
    res.json(readers)
  })
)

router.post(
  '/projects/:projectId/readers',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = readerPayload(req.body ?? {})
    res.status(201).json(insert('betaReaders', { projectId, email: '', status: 'invite', dueDate: '', notes: '', ...data }))
  })
)

router.put(
  '/readers/:readerId',
  wrap(async (req, res) => {
    const id = requireId(req.params.readerId)
    if (!db().betaReaders.some((r) => r.id === id)) throw badRequest('Lecteur introuvable.', 'not_found')
    res.json(update('betaReaders', id, readerPayload(req.body ?? {}, { partial: true }), 'Lecteur'))
  })
)

router.delete(
  '/readers/:readerId',
  wrap(async (req, res) => {
    const id = requireId(req.params.readerId)
    if (!db().betaReaders.some((r) => r.id === id)) throw badRequest('Lecteur introuvable.', 'not_found')
    remove('betaReaders', id)
    db().betaFeedback = db().betaFeedback.filter((f) => f.readerId !== id)
    res.json({ ok: true })
  })
)

function feedbackPayload(body, projectId, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.readerId !== undefined) {
    const readerId = str(body.readerId, { required: always, max: 64, field: 'lecteur' })
    if (!byProject('betaReaders', projectId).some((r) => r.id === readerId)) {
      throw badRequest('Lecteur inconnu.', 'validation')
    }
    data.readerId = readerId
  }
  if (always || body.text !== undefined) data.text = str(body.text, { required: true, max: 6000, field: 'retour' })
  if (always || body.kind !== undefined) {
    data.kind = oneOf(body.kind, FEEDBACK_KINDS, { fallback: 'remarque', field: 'type de retour' })
  }
  if (always || body.status !== undefined) {
    data.status = oneOf(body.status, FEEDBACK_STATUS, { fallback: 'nouveau', field: 'statut du retour' })
  }
  if (always || body.chapterId !== undefined) data.chapterId = body.chapterId ? String(body.chapterId) : null
  return data
}

router.get(
  '/projects/:projectId/feedback',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const readers = new Map(byProject('betaReaders', projectId).map((r) => [r.id, r.name]))
    const chapters = new Map(byProject('chapters', projectId).map((c) => [c.id, c.title]))
    const rows = byProject('betaFeedback', projectId)
      .slice()
      .map((f) => ({
        ...f,
        readerName: readers.get(f.readerId) ?? 'Lecteur supprimé',
        chapterTitle: f.chapterId ? chapters.get(f.chapterId) ?? null : null,
      }))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    res.json(rows)
  })
)

router.post(
  '/projects/:projectId/feedback',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = feedbackPayload(req.body ?? {}, projectId)
    res.status(201).json(insert('betaFeedback', { projectId, status: 'nouveau', chapterId: null, ...data }))
  })
)

router.put(
  '/feedback/:feedbackId',
  wrap(async (req, res) => {
    const id = requireId(req.params.feedbackId)
    const row = db().betaFeedback.find((f) => f.id === id)
    if (!row) throw badRequest('Retour introuvable.', 'not_found')
    res.json(update('betaFeedback', id, feedbackPayload({ ...row, ...req.body }, row.projectId, { partial: true }), 'Retour'))
  })
)

router.delete(
  '/feedback/:feedbackId',
  wrap(async (req, res) => {
    res.json({ ok: remove('betaFeedback', requireId(req.params.feedbackId)) })
  })
)

export default router
