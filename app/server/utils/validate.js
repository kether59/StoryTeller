import { badRequest } from './http.js'

/** Chaîne nettoyée et bornée. */
export function str(value, { max = 20_000, required = false, field = 'valeur', trim = true } = {}) {
  if (value === undefined || value === null) {
    if (required) throw badRequest(`Le champ « ${field} » est obligatoire.`, 'validation')
    return ''
  }
  if (typeof value !== 'string') throw badRequest(`Le champ « ${field} » doit être une chaîne.`, 'validation')
  const out = trim ? value.trim() : value
  if (required && !out) throw badRequest(`Le champ « ${field} » est obligatoire.`, 'validation')
  if (out.length > max) throw badRequest(`Le champ « ${field} » dépasse ${max} caractères.`, 'validation')
  return out
}

export function num(value, { min = -Infinity, max = Infinity, fallback = null, field = 'valeur' } = {}) {
  if (value === undefined || value === null || value === '') return fallback
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) throw badRequest(`Le champ « ${field} » doit être un nombre.`, 'validation')
  if (n < min || n > max) {
    throw badRequest(`Le champ « ${field} » doit être compris entre ${min} et ${max}.`, 'validation')
  }
  return n
}

export function oneOf(value, allowed, { fallback, field = 'valeur' } = {}) {
  if (value === undefined || value === null || value === '') {
    if (fallback !== undefined) return fallback
    throw badRequest(`Le champ « ${field} » est obligatoire.`, 'validation')
  }
  if (!allowed.includes(value)) {
    throw badRequest(`Valeur invalide pour « ${field} ».`, 'validation')
  }
  return value
}

export function strList(value, { max = 24, maxLen = 60, field = 'liste' } = {}) {
  if (value === undefined || value === null) return []
  const arr = Array.isArray(value) ? value : String(value).split(',')
  const clean = arr
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
  if (clean.length > max) throw badRequest(`Trop d'éléments dans « ${field} » (max ${max}).`, 'validation')
  return [...new Set(clean.map((v) => v.slice(0, maxLen)))]
}

export function bool(value, fallback = false) {
  if (value === undefined || value === null) return fallback
  return value === true || value === 'true' || value === 1 || value === '1'
}

/** Identifiant de collection : UUID ou id seedé, jamais de traversée de chemin. */
export function isSafeId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)
}

export function requireId(id) {
  if (!isSafeId(id)) throw badRequest('Identifiant invalide.', 'validation')
  return id
}
