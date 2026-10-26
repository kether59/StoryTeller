/** Erreur HTTP typée : le handler global renvoie { error: { code, message } }. */
export class HttpError extends Error {
  constructor(status, message, code = 'error') {
    super(message)
    this.status = status
    this.code = code
  }
}

export const badRequest = (message, code = 'bad_request') => new HttpError(400, message, code)
export const unauthorized = (message = 'Authentification requise.') => new HttpError(401, message, 'unauthorized')
export const forbidden = (message = 'Accès refusé.') => new HttpError(403, message, 'forbidden')
export const notFound = (message = 'Ressource introuvable.') => new HttpError(404, message, 'not_found')
export const tooManyRequests = (message) => new HttpError(429, message, 'too_many_requests')
export const badGateway = (message, code = 'upstream_error') => new HttpError(502, message, code)

/** Enveloppe un handler async pour propager les rejets à Express. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
