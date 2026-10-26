import React, { useCallback, useEffect, useState } from 'react'
import { api } from './lib/api.js'
import { Loading, ToastProvider } from './components/ui.jsx'
import LoginScreen from './components/LoginScreen.jsx'
import Workspace from './components/Workspace.jsx'

export default function App() {
  const [status, setStatus] = useState(null)
  const [startupError, setStartupError] = useState('')

  const loadStatus = useCallback(async () => {
    try {
      const result = await api.get('/api/auth/status')
      setStatus(result)
      setStartupError('')
    } catch (err) {
      setStartupError(err.message)
    }
  }, [])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  // Session expirée (12 h) ou compte modifié : retour à l'écran de connexion.
  useEffect(() => {
    const handler = () => {
      setStatus((prev) => ({ hasAccount: true, authenticated: false, ...(prev ?? {}) }))
    }
    window.addEventListener('storyteller:unauthorized', handler)
    return () => window.removeEventListener('storyteller:unauthorized', handler)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout')
    } catch {
      /* la session est peut-être déjà expirée */
    }
    await loadStatus()
  }, [loadStatus])

  return (
    <ToastProvider>
      {startupError ? (
        <div className="auth-screen">
          <div className="auth-card">
            <h1>Atelier indisponible</h1>
            <p className="auth-lead">{startupError}</p>
            <button className="btn btn-primary" type="button" onClick={loadStatus}>
              Réessayer
            </button>
          </div>
        </div>
      ) : !status ? (
        <div className="auth-screen">
          <Loading label="Ouverture de l’atelier…" />
        </div>
      ) : status.authenticated ? (
        <Workspace user={status.user} onLogout={logout} />
      ) : (
        <LoginScreen status={status} onAuthenticated={loadStatus} />
      )}
    </ToastProvider>
  )
}
