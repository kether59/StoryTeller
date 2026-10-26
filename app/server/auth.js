import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { AUTH_FILE, COOKIE_NAME, DATA_DIR, SESSION_TTL_MS, isProduction } from './config.js'
import { HttpError, unauthorized } from './utils/http.js'

/**
 * Authentification locale, sans dépendance externe.
 *
 * - Mot de passe : scrypt + sel aléatoire, comparaison à temps constant.
 * - Session : jeton aléatoire 256 bits, cookie HTTP-only signé (HMAC-SHA256),
 *   expiration après 12 heures côté serveur ET côté navigateur.
 * - Les sessions vivent en mémoire : un redémarrage déconnecte tout le monde.
 */

const SCRYPT_KEYLEN = 64
const COOKIE_MAX_AGE = Math.floor(SESSION_TTL_MS / 1000)

let cachedAuth = null
const sessions = new Map()

/* ── Fichier d'authentification ─────────────────────────────────── */

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 })
}

function readAuthFile() {
  ensureDir()
  if (!fs.existsSync(AUTH_FILE)) return null
  try {
    return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'))
  } catch (err) {
    console.error('[auth] fichier illisible', err.message)
    return null
  }
}

function writeAuthFile(data) {
  ensureDir()
  const tmp = path.join(DATA_DIR, `.auth.${process.pid}.tmp`)
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 })
  fs.renameSync(tmp, AUTH_FILE)
}

function generateSecret() {
  return crypto.randomBytes(64).toString('base64url')
}

export function authState() {
  if (cachedAuth) return cachedAuth
  const fromFile = readAuthFile()
  const secret = process.env.SESSION_SECRET || fromFile?.secret || generateSecret()
  cachedAuth = {
    users: Array.isArray(fromFile?.users) ? fromFile.users : [],
    secret,
    setupMode: fromFile?.setupMode ?? true,
  }
  // Persiste le secret généré pour que les cookies survivent à un redémarrage.
  if (!fromFile?.secret && !process.env.SESSION_SECRET) {
    writeAuthFile({ ...cachedAuth })
  }
  return cachedAuth
}

/* ── Mots de passe ──────────────────────────────────────────────── */

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const [algo, salt, hash] = stored.split('$')
  if (algo !== 'scrypt' || !salt || !hash) return false
  const candidate = crypto.scryptSync(password, salt, SCRYPT_KEYLEN)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return crypto.timingSafeEqual(candidate, expected)
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'Le mot de passe doit contenir au moins 8 caractères.', 'weak_password')
  }
  if (password.length > 200) {
    throw new HttpError(400, 'Mot de passe trop long (200 caractères maximum).', 'weak_password')
  }
  return password
}

/* ── Comptes ────────────────────────────────────────────────────── */

export function userCount() {
  return authState().users.length
}

export function hasAccount() {
  return userCount() > 0
}

export function findByUsername(username) {
  const needle = String(username ?? '').trim().toLowerCase()
  return authState().users.find((u) => u.username.toLowerCase() === needle) ?? null
}

export function createAccount({ username, password }) {
  const state = authState()
  const clean = String(username ?? '').trim()
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(clean)) {
    throw new HttpError(
      400,
      'Identifiant invalide : 3 à 32 caractères (lettres, chiffres, . _ -).',
      'invalid_username'
    )
  }
  validatePassword(password)
  if (findByUsername(clean)) throw new HttpError(409, 'Cet identifiant existe déjà.', 'user_exists')

  const user = {
    id: crypto.randomUUID(),
    username: clean,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  }
  state.users.push(user)
  state.setupMode = false
  writeAuthFile({ users: state.users, secret: state.secret, setupMode: false })
  return { id: user.id, username: user.username }
}

export function changePassword({ userId, currentPassword, newPassword }) {
  const state = authState()
  const user = state.users.find((u) => u.id === userId)
  if (!user) throw unauthorized()
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    throw new HttpError(400, 'Mot de passe actuel incorrect.', 'bad_credentials')
  }
  validatePassword(newPassword)
  user.passwordHash = hashPassword(newPassword)
  state.users = state.users.map((u) => (u.id === user.id ? user : u))
  writeAuthFile({ users: state.users, secret: state.secret, setupMode: false })
  // Toutes les sessions du compte sont invalidées : il faut se reconnecter.
  for (const [token, session] of sessions) {
    if (session.userId === user.id) sessions.delete(token)
  }
}

/* ── Cookies signés ─────────────────────────────────────────────── */

export function parseCookies(header = '') {
  const out = {}
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    const key = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (!key) continue
    out[key] = decodeURIComponent(value)
  }
  return out
}

function sign(token) {
  return crypto.createHmac('sha256', authState().secret).update(token).digest('base64url')
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a))
  const bufB = Buffer.from(String(b))
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function setSessionCookie(res, token) {
  const value = `${token}.${sign(token)}`
  const parts = [
    `${COOKIE_NAME}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${COOKIE_MAX_AGE}`,
  ]
  if (isProduction) parts.push('Secure')
  res.append('Set-Cookie', parts.join('; '))
}

export function clearSessionCookie(res) {
  res.append('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`)
}

/* ── Sessions ───────────────────────────────────────────────────── */

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url')
  const expiresAt = Date.now() + SESSION_TTL_MS
  sessions.set(token, { userId, createdAt: Date.now(), expiresAt })
  return { token, expiresAt }
}

export function destroySession(token) {
  if (token) sessions.delete(token)
}

export function sessionFromRequest(req) {
  const raw = parseCookies(req.headers.cookie ?? '')[COOKIE_NAME]
  if (!raw) return null
  const index = raw.lastIndexOf('.')
  if (index <= 0) return null
  const token = raw.slice(0, index)
  const signature = raw.slice(index + 1)
  if (!safeEqual(signature, sign(token))) return null

  const session = sessions.get(token)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token)
    return null
  }

  const auth = authState()
  const user = auth.users.find((u) => u.id === session.userId)
  if (!user) {
    sessions.delete(token)
    return null
  }
  return { token, user: { id: user.id, username: user.username }, expiresAt: session.expiresAt }
}

/** Middleware : attache req.user si une session valide existe. */
export function attachUser(req, _res, next) {
  const session = sessionFromRequest(req)
  if (session) {
    req.user = session.user
    req.sessionToken = session.token
    req.sessionExpiresAt = session.expiresAt
  }
  next()
}

/** Middleware : refuse les requêtes non authentifiées (API). */
export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized())
  next()
}

export function currentSessionExpiry(req) {
  return req.sessionExpiresAt ?? null
}

/* ── Limitation de tentatives ───────────────────────────────────── */

const attempts = new Map()
const WINDOW_MS = 5 * 60 * 1000
const MAX_ATTEMPTS = 8

export function checkLoginRate(ip) {
  const now = Date.now()
  const entry = attempts.get(ip)
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 0, resetAt: now + WINDOW_MS })
    return
  }
  if (entry.count >= MAX_ATTEMPTS) {
    throw new HttpError(
      429,
      'Trop de tentatives. Réessayez dans quelques minutes.',
      'too_many_attempts'
    )
  }
}

export function registerFailedLogin(ip) {
  const now = Date.now()
  const entry = attempts.get(ip)
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return
  }
  entry.count += 1
}

export function clearLoginAttempts(ip) {
  attempts.delete(ip)
}

/** Nettoyage périodique des sessions expirées. */
setInterval(() => {
  const now = Date.now()
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token)
  }
}, 10 * 60 * 1000).unref()

/** Utile pour les tests : remise à zéro complète. */
export function __resetAuthForTests() {
  sessions.clear()
  attempts.clear()
  cachedAuth = null
}
