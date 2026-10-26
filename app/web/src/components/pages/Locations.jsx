import React, { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { RELATION_TYPES } from '../../lib/constants.js'
import { clamp } from '../../lib/format.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Select, TextArea, useToast } from '../ui.jsx'

export default function Locations({ projectId, refreshProject }) {
  const { notify } = useToast()
  const locationsApi = useApi(`/api/projects/${projectId}/locations`, { deps: [projectId] })
  const relationshipsApi = useApi(`/api/projects/${projectId}/relationships`, { deps: [projectId] })
  const locations = useMemo(() => locationsApi.data ?? [], [locationsApi.data])
  const relationships = useMemo(() => relationshipsApi.data ?? [], [relationshipsApi.data])

  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [positions, setPositions] = useState({})
  const [dragId, setDragId] = useState(null)
  const svgRef = useRef(null)
  const [link, setLink] = useState({ fromId: '', toId: '', type: 'autre', label: '', intensity: 3, bidirectional: true })

  const selected = useMemo(() => locations.find((location) => location.id === selectedId) ?? null, [locations, selectedId])

  useEffect(() => {
    if (!locations.length) {
      setSelectedId(null)
      return
    }
    if (!locations.some((location) => location.id === selectedId)) setSelectedId(locations[0].id)
  }, [locations, selectedId])

  useEffect(() => {
    if (!locationsApi.data) return
    const map = {}
    for (const location of locationsApi.data) map[location.id] = location.position ?? { x: 50, y: 50 }
    setPositions(map)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationsApi.data])

  useEffect(() => {
    if (!selected) {
      setForm(null)
      return
    }
    setForm({
      name: selected.name ?? '',
      category: selected.category ?? '',
      description: selected.description ?? '',
      mood: selected.mood ?? '',
      notes: selected.notes ?? '',
    })
  }, [selected])

  const save = async () => {
    if (!selected || !form) return
    if (!form.name.trim()) {
      notify('Le nom du lieu est obligatoire.', 'warn')
      return
    }
    setBusy(true)
    try {
      await api.put(`/api/locations/${selected.id}`, form)
      await locationsApi.reload()
      notify('Lieu enregistré.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const create = async () => {
    try {
      const created = await api.post(`/api/projects/${projectId}/locations`, { name: 'Nouveau lieu' })
      await locationsApi.reload()
      setSelectedId(created.id)
      refreshProject?.()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const remove = async () => {
    if (!selected) return
    if (!window.confirm(`Supprimer « ${selected.name} » ?`)) return
    try {
      await api.del(`/api/locations/${selected.id}`)
      setSelectedId(null)
      await Promise.all([locationsApi.reload(), relationshipsApi.reload()])
      notify('Lieu supprimé.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const persistPositions = async () => {
    const items = Object.entries(positions).map(([id, pos]) => ({ id, x: Math.round(pos.x), y: Math.round(pos.y) }))
    try {
      await api.put(`/api/projects/${projectId}/locations/positions`, { items })
      await locationsApi.reload()
      notify('Carte enregistrée.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const moveTo = (event) => {
    if (!dragId || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const x = clamp(((event.clientX - rect.left) / rect.width) * 100, 2, 98)
    const y = clamp(((event.clientY - rect.top) / rect.height) * 100, 3, 97)
    setPositions((prev) => ({ ...prev, [dragId]: { x, y } }))
  }

  const nameOf = (id) => locations.find((location) => location.id === id)?.name ?? '—'
  const locationLinks = relationships.filter((relation) => relation.fromKind === 'location' || relation.toKind === 'location')

  const addLink = async () => {
    if (!link.fromId || !link.toId) {
      notify('Choisissez deux lieux.', 'warn')
      return
    }
    try {
      await api.post(`/api/projects/${projectId}/relationships`, link)
      await relationshipsApi.reload()
      setLink({ fromId: '', toId: '', type: 'autre', label: '', intensity: 3, bidirectional: true })
      notify('Lien créé.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (locationsApi.loading) return <Loading label="Chargement des lieux…" />

  return (
    <>
      <div className="page-intro">
        <h2>Lieux</h2>
        <p>
          Une carte du monde pour situer les scènes. Faites glisser un point pour le déplacer, puis enregistrez la
          carte. Les liens entre lieux apparaissent aussi dans le graphe des personnages.
        </p>
      </div>

      <Panel
        title="Carte"
        subtitle="Glissez les points pour les disposer"
        actions={
          <div className="row-tight">
            <Btn size="sm" variant="subtle" onClick={persistPositions} disabled={!locations.length}>
              Enregistrer la carte
            </Btn>
            <Btn size="sm" onClick={create}>
              + Lieu
            </Btn>
          </div>
        }
      >
        {locations.length === 0 ? (
          <Empty title="Aucun lieu" hint="Un lieu n’est pas un décor : il impose des contraintes, des distances, des témoins." />
        ) : (
          <div className="graph-wrap">
            <svg
              ref={svgRef}
              className="graph-svg"
              viewBox="0 0 600 340"
              role="img"
              aria-label="Carte des lieux"
              onPointerMove={moveTo}
              onPointerUp={() => {
                if (dragId) {
                  setDragId(null)
                  persistPositions()
                }
              }}
              onPointerLeave={() => setDragId(null)}
            >
              <defs>
                <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
                  <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#2a2439" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="600" height="340" fill="url(#grid)" opacity="0.5" />

              {locationLinks.map((relation) => {
                const from = positions[relation.fromId]
                const to = positions[relation.toId]
                if (!from || !to) return null
                return (
                  <line
                    key={relation.id}
                    x1={(from.x / 100) * 600}
                    y1={(from.y / 100) * 340}
                    x2={(to.x / 100) * 600}
                    y2={(to.y / 100) * 340}
                    stroke="#6fb3a8"
                    strokeOpacity="0.45"
                    strokeWidth={1 + (relation.intensity ?? 3) * 0.4}
                    strokeDasharray={relation.type === 'rivalite' ? '4 4' : undefined}
                  />
                )
              })}

              {locations.map((location) => {
                const pos = positions[location.id] ?? { x: 50, y: 50 }
                const active = location.id === selectedId
                return (
                  <g
                    key={location.id}
                    transform={`translate(${(pos.x / 100) * 600} ${(pos.y / 100) * 340})`}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(event) => {
                      event.preventDefault()
                      setSelectedId(location.id)
                      setDragId(location.id)
                    }}
                  >
                    <circle r={active ? 13 : 9} fill="#14121c" stroke={active ? '#e0b25a' : '#6fb3a8'} strokeWidth={active ? 2.4 : 1.6} />
                    <circle r={3.4} fill={active ? '#e0b25a' : '#6fb3a8'} />
                    <text y={-18} textAnchor="middle" className="graph-node-label" opacity="0.9">
                      {location.name.length > 20 ? `${location.name.slice(0, 19)}…` : location.name}
                    </text>
                  </g>
                )
              })}
            </svg>
            <div className="graph-legend">
              <span className="muted">Cliquez-glissez un point · le déplacement est enregistré au relâchement.</span>
            </div>
          </div>
        )}
      </Panel>

      <div className="split">
        <Panel title="Liste des lieux" subtitle={`${locations.length} lieu(x)`}>
          {locations.length === 0 ? (
            <Empty title="Liste vide" hint="Créez un lieu pour le placer sur la carte." />
          ) : (
            <div className="list">
              {locations.map((location) => (
                <div key={location.id} className={`list-item${location.id === selectedId ? ' active' : ''}`}>
                  <button type="button" className="list-open" onClick={() => setSelectedId(location.id)}>
                    <strong>{location.name}</strong>
                    <small>{location.category || 'catégorie libre'} · {location.mood || 'atmosphère à définir'}</small>
                  </button>
                  <span className="list-side">
                    <Badge tone="muted">{Math.round(positions[location.id]?.x ?? 50)},{Math.round(positions[location.id]?.y ?? 50)}</Badge>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title={selected ? selected.name : 'Sélectionnez un lieu'}
          subtitle="Nom, catégorie, atmosphère, contraintes"
          actions={selected ? <Btn size="sm" variant="danger" onClick={remove}>Supprimer</Btn> : null}
        >
          {!form ? (
            <Empty title="Aucun lieu sélectionné" hint="Choisissez un lieu dans la liste ou créez-en un." />
          ) : (
            <div className="stack">
              <div className="form-grid">
                <Field label="Nom">
                  <Input value={form.name} maxLength={120} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </Field>
                <Field label="Catégorie">
                  <Input value={form.category} maxLength={80} placeholder="Institution, place, atelier…" onChange={(event) => setForm({ ...form, category: event.target.value })} />
                </Field>
              </div>
              <Field label="Description">
                <TextArea rows={3} maxLength={4000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </Field>
              <Field label="Atmosphère" hint="Lumière, sons, odeurs, température.">
                <Input value={form.mood} maxLength={240} onChange={(event) => setForm({ ...form, mood: event.target.value })} />
              </Field>
              <Field label="Notes">
                <TextArea rows={3} maxLength={4000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
              </Field>
              <div className="form-actions">
                <Btn onClick={save} disabled={busy}>
                  {busy ? 'Enregistrement…' : 'Enregistrer'}
                </Btn>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Liens entre lieux" subtitle="Distance, rivalité, passage secret…">
        <div className="stack">
          <div className="form-grid">
            <Field label="Depuis">
              <Select
                value={link.fromId}
                onChange={(event) => setLink({ ...link, fromId: event.target.value })}
                options={[{ value: '', label: '—' }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
              />
            </Field>
            <Field label="Vers">
              <Select
                value={link.toId}
                onChange={(event) => setLink({ ...link, toId: event.target.value })}
                options={[{ value: '', label: '—' }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
              />
            </Field>
            <Field label="Type">
              <Select options={RELATION_TYPES} value={link.type} onChange={(event) => setLink({ ...link, type: event.target.value })} />
            </Field>
            <Field label="Libellé">
              <Input value={link.label} maxLength={160} onChange={(event) => setLink({ ...link, label: event.target.value })} />
            </Field>
          </div>
          <div className="form-actions">
            <Btn size="sm" onClick={addLink}>
              Relier les lieux
            </Btn>
          </div>
          {locationLinks.length > 0 && (
            <div className="list">
              {locationLinks.map((relation) => (
                <div className="list-item" key={relation.id}>
                  <span>
                    <strong>
                      {nameOf(relation.fromId) || 'Personnage'} ↔ {nameOf(relation.toId) || 'Personnage'}
                    </strong>
                    <small>{relation.label || relation.type}</small>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </>
  )
}
