import { Vector3, QuadraticBezierCurve3 } from 'three'
import { tier } from './common'

export const initialPitch = 0.39
export const radius = 18

function random(seed) {
  // Local repeatable jitter keeps the layout stable across replay and camera resets.
  let n = 1779033703
  for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 3432918353)
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

// Place branches in 3D with space for IDs in the home camera projection.
function point(x, up, depth) {
  const c = Math.cos(initialPitch),
    s = Math.sin(initialPitch)
  const factor = 1 - depth / radius
  return new Vector3(x * factor, up * factor * c + depth * s, -up * factor * s + depth * c)
}

function layout({ id, depth, edges, signals }) {
  const ids = Object.keys(depth)
  const rand = random(id)
  const positions = new Map([[id, point(0, -0.16, 0.45)]])
  const ring = signals.find((s) => s.name === 'Circular flow')?.path || []
  const inCycle = new Set(ring.map((t) => t.src))
  const connected = (a, b) =>
    edges.some((e) => (e.src === a && e.dst === b) || (e.dst === a && e.src === b))
  const neighbors = ids.filter((n) => depth[n] === 1)
  const inwards = neighbors.filter((n) => edges.some((e) => e.src === n && e.dst === id))
  const outwards = neighbors.filter((n) => !inwards.includes(n))
  const sides = [inwards, outwards]
  const fringe = [[], []]
  const sideOf = new Map()
  sides.forEach((list, i) => {
    list.sort((a, b) => +inCycle.has(b) - +inCycle.has(a))
    list.forEach((n) => sideOf.set(n, i))
  })
  for (const n of ids.filter((n) => depth[n] > 1).sort((a, b) => depth[a] - depth[b])) {
    const parent = [...sideOf.keys()].find((p) => connected(n, p))
    const i = sideOf.get(parent) ?? 0
    sideOf.set(n, i)
    fringe[i].push(n)
  }
  // Splitting a large fan over two shells keeps the hub visible from any bearing.
  if (Math.max(...sides.map((l) => l.length), ...fringe.map((l) => l.length)) > 5) {
    const others = [...inwards, ...outwards, ...fringe.flat()]
    const inner = others.length > 10 ? Math.min(7, neighbors.length) : 0
    others.forEach((n, i) => {
      const small = i < inner,
        count = small ? inner : others.length - inner
      const angle = ((i - (small ? 0 : inner)) * 2 * Math.PI) / count + (small ? 0.45 : -0.1)
      positions.set(
        n,
        point(
          Math.cos(angle) * (small ? 2.5 : 4.91),
          Math.sin(angle) * (small ? 1.55 : 2.75),
          2.8 * Math.sin(angle * 2 + 0.2),
        ),
      )
    })
    return positions
  }
  sides.forEach((list, i) => {
    const sign = i ? 1 : -1
    const outer = fringe[i]
    const firstInLoop = inCycle.has(list[0]) && inCycle.size >= 3
    list.forEach((n, j) => {
      const atTop = j === 0 && firstInLoop
      const count = list.length - Number(firstInLoop)
      const ratio = count > 1 ? (j - Number(firstInLoop)) / (count - 1) : 0.5
      const vertical = firstInLoop
        ? 0.5 - 2.92 * ratio
        : (0.5 - ratio) * Math.min(5, (count - 1) * 2.3)
      const up = atTop ? (i ? 2.4 : 1.77) : vertical + (rand() - 0.5) * 0.27
      const x = atTop
        ? i
          ? 1.85
          : 2.51
        : (outer.length ? 3.32 : 4.03) - 0.19 * up * up + rand() * 0.38
      positions.set(n, point(sign * x, up, -up * 1.16 + (rand() - 0.5) * 2))
    })
    outer.sort(
      (a, b) => list.findIndex((p) => connected(p, a)) - list.findIndex((p) => connected(p, b)),
    )
    outer.forEach((n, j) => {
      const parent = list.find((p) => connected(p, n))
      const ratio = outer.length > 1 ? j / (outer.length - 1) : 0.5
      const up =
        outer.length === 1 && parent ? positions.get(parent).y * 0.77 + 0.4 : 2.66 - 5.22 * ratio
      positions.set(
        n,
        point(
          sign * (5.36 - 0.13 * up * up + rand() * 0.35),
          up + rand() * 0.43 - 0.2,
          -up * 0.88 + (rand() - 0.5) * 2.5,
        ),
      )
    })
  })
  return positions
}

// A path can go beyond the current hop filter. Isolate the actual route for playback.
export function isolate(detail, path) {
  if (!path) return detail
  const ids = [...new Set(path.flatMap((e) => [e.src, e.dst]))]
  const depth = { [detail.id]: 0 }
  for (let d = 1; d < ids.length; d++) {
    for (const { src, dst } of path) {
      if (depth[src] === d - 1 && !Object.hasOwn(depth, dst)) depth[dst] = d
      if (depth[dst] === d - 1 && !Object.hasOwn(depth, src)) depth[src] = d
    }
  }
  const edges = new Map()
  for (const { src, dst, amount } of path) {
    const k = src + '>' + dst
    edges.set(k, { src, dst, amount: amount + (edges.get(k)?.amount || 0) })
  }
  return {
    ...detail,
    edges: [...edges.values()],
    depth,
    timeline: path,
    timelineTotal: path.length,
  }
}

function branchLayout(flow) {
  const positions = new Map()
  const start = flow.funding ? -2.35 : -4.5
  if (flow.funding) positions.set(flow.path[0].src, point(-5, 0, -1))
  positions.set(flow.splitter, point(start, 0, 0))
  positions.set(flow.sink, point(4.7, 0, 0))
  const byId = new Map(flow.path.map((t) => [t.id, t]))
  flow.branches.forEach((ids, row) => {
    const y = 2.25 - (4.5 * row) / (flow.branches.length - 1)
    ids.slice(1).forEach((id, col) => {
      const x = start + ((4.7 - start) * (col + 1)) / ids.length
      positions.set(byId.get(id).src, point(x, y, y * 0.8))
    })
  })
  return positions
}

// Align each first-layer relay with its next payment. Vary depth for orbiting.
function caseLayout({ hub, path }) {
  const positions = new Map([[hub, point(-1.48, 0, 0.65)]])
  const credits = path.filter((t) => t.dst === hub)
  credits.forEach(({ src }, i) => {
    const y = 2.52 - (5.04 * i) / (credits.length - 1)
    positions.set(src, point(-4.85 + y * y * 0.07, y, -y * 0.9))
  })
  const payouts = path.filter((t) => t.src === hub)
  payouts.forEach(({ dst }, i) => {
    const y = 2.8 - (5.6 * i) / (payouts.length - 1)
    const next = path.find((t) => t.src === dst)
    positions.set(dst, point(1.95 - y * y * 0.065, y, y * 0.8))
    if (next) positions.set(next.dst, point(4.93 - y * y * 0.04, y, -1.55 + y * 0.75))
  })
  return positions
}

function routeLayout(detail) {
  const path = detail.timeline
  const ids = [path[0].src, ...path.map((e) => e.dst)]
  const circular = ids[0] === ids.at(-1)
  if (circular) ids.pop()
  if (new Set(ids).size !== ids.length || path.some((e, i) => e.src !== ids[i]))
    return layout(detail)
  const anchor = ids.indexOf(detail.id)
  return new Map(
    ids.map((id, i) => {
      if (circular && ids.length > 2) {
        const t = ((i - anchor) * Math.PI * 2) / ids.length
        return [id, point(4.34 * Math.sin(t), 0.25 - 2.52 * Math.cos(t), 2.5 * Math.cos(t))]
      }
      const fraction = i / (ids.length - 1)
      const theta = fraction * Math.PI * 1.65
      return [id, point((fraction - 0.5) * 9, 1.45 * Math.cos(theta), 2.4 * Math.sin(theta - 0.84))]
    }),
  )
}

// Give a collection followed by a return and a split its own lanes.
// If a case has another shape, use the general network layout.
function linkedLayout(detail, flow) {
  const loop = flow.leadIn.slice(1 - flow.loopLength)
  const payers = flow.leadIn.slice(0, 1 - flow.loopLength)
  if (
    loop.length !== 2 ||
    payers.length < 2 ||
    payers.length > 6 ||
    payers.some((t) => t.dst !== flow.splitter) ||
    flow.branches.length !== 2 ||
    flow.branches.some((b) => b.length !== 2)
  )
    return layout(detail)
  const via = flow.branches.map((b) => flow.path.find((t) => t.id === b[0]).dst)
  const positions = new Map([
    [flow.splitter, point(-1.25, -0.45, 0.7)],
    [loop[0].dst, point(-1.72, 2.06, -1.4)],
    [loop[1].dst, point(1.22, 2.3, 1.8)],
    [via[0], point(1.85, 0.22, -1.1)],
    [via[1], point(1.36, -2.32, 1.55)],
    [flow.sink, point(4.62, -0.85, 0.25)],
  ])
  payers.forEach((t, i) => {
    const y = 2.58 - (i * 5.25) / (payers.length - 1)
    positions.set(t.src, point(-4.1 + 0.08 * y * y, y, -y * 0.77))
  })
  if (
    positions.size !== payers.length + 6 ||
    [...positions.keys()].some((id) => !Object.hasOwn(detail.depth, id))
  )
    return layout(detail)
  const rest = Object.keys(detail.depth).filter((id) => !positions.has(id))
  rest.sort((a, b) => {
    const position = (id) =>
      payers.findIndex((t) =>
        detail.edges.some(
          (e) => (e.src === id && e.dst === t.src) || (e.dst === id && e.src === t.src),
        ),
      )
    return position(a) - position(b)
  })
  rest.forEach((id, i) =>
    positions.set(
      id,
      point(-5.65, 2.66 - (i * 5.32) / Math.max(1, rest.length - 1), 1.65 * Math.cos(i)),
    ),
  )
  return positions
}

export function networkModel(detail, accounts, isolated, scenario, linked) {
  const baseline = scenario?.anchor
  const sameSet =
    baseline?.id === detail.id &&
    Object.keys(detail.depth).length === Object.keys(baseline.depth).length &&
    Object.keys(detail.depth).every((id) => baseline.depth[id] === detail.depth[id])
  const sequence = isolated ? isolated.joined && isolated : linked
  const coords = isolated?.caseReplay
    ? caseLayout(isolated)
    : sequence
    ? linkedLayout(detail, sequence)
    : isolated?.branches
      ? branchLayout(isolated)
      : isolated
        ? routeLayout(detail)
        : layout(sameSet ? baseline : detail)
  const nodes = [...coords].map(([id, position]) => {
    const depth = detail.depth[id]
    const risk = tier(accounts[id])
    const delta = scenario ? accounts[id].risk - scenario.base[id].risk : 0
    return {
      id,
      depth,
      branch: !!isolated?.branches || !!isolated?.caseReplay,
      position,
      risk,
      score: accounts[id].risk,
      delta,
      size: !depth
        ? 28
        : isolated?.caseReplay
          ? depth === 1 ? 10 : 6
        : isolated?.branches
          ? id === isolated.sink
            ? 23
            : 15
          : depth === 1
            ? risk === 'High'
              ? 17
              : risk === 'Medium'
                ? 13
                : 11
            : risk === 'Low'
              ? 6
              : 8,
    }
  })
  const ring = sequence
    ? [...sequence.leadIn, ...sequence.path]
    : detail.signals.find((s) => s.name === 'Circular flow')?.path || []
  const ledger = new Map()
  detail.timeline.forEach((e, i) => {
    const pair = e.src + '>' + e.dst
    if (!ledger.has(pair)) ledger.set(pair, [])
    ledger.get(pair).push(i)
  })
  const edges = detail.edges.map((e) => {
    const a = coords.get(e.src),
      b = coords.get(e.dst)
    const trace = !!isolated || ring.some((t) => t.src === e.src && t.dst === e.dst)
    const control = a.clone().lerp(b, 0.5)
    const dx = b.x - a.x,
      dy = b.y - a.y
    const reverse = detail.edges.some((t) => t.src === e.dst && t.dst === e.src)
    if (reverse) {
      const normal = new Vector3(-dy, dx, 0).normalize().multiplyScalar(1.25)
      control.add(normal)
    } else if (sequence) {
      control.y += 0.14
      control.z -= 0.4
    } else if (isolated?.caseReplay) {
      control.x += e.dst === detail.id ? 0.65 : -0.45
      control.z -= 0.36
    } else if (isolated) {
      control.y += isolated?.branches ? 0.18 : 0.78
      control.z -= 0.5
    } else if (trace) {
      // Bend the three return legs away from the centre of the loop.
      const upper = detail.depth[e.src] && detail.depth[e.dst]
      control.y += upper ? 1.1 : 0.61
      control.x += upper ? 0.25 : Math.sign(control.x) * 0.85
      control.z += upper ? -0.45 : 1.13
    } else {
      control.y += 0.22 + Math.abs(dx) * 0.07
      control.z -= 0.3
    }
    const curve = new QuadraticBezierCurve3(a, control, b)
    return {
      ...e,
      indices: ledger.get(e.src + '>' + e.dst) || [],
      trace,
      curve,
      points: curve.getPoints(32),
    }
  })
  const layer = isolated?.caseReplay && detail.signals.find((s) => s.name === 'Layering')
  return { nodes, edges, caseReplay: !!isolated?.caseReplay, layer: layer?.path }
}

export function distantNetwork(links, accounts) {
  const clusters = new Map()
  const rand = random('context')
  const nodes = new Map()
  for (const [a, b] of links)
    for (const id of [a, b]) {
      if (nodes.has(id)) continue
      const group = accounts[id].group
      if (!clusters.has(group)) {
        const j = clusters.size
        const angle = 2.39996 * j + 0.32
        const distance = 7.6 + rand() * 3.9
        clusters.set(
          group,
          new Vector3(Math.cos(angle) * distance, rand() * 3.4 - 1.3, Math.sin(angle) * distance),
        )
      }
      const offset = new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5)
      offset.multiplyScalar(2.3 + rand() * 3.7)
      offset.y *= 0.66
      const position = offset.add(clusters.get(group))
      nodes.set(id, { id, group, position, size: rand() * 1.8 + 0.6 })
    }
  return { nodes: [...nodes.values()], edges: links.map(([a, b]) => [nodes.get(a), nodes.get(b)]) }
}
