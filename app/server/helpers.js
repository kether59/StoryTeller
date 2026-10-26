import { byProject, db, mustFind, removeWhere, COLLECTIONS } from './store.js'
import { wordCount } from './ai/integrated.js'
import { badRequest } from './utils/http.js'

export function project(id) {
  return mustFind('projects', id, 'Projet')
}

export function scoped(collection, projectId) {
  project(projectId)
  return byProject(collection, projectId)
}

/** Vérifie qu'une entité appartient bien au projet courant. */
export function scopedEntity(collection, id, projectId, label = 'Élément') {
  const row = mustFind(collection, id, label)
  if (row.projectId !== projectId) throw badRequest(`${label} hors du projet courant.`, 'wrong_project')
  return row
}

export function todayKey(date = new Date()) {
  const d = new Date(date)
  const offset = d.getTimezoneOffset()
  return new Date(d.getTime() - offset * 60_000).toISOString().slice(0, 10)
}

export function chapterWords(chapter) {
  return wordCount(chapter?.text ?? '')
}

export function sortedChapters(projectId) {
  return byProject('chapters', projectId)
    .slice()
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.createdAt.localeCompare(b.createdAt))
}

export function projectWords(projectId) {
  return byProject('chapters', projectId).reduce((sum, c) => sum + chapterWords(c), 0)
}

export function sessionsFor(projectId) {
  return byProject('sessions', projectId).slice().sort((a, b) => a.date.localeCompare(b.date))
}

export function dailySeries(projectId, days = 30) {
  const byDate = new Map()
  for (const session of sessionsFor(projectId)) {
    byDate.set(session.date, (byDate.get(session.date) ?? 0) + (session.words ?? 0))
  }
  const series = []
  const today = new Date()
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const key = todayKey(d)
    series.push({ date: key, words: byDate.get(key) ?? 0 })
  }
  return series
}

export function streak(projectId) {
  const byDate = new Map()
  for (const session of sessionsFor(projectId)) {
    byDate.set(session.date, (byDate.get(session.date) ?? 0) + (session.words ?? 0))
  }
  let count = 0
  const cursor = new Date()
  // La journée en cours compte si elle a déjà des mots, sinon on part d'hier.
  if (!byDate.get(todayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  for (;;) {
    const key = todayKey(cursor)
    if ((byDate.get(key) ?? 0) > 0) {
      count += 1
      cursor.setDate(cursor.getDate() - 1)
    } else {
      break
    }
  }
  return count
}

export function projectSummary(projectRow) {
  const chapters = byProject('chapters', projectRow.id)
  const words = chapters.reduce((sum, c) => sum + chapterWords(c), 0)
  const target = Math.max(1, projectRow.wordGoal || 1)
  const today = sessionsFor(projectRow.id)
    .filter((s) => s.date === todayKey())
    .reduce((sum, s) => sum + (s.words ?? 0), 0)
  return {
    ...projectRow,
    stats: {
      words,
      chapters: chapters.length,
      target: projectRow.wordGoal ?? 0,
      progress: Math.min(100, Math.round((words / target) * 100)),
      todayWords: today,
      dailyGoal: projectRow.dailyGoal ?? 0,
      dailyProgress: projectRow.dailyGoal
        ? Math.min(100, Math.round((today / projectRow.dailyGoal) * 100))
        : 0,
      streak: streak(projectRow.id),
    },
  }
}

/** Supprime un projet et toutes ses dépendances (aucune fuite de données). */
export function deleteProjectCascade(projectId) {
  const state = db()
  for (const name of COLLECTIONS) {
    if (name === 'projects') continue
    removeWhere(name, (row) => row.projectId === projectId)
  }
  const index = state.projects.findIndex((p) => p.id === projectId)
  if (index !== -1) state.projects.splice(index, 1)
  if (state.activeProjectId === projectId) {
    state.activeProjectId = state.projects[0]?.id ?? null
  }
  return index !== -1
}

export function sanitiseFilename(name, fallback = 'manuscrit') {
  const clean = String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60)
  return clean || fallback
}
