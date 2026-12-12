import React, { useState, useRef, useMemo } from 'react'
import {
  Maximize2,
  Minimize2,
  Plus,
  Minus,
  Scan,
  UserRound,
  ChevronDown,
  Waypoints,
} from 'lucide-react'
import { money, tier } from './common'

const colors = { High: '#ed4756', Medium: '#f59c22', Low: '#5084ec' }
const lineColors = {
  High: '#ef6570',
  Medium: '#eaa03b',
  Low: '#759cec',
  Other: '#adbcd5',
}
const W = 880,
  H = 390
function position({ id, depth, edges, signals }) {
  const nodes = Object.keys(depth)
  const map = { [id]: [W / 2, H / 2 - 6] }
  const direct = nodes.filter((n) => depth[n] === 1)
  const left = direct.filter((n) =>
    edges.some((e) => e.src === n && e.dst === id),
  )
  const right = direct.filter((n) => !left.includes(n))
  const linked = (a, b) =>
    edges.some(
      (e) => (e.src === a && e.dst === b) || (e.dst === a && e.src === b),
    )
  const outer = nodes.filter((n) => depth[n] > 1)
  const children = [[], []]
  for (const n of outer.sort((a, b) => depth[a] - depth[b])) {
    const which = [left, right].map((side, i) =>
      [...side, ...children[i]].findIndex((b) => linked(n, b)),
    )
    children[which[0] >= 0 ? 0 : 1].push(n)
  }
  // Give each layer its own lane. Crowded or one-sided batches use a radial view.
  if (
    Math.max(left.length, right.length, ...children.map((c) => c.length)) > 5
  ) {
    const sorted = [...left, ...right, ...outer]
    sorted.forEach((n, i) => {
      const angle = (2 * Math.PI * i) / sorted.length
      map[n] = [440 + 345 * Math.cos(angle), 183 + 143 * Math.sin(angle)]
    })
    return map
  }
  ;[left, right].forEach((side, i) => {
    const sign = i ? 1 : -1
    const lane = children[i]
    const coverage = Math.min(282, (side.length - 1) * 117)
    side.forEach((n, j) => {
      const o = side.length === 1 ? 0 : j / (side.length - 1) - 0.5
      map[n] = [
        440 + sign * (lane.length ? 210 : 244) - sign * Math.abs(o) * 84,
        182 + coverage * o,
      ]
    })
    lane.sort(
      (a, b) =>
        side.findIndex((n) => linked(n, a)) -
        side.findIndex((n) => linked(n, b)),
    )
    lane.forEach((n, j) => {
      const o = lane.length === 1 ? 0 : j / (lane.length - 1) - 0.5
      map[n] = [
        440 + sign * (365 - Math.abs(o) * 52),
        184 + o * Math.min(286, (lane.length - 1) * 105),
      ]
    })
  })
  // A triangular return should stay visible when the selected corner changes.
  const loop = signals.find((s) => s.name === 'Circular flow')?.path
  if (loop?.length === 3 && left.length <= 2 && right.length <= 2) {
    const corners = loop.map((t) => t.src).filter((n) => n !== id)
    for (const corner of corners) {
      const side = left.includes(corner) ? left : right
      if (side.length === 2) map[side.find((n) => n !== corner)][1] = 285
      map[corner][1] = 85
    }
    map[id][1] = 230
  }
  return map
}

export default function Graph({ detail, accounts, select, hops, setHops }) {
  const [full, setFull] = useState(false)
  const [[x, y, k], setView] = useState([0, 0, 1])
  const [hover, setHover] = useState(null)
  const drag = useRef()
  const map = useMemo(() => position(detail), [detail])
  const { id, edges, depth } = detail
  const cycles =
    detail.signals.find((s) => s.name === 'Circular flow')?.path || []
  function zoom(factor) {
    const next = Math.min(3, Math.max(0.6, k * factor))
    setView([(x * next) / k, (y * next) / k, next])
  }
  const radius = (n) => (n === id ? 30 : depth[n] === 1 ? 20 : 15)
  function line({ src, dst, amount }) {
    const [x1, y1] = map[src],
      [x2, y2] = map[dst]
    const dx = x2 - x1,
      dy = y2 - y1,
      len = Math.hypot(dx, dy)
    const pair = src === id || dst === id
    const reverse = edges.some((e) => e.src === dst && e.dst === src)
    const bend = reverse ? 26 : 0
    const start = radius(src) + 4,
      end = radius(dst) + (dst === id ? 17 : 8)
    const p = [x1 + (dx * start) / len, y1 + (dy * start) / len]
    const q = [x2 - (dx * end) / len, y2 - (dy * end) / len]
    const mx = (x1 + x2) / 2 - (dy * bend) / len,
      my = (y1 + y2) / 2 + (dx * bend) / len
    const cycle = cycles.some((t) => t.src === src && t.dst === dst)
    const tone = cycle
      ? 'High'
      : pair
        ? tier(accounts[src === id ? dst : src])
        : 'Other'
    const label = money(amount)
    const active = !hover || src === hover || dst === hover
    return (
      <g key={src + '>' + dst} opacity={active ? 1 : 0.18}>
        <title>
          {src} → {dst} · {label}
        </title>
        <path
          d={`M${p} Q${mx} ${my} ${q}`}
          stroke={lineColors[tone]}
          markerEnd={`url(#arrow${tone})`}
          strokeWidth={cycle ? 2.3 : pair ? 1.8 : 1.45}
          fill="none"
        />
        {(cycle || pair || hover === src || hover === dst) &&
          len > 130 &&
          edges.length < 32 && (
            <g transform={`translate(${mx},${my})`}>
              <rect
                width={label.length * 7.4 + 13}
                height="21"
                rx="6"
                y="-10.5"
                x={-(label.length * 7.4 + 13) / 2}
                fill="#fff"
                stroke={cycle ? '#f8c8ce' : '#e0e6ef'}
              />
              <text y="4" fill={cycle ? '#cf3543' : '#48546a'}>
                {label}
              </text>
            </g>
          )}
      </g>
    )
  }
  function node(n) {
    const r = radius(n),
      c = colors[tier(accounts[n])],
      main = n === id
    const [cx, cy] = map[n]
    const active =
      !hover ||
      hover === n ||
      edges.some(
        (e) => [e.src, e.dst].includes(hover) && [e.src, e.dst].includes(n),
      )
    const label = n.length > 13 ? n.slice(0, 5) + '…' + n.slice(-5) : n
    return (
      <g
        key={n}
        role="button"
        tabIndex={0}
        aria-label={'Inspect ' + n}
        className="node"
        transform={`translate(${cx},${cy})`}
        opacity={active ? 1 : 0.4}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseEnter={() => setHover(n)}
        onMouseLeave={() => setHover(null)}
        onClick={() => select(n)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') select(n)
        }}
      >
        <title>
          {n} · Risk {accounts[n].risk}/100 · {accounts[n].count} transfers
        </title>
        <circle
          r={r + (main ? 11 : 4)}
          fill={c}
          fillOpacity={main ? 0.15 : 0.11}
          stroke={main ? c : 'none'}
          strokeOpacity=".5"
          strokeWidth="1.5"
        />
        <circle r={r + 1} stroke="white" strokeWidth={main ? 4 : 2} fill={c} />
        <UserRound
          x={-r * 0.58}
          y={-r * 0.59}
          size={r * 1.16}
          color="white"
          strokeWidth={2.1}
        />
        <g transform={`translate(0,${r + (main ? 26 : 17)})`}>
          <rect
            x={-(label.length * 8.2 + 22) / 2}
            y="-12"
            width={label.length * 8.2 + 22}
            height="23"
            rx="6"
            fill={main ? '#202940' : '#fbfcfe'}
            opacity={main ? 1 : 0.94}
          />
          <text
            y="4"
            fill={main ? 'white' : '#35425a'}
            fontSize={main ? 13 : 12.5}
            fontWeight={main ? 700 : 560}
          >
            {label}
          </text>
        </g>
      </g>
    )
  }
  return (
    <div
      className={'card graph ' + (full ? 'full' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setFull(false)
      }}
    >
      <header>
        <h2>
          <Waypoints />
          Transaction network
        </h2>
        <div className="row">
          <div className="dropdown">
            <select
              aria-label="Network depth"
              value={hops}
              onChange={(e) => setHops(+e.target.value)}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n} hop{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
            <ChevronDown />
          </div>
          <button
            className="icon bordered"
            aria-label={full ? 'Exit full screen' : 'Full screen'}
            onClick={() => setFull(!full)}
          >
            {full ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
      </header>
      <div className="plot">
        <svg
          className="canvas"
          viewBox="0 0 880 390"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = [e.clientX, e.clientY, x, y]
          }}
          onPointerMove={(e) => {
            if (!drag.current) return
            const [a, b, s, t] = drag.current
            const scale = e.currentTarget.getScreenCTM().a
            setView([
              s + (e.clientX - a) / scale,
              t + (e.clientY - b) / scale,
              k,
            ])
          }}
          onLostPointerCapture={() => (drag.current = null)}
        >
          <defs>
            {Object.entries(lineColors).map(([key, color]) => (
              <marker
                id={'arrow' + key}
                key={key}
                orient="auto"
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3"
              >
                <path d="M0 0L6 3L0 6Z" fill={color} />
              </marker>
            ))}
          </defs>
          <g
            transform={`translate(${440 + x},${195 + y}) scale(${k}) translate(-440,-195)`}
          >
            {edges.map(line)}
            {Object.keys(depth).map(node)}
          </g>
        </svg>
      </div>
      <div className="legend">
        <div className="row">
          {Object.entries(colors).map(([name, c]) => (
            <span key={name}>
              <i style={{ background: c }} />
              {name} risk
            </span>
          ))}
          {detail.truncated && <small>Top 18 shown</small>}
        </div>
        <div className="tools">
          {[
            [Plus, 'Zoom in', () => zoom(1.2)],
            [Minus, 'Zoom out', () => zoom(0.83)],
            [Scan, 'Reset view', () => setView([0, 0, 1])],
          ].map(([Icon, name, action]) => (
            <button key={name} aria-label={name} title={name} onClick={action}>
              <Icon />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
