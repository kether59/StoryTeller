import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Select, TextArea, useToast } from '../ui.jsx'

const KINDS = [
  { value: 'passe', label: 'Passé du monde' },
  { value: 'recit', label: 'Récit' },
  { value: 'projet', label: 'Projet d’auteur' },
]

const EMPTY = { date: '', title: '', description: '', kind: 'recit', chapterId: '' }

export default function Timeline({ projectId, refreshProject }) {
  const { notify } = useToast()
  const timelineApi = useApi(`/api/projects/${projectId}/timeline`, { deps: [projectId] })
  const chaptersApi = useApi(`/api/projects/${projectId}/chapters`, { deps: [projectId] })
  const events = useMemo(() => timelineApi.data ?? [], [timelineApi.data])
  const chapters = useMemo(() => chaptersApi.data ?? [], [chaptersApi.data])

  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

  const selected = useMemo(() => events.find((event) => event.id === selectedId) ?? null, [events, selectedId])

  useEffect(() => {
    if (!selected) return
    setForm({
      date: selected.date ?? '',
      title: selected.title ?? '',
      description: selected.description ?? '',
      kind: selected.kind ?? 'recit',
      chapterId: selected.chapterId ?? '',
    })
  }, [selected])

  const reset = () => {
    setSelectedId(null)
    setForm(EMPTY)
  }

  const save = async () => {
    if (!form.title.trim()) {
      notify('Le titre de l’événement est obligatoire.', 'warn')
      return
    }
    setBusy(true)
    try {
      const payload = { ...form, chapterId: form.chapterId || null }
      if (selected) await api.put(`/api/timeline/${selected.id}`, payload)
      else {
        const created = await api.post(`/api/projects/${projectId}/timeline`, payload)
        setSelectedId(created.id)
      }
      await timelineApi.reload()
      refreshProject?.()
      notify('Chronologie mise à jour.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!selected) return
    if (!window.confirm(`Supprimer « ${selected.title} » ?`)) return
    try {
      await api.del(`/api/timeline/${selected.id}`)
      reset()
      await timelineApi.reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (timelineApi.loading) return <Loading label="Chargement de la chronologie…" />

  return (
    <>
      <div className="page-intro">
        <h2>Chronologie</h2>
        <p>
          Distinguez le passé du monde, le temps du récit et vos propres repères de travail. Une date approximative
          suffit (« an 12 », « trois jours plus tard »), le tri reste lisible.
        </p>
      </div>

      <Panel
        title="Frise"
        subtitle={`${events.length} événement(s)`}
        actions={
          <div className="row-tight">
            <Btn size="sm" variant="subtle" onClick={reset}>
              Nouvel événement
            </Btn>
          </div>
        }
      >
        {events.length === 0 ? (
          <Empty title="Chronologie vide" hint="Commencez par les événements qui précèdent le roman : ils expliquent le présent." />
        ) : (
          <div className="timeline-track">
            <div className="timeline-line" />
            <div className="timeline-items">
              {events.map((event) => (
                <button
                  type="button"
                  key={event.id}
                  className={`timeline-item${event.id === selectedId ? ' active' : ''}`}
                  onClick={() => setSelectedId(event.id)}
                  style={{ textAlign: 'left' }}
                >
                  <span className="timeline-date">{event.date || 'sans date'}</span>
                  <strong>{event.title}</strong>
                  <p>{event.description}</p>
                  <Badge tone={event.kind === 'passe' ? 'muted' : event.kind === 'projet' ? 'info' : 'warn'}>
                    {KINDS.find((kind) => kind.value === event.kind)?.label ?? event.kind}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <div className="split">
        <Panel title="Événements" subtitle="Ordre chronologique">
          <div className="list scroll-y">
            {events.map((event) => (
              <div key={event.id} className={`list-item${event.id === selectedId ? ' active' : ''}`}>
                <button type="button" className="list-open" onClick={() => setSelectedId(event.id)}>
                  <strong>{event.title}</strong>
                  <small>
                    {event.date || 'sans date'} · {KINDS.find((kind) => kind.value === event.kind)?.label}
                  </small>
                </button>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title={selected ? 'Éditer l’événement' : 'Nouvel événement'}
          subtitle="Dates libres acceptées"
          actions={selected ? <Btn size="sm" variant="danger" onClick={remove}>Supprimer</Btn> : null}
        >
          <div className="stack">
            <div className="form-grid">
              <Field label="Date ou repère" hint="1901-02-01, « an 12 », « trois jours plus tard »…">
                <Input value={form.date} maxLength={40} onChange={(event) => setForm({ ...form, date: event.target.value })} />
              </Field>
              <Field label="Type">
                <Select options={KINDS} value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })} />
              </Field>
            </div>
            <Field label="Titre">
              <Input value={form.title} maxLength={180} onChange={(event) => setForm({ ...form, title: event.target.value })} />
            </Field>
            <Field label="Description">
              <TextArea rows={4} maxLength={4000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </Field>
            <Field label="Chapitre lié">
              <Select
                value={form.chapterId}
                onChange={(event) => setForm({ ...form, chapterId: event.target.value })}
                options={[{ value: '', label: 'Aucun' }, ...chapters.map((chapter) => ({ value: chapter.id, label: chapter.title }))]}
              />
            </Field>
            <div className="form-actions">
              <Btn onClick={save} disabled={busy}>
                {busy ? 'Enregistrement…' : selected ? 'Enregistrer' : 'Ajouter'}
              </Btn>
              {selected && (
                <Btn variant="ghost" onClick={reset}>
                  Annuler l’édition
                </Btn>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
