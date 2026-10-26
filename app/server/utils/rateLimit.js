import { tooManyRequests } from './http.js'

/** Limiteur en mémoire, par adresse IP, fenêtre glissante simple. */
export function rateLimit({ windowMs = 60_000, max = 30, message = 'Trop de requêtes, patientez un instant.' } = {}) {
  const hits = new Map()

  setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of hits) {
      if (entry.resetAt < now) hits.delete(key)
    }
  }, windowMs).unref()

  return (req, _res, next) => {
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown'
    const now = Date.now()
    const entry = hits.get(key)
    if (!entry || entry.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs })
      return next()
    }
    entry.count += 1
    if (entry.count > max) return next(tooManyRequests(message))
    next()
  }
}
