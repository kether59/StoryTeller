/**
 * Moteur intégré, 100 % hors ligne.
 *
 * Il ne s'agit pas d'un modèle de langage : c'est un jeu d'heuristiques
 * éditoriales (nettoyage de style, statistiques, extraction de noms propres,
 * repérages de tics d'écriture) qui fonctionne sans réseau, sans clé et sans
 * envoyer une seule ligne du manuscrit ailleurs. Les fonctions sont
 * déterministes, donc faciles à tester.
 */

const FILLERS = [
  'en fait', 'un peu', 'vraiment', 'tout à fait', 'assez', 'complètement',
  'absolument', 'soudain', 'soudainement', 'pratiquement', 'quasiment',
  'littéralement', 'carrément', 'plutôt', 'juste', 'simplement', 'd’une certaine manière',
]

const HEAVY_FORMULAS = [
  [/\bafin de\b/gi, 'pour'],
  [/\bdans le but de\b/gi, 'pour'],
  [/\bde manière à\b/gi, 'pour'],
  [/\bau niveau de\b/gi, 'dans'],
  [/\bdans la mesure où\b/gi, 'puisque'],
  [/\btout d’abord\b/gi, 'd’abord'],
  [/\bil est important de noter que\b/gi, ''],
  [/\bil est à noter que\b/gi, ''],
  [/\bforce est de constater que\b/gi, ''],
  [/\bse mettre à\b/gi, 'commencer'],
  [/\bse mit à\b/gi, 'commença à'],
  [/\bfaire en sorte que\b/gi, 'faire que'],
  [/\bun certain nombre de\b/gi, 'plusieurs'],
  [/\bla plupart des\b/gi, 'la plupart des'],
]

const WEAK_VERBS = [
  [/\bse dirigea vers\b/gi, 'rejoignit'],
  [/\bfit un pas vers\b/gi, 'avança vers'],
  [/\bavait l’air de\b/gi, 'semblait'],
  [/\bavait envie de\b/gi, 'voulait'],
  [/\bavait peur de\b/gi, 'craignait'],
  [/\bavait besoin de\b/gi, 'lui fallait'],
  [/\bporta son regard sur\b/gi, 'regarda'],
  [/\bposa son regard sur\b/gi, 'regarda'],
  [/\bmit fin à\b/gi, 'interrompit'],
]

const FILTER_WORDS = [
  'vit', 'voyait', 'sentit', 'sentait', 'entendit', 'entendait', 'remarqua',
  'remarquait', 'pensa', 'pensait', 'réalisa', 'semblait', 'paraissait',
  'décida', 'songea',
]

const STOPWORDS = new Set(
  `au aux avec ce ces dans de des du elle en et eux il ils je la le les leur lui ma mais me même mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous y à d l c j n s t m été être avoir avait avait eu fait faisait comme plus moins très bien tout tous toute toutes sans sous entre vers chez avant après quand alors donc car si non oui cela ceci ça ceux celle celles celui dont où chaque plusieurs quelque quelques autre autres après avoir`.split(
    /\s+/
  )
)

const SAFE_NAME_WORDS = new Set(
  `Il Elle Ils Elles Je Tu Nous Vous On Le La Les Un Une Des Du De Ce Cet Cette Ces Mon Ma Mes Ton Ta Tes Son Sa Ses Notre Nos Votre Vos Leur Leurs Oui Non Mais Or Donc Car Ni Et Puis Enfin Alors Soudain Parfois Souvent Toujours Jamais Rien Personne Chaque Toute Tous Toutes Après Avant Depuis Pendant Lorsque Quand Comme Si Dans Sur Sous Vers Chez Sans Pour Avec Par Malgré Selon Entre Contre Celle Celui Ceux Première Premier Dernier Dernière Plusieurs Quelques Autre Autres Aujourd Là Ici Voici Voilà`.split(
    /\s+/
  )
)

/* ── Utilitaires texte ──────────────────────────────────────────── */

export function splitSentences(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…»])\s+(?=[A-ZÀ-Ý«"“])/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function words(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFC')
    .match(/[\p{L}\p{N}’'-]+/gu) ?? []
}

export function wordCount(text) {
  return words(text).filter((w) => w.replace(/[’'-]/g, '').length > 0).length
}

function sentencesStats(text) {
  const list = splitSentences(text)
  const lengths = list.map((s) => wordCount(s)).filter((n) => n > 0)
  const total = lengths.reduce((a, b) => a + b, 0)
  const avg = lengths.length ? total / lengths.length : 0
  return { count: lengths.length, avg, max: lengths.length ? Math.max(...lengths) : 0 }
}

function capitalise(sentence) {
  return sentence.replace(/^([a-zà-ÿ])/, (c) => c.toUpperCase())
}

function tidy(text) {
  return text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?»])/g, '$1')
    .replace(/([«(])\s+/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim()
}

/** Coupe les phrases trop longues aux conjonctions de coordination. */
function splitLongSentences(text, limit = 28) {
  return text
    .split(/\n\n+/)
    .map((paragraph) =>
      splitSentences(paragraph)
        .map((sentence) => {
          if (wordCount(sentence) <= limit) return sentence
          return sentence
            .replace(/,\s+(mais|et|car|parce que|puisque|alors que)\s+/gi, (match, conjunction) => `. ${capitalise(conjunction)} `)
            .replace(/;\s+/g, '. ')
        })
        .join(' ')
    )
    .join('\n\n')
}

/* ── Réécriture locale ──────────────────────────────────────────── */

export const REWRITE_STYLES = {
  sobre: 'Sobre et resserré',
  rythme: 'Rythme et respiration',
  sensoriel: 'Ancrage sensoriel',
  direct: 'Voix active, plus directe',
}

export function rewriteText(text, style = 'sobre') {
  let out = String(text ?? '')
  const notes = []

  if (style === 'sobre' || style === 'sensoriel') {
    out = out.replace(/\bun peu de\s+/gi, 'un ')
    out = out.replace(/\bun peu d’/gi, 'de l’')
    out = out.replace(/\b(un|une)\s+(vraiment|assez|plutôt)\s+/gi, '$1 ')
    for (const filler of FILLERS) {
      const re = new RegExp(`(^|[\\s,])(${filler})(?=[\\s,.;:!?]|$)`, 'gi')
      out = out.replace(re, '$1')
    }
    out = out.replace(/\s+([,.;:!?])/g, '$1').replace(/,\s*,/g, ',')
    notes.push('Béquilles retirées : « un peu », « vraiment », « soudain »… quand elles n’apportaient rien.')
    for (const [re, replacement] of HEAVY_FORMULAS) out = out.replace(re, replacement)
    for (const [re, replacement] of WEAK_VERBS) out = out.replace(re, replacement)
    notes.push('Formules lourdes et verbes faibles remplacés par des verbes d’action.')
  }

  if (style === 'rythme') {
    const before = sentencesStats(out)
    out = splitLongSentences(out, 24)
    const after = sentencesStats(out)
    if (before.max > 24) notes.push(`Phrases longues scindées (la plus longue passait de ${before.max} à ${after.max} mots).`)
    else notes.push('Aucune phrase ne dépassait 24 mots : le rythme est déjà tenu.')
    out = out.replace(/\b(vraiment|absolument|totalement|complètement)\b/gi, '')
    notes.push('Adverbes de degré supprimés pour laisser le verbe porter l’intensité.')
  }

  if (style === 'direct') {
    out = out.replace(/\b(?:a|ont|avait|avaient|fut|furent) été ([\p{L}’-]+) par ([\p{L}’ -]+?)([.,;!?])/gu, '$2$1$3')
    out = out.replace(/\bil y a\b/gi, 'il existe')
    out = out.replace(/\bse mit à\b/gi, 'commença à')
    out = out.replace(/\ba été\b/gi, 'fut')
    notes.push('Tournures passives retournées quand c’était possible (vérifier le sens).')
    notes.push('Vérifiez les phrases où « il y a » portait un sens temporel.')
  }

  if (style === 'sensoriel') {
    const suggestions = sensoryPrompts(out)
    notes.push(...suggestions)
  }

  out = tidy(out)
  return { text: capitalise(out), notes }
}

function sensoryPrompts(text) {
  const suggestions = []
  const hasSound = /\b(bruit|voix|silence|écho|grince|claque|murmur|souffl)/i.test(text)
  const hasSmell = /\b(odeur|parfum|senteur|fumée|cire|poussière)/i.test(text)
  const hasTouch = /\b(froid|chaud|rugueux|lisse|humide|sec|brûl)/i.test(text)
  if (!hasSound) suggestions.push('Ajouter un son précis (un objet, une voix, un silence qui se casse).')
  if (!hasSmell) suggestions.push('Glisser une odeur : c’est le sens le plus rapide à ancrer.')
  if (!hasTouch) suggestions.push('Donner une sensation de matière sous les doigts du personnage.')
  if (!suggestions.length) suggestions.push('Les cinq sens sont sollicités : garder la sobriété.')
  return suggestions
}

/* ── Analyse de cohérence et de style ───────────────────────────── */

export function analyseText(text, { knownCharacters = [], pov = '' } = {}) {
  const clean = String(text ?? '')
  const allWords = words(clean)
  const totalWords = allWords.length
  const issues = []

  if (totalWords === 0) {
    return {
      stats: { words: 0, sentences: 0, avgSentence: 0, paragraphs: 0, dialogueRatio: 0 },
      score: 0,
      issues: [{ severity: 'info', category: 'contenu', message: 'Chapitre vide : rien à analyser.' }],
    }
  }

  const { count: sentenceCount, avg } = sentencesStats(clean)
  const paragraphs = clean.split(/\n\s*\n/).filter((p) => p.trim()).length
  const dialogueLines = clean.split('\n').filter((l) => /^\s*[—–-]\s|^\s*«/.test(l)).length
  const dialogueRatio = Math.round((dialogueLines / Math.max(1, clean.split('\n').filter(Boolean).length)) * 100)

  // 1. Répétitions lexicales
  const freq = new Map()
  for (const w of allWords) {
    if (w.length < 4 || STOPWORDS.has(w)) continue
    freq.set(w, (freq.get(w) ?? 0) + 1)
  }
  const repeated = [...freq.entries()]
    .filter(([, n]) => n >= 5 && n / totalWords > 0.012)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
  for (const [word, n] of repeated) {
    issues.push({
      severity: n / totalWords > 0.025 ? 'alerte' : 'note',
      category: 'répétition',
      message: `« ${word} » revient ${n} fois (${((n / totalWords) * 100).toFixed(1)} % du texte).`,
      excerpt: excerptAround(clean, word),
    })
  }

  // 2. Phrases trop longues
  const longSentences = splitSentences(clean).filter((s) => wordCount(s) > 40)
  if (longSentences.length) {
    issues.push({
      severity: longSentences.length > 3 ? 'alerte' : 'note',
      category: 'rythme',
      message: `${longSentences.length} phrase(s) de plus de 40 mots.`,
      excerpt: longSentences[0].slice(0, 180),
    })
  }

  // 3. Adverbes en -ment
  const adverbs = allWords.filter((w) => w.endsWith('ment') && w.length > 6)
  if (adverbs.length / Math.max(1, totalWords) > 0.02) {
    issues.push({
      severity: 'note',
      category: 'style',
      message: `${adverbs.length} adverbes en -ment : beaucoup pour ${totalWords} mots.`,
      excerpt: adverbs.slice(0, 6).join(', '),
    })
  }

  // 4. Verbes filtre (focalisation)
  const filters = allWords.filter((w) => FILTER_WORDS.includes(w))
  if (filters.length >= 4) {
    issues.push({
      severity: 'note',
      category: 'point de vue',
      message: `${filters.length} verbes de perception ou de pensée (vit, sentit, pensa…). Le point de vue peut être plus direct.`,
      excerpt: excerptAround(clean, filters[0]),
    })
  }

  // 5. Typographie des dialogues
  const badDialogue = clean.split('\n').filter((l) => /^\s*-\s/.test(l)).length
  if (badDialogue) {
    issues.push({
      severity: 'info',
      category: 'typographie',
      message: `${badDialogue} réplique(s) ouverte(s) par un tiret simple : en français, on utilise le tiret cadratin (—) ou les guillemets « ».`,
    })
  }

  // 6. Mélange de temps
  const passeSimple = (clean.match(/\b(fut|furent|prit|dit|regarda|pensa|vit|vint|partit|sourit)\b/gi) ?? []).length
  const imparfait = (clean.match(/\b(était|étaient|avait|avaient|semblait|regardait|pensait)\b/gi) ?? []).length
  if (passeSimple > 2 && imparfait > 2) {
    issues.push({
      severity: 'info',
      category: 'temps',
      message: 'Passé simple et imparfait cohabitent : vérifier que c’est un choix narratif et non un glissement.',
    })
  }

  // 7. Personnages connus non présents
  const mentioned = knownCharacters.filter((name) =>
    name.length > 2 && clean.toLowerCase().includes(name.toLowerCase())
  )
  if (pov && !mentionsName(clean, pov)) {
    issues.push({
      severity: 'info',
      category: 'point de vue',
      message: `Le point de vue annoncé est « ${pov} », mais son nom n’apparaît pas dans le chapitre.`,
    })
  }

  // 8. Ponctuation finale de paragraphe
  const noEnd = clean.split(/\n\s*\n/).filter((p) => p.trim() && !/[.!?…»"”]\s*$/.test(p.trim()))
  if (noEnd.length) {
    issues.push({
      severity: 'info',
      category: 'typographie',
      message: `${noEnd.length} paragraphe(s) sans ponctuation finale.`,
    })
  }

  // Score : 100 pénalisé par les alertes, plancher à 15
  const penalty = issues.reduce((acc, i) => acc + (i.severity === 'alerte' ? 12 : i.severity === 'note' ? 5 : 2), 0)
  const score = Math.max(15, Math.min(100, 100 - penalty))

  return {
    stats: {
      words: totalWords,
      sentences: sentenceCount,
      avgSentence: Number(avg.toFixed(1)),
      paragraphs,
      dialogueRatio,
      uniqueWords: freq.size,
    },
    score,
    issues,
    mentionedCharacters: mentioned,
  }
}

function mentionsName(text, name) {
  const first = name.split(/\s+/)[0]
  return new RegExp(`\\b${escapeRe(first)}\\b`, 'i').test(text)
}

function excerptAround(text, needle) {
  const index = text.toLowerCase().indexOf(String(needle).toLowerCase())
  if (index === -1) return ''
  const start = Math.max(0, index - 50)
  return `…${text.slice(start, index + 90).trim()}…`
}

function escapeRe(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/* ── Extraction d'éléments ──────────────────────────────────────── */

const PLACE_HINTS = /^(rue|avenue|place|boulevard|chemin|quartier|ville|village|château|forêt|montagne|rivière|mer|port|gare|temple|église|cathédrale|marché|halle|atelier|maison|palais|tour|île|vallée|désert|camp|école|université|bibliothèque|taverne|auberge)\b/i

export function extractFromText(text) {
  const clean = String(text ?? '')
  const sentences = splitSentences(clean)

  const nameCounts = new Map()
  const placeCounts = new Map()
  const timeline = []
  const lore = []

  for (const sentence of sentences) {
    // Noms propres : capitalisés, pas en début de phrase, hors mots outils.
    const tokens = sentence.split(/\s+/)
    for (let i = 0; i < tokens.length; i += 1) {
      const raw = tokens[i].replace(/^[«"'([—–-]+|[.,;:!?»"')\]]+$/g, '').trim()
      if (!raw || raw.length < 3) continue
      const isCapitalised = /^[A-ZÀ-Ý][a-zà-ÿ'’-]+$/.test(raw)
      if (!isCapitalised) continue
      if (SAFE_NAME_WORDS.has(raw) || STOPWORDS.has(raw.toLowerCase())) continue

      // Nom composé (Prénom Nom)
      const next = tokens[i + 1]?.replace(/[.,;:!?»]/g, '')
      if (next && /^[A-ZÀ-Ý][a-zà-ÿ'’-]+$/.test(next) && !SAFE_NAME_WORDS.has(next)) {
        const full = `${raw} ${next}`
        nameCounts.set(full, (nameCounts.get(full) ?? 0) + 1)
        i += 1
        continue
      }

      const previous = tokens[i - 1]?.toLowerCase().replace(/[^\p{L}’'-]/gu, '') ?? ''
      if (!PLACE_HINTS.test(raw) && previous && PLACE_HINTS.test(previous) && /^(rue|avenue|place|boulevard|chemin|quartier|château|forêt|rivière|mer|port|gare|temple|église|halle|atelier|maison|palais|tour|île|vallée)$/.test(previous)) {
        const name = `${previous.charAt(0).toUpperCase()}${previous.slice(1)} ${raw}`
        placeCounts.set(name, (placeCounts.get(name) ?? 0) + 1)
        continue
      }

      if (PLACE_HINTS.test(raw)) {
        // Lieu composé : « Halle des souffleurs », « rue Basse ».
        const rest = tokens.slice(i + 1, i + 3).join(' ').replace(/[.,;:!?»]/g, '')
        const compound = rest.match(/^(de |du |des |d’|de la |la |le |les )?([\p{L}’'-]+)/u)
        const suffix = compound?.[1] && compound?.[2] ? `${compound[1]}${compound[2]}` : ''
        const name = suffix ? `${raw} ${suffix}` : raw
        placeCounts.set(name, (placeCounts.get(name) ?? 0) + 1)
      } else {
        nameCounts.set(raw, (nameCounts.get(raw) ?? 0) + 1)
      }
    }

    // Chronologie : années, dates, marqueurs temporels
    const year = sentence.match(/\b(1[0-9]{3}|20[0-9]{2})\b/)
    const marker = sentence.match(
      /\b(la nuit suivante|le lendemain|trois jours plus tard|quelques jours plus tard|des années plus tard|ce jour-là|au matin|le soir même)\b/i
    )
    if (year || marker) {
      timeline.push({
        when: year ? year[1] : marker[1],
        event: sentence.replace(/\s+/g, ' ').slice(0, 160),
      })
    }

    // Univers : règles explicites
    if (/\b(règle|loi|interdit|obligatoire|ne peut|ne doivent|magie|pouvoir|système)\b/i.test(sentence)) {
      lore.push({ title: sentence.slice(0, 70), category: 'règle', excerpt: sentence.slice(0, 220) })
    }
  }

  for (const placeName of placeCounts.keys()) {
    const head = placeName.split(' ')[0]
    if (nameCounts.has(head)) nameCounts.delete(head)
  }

  const characters = [...nameCounts.entries()]
    .filter(([, n]) => n >= 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([name, mentions]) => ({ name, mentions }))

  const places = [...placeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([name, mentions]) => ({ name, mentions }))

  return { characters, locations: places, timeline: timeline.slice(0, 20), lore: lore.slice(0, 10) }
}

/* ── Relances d'écriture ────────────────────────────────────────── */

const BEAT_PROMPTS = [
  'Faites entrer un personnage qui ne devrait pas être là.',
  'Retirez au personnage principal l’objet ou l’allié sur lequel il comptait.',
  'Révélez une information que le lecteur sait déjà et que le personnage ignore.',
  'Déplacez la scène dans un lieu où le personnage n’a pas le droit d’être.',
  'Faites dire à un personnage le contraire de ce qu’il pense.',
  'Terminez la scène une réplique plus tôt que prévu.',
  'Ajoutez une conséquence matérielle : de l’argent, du temps, un objet cassé.',
  'Faites en sorte que la scène coûte quelque chose que le personnage ne peut pas récupérer.',
]

export function storyBeats(seed = Date.now(), count = 3) {
  const start = Math.abs(Number(seed) || 0) % BEAT_PROMPTS.length
  return Array.from({ length: Math.min(count, BEAT_PROMPTS.length) }, (_, i) => BEAT_PROMPTS[(start + i) % BEAT_PROMPTS.length])
}

/* ── Point d'entrée ─────────────────────────────────────────────── */

export function integratedComplete(prompt, _cfg, task = {}) {
  switch (task.kind) {
    case 'rewrite': {
      const result = rewriteText(task.text, task.style)
      const notes = result.notes.map((n) => `• ${n}`).join('\n')
      return `${result.text}\n\n— Pistes du moteur intégré —\n${notes}`
    }
    case 'extract': {
      return JSON.stringify(extractFromText(task.text))
    }
    case 'consistency': {
      return JSON.stringify(analyseText(task.text, task.options ?? {}))
    }
    case 'brainstorm': {
      return storyBeats(task.seed ?? Date.now(), task.count ?? 3).map((b, i) => `${i + 1}. ${b}`).join('\n')
    }
    default:
      return (
        'Le moteur intégré fonctionne hors ligne : il resserre le style, relève les répétitions ' +
        'et propose des relances, mais il n’écrit pas de texte à votre place.\n\n' +
        'Pour une reformulation générative, choisissez un modèle local (Ollama, LM Studio) ' +
        'ou un fournisseur distant dans les réglages de l’assistant.\n\n' +
        `Demande reçue : ${String(prompt).slice(0, 200)}`
      )
  }
}
