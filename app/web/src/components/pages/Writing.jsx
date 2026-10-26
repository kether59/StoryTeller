import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { CHAPTER_STATUS, REWRITE_STYLES, labelOf } from '../../lib/constants.js'
import { clamp, num, minutesLabel, words } from '../../lib/format.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Progress, Select, useToast } from '../ui.jsx'

const SPRINT_CHOICES = [5, 10, 15, 25]
const AUTOSAVE_MS = 1500

export default function Writing({ projectId, navigate, focusChapterId, refreshProject, assistant }) {
  const { notify } = useToast()
  const chaptersApi = useApi(`/api/projects/${projectId}/chapters`, { deps: [projectId] })
  const chapters = useMemo(() => chaptersApi.data ?? [], [chaptersApi.data])
  // Le setter d'état est stable : indispensable pour que la sauvegarde
  // automatique ne soit pas reprogrammée à chaque rendu (minuteur de sprint).
  const setChapters = chaptersApi.setData

  const [currentId, setCurrentId] = useState(focusChapterId ?? null)
  const [draft, setDraft] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)
  const [selection, setSelection] = useState('')
  const [zen, setZen] = useState(() => localStorage.getItem('storyteller.zen') === '1')

  const [sprintMinutes, setSprintMinutes] = useState(15)
  const [secondsLeft, setSecondsLeft] = useState(15 * 60)
  const [sprintRunning, setSprintRunning] = useState(false)
  const sprintRef = useRef({ startWords: 0, startTime: null, minutes: 15 })
  const sessionRef = useRef({ startWords: 0, startTime: Date.now(), label: 'à l’instant' })

  const textareaRef = useRef(null)
  const loadedChapterRef = useRef(null)
  const selectionRef = useRef({ start: 0, end: 0 })
  const draftRef = useRef(null)
  draftRef.current = draft
  const saveTimer = useRef(null)
  const [clockTick, setClockTick] = useState(0)

  const current = useMemo(() => chapters.find((c) => c.id === currentId) ?? null, [chapters, currentId])

  // Durée de session recalculée au fil du temps et au changement de chapitre.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sessionMinutes = useMemo(
    () => Math.max(1, Math.round((Date.now() - sessionRef.current.startTime) / 60000)),
    [clockTick, currentId]
  )

  useEffect(() => {
    if (!chapters.length) {
      setCurrentId(null)
      return
    }
    if (!chapters.some((c) => c.id === currentId)) {
      setCurrentId(chapters.some((c) => c.id === focusChapterId) ? focusChapterId : chapters[0].id)
    }
  }, [chapters, currentId, focusChapterId])

  useEffect(() => {
    if (!current) {
      setDraft(null)
      loadedChapterRef.current = null
      return
    }
    // Ne réinitialise que lors d'un vrai changement de chapitre : une
    // sauvegarde automatique ne doit pas remettre le compteur de session à zéro.
    if (loadedChapterRef.current === current.id) return
    loadedChapterRef.current = current.id
    setDraft({
      title: current.title,
      text: current.text ?? '',
      status: current.status,
      pov: current.pov ?? '',
      location: current.location ?? '',
      summary: current.summary ?? '',
    })
    setDirty(false)
    setSelection('')
    setLastSaved(current.updatedAt ?? null)
    sessionRef.current = { startWords: words(current.text), startTime: Date.now(), label: 'à l’instant' }
  }, [current])

  const save = useCallback(
    async ({ silent = true } = {}) => {
      const latest = draftRef.current
      if (!latest || !currentId) return null
      setSaving(true)
      try {
        const updated = await api.put(`/api/chapters/${currentId}`, {
          title: latest.title || 'Chapitre sans titre',
          text: latest.text,
          status: latest.status,
          pov: latest.pov,
          location: latest.location,
          summary: latest.summary,
        })
        setDirty(false)
        setLastSaved(updated.updatedAt)
        if (!silent) notify('Chapitre enregistré.', 'ok')
        setChapters((rows) => (rows ?? []).map((row) => (row.id === updated.id ? { ...row, ...updated } : row)))
        refreshProject?.()
        return updated
      } catch (err) {
        notify(err.message, 'error')
        return null
      } finally {
        setSaving(false)
      }
    },
    [currentId, notify, refreshProject, setChapters]
  )

  // Sauvegarde automatique différée après la dernière frappe.
  useEffect(() => {
    if (!dirty) return undefined
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => save(), AUTOSAVE_MS)
    return () => saveTimer.current && clearTimeout(saveTimer.current)
  }, [draft, dirty, save])

  // Filet de sécurité : sauvegarde toutes les 20 s si des changements traînent.
  useEffect(() => {
    const interval = setInterval(() => {
      if (dirty) save()
    }, 20_000)
    return () => clearInterval(interval)
  }, [dirty, save])

  // Rafraîchit l'affichage du temps de session (pas de minuteur par seconde).
  useEffect(() => {
    const interval = setInterval(() => setClockTick((value) => value + 1), 15_000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const handler = (event) => {
      if (!dirty) return undefined
      event.preventDefault()
      event.returnValue = ''
      return ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  useEffect(() => {
    if (!sprintRunning) return undefined
    const interval = setInterval(() => {
      setSecondsLeft((value) => Math.max(0, value - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [sprintRunning])

  // Fin de sprint : déclenchée par l'état, jamais dans un setState.
  useEffect(() => {
    if (!sprintRunning || secondsLeft > 0) return
    setSprintRunning(false)
    void finishSprint(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, sprintRunning])

  const update = (patch) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev))
    setDirty(true)
  }

  const recordSession = async ({ sprint = false, minutes, chapterWords } = {}) => {
    if (!currentId) return
    const elapsed = minutes ?? Math.max(1, Math.round((Date.now() - sessionRef.current.startTime) / 60000))
    const delta = Math.max(0, (chapterWords ?? words(draftRef.current?.text)) - sessionRef.current.startWords)
    if (!delta && !sprint) {
      notify('Aucun mot nouveau depuis l’ouverture du chapitre.', 'warn')
      return
    }
    try {
      const result = await api.post(`/api/chapters/${currentId}/session`, {
        words: delta,
        minutes: elapsed,
        sprint,
      })
      sessionRef.current = { startWords: words(draftRef.current?.text), startTime: Date.now(), label: 'à l’instant' }
      notify(`Session enregistrée : ${num(delta)} mots en ${minutesLabel(elapsed)}.`, 'ok')
      for (const card of result.fresh ?? []) notify(`Carte débloquée : ${card.label}`, 'ok')
      refreshProject?.()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const finishSprint = async (auto = false) => {
    const minutes = auto ? sprintRef.current.minutes : Math.max(1, Math.round((Date.now() - sprintRef.current.startTime) / 60000))
    const delta = Math.max(0, words(draftRef.current?.text) - sprintRef.current.startWords)
    if (auto) notify(`Sprint terminé : ${num(delta)} mots en ${minutes} min.`, 'ok')
    if (!delta) return
    try {
      const result = await api.post(`/api/chapters/${currentId}/session`, { words: delta, minutes, sprint: true })
      for (const card of result.fresh ?? []) notify(`Carte débloquée : ${card.label}`, 'ok')
      refreshProject?.()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const startSprint = () => {
    sprintRef.current = { startWords: words(draftRef.current?.text), startTime: Date.now(), minutes: sprintMinutes }
    setSecondsLeft(sprintMinutes * 60)
    setSprintRunning(true)
    notify(`Sprint de ${sprintMinutes} minutes lancé.`, 'info')
  }

  const toggleZen = () => {
    const next = !zen
    setZen(next)
    localStorage.setItem('storyteller.zen', next ? '1' : '0')
  }

  const captureSelection = () => {
    const element = textareaRef.current
    if (!element) return
    selectionRef.current = { start: element.selectionStart, end: element.selectionEnd }
    setSelection(element.value.slice(element.selectionStart, element.selectionEnd))
  }

  const insertText = (next) => {
    const element = textareaRef.current
    const text = draftRef.current?.text ?? ''
    const { start, end } = selectionRef.current
    const hasSelection = end > start
    const from = hasSelection ? start : element?.selectionStart ?? text.length
    const to = hasSelection ? end : element?.selectionEnd ?? text.length
    const composed = `${text.slice(0, from)}${next}${text.slice(to)}`
    update({ text: composed })
    requestAnimationFrame(() => {
      element?.focus()
      const caret = from + next.length
      element?.setSelectionRange(caret, caret)
      selectionRef.current = { start: caret, end: caret }
      setSelection('')
    })
  }

  const replaceAll = (next) => {
    update({ text: next })
    setSelection('')
  }

  if (chaptersApi.loading) return <Loading label="Ouverture du studio…" />

  if (!chapters.length) {
    return (
      <>
        <div className="page-intro">
          <h2>Premier jet</h2>
          <p>Le studio s’ouvre sur un chapitre. Commencez par en créer un dans la structure.</p>
        </div>
        <Panel>
          <Empty
            title="Aucun chapitre à écrire"
            hint="Créez un chapitre, puis revenez ici : éditeur, sprint, compteur, relecture et extraction."
            action={<Btn onClick={() => navigate('structure')}>Aller à la structure</Btn>}
          />
        </Panel>
      </>
    )
  }

  const wordCount = words(draft?.text)
  const chapterGoal = current?.wordGoal ?? 0
  const sprintClock = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`

  return (
    <>
      <div className="page-intro">
        <h2>Premier jet</h2>
        <p>
          Écrire sans se censurer. Le texte est sauvegardé automatiquement dans l’atelier ; le sprint sert à tenir le
          rythme, pas à produire une performance.
        </p>
      </div>

      <div className="editor-layout">
        <Panel title="Chapitres" className="chapter-pane" subtitle={`${chapters.length} au total`} flush>
          <div className="list" style={{ padding: 10 }}>
            {chapters.map((chapter, index) => (
              <div key={chapter.id} className={`list-item${chapter.id === currentId ? ' active' : ''}`}>
                <button
                  type="button"
                  className="list-open"
                  onClick={() => {
                    if (dirty) save()
                    setCurrentId(chapter.id)
                  }}
                >
                  <strong>
                    <span className="index-num">{String(index + 1).padStart(2, '0')}</span>
                    {chapter.title}
                  </strong>
                  {!zen && (
                    <small>
                      {num(chapter.words ?? 0)} mots · {labelOf(CHAPTER_STATUS, chapter.status)}
                    </small>
                  )}
                </button>
                <span className={`severity-dot severity-${chapter.status === 'termine' ? 'info' : chapter.status === 'relu' ? 'warn' : 'danger'}`} />
              </div>
            ))}
          </div>
        </Panel>

        <div className="editor-main">
          {draft && (
            <>
              <Panel
                title={draft.title || 'Chapitre sans titre'}
                subtitle={current ? `${labelOf(CHAPTER_STATUS, current.status)} · ${current.pov || 'point de vue libre'}` : ''}
                actions={
                  <div className="row-tight">
                    <Btn size="sm" variant="subtle" onClick={toggleZen}>
                      {zen ? 'Quitter le mode sans censure' : 'Mode sans censure'}
                    </Btn>
                    <Btn size="sm" onClick={() => save({ silent: false })} disabled={saving}>
                      {saving ? 'Sauvegarde…' : 'Sauvegarder'}
                    </Btn>
                  </div>
                }
              >
                <div className="stack">
                  {zen && (
                    <div className="zen-banner">
                      <span>
                        Mode sans censure : compteurs, objectifs et analyses sont masqués. Écrivez la scène, vous
                        relirez plus tard.
                      </span>
                      <Btn size="sm" variant="ghost" onClick={toggleZen}>
                        Désactiver
                      </Btn>
                    </div>
                  )}

                  <div className="editor-meta">
                    <Field label="Titre">
                      <Input value={draft.title} maxLength={200} onChange={(event) => update({ title: event.target.value })} />
                    </Field>
                    <Field label="Statut">
                      <Select options={CHAPTER_STATUS} value={draft.status} onChange={(event) => update({ status: event.target.value })} />
                    </Field>
                    <Field label="Point de vue">
                      <Input value={draft.pov} maxLength={120} onChange={(event) => update({ pov: event.target.value })} />
                    </Field>
                    <Field label="Lieu">
                      <Input value={draft.location} maxLength={120} onChange={(event) => update({ location: event.target.value })} />
                    </Field>
                  </div>

                  <textarea
                    ref={textareaRef}
                    className={`writing-area${zen ? ' zen' : ''}`}
                    value={draft.text}
                    onChange={(event) => update({ text: event.target.value })}
                    onSelect={captureSelection}
                    onKeyUp={captureSelection}
                    onMouseUp={captureSelection}
                    placeholder="La première phrase n’a pas besoin d’être bonne. Elle a besoin d’exister."
                    spellCheck
                    lang="fr"
                    aria-label="Texte du chapitre"
                  />

                  <div className="editor-status">
                    {!zen && (
                      <>
                        <span>
                          <strong>{num(wordCount)}</strong> mots
                          {chapterGoal ? ` / ${num(chapterGoal)}` : ''}
                        </span>
                        {chapterGoal ? (
                          <span style={{ width: 140 }}>
                            <Progress value={clamp((wordCount / chapterGoal) * 100, 0, 100)} />
                          </span>
                        ) : null}
                        <span>·</span>
                      </>
                    )}
                    <span className={dirty ? 'dirty-flag' : 'saved-flag'}>
                      {saving ? 'Sauvegarde…' : dirty ? 'Modifications non enregistrées' : 'À jour dans l’atelier'}
                    </span>
                    <span>·</span>
                    <span>
                      {lastSaved
                        ? `dernière sauvegarde ${new Date(lastSaved).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                        : 'jamais sauvegardé'}
                    </span>
                  </div>
                </div>
              </Panel>

              {!zen && (
                <Panel title="Sprint et session" subtitle="Un minuteur, un compteur, rien d’autre">
                  <div className="stack">
                    <div className="sprint">
                      <span className="sprint-clock">{sprintClock}</span>
                      {SPRINT_CHOICES.map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          className={`chip${sprintMinutes === minutes ? ' active' : ''}`}
                          onClick={() => {
                            setSprintMinutes(minutes)
                            if (!sprintRunning) setSecondsLeft(minutes * 60)
                          }}
                          disabled={sprintRunning}
                        >
                          {minutes} min
                        </button>
                      ))}
                      {sprintRunning ? (
                        <Btn size="sm" variant="danger" onClick={() => finishSprint(false)}>
                          Terminer le sprint
                        </Btn>
                      ) : (
                        <Btn size="sm" onClick={startSprint}>
                          Lancer le sprint
                        </Btn>
                      )}
                      <span className="small muted">Session ouverte depuis {minutesLabel(sessionMinutes)}</span>
                      <Btn size="sm" variant="subtle" onClick={() => recordSession({ sprint: false })}>
                        Enregistrer la session
                      </Btn>
                    </div>
                    <p className="small muted">
                      Une session enregistrée alimente l’objectif quotidien, l’historique et les cartes de déblocage.
                    </p>
                  </div>
                </Panel>
              )}

              <Panel
                title="Assistant d’écriture"
                subtitle={
                  assistant
                    ? `${assistant.providers.find((p) => p.id === assistant.provider)?.label ?? assistant.provider}${
                        assistant.local ? ' · local' : ' · distant'
                      }`
                    : 'Configuration indisponible'
                }
                actions={
                  <Btn size="sm" variant="ghost" onClick={() => navigate('settings')}>
                    Réglages
                  </Btn>
                }
              >
                <div className="stack">
                  {assistant && !assistant.local && (
                    <p className="assistant-note remote">
                      Le fournisseur actif est distant : le passage envoyé à l’assistant quitte cette machine. Pour
                      travailler hors ligne, choisissez un modèle local (Ollama, LM Studio) ou le moteur intégré.
                    </p>
                  )}
                  <RewriteTool draft={draft} notify={notify} selection={selection} insertText={insertText} replaceAll={replaceAll} />
                  <hr className="hairline" />
                  <ConsistencyTool draft={draft} notify={notify} />
                  <hr className="hairline" />
                  <ExtractionTool draft={draft} notify={notify} projectId={projectId} />
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  )
}

/* ── Reformulation ───────────────────────────────────────────── */

function RewriteTool({ draft, notify, selection, insertText, replaceAll }) {
  const [style, setStyle] = useState('sobre')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const paragraphs = String(draft.text ?? '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
  const lastParagraph = paragraphs[paragraphs.length - 1] ?? ''
  const target = selection.trim() || lastParagraph

  const run = async () => {
    if (!target) {
      notify('Écrivez ou sélectionnez d’abord un passage.', 'warn')
      return
    }
    setBusy(true)
    setResult(null)
    try {
      const data = await api.post('/api/assistant/rewrite', {
        text: target.slice(0, 20000),
        style,
        context: draft.title,
      })
      setResult(data)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="spread">
        <strong className="small">Reformuler un passage</strong>
        <div className="row-tight">
          <Select
            options={REWRITE_STYLES}
            value={style}
            onChange={(event) => setStyle(event.target.value)}
            style={{ width: 200 }}
            aria-label="Style de reformulation"
          />
          <Btn size="sm" variant="subtle" onClick={run} disabled={busy}>
            {busy ? 'Reformulation…' : 'Proposer une version'}
          </Btn>
        </div>
      </div>
      <p className="small muted">
        {selection.trim()
          ? `Passage sélectionné : ${selection.trim().length} caractères.`
          : lastParagraph
            ? 'Aucune sélection : le dernier paragraphe sera utilisé.'
            : 'Le chapitre est vide.'}
      </p>
      {result && (
        <div className="stack">
          <div className="assistant-note prewrap quote">{result.text}</div>
          {result.notes?.length ? (
            <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
          <div className="row-tight">
            <Btn size="sm" onClick={() => insertText(result.text)}>
              Remplacer le passage
            </Btn>
            <Btn size="sm" variant="subtle" onClick={() => replaceAll(result.text)}>
              Remplacer tout le chapitre
            </Btn>
            <Btn
              size="sm"
              variant="ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(result.text)
                  notify('Proposition copiée.', 'ok')
                } catch {
                  notify('Copie refusée par le navigateur.', 'warn')
                }
              }}
            >
              Copier
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setResult(null)}>
              Fermer
            </Btn>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Cohérence ───────────────────────────────────────────────── */

function ConsistencyTool({ draft, notify }) {
  const [busy, setBusy] = useState(false)
  const [analysis, setAnalysis] = useState(null)

  const run = async () => {
    setBusy(true)
    try {
      const data = await api.post('/api/assistant/consistency', {
        text: draft.text ?? '',
        pov: draft.pov ?? '',
      })
      setAnalysis(data)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const tone = (severity) => (severity === 'alerte' ? 'danger' : severity === 'note' ? 'warn' : 'info')

  return (
    <div className="stack">
      <div className="spread">
        <strong className="small">Aide à la cohérence</strong>
        <Btn size="sm" variant="subtle" onClick={run} disabled={busy || !(draft.text ?? '').trim()}>
          {busy ? 'Analyse…' : 'Analyser ce chapitre'}
        </Btn>
      </div>
      {!analysis && <p className="small muted">Répétitions, rythme, point de vue, typographie des dialogues.</p>}
      {analysis && (
        <div className="stack">
          <div className="spread">
            <div className="score-ring">
              <strong>{analysis.score}</strong>
              <span>/ 100</span>
            </div>
            <div className="row-tight small muted">
              <span>{num(analysis.stats?.words ?? 0)} mots</span>
              <span>·</span>
              <span>{analysis.stats?.sentences ?? 0} phrases</span>
              <span>·</span>
              <span>moy. {analysis.stats?.avgSentence ?? 0} mots</span>
              {analysis.provider && <Badge tone={analysis.fallback ? 'warn' : 'muted'}>{analysis.provider}{analysis.fallback ? ' · local' : ''}</Badge>}
            </div>
          </div>
          {analysis.issues?.length ? (
            <div>
              {analysis.issues.map((issue, index) => (
                <div className="issue" key={`${issue.category}-${index}`}>
                  <span className={`severity-dot severity-${issue.severity === 'alerte' ? 'danger' : issue.severity === 'note' ? 'warn' : 'info'}`} />
                  <div className="issue-body">
                    <strong>{issue.category}</strong>
                    <p>{issue.message}</p>
                    {issue.excerpt && <blockquote>{issue.excerpt}</blockquote>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">Rien de bloquant détecté sur ce passage.</p>
          )}
          {analysis.error && <p className="small muted">Analyse locale utilisée : {analysis.error}</p>}
        </div>
      )}
    </div>
  )
}

/* ── Extraction ─────────────────────────────────────────────── */

const GROUPS = [
  { key: 'characters', label: 'Personnages' },
  { key: 'locations', label: 'Lieux' },
  { key: 'lore', label: 'Fiches de grimoire' },
  { key: 'timeline', label: 'Événements' },
]

function ExtractionTool({ draft, notify, projectId }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [selected, setSelected] = useState({})
  const [importing, setImporting] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      const data = await api.post('/api/assistant/extract', { text: draft.text ?? '', projectId })
      setResult(data)
      const defaults = {}
      for (const group of GROUPS) {
        defaults[group.key] = {}
        for (const [index, item] of (data[group.key] ?? []).entries()) {
          const known = item.known === true
          defaults[group.key][index] = !known
        }
      }
      setSelected(defaults)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const toggle = (group, index) => {
    setSelected((prev) => ({ ...prev, [group]: { ...prev[group], [index]: !prev[group]?.[index] } }))
  }

  const importSelection = async () => {
    if (!result) return
    const payload = {}
    for (const group of GROUPS) {
      payload[group.key] = (result[group.key] ?? []).filter((_, index) => selected[group.key]?.[index])
    }
    setImporting(true)
    try {
      const data = await api.post(`/api/projects/${projectId}/import-extraction`, payload)
      const summary = Object.entries(data.counts)
        .filter(([, count]) => count > 0)
        .map(([key, count]) => `${count} ${key}`)
        .join(', ')
      notify(summary ? `Importé : ${summary}.` : 'Aucun nouvel élément à importer.', summary ? 'ok' : 'warn')
      setResult(null)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setImporting(false)
    }
  }

  const itemLabel = (group, item) =>
    group === 'timeline' ? `${item.when ?? ''} — ${item.event}` : group === 'lore' ? item.title : item.name

  return (
    <div className="stack">
      <div className="spread">
        <strong className="small">Extraire des éléments du chapitre</strong>
        <Btn size="sm" variant="subtle" onClick={run} disabled={busy || !(draft.text ?? '').trim()}>
          {busy ? 'Extraction…' : 'Explorer le chapitre'}
        </Btn>
      </div>
      {!result && (
        <p className="small muted">
          Repère les personnages, lieux, règles et événements cités, puis propose de les ajouter aux fiches du projet.
        </p>
      )}
      {result && (
        <div className="stack">
          {GROUPS.map((group) => {
            const items = result[group.key] ?? []
            if (!items.length) return null
            return (
              <div key={group.key}>
                <p className="field-label" style={{ marginBottom: 4 }}>
                  {group.label}
                </p>
                <div className="stack" style={{ gap: 4 }}>
                  {items.slice(0, 12).map((item, index) => (
                    <label key={`${group.key}-${index}`} className="check-item" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selected[group.key]?.[index])}
                        onChange={() => toggle(group.key, index)}
                      />
                      <span>
                        {itemLabel(group.key, item)}
                        {item.known ? <span className="small muted"> · déjà dans le projet</span> : null}
                        {item.note ? <span className="small muted"> · {item.note}</span> : null}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
          <div className="row-tight">
            <Btn size="sm" onClick={importSelection} disabled={importing}>
              {importing ? 'Import…' : 'Ajouter les éléments cochés'}
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setResult(null)}>
              Fermer
            </Btn>
            {result.fallback && <span className="small muted">Extraction locale (le fournisseur IA n’a pas répondu).</span>}
          </div>
        </div>
      )}
    </div>
  )
}
