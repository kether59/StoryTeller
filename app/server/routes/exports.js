import { Router } from 'express'
import { byProject, db, replaceState, flushNow } from '../store.js'
import { badRequest, wrap } from '../utils/http.js'
import { project, sortedChapters, chapterWords, projectWords, sanitiseFilename } from '../helpers.js'

const router = Router()

const STAGE_LABELS = {
  idee: 'Idée',
  structure: 'Structure',
  'premier-jet': 'Premier jet',
  relecture: 'Relecture',
  beta: 'Bêta-lecture',
  publication: 'Publication',
}

function inline(text) {
  return String(text ?? '').replace(/\r\n/g, '\n').trim()
}

function manuscriptAsText(projectRow) {
  const acts = byProject('acts', projectRow.id).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const chapters = sortedChapters(projectRow.id)
  const lines = [projectRow.title.toUpperCase(), '']
  if (projectRow.genre) lines.push(projectRow.genre)
  if (projectRow.tone) lines.push(`Tonalité : ${projectRow.tone}`)
  lines.push('', '='.repeat(Math.min(60, projectRow.title.length + 8)), '')

  if (projectRow.blurb) lines.push(inline(projectRow.blurb), '')

  let currentActId = null
  for (const chapter of chapters) {
    if (chapter.actId && chapter.actId !== currentActId) {
      const act = acts.find((a) => a.id === chapter.actId)
      if (act) lines.push('', act.title.toUpperCase(), '-'.repeat(Math.min(50, act.title.length + 4)), '')
      currentActId = chapter.actId
    }
    lines.push(chapter.title, '')
    if (inline(chapter.text)) lines.push(inline(chapter.text), '')
    else lines.push('[chapitre à écrire]', '')
    lines.push('')
  }

  lines.push('', `— ${projectWords(projectRow.id).toLocaleString('fr-FR')} mots —`)
  return lines.join('\n')
}

function manuscriptAsMarkdown(projectRow) {
  const acts = byProject('acts', projectRow.id).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  const chapters = sortedChapters(projectRow.id)
  const out = [`# ${projectRow.title}`, '']
  const meta = [projectRow.genre, projectRow.tone].filter(Boolean).join(' · ')
  if (meta) out.push(`*${meta}*`, '')
  if (projectRow.blurb) out.push(`> ${inline(projectRow.blurb).replace(/\n/g, '\n> ')}`, '')
  out.push(`**${projectWords(projectRow.id).toLocaleString('fr-FR')} mots**`, '')

  let currentActId = null
  for (const chapter of chapters) {
    if (chapter.actId && chapter.actId !== currentActId) {
      const act = acts.find((a) => a.id === chapter.actId)
      if (act) out.push('', `## ${act.title}`, '')
      currentActId = chapter.actId
    }
    out.push(`### ${chapter.title}`, '')
    if (chapter.pov) out.push(`*Point de vue : ${chapter.pov}*`, '')
    out.push(inline(chapter.text) || '_Chapitre à écrire._', '')
  }
  return out.join('\n')
}

function presentationDossier(projectRow) {
  const characters = byProject('characters', projectRow.id)
  const locations = byProject('locations', projectRow.id)
  const chapters = sortedChapters(projectRow.id)
  const words = projectWords(projectRow.id)
  const out = [
    `# ${projectRow.title}`,
    '',
    `**Genre** : ${projectRow.genre || 'à préciser'}  `,
    `**Tonalité** : ${projectRow.tone || 'à préciser'}  `,
    `**Étape** : ${STAGE_LABELS[projectRow.stage] ?? projectRow.stage}  `,
    `**Volume** : ${words.toLocaleString('fr-FR')} mots pour un objectif de ${(projectRow.wordGoal ?? 0).toLocaleString('fr-FR')}  `,
    `**Chapitres** : ${chapters.length}`,
    '',
    '## Accroche',
    '',
    inline(projectRow.blurb) || '_À écrire._',
    '',
    '## Résumé',
    '',
    inline(projectRow.synopsis) || '_À écrire._',
    '',
    '## Structure',
    '',
  ]

  const acts = byProject('acts', projectRow.id).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
  for (const chapter of chapters) {
    const act = acts.find((a) => a.id === chapter.actId)
    out.push(`- ${act ? `_${act.title}_ — ` : ''}**${chapter.title}**${chapter.summary ? ` : ${chapter.summary}` : ''}`)
  }

  out.push('', '## Personnages', '')
  for (const character of characters) {
    out.push(`### ${character.name}${character.role ? ` — ${character.role}` : ''}`, '')
    if (character.archetype) out.push(`- Archétype : ${character.archetype}`)
    if (character.consciousDesire) out.push(`- Désir conscient : ${character.consciousDesire}`)
    if (character.deepNeed) out.push(`- Besoin profond : ${character.deepNeed}`)
    if (character.flaw) out.push(`- Faille : ${character.flaw}`)
    if (character.arc) out.push(`- Arc : ${character.arc}`)
    if (character.description) out.push('', character.description)
    out.push('')
  }

  if (locations.length) {
    out.push('## Lieux', '')
    for (const location of locations) {
      out.push(`- **${location.name}**${location.category ? ` (${location.category})` : ''}${location.description ? ` — ${location.description}` : ''}`)
    }
    out.push('')
  }

  const annotations = byProject('annotations', projectRow.id).filter((a) => !a.resolved)
  if (annotations.length) {
    out.push('## Points à retravailler', '')
    for (const annotation of annotations) out.push(`- [${annotation.severity}] ${annotation.text}`)
    out.push('')
  }

  out.push('---', '')
  out.push(`_Dossier généré par StoryTeller le ${new Date().toLocaleDateString('fr-FR')}._`)
  return out.join('\n')
}

function sendDownload(res, filename, content, contentType = 'text/plain; charset=utf-8') {
  res.setHeader('Content-Type', contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(content)
}

router.get(
  '/projects/:projectId/export/manuscript',
  wrap(async (req, res) => {
    const projectRow = project(req.params.projectId)
    const format = String(req.query.format ?? 'txt').toLowerCase()
    const base = sanitiseFilename(projectRow.title, 'manuscrit')
    if (format === 'md' || format === 'markdown') {
      return sendDownload(res, `${base}.md`, manuscriptAsMarkdown(projectRow), 'text/markdown; charset=utf-8')
    }
    if (format !== 'txt') throw badRequest('Format inconnu : txt ou md.', 'validation')
    return sendDownload(res, `${base}.txt`, manuscriptAsText(projectRow))
  })
)

router.get(
  '/projects/:projectId/export/presentation',
  wrap(async (req, res) => {
    const projectRow = project(req.params.projectId)
    const base = sanitiseFilename(`${projectRow.title}-dossier`, 'dossier')
    sendDownload(res, `${base}.md`, presentationDossier(projectRow), 'text/markdown; charset=utf-8')
  })
)

/** Sauvegarde complète de l'atelier (sans les clés API). */
router.get(
  '/backup',
  wrap(async (_req, res) => {
    const state = db()
    const clone = JSON.parse(JSON.stringify(state))
    if (clone.settings?.assistant) clone.settings.assistant.apiKey = ''
    res.setHeader('Cache-Control', 'no-store')
    sendDownload(
      res,
      `storyteller-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify({ app: 'storyteller', version: 1, exportedAt: new Date().toISOString(), state: clone }, null, 2),
      'application/json; charset=utf-8'
    )
  })
)

router.get(
  '/projects/:projectId/export/json',
  wrap(async (req, res) => {
    const projectRow = project(req.params.projectId)
    const bundle = { app: 'storyteller-project', version: 1, project: projectRow }
    for (const collection of ['acts', 'chapters', 'characters', 'relationships', 'locations', 'grimoire', 'timeline', 'annotations', 'betaReaders', 'betaFeedback', 'sessions']) {
      bundle[collection] = byProject(collection, projectRow.id)
    }
    sendDownload(
      res,
      `${sanitiseFilename(projectRow.title, 'projet')}-projet.json`,
      JSON.stringify(bundle, null, 2),
      'application/json; charset=utf-8'
    )
  })
)

/** Restauration d'une sauvegarde : remplace l'atelier entier. */
router.post(
  '/backup/restore',
  wrap(async (req, res) => {
    const payload = req.body?.state ?? req.body
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.projects)) {
      throw badRequest('Sauvegarde invalide : objet « state » avec une liste « projects » attendu.', 'validation')
    }
    if (payload.projects.length > 500) throw badRequest('Sauvegarde trop volumineuse.', 'validation')
    const next = { ...payload }
    // La clé API n'est jamais restaurée depuis un fichier téléchargé.
    if (next.settings?.assistant) next.settings.assistant.apiKey = ''
    await replaceState(next)
    await flushNow()
    res.json({ ok: true, projects: db().projects.length })
  })
)

export default router
