'use client'
import { useState } from 'react'

/** Daily or weekly columns for one measure, with a readout on hover or focus and the figures in a table. */
export function Columns({ title, points, unit = '', money }: { title: string; points: { label: string; value: number }[]; unit?: string; money?: string }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 640, H = 200, L = 44, B = 24, T = 14
  const say = (n: number) => (money ? n.toLocaleString('en-GB', { style: 'currency', currency: money }) : n.toLocaleString('en-GB') + unit)
  const top = Math.max(1, ...points.map((p) => p.value)), pow = 10 ** Math.floor(Math.log10(top))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((m) => (top / m <= 4) && (money || Number.isInteger(m))) ?? pow
  const max = Math.ceil(top / step) * step, ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step)
  const slot = (W - L) / Math.max(points.length, 1), w = Math.max(1, Math.min(24, slot - 2)), y = (v: number) => T + (H - T - B) * (1 - v / max)
  const every = Math.ceil(points.length / 6)
  return (
    <figure className="chart" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. The figures are in the table below.`} onMouseLeave={() => setAt(null)}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={L - 8} y={y(t) + 4} textAnchor="end">{t >= 10000 ? `${t / 1000}K` : t.toLocaleString('en-GB')}</text></g>)}
        {points.map((p, i) => {
          const x = L + i * slot + (slot - w) / 2, h = y(0) - y(p.value), r = Math.min(4, w / 2, h)
          return (
            <g key={p.label}>
              <rect className="hit" x={L + i * slot} y={T} width={slot} height={H - T - B} onMouseEnter={() => setAt(i)} />
              {p.value > 0 && <path className="col" pointerEvents="none" d={`M${x},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />}
              {i % every === 0 && <text x={L + i * slot + slot / 2} y={H - 6} textAnchor="middle">{p.label}</text>}
            </g>
          )
        })}
      </svg>
      {at !== null && <div className="tip" style={{ left: `${((L + (at + 0.5) * slot) / W) * 100}%` }}><strong>{say(points[at].value)}</strong> {points[at].label}</div>}
      <details><summary>Show as a table</summary><div className="scroll"><table><thead><tr><th>Period</th><th className="num">{title}</th></tr></thead><tbody>{points.map((p) => <tr key={p.label}><td>{p.label}</td><td className="num">{say(p.value)}</td></tr>)}</tbody></table></div></details>
    </figure>
  )
}
