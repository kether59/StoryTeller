import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api.js'
import { useApi } from '../../lib/hooks.js'
import { RELATION_TYPES, labelOf } from '../../lib/constants.js'
import { Badge, Btn, Empty, Field, Input, Loading, Panel, Select, TagInput, TextArea, useToast } from '../ui.jsx'
import RelationGraph from '../RelationGraph.jsx'

const EMPTY_FORM = {
  name: '',
  role: '',
  archetype: '',
  age: '',
  occupation: '',
  color: '#8d8aff',
  description: '',
  consciousDesire: '',
  deepNeed: '',
  flaw: '',
  obstacles: '',
  arc: '',
  secret: '',
  traits: [],
  notes: '',
}

export default function Characters({ projectId, navigate, refreshProject }) {
  const { notify } = useToast()
  const charactersApi = useApi(`/api/projects/${projectId}/characters`, { deps: [projectId] })
  const relationshipsApi = useApi(`/api/projects/${projectId}/relationships`, { deps: [projectId] })
  const locationsApi = useApi(`/api/projects/${projectId}/locations`, { deps: [projectId] })

  const characters = useMemo(() => charactersApi.data ?? [], [charactersApi.data])
  const relationships = useMemo(() => relationshipsApi.data ?? [], [relationshipsApi.data])
  const locations = useMemo(() => locationsApi.data ?? [], [locationsApi.data])

  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState({ fromId: '', toId: '', type: 'alliance', label: '', intensity: 3, bidirectional: true, notes: '' })

  const selected = useMemo(() => characters.find((character) => character.id === selectedId) ?? null, [characters, selectedId])

  useEffect(() => {
    if (!characters.length) {
      setSelectedId(null)
      setForm(EMPTY_FORM)
      return
    }
    if (!characters.some((c) => c.id === selectedId)) setSelectedId(characters[0].id)
  }, [characters, selectedId])

  useEffect(() => {
    if (!selected) return
    setForm({
      name: selected.name ?? '',
      role: selected.role ?? '',
      archetype: selected.archetype ?? '',
      age: selected.age ?? '',
      occupation: selected.occupation ?? '',
      color: selected.color ?? '#8d8aff',
      description: selected.description ?? '',
      consciousDesire: selected.consciousDesire ?? '',
      deepNeed: selected.deepNeed ?? '',
      flaw: selected.flaw ?? '',
      obstacles: selected.obstacles ?? '',
      arc: selected.arc ?? '',
      secret: selected.secret ?? '',
      traits: selected.traits ?? [],
      notes: selected.notes ?? '',
    })
    setLink((prev) => ({ ...prev, fromId: prev.fromId || selected.id }))
  }, [selected])

  const reloadAll = async () => {
    await Promise.all([charactersApi.reload(), relationshipsApi.reload()])
    refreshProject?.()
  }

  const createCharacter = async () => {
    try {
      const created = await api.post(`/api/projects/${projectId}/characters`, { name: 'Nouveau personnage' })
      await charactersApi.reload()
      setSelectedId(created.id)
      notify('Personnage créé.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const save = async () => {
    if (!selected) return
    if (!form.name.trim()) {
      notify('Le nom est obligatoire.', 'warn')
      return
    }
    setBusy(true)
    try {
      await api.put(`/api/characters/${selected.id}`, form)
      await reloadAll()
      notify('Personnage enregistré.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!selected) return
    if (!window.confirm(`Supprimer « ${selected.name} » et ses relations ?`)) return
    try {
      await api.del(`/api/characters/${selected.id}`)
      setSelectedId(null)
      await reloadAll()
      notify('Personnage supprimé.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const nodeLabel = (id) => characters.find((c) => c.id === id)?.name ?? locations.find((l) => l.id === id)?.name ?? '—'

  const addRelationship = async () => {
    if (!link.fromId || !link.toId) {
      notify('Choisissez deux éléments à relier.', 'warn')
      return
    }
    try {
      await api.post(`/api/projects/${projectId}/relationships`, link)
      await relationshipsApi.reload()
      setLink((prev) => ({ ...prev, toId: '', label: '', notes: '' }))
      notify('Relation ajoutée.', 'ok')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const removeRelationship = async (id) => {
    try {
      await api.del(`/api/relationships/${id}`)
      await relationshipsApi.reload()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  if (charactersApi.loading) return <Loading label="Chargement des personnages…" />

  return (
    <>
      <div className="page-intro">
        <h2>Personnages</h2>
        <p>
          Un personnage tient debout quand son désir conscient contredit son besoin profond. Remplissez au moins ces
          trois cases — désir, besoin, faille — pour débloquer la carte « personnage à trois dimensions ».
        </p>
      </div>

      <Panel title="Graphe des relations" subtitle="Personnages, lieux et liens — cliquez pour éditer">
        <RelationGraph
          characters={characters}
          locations={locations}
          relationships={relationships}
          activeId={selectedId}
          onSelect={(node) => {
            if (node.kind === 'character') setSelectedId(node.id)
            else navigate('locations')
          }}
        />
      </Panel>

      <div className="split">
        <Panel
          title="Distribution"
          subtitle={`${characters.length} personnage(s)`}
          actions={<Btn size="sm" onClick={createCharacter}>+</Btn>}
        >
          {characters.length === 0 ? (
            <Empty title="Aucun personnage" hint="Commencez par le protagoniste : ce qu’il veut, ce dont il a besoin, ce qui l’en empêche." />
          ) : (
            <div className="list">
              {characters.map((character) => (
                <div key={character.id} className={`list-item${character.id === selectedId ? ' active' : ''}`}>
                  <button type="button" className="list-open" onClick={() => setSelectedId(character.id)}>
                    <strong>
                      <span className="legend-dot" style={{ background: character.color, width: 7, height: 7 }} />
                      {character.name}
                    </strong>
                    <small>{character.role || 'rôle à définir'} · {character.archetype || 'archétype libre'}</small>
                  </button>
                  <span className="list-side">
                    {character.consciousDesire && character.deepNeed && character.flaw ? (
                      <Badge tone="ok">3D</Badge>
                    ) : (
                      <Badge tone="muted">à compléter</Badge>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          title={selected ? selected.name : 'Sélectionnez un personnage'}
          subtitle={selected ? selected.role || 'Rôle à définir' : 'Désir, besoin, faille, obstacles, arc.'}
          actions={
            selected ? (
              <Btn size="sm" variant="danger" onClick={remove}>
                Supprimer
              </Btn>
            ) : null
          }
        >
          {!selected ? (
            <Empty title="Aucun personnage sélectionné" hint="Choisissez un personnage ou créez-en un." />
          ) : (
            <div className="stack">
              <div className="form-grid">
                <Field label="Nom">
                  <Input value={form.name} maxLength={120} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </Field>
                <Field label="Rôle">
                  <Input value={form.role} maxLength={80} placeholder="Protagoniste, antagoniste, allié…" onChange={(event) => setForm({ ...form, role: event.target.value })} />
                </Field>
                <Field label="Archétype">
                  <Input value={form.archetype} maxLength={120} onChange={(event) => setForm({ ...form, archetype: event.target.value })} />
                </Field>
                <Field label="Âge">
                  <Input value={form.age} maxLength={40} onChange={(event) => setForm({ ...form, age: event.target.value })} />
                </Field>
                <Field label="Métier / fonction">
                  <Input value={form.occupation} maxLength={120} onChange={(event) => setForm({ ...form, occupation: event.target.value })} />
                </Field>
                <Field label="Couleur dans le graphe">
                  <input
                    className="input"
                    type="color"
                    value={form.color}
                    onChange={(event) => setForm({ ...form, color: event.target.value })}
                    style={{ padding: 4, height: 40 }}
                  />
                </Field>
              </div>

              <Field label="Désir conscient" hint="Ce qu’il veut, et qu’il peut formuler.">
                <TextArea rows={2} maxLength={600} value={form.consciousDesire} onChange={(event) => setForm({ ...form, consciousDesire: event.target.value })} />
              </Field>
              <Field label="Besoin profond" hint="Ce dont il a besoin, et qu’il refuse souvent.">
                <TextArea rows={2} maxLength={600} value={form.deepNeed} onChange={(event) => setForm({ ...form, deepNeed: event.target.value })} />
              </Field>
              <Field label="Faille">
                <TextArea rows={2} maxLength={600} value={form.flaw} onChange={(event) => setForm({ ...form, flaw: event.target.value })} />
              </Field>
              <Field label="Obstacles">
                <TextArea rows={2} maxLength={1000} value={form.obstacles} onChange={(event) => setForm({ ...form, obstacles: event.target.value })} />
              </Field>
              <Field label="Arc narratif" hint="D’où il part, où il arrive, ce qu’il perd en chemin.">
                <TextArea rows={3} maxLength={2000} value={form.arc} onChange={(event) => setForm({ ...form, arc: event.target.value })} />
              </Field>
              <Field label="Description physique et voix">
                <TextArea rows={3} maxLength={4000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </Field>
              <Field label="Secret">
                <TextArea rows={2} maxLength={600} value={form.secret} onChange={(event) => setForm({ ...form, secret: event.target.value })} />
              </Field>
              <Field label="Caractéristiques">
                <TagInput value={form.traits} onChange={(traits) => setForm({ ...form, traits })} />
              </Field>
              <Field label="Notes libres">
                <TextArea rows={3} maxLength={6000} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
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

      <Panel title="Relations" subtitle="Entre personnages, ou entre un personnage et un lieu">
        <div className="stack">
          <div className="form-grid">
            <Field label="Depuis">
              <Select
                value={link.fromId}
                onChange={(event) => setLink({ ...link, fromId: event.target.value })}
                options={[
                  { value: '', label: '—' },
                  ...characters.map((c) => ({ value: c.id, label: `Personnage · ${c.name}` })),
                  ...locations.map((l) => ({ value: l.id, label: `Lieu · ${l.name}` })),
                ]}
              />
            </Field>
            <Field label="Vers">
              <Select
                value={link.toId}
                onChange={(event) => setLink({ ...link, toId: event.target.value })}
                options={[
                  { value: '', label: '—' },
                  ...characters.map((c) => ({ value: c.id, label: `Personnage · ${c.name}` })),
                  ...locations.map((l) => ({ value: l.id, label: `Lieu · ${l.name}` })),
                ]}
              />
            </Field>
            <Field label="Type">
              <Select options={RELATION_TYPES} value={link.type} onChange={(event) => setLink({ ...link, type: event.target.value })} />
            </Field>
            <Field label="Intensité (1 à 5)">
              <Input type="number" min="1" max="5" value={link.intensity} onChange={(event) => setLink({ ...link, intensity: Number(event.target.value) })} />
            </Field>
            <Field label="Libellé">
              <Input value={link.label} maxLength={160} placeholder="Méfiance mutuelle, dette…" onChange={(event) => setLink({ ...link, label: event.target.value })} />
            </Field>
            <Field label="Réciproque">
              <label className="check-item" style={{ marginTop: 8 }}>
                <input type="checkbox" checked={link.bidirectional} onChange={(event) => setLink({ ...link, bidirectional: event.target.checked })} />
                <span>Relation symétrique</span>
              </label>
            </Field>
          </div>
          <div className="form-actions">
            <Btn size="sm" onClick={addRelationship}>
              Relier
            </Btn>
          </div>

          <div className="divider" />

          {relationships.length === 0 ? (
            <Empty title="Aucune relation" hint="Les relations nourrissent les conflits : ce que les personnages se doivent, se cachent, se reprochent." />
          ) : (
            <div className="list">
              {relationships.map((relation) => (
                <div className="list-item" key={relation.id}>
                  <span>
                    <strong>
                      {nodeLabel(relation.fromId)} {relation.bidirectional ? '↔' : '→'} {nodeLabel(relation.toId)}
                    </strong>
                    <small>
                      {labelOf(RELATION_TYPES, relation.type)} · intensité {relation.intensity}/5
                      {relation.label ? ` · ${relation.label}` : ''}
                    </small>
                  </span>
                  <span className="list-side">
                    <Btn size="sm" variant="ghost" onClick={() => removeRelationship(relation.id)}>
                      ✕
                    </Btn>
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
