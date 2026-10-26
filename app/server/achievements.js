import { byProject, insert } from './store.js'
import { chapterWords, projectWords, streak, todayKey } from './helpers.js'

/**
 * Cartes de déblocage (palier d'écriture).
 * Chaque carte a une cible chiffrée pour afficher une progression réelle,
 * pas un simple badge binaire.
 */
export const CARDS = [
  {
    key: 'premier-mot',
    label: 'Premier mot',
    description: 'La première phrase du roman est écrite.',
    metric: 'words',
    threshold: 1,
  },
  {
    key: 'premier-chapitre',
    label: 'Chapitre tenu',
    description: 'Un chapitre dépasse 500 mots.',
    metric: 'longestChapter',
    threshold: 500,
  },
  {
    key: 'dix-mille-mots',
    label: 'Les 10 000',
    description: '10 000 mots au compteur du manuscrit.',
    metric: 'words',
    threshold: 10_000,
  },
  {
    key: 'cinquante-mille-mots',
    label: 'Mi-parcours',
    description: '50 000 mots : la moitié d’un roman.',
    metric: 'words',
    threshold: 50_000,
  },
  {
    key: 'objectif-atteint',
    label: 'Objectif atteint',
    description: 'L’objectif de mots du projet est rempli.',
    metric: 'goalRatio',
    threshold: 1,
  },
  {
    key: 'serie-de-sept',
    label: 'Sept jours sans lâcher',
    description: 'Sept jours consécutifs avec des mots écrits.',
    metric: 'streak',
    threshold: 7,
  },
  {
    key: 'premier-personnage',
    label: 'Personnage à trois dimensions',
    description: 'Un personnage a un désir, un besoin et une faille.',
    metric: 'deepCharacters',
    threshold: 1,
  },
  {
    key: 'monde-en-place',
    label: 'Monde en place',
    description: 'Trois lieux et trois fiches de grimoire.',
    metric: 'worldDepth',
    threshold: 3,
  },
  {
    key: 'premier-retour',
    label: 'Premier retour de lecteur',
    description: 'Un bêta-lecteur a laissé une remarque.',
    metric: 'feedback',
    threshold: 1,
  },
]

export function metrics(projectId) {
  const projectRow = byProject('projects', projectId)[0] ?? {}
  const chapters = byProject('chapters', projectId)
  const words = projectWords(projectId)
  const characters = byProject('characters', projectId)
  const deepCharacters = characters.filter(
    (c) => (c.consciousDesire ?? '').trim() && (c.deepNeed ?? '').trim() && (c.flaw ?? '').trim()
  ).length
  const locations = byProject('locations', projectId).length
  const grimoire = byProject('grimoire', projectId).length

  return {
    words,
    longestChapter: chapters.reduce((max, c) => Math.max(max, chapterWords(c)), 0),
    goalRatio: projectRow.wordGoal ? words / projectRow.wordGoal : 0,
    streak: streak(projectId),
    deepCharacters,
    worldDepth: Math.min(locations, grimoire),
    feedback: byProject('betaFeedback', projectId).length,
    today: todayKey(),
  }
}

export function evaluate(projectId) {
  const values = metrics(projectId)
  return CARDS.map((card) => {
    const value = values[card.metric] ?? 0
    return {
      key: card.key,
      label: card.label,
      description: card.description,
      unlocked: value >= card.threshold,
      progress: card.threshold ? Math.min(100, Math.round((value / card.threshold) * 100)) : 100,
      value,
      threshold: card.threshold,
    }
  })
}

/** Enregistre les cartes nouvellement débloquées et renvoie la liste. */
export function syncUnlocks(projectId) {
  const existing = new Set(byProject('unlocks', projectId).map((u) => u.key))
  const cards = evaluate(projectId)
  const fresh = []
  for (const card of cards) {
    if (card.unlocked && !existing.has(card.key)) {
      insert('unlocks', {
        projectId,
        key: card.key,
        label: card.label,
        unlockedAt: new Date().toISOString(),
      })
      fresh.push(card)
    }
  }
  return { cards, fresh }
}
