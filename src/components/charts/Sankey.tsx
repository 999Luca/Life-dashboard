import { sankey, sankeyLinkHorizontal, type SankeyNode, type SankeyLink } from 'd3-sankey'
import { useMemo, useState } from 'react'
import { fmtEur0 } from '@/lib/format'

export interface FlowNode {
  id: string
  name: string
  color: string
}
export interface FlowLink {
  source: string
  target: string
  value: number
}

type N = SankeyNode<FlowNode, object>
type L = SankeyLink<FlowNode, object>

export function SankeyChart({ nodes, links, height = 360, onClick }: { nodes: FlowNode[]; links: FlowLink[]; height?: number; onClick?: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null)
  const width = 760
  const graph = useMemo(() => {
    if (!links.length) return null
    const gen = sankey<FlowNode, object>()
      .nodeId((d) => d.id)
      .nodeWidth(12)
      .nodePadding(10)
      .extent([
        [1, 8],
        [width - 1, height - 8],
      ])
    return gen({ nodes: nodes.map((n) => ({ ...n })), links: links.map((l) => ({ ...l })) })
  }, [nodes, links, height])
  if (!graph) return null
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Geldfluss">
      <g fill="none">
        {graph.links.map((l: L, i) => {
          const t = l.target as N
          const s = l.source as N
          const active = !hover || hover === t.id || hover === s.id
          return (
            <path
              key={i}
              d={sankeyLinkHorizontal()(l) ?? undefined}
              stroke={t.color}
              strokeOpacity={active ? 0.38 : 0.08}
              strokeWidth={Math.max(1, l.width ?? 1)}
              style={{ transition: 'stroke-opacity .2s' }}
            />
          )
        })}
      </g>
      {graph.nodes.map((n: N) => {
        const left = (n.x0 ?? 0) < width / 2
        return (
          <g key={n.id} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => onClick?.(n.id)} className="cursor-pointer">
            <rect x={n.x0} y={n.y0} width={(n.x1 ?? 0) - (n.x0 ?? 0)} height={Math.max(1, (n.y1 ?? 0) - (n.y0 ?? 0))} rx={4} fill={n.color} />
            <text x={left ? (n.x1 ?? 0) + 8 : (n.x0 ?? 0) - 8} y={((n.y0 ?? 0) + (n.y1 ?? 0)) / 2} dy="0.35em" textAnchor={left ? 'start' : 'end'} fontSize={12} fill="var(--text)">
              {n.name} <tspan fill="var(--text-muted)">{fmtEur0((n.value ?? 0) as number)}</tspan>
            </text>
          </g>
        )
      })}
    </svg>
  )
}
