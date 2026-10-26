import React, { useEffect, useState } from 'react'
import { api, download } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { Badge, Btn, Field, Input, Loading, Panel, Select, useToast } from '../ui.jsx'

export default function Settings({ assistant, setAssistant }) {
  const { notify } = useToast()
  const settingsApi = useApi('/api/assistant/settings')
  const current = settingsApi.data ?? assistant

  const [provider, setProvider] = useState('integrated')
  const [model, setModel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [temperature, setTemperature] = useState(0.8)
  const [maxTokens, setMaxTokens] = useState(1200)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirm: '' })
  const [restoring, setRestoring] = useState(false)

  useEffect(() => {
    if (!current) return
    setProvider(current.provider)
    setModel(current.model ?? '')
    setBaseUrl(current.baseUrl ?? '')
    setTemperature(current.temperature ?? 0.8)
    setMaxTokens(current.maxTokens ?? 1200)
    setApiKey('')
  }, [current])

  const providers = current?.providers ?? []
  const meta = providers.find((item) => item.id === provider)
  const isLocal = Boolean(meta?.local)

  const saveAssistant = async () => {
    setBusy(true)
    try {
      const payload = { provider, model, baseUrl, temperature: Number(temperature), maxTokens: Number(maxTokens) }
      if (apiKey.trim() !== '') payload.apiKey = apiKey.trim()
      const updated = await api.put('/api/assistant/settings', payload)
      settingsApi.setData(updated)
      setAssistant?.(updated)
      setApiKey('')
      notify('Assistant enregistré.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const clearKey = async () => {
    try {
      const updated = await api.put('/api/assistant/settings', { apiKey: '' })
      settingsApi.setData(updated)
      setAssistant?.(updated)
      notify('Clé API effacée.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const test = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const result = await api.post('/api/assistant/test', {
        settings: { provider, model, baseUrl, temperature: Number(temperature), maxTokens: Number(maxTokens), apiKey: apiKey.trim() || undefined },
      })
      setTestResult(result)
      notify('Connexion réussie.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
      setTestResult({ ok: false, error: err.message })
    } finally {
      setTesting(false)
    }
  }

  const changePassword = async () => {
    if (password.newPassword.length < 8) {
      notify('Le nouveau mot de passe doit faire au moins 8 caractères.', 'warn')
      return
    }
    if (password.newPassword !== password.confirm) {
      notify('Les deux mots de passe ne correspondent pas.', 'warn')
      return
    }
    try {
      await api.post('/api/auth/password', { currentPassword: password.currentPassword, newPassword: password.newPassword })
      notify('Mot de passe modifié. Reconnectez-vous.', 'ok')
      window.location.reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const restore = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!window.confirm('Remplacer tout l’atelier par cette sauvegarde ? Les données actuelles seront écrasées.')) {
      event.target.value = ''
      return
    }
    setRestoring(true)
    try {
      const text = await file.text()
      const payload = JSON.parse(text)
      const result = await api.post('/api/backup/restore', payload)
      notify(`Sauvegarde restaurée (${result.projects} projet(s)).`, 'ok')
      window.location.reload()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setRestoring(false)
      event.target.value = ''
    }
  }

  if (!current) return <Loading label="Chargement des réglages…" />

  return (
    <>
      <div className="page-intro">
        <h2>Réglages</h2>
        <p>
          Assistant IA, compte et sauvegardes. La clé API reste sur le serveur local et n’est jamais renvoyée au
          navigateur : l’interface n’affiche que ses quatre derniers caractères.
        </p>
      </div>

      <Panel title="Assistant IA" subtitle="Mode, fournisseur, modèle et paramètres de génération">
        <div className="stack">
          <div className="form-grid">
            <Field label="Fournisseur">
              <Select
                value={provider}
                onChange={(event) => {
                  const next = event.target.value
                  setProvider(next)
                  setTestResult(null)
                  const providerMeta = providers.find((item) => item.id === next)
                  setBaseUrl(providerMeta?.defaultUrl ?? '')
                  setModel(providerMeta?.models?.[0] ?? '')
                }}
                options={providers.map((item) => ({
                  value: item.id,
                  label: `${item.label}${item.local ? ' · local' : ''}`,
                }))}
              />
            </Field>
            <Field label="Modèle" hint="Saisie libre : tout identifiant accepté par le fournisseur.">
              <Input value={model} maxLength={120} placeholder="llama3.1, gpt-4o-mini, openrouter/auto…" onChange={(event) => setModel(event.target.value)} />
            </Field>
          </div>

          {meta?.models?.length ? (
            <div className="pill-row">
              {meta.models.map((suggestion) => (
                <button key={suggestion} type="button" className={`chip${model === suggestion ? ' active' : ''}`} onClick={() => setModel(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}

          {meta?.needsUrl && (
            <Field label="URL de l’API" hint="Adresse locale ou distante, sans slash final.">
              <Input value={baseUrl} maxLength={300} placeholder="http://localhost:11434" onChange={(event) => setBaseUrl(event.target.value)} />
            </Field>
          )}

          {!isLocal && (
            <Field label="Clé API" hint={current.hasApiKey ? `Clé enregistrée ${current.apiKeyHint}. Laissez vide pour la conserver.` : 'Aucune clé enregistrée.'}>
              <Input type="password" value={apiKey} maxLength={400} autoComplete="off" placeholder="sk-…" onChange={(event) => setApiKey(event.target.value)} />
            </Field>
          )}

          <div className="form-grid">
            <Field label={`Température : ${Number(temperature).toFixed(1)}`} hint="0,2 = sobre et prévisible ; 1,2 = plus libre.">
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={temperature}
                onChange={(event) => setTemperature(event.target.value)}
                style={{ width: '100%' }}
              />
            </Field>
            <Field label="Jetons maximum par réponse">
              <Input type="number" min="64" max="8000" step="64" value={maxTokens} onChange={(event) => setMaxTokens(event.target.value)} />
            </Field>
          </div>

          <p className={`assistant-note${isLocal ? '' : ' remote'}`}>
            {isLocal
              ? 'Modèle local : le manuscrit ne quitte pas cette machine. Vérifiez simplement que le service (Ollama, LM Studio) tourne.'
              : 'Fournisseur distant : le passage envoyé à l’assistant sort de cette machine. Évitez d’y envoyer le manuscrit entier.'}
          </p>

          <div className="row">
            <Btn onClick={saveAssistant} disabled={busy}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </Btn>
            <Btn variant="subtle" onClick={test} disabled={testing}>
              {testing ? 'Test…' : 'Tester la connexion'}
            </Btn>
            {current.hasApiKey && (
              <Btn variant="ghost" onClick={clearKey}>
                Effacer la clé
              </Btn>
            )}
            {testResult?.ok && (
              <Badge tone="ok">
                {testResult.label} · {testResult.latencyMs} ms
              </Badge>
            )}
            {testResult && !testResult.ok && <Badge tone="danger">{testResult.error}</Badge>}
          </div>
        </div>
      </Panel>

      <div className="grid grid-2">
        <Panel title="Compte" subtitle="Un seul compte par atelier, mot de passe local">
          <div className="stack">
            <Field label="Mot de passe actuel">
              <Input type="password" autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })} />
            </Field>
            <Field label="Nouveau mot de passe" hint="8 caractères minimum.">
              <Input type="password" autoComplete="new-password" value={password.newPassword} onChange={(event) => setPassword({ ...password, newPassword: event.target.value })} />
            </Field>
            <Field label="Confirmation">
              <Input type="password" autoComplete="new-password" value={password.confirm} onChange={(event) => setPassword({ ...password, confirm: event.target.value })} />
            </Field>
            <div className="form-actions">
              <Btn size="sm" onClick={changePassword} disabled={!password.currentPassword || !password.newPassword}>
                Modifier le mot de passe
              </Btn>
            </div>
            <p className="small muted">La modification déconnecte toutes les sessions, y compris celle-ci.</p>
          </div>
        </Panel>

        <Panel title="Données" subtitle="Sauvegarde, restauration, confidentialité">
          <div className="stack">
            <p className="small muted">
              L’atelier vit dans un fichier JSON sur le disque du serveur. Une sauvegarde est un simple export de ce
              fichier, sans les clés d’API.
            </p>
            <div className="row">
              <Btn
                size="sm"
                variant="subtle"
                onClick={async () => {
                  try {
                    const filename = await download('/api/backup')
                    notify(`Sauvegarde ${filename} téléchargée.`, 'ok')
                  } catch (err) {
                    notify(err.message, 'error')
                  }
                }}
              >
                Télécharger la sauvegarde
              </Btn>
              <label className="btn btn-subtle btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                {restoring ? 'Restauration…' : 'Restaurer un fichier'}
                <input type="file" accept="application/json,.json" onChange={restore} style={{ display: 'none' }} disabled={restoring} />
              </label>
            </div>
            <div className="divider" />
            <p className="small muted">
              Version 3 de l’atelier · serveur Node.js local · aucune télémétrie. Les requêtes vers l’extérieur ne sont
              faites que si vous configurez un fournisseur distant ou ouvrez une recherche web.
            </p>
          </div>
        </Panel>
      </div>
    </>
  )
}
