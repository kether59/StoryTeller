import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { ANNOTATION_CATEGORIES, SEVERITIES, labelOf, toneOf } from '../../lib/constants.js'
import { num } from '../../lib/format.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Progress, Select, Stat, TextArea, useToast } from '../ui.jsx'

export default function Review({ projectId, navigate }) {
  const { notify } = useToast()
  const reviewApi = useApi(projectId ? `/api/projects/${projectId}/review` : null, { deps: [projectId] })
  const annotationsApi = useApi(projectId ? `/api/projects/${projectId}/annotations` : null, { deps: [projectId] })
  const chaptersApi = useApi(projectId ? `/api/projects/${projectId}/chapters` : null, { deps: [projectId] })

  const annotations = useMemo(() => annotationsApi.data ?? [], [annotationsApi.data])
  const chapters = useMemo(() => chaptersApi.data ?? [], [chaptersApi.data])
  const review = reviewApi.data

  const [filter, setFilter] = useState('open')
  const [severity, setSeverity] = useState('')
  const [form, setForm] = useState({ severity: 'note', category: 'coherence', chapterId: '', text: '' })
  const [busy, setBusy] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [aiChapter, setAiChapter] = useState(null)

  const filtered = useMemo(() => {
    return annotations.filter((annotation) => {
      if (filter === 'open' && annotation.resolved) return false
      if (filter === 'resolved' && !annotation.resolved) return false
      if (severity && annotation.severity !== severity) return false
      return true
    })
  }, [annotations, filter, severity])

  useEffect(() => {
    setForm((prev) => ({ ...prev, chapterId: prev.chapterId || chapters[0]?.id || '' }))
  }, [chapters])

  const createAnnotation = async () => {
    if (!form.text.trim()) {
      notify('Écrivez d’abord la remarque.', 'warn')
      return
    }
    setBusy(true)
    try {
      await api.post(`/api/projects/${projectId}/annotations`, { ...form, chapterId: form.chapterId || null })
      setForm({ ...form, text: '' })
      await Promise.all([annotationsApi.reload(), reviewApi.reload()])
      notify('Annotation ajoutée.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const toggleResolved = async (annotation) => {
    try {
      await api.put(`/api/annotations/${annotation.id}`, { resolved: !annotation.resolved })
      await Promise.all([annotationsApi.reload(), reviewApi.reload()])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const removeAnnotation = async (annotation) => {
    if (!window.confirm('Supprimer cette annotation ?')) return
    try {
      await api.del(`/api/annotations/${annotation.id}`)
      await Promise.all([annotationsApi.reload(), reviewApi.reload()])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const analyseChapter = async (chapter) => {
    setAiChapter(chapter)
    setAiResult(null)
    if (!chapter?.text) {
      notify('Ce chapitre est vide.', 'warn')
      return
    }
    try {
      const full = await api.get(`/api/chapters/${chapter.id}`)
      const data = await api.post('/api/assistant/consistency', {
        text: full.text ?? '',
        pov: full.pov ?? '',
        projectId,
      })
      setAiResult(data)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (reviewApi.loading) return <Loading label="Préparation de la relecture…" />

  return (
    <>
      <div className="page-intro">
        <h2>Relecture</h2>
        <p>
          Deux outils distincts : vos annotations, liées au projet et à un chapitre, et le diagnostic de cohérence
          proposé par l’assistant. Rien n’est appliqué automatiquement.
        </p>
      </div>

      <div className="grid grid-4">
        <Stat label="Cohérence globale" value={review?.globalScore ? `${review.globalScore}/100` : '—'} hint="moyenne des chapitres" />
        <Stat label="Annotations ouvertes" value={num(review?.annotations?.open ?? 0)} hint={`${num(review?.annotations?.total ?? 0)} au total`} />
        <Stat label="Alertes" value={num(review?.annotations?.alerts ?? 0)} hint="à traiter en priorité" />
        <Stat label="Retours lecteurs" value={num(review?.beta?.openFeedback ?? 0)} hint={`${num(review?.beta?.feedback ?? 0)} retours reçus`} />
      </div>

      <Panel title="Diagnostic par chapitre" subtitle="Analyse locale immédiate ; l’assistant IA peut approfondir">
        {!review?.chapters?.length ? (
          <Empty title="Aucun chapitre avec du texte" hint="Le diagnostic s’active dès qu’un chapitre contient quelques mots." />
        ) : (
          <div className="stack">
            {review.chapters.map((chapter) => (
              <div className="spread" key={chapter.chapterId} style={{ borderBottom: '1px solid var(--line-soft)', paddingBottom: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 14 }}>{chapter.title}</strong>
                  <div className="small muted">
                    {num(chapter.words)} mots · {chapter.alerts} alerte(s) · {chapter.notes} note(s)
                    {chapter.topIssue ? ` · ${chapter.topIssue}` : ''}
                  </div>
                </div>
                <div className="row-tight">
                  <div style={{ width: 110 }}>
                    <Progress value={chapter.score} tone={chapter.score >= 80 ? 'ok' : chapter.score >= 60 ? 'accent' : 'teal'} />
                  </div>
                  <span className="small muted">{chapter.score}</span>
                  <Btn size="sm" variant="subtle" onClick={() => analyseChapter(chapter)}>
                    Analyser
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => navigate('writing', { chapterId: chapter.chapterId })}>
                    Ouvrir
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}

        {aiResult && (
          <div className="panel" style={{ marginTop: 14 }}>
            <div className="panel-body stack">
              <div className="spread">
                <strong className="small">
                  Analyse de {aiChapter?.title} · score {aiResult.score}/100
                  {aiResult.provider ? ` · ${aiResult.provider}` : ''}
                </strong>
                <Btn size="sm" variant="ghost" onClick={() => setAiResult(null)}>
                  Fermer
                </Btn>
              </div>
              {aiResult.issues?.length ? (
                aiResult.issues.map((issue, index) => (
                  <div className="issue" key={index}>
                    <span className={`severity-dot severity-${issue.severity === 'alerte' ? 'danger' : issue.severity === 'note' ? 'warn' : 'info'}`} />
                    <div className="issue-body">
                      <strong>{issue.category}</strong>
                      <p>{issue.message}</p>
                      {issue.excerpt && <blockquote>{issue.excerpt}</blockquote>}
                    </div>
                  </div>
                ))
              ) : (
                <p className="small muted">Aucun problème relevé.</p>
              )}
            </div>
          </div>
        )}
      </Panel>

      <div className="split">
        <Panel title="Nouvelle annotation" subtitle="Une remarque précise, liée à un chapitre">
          <div className="stack">
            <Field label="Gravité">
              <Select options={SEVERITIES} value={form.severity} onChange={(event) => setForm({ ...form, severity: event.target.value })} />
            </Field>
            <Field label="Catégorie">
              <Select options={ANNOTATION_CATEGORIES} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
            </Field>
            <Field label="Chapitre">
              <Select
                value={form.chapterId}
                onChange={(event) => setForm({ ...form, chapterId: event.target.value })}
                options={[{ value: '', label: 'Annotation générale' }, ...chapters.map((chapter) => ({ value: chapter.id, label: chapter.title }))]}
              />
            </Field>
            <Field label="Remarque">
              <TextArea rows={4} maxLength={6000} value={form.text} onChange={(event) => setForm({ ...form, text: event.target.value })} placeholder="Ici, Nora sait déjà que…" />
            </Field>
            <div className="form-actions">
              <Btn onClick={createAnnotation} disabled={busy}>
                Ajouter
              </Btn>
            </div>
          </div>
        </Panel>

        <Panel
          title="Annotations"
          subtitle={`${filtered.length} affichée(s)`}
          actions={
            <div className="row-tight">
              <Select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                options={[
                  { value: 'open', label: 'Ouvertes' },
                  { value: 'resolved', label: 'Résolues' },
                  { value: 'all', label: 'Toutes' },
                ]}
                style={{ width: 120 }}
              />
              <Select
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
                options={[{ value: '', label: 'Toutes gravités' }, ...SEVERITIES]}
                style={{ width: 140 }}
              />
            </div>
          }
        >
          {filtered.length === 0 ? (
            <Empty title="Aucune annotation" hint="Relisez chapitre par chapitre et notez ce qui accroche, sans chercher à corriger tout de suite." />
          ) : (
            <div className="list scroll-y">
              {filtered.map((annotation) => (
                <div className="list-item" key={annotation.id} style={{ alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row-tight" style={{ marginBottom: 4 }}>
                      <Badge tone={toneOf(SEVERITIES, annotation.severity)}>{labelOf(SEVERITIES, annotation.severity)}</Badge>
                      <Badge tone="muted">{labelOf(ANNOTATION_CATEGORIES, annotation.category)}</Badge>
                      <span className="small muted">{annotation.chapterTitle ?? 'Général'}</span>
                      {annotation.resolved && <Badge tone="ok">résolue</Badge>}
                    </div>
                    <p className={annotation.resolved ? 'small muted' : 'small'} style={{ textDecoration: annotation.resolved ? 'line-through' : 'none' }}>
                      {annotation.text}
                    </p>
                  </div>
                  <div className="list-side">
                    <Btn size="sm" variant="ghost" onClick={() => toggleResolved(annotation)}>
                      {annotation.resolved ? 'Rouvrir' : 'Résoudre'}
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={() => removeAnnotation(annotation)}>
                      ✕
                    </Btn>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
