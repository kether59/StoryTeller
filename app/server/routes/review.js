import { Router } from 'express'
import { byProject, db, insert, remove, update } from '../store.js'
import { badRequest, wrap } from '../utils/http.js'
import { bool, oneOf, requireId, str } from '../utils/validate.js'
import { project, sortedChapters, chapterWords } from '../helpers.js'
import { analyseText } from '../ai/integrated.js'

const router = Router()

export const SEVERITIES = ['info', 'note', 'alerte']
export const ANNOTATION_CATEGORIES = ['coherence', 'style', 'rythme', 'intrigue', 'personnage', 'continuite', 'idee']

function annotationPayload(body, { partial = false } = {}) {
  const data = {}
  const always = !partial
  if (always || body.text !== undefined) data.text = str(body.text, { required: true, max: 6000, field: 'annotation' })
  if (always || body.category !== undefined) {
    data.category = oneOf(body.category, ANNOTATION_CATEGORIES, { fallback: 'coherence', field: 'catégorie' })
  }
  if (always || body.severity !== undefined) {
    data.severity = oneOf(body.severity, SEVERITIES, { fallback: 'note', field: 'gravité' })
  }
  if (always || body.chapterId !== undefined) data.chapterId = body.chapterId ? String(body.chapterId) : null
  if (always || body.resolved !== undefined) data.resolved = bool(body.resolved, false)
  return data
}

router.get(
  '/projects/:projectId/annotations',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const chapters = new Map(byProject('chapters', projectId).map((c) => [c.id, c.title]))
    const rows = byProject('annotations', projectId)
      .slice()
      .map((a) => ({ ...a, chapterTitle: a.chapterId ? chapters.get(a.chapterId) ?? 'Chapitre supprimé' : null }))
      .sort((a, b) => Number(a.resolved) - Number(b.resolved) || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    res.json(rows)
  })
)

router.post(
  '/projects/:projectId/annotations',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const data = annotationPayload(req.body ?? {})
    if (data.chapterId && !byProject('chapters', projectId).some((c) => c.id === data.chapterId)) {
      throw badRequest('Chapitre inconnu pour cette annotation.', 'validation')
    }
    res.status(201).json(insert('annotations', { projectId, chapterId: null, resolved: false, ...data }))
  })
)

router.put(
  '/annotations/:annotationId',
  wrap(async (req, res) => {
    const id = requireId(req.params.annotationId)
    if (!db().annotations.some((a) => a.id === id)) throw badRequest('Annotation introuvable.', 'not_found')
    res.json(update('annotations', id, annotationPayload(req.body ?? {}, { partial: true }), 'Annotation'))
  })
)

router.delete(
  '/annotations/:annotationId',
  wrap(async (req, res) => {
    res.json({ ok: remove('annotations', requireId(req.params.annotationId)) })
  })
)

/**
 * Vue « Relecture » : annotations + diagnostic de cohérence local de chaque
 * chapitre (déterministe, sans appel réseau).
 */
router.get(
  '/projects/:projectId/review',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const characters = byProject('characters', projectId)
    const chapters = sortedChapters(projectId).filter((c) => (c.text ?? '').trim())

    const scans = chapters.map((chapter) => {
      const analysis = analyseText(chapter.text, {
        pov: chapter.pov,
        knownCharacters: characters.map((c) => c.name),
      })
      return {
        chapterId: chapter.id,
        title: chapter.title,
        words: chapterWords(chapter),
        score: analysis.score,
        alerts: analysis.issues.filter((i) => i.severity === 'alerte').length,
        notes: analysis.issues.filter((i) => i.severity === 'note').length,
        topIssue: analysis.issues[0]?.message ?? '',
      }
    })

    const annotations = byProject('annotations', projectId)
    const readers = byProject('betaReaders', projectId)
    const feedback = byProject('betaFeedback', projectId)

    res.json({
      chapters: scans,
      globalScore: scans.length
        ? Math.round(scans.reduce((sum, s) => sum + s.score, 0) / scans.length)
        : null,
      annotations: {
        total: annotations.length,
        open: annotations.filter((a) => !a.resolved).length,
        alerts: annotations.filter((a) => !a.resolved && a.severity === 'alerte').length,
        notes: annotations.filter((a) => !a.resolved && a.severity === 'note').length,
        ideas: annotations.filter((a) => a.severity === 'info').length,
      },
      beta: {
        readers: readers.length,
        finished: readers.filter((r) => r.status === 'termine').length,
        feedback: feedback.length,
        openFeedback: feedback.filter((f) => f.status === 'nouveau').length,
      },
    })
  })
)

export default router
