import { complete, normaliseSettings } from './providers.js'
import {
  analyseText,
  extractFromText,
  rewriteText,
  storyBeats,
  REWRITE_STYLES,
} from './integrated.js'
import { badRequest } from '../utils/http.js'

/**
 * Couche « métier » de l'assistant : construit les prompts, appelle le
 * fournisseur configuré et normalise les réponses.
 *
 * Le moteur intégré court-circuite l'appel réseau mais renvoie la même forme
 * de résultat, ce qui permet au front de ne pas se soucier du fournisseur.
 */

const SYSTEM_WRITER = `Tu es un assistant d'écriture romanesque francophone, précis et sobre.
Tu ne commentes pas les consignes, tu produis uniquement ce qui est demandé.
Tu respectes la voix de l'auteur : tu ne réécris pas au-delà de la demande.
Quand un format JSON est demandé, tu réponds avec du JSON strict, sans texte autour.`

const SYSTEM_CRITIC = `Tu es un lecteur critique professionnel francophone.
Tu repères les incohérences factuelles, les répétitions, les ruptures de point de vue
et les facilités narratives. Tu proposes des corrections concrètes et localisées.
Quand un format JSON est demandé, tu réponds avec du JSON strict, sans texte autour.`

function parseJsonLoose(raw) {
  if (typeof raw !== 'string') return null
  const cleaned = raw
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/i, '')
    .trim()
  const candidates = [cleaned]
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) candidates.push(cleaned.slice(firstBrace, lastBrace + 1))
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object') return parsed
    } catch {
      /* essaie le candidat suivant */
    }
  }
  return null
}

function clampText(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

/* ── Reformulation ──────────────────────────────────────────────── */

export async function rewrite({ text, style = 'sobre', context = '', settings }) {
  if (!text || !text.trim()) throw badRequest('Aucun texte à reformuler.', 'empty_text')
  if (text.length > 20_000) throw badRequest('Passage trop long (20 000 caractères maximum).', 'too_long')

  const cfg = normaliseSettings(settings)
  const styleLabel = REWRITE_STYLES[style] ?? REWRITE_STYLES.sobre

  if (cfg.provider === 'integrated') {
    const result = rewriteText(text, style)
    return { text: result.text, notes: result.notes, provider: 'integrated', style }
  }

  const prompt = `Réécris le passage ci-dessous en français, dans le style : « ${styleLabel} ».
Conserve les faits, les personnages, le temps verbal et la longueur approximative.
Ne rajoute aucun commentaire, aucun titre, aucune explication : renvoie uniquement le texte réécrit.

${context ? `Contexte du roman : ${context}\n\n` : ''}PASSAGE :
${text}`

  const reply = await complete(prompt, { settings: cfg, system: SYSTEM_WRITER, task: { kind: 'rewrite', text, style } })
  return { text: reply, notes: [], provider: cfg.provider, style }
}

/* ── Aide à la cohérence ────────────────────────────────────────── */

export async function consistency({ text, knownCharacters = [], pov = '', settings }) {
  if (!text || !text.trim()) throw badRequest('Aucun texte à analyser.', 'empty_text')
  const cfg = normaliseSettings(settings)
  const local = analyseText(text, { knownCharacters, pov })

  if (cfg.provider === 'integrated') {
    return { ...local, provider: 'integrated' }
  }

  const prompt = `Analyse ce chapitre de roman. Réponds STRICTEMENT en JSON avec la forme :
{"score": 0-100, "issues": [{"severity": "alerte|note|info", "category": "cohérence|répétition|rythme|style|point de vue|typographie", "message": "...", "excerpt": "..."}]}
Maximum 8 problèmes, du plus grave au plus léger, en français, avec des extraits exacts du texte.
Personnages connus : ${knownCharacters.join(', ') || 'non fournis'}.
Point de vue annoncé : ${pov || 'non précisé'}.

CHAPITRE :
${text.slice(0, 24_000)}`

  try {
    const reply = await complete(prompt, {
      settings: cfg,
      system: SYSTEM_CRITIC,
      task: { kind: 'consistency', text, options: { knownCharacters, pov } },
      maxTokens: 900,
    })
    const parsed = parseJsonLoose(reply)
    if (!parsed || !Array.isArray(parsed.issues)) return { ...local, provider: cfg.provider, fallback: true }
    return {
      stats: local.stats,
      score: Math.max(0, Math.min(100, Number(parsed.score) || local.score)),
      issues: parsed.issues.slice(0, 8).map((issue) => ({
        severity: ['alerte', 'note', 'info'].includes(issue?.severity) ? issue.severity : 'note',
        category: clampText(issue?.category, 40) || 'analyse',
        message: clampText(issue?.message, 400) || 'Remarque sans texte.',
        excerpt: clampText(issue?.excerpt, 240),
      })),
      mentionedCharacters: local.mentionedCharacters,
      provider: cfg.provider,
    }
  } catch (err) {
    // Une panne de l'IA ne doit pas priver l'auteur de l'analyse locale.
    return { ...local, provider: cfg.provider, fallback: true, error: err.message }
  }
}

/* ── Extraction d'éléments ──────────────────────────────────────── */

export async function extract({ text, knownNames = [], settings }) {
  if (!text || !text.trim()) throw badRequest('Aucun texte à explorer.', 'empty_text')
  const cfg = normaliseSettings(settings)
  const local = extractFromText(text)
  const known = new Set(knownNames.map((n) => String(n).toLowerCase()))

  if (cfg.provider === 'integrated') {
    return markKnown(local, known, 'integrated')
  }

  const prompt = `Extrais les éléments de roman présents dans ce texte.
Réponds STRICTEMENT en JSON :
{"characters":[{"name":"...","mentions":2,"note":"rôle apparent"}],
 "locations":[{"name":"...","mentions":1,"note":"type de lieu"}],
 "timeline":[{"when":"...","event":"..."}],
 "lore":[{"title":"...","category":"règle|lieu|inspiration|recherche|personnage","excerpt":"..."}]}
N'invente rien : uniquement ce qui figure dans le texte. Français obligatoire.
Personnages déjà connus (ne les propose pas) : ${knownNames.join(', ') || 'aucun'}.

TEXTE :
${text.slice(0, 24_000)}`

  try {
    const reply = await complete(prompt, {
      settings: cfg,
      system: SYSTEM_CRITIC,
      task: { kind: 'extract', text },
      maxTokens: 1200,
    })
    const parsed = parseJsonLoose(reply)
    if (!parsed) return markKnown(local, known, cfg.provider, true)

    const normalised = {
      characters: toEntries(parsed.characters, (item) => ({ name: clampText(item?.name, 80), mentions: Number(item?.mentions) || 1, note: clampText(item?.note, 160) })),
      locations: toEntries(parsed.locations, (item) => ({ name: clampText(item?.name, 80), mentions: Number(item?.mentions) || 1, note: clampText(item?.note, 160) })),
      timeline: toEntries(parsed.timeline, (item) => ({ when: clampText(item?.when, 60), event: clampText(item?.event, 200) })),
      lore: toEntries(parsed.lore, (item) => ({
        title: clampText(item?.title, 90),
        category: ['règle', 'lieu', 'inspiration', 'recherche', 'personnage'].includes(item?.category) ? item.category : 'recherche',
        excerpt: clampText(item?.excerpt, 240),
      })),
    }
    return markKnown(normalised, known, cfg.provider)
  } catch (err) {
    return { ...markKnown(local, known, cfg.provider), fallback: true, error: err.message }
  }
}

function toEntries(value, mapper) {
  if (!Array.isArray(value)) return []
  return value
    .slice(0, 30)
    .map((item) => mapper(item))
    .filter((item) => Object.values(item).some((v) => typeof v === 'string' && v.trim()))
}

function markKnown(payload, known, provider, fallback = false) {
  const knownHeads = new Set([...known].map((name) => String(name).toLowerCase().split(/\s+/)[0]))
  const tag = (item) => {
    const value = String(item.name ?? '').toLowerCase()
    const head = value.split(/\s+/)[0]
    return { ...item, known: known.has(value) || knownHeads.has(head) }
  }
  return {
    characters: (payload.characters ?? []).map(tag),
    locations: (payload.locations ?? []).map(tag),
    timeline: payload.timeline ?? [],
    lore: payload.lore ?? [],
    provider,
    ...(fallback ? { fallback: true } : {}),
  }
}

/* ── Relances / pistes ──────────────────────────────────────────── */

export async function brainstorm({ seed = Date.now(), count = 3, settings }) {
  const cfg = normaliseSettings(settings)
  if (cfg.provider === 'integrated') {
    return { ideas: storyBeats(seed, count), provider: 'integrated' }
  }
  const prompt = `Propose ${count} rebondissements concrets pour la scène suivante d'un roman.
Une phrase par idée, pas de préambule, pas de numérotation autre que « 1. ».
La scène doit coûter quelque chose au personnage principal.`

  try {
    const reply = await complete(prompt, {
      settings: cfg,
      system: SYSTEM_WRITER,
      task: { kind: 'brainstorm', seed, count },
      maxTokens: 500,
    })
    const ideas = reply
      .split('\n')
      .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, count)
    return { ideas: ideas.length ? ideas : storyBeats(seed, count), provider: cfg.provider }
  } catch (err) {
    return { ideas: storyBeats(seed, count), provider: cfg.provider, fallback: true, error: err.message }
  }
}
