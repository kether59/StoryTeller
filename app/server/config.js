import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** Racine du paquet applicatif (app/). */
export const APP_ROOT = path.resolve(here, '..')

/** Dossier de données privé (jamais versionné). */
export const DATA_DIR = process.env.STORYTELLER_DATA
  ? path.resolve(process.env.STORYTELLER_DATA)
  : path.join(APP_ROOT, 'data')

export const STORE_FILE = path.join(DATA_DIR, 'atelier.json')
export const AUTH_FILE = path.join(DATA_DIR, 'auth.json')

/** Build de production du front. */
export const WEB_DIST = path.join(APP_ROOT, 'web', 'dist')

export const PORT = Number.parseInt(process.env.PORT ?? '5175', 10)
export const HOST = process.env.HOST ?? '0.0.0.0'

/** Durée de vie d'une session : 12 heures (cf. cahier des charges). */
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000

export const COOKIE_NAME = 'st_session'

export const isProduction = process.env.NODE_ENV === 'production'
