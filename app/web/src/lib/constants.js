export const STAGES = [
  { value: 'idee', label: 'Idée' },
  { value: 'structure', label: 'Structure' },
  { value: 'premier-jet', label: 'Premier jet' },
  { value: 'relecture', label: 'Relecture' },
  { value: 'beta', label: 'Bêta-lecture' },
  { value: 'publication', label: 'Publication' },
]

export const PROJECT_STATUS = [
  { value: 'en-cours', label: 'En cours' },
  { value: 'pause', label: 'En pause' },
  { value: 'termine', label: 'Terminé' },
  { value: 'abandonne', label: 'Abandonné' },
]

export const CHAPTER_STATUS = [
  { value: 'a-ecrire', label: 'À écrire', tone: 'muted' },
  { value: 'brouillon', label: 'Brouillon', tone: 'warn' },
  { value: 'relu', label: 'Relu', tone: 'info' },
  { value: 'termine', label: 'Terminé', tone: 'ok' },
]

export const GRIMOIRE_CATEGORIES = [
  { value: 'univers', label: 'Univers' },
  { value: 'regle', label: 'Règle' },
  { value: 'lieu', label: 'Lieu' },
  { value: 'inspiration', label: 'Inspiration' },
  { value: 'recherche', label: 'Recherche' },
  { value: 'personnage', label: 'Personnage' },
]

export const RELATION_TYPES = [
  { value: 'alliance', label: 'Alliance' },
  { value: 'famille', label: 'Famille' },
  { value: 'amour', label: 'Amour' },
  { value: 'rivalite', label: 'Rivalité' },
  { value: 'mentor', label: 'Mentorat' },
  { value: 'dette', label: 'Dette' },
  { value: 'trahison', label: 'Trahison' },
  { value: 'autre', label: 'Autre' },
]

export const SEVERITIES = [
  { value: 'alerte', label: 'Alerte', tone: 'danger' },
  { value: 'note', label: 'Note', tone: 'warn' },
  { value: 'info', label: 'Idée', tone: 'info' },
]

export const ANNOTATION_CATEGORIES = [
  { value: 'coherence', label: 'Cohérence' },
  { value: 'style', label: 'Style' },
  { value: 'rythme', label: 'Rythme' },
  { value: 'intrigue', label: 'Intrigue' },
  { value: 'personnage', label: 'Personnage' },
  { value: 'continuite', label: 'Continuité' },
  { value: 'idee', label: 'Idée' },
]

export const READER_STATUS = [
  { value: 'invite', label: 'Invité', tone: 'muted' },
  { value: 'en-cours', label: 'En cours', tone: 'warn' },
  { value: 'termine', label: 'Terminé', tone: 'ok' },
  { value: 'abandonne', label: 'Abandonné', tone: 'danger' },
]

export const FEEDBACK_KINDS = [
  { value: 'remarque', label: 'Remarque' },
  { value: 'coquille', label: 'Coquille' },
  { value: 'incomprehension', label: 'Incompréhension' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'encouragement', label: 'Encouragement' },
]

export const FEEDBACK_STATUS = [
  { value: 'nouveau', label: 'Nouveau', tone: 'warn' },
  { value: 'traite', label: 'Traité', tone: 'ok' },
  { value: 'archive', label: 'Archivé', tone: 'muted' },
]

export const REWRITE_STYLES = [
  { value: 'sobre', label: 'Sobre et resserré' },
  { value: 'rythme', label: 'Rythme et respiration' },
  { value: 'sensoriel', label: 'Ancrage sensoriel' },
  { value: 'direct', label: 'Voix active' },
]

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Tableau de bord', glyph: '◈' },
  { id: 'structure', label: 'Structure', glyph: '▤' },
  { id: 'writing', label: 'Premier jet', glyph: '✎' },
  { id: 'characters', label: 'Personnages', glyph: '☍' },
  { id: 'locations', label: 'Lieux', glyph: '⌖' },
  { id: 'grimoire', label: 'Grimoire', glyph: '❖' },
  { id: 'timeline', label: 'Chronologie', glyph: '⌛' },
  { id: 'review', label: 'Relecture', glyph: '⌕' },
  { id: 'beta', label: 'Bêta-lecture', glyph: '☍' },
  { id: 'goals', label: 'Objectifs', glyph: '▣' },
  { id: 'aides', label: 'Aides', glyph: '✦' },
  { id: 'settings', label: 'Réglages', glyph: '⚙' },
]

export function labelOf(list, value, fallback = '—') {
  return list.find((item) => item.value === value)?.label ?? fallback
}

export function toneOf(list, value, fallback = 'muted') {
  return list.find((item) => item.value === value)?.tone ?? fallback
}
