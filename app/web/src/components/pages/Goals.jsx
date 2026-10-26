import React, { useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { dateFr, minutesLabel, num, todayISO } from '../../lib/format.js'
import { BarChart, Btn, Empty, Field, Input, Loading, Panel, Progress, Stat, useToast } from '../ui.jsx'

export default function Goals({ project, projectId, refreshProject }) {
  const { notify } = useToast()
  const goalsApi = useApi(projectId ? `/api/projects/${projectId}/goals` : null, { deps: [projectId] })
  const [dailyGoal, setDailyGoal] = useState('')
  const [wordGoal, setWordGoal] = useState('')
  const [manual, setManual] = useState({ date: todayISO(), words: '', minutes: '', sprint: false })
  const [busy, setBusy] = useState(false)

  const data = goalsApi.data
  const stats = data?.stats ?? project?.stats ?? {}

  React.useEffect(() => {
    if (project) {
      setDailyGoal(String(project.dailyGoal ?? 0))
      setWordGoal(String(project.wordGoal ?? 0))
    }
  }, [project])

  const series = useMemo(
    () =>
      (data?.series ?? []).map((day) => ({
        label: new Date(day.date).toLocaleDateString('fr-FR', { day: '2-digit' }),
        value: day.words,
      })),
    [data]
  )

  const saveGoals = async () => {
    setBusy(true)
    try {
      await api.put(`/api/projects/${projectId}`, {
        dailyGoal: Number(dailyGoal) || 0,
        wordGoal: Number(wordGoal) || 0,
      })
      await Promise.all([goalsApi.reload(), refreshProject?.()])
      notify('Objectifs mis à jour.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const addSession = async () => {
    const words = Number(manual.words) || 0
    const minutes = Number(manual.minutes) || 0
    if (!words && !minutes) {
      notify('Indiquez des mots ou des minutes.', 'warn')
      return
    }
    try {
      await api.post(`/api/projects/${projectId}/sessions`, { ...manual, words, minutes })
      setManual({ date: todayISO(), words: '', minutes: '', sprint: false })
      await Promise.all([goalsApi.reload(), refreshProject?.()])
      notify('Session ajoutée.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const removeSession = async (session) => {
    if (!window.confirm('Supprimer cette session de l’historique ?')) return
    try {
      await api.del(`/api/sessions/${session.id}`)
      await Promise.all([goalsApi.reload(), refreshProject?.()])
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (goalsApi.loading) return <Loading label="Chargement des objectifs…" />

  return (
    <>
      <div className="page-intro">
        <h2>Objectifs d’écriture</h2>
        <p>
          L’objectif quotidien doit rester atteignable un mauvais jour. La progression du manuscrit se compte en mots,
          pas en pages : c’est la seule mesure honnête d’un premier jet.
        </p>
      </div>

      <div className="grid grid-4">
        <Stat label="Manuscrit" value={num(stats.words ?? 0)} hint={`sur ${num(stats.target ?? 0)} mots`} />
        <Stat label="Objectif du jour" value={`${stats.dailyProgress ?? 0} %`} hint={`${num(stats.todayWords ?? 0)} / ${num(stats.dailyGoal ?? 0)} mots`} />
        <Stat label="Série" value={`${data?.streak ?? stats.streak ?? 0} j`} hint="jours consécutifs" />
        <Stat label="Sessions" value={num(data?.sessions?.length ?? 0)} hint="60 dernières" />
      </div>

      <div className="grid grid-2">
        <Panel title="Progression du manuscrit" subtitle={`Objectif de ${num(stats.target ?? 0)} mots`}>
          <div className="stack">
            <Progress value={stats.progress ?? 0} />
            <div className="spread small muted">
              <span>{num(stats.words ?? 0)} mots écrits</span>
              <span>{stats.progress ?? 0} %</span>
            </div>
            <div className="form-grid">
              <Field label="Objectif quotidien (mots)">
                <Input type="number" min="0" max="20000" value={dailyGoal} onChange={(event) => setDailyGoal(event.target.value)} />
              </Field>
              <Field label="Objectif global (mots)">
                <Input type="number" min="0" max="5000000" value={wordGoal} onChange={(event) => setWordGoal(event.target.value)} />
              </Field>
            </div>
            <div className="form-actions">
              <Btn size="sm" onClick={saveGoals} disabled={busy}>
                Mettre à jour les objectifs
              </Btn>
            </div>
          </div>
        </Panel>

        <Panel title="30 derniers jours" subtitle="Mots écrits par jour">
          {series.length ? <BarChart data={series} height={150} tone="teal" /> : <Empty title="Pas encore de données" />}
        </Panel>
      </div>

      <Panel title="Cartes de déblocage" subtitle="Chaque carte a une condition chiffrée">
        <div className="card-grid">
          {(data?.cards ?? []).map((card) => (
            <div key={card.key} className={`unlock-card${card.unlocked ? ' unlocked' : ''}`}>
              <div className="spread">
                <h4>{card.label}</h4>
                <span className="small muted">{card.unlocked ? '✓' : `${card.progress} %`}</span>
              </div>
              <p>{card.description}</p>
              <Progress value={card.progress} tone={card.unlocked ? 'ok' : 'accent'} />
            </div>
          ))}
        </div>
      </Panel>

      <div className="split">
        <Panel title="Ajouter une session" subtitle="Écriture hors studio, ou rattrapage">
          <div className="stack">
            <Field label="Date">
              <Input type="date" value={manual.date} max={todayISO()} onChange={(event) => setManual({ ...manual, date: event.target.value })} />
            </Field>
            <div className="form-grid">
              <Field label="Mots">
                <Input type="number" min="0" max="100000" value={manual.words} onChange={(event) => setManual({ ...manual, words: event.target.value })} />
              </Field>
              <Field label="Minutes">
                <Input type="number" min="0" max="1440" value={manual.minutes} onChange={(event) => setManual({ ...manual, minutes: event.target.value })} />
              </Field>
            </div>
            <label className="check-item">
              <input type="checkbox" checked={manual.sprint} onChange={(event) => setManual({ ...manual, sprint: event.target.checked })} />
              <span>Session de sprint</span>
            </label>
            <div className="form-actions">
              <Btn size="sm" onClick={addSession}>
                Ajouter la session
              </Btn>
            </div>
          </div>
        </Panel>

        <Panel title="Historique des sessions" subtitle="Les 60 dernières">
          {!data?.sessions?.length ? (
            <Empty title="Aucune session" hint="Enregistrez une session depuis le studio d’écriture ou manuellement." />
          ) : (
            <div className="list scroll-y" style={{ maxHeight: 420 }}>
              {data.sessions.map((session) => (
                <div key={session.id} className="list-item">
                  <span>
                    <strong>{dateFr(session.date)}</strong>
                    <small>
                      {num(session.words)} mots · {minutesLabel(session.minutes)}
                      {session.sprint ? ' · sprint' : ''}
                    </small>
                  </span>
                  <span className="list-side">
                    <Btn size="sm" variant="ghost" onClick={() => removeSession(session)}>
                      ✕
                    </Btn>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </>
  )
}
