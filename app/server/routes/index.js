import { Router } from 'express'
import authRoutes from './auth.js'
import projectRoutes from './projects.js'
import writingRoutes from './writing.js'
import bibleRoutes from './bible.js'
import reviewRoutes from './review.js'
import searchRoutes from './search.js'
import betaRoutes from './beta.js'
import assistantRoutes from './assistant.js'
import exportRoutes from './exports.js'
import { hasAccount } from '../auth.js'
import { db } from '../store.js'

const router = Router()

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', app: 'storyteller', version: 3, configured: hasAccount() })
})

router.use('/auth', authRoutes)
router.use('/projects', projectRoutes)
router.use(writingRoutes)
router.use(bibleRoutes)
router.use(reviewRoutes)
router.use(searchRoutes)
router.use(betaRoutes)
router.use(assistantRoutes)
router.use(exportRoutes)

router.get('/state/summary', (_req, res) => {
  const state = db()
  res.json({
    projects: state.projects.length,
    activeProjectId: state.activeProjectId,
    chapters: state.chapters.length,
    characters: state.characters.length,
  })
})

export default router
