import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { PROJECT_STATUS, STAGES, labelOf } from '../../lib/constants.js'
import { dateFr, num, percent, relative, truncate } from '../../lib/format.js'
import { Badge, BarChart, Btn, Empty, Field, Input, Loading, Panel, Progress, Select, Stat, TextArea } from '../ui.jsx'

const STAGE_HINTS = {
  idee: 'Rassembler l’intuition de départ : une image, une question, un personnage.',
  structure: 'Découper en actes et chapitres avant d’écrire les scènes.',
  'premier-jet': 'Écrire sans se relire. Le compteur est là pour le rythme, pas pour juger.',
  relecture: 'Traquer les incohérences, resserrer le style, vérifier les arcs.',
  beta: 'Faire lire, collecter les retours, trier sans tout accepter.',
  publication: 'Préparer le dossier, l’accroche et les exports.',
}

export default function Dashboard({ project, projectId, notify, navigate, refreshProject, onProjectDeleted }) {
  const toast = notify
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const goals = useApi(projectId ? `/api/projects/${projectId}/goals` : null, { deps: [projectId] })
  const chapters = useApi(projectId ? `/api/projects/${projectId}/chapters` : null, { deps: [projectId] })

  useEffect(() => {
    if (!project) return
    setForm({
      title: project.title ?? '',
      genre: project.genre ?? '',
      tone: project.tone ?? '',
      synopsis: project.synopsis ?? '',
      blurb: project.blurb ?? '',
      wordGoal: project.wordGoal ?? 0,
      dailyGoal: project.dailyGoal ?? 0,
      stage: project.stage ?? 'idee',
      status: project.status ?? 'en-cours',
    })
  }, [project])

  const lastChapter = useMemo(() => {
    const rows = (chapters.data ?? []).slice().sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    return rows[0] ?? null
  }, [chapters.data])

  const statusCounts = useMemo(() => {
    const counts = { 'a-ecrire': 0, brouillon: 0, relu: 0, termine: 0 }
    for (const chapter of chapters.data ?? []) counts[chapter.status] = (counts[chapter.status] ?? 0) + 1
    return counts
  }, [chapters.data])

  if (!project || !form) return <Loading label="Chargement du projet…" />

  const stats = project.stats ?? {}
  const series = (goals.data?.series ?? []).slice(-14).map((day) => ({
    label: new Date(day.date).toLocaleDateString('fr-FR', { weekday: 'narrow' }),
    value: day.words,
  }))

  const save = async () => {
    setSaving(true)
    try {
      await api.put(`/api/projects/${projectId}`, {
        ...form,
        wordGoal: Number(form.wordGoal) || 0,
        dailyGoal: Number(form.dailyGoal) || 0,
      })
      await refreshProject()
      toast('Fiche du roman enregistrée.', 'ok')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const removeProject = async () => {
    if (!window.confirm(`Supprimer « ${project.title} » et tout son contenu ? Cette action est définitive.`)) return
    try {
      await api.del(`/api/projects/${projectId}`)
      toast('Projet supprimé.', 'ok')
      await onProjectDeleted?.()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <>
      <div className="page-intro">
        <h2>{project.title}</h2>
        <p>
          {STAGE_HINTS[project.stage] ?? 'Atelier ouvert.'} {project.demo ? 'Ce projet de démonstration peut être supprimé sans risque.' : ''}
        </p>
      </div>

      <div className="grid grid-4">
        <Stat label="Manuscrit" value={num(stats.words ?? 0)} hint={`objectif ${num(stats.target ?? 0)} mots`} />
        <Stat label="Avancement" value={`${stats.progress ?? 0} %`} hint={percent(stats.words, stats.target) >= 100 ? 'objectif atteint' : 'du premier jet'} />
        <Stat label="Aujourd’hui" value={num(stats.todayWords ?? 0)} hint={`objectif ${num(stats.dailyGoal ?? 0)} mots`} />
        <Stat label="Série" value={`${stats.streak ?? 0} j`} hint="jours consécutifs" />
      </div>

      <div className="grid grid-2">
        <Panel
          title="Reprendre le travail"
          subtitle={lastChapter ? `Dernier chapitre modifié : ${relative(lastChapter.updatedAt)}` : 'Aucun chapitre pour le moment'}
          actions={<Btn variant="subtle" size="sm" onClick={() => navigate('structure')}>Structure</Btn>}
        >
          <div className="stack">
            <div className="row" style={{ gap: 16, alignItems: 'center' }}>
              <div className="score-ring">
                <strong>{stats.progress ?? 0}</strong>
                <span>% du roman</span>
              </div>
              <div style={{ flex: 1, minWidth: 160 }}>
                <Progress value={stats.progress ?? 0} />
                <p className="small muted" style={{ marginTop: 6 }}>
                  {num(stats.words ?? 0)} mots sur {num(stats.target ?? 0)}
                </p>
              </div>
            </div>

            {lastChapter ? (
              <button
                type="button"
                className="list-item"
                onClick={() => navigate('writing', { chapterId: lastChapter.id })}
              >
                <span>
                  <strong>{lastChapter.title}</strong>
                  <small>
                    {num(lastChapter.words ?? 0)} mots · {lastChapter.status} · {truncate(lastChapter.summary || lastChapter.text, 90)}
                  </small>
                </span>
                <span className="list-side">
                  <Btn size="sm">Écrire</Btn>
                </span>
              </button>
            ) : (
              <Empty
                title="Le premier chapitre vous attend"
                hint="Créez un chapitre dans la structure puis ouvrez le studio d’écriture."
                action={<Btn size="sm" onClick={() => navigate('structure')}>Créer un chapitre</Btn>}
              />
            )}

            <div className="row-tight">
              <Badge tone="muted">À écrire : {statusCounts['a-ecrire']}</Badge>
              <Badge tone="warn">Brouillons : {statusCounts.brouillon}</Badge>
              <Badge tone="info">Relus : {statusCounts.relu}</Badge>
              <Badge tone="ok">Terminés : {statusCounts.termine}</Badge>
            </div>
          </div>
        </Panel>

        <Panel title="Rythme des 14 derniers jours" subtitle={`Objectif quotidien : ${num(stats.dailyGoal ?? 0)} mots`}>
          {goals.loading ? (
            <Loading />
          ) : series.length ? (
            <>
              <BarChart data={series} height={132} />
              <p className="small muted" style={{ marginTop: 10 }}>
                {num(series.reduce((sum, day) => sum + day.value, 0))} mots sur deux semaines · meilleure journée :{' '}
                {num(Math.max(0, ...series.map((d) => d.value)))}
              </p>
            </>
          ) : (
            <Empty title="Pas encore de sessions" hint="Chaque session enregistrée depuis le studio apparaît ici." />
          )}
        </Panel>
      </div>

      <Panel title="Fiche du roman" subtitle="Genre, tonalité, objectifs et étape de travail">
        <div className="form-grid">
          <Field label="Titre">
            <Input value={form.title} maxLength={160} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </Field>
          <Field label="Genre">
            <Input value={form.genre} maxLength={80} onChange={(event) => setForm({ ...form, genre: event.target.value })} placeholder="Fantasy urbaine, polar…" />
          </Field>
          <Field label="Tonalité">
            <Input value={form.tone} maxLength={80} onChange={(event) => setForm({ ...form, tone: event.target.value })} placeholder="Mélancolique et lumineux" />
          </Field>
          <Field label="Étape de travail">
            <Select options={STAGES} value={form.stage} onChange={(event) => setForm({ ...form, stage: event.target.value })} />
          </Field>
          <Field label="Objectif de mots">
            <Input type="number" min="0" max="5000000" value={form.wordGoal} onChange={(event) => setForm({ ...form, wordGoal: event.target.value })} />
          </Field>
          <Field label="Objectif quotidien">
            <Input type="number" min="0" max="20000" value={form.dailyGoal} onChange={(event) => setForm({ ...form, dailyGoal: event.target.value })} />
          </Field>
          <Field label="Statut">
            <Select options={PROJECT_STATUS} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} />
          </Field>
          <Field label="Créé le">
            <Input value={dateFr(project.createdAt)} readOnly />
          </Field>
        </div>
        <div className="stack" style={{ marginTop: 12 }}>
          <Field label="Accroche" hint="Une ou deux phrases pour donner envie. Sert aussi au dossier de présentation.">
            <TextArea rows={2} maxLength={2000} value={form.blurb} onChange={(event) => setForm({ ...form, blurb: event.target.value })} />
          </Field>
          <Field label="Résumé du projet">
            <TextArea rows={5} maxLength={8000} value={form.synopsis} onChange={(event) => setForm({ ...form, synopsis: event.target.value })} />
          </Field>
        </div>
        <div className="form-actions">
          <Btn onClick={save} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer la fiche'}
          </Btn>
          <Btn variant="subtle" onClick={() => navigate('beta')}>
            Exporter le manuscrit
          </Btn>
        </div>
      </Panel>

      <div className="grid grid-2">
        <Panel title="Cartes de déblocage" subtitle="Paliers d’écriture et jalons du projet" actions={<Btn size="sm" variant="subtle" onClick={() => navigate('goals')}>Tout voir</Btn>}>
          {goals.loading ? (
            <Loading />
          ) : (
            <div className="card-grid">
              {(goals.data?.cards ?? []).slice(0, 4).map((card) => (
                <div key={card.key} className={`unlock-card${card.unlocked ? ' unlocked' : ''}`}>
                  <h4>{card.label}</h4>
                  <p>{card.description}</p>
                  <Progress value={card.progress} tone={card.unlocked ? 'ok' : 'accent'} />
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Zone sensible" subtitle="Le projet, ses chapitres et ses fiches seront effacés.">
          <div className="stack">
            <p className="small muted">
              Une sauvegarde complète est téléchargeable depuis les réglages avant toute suppression.
            </p>
            <div className="row">
              <Btn size="sm" variant="subtle" onClick={() => navigate('settings')}>
                Sauvegarder l’atelier
              </Btn>
              <Btn size="sm" variant="danger" onClick={removeProject}>
                Supprimer ce roman
              </Btn>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
