import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { NAV_ITEMS, STAGES, labelOf } from '../lib/constants.js'
import { num } from '../lib/format.js'
import { Badge, Btn, Field, Input, Loading, Modal, useToast } from './ui.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Structure from './pages/Structure.jsx'
import Writing from './pages/Writing.jsx'
import Characters from './pages/Characters.jsx'
import Locations from './pages/Locations.jsx'
import Grimoire from './pages/Grimoire.jsx'
import Timeline from './pages/Timeline.jsx'
import Review from './pages/Review.jsx'
import Beta from './pages/Beta.jsx'
import Goals from './pages/Goals.jsx'
import Aides from './pages/Aides.jsx'
import Settings from './pages/Settings.jsx'
import SearchBar from './SearchBar.jsx'

const PAGES = {
  dashboard: Dashboard,
  structure: Structure,
  writing: Writing,
  characters: Characters,
  locations: Locations,
  grimoire: Grimoire,
  timeline: Timeline,
  review: Review,
  beta: Beta,
  goals: Goals,
  aides: Aides,
  settings: Settings,
}

function parseHash() {
  const match = window.location.hash.match(/^#\/p\/([A-Za-z0-9_-]+)\/([a-z-]+)(?:\/([A-Za-z0-9_-]+))?/)
  if (!match) return null
  return { projectId: match[1], tab: match[2], chapterId: match[3] ?? null }
}

export default function Workspace({ user, onLogout }) {
  const { notify } = useToast()
  const [projects, setProjects] = useState(null)
  const [projectId, setProjectId] = useState(null)
  const [project, setProject] = useState(null)
  const [tab, setTab] = useState('dashboard')
  const [focusChapterId, setFocusChapterId] = useState(null)
  const [assistant, setAssistant] = useState(null)
  const [newProjectOpen, setNewProjectOpen] = useState(false)
  const initialised = useRef(false)

  const loadProjects = useCallback(async () => {
    const rows = await api.get('/api/projects')
    setProjects(rows)
    return rows
  }, [])

  const loadProject = useCallback(async (id) => {
    if (!id) {
      setProject(null)
      return null
    }
    const row = await api.get(`/api/projects/${id}`)
    setProject(row)
    return row
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const rows = await loadProjects()
        if (!alive) return
        const hash = parseHash()
        const known = rows.some((row) => row.id === hash?.projectId)
        const selected = known ? hash.projectId : rows[0]?.id ?? null
        setProjectId(selected)
        if (hash?.tab && PAGES[hash.tab]) setTab(hash.tab)
        if (hash?.chapterId) setFocusChapterId(hash.chapterId)
      } catch (err) {
        notify(err.message, 'error')
      } finally {
        initialised.current = true
      }
    })()
    return () => {
      alive = false
    }
  }, [loadProjects, notify])

  useEffect(() => {
    if (!projectId) {
      setProject(null)
      return
    }
    loadProject(projectId).catch((err) => notify(err.message, 'error'))
  }, [projectId, loadProject, notify])

  useEffect(() => {
    api
      .get('/api/assistant/settings')
      .then(setAssistant)
      .catch(() => setAssistant(null))
  }, [])

  const navigate = useCallback(
    (nextTab, options = {}) => {
      if (!PAGES[nextTab]) return
      const targetProject = options.projectId ?? projectId
      setTab(nextTab)
      if (options.chapterId !== undefined) setFocusChapterId(options.chapterId)
      if (targetProject) {
        const suffix = nextTab === 'writing' && (options.chapterId ?? focusChapterId) ? `/${options.chapterId ?? focusChapterId}` : ''
        window.history.replaceState(null, '', `#/p/${targetProject}/${nextTab}${suffix}`)
      }
      document.querySelector('.main')?.scrollTo?.({ top: 0 })
      window.scrollTo({ top: 0 })
    },
    [projectId, focusChapterId]
  )

  const selectProject = useCallback(
    async (id) => {
      setProjectId(id)
      setTab('dashboard')
      setFocusChapterId(null)
      window.history.replaceState(null, '', `#/p/${id}/dashboard`)
      try {
        await loadProject(id)
      } catch (err) {
        notify(err.message, 'error')
      }
    },
    [loadProject, notify]
  )

  const refreshProject = useCallback(async () => {
    if (!projectId) return
    try {
      await loadProject(projectId)
      await loadProjects()
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [projectId, loadProject, loadProjects, notify])

  const createProject = async (payload) => {
    const created = await api.post('/api/projects', payload)
    await loadProjects()
    setNewProjectOpen(false)
    await selectProject(created.id)
    notify('Nouveau roman créé. Bonne écriture.', 'ok')
  }

  const handleProjectDeleted = useCallback(async () => {
    try {
      const rows = await loadProjects()
      const next = rows[0]?.id ?? null
      setProjectId(next)
      setProject(null)
      if (next) await selectProject(next)
    } catch (err) {
      notify(err.message, 'error')
    }
  }, [loadProjects, selectProject, notify])

  const Page = PAGES[tab] ?? Dashboard
  const navItems = useMemo(() => NAV_ITEMS, [])

  if (!projects) {
    return (
      <div className="auth-screen">
        <Loading label="Chargement des projets…" />
      </div>
    )
  }

  if (!projects.length) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand">
            <span className="auth-mark">S</span>
            <span>
              <small>Atelier privé</small>
              <strong>StoryTeller</strong>
            </span>
          </div>
          <h1>Aucun projet</h1>
          <p className="auth-lead">
            Cet atelier ne contient aucun roman. Créez un projet, ou restaurez une sauvegarde depuis les réglages
            d’un autre poste.
          </p>
          <Btn onClick={() => setNewProjectOpen(true)} block>
            Créer un premier roman
          </Btn>
          <div className="auth-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
              Se déconnecter
            </button>
          </div>
        </div>
        <NewProjectDialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)} onCreate={createProject} />
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="auth-mark">S</span>
          <span>
            <small>Atelier privé</small>
            <strong>StoryTeller</strong>
          </span>
        </div>

        <div className="project-switch">
          <span>Roman en cours</span>
          <select value={projectId ?? ''} onChange={(event) => selectProject(event.target.value)} aria-label="Choisir un roman">
            {projects.map((row) => (
              <option key={row.id} value={row.id}>
                {row.title}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewProjectOpen(true)}>
            + Nouveau roman
          </button>
        </div>

        <nav className="nav" aria-label="Sections de l’atelier">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item${tab === item.id ? ' active' : ''}`}
              onClick={() => navigate(item.id)}
            >
              <span className="glyph" aria-hidden="true">
                {item.glyph}
              </span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          {assistant && (
            <span className="row-tight">
              <span className={`severity-dot ${assistant.local ? 'severity-info' : 'severity-warn'}`} />
              <span className="small truncate">{assistant.local ? 'Assistant local' : assistant.provider}</span>
            </span>
          )}
          <div className="sidebar-user">
            <strong>{user?.username}</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
              Quitter
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            <h1>{project?.title ?? 'StoryTeller'}</h1>
            <span>
              {project
                ? `${labelOf(STAGES, project.stage)} · ${num(project.stats?.words ?? 0)} mots${project.genre ? ` · ${project.genre}` : ''}`
                : 'Atelier d’écriture'}
            </span>
          </div>
          <div className="topbar-spacer" />
          <SearchBar projectId={projectId} onNavigate={navigate} notify={notify} />
          {project?.demo && <Badge tone="info">Projet démo</Badge>}
        </header>

        <main className="content">
          <Page
            project={project}
            projectId={projectId}
            notify={notify}
            navigate={navigate}
            focusChapterId={focusChapterId}
            refreshProject={refreshProject}
            onProjectDeleted={handleProjectDeleted}
            assistant={assistant}
            setAssistant={setAssistant}
          />
        </main>
      </div>

      <NewProjectDialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)} onCreate={createProject} />
    </div>
  )
}

function NewProjectDialog({ open, onClose, onCreate }) {
  const [form, setForm] = useState({ title: '', genre: '', tone: '', wordGoal: 80000, dailyGoal: 500 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setForm({ title: '', genre: '', tone: '', wordGoal: 80000, dailyGoal: 500 })
      setError('')
    }
  }, [open])

  if (!open) return null

  const submit = async () => {
    if (!form.title.trim()) {
      setError('Le titre est obligatoire.')
      return
    }
    setBusy(true)
    try {
      await onCreate({ ...form, title: form.title.trim(), wordGoal: Number(form.wordGoal), dailyGoal: Number(form.dailyGoal) })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Nouveau roman" onClose={onClose}>
      <div className="stack">
        <Field label="Titre">
          <Input
            autoFocus
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            placeholder="Les Lanternes de Verre"
            maxLength={160}
          />
        </Field>
        <div className="form-grid">
          <Field label="Genre">
            <Input value={form.genre} onChange={(event) => setForm({ ...form, genre: event.target.value })} placeholder="Fantasy urbaine" />
          </Field>
          <Field label="Tonalité">
            <Input value={form.tone} onChange={(event) => setForm({ ...form, tone: event.target.value })} placeholder="Mélancolique" />
          </Field>
          <Field label="Objectif de mots">
            <Input
              type="number"
              min="0"
              max="5000000"
              value={form.wordGoal}
              onChange={(event) => setForm({ ...form, wordGoal: event.target.value })}
            />
          </Field>
          <Field label="Objectif quotidien">
            <Input
              type="number"
              min="0"
              max="20000"
              value={form.dailyGoal}
              onChange={(event) => setForm({ ...form, dailyGoal: event.target.value })}
            />
          </Field>
        </div>
        {error && <p className="badge badge-danger">{error}</p>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Btn variant="subtle" onClick={onClose} disabled={busy}>
            Annuler
          </Btn>
          <Btn onClick={submit} disabled={busy}>
            {busy ? 'Création…' : 'Créer le roman'}
          </Btn>
        </div>
      </div>
    </Modal>
  )
}
