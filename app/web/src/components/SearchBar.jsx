import React, { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'
import { useDebounced } from '../lib/hooks.js'

const TYPE_TO_TAB = {
  chapitre: 'writing',
  personnage: 'characters',
  lieu: 'locations',
  grimoire: 'grimoire',
  chronologie: 'timeline',
  annotation: 'review',
  retour: 'beta',
}

const WEB_ENGINES = [
  { id: 'google', label: 'Google' },
  { id: 'wikipedia', label: 'Wikipédia' },
  { id: 'cnrtl', label: 'CNRTL' },
  { id: 'bnf', label: 'BnF' },
]

export default function SearchBar({ projectId, onNavigate, notify }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const debounced = useDebounced(query, 280)
  const wrapRef = useRef(null)

  useEffect(() => {
    const handler = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    if (!projectId || debounced.trim().length < 2) {
      setResults(null)
      return
    }
    let alive = true
    setBusy(true)
    api
      .get(`/api/projects/${projectId}/search`, { q: debounced.trim() })
      .then((data) => {
        if (alive) {
          setResults(data)
          setOpen(true)
        }
      })
      .catch(() => {
        if (alive) setResults(null)
      })
      .finally(() => alive && setBusy(false))
    return () => {
      alive = false
    }
  }, [debounced, projectId])

  const openWeb = async (engine) => {
    if (!query.trim()) return
    try {
      const data = await api.get('/api/search/web', { q: query.trim(), engine })
      window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const goTo = (hit) => {
    const tab = TYPE_TO_TAB[hit.type] ?? 'dashboard'
    onNavigate(tab, hit.type === 'chapitre' ? { chapterId: hit.id } : {})
    setOpen(false)
  }

  return (
    <div className="search-wrap" ref={wrapRef}>
      <span className="search-icon" aria-hidden="true">
        ⌕
      </span>
      <input
        className="search-input"
        placeholder="Chercher dans l’atelier…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onFocus={() => results && setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
          if (event.key === 'Enter' && query.trim()) openWeb('google')
        }}
        aria-label="Rechercher dans l’atelier"
      />

      {open && (
        <div className="search-panel">
          {busy && <p className="small muted" style={{ padding: '6px 10px' }}>Recherche…</p>}
          {!busy && results && results.total === 0 && (
            <p className="small muted" style={{ padding: '6px 10px' }}>
              Aucun résultat dans l’atelier.
            </p>
          )}
          {results?.groups?.map((group) => (
            <div className="search-group" key={group.type}>
              <h4>{group.label}</h4>
              {group.items.slice(0, 6).map((hit) => (
                <button type="button" className="search-hit" key={`${hit.type}-${hit.id}`} onClick={() => goTo(hit)}>
                  <strong>{hit.title}</strong>
                  <small>{hit.snippet}</small>
                </button>
              ))}
            </div>
          ))}
          <div className="search-web">
            <span className="small muted">Recherche externe :</span>
            {WEB_ENGINES.map((engine) => (
              <button
                type="button"
                className="chip"
                key={engine.id}
                onClick={() => openWeb(engine.id)}
                title={`Ouvrir « ${query} » dans ${engine.label}`}
              >
                {engine.label} ↗
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
