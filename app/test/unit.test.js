import test from 'node:test'
import assert from 'node:assert/strict'

import {
  analyseText,
  extractFromText,
  integratedComplete,
  rewriteText,
  splitSentences,
  storyBeats,
  wordCount,
} from '../server/ai/integrated.js'
import { str, num, oneOf, strList, isSafeId, requireId } from '../server/utils/validate.js'
import { hashPassword, verifyPassword, validatePassword } from '../server/auth.js'

test('comptage de mots simple', () => {
  assert.equal(wordCount(''), 0)
  assert.equal(wordCount('La pluie tombe.'), 3)
  assert.equal(wordCount("Nora n'aime pas l’orage, dit-elle."), 5)
})

test('découpage des phrases respecte la ponctuation française', () => {
  const sentences = splitSentences('Il pleut. Elle sort ! Pourquoi ? « Viens », dit-il.')
  assert.equal(sentences.length, 4)
  assert.ok(sentences[0].startsWith('Il pleut'))
})

test('reformulation sobre retire les béquilles sans casser la phrase', () => {
  const { text } = rewriteText('Il y avait un peu de silence, et soudain un bruit vraiment fort.', 'sobre')
  assert.ok(!/un peu de/.test(text))
  assert.ok(!/soudain/.test(text))
  assert.match(text, /un silence/)
})

test('reformulation rythme coupe les phrases trop longues', () => {
  const long =
    'Il marchait dans la rue, mais il ne savait pas où aller, car la ville avait changé, et les enseignes ne correspondaient plus à ses souvenirs, ce qui le laissait désemparé.'
  const { text } = rewriteText(long, 'rythme')
  assert.ok(text.length > 0)
  assert.ok(splitSentences(text).length >= 2)
})

test('analyse de style repère les répétitions', () => {
  const text =
    'La lanterne brillait. La lanterne tremblait. La lanterne chantait. La lanterne brûlait. La lanterne tombait. La lanterne se brisait.'
  const analysis = analyseText(text)
  assert.ok(analysis.stats.words > 10)
  assert.ok(analysis.issues.some((issue) => issue.category === 'répétition'))
  assert.ok(analysis.score <= 100 && analysis.score >= 15)
})

test('analyse prévient sur les répliques au tiret simple', () => {
  const analysis = analyseText('- Bonjour, dit-il.\n- Bonsoir.\nLa nuit tombait.')
  assert.ok(analysis.issues.some((issue) => issue.category === 'typographie'))
})

test('extraction repère personnages, lieux et chronologie', () => {
  const found = extractFromText(
    'Nora referma la lanterne. Élias Roux attendait près de la rue Basse. En 1901, la loi des lumières interdisait le vol de mémoire.'
  )
  const names = found.characters.map((character) => character.name)
  assert.ok(names.some((name) => name.includes('Nora')))
  assert.ok(names.some((name) => name.includes('Élias')))
  assert.ok(found.locations.some((place) => /rue Basse/i.test(place.name)))
  assert.ok(found.timeline.some((event) => event.when === '1901'))
})

test('moteur intégré répond sans réseau', () => {
  const reply = integratedComplete('Écris-moi une scène.', {}, {})
  assert.ok(reply.includes('hors ligne'))
})

test('les relances sont déterministes pour une même graine', () => {
  assert.deepEqual(storyBeats(42, 3), storyBeats(42, 3))
  assert.equal(storyBeats(42, 3).length, 3)
})

test('validation : chaînes, nombres, énumérations, identifiants', () => {
  assert.equal(str('  titre  ', { required: true }), 'titre')
  assert.throws(() => str('', { required: true, field: 'titre' }), /obligatoire/)
  assert.equal(num('12', { min: 0, max: 20 }), 12)
  assert.throws(() => num(30, { min: 0, max: 20, field: 'score' }), /entre/)
  assert.equal(oneOf('', ['a', 'b'], { fallback: 'a' }), 'a')
  assert.throws(() => oneOf('z', ['a', 'b']), /invalide/i)
  assert.deepEqual(strList('a, b, a'), ['a', 'b'])
  assert.ok(isSafeId('abc-123_X'))
  assert.ok(!isSafeId('../etc/passwd'))
  assert.throws(() => requireId('a/b'), /invalide/i)
})

test('mots de passe : scrypt, sel unique, vérification', () => {
  const first = hashPassword('plume-de-nuit-2026')
  const second = hashPassword('plume-de-nuit-2026')
  assert.notEqual(first, second)
  assert.ok(verifyPassword('plume-de-nuit-2026', first))
  assert.ok(!verifyPassword('mauvais', first))
  assert.throws(() => validatePassword('court'), /8 caractères/)
})
