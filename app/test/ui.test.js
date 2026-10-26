import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as esbuild from 'esbuild'
import { JSDOM } from 'jsdom'

/**
 * Test d'interface : le vrai composant React est monté dans jsdom, branché sur
 * un vrai serveur (données temporaires). Il vérifie les écrans, la navigation
 * et l'enregistrement automatique du chapitre.
 */

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const tmpDir = path.join(appRoot, 'test', '.tmp')
const bundlePath = path.join(tmpDir, 'app.bundle.mjs')
const entryPath = path.join(tmpDir, 'entry.jsx')

const PORT = 5800 + Math.floor(Math.random() * 300)
const BASE = `http://127.0.0.1:${PORT}`
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'storyteller-ui-'))

const realFetch = globalThis.fetch
let server
let dom
let root
let React
let act
let App
let cookie = ''
let projectId = ''
let chapterId = ''
const pageErrors = []

async function waitForServer() {
  const deadline = Date.now() + 20_000
  for (;;) {
    try {
      const response = await fetch(`${BASE}/api/health`)
      if (response.ok) return
    } catch {
      /* démarrage en cours */
    }
    if (Date.now() > deadline) throw new Error('Serveur de test injoignable.')
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
}

async function flush(ms = 250) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
}

/** Attend qu'un motif apparaisse (les effets React s'enchaînent en plusieurs passes). */
async function waitFor(match, { timeout = 8000, label = 'contenu attendu' } = {}) {
  const deadline = Date.now() + timeout
  let body = ''
  while (Date.now() < deadline) {
    await flush(250)
    body = text()
    const ok = typeof match === 'function' ? match(body) : match.test(body)
    if (ok) return body
  }
  assert.fail(`${label} introuvable. Texte affiché : ${body.slice(0, 400)}`)
}

function text() {
  return document.body.textContent ?? ''
}

function buttonByText(label) {
  const buttons = [...document.querySelectorAll('button')]
  return buttons.find((element) => (element.textContent ?? '').trim().includes(label))
}

async function click(label) {
  const button = buttonByText(label)
  assert.ok(button, `Bouton « ${label} » introuvable`)
  await act(async () => {
    button.click()
  })
  await flush(120)
}

before(async () => {
  fs.mkdirSync(tmpDir, { recursive: true })
  fs.writeFileSync(entryPath, "export { default } from '../../web/src/App.jsx'\n")

  await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    jsx: 'automatic',
    outfile: bundlePath,
    external: ['react', 'react-dom', 'react-dom/client', 'react-dom/test-utils', 'react/jsx-runtime'],
    define: { 'process.env.NODE_ENV': '"development"' },
    logLevel: 'silent',
  })

  server = spawn(process.execPath, ['server/main.js'], {
    cwd: appRoot,
    env: { ...process.env, STORYTELLER_DATA: DATA_DIR, PORT: String(PORT), HOST: '127.0.0.1', NODE_ENV: 'test' },
    stdio: 'ignore',
  })
  await waitForServer()

  const setup = await realFetch(`${BASE}/api/auth/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'ecrivain', password: 'plume-de-nuit-2026' }),
  })
  const sessionCookie = (setup.headers.getSetCookie?.() ?? []).find((value) => value.startsWith('st_session='))
  cookie = sessionCookie.split(';')[0]

  const projects = await (await realFetch(`${BASE}/api/projects`, { headers: { Cookie: cookie } })).json()
  projectId = projects[0].id
  const chapters = await (await realFetch(`${BASE}/api/projects/${projectId}/chapters`, { headers: { Cookie: cookie } })).json()
  chapterId = chapters[0].id

  dom = new JSDOM('<!doctype html><html lang="fr"><body><div id="root"></div></body></html>', {
    url: `${BASE}/`,
    pretendToBeVisual: true,
  })

  globalThis.window = dom.window
  globalThis.document = dom.window.document
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
  globalThis.HTMLElement = dom.window.HTMLElement
  globalThis.HTMLTextAreaElement = dom.window.HTMLTextAreaElement
  globalThis.Node = dom.window.Node
  globalThis.Event = dom.window.Event
  globalThis.CustomEvent = dom.window.CustomEvent
  globalThis.MouseEvent = dom.window.MouseEvent
  globalThis.getComputedStyle = dom.window.getComputedStyle
  globalThis.requestAnimationFrame = (callback) => setTimeout(() => callback(Date.now()), 0)
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
  globalThis.localStorage = dom.window.localStorage
  globalThis.IS_REACT_ACT_ENVIRONMENT = true

  dom.window.addEventListener('error', (event) => pageErrors.push(event.message))
  dom.window.console.error = (...args) => pageErrors.push(args.join(' '))

  globalThis.fetch = async (input, init = {}) => {
    const target = typeof input === 'string' && input.startsWith('/') ? `${BASE}${input}` : input
    return realFetch(target, {
      ...init,
      headers: { ...(init.headers ?? {}), Cookie: cookie },
    })
  }

  React = await import('react')
  act = React.act
  const { createRoot } = await import('react-dom/client')
  const mod = await import(pathToFileURL(bundlePath).href)
  App = mod.default
  const container = document.getElementById('root')
  root = createRoot(container)
})

after(async () => {
  try {
    await act(async () => {
      root?.unmount()
    })
  } catch {
    /* déjà démonté */
  }
  dom?.window.close()
  server?.kill('SIGTERM')
  await new Promise((resolve) => setTimeout(resolve, 300))
  fs.rmSync(DATA_DIR, { recursive: true, force: true })
  fs.rmSync(tmpDir, { recursive: true, force: true })
})

test('écran de connexion quand aucune session n’est présente', async () => {
  const saved = cookie
  cookie = ''
  await act(async () => {
    root.render(React.createElement(App))
  })
  await waitFor(/Reprendre l’écriture/, { label: 'écran de connexion' })
  assert.match(text(), /Session sécurisée/)
  cookie = saved
})

test('l’atelier s’ouvre sur le projet de démonstration', async () => {
  await act(async () => {
    root.unmount()
  })
  const { createRoot } = await import('react-dom/client')
  root = createRoot(document.getElementById('root'))
  await act(async () => {
    root.render(React.createElement(App))
  })
  await waitFor(/Les Lanternes de Verre/, { label: 'projet de démonstration' })
  await waitFor(/Tableau de bord/, { label: 'navigation' })
  await waitFor(/Manuscrit/, { label: 'tableau de bord' })
})

test('navigation : toutes les sections se montent sans erreur', async () => {
  const sections = [
    ['Structure', /Ordonnez les chapitres/],
    ['Premier jet', /Écrire sans se censurer/],
    ['Personnages', /Un personnage tient debout/],
    ['Lieux', /Une carte du monde/],
    ['Grimoire', /L’univers, les règles/],
    ['Chronologie', /DistinguEZ|Distinguez le passé/],
    ['Relecture', /Deux outils distincts/],
    ['Bêta-lecture', /Suivez qui lit quoi/],
    ['Objectifs', /L’objectif quotidien/],
    ['Aides', /Une boussole pour débutants/],
    ['Réglages', /Assistant IA/],
  ]
  for (const [label, pattern] of sections) {
    await click(label)
    await waitFor(pattern, { label: `section ${label}` })
  }
  const realErrors = pageErrors.filter(
    (message) => !/not wrapped in act|ReactDOMTestUtils|reactjs\.org\/link\/wrap-tests/.test(message)
  )
  assert.deepEqual(realErrors, [], `Erreurs console : ${realErrors.join(' | ')}`)
})

test('studio : saisie d’un chapitre et sauvegarde automatique', async () => {
  await click('Premier jet')
  await waitFor(() => document.querySelector('textarea.writing-area'), { label: 'éditeur de chapitre' })
  const textarea = document.querySelector('textarea.writing-area')

  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set
  await act(async () => {
    setter.call(textarea, 'Une phrase de test ajoutée depuis le studio.')
    textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  })
  await flush(500)
  assert.match(text(), /Une phrase de test ajoutée/)
  await flush(2200)

  const response = await realFetch(`${BASE}/api/chapters/${chapterId}`, { headers: { Cookie: cookie } })
  const chapter = await response.json()
  assert.match(chapter.text, /Une phrase de test ajoutée depuis le studio/)

  await click('Mode sans censure')
  assert.match(text(), /Mode sans censure : compteurs/)
  await click('Quitter le mode sans censure')
})

test('graphe de relations et cartes de déblocage présents', async () => {
  await click('Personnages')
  await waitFor(() => document.querySelector('svg.graph-svg'), { label: 'graphe SVG' })
  await click('Objectifs')
  await waitFor(() => document.querySelectorAll('.unlock-card').length >= 5, { label: 'cartes de déblocage' })
})

test('déconnexion : retour à l’écran de connexion', async () => {
  await click('Quitter')
  await waitFor(/Reprendre l’écriture|Première ouverture/, { label: 'écran de connexion après déconnexion' })
})
