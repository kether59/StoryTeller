import { Router } from 'express'
import { byProject } from '../store.js'
import { wrap, badRequest } from '../utils/http.js'
import { project } from '../helpers.js'

const router = Router()

const SNIPPET_BEFORE = 60
const SNIPPET_AFTER = 120

function snippet(text, query) {
  const haystack = String(text ?? '')
  const index = haystack.toLowerCase().indexOf(query.toLowerCase())
  if (index === -1) return haystack.slice(0, 180)
  const start = Math.max(0, index - SNIPPET_BEFORE)
  return `${start > 0 ? '…' : ''}${haystack.slice(start, index + query.length + SNIPPET_AFTER).trim()}…`
}

function hit({ type, id, title, subtitle, text, query, extra = {} }) {
  return { type, id, title, subtitle, snippet: snippet(text, query), ...extra }
}

/**
 * Recherche locale dans tout l'atelier (chapitres, personnages, lieux,
 * grimoire, chronologie, annotations, retours lecteurs).
 */
router.get(
  '/projects/:projectId/search',
  wrap(async (req, res) => {
    const projectId = req.params.projectId
    project(projectId)
    const query = String(req.query.q ?? '').trim()
    if (query.length < 2) return res.json({ query, groups: [], total: 0 })

    const needle = query.toLowerCase()
    const match = (...values) => values.some((v) => String(v ?? '').toLowerCase().includes(needle))
    const groups = []

    const chapters = byProject('chapters', projectId)
      .filter((c) => match(c.title, c.text, c.summary, c.pov, c.location))
      .map((c) => hit({ type: 'chapitre', id: c.id, title: c.title, subtitle: c.summary ? c.summary.slice(0, 90) : 'Chapitre', text: c.text || c.summary, query }))
    if (chapters.length) groups.push({ type: 'chapitre', label: 'Chapitres', items: chapters })

    const characters = byProject('characters', projectId)
      .filter((c) => match(c.name, c.role, c.description, c.consciousDesire, c.deepNeed, c.flaw, c.arc, (c.traits ?? []).join(' ')))
      .map((c) => hit({ type: 'personnage', id: c.id, title: c.name, subtitle: c.role, text: [c.description, c.consciousDesire, c.flaw, c.arc].join(' '), query }))
    if (characters.length) groups.push({ type: 'personnage', label: 'Personnages', items: characters })

    const locations = byProject('locations', projectId)
      .filter((l) => match(l.name, l.category, l.description, l.mood, l.notes))
      .map((l) => hit({ type: 'lieu', id: l.id, title: l.name, subtitle: l.category, text: [l.description, l.mood].join(' '), query }))
    if (locations.length) groups.push({ type: 'lieu', label: 'Lieux', items: locations })

    const grimoire = byProject('grimoire', projectId)
      .filter((g) => match(g.title, g.content, g.category, (g.tags ?? []).join(' ')))
      .map((g) => hit({ type: 'grimoire', id: g.id, title: g.title, subtitle: g.category, text: g.content, query }))
    if (grimoire.length) groups.push({ type: 'grimoire', label: 'Grimoire', items: grimoire })

    const timeline = byProject('timeline', projectId)
      .filter((t) => match(t.title, t.description, t.date))
      .map((t) => hit({ type: 'chronologie', id: t.id, title: t.title, subtitle: t.date, text: t.description, query }))
    if (timeline.length) groups.push({ type: 'chronologie', label: 'Chronologie', items: timeline })

    const annotations = byProject('annotations', projectId)
      .filter((a) => match(a.text, a.category))
      .map((a) => hit({ type: 'annotation', id: a.id, title: a.category, subtitle: a.severity, text: a.text, query }))
    if (annotations.length) groups.push({ type: 'annotation', label: 'Annotations', items: annotations })

    const feedback = byProject('betaFeedback', projectId)
      .filter((f) => match(f.text, f.kind))
      .map((f) => hit({ type: 'retour', id: f.id, title: f.kind, subtitle: f.status, text: f.text, query }))
    if (feedback.length) groups.push({ type: 'retour', label: 'Retours de lecteurs', items: feedback })

    const total = groups.reduce((sum, group) => sum + group.items.length, 0)
    res.json({ query, groups, total })
  })
)

const WEB_ENGINES = {
  google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  wikipedia: (q) => `https://fr.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}`,
  cnrtl: (q) => `https://www.cnrtl.fr/definition/${encodeURIComponent(q)}`,
  bnf: (q) => `https://catalogue.bnf.fr/recherche.do?motRecherche=${encodeURIComponent(q)}`,
}

/**
 * Aide à la recherche externe : le serveur ne fait pas la requête, il renvoie
 * seulement une URL de moteur autorisé que le navigateur ouvre dans un onglet.
 * Cela évite tout proxy sortant et garde l'atelier privé.
 */
router.get(
  '/search/web',
  wrap(async (req, res) => {
    const query = String(req.query.q ?? '').trim()
    if (!query) throw badRequest('Requête vide.', 'validation')
    if (query.length > 300) throw badRequest('Requête trop longue.', 'validation')
    const engine = String(req.query.engine ?? 'google').toLowerCase()
    const build = WEB_ENGINES[engine] ?? WEB_ENGINES.google
    res.json({
      engine: WEB_ENGINES[engine] ? engine : 'google',
      engines: Object.keys(WEB_ENGINES),
      url: build(query),
    })
  })
)

export default router
