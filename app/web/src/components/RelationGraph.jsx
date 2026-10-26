import React, { useMemo, useState } from 'react'
import { RELATION_TYPES } from '../lib/constants.js'

const TYPE_COLORS = {
  alliance: '#6fb3a8',
  famille: '#e0b25a',
  amour: '#d7809a',
  rivalite: '#d96a6a',
  mentor: '#9c8cf5',
  dette: '#c9a15d',
  trahison: '#b9586e',
  autre: '#8e839f',
}

const WIDTH = 640
const HEIGHT = 420

/**
 * Graphe de relations en SVG, sans dépendance externe.
 * Personnages sur un cercle intérieur, lieux sur un cercle extérieur :
 * les liens entre les deux types restent lisibles.
 */
export default function RelationGraph({ characters = [], locations = [], relationships = [], activeId, onSelect }) {
  const [hoverId, setHoverId] = useState(null)

  const { nodes, links } = useMemo(() => {
    const characterNodes = characters.map((character, index) => {
      const angle = (index / Math.max(1, characters.length)) * Math.PI * 2 - Math.PI / 2
      return {
        id: character.id,
        kind: 'character',
        label: character.name,
        color: character.color || '#9c8cf5',
        x: WIDTH / 2 + Math.cos(angle) * 118,
        y: HEIGHT / 2 + Math.sin(angle) * 105,
      }
    })

    const locationNodes = locations.map((location, index) => {
      const angle = (index / Math.max(1, locations.length)) * Math.PI * 2 - Math.PI / 2 + 0.4
      return {
        id: location.id,
        kind: 'location',
        label: location.name,
        color: '#6fb3a8',
        x: WIDTH / 2 + Math.cos(angle) * 248,
        y: HEIGHT / 2 + Math.sin(angle) * 172,
      }
    })

    const all = [...characterNodes, ...locationNodes]
    const byId = new Map(all.map((node) => [node.id, node]))

    const links = relationships
      .map((relation) => {
        const from = byId.get(relation.fromId)
        const to = byId.get(relation.toId)
        if (!from || !to) return null
        return { ...relation, from, to, color: TYPE_COLORS[relation.type] ?? TYPE_COLORS.autre }
      })
      .filter(Boolean)

    return { nodes: all, links }
  }, [characters, locations, relationships])

  if (!characters.length && !locations.length) {
    return (
      <div className="graph-wrap" style={{ padding: 24, textAlign: 'center' }}>
        <p className="small muted">Ajoutez des personnages et des lieux pour voir apparaître le graphe.</p>
      </div>
    )
  }

  const focus = hoverId ?? activeId
  const isDimmed = (nodeId) => Boolean(focus) && focus !== nodeId && !links.some((l) => (l.fromId === focus && l.toId === nodeId) || (l.toId === focus && l.fromId === nodeId))

  return (
    <div className="graph-wrap">
      <svg className="graph-svg" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Graphe des relations">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
          </marker>
        </defs>

        <g>
          {links.map((link) => {
            const dim = focus && focus !== link.fromId && focus !== link.toId
            return (
              <g key={link.id} style={{ opacity: dim ? 0.14 : 1, transition: 'opacity 150ms ease', color: link.color }}>
                <line
                  x1={link.from.x}
                  y1={link.from.y}
                  x2={link.to.x}
                  y2={link.to.y}
                  stroke={link.color}
                  strokeWidth={1 + (link.intensity ?? 3) * 0.6}
                  strokeOpacity={0.65}
                  markerEnd={link.bidirectional ? undefined : 'url(#arrow)'}
                  strokeDasharray={link.type === 'rivalite' || link.type === 'trahison' ? '5 4' : undefined}
                />
                {link.label && (
                  <text
                    x={(link.from.x + link.to.x) / 2}
                    y={(link.from.y + link.to.y) / 2 - 4}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="8.5"
                    opacity="0.85"
                  >
                    {link.label}
                  </text>
                )}
              </g>
            )
          })}
        </g>

        <g>
          {nodes.map((node) => {
            const dim = isDimmed(node.id)
            const isCharacter = node.kind === 'character'
            return (
              <g
                key={node.id}
                style={{ opacity: dim ? 0.25 : 1, cursor: 'pointer', transition: 'opacity 150ms ease' }}
                onMouseEnter={() => setHoverId(node.id)}
                onMouseLeave={() => setHoverId(null)}
                onClick={() => onSelect?.(node)}
              >
                {isCharacter ? (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={activeId === node.id ? 17 : 13}
                    fill={node.color}
                    fillOpacity="0.32"
                    stroke={node.color}
                    strokeWidth={activeId === node.id ? 2.4 : 1.4}
                  />
                ) : (
                  <rect
                    x={node.x - 11}
                    y={node.y - 11}
                    width={22}
                    height={22}
                    rx={5}
                    fill="#6fb3a8"
                    fillOpacity="0.24"
                    stroke="#6fb3a8"
                    strokeWidth={activeId === node.id ? 2.4 : 1.4}
                    transform={`rotate(45 ${node.x} ${node.y})`}
                  />
                )}
                <text
                  x={node.x}
                  y={node.y + (isCharacter ? 30 : 26)}
                  textAnchor="middle"
                  className="graph-node-label"
                  opacity={dim ? 0.4 : 0.92}
                >
                  {node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}
                </text>
              </g>
            )
          })}
        </g>
      </svg>
      <div className="graph-legend">
        <span>
          <span className="legend-dot" style={{ background: '#9c8cf5' }} />
          Personnage
        </span>
        <span>
          <span className="legend-dot" style={{ background: '#6fb3a8' }} />
          Lieu
        </span>
        {RELATION_TYPES.filter((type) => relationships.some((r) => r.type === type.value)).map((type) => (
          <span key={type.value}>
            <span className="legend-dot" style={{ background: TYPE_COLORS[type.value] }} />
            {type.label}
          </span>
        ))}
        <span className="muted">Cliquez sur un nœud pour l’éditer.</span>
      </div>
    </div>
  )
}

export { TYPE_COLORS }
