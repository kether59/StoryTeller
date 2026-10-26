import React, { useMemo } from 'react'
import { useApi } from '../../lib/hooks.js'
import { num } from '../../lib/format.js'
import { Badge, Btn, Loading, Panel, Progress } from '../ui.jsx'

const STEPS = [
  { key: 'titre', label: 'Un titre de travail et une accroche', hint: 'Le titre peut changer. L’accroche, non : c’est la promesse du livre.' },
  { key: 'protagoniste', label: 'Un protagoniste avec désir, besoin et faille', hint: 'Sans contradiction intérieure, pas de scène.' },
  { key: 'opposition', label: 'Une force d’opposition identifiée', hint: 'Antagoniste, institution, passé, mensonge : il faut une pression.' },
  { key: 'monde', label: 'Trois lieux et une règle du monde', hint: 'Le décor contraint l’action ; la règle crée les dilemmes.' },
  { key: 'synopsis', label: 'Un résumé du projet', hint: 'Cinq phrases : situation, déclencheur, escalade, crise, résolution.' },
  { key: 'ouverture', label: 'Un chapitre d’ouverture écrit', hint: '500 mots suffisent pour avoir une voix.' },
  { key: 'sessions', label: 'Une première session enregistrée', hint: 'Le suivi commence par une mesure honnête.' },
  { key: 'fin', label: 'Une fin envisagée, même floue', hint: 'Écrire vers une destination, pas vers l’horizon.' },
]

export default function Aides({ project, projectId, navigate }) {
  const chaptersApi = useApi(projectId ? `/api/projects/${projectId}/chapters` : null, { deps: [projectId] })
  const charactersApi = useApi(projectId ? `/api/projects/${projectId}/characters` : null, { deps: [projectId] })
  const locationsApi = useApi(projectId ? `/api/projects/${projectId}/locations` : null, { deps: [projectId] })
  const grimoireApi = useApi(projectId ? `/api/projects/${projectId}/grimoire` : null, { deps: [projectId] })
  const goalsApi = useApi(projectId ? `/api/projects/${projectId}/goals` : null, { deps: [projectId] })

  const loading = chaptersApi.loading || charactersApi.loading || locationsApi.loading || grimoireApi.loading || goalsApi.loading
  const chapters = useMemo(() => chaptersApi.data ?? [], [chaptersApi.data])
  const characters = useMemo(() => charactersApi.data ?? [], [charactersApi.data])
  const locations = useMemo(() => locationsApi.data ?? [], [locationsApi.data])
  const grimoire = useMemo(() => grimoireApi.data ?? [], [grimoireApi.data])
  const goals = goalsApi.data

  const checks = useMemo(() => {
    const protagonist = characters.find((c) => /protagon|héros|hero/i.test(c.role ?? '')) ?? characters[0]
    return {
      titre: Boolean(project?.title?.trim() && project?.blurb?.trim()),
      protagoniste: Boolean(protagonist?.consciousDesire && protagonist?.deepNeed && protagonist?.flaw),
      opposition: characters.some((c) => /antagon|rival|oppos/i.test(`${c.role} ${c.archetype}`)),
      monde: locations.length >= 3 && grimoire.some((entry) => entry.category === 'regle'),
      synopsis: (project?.synopsis ?? '').trim().length > 120,
      ouverture: chapters.some((chapter) => (chapter.words ?? 0) >= 500),
      sessions: (goals?.sessions?.length ?? 0) > 0,
      fin: Boolean(project?.synopsis && chapters.length >= 2),
    }
  }, [project, characters, locations, grimoire, chapters, goals])

  if (loading) return <Loading label="Préparation des aides…" />

  const done = Object.values(checks).filter(Boolean).length
  const wordGoal = project?.wordGoal ?? 80000
  const chapterTarget = Math.max(1, Math.round(wordGoal / 2500))
  const acts = [
    { title: 'Acte I — installation', ratio: 0.22, note: 'Situation, manque, déclencheur. Fin d’acte : le personnage ne peut plus reculer.' },
    { title: 'Acte II — confrontation', ratio: 0.53, note: 'Escalade, tentatives, fausses solutions. Milieu : bascule irréversible.' },
    { title: 'Acte III — résolution', ratio: 0.25, note: 'Crise, choix coûteux, conséquence. Fin : la faille est affrontée ou non.' },
  ]

  return (
    <>
      <div className="page-intro">
        <h2>Aides intégrées</h2>
        <p>
          Une boussole pour débutants, un cadre de vision et d’architecture. Ces repères ne remplacent pas votre
          jugement : ils évitent seulement de tourner en rond.
        </p>
      </div>

      <Panel
        title="Boussole du débutant"
        subtitle={`${done} étape(s) sur ${STEPS.length} — le reste peut attendre`}
        actions={<Btn size="sm" variant="subtle" onClick={() => navigate('structure')}>Aller à la structure</Btn>}
      >
        <div className="stack">
          <Progress value={(done / STEPS.length) * 100} />
          <div className="checklist">
            {STEPS.map((step) => (
              <div key={step.key} className={`check-item${checks[step.key] ? ' done' : ''}`}>
                <span className="check-box" aria-hidden="true">
                  {checks[step.key] ? '✓' : ''}
                </span>
                <span>
                  <strong style={{ fontWeight: 500 }}>{step.label}</strong>
                  <span className="small muted" style={{ display: 'block' }}>{step.hint}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="grid grid-2">
        <Panel title="Vision" subtitle="Avant d’écrire, pouvoir répondre à trois questions">
          <ul className="guide-list">
            <li>
              <strong>De quoi ça parle ?</strong>
              <p>
                Une phrase concrète, sans thème : « Une réparatrice de lanternes découvre que les mémoires volées
                brûlent encore. »
              </p>
            </li>
            <li>
              <strong>Qu’est-ce qui change ?</strong>
              <p>Le personnage ne peut pas ressortir identique. Nommez la croyance qui tombe.</p>
            </li>
            <li>
              <strong>Pourquoi maintenant ?</strong>
              <p>Le déclencheur doit rendre le statu quo intenable, pas seulement désagréable.</p>
            </li>
          </ul>
          <p className="small muted">
            Votre accroche actuelle : {project?.blurb ? `« ${project.blurb} »` : 'à écrire dans la fiche du roman.'}
          </p>
        </Panel>

        <Panel title="Architecture" subtitle={`${num(wordGoal)} mots ≈ ${chapterTarget} chapitres de 2 500 mots`}>
          <div className="stack">
            {acts.map((act) => (
              <div key={act.title} className="unlock-card">
                <div className="spread">
                  <h4>{act.title}</h4>
                  <Badge tone="muted">{Math.round(act.ratio * 100)} %</Badge>
                </div>
                <p>{act.note}</p>
                <div className="small muted">
                  cible : {num(Math.round(wordGoal * act.ratio))} mots · {Math.max(1, Math.round(chapterTarget * act.ratio))} chapitres
                </div>
              </div>
            ))}
            <p className="small muted">
              Votre projet compte {chapters.length} chapitre(s) et {num(goals?.stats?.words ?? 0)} mots. Les proportions
              sont indicatives : un roman policier tient souvent en deux actes, une fresque en cinq.
            </p>
          </div>
        </Panel>
      </div>

      <div className="grid grid-2">
        <Panel title="Débloquer une scène" subtitle="Changer le problème, pas la phrase">
          <ul className="guide-list">
            <li>
              <strong>Réduire l’objectif</strong>
              <p>Écrire 200 mots de dialogue bruts, sans narration. Le style revient toujours plus tard.</p>
            </li>
            <li>
              <strong>Déplacer la scène</strong>
              <p>Le même échange dans un lieu où les personnages ne peuvent pas hausser le ton change tout.</p>
            </li>
            <li>
              <strong>Couper la fin</strong>
              <p>Terminer sur une réplique inconfortable relance plus sûrement que cent mots d’explication.</p>
            </li>
          </ul>
          <div className="form-actions">
            <Btn size="sm" variant="subtle" onClick={() => navigate('writing')}>
              Retourner au studio
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => navigate('characters')}>
              Travailler un personnage
            </Btn>
          </div>
        </Panel>

        <Panel title="Réglages de l’assistant" subtitle="Le manuscrit ne sort que si vous le décidez">
          <div className="stack">
            <p className="small muted">
              Par défaut, l’atelier fonctionne avec son moteur intégré : aucun appel réseau. Ollama et LM Studio
              restent sur votre machine. OpenAI, Claude, Gemini, Grok et OpenRouter sont distants : le passage envoyé
              quitte l’appareil.
            </p>
            <p className="assistant-note">
              Bon réflexe : commencer chaque projet avec le moteur intégré pour le style, et réserver l’IA distante aux
              reformulations ponctuelles.
            </p>
            <div className="form-actions">
              <Btn size="sm" onClick={() => navigate('settings')}>
                Configurer l’assistant
              </Btn>
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}
