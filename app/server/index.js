import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { HOST, PORT, WEB_DIST, DATA_DIR, isProduction } from './config.js'
import apiRoutes from './routes/index.js'
import { attachUser, requireAuth, hasAccount } from './auth.js'
import { HttpError } from './utils/http.js'
import { flushNow, loadState } from './store.js'
import { ensureDemoProject } from './seed.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  app.use(express.json({ limit: '4mb' }))
  app.use(express.urlencoded({ extended: false, limit: '64kb' }))

  // En-têtes de sécurité. La politique d'encadrement autorise l'aperçu
  // proxifié, sans jamais autoriser l'injection de scripts externes.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "frame-ancestors 'self' https://*.e2b.app",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
    )
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    next()
  })

  app.use(attachUser)

  // Toute l'API métier est protégée, sauf l'authentification et la santé.
  const PUBLIC_PREFIXES = ['/api/auth', '/api/health']
  app.use('/api', (req, res, next) => {
    if (PUBLIC_PREFIXES.some((prefix) => req.path.startsWith(prefix.replace('/api', '')))) return next()
    return requireAuth(req, res, next)
  })

  app.use('/api', apiRoutes)

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Point d’API inconnu.' } })
  })

  // Front statique (build Vite) + repli SPA.
  if (fs.existsSync(path.join(WEB_DIST, 'index.html'))) {
    app.use(
      express.static(WEB_DIST, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-store')
          else res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        },
      })
    )
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next()
      res.setHeader('Cache-Control', 'no-store')
      res.sendFile(path.join(WEB_DIST, 'index.html'))
    })
  } else {
    app.get('/', (_req, res) => {
      res
        .status(200)
        .type('html')
        .send(
          '<h1>StoryTeller</h1><p>Le front n’est pas encore compilé. Lancez <code>npm run build</code> dans <code>app/</code>.</p>'
        )
    })
  }

  // 404 générique
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next()
    res.status(404).type('text').send('Introuvable')
  })

  // Gestionnaire d'erreurs unique : jamais de trace interne côté client.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message } })
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'too_large', message: 'Contenu trop volumineux.' } })
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: { code: 'bad_json', message: 'Corps JSON invalide.' } })
    }
    console.error('[api] erreur non gérée', err)
    const message = isProduction ? 'Erreur interne du serveur.' : err?.message ?? 'Erreur interne.'
    res.status(500).json({ error: { code: 'internal', message } })
  })

  return app
}

export function startServer() {
  loadState()
  ensureDemoProject()
  const app = createApp()
  const server = app.listen(PORT, HOST, () => {
    console.log(`📖 StoryTeller — atelier local`)
    console.log(`   URL     : http://localhost:${PORT}`)
    console.log(`   Données : ${DATA_DIR}`)
    console.log(`   Auth    : ${hasAccount() ? 'compte configuré' : 'première utilisation (création du compte)'}`)
  })

  const shutdown = async (signal) => {
    console.log(`\n[${signal}] arrêt en cours…`)
    server.close()
    await flushNow()
    process.exit(0)
  }
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))

  return server
}
