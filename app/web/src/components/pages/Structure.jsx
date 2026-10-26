import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { CHAPTER_STATUS, labelOf, toneOf } from '../../lib/constants.js'
import { num } from '../../lib/format.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Select, TextArea, useToast } from '../ui.jsx'

export default function Structure({ projectId, notify, navigate, refreshProject }) {
  const { notify: toast } = useToast()
  const chaptersApi = useApi(`/api/projects/${projectId}/chapters`, { deps: [projectId] })
  const actsApi = useApi(`/api/projects/${projectId}/acts`, { deps: [projectId] })
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [newAct, setNewAct] = useState('')
  const [busy, setBusy] = useState(false)

  const chapters = useMemo(() => chaptersApi.data ?? [], [chaptersApi.data])
  const acts = useMemo(() => actsApi.data ?? [], [actsApi.data])
  const selected = useMemo(() => chapters.find((c) => c.id === selectedId) ?? null, [chapters, selectedId])

  useEffect(() => {
    if (!chapters.length) {
      setSelectedId(null)
      return
    }
    if (!chapters.some((c) => c.id === selectedId)) setSelectedId(chapters[0].id)
  }, [chapters, selectedId])

  useEffect(() => {
    if (!selected) {
      setForm(null)
      return
    }
    setForm({
      title: selected.title,
      summary: selected.summary ?? '',
      text: selected.text ?? '',
      status: selected.status,
      pov: selected.pov ?? '',
      location: selected.location ?? '',
      actId: selected.actId ?? '',
      wordGoal: selected.wordGoal ?? 0,
    })
  }, [selected])

  const reload = async () => {
    await Promise.all([chaptersApi.reload(), actsApi.reload()])
    await refreshProject?.()
  }

  const createChapter = async () => {
    const title = newTitle.trim()
    if (!title) return
    setBusy(true)
    try {
      const created = await api.post(`/api/projects/${projectId}/chapters`, { title, summary: '' })
      setNewTitle('')
      await reload()
      setSelectedId(created.id)
      toast('Chapitre ajouté.', 'ok')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const saveChapter = async () => {
    if (!selected || !form) return
    setBusy(true)
    try {
      await api.put(`/api/chapters/${selected.id}`, {
        ...form,
        wordGoal: Number(form.wordGoal) || 0,
        actId: form.actId || null,
      })
      await reload()
      toast('Chapitre enregistré.', 'ok')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const deleteChapter = async () => {
    if (!selected) return
    if (!window.confirm(`Supprimer « ${selected.title} » et son texte ?`)) return
    try {
      await api.del(`/api/chapters/${selected.id}`)
      setSelectedId(null)
      await reload()
      toast('Chapitre supprimé.', 'ok')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const move = async (index, direction) => {
    const ids = chapters.map((c) => c.id)
    const target = index + direction
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    try {
      await api.post(`/api/projects/${projectId}/chapters/reorder`, { ids })
      await chaptersApi.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const createAct = async () => {
    const title = newAct.trim()
    if (!title) return
    try {
      await api.post(`/api/projects/${projectId}/acts`, { title })
      setNewAct('')
      await actsApi.reload()
      toast('Acte créé.', 'ok')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const renameAct = async (act, title) => {
    if (!title.trim() || title === act.title) return
    try {
      await api.put(`/api/acts/${act.id}`, { title: title.trim() })
      await actsApi.reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const deleteAct = async (act) => {
    if (!window.confirm(`Supprimer « ${act.title} » ? Les chapitres seront conservés sans acte.`)) return
    try {
      await api.del(`/api/acts/${act.id}`)
      await reload()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  if (chaptersApi.loading) return <Loading label="Chargement de la structure…" />

  return (
    <>
      <div className="page-intro">
        <h2>Structure</h2>
        <p>
          Ordonnez les chapitres, regroupez-les en actes, fixez le point de vue et le lieu. Le synopsis de chaque
          chapitre sert de garde-fou pendant l’écriture.
        </p>
      </div>

      <Panel
        title="Actes"
        subtitle="Regroupement narratif — trois actes suffisent souvent"
        actions={
          <div className="row-tight">
            <Input
              placeholder="Titre de l’acte"
              value={newAct}
              onChange={(event) => setNewAct(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && createAct()}
              style={{ width: 200 }}
            />
            <Btn size="sm" onClick={createAct} disabled={!newAct.trim()}>
              Ajouter
            </Btn>
          </div>
        }
      >
        {acts.length === 0 ? (
          <Empty title="Aucun acte" hint="Les actes sont facultatifs : un roman peut se contenter d’une suite de chapitres." />
        ) : (
          <div className="grid grid-3">
            {acts.map((act) => (
              <div className="unlock-card" key={act.id}>
                <input
                  className="input"
                  defaultValue={act.title}
                  onBlur={(event) => renameAct(act, event.target.value)}
                  aria-label={`Titre de l’acte ${act.title}`}
                />
                <p>
                  {chapters.filter((c) => c.actId === act.id).length} chapitre(s) ·{' '}
                  {num(chapters.filter((c) => c.actId === act.id).reduce((sum, c) => sum + (c.words ?? 0), 0))} mots
                </p>
                <div className="row-tight">
                  <Btn size="sm" variant="ghost" onClick={() => deleteAct(act)}>
                    Supprimer
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <div className="split">
        <Panel
          title="Chapitres"
          subtitle={`${chapters.length} chapitre(s)`}
          actions={
            <div className="row-tight">
              <Input
                placeholder="Titre du chapitre"
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && createChapter()}
                style={{ width: 190 }}
              />
              <Btn size="sm" onClick={createChapter} disabled={busy || !newTitle.trim()}>
                +
              </Btn>
            </div>
          }
        >
          {chapters.length === 0 ? (
            <Empty title="Aucun chapitre" hint="Créez un premier chapitre pour démarrer le premier jet." />
          ) : (
            <div className="list">
              {chapters.map((chapter, index) => (
                <div key={chapter.id} className={`list-item${selectedId === chapter.id ? ' active' : ''}`}>
                  <button type="button" className="list-open" onClick={() => setSelectedId(chapter.id)}>
                    <span>
                      <strong>
                        <span className="index-num">{String(index + 1).padStart(2, '0')}</span> {chapter.title}
                      </strong>
                      <small>
                        {num(chapter.words ?? 0)} mots · {chapter.pov || 'point de vue à définir'} · {chapter.location || 'lieu libre'}
                      </small>
                    </span>
                  </button>
                  <span className="list-side">
                    <Badge tone={toneOf(CHAPTER_STATUS, chapter.status)}>{labelOf(CHAPTER_STATUS, chapter.status)}</Badge>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="Monter" onClick={() => move(index, -1)} disabled={index === 0}>
                      ↑
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" aria-label="Descendre" onClick={() => move(index, 1)} disabled={index === chapters.length - 1}>
                      ↓
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title={selected ? 'Fiche du chapitre' : 'Sélectionnez un chapitre'}
          subtitle={selected ? `${num(selected.words ?? 0)} mots écrits` : 'Le synopsis, le point de vue et le lieu guident la scène.'}
          actions={
            selected ? (
              <div className="row-tight">
                <Btn size="sm" variant="subtle" onClick={() => navigate('writing', { chapterId: selected.id })}>
                  Studio d’écriture
                </Btn>
                <Btn size="sm" variant="danger" onClick={deleteChapter}>
                  Supprimer
                </Btn>
              </div>
            ) : null
          }
        >
          {!form ? (
            <Empty title="Aucun chapitre sélectionné" hint="Choisissez un chapitre dans la liste ou créez-en un." />
          ) : (
            <div className="stack">
              <div className="form-grid">
                <Field label="Titre">
                  <Input value={form.title} maxLength={200} onChange={(event) => setForm({ ...form, title: event.target.value })} />
                </Field>
                <Field label="Acte">
                  <Select
                    value={form.actId}
                    onChange={(event) => setForm({ ...form, actId: event.target.value })}
                    options={[{ value: '', label: 'Sans acte' }, ...acts.map((act) => ({ value: act.id, label: act.title }))]}
                  />
                </Field>
                <Field label="Point de vue">
                  <Input value={form.pov} maxLength={120} onChange={(event) => setForm({ ...form, pov: event.target.value })} placeholder="Personnage qui voit la scène" />
                </Field>
                <Field label="Lieu">
                  <Input value={form.location} maxLength={120} onChange={(event) => setForm({ ...form, location: event.target.value })} placeholder="Lieu principal" />
                </Field>
                <Field label="Statut">
                  <Select options={CHAPTER_STATUS} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} />
                </Field>
                <Field label="Objectif de mots du chapitre">
                  <Input type="number" min="0" max="200000" value={form.wordGoal} onChange={(event) => setForm({ ...form, wordGoal: event.target.value })} />
                </Field>
              </div>
              <Field label="Synopsis du chapitre" hint="Ce qui doit se passer : objectif, obstacle, conséquence.">
                <TextArea rows={4} maxLength={4000} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} />
              </Field>
              <div className="form-actions">
                <Btn onClick={saveChapter} disabled={busy}>
                  {busy ? 'Enregistrement…' : 'Enregistrer'}
                </Btn>
              </div>
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
