import { newId, nowIso, db, schedulePersist } from './store.js'

/**
 * Projet de démonstration créé dans une base vierge.
 * Il sert de tutoriel vivant : chaque écran a de quoi être exploré.
 */
export function seedDemoProject() {
  const state = db()
  const projectId = newId()
  const stamp = nowIso()

  const project = {
    id: projectId,
    createdAt: stamp,
    updatedAt: stamp,
    title: 'Les Lanternes de Verre',
    genre: 'Fantasy urbaine',
    tone: 'Mélancolique et lumineux',
    synopsis:
      "Dans une ville où la lumière se conserve en lanterne, une réparatrice découvre que " +
      "certaines mémoires volées continuent de brûler. Elle doit choisir entre rendre la lumière " +
      "à ceux qui l'ont perdue et préserver le secret qui protège sa propre famille.",
    blurb:
      "Toute lumière a un propriétaire. Certaines mémoires, elles, refusent de s'éteindre.",
    wordGoal: 90_000,
    dailyGoal: 800,
    stage: 'premier-jet',
    status: 'en-cours',
    demo: true,
  }

  const actId = newId()
  const acts = [
    { id: actId, projectId, title: 'Acte I — Les lanternes basses', position: 1, summary: "Nora accepte une réparation qui l'entraîne hors du quartier des souffleurs." },
    { id: newId(), projectId, title: 'Acte II — Le verre fendu', position: 2, summary: 'La mémoire volée refait surface et contredit tout ce que Nora croyait savoir.' },
  ]

  const chapterSpecs = [
    {
      title: 'Chapitre 1 — La boutique des heures sombres',
      summary: "Présentation de Nora, de son atelier et de la règle des lanternes.",
      status: 'relu',
      pov: 'Nora Vasseur',
      location: 'Atelier de la rue Basse',
      wordGoal: 2_500,
      text:
        "La pluie tombait sur le quartier des souffleurs comme une mémoire qu'on n'arrive pas à retenir.\n\n" +
        "Nora referma la lanterne n° 4 712 et la posa sur l'établi, entre les pinces et le pot de cire noire. " +
        "La lumière, à l'intérieur, avait la couleur d'un après-midi d'été — un après-midi que personne ne " +
        "réclamerait plus.\n\n" +
        "— Elle est prête ? demanda la cliente.\n\n" +
        "— Elle est réparée, dit Nora. C'est différent.\n\n" +
        "Elle ne prit pas l'argent tout de suite. Elle attendit que la femme ait franchi la porte, que la clochette " +
        "ait cessé de vibrer, puis elle souleva le couvercle et laissa la lumière lui parler.\n\n",
    },
    {
      title: 'Chapitre 2 — Ce que le verre garde',
      summary: 'Nora découvre une mémoire qui ne lui appartient pas.',
      status: 'brouillon',
      pov: 'Nora Vasseur',
      location: 'Atelier de la rue Basse',
      wordGoal: 2_800,
      text:
        "Une lanterne ne ment pas, disait-on. Elle se tait, ce qui revient souvent au même.\n\n" +
        "Celle-ci ne se taisait pas. Depuis trois nuits, elle répétait la même scène : une femme en manteau " +
        "gris, un escalier de service, et un nom que Nora connaissait trop bien pour le prononcer à voix haute.\n\n",
    },
    {
      title: 'Chapitre 3 — Le prix des lumières',
      summary: 'Premier refus, première menace.',
      status: 'brouillon',
      pov: 'Nora Vasseur',
      location: 'Halle des souffleurs',
      wordGoal: 3_000,
      text: '',
    },
    {
      title: 'Chapitre 4 — L’escalier de service',
      summary: 'Enquête au domicile des Vasseur.',
      status: 'a-ecrire',
      pov: 'Nora Vasseur',
      location: 'Maison Vasseur',
      wordGoal: 3_000,
      text: '',
    },
  ]

  const chapters = chapterSpecs.map((spec, index) => ({
    id: newId(),
    projectId,
    actId: index < 2 ? actId : acts[1].id,
    position: index + 1,
    place: '',
    pov: spec.pov,
    ...spec,
    createdAt: stamp,
    updatedAt: stamp,
  }))

  const characterSpecs = [
    {
      name: 'Nora Vasseur',
      role: 'Protagoniste',
      archetype: 'La réparatrice',
      age: '34',
      occupation: 'Souffleuse de verre',
      description: 'Cheveux coupés court, cicatrice fine au poignet droit, tablier de cuir brûlé.',
      consciousDesire: 'Racheter l’atelier familial et vivre sans dette.',
      deepNeed: 'Accepter que réparer ne signifie pas effacer.',
      flaw: 'Elle préfère une vérité utile à une vérité juste.',
      obstacles: 'Le syndicat des souffleurs, sa sœur, sa propre mémoire lacunaire.',
      arc: 'De gardienne des apparences à archiviste des vérités.',
      traits: ['loyale', 'insomniaque', 'ironique'],
      secret: 'Elle a elle-même vendu une mémoire, à dix-sept ans.',
      color: '#e0b25a',
    },
    {
      name: 'Élias Roux',
      role: 'Allié / tentation',
      archetype: 'Le collecteur',
      age: '41',
      occupation: 'Inspecteur des lanternes',
      description: 'Manteau gris, gants toujours propres, voix basse.',
      consciousDesire: 'Faire appliquer la loi des lumières.',
      deepNeed: 'Pardonner sa propre lâcheté.',
      flaw: 'Il confond justice et propreté.',
      obstacles: 'Sa hiérarchie, ses dettes, Nora.',
      arc: 'De fonctionnaire intègre à complice lucide.',
      traits: ['méthodique', 'tendre', 'rigide'],
      secret: 'Il a falsifié un registre pour couvrir un proche.',
      color: '#7aa7c7',
    },
    {
      name: 'Margot Vasseur',
      role: 'Antagoniste intime',
      archetype: 'La sœur',
      age: '29',
      occupation: 'Conservatrice au Grand Atelier',
      description: 'Robe de verre, mains impeccables, sourire de commande.',
      consciousDesire: 'Diriger le Grand Atelier.',
      deepNeed: 'Être aimée sans être utile.',
      flaw: 'Elle monétise tout, y compris les souvenirs.',
      obstacles: 'Nora, la loi des lumières, sa propre peur du noir.',
      arc: 'Du pragmatisme au choix : sauver la ville ou sauver sa sœur.',
      traits: ['ambitieuse', 'élégante', 'froide'],
      secret: 'Elle conserve la mémoire volée de sa mère.',
      color: '#c77a9a',
    },
  ]

  const characters = characterSpecs.map((spec, index) => ({
    id: newId(),
    projectId,
    ...spec,
    description: spec.description,
    physicalDescription: spec.description,
    motivation: spec.consciousDesire,
    goal: spec.consciousDesire,
    notes: '',
    position: index,
    createdAt: stamp,
    updatedAt: stamp,
  }))

  const [nora, elias, margot] = characters

  const relationships = [
    {
      id: newId(),
      projectId,
      fromId: nora.id,
      toId: elias.id,
      fromKind: 'character',
      toKind: 'character',
      type: 'alliance',
      label: 'Méfiance mutuelle',
      intensity: 4,
      bidirectional: true,
      notes: 'Ils se disent la vérité par accident.',
    },
    {
      id: newId(),
      projectId,
      fromId: nora.id,
      toId: margot.id,
      fromKind: 'character',
      toKind: 'character',
      type: 'famille',
      label: 'Sœurs brouillées',
      intensity: 5,
      bidirectional: true,
      notes: 'Une dette de lumière entre elles.',
    },
    {
      id: newId(),
      projectId,
      fromId: elias.id,
      toId: margot.id,
      fromKind: 'character',
      toKind: 'character',
      type: 'rivalite',
      label: 'Concurrence institutionnelle',
      intensity: 3,
      bidirectional: false,
      notes: '',
    },
  ]

  const locationSpecs = [
    {
      name: 'Atelier de la rue Basse',
      category: 'Atelier',
      description: 'Boutique étroite, four de cuivre, étagères de lanternes numérotées.',
      mood: 'Chaleureux, poussiéreux, sûr',
      position: { x: 30, y: 40 },
    },
    {
      name: 'Grand Atelier',
      category: 'Institution',
      description: 'Bâtiment de verre où sont conservées les mémoires publiques.',
      mood: 'Froid, monumental, silencieux',
      position: { x: 63, y: 30 },
    },
    {
      name: 'Halle des souffleurs',
      category: 'Place publique',
      description: 'Marché aux lumières, odeur de cire et de pluie.',
      mood: 'Bruyant, bigarré',
      position: { x: 46, y: 66 },
    },
  ]

  const locations = locationSpecs.map((spec, index) => ({
    id: newId(),
    projectId,
    ...spec,
    notes: '',
    order: index,
    createdAt: stamp,
    updatedAt: stamp,
  }))

  const grimoireSpecs = [
    {
      title: 'Règle des lumières',
      category: 'règle',
      tags: ['magie', 'droit'],
      content:
        'Une lanterne ne peut contenir qu’une mémoire. Vendre une mémoire est licite, la voler ne l’est pas. ' +
        'Une lumière non réclamée s’éteint au bout de sept ans.',
    },
    {
      title: 'Le quartier des souffleurs',
      category: 'lieu',
      tags: ['ville', 'quartier'],
      content: 'Quartier bas, inondé deux fois par siècle, où se concentrent les ateliers de verre.',
    },
    {
      title: 'Inspiration — cinéma',
      category: 'inspiration',
      tags: ['ambiance', 'référence'],
      content: 'La photographie de The Master : grain, contre-jours, visages au bord du mensonge.',
    },
    {
      title: 'Le vocabulaire de la lumière',
      category: 'recherche',
      tags: ['vocabulaire'],
      content: 'Souffler, recuire, cerner, aveugler, rendre. Chaque verbe doit rester technique.',
    },
    {
      title: 'Personnage — la cliente du chapitre 1',
      category: 'personnage',
      tags: ['secondaire'],
      content: 'Femme de soixante ans, vient réparer la lumière de son mari mort. Elle paie trop.',
    },
  ]

  const grimoire = grimoireSpecs.map((spec) => ({
    id: newId(),
    projectId,
    ...spec,
    createdAt: stamp,
    updatedAt: stamp,
  }))

  const timelineSpecs = [
    { date: '1891-03-02', title: 'Incendie du premier Grand Atelier', description: 'Trois mille lanternes perdues.', kind: 'passe' },
    { date: '1899-06-14', title: 'Loi des lumières', description: 'Interdiction du vol de mémoire.', kind: 'passe' },
    { date: '1901-02-01', title: 'Début du roman', description: 'Nora répare la lanterne n° 4 712.', kind: 'recit' },
    { date: '1901-02-09', title: 'La mémoire de sa mère', description: 'Nora reconnaît l’escalier.', kind: 'recit' },
  ]

  const timeline = timelineSpecs.map((spec) => ({
    id: newId(),
    projectId,
    ...spec,
    chapterId: null,
    createdAt: stamp,
    updatedAt: stamp,
  }))

  const annotations = [
    {
      id: newId(),
      projectId,
      chapterId: chapters[0].id,
      severity: 'note',
      category: 'style',
      text: 'La métaphore de la pluie revient trois fois : garder une seule image forte.',
      resolved: false,
    },
    {
      id: newId(),
      projectId,
      chapterId: chapters[1].id,
      severity: 'alerte',
      category: 'cohérence',
      text: 'Nora dit ne plus jamais prononcer ce nom, or elle le prononce au chapitre 3.',
      resolved: false,
    },
    {
      id: newId(),
      projectId,
      chapterId: null,
      severity: 'idee',
      category: 'intrigue',
      text: 'Faire de Margot la véritable commanditaire du vol de mémoire ?',
      resolved: false,
    },
  ]

  const readerId = newId()
  const betaReaders = [
    {
      id: readerId,
      projectId,
      name: 'Camille',
      email: '',
      status: 'en-cours',
      dueDate: '',
      notes: 'Lit plutôt le soir, avance lentement.',
      createdAt: stamp,
      updatedAt: stamp,
    },
  ]

  const betaFeedback = [
    {
      id: newId(),
      projectId,
      readerId,
      chapterId: chapters[0].id,
      kind: 'remarque',
      text: 'Le début est beau mais on ne sait pas encore ce que Nora veut.',
      status: 'nouveau',
      createdAt: stamp,
      updatedAt: stamp,
    },
  ]

  const today = new Date()
  const sessions = []
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    sessions.push({
      id: newId(),
      projectId,
      date: d.toISOString().slice(0, 10),
      words: [640, 0, 1120, 810, 300, 1450, 520][6 - i] ?? 0,
      minutes: [35, 0, 55, 40, 15, 70, 25][6 - i] ?? 0,
      sprint: i % 2 === 0,
      createdAt: stamp,
    })
  }

  const unlocks = [
    { id: newId(), projectId, key: 'premier-chapitre', label: 'Premier chapitre écrit', unlockedAt: stamp },
    { id: newId(), projectId, key: 'dix-mille-mots', label: '10 000 mots au compteur', unlockedAt: stamp },
    { id: newId(), projectId, key: 'premier-personnage', label: 'Premier personnage à trois dimensions', unlockedAt: stamp },
  ]

  state.projects.push(project)
  state.chapters.push(...chapters)
  state.acts.push(...acts)
  state.characters.push(...characters)
  state.relationships.push(...relationships)
  state.locations.push(...locations)
  state.grimoire.push(...grimoire)
  state.timeline.push(...timeline)
  state.annotations.push(...annotations)
  state.betaReaders.push(...betaReaders)
  state.betaFeedback.push(...betaFeedback)
  state.sessions.push(...sessions)
  state.unlocks.push(...unlocks)
  state.activeProjectId = projectId
  schedulePersist()
  return project
}

/** Crée le projet de démonstration uniquement si l'atelier est vierge. */
export function ensureDemoProject() {
  const state = db()
  if (state.projects.length === 0) return seedDemoProject()
  return null
}
