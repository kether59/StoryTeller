import React, { useMemo, useState } from 'react'
import { api } from '../lib/api.js'
import { Btn, Field, Input } from './ui.jsx'

export default function LoginScreen({ status, onAuthenticated }) {
  const setup = !status.hasAccount
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const strength = useMemo(() => {
    if (!password) return null
    let score = 0
    if (password.length >= 8) score += 1
    if (password.length >= 12) score += 1
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
    if (/\d/.test(password)) score += 1
    if (/[^A-Za-z0-9]/.test(password)) score += 1
    return score
  }, [password])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (setup && password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.')
      return
    }
    setBusy(true)
    try {
      if (setup) {
        await api.post('/api/auth/setup', { username, password })
      } else {
        await api.post('/api/auth/login', { username, password })
      }
      setPassword('')
      setConfirm('')
      await onAuthenticated()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-mark">S</span>
          <span>
            <small>Atelier privé</small>
            <strong>StoryTeller</strong>
          </span>
        </div>

        <h1>{setup ? 'Première ouverture' : 'Reprendre l’écriture'}</h1>
        <p className="auth-lead">
          {setup
            ? 'Créez le compte unique de cet atelier. Les données restent sur cette machine, dans un fichier local.'
            : 'Entrez vos identifiants pour retrouver vos projets, vos chapitres et vos objectifs.'}
        </p>

        <form className="auth-form" onSubmit={submit}>
          <Field label="Identifiant">
            <Input
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="écrivain"
              required
              minLength={setup ? 3 : undefined}
              maxLength={32}
            />
          </Field>

          <Field label="Mot de passe" hint={setup ? '8 caractères minimum. Choisissez une phrase dont vous vous souvenez.' : undefined}>
            <Input
              type="password"
              autoComplete={setup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={8}
              maxLength={200}
            />
          </Field>

          {setup && (
            <>
              <Field label="Confirmation">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  required
                  minLength={8}
                />
              </Field>
              {strength !== null && (
                <div className="row-tight small muted">
                  <span>Robustesse :</span>
                  <span>{'▮'.repeat(strength)}{'▯'.repeat(5 - strength)}</span>
                  <span>{['très faible', 'faible', 'moyenne', 'correcte', 'solide', 'excellente'][strength]}</span>
                </div>
              )}
            </>
          )}

          {error && <p className="badge badge-danger" style={{ justifySelf: 'start' }}>{error}</p>}

          <Btn type="submit" disabled={busy} block>
            {busy ? 'Un instant…' : setup ? 'Créer l’atelier' : 'Entrer'}
          </Btn>
        </form>

        <div className="auth-foot">
          <span>Session sécurisée · expire après 12 h</span>
          <span>·</span>
          <span>Cookie HTTP-only signé</span>
        </div>
      </div>
    </div>
  )
}
