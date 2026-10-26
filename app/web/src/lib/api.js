/** Petit client HTTP : même origine, cookies HTTP-only, erreurs lisibles. */

export class ApiError extends Error {
  constructor(message, { code = 'error', status = 0 } = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }
}

function buildQuery(params) {
  if (!params) return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, value)
  }
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

async function request(path, { method = 'GET', body, params } = {}) {
  let response
  try {
    response = await fetch(path + buildQuery(params), {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Serveur injoignable. Vérifiez que l’atelier est démarré.', { code: 'offline' })
  }

  if (response.status === 401 && !path.startsWith('/api/auth')) {
    window.dispatchEvent(new CustomEvent('storyteller:unauthorized'))
  }

  const contentType = response.headers.get('content-type') ?? ''
  const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : await response.text()

  if (!response.ok) {
    const message =
      (payload && typeof payload === 'object' && payload.error?.message) ||
      (typeof payload === 'string' && payload) ||
      `Erreur ${response.status}`
    throw new ApiError(message, {
      code: payload?.error?.code ?? 'error',
      status: response.status,
    })
  }
  return payload
}

export const api = {
  get: (path, params) => request(path, { params }),
  post: (path, body) => request(path, { method: 'POST', body: body ?? {} }),
  put: (path, body) => request(path, { method: 'PUT', body: body ?? {} }),
  del: (path) => request(path, { method: 'DELETE' }),
}

/** Téléchargement de fichier produit par le serveur (exports, sauvegarde). */
export async function download(path) {
  const response = await fetch(path, { credentials: 'same-origin' })
  if (!response.ok) {
    let message = `Téléchargement impossible (${response.status})`
    try {
      const payload = await response.json()
      message = payload?.error?.message ?? message
    } catch {
      /* ignore */
    }
    throw new ApiError(message, { status: response.status })
  }
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = disposition.match(/filename="([^"]+)"/i)
  const filename = match?.[1] ?? 'export.txt'
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return filename
}
