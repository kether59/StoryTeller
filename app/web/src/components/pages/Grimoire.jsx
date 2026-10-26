import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { GRIMOIRE_CATEGORIES, labelOf } from '../../lib/constants.js'
import { relative, truncate } from '../../lib/format.js'
import { Btn, Empty, Field, Input, Loading, Panel, Select, TagInput, TextArea, useToast } from '../ui.jsx'

const EMPTY = { title: '', category: 'univers', content: '', tags: [], source: '' }

export default function Grimoire({ projectId, refreshProject }) {
  const { notify } = useToast()
  const grimoireApi = useApi(`/api/projects/${projectId}/grimoire`, { deps: [projectId] })
  const entries = useMemo(() => grimoireApi.data ?? [], [grimoireApi.data])

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [webQuery, setWebQuery] = useState('')

  const selected = useMemo(() => entries.find((entry) => entry.id === selectedId) ?? null, [entries, selectedId])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (category && entry.category !== category) return false
      if (!needle) return true
      return [entry.title, entry.content, entry.source, ...(entry.tags ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [entries, query, category])

  const allTags = useMemo(() => {
    const set = new Set()
    for (const entry of entries) for (const tag of entry.tags ?? []) set.add(tag)
    return [...set].sort()
  }, [entries])

  useEffect(() => {
    if (selected) {
      setForm({
        title: selected.title ?? '',
        category: selected.category ?? 'univers',
        content: selected.content ?? '',
        tags: selected.tags ?? [],
        source: selected.source ?? '',
      })
    }
  }, [selected])

  const create = async () => {
    try {
      const created = await api.post(`/api/projects/${projectId}/grimoire`, { title: 'Nouvelle fiche', category: 'univers' })
      await grimoireApi.reload()
      setSelectedId(created.id)
      refreshProject?.()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const save = async () => {
    if (!form.title.trim()) {
      notify('Le titre est obligatoire.', 'warn')
      return
    }
    setBusy(true)
    try {
      if (selected) {
        await api.put(`/api/grimoire/${selected.id}`, form)
        notify('Fiche enregistrée.', 'ok')
      } else {
        const created = await api.post(`/api/projects/${projectId}/grimoire`, form)
        setSelectedId(created.id)
        notify('Fiche créée.', 'ok')
      }
      await grimoireApi.reload()
      refreshProject?.()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!selected) return
    if (!window.confirm(`Supprimer la fiche « ${selected.title} » ?`)) return
    try {
      await api.del(`/api/grimoire/${selected.id}`)
      setSelectedId(null)
      setForm(EMPTY)
      await grimoireApi.reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const searchWeb = async (engine) => {
    const term = (webQuery || query || form.title || '').trim()
    if (!term) {
      notify('Saisissez un mot à chercher.', 'warn')
      return
    }
    try {
      const data = await api.get('/api/search/web', { q: term, engine })
      window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (grimoireApi.loading) return <Loading label="Ouverture du grimoire…" />

  return (
    <>
      <div className="page-intro">
        <h2>Recherche et grimoire</h2>
        <p>
          L’univers, les règles, les lieux et les inspirations, avec catégories et étiquettes. Le carnet reste local ;
          la recherche externe ouvre Google, Wikipédia, le CNRTL ou la BnF dans un nouvel onglet.
        </p>
      </div>

      <Panel title="Chercher une référence" subtitle="Le texte tapé s’ouvre dans le moteur choisi, sans passer par un proxy">
        <div className="row">
          <Input
            value={webQuery}
            onChange={(event) => setWebQuery(event.target.value)}
            placeholder="masque de théâtre vénitien, vocabulaire du verre…"
            style={{ flex: 1, minWidth: 240 }}
            onKeyDown={(event) => event.key === 'Enter' && searchWeb('google')}
          />
          {[
            { id: 'google', label: 'Google' },
            { id: 'wikipedia', label: 'Wikipédia' },
            { id: 'cnrtl', label: 'CNRTL' },
            { id: 'bnf', label: 'BnF' },
          ].map((engine) => (
            <Btn key={engine.id} size="sm" variant="subtle" onClick={() => searchWeb(engine.id)}>
              {engine.label} ↗
            </Btn>
          ))}
        </div>
      </Panel>

      <div className="split">
        <Panel
          title="Fiches"
          subtitle={`${filtered.length} sur ${entries.length}`}
          actions={<Btn size="sm" onClick={create}>+</Btn>}
        >
          <div className="stack">
            <Input value={query} placeholder="Filtrer par mot, étiquette…" onChange={(event) => setQuery(event.target.value)} />
            <div className="pill-row">
              <button type="button" className={`chip${category === '' ? ' active' : ''}`} onClick={() => setCategory('')}>
                Toutes
              </button>
              {GRIMOIRE_CATEGORIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={`chip${category === item.value ? ' active' : ''}`}
                  onClick={() => setCategory(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {allTags.length > 0 && (
              <div className="pill-row">
                {allTags.slice(0, 12).map((tag) => (
                  <button key={tag} type="button" className="chip" onClick={() => setQuery(tag)}>
                    #{tag}
                  </button>
                ))}
              </div>
            )}

            {filtered.length === 0 ? (
              <Empty title="Aucune fiche" hint="Une règle d’univers, un lieu récurrent, une inspiration de film : tout mérite une fiche." />
            ) : (
              <div className="list scroll-y">
                {filtered.map((entry) => (
                  <div key={entry.id} className={`list-item${entry.id === selectedId ? ' active' : ''}`}>
                    <button type="button" className="list-open" onClick={() => setSelectedId(entry.id)}>
                      <strong>{entry.title}</strong>
                      <small>
                        {labelOf(GRIMOIRE_CATEGORIES, entry.category)} · {relative(entry.updatedAt)}
                      </small>
                      <small className="muted">{truncate(entry.content, 80)}</small>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title={selected ? 'Fiche' : 'Nouvelle fiche'}
          subtitle={selected ? `Modifiée ${relative(selected.updatedAt)}` : 'Choisissez une fiche ou créez-en une'}
          actions={
            <div className="row-tight">
              {selected && (
                <Btn size="sm" variant="danger" onClick={remove}>
                  Supprimer
                </Btn>
              )}
              <Btn size="sm" onClick={create}>
                + Nouvelle
              </Btn>
            </div>
          }
        >
          <div className="stack">
            <div className="form-grid">
              <Field label="Titre">
                <Input value={form.title} maxLength={160} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              </Field>
              <Field label="Catégorie">
                <Select options={GRIMOIRE_CATEGORIES} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
              </Field>
            </div>
            <Field label="Étiquettes">
              <TagInput value={form.tags} onChange={(tags) => setForm({ ...form, tags })} />
            </Field>
            <Field label="Contenu" hint="Ce que vous devez savoir pour rester cohérent.">
              <TextArea rows={10} maxLength={20000} value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} />
            </Field>
            <Field label="Source" hint="Livre, film, article, entretien…">
              <Input value={form.source} maxLength={300} onChange={(event) => setForm({ ...form, source: event.target.value })} />
            </Field>
            <div className="form-actions">
              <Btn onClick={save} disabled={busy}>
                {busy ? 'Enregistrement…' : selected ? 'Enregistrer' : 'Créer la fiche'}
              </Btn>
              <Btn
                variant="subtle"
                onClick={async () => {
                  try {
                    const created = await api.post(`/api/projects/${projectId}/grimoire`, {
                      ...form,
                      title: form.title || 'Fiche copiée',
                    })
                    await grimoireApi.reload()
                    setSelectedId(created.id)
                    notify('Copie créée.', 'ok')
                  } catch (err) {
                    notify(err.message, 'error')
                  }
                }}
              >
                Dupliquer
              </Btn>
            </div>
            {!selected && <p className="small muted">Aucune fiche sélectionnée : la création utilise le formulaire ci-dessus.</p>}
          </div>
        </Panel>
      </div>
    </>
  )
}
