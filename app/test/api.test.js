import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')

const PORT = 5400 + Math.floor(Math.random() * 300)
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'storyteller-api-'))
const BASE = `http://127.0.0.1:${PORT}`

let server
let cookie = ''
let projectId = ''
let chapterId = ''
let characterId = ''
const created = {}

async function request(pathname, { method = 'GET', body, cookieValue = cookie, headers = {} } = {}) {
  const response = await fetch(BASE + pathname, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookieValue ? { Cookie: cookieValue } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const type = response.headers.get('content-type') ?? ''
  const data = type.includes('application/json') ? await response.json() : await response.text()
  return { status: response.status, data, headers: response.headers }
}

function grabCookie(headers) {
  const values = headers.getSetCookie?.() ?? []
  const session = values.find((value) => value.startsWith('st_session='))
  return session ? session.split(';')[0] : ''
}

before(async () => {
  server = spawn(process.execPath, ['server/main.js'], {
    cwd: appRoot,
    env: {
      ...process.env,
      STORYTELLER_DATA: DATA_DIR,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      NODE_ENV: 'test',
    },
    stdio: 'ignore',
  })

  const deadline = Date.now() + 20_000
  for (;;) {
    try {
      const response = await fetch(`${BASE}/api/health`)
      if (response.ok) break
    } catch {
      /* le serveur démarre */
    }
    if (Date.now() > deadline) throw new Error('Le serveur de test ne démarre pas.')
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
})

after(async () => {
  server?.kill('SIGTERM')
  await new Promise((resolve) => setTimeout(resolve, 350))
  fs.rmSync(DATA_DIR, { recursive: true, force: true })
})

test('santé publique et API métier protégée', async () => {
  const health = await request('/api/health')
  assert.equal(health.status, 200)
  assert.equal(health.data.status, 'ok')

  const projects = await request('/api/projects')
  assert.equal(projects.status, 401)
  assert.equal(projects.data.error.code, 'unauthorized')

  const status = await request('/api/auth/status')
  assert.equal(status.data.hasAccount, false)
})

test('première ouverture : création du compte et cookie HTTP-only signé', async () => {
  const setup = await request('/api/auth/setup', {
    method: 'POST',
    body: { username: 'ecrivain', password: 'plume-de-nuit-2026' },
  })
  assert.equal(setup.status, 201)
  assert.equal(setup.data.authenticated, true)
  const setCookie = setup.headers.getSetCookie().join(';')
  assert.match(setCookie, /HttpOnly/)
  assert.match(setCookie, /SameSite=Lax/)
  assert.match(setCookie, /Max-Age=43200/)
  cookie = grabCookie(setup.headers)
  assert.ok(cookie)

  const again = await request('/api/auth/setup', {
    method: 'POST',
    body: { username: 'autre', password: 'plume-de-nuit-2026' },
  })
  assert.equal(again.status, 409)

  const weak = await request('/api/auth/login', {
    method: 'POST',
    cookieValue: '',
    body: { username: 'ecrivain', password: 'court' },
  })
  assert.equal(weak.status, 401)
})

test('base vierge : projet de démonstration complet', async () => {
  const projects = await request('/api/projects')
  assert.equal(projects.status, 200)
  assert.equal(projects.data.length, 1)
  projectId = projects.data[0].id
  assert.equal(projects.data[0].demo, true)
  assert.ok(projects.data[0].stats.words > 0)

  const chapters = await request(`/api/projects/${projectId}/chapters`)
  assert.ok(chapters.data.length >= 3)
  chapterId = chapters.data[0].id

  const characters = await request(`/api/projects/${projectId}/characters`)
  assert.ok(characters.data.length >= 2)
  characterId = characters.data[0].id

  const grimoire = await request(`/api/projects/${projectId}/grimoire`)
  assert.ok(grimoire.data.length >= 3)
})

test('projets : création, modification, refus des champs invalides', async () => {
  const createdProject = await request('/api/projects', {
    method: 'POST',
    body: { title: 'Roman de test', genre: 'Polar', dailyGoal: 300, wordGoal: 1000 },
  })
  assert.equal(createdProject.status, 201)
  created.projectId = createdProject.data.id

  const updated = await request(`/api/projects/${created.projectId}`, {
    method: 'PUT',
    body: { tone: 'Sec', stage: 'structure' },
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.data.tone, 'Sec')
  assert.equal(updated.data.stage, 'structure')

  const invalid = await request(`/api/projects/${created.projectId}`, {
    method: 'PUT',
    body: { stage: 'nimporte-quoi' },
  })
  assert.equal(invalid.status, 400)

  const missing = await request('/api/projects/inconnu')
  assert.equal(missing.status, 404)

  const badId = await request('/api/chapters/..%2F..%2Fetc')
  assert.ok([400, 404].includes(badId.status))
})

test('chapitres : création, comptage des mots, réordonnancement', async () => {
  const first = await request(`/api/projects/${created.projectId}/chapters`, {
    method: 'POST',
    body: { title: 'Ouverture', summary: 'La scène d’exposition.' },
  })
  assert.equal(first.status, 201)
  const second = await request(`/api/projects/${created.projectId}/chapters`, {
    method: 'POST',
    body: { title: 'Deuxième', status: 'brouillon' },
  })
  assert.equal(second.status, 201)

  const text = 'Il ouvre la porte. Le vent entre. Personne ne répond.'
  const saved = await request(`/api/chapters/${first.data.id}`, { method: 'PUT', body: { text } })
  assert.equal(saved.status, 200)
  assert.equal(saved.data.words, 10)

  const reordered = await request(`/api/projects/${created.projectId}/chapters/reorder`, {
    method: 'POST',
    body: { ids: [second.data.id, first.data.id] },
  })
  assert.equal(reordered.status, 200)
  const list = await request(`/api/projects/${created.projectId}/chapters`)
  assert.equal(list.data[0].id, second.data.id)

  const project = await request(`/api/projects/${created.projectId}`)
  assert.equal(project.data.stats.words, 10)
})

test('sessions et objectifs : statistiques et cartes de déblocage', async () => {
  const session = await request(`/api/chapters/${chapterId}/session`, {
    method: 'POST',
    body: { words: 420, minutes: 25, sprint: true },
  })
  assert.equal(session.status, 201)
  assert.ok(Array.isArray(session.data.cards))
  assert.ok(session.data.cards.some((card) => card.key === 'premier-mot' && card.unlocked))

  const goals = await request(`/api/projects/${projectId}/goals`)
  assert.equal(goals.status, 200)
  assert.ok(goals.data.stats.todayWords >= 420)
  assert.equal(goals.data.series.length, 30)
  assert.ok(goals.data.cards.length >= 5)

  const emptySession = await request(`/api/chapters/${chapterId}/session`, { method: 'POST', body: {} })
  assert.equal(emptySession.status, 400)

  // Session saisie à la main, puis suppression de l'historique.
  const manual = await request(`/api/projects/${projectId}/sessions`, {
    method: 'POST',
    body: { date: '2026-01-02', words: 210, minutes: 15, sprint: true },
  })
  assert.equal(manual.status, 201)
  const goalsAfter = await request(`/api/projects/${projectId}/goals`)
  assert.ok(goalsAfter.data.sessions.some((row) => row.id === manual.data.session.id))
  const removed = await request(`/api/sessions/${manual.data.session.id}`, { method: 'DELETE' })
  assert.equal(removed.data.ok, true)

  const badDate = await request(`/api/projects/${projectId}/sessions`, {
    method: 'POST',
    body: { date: '02/01/2026', words: 10 },
  })
  assert.equal(badDate.status, 400)
})

test('bible : personnages, relations, lieux, grimoire, chronologie', async () => {
  const character = await request(`/api/projects/${projectId}/characters`, {
    method: 'POST',
    body: { name: 'Test Personnage', role: 'Protagoniste' },
  })
  assert.equal(character.status, 201)
  created.characterId = character.data.id

  const patched = await request(`/api/characters/${character.data.id}`, {
    method: 'PUT',
    body: { consciousDesire: 'Devenir libre', deepNeed: 'Être pardonné', flaw: 'Ment trop bien' },
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.data.flaw, 'Ment trop bien')

  const location = await request(`/api/projects/${projectId}/locations`, {
    method: 'POST',
    body: { name: 'Lieu de test', category: 'Atelier', position: { x: 30, y: 40 } },
  })
  assert.equal(location.status, 201)
  assert.equal(location.data.position.x, 30)

  const relation = await request(`/api/projects/${projectId}/relationships`, {
    method: 'POST',
    body: { fromId: character.data.id, toId: location.data.id, type: 'dette', intensity: 4 },
  })
  assert.equal(relation.status, 201)
  assert.equal(relation.data.fromKind, 'character')
  assert.equal(relation.data.toKind, 'location')

  const duplicate = await request(`/api/projects/${projectId}/relationships`, {
    method: 'POST',
    body: { fromId: character.data.id, toId: location.data.id, type: 'alliance' },
  })
  assert.equal(duplicate.status, 400)

  const selfLink = await request(`/api/projects/${projectId}/relationships`, {
    method: 'POST',
    body: { fromId: character.data.id, toId: character.data.id, type: 'alliance' },
  })
  assert.equal(selfLink.status, 400)

  const entry = await request(`/api/projects/${projectId}/grimoire`, {
    method: 'POST',
    body: { title: 'Règle de test', category: 'regle', tags: ['test', 'loi'], content: 'Interdit.' },
  })
  assert.equal(entry.status, 201)
  assert.deepEqual(entry.data.tags, ['test', 'loi'])

  const event = await request(`/api/projects/${projectId}/timeline`, {
    method: 'POST',
    body: { date: '1901-02-01', title: 'Événement test', kind: 'recit' },
  })
  assert.equal(event.status, 201)
  const timeline = await request(`/api/projects/${projectId}/timeline`)
  assert.ok(timeline.data.some((row) => row.id === event.data.id))
})

test('relecture : annotations liées au chapitre et diagnostic', async () => {
  const annotation = await request(`/api/projects/${projectId}/annotations`, {
    method: 'POST',
    body: { text: 'Vérifier le point de vue.', severity: 'alerte', category: 'coherence', chapterId },
  })
  assert.equal(annotation.status, 201)

  const review = await request(`/api/projects/${projectId}/review`)
  assert.equal(review.status, 200)
  assert.ok(review.data.annotations.total >= 1)
  assert.ok(review.data.chapters.length >= 1)

  const resolved = await request(`/api/annotations/${annotation.data.id}`, {
    method: 'PUT',
    body: { resolved: true },
  })
  assert.equal(resolved.data.resolved, true)
})

test('bêta-lecture : lecteurs, retours, statuts', async () => {
  const reader = await request(`/api/projects/${projectId}/readers`, {
    method: 'POST',
    body: { name: 'Camille', status: 'en-cours' },
  })
  assert.equal(reader.status, 201)

  const feedback = await request(`/api/projects/${projectId}/feedback`, {
    method: 'POST',
    body: { readerId: reader.data.id, text: 'Le début est lent.', kind: 'remarque' },
  })
  assert.equal(feedback.status, 201)

  const updated = await request(`/api/feedback/${feedback.data.id}`, {
    method: 'PUT',
    body: { status: 'traite' },
  })
  assert.equal(updated.data.status, 'traite')

  const readers = await request(`/api/projects/${projectId}/readers`)
  assert.equal(readers.data.find((row) => row.id === reader.data.id).feedbackCount, 1)
})

test('assistant : mode intégré par défaut, sans clé ni réseau', async () => {
  const settings = await request('/api/assistant/settings')
  assert.equal(settings.status, 200)
  assert.equal(settings.data.provider, 'integrated')
  assert.equal(settings.data.hasApiKey, false)
  assert.ok(settings.data.providers.some((provider) => provider.id === 'openrouter'))
  assert.ok(settings.data.providers.find((provider) => provider.id === 'openrouter').models.includes('openrouter/auto'))
  assert.equal(settings.data.apiKey, undefined)
  assert.equal(settings.data.apiKeyHint, '')

  const test = await request('/api/assistant/test', { method: 'POST', body: {} })
  assert.equal(test.status, 200)
  assert.equal(test.data.ok, true)
  assert.equal(test.data.local, true)

  const rewrite = await request('/api/assistant/rewrite', {
    method: 'POST',
    body: { text: 'Il y avait un peu de bruit, et soudain un cri.', style: 'sobre' },
  })
  assert.equal(rewrite.status, 200)
  assert.ok(rewrite.data.text.length > 0)

  const consistency = await request('/api/assistant/consistency', {
    method: 'POST',
    body: { text: 'Nora regarda la lanterne. La lanterne brillait vraiment. La lanterne tomba.', pov: 'Nora' },
  })
  assert.equal(consistency.status, 200)
  assert.ok(Array.isArray(consistency.data.issues))
  assert.ok(consistency.data.stats.words > 0)

  const extract = await request('/api/assistant/extract', {
    method: 'POST',
    body: { text: 'Nora entra dans la Halle des souffleurs. Élias Roux attendait.', projectId },
  })
  assert.equal(extract.status, 200)
  assert.ok(Array.isArray(extract.data.characters))

  const importResult = await request(`/api/projects/${projectId}/import-extraction`, {
    method: 'POST',
    body: { characters: [{ name: 'Nouveau venu' }], locations: [{ name: 'Nouveau lieu' }], lore: [], timeline: [] },
  })
  assert.equal(importResult.status, 201)
  assert.equal(importResult.data.counts.characters, 1)
  const again = await request(`/api/projects/${projectId}/import-extraction`, {
    method: 'POST',
    body: { characters: [{ name: 'Nouveau venu' }], locations: [], lore: [], timeline: [] },
  })
  assert.equal(again.data.counts.characters, 0)

  const brainstorm = await request('/api/assistant/brainstorm', { method: 'POST', body: { count: 2 } })
  assert.equal(brainstorm.status, 200)
  assert.equal(brainstorm.data.ideas.length, 2)

  const missingKey = await request('/api/assistant/rewrite', {
    method: 'POST',
    body: { text: 'Un passage quelconque.', style: 'sobre' },
  })
  const switchRemote = await request('/api/assistant/settings', {
    method: 'PUT',
    body: { provider: 'openai', model: 'gpt-4o-mini' },
  })
  assert.equal(switchRemote.data.hasApiKey, false)
  assert.equal(switchRemote.data.local, false)
  assert.equal(missingKey.status, 200)

  const noKeyCall = await request('/api/assistant/rewrite', {
    method: 'POST',
    body: { text: 'Un passage quelconque.', style: 'sobre' },
  })
  assert.equal(noKeyCall.status, 400)
  assert.equal(noKeyCall.data.error.code, 'missing_api_key')

  const back = await request('/api/assistant/settings', { method: 'PUT', body: { provider: 'integrated' } })
  assert.equal(back.data.local, true)
})

test('recherche locale et recherche web encadrée', async () => {
  const search = await request(`/api/projects/${projectId}/search?q=lanterne`)
  assert.equal(search.status, 200)
  assert.ok(search.data.total > 0)

  const empty = await request(`/api/projects/${projectId}/search?q=a`)
  assert.equal(empty.data.total, 0)

  const web = await request('/api/search/web?q=lanterne%20de%20verre&engine=wikipedia')
  assert.equal(web.status, 200)
  assert.ok(web.data.url.startsWith('https://fr.wikipedia.org/'))

  const google = await request('/api/search/web?q=test&engine=inconnu')
  assert.ok(google.data.url.startsWith('https://www.google.com/'))
})

test('exports : manuscrit TXT/Markdown, dossier, projet, sauvegarde', async () => {
  const txt = await request(`/api/projects/${projectId}/export/manuscript?format=txt`)
  assert.equal(txt.status, 200)
  assert.match(txt.headers.get('content-disposition'), /attachment/)
  assert.ok(String(txt.data).includes('LES LANTERNES DE VERRE'))

  const md = await request(`/api/projects/${projectId}/export/manuscript?format=md`)
  assert.ok(String(md.data).startsWith('# Les Lanternes'))

  const dossier = await request(`/api/projects/${projectId}/export/presentation`)
  assert.ok(String(dossier.data).includes('## Personnages'))

  const project = await request(`/api/projects/${projectId}/export/json`)
  assert.equal(project.data.app, 'storyteller-project')

  const badFormat = await request(`/api/projects/${projectId}/export/manuscript?format=pdf`)
  assert.equal(badFormat.status, 400)

  const backup = await request('/api/backup')
  assert.equal(backup.status, 200)
  const payload = typeof backup.data === 'string' ? JSON.parse(backup.data) : backup.data
  assert.equal(payload.app, 'storyteller')
  assert.ok(payload.state.projects.length >= 1)
  assert.equal(payload.state.settings.assistant.apiKey, '')

  const restore = await request('/api/backup/restore', { method: 'POST', body: payload })
  assert.equal(restore.status, 200)
  assert.ok(restore.data.projects >= 1)

  const invalid = await request('/api/backup/restore', { method: 'POST', body: { projects: 'non' } })
  assert.equal(invalid.status, 400)
})

test('sécurité : en-têtes, API inconnue, session fermée', async () => {
  const health = await request('/api/health')
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
  assert.match(health.headers.get('content-security-policy'), /default-src 'self'/)

  const unknown = await request('/api/inconnu')
  assert.equal(unknown.status, 404)
  assert.equal(unknown.data.error.code, 'not_found')

  const logout = await request('/api/auth/logout', { method: 'POST', body: {} })
  assert.equal(logout.status, 200)
  const after = await request('/api/projects', { cookieValue: '' })
  assert.equal(after.status, 401)

  const login = await request('/api/auth/login', {
    method: 'POST',
    cookieValue: '',
    body: { username: 'ecrivain', password: 'plume-de-nuit-2026' },
  })
  assert.equal(login.status, 200)
  assert.equal(login.data.authenticated, true)
  cookie = grabCookie(login.headers)
})

test('suppression d’un projet : tout le contenu suit', async () => {
  const project = await request('/api/projects', { method: 'POST', body: { title: 'Projet jetable' } })
  const id = project.data.id
  const chapter = await request(`/api/projects/${id}/chapters`, { method: 'POST', body: { title: 'Chapitre jetable' } })
  await request(`/api/projects/${id}/characters`, { method: 'POST', body: { name: 'Personnage jetable' } })
  await request(`/api/projects/${id}/annotations`, {
    method: 'POST',
    body: { text: 'Annotation jetable', chapterId: chapter.data.id },
  })

  const before = await request('/api/state/summary')
  const deleted = await request(`/api/projects/${id}`, { method: 'DELETE' })
  assert.equal(deleted.status, 200)
  const after = await request('/api/state/summary')
  assert.equal(after.data.projects, before.data.projects - 1)
  assert.ok(after.data.chapters < before.data.chapters)

  const gone = await request(`/api/projects/${id}`)
  assert.equal(gone.status, 404)
})
