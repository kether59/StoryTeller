import { Router } from 'express'
import {
  changePassword,
  checkLoginRate,
  clearLoginAttempts,
  clearSessionCookie,
  createAccount,
  createSession,
  destroySession,
  findByUsername,
  hasAccount,
  registerFailedLogin,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  validatePassword,
} from '../auth.js'
import { currentSessionExpiry } from '../auth.js'
import { wrap, badRequest, HttpError } from '../utils/http.js'
import { rateLimit } from '../utils/rateLimit.js'
import { str } from '../utils/validate.js'

const router = Router()
const loginLimit = rateLimit({ windowMs: 5 * 60_000, max: 40, message: 'Trop de tentatives de connexion.' })

function statusPayload(req) {
  return {
    hasAccount: hasAccount(),
    authenticated: Boolean(req.user),
    user: req.user ? { username: req.user.username } : null,
    expiresAt: req.user ? currentSessionExpiry(req) : null,
    sessionHours: 12,
  }
}

router.get('/status', (req, res) => {
  res.json(statusPayload(req))
})

/** Première utilisation : création du compte unique de l'atelier. */
router.post(
  '/setup',
  loginLimit,
  wrap(async (req, res) => {
    if (hasAccount()) {
      throw new HttpError(409, 'Un compte existe déjà sur cet atelier.', 'already_configured')
    }
    const username = str(req.body?.username, { required: true, max: 32, field: 'identifiant' })
    const password = str(req.body?.password, { required: true, max: 200, trim: false, field: 'mot de passe' })
    validatePassword(password)

    const user = createAccount({ username, password })
    const session = createSession(user.id)
    setSessionCookie(res, session.token)
    res.status(201).json({
      ...statusPayload({ user }),
      expiresAt: session.expiresAt,
    })
  })
)

router.post(
  '/login',
  loginLimit,
  wrap(async (req, res) => {
    const ip = req.ip ?? 'unknown'
    checkLoginRate(ip)
    if (!hasAccount()) {
      throw new HttpError(409, 'Aucun compte configuré. Créez d’abord l’atelier.', 'not_configured')
    }
    const username = str(req.body?.username, { required: true, max: 32, field: 'identifiant' })
    const password = str(req.body?.password, { required: true, max: 200, trim: false, field: 'mot de passe' })

    const user = findByUsername(username)
    if (!user || !verifyPassword(password, user.passwordHash)) {
      registerFailedLogin(ip)
      throw new HttpError(401, 'Identifiant ou mot de passe incorrect.', 'bad_credentials')
    }
    clearLoginAttempts(ip)
    const session = createSession(user.id)
    setSessionCookie(res, session.token)
    res.json({
      authenticated: true,
      user: { username: user.username },
      expiresAt: session.expiresAt,
    })
  })
)

router.post(
  '/logout',
  wrap(async (req, res) => {
    destroySession(req.sessionToken)
    clearSessionCookie(res)
    res.json({ ok: true })
  })
)

router.post(
  '/password',
  requireAuth,
  wrap(async (req, res) => {
    const current = str(req.body?.currentPassword, { required: true, max: 200, trim: false, field: 'mot de passe actuel' })
    const next = str(req.body?.newPassword, { required: true, max: 200, trim: false, field: 'nouveau mot de passe' })
    if (!next || next.length < 8) throw badRequest('Le nouveau mot de passe doit faire au moins 8 caractères.', 'weak_password')
    changePassword({ userId: req.user.id, currentPassword: current, newPassword: next })
    clearSessionCookie(res)
    res.json({ ok: true, relogin: true })
  })
)

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: { username: req.user.username }, expiresAt: currentSessionExpiry(req) })
})

export default router
