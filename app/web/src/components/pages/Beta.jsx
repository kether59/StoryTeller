import React, { useEffect, useMemo, useState } from 'react'
import { api, download } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { FEEDBACK_KINDS, FEEDBACK_STATUS, READER_STATUS, labelOf, toneOf } from '../../lib/constants.js'
import { dateFr } from '../../lib/format.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Select, TextArea, useToast } from '../ui.jsx'

export default function Beta({ project, projectId }) {
  const { notify } = useToast()
  const readersApi = useApi(projectId ? `/api/projects/${projectId}/readers` : null, { deps: [projectId] })
  const feedbackApi = useApi(projectId ? `/api/projects/${projectId}/feedback` : null, { deps: [projectId] })
  const chaptersApi = useApi(projectId ? `/api/projects/${projectId}/chapters` : null, { deps: [projectId] })

  const readers = useMemo(() => readersApi.data ?? [], [readersApi.data])
  const feedback = useMemo(() => feedbackApi.data ?? [], [feedbackApi.data])
  const chapters = useMemo(() => chaptersApi.data ?? [], [chaptersApi.data])

  const [readerForm, setReaderForm] = useState({ name: '', email: '', status: 'invite', dueDate: '', notes: '' })
  const [feedbackForm, setFeedbackForm] = useState({ readerId: '', chapterId: '', kind: 'remarque', status: 'nouveau', text: '' })
  const [filterReader, setFilterReader] = useState('')

  useEffect(() => {
    setFeedbackForm((prev) => ({ ...prev, readerId: prev.readerId || readers[0]?.id || '' }))
  }, [readers])

  const filteredFeedback = useMemo(
    () => (filterReader ? feedback.filter((item) => item.readerId === filterReader) : feedback),
    [feedback, filterReader]
  )

  const addReader = async () => {
    if (!readerForm.name.trim()) {
      notify('Indiquez le nom du lecteur.', 'warn')
      return
    }
    try {
      await api.post(`/api/projects/${projectId}/readers`, readerForm)
      setReaderForm({ name: '', email: '', status: 'invite', dueDate: '', notes: '' })
      await readersApi.reload()
      notify('Lecteur ajouté.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const updateReader = async (reader, patch) => {
    try {
      await api.put(`/api/readers/${reader.id}`, patch)
      await readersApi.reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const removeReader = async (reader) => {
    if (!window.confirm(`Retirer ${reader.name} et ses retours ?`)) return
    try {
      await api.del(`/api/readers/${reader.id}`)
      await Promise.all([readersApi.reload(), feedbackApi.reload()])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const addFeedback = async () => {
    if (!feedbackForm.readerId) {
      notify('Ajoutez d’abord un lecteur.', 'warn')
      return
    }
    if (!feedbackForm.text.trim()) {
      notify('Le retour est vide.', 'warn')
      return
    }
    try {
      await api.post(`/api/projects/${projectId}/feedback`, { ...feedbackForm, chapterId: feedbackForm.chapterId || null })
      setFeedbackForm({ ...feedbackForm, text: '' })
      await Promise.all([feedbackApi.reload(), readersApi.reload()])
      notify('Retour enregistré.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const setFeedbackStatus = async (item, status) => {
    try {
      await api.put(`/api/feedback/${item.id}`, { status })
      await feedbackApi.reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const removeFeedback = async (item) => {
    try {
      await api.del(`/api/feedback/${item.id}`)
      await Promise.all([feedbackApi.reload(), readersApi.reload()])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const exportFile = async (path, label) => {
    try {
      const filename = await download(path)
      notify(`${label} : ${filename} téléchargé.`, 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (readersApi.loading) return <Loading label="Chargement de la bêta-lecture…" />

  return (
    <>
      <div className="page-intro">
        <h2>Bêta-lecture et exports</h2>
        <p>
          Suivez qui lit quoi, notez les retours et leur statut, puis exportez le manuscrit ou le dossier de
          présentation. Les exports sont générés à la demande, sans copie intermédiaire.
        </p>
      </div>

      <Panel title="Exports" subtitle={`Projet « ${project?.title ?? ''} »`}>
        <div className="grid grid-3">
          <div className="unlock-card">
            <h4>Manuscrit — texte brut</h4>
            <p>Actes, chapitres et texte, prêt à relire hors de l’atelier.</p>
            <Btn size="sm" variant="subtle" onClick={() => exportFile(`/api/projects/${projectId}/export/manuscript?format=txt`, 'Manuscrit TXT')}>
              Télécharger .txt
            </Btn>
          </div>
          <div className="unlock-card">
            <h4>Manuscrit — Markdown</h4>
            <p>Titres hiérarchisés, point de vue et chapitres vides signalés.</p>
            <Btn size="sm" variant="subtle" onClick={() => exportFile(`/api/projects/${projectId}/export/manuscript?format=md`, 'Manuscrit Markdown')}>
              Télécharger .md
            </Btn>
          </div>
          <div className="unlock-card">
            <h4>Dossier de présentation</h4>
            <p>Accroche, résumé, structure, personnages, lieux et points ouverts.</p>
            <Btn size="sm" variant="subtle" onClick={() => exportFile(`/api/projects/${projectId}/export/presentation`, 'Dossier de présentation')}>
              Télécharger le dossier
            </Btn>
          </div>
          <div className="unlock-card">
            <h4>Projet seul (JSON)</h4>
            <p>Toutes les fiches du roman, pour archivage ou transfert.</p>
            <Btn size="sm" variant="subtle" onClick={() => exportFile(`/api/projects/${projectId}/export/json`, 'Projet JSON')}>
              Télécharger le projet
            </Btn>
          </div>
          <div className="unlock-card">
            <h4>Atelier complet</h4>
            <p>Tous les projets et réglages, sans les clés d’API.</p>
            <Btn size="sm" variant="subtle" onClick={() => exportFile('/api/backup', 'Sauvegarde')}>
              Sauvegarder l’atelier
            </Btn>
          </div>
          <div className="unlock-card">
            <h4>Restauration</h4>
            <p>Remplacer l’atelier par une sauvegarde (onglet Réglages).</p>
            <Btn size="sm" variant="ghost" onClick={() => notify('La restauration se fait depuis Réglages → Données.', 'info')}>
              Où restaurer ?
            </Btn>
          </div>
        </div>
      </Panel>

      <div className="split">
        <Panel title="Lecteurs" subtitle={`${readers.length} lecteur(s)`}>
          <div className="stack">
            <div className="form-grid">
              <Field label="Nom">
                <Input value={readerForm.name} maxLength={120} onChange={(event) => setReaderForm({ ...readerForm, name: event.target.value })} />
              </Field>
              <Field label="Courriel (facultatif)">
                <Input type="email" value={readerForm.email} maxLength={200} onChange={(event) => setReaderForm({ ...readerForm, email: event.target.value })} />
              </Field>
              <Field label="Statut">
                <Select options={READER_STATUS} value={readerForm.status} onChange={(event) => setReaderForm({ ...readerForm, status: event.target.value })} />
              </Field>
              <Field label="Échéance">
                <Input type="date" value={readerForm.dueDate} onChange={(event) => setReaderForm({ ...readerForm, dueDate: event.target.value })} />
              </Field>
            </div>
            <Field label="Notes">
              <TextArea rows={2} maxLength={4000} value={readerForm.notes} onChange={(event) => setReaderForm({ ...readerForm, notes: event.target.value })} />
            </Field>
            <div className="form-actions">
              <Btn size="sm" onClick={addReader}>
                Ajouter le lecteur
              </Btn>
            </div>

            <div className="divider" />

            {readers.length === 0 ? (
              <Empty title="Aucun lecteur" hint="Choisissez deux ou trois lecteurs de confiance, pas dix : les retours contradictoires paralysent." />
            ) : (
              <div className="list">
                {readers.map((reader) => (
                  <div className="list-item" key={reader.id} style={{ alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong>{reader.name}</strong>
                      <small>
                        {reader.email || 'sans courriel'} · {reader.dueDate ? `échéance ${dateFr(reader.dueDate)}` : 'sans échéance'}
                      </small>
                      <div className="row-tight" style={{ marginTop: 4 }}>
                        <Badge tone={toneOf(READER_STATUS, reader.status)}>{labelOf(READER_STATUS, reader.status)}</Badge>
                        <span className="small muted">{reader.feedbackCount} retour(s)</span>
                      </div>
                    </div>
                    <div className="list-side">
                      <Select
                        value={reader.status}
                        onChange={(event) => updateReader(reader, { status: event.target.value })}
                        options={READER_STATUS}
                        style={{ width: 120 }}
                        aria-label={`Statut de ${reader.name}`}
                      />
                      <Btn size="sm" variant="ghost" onClick={() => removeReader(reader)}>
                        ✕
                      </Btn>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Retours" subtitle={`${filteredFeedback.length} retour(s)`}>
          <div className="stack">
            <div className="form-grid">
              <Field label="Lecteur">
                <Select
                  value={feedbackForm.readerId}
                  onChange={(event) => setFeedbackForm({ ...feedbackForm, readerId: event.target.value })}
                  options={readers.length ? readers.map((reader) => ({ value: reader.id, label: reader.name })) : [{ value: '', label: 'Aucun lecteur' }]}
                />
              </Field>
              <Field label="Chapitre">
                <Select
                  value={feedbackForm.chapterId}
                  onChange={(event) => setFeedbackForm({ ...feedbackForm, chapterId: event.target.value })}
                  options={[{ value: '', label: 'Remarque générale' }, ...chapters.map((chapter) => ({ value: chapter.id, label: chapter.title }))]}
                />
              </Field>
              <Field label="Type">
                <Select options={FEEDBACK_KINDS} value={feedbackForm.kind} onChange={(event) => setFeedbackForm({ ...feedbackForm, kind: event.target.value })} />
              </Field>
              <Field label="Statut">
                <Select options={FEEDBACK_STATUS} value={feedbackForm.status} onChange={(event) => setFeedbackForm({ ...feedbackForm, status: event.target.value })} />
              </Field>
            </div>
            <Field label="Retour">
              <TextArea rows={3} maxLength={6000} value={feedbackForm.text} onChange={(event) => setFeedbackForm({ ...feedbackForm, text: event.target.value })} />
            </Field>
            <div className="form-actions">
              <Btn size="sm" onClick={addFeedback}>
                Enregistrer le retour
              </Btn>
              {readers.length > 0 && (
                <Select
                  value={filterReader}
                  onChange={(event) => setFilterReader(event.target.value)}
                  options={[{ value: '', label: 'Tous les lecteurs' }, ...readers.map((reader) => ({ value: reader.id, label: reader.name }))]}
                  style={{ width: 180 }}
                />
              )}
            </div>

            <div className="divider" />

            {filteredFeedback.length === 0 ? (
              <Empty title="Aucun retour" hint="Un retour utile cite un passage et décrit un effet de lecture, pas une solution." />
            ) : (
              <div className="list scroll-y">
                {filteredFeedback.map((item) => (
                  <div className="list-item" key={item.id} style={{ alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="row-tight" style={{ marginBottom: 4 }}>
                        <Badge tone={toneOf(FEEDBACK_STATUS, item.status)}>{labelOf(FEEDBACK_STATUS, item.status)}</Badge>
                        <Badge tone="muted">{labelOf(FEEDBACK_KINDS, item.kind)}</Badge>
                        <span className="small muted">
                          {item.readerName} · {item.chapterTitle ?? 'général'}
                        </span>
                      </div>
                      <p className="small">{item.text}</p>
                    </div>
                    <div className="list-side">
                      <Select
                        value={item.status}
                        onChange={(event) => setFeedbackStatus(item, event.target.value)}
                        options={FEEDBACK_STATUS}
                        style={{ width: 110 }}
                        aria-label="Statut du retour"
                      />
                      <Btn size="sm" variant="ghost" onClick={() => removeFeedback(item)}>
                        ✕
                      </Btn>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </>
  )
}
