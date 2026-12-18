import { PerspectiveCamera, Vector3, Matrix4 } from 'three'
import { initialPitch, radius } from './layout'
import { money } from './common'

const tau = Math.PI * 2
const grid = []
// A world-space reference plane. The oblique axes make camera rotation legible.
for (let i = -32; i <= 32; i++)
  for (let j = -32; j <= 32; j++) {
    grid.push(new Vector3((i * 0.92 - j * 0.39) * 0.56, -3.44, (i * 0.39 + j * 0.92) * 0.56))
  }

export const home = () => ({ azimuth: 0, pitch: initialPitch, zoom: 1, x: 0, y: 0 })
const constrain = (v, min, max) => Math.max(min, Math.min(v, max))

function disk(ctx, x, y, r, paint) {
  ctx.fillStyle = paint
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fill()
}

function stroke(ctx, points, color, width = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y)
  ctx.stroke()
}

function bloom(ctx, x, y, r, color, strength) {
  const paint = ctx.createRadialGradient(x, y, 0, x, y, r)
  paint.addColorStop(0, color + strength)
  paint.addColorStop(1, color + '00')
  disk(ctx, x, y, r, paint)
}

// A sphere's visible hemisphere is independent of camera rotation. Cache its
// per-pixel diffuse, rim and highlight lighting, then project by actual distance.
const texturesByColor = new Map()
function sphere(pigment) {
  if (texturesByColor.has(pigment)) return texturesByColor.get(pigment)
  const texture = document.createElement('canvas')
  texture.width = texture.height = 192
  const ctx = texture.getContext('2d')
  const image = ctx.createImageData(192, 192)
  const base = pigment.match(/[a-f0-9]{2}/gi).map((v) => parseInt(v, 16))
  for (let j = 0; j < 192; j++)
    for (let i = 0; i < 192; i++) {
      const x = (i - 95.5) / 96,
        y = (95.5 - j) / 96
      const dist = x * x + y * y
      if (dist > 1) continue
      const z = Math.sqrt(1 - dist)
      const diffuse = -0.46 * x + 0.68 * y + 0.53 * z
      const light = Math.pow((diffuse + Math.sqrt(diffuse * diffuse + 0.058)) * 0.5, 0.77)
      const shine = Math.pow(Math.max(0, -0.34 * x + 0.565 * y + 0.752 * z), 14)
      const rim = (1 - z) ** 3.18
      const bounce = Math.max(0, 0.63 * x - 0.7 * y + 0.32 * z) ** 6
      const index = (j * 192 + i) * 4
      for (let k = 0; k < 3; k++) {
        image.data[index + k] =
          base[k] * (0.19 + 0.88 * light + 0.75 * rim + 0.48 * bounce) + shine * 51 + rim * 68
      }
      image.data[index + 3] = Math.min(255, (1 - dist) * 7680)
    }
  ctx.putImageData(image, 0, 0)
  texturesByColor.set(pigment, texture)
  return texture
}

// Measure distance to the same projected polyline used for drawing the curve.
function distanceSquared(p, a, b) {
  const x = b.x - a.x,
    y = b.y - a.y
  const t = constrain(((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1), 0, 1)
  return (p.x - a.x - t * x) ** 2 + (p.y - a.y - t * y) ** 2
}

function arrow(ctx, a, b, color, size) {
  ctx.save()
  ctx.translate(b.x, b.y)
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x))
  ctx.beginPath()
  ctx.moveTo(size * 0.65, 0)
  ctx.lineTo(-size * 0.55, -size * 0.42)
  ctx.lineTo(-size * 0.3, 0)
  ctx.lineTo(-size * 0.55, size * 0.42)
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function markSelection(ctx, screen, color, r) {
  ctx.save()
  ctx.translate(screen.x, screen.y)
  ctx.lineWidth = 1
  ctx.strokeStyle = color + 'aa'
  ctx.beginPath()
  ctx.arc(0, 0, r + 6, 0, tau)
  ctx.stroke()
  ctx.strokeStyle = color + '62'
  ctx.setLineDash([1.2, 3.4])
  ctx.beginPath()
  ctx.arc(0, 0, r + 10, 0, tau)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.strokeStyle = color
  ctx.lineWidth = 1.6
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.arc(0, 0, r + 12, -0.23, 0.23)
    ctx.stroke()
    ctx.rotate(tau / 4)
  }
  ctx.restore()
}

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

export function makeStage(canvas, model, backdrop, labels) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const bg = document.createElement('canvas')
  const base = bg.getContext('2d', { alpha: false })
  const css = getComputedStyle(canvas)
  const cache = {}
  const color = (key) => (cache[key] ??= css.getPropertyValue('--' + key).trim())
  const colors = { High: color('high'), Medium: color('medium'), Low: color('low') }
  const steel = color('steel'),
    orange = color('signal'),
    hot = color('hot'),
    wire = color('wire')
  const textures = Object.fromEntries(
    Object.entries(colors).map(([level, col]) => [level, sphere(col)]),
  )
  const camera = new PerspectiveCamera(36, 1, 0.1, 80)
  const matrix = new Matrix4()
  const viewVector = new Vector3()
  const ids = new Set(model.nodes.map((n) => n.id))
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  let width, height, cx, cy, scale, stamp, flat, small, sizeFactor, controls
  const project = (point) => {
    viewVector.copy(point).applyMatrix4(matrix)
    const depth = radius - point.dot(camera.position) / radius
    return {
      x: cx + (viewVector.x * width) / 2,
      y: cy - (viewVector.y * height) / 2,
      z: depth,
      scale: radius / depth,
    }
  }
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    small = width < 620
    // Keep floating labels and amounts clear of the map controls.
    const viewport = canvas.closest('.viewport')
    const origin = canvas.getBoundingClientRect()
    controls = Array.from(
      viewport.querySelectorAll('.scenario-note,.switch,.map-tools,.legend'),
      (el) => {
        const rect = el.getBoundingClientRect()
        return {
          left: rect.left - origin.left - 3,
          top: rect.top - origin.top - 3,
          right: rect.right - origin.left + 3,
          bottom: rect.bottom - origin.top + 3,
        }
      },
    )
    canvas.width = bg.width = Math.round(width * dpr)
    canvas.height = bg.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    base.setTransform(dpr, 0, 0, dpr, 0, 0)
    stamp = null
  }
  function orient(view, mode) {
    flat = mode === 'flat'
    const { zoom, x, y } = view
    const pitch = flat ? initialPitch : view.pitch,
      yaw = flat ? 0 : view.azimuth
    cx = width / 2 + x
    cy = height / 2 + (small ? 22 : 17) + y
    scale =
      Math.max(6, Math.min(width / (small ? 12.6 : 13.35), (height - (small ? 114 : 132)) / 7.05)) *
      zoom
    sizeFactor = constrain(scale / 72, 0.62, 1.67)
    camera.position.setFromSphericalCoords(radius, Math.PI / 2 - pitch, yaw)
    camera.lookAt(0, 0, 0)
    camera.aspect = width / height
    camera.fov = (360 / Math.PI) * Math.atan(height / (2 * radius * scale))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // Fit the rotated bounding box for 1x. Manual zoom and pan remain independent.
    if (!flat && (yaw || pitch !== initialPitch)) {
      let fit = 1
      for (const node of model.nodes) {
        const projected = project(node.position)
        fit = Math.min(
          fit,
          ((width / 2 - 44) * zoom) / (Math.abs(projected.x - cx) || 1),
          (Math.max(48, height / 2 - 106) * zoom) / (Math.abs(projected.y - cy) || 1),
        )
      }
      if (fit < 1) {
        scale *= fit
        sizeFactor = constrain(scale / 72, 0.56, 1.67)
        camera.fov = (360 / Math.PI) * Math.atan(height / (2 * radius * scale))
        camera.updateProjectionMatrix()
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      }
    }
    for (const node of model.nodes) {
      node.screen = project(node.position)
      node.r = node.size * sizeFactor * constrain(node.screen.scale, 0.66, 1.55)
    }
    for (const edge of model.edges) {
      edge.screen = edge.points.map(project)
    }
  }

  function context(showContext) {
    const sky = base.createRadialGradient(
      width * 0.47,
      height * 0.48,
      0,
      width * 0.47,
      height * 0.48,
      width * 0.74,
    )
    sky.addColorStop(0, color('raised'))
    sky.addColorStop(0.82, color('canvas'))
    base.fillStyle = sky
    base.fillRect(0, 0, width, height)
    if (flat) return
    base.fillStyle = wire
    for (const p of grid) {
      const s = project(p)
      if (s.z < 4 || s.x < 0 || s.x > width || s.y > height || s.y < 0) continue
      base.globalAlpha = constrain((30 - s.z) / 31, 0, 0.51)
      const w = constrain(s.scale * 1.38, 0.85, 2.1)
      base.fillRect(s.x, s.y, w, w)
    }
    base.globalAlpha = 1
    // Occasional ruled lines and the projected footprints register height on the plane.
    for (let i = 0; i < 64; i += 8) {
      for (let j = 0; j < 64; j += 1) {
        for (const p of [
          [grid[i * 65 + j], grid[i * 65 + j + 1]],
          [grid[j * 65 + i], grid[(j + 1) * 65 + i]],
        ]) {
          const pair = p.map(project)
          if (pair[0].z > 6 && pair[1].z > 6) {
            base.globalAlpha = constrain((28 - pair[0].z) / 110, 0, 0.15)
            stroke(base, pair, wire, 0.7)
          }
        }
      }
    }
    base.globalAlpha = 1
    if (showContext) {
      for (const n of backdrop.nodes) {
        n.screen = project(n.position)
        const { x, y, z } = n.screen
        const fade = Math.hypot((x - cx) / width, (y - cy) / height)
        n.alpha =
          ids.has(n.id) || z < 4
            ? 0
            : constrain((fade - 0.16) * 1.3, 0.035, 0.52) * constrain((z - 4) / 6, 0.15, 1)
      }
      base.lineWidth = 0.65
      base.strokeStyle = steel
      for (const [a, b] of backdrop.edges) {
        const opacity = Math.min(a.alpha, b.alpha)
        if (!opacity) continue
        base.globalAlpha = opacity * 0.31
        base.beginPath()
        base.moveTo(a.screen.x, a.screen.y)
        base.lineTo(b.screen.x, b.screen.y)
        base.stroke()
      }
      for (const n of backdrop.nodes) {
        const { x, y, scale } = n.screen
        if (!n.alpha || x < 0 || x > width || y < 0 || y > height) continue
        base.globalAlpha = n.alpha
        const r = n.size * scale
        if (r > 3.1) bloom(base, x, y, 2 * r, steel, '70')
        else disk(base, x, y, r, steel)
      }
      base.globalAlpha = 1
    }
    // Ground references under the main accounts, projected with the same camera.
    for (const node of model.nodes) {
      if (node.depth > 1) continue
      const p = node.position
      const foot = project(new Vector3(p.x, -3.44, p.z))
      const tone = colors[node.risk]
      base.setLineDash([2, 5])
      stroke(base, [node.screen, foot], tone + (node.depth ? '36' : '7b'), 1)
      base.setLineDash([])
      base.strokeStyle = tone + '68'
      base.beginPath()
      base.ellipse(
        foot.x,
        foot.y,
        (node.depth ? 5 : 17) * foot.scale,
        (node.depth ? 1.6 : 5) * foot.scale,
        0,
        0,
        tau,
      )
      base.stroke()
      if (!node.depth) bloom(base, foot.x, foot.y, 62 * foot.scale, tone, '14')
    }
  }

  function pick(point, showContext) {
    let closest = null
    let distance = 9 ** 2
    for (const edge of model.edges) {
      if (!edge.indices.length || !edge.screen) continue
      for (let i = 1; i < edge.screen.length; i++) {
        const d = distanceSquared(point, edge.screen[i - 1], edge.screen[i])
        if (d < distance) {
          closest = edge
          distance = d
        }
      }
    }
    if (!closest && !flat && showContext) {
      for (const node of backdrop.nodes) {
        if (!node.screen || node.alpha < 0.18) continue
        const d = (node.screen.x - point.x) ** 2 + (node.screen.y - point.y) ** 2
        if (d < distance) {
          closest = node
          distance = d
        }
      }
    }
    return closest
  }

  function draw({ view, mode, showContext, focus, active, progress, playing, showIds, hover }) {
    if (!width || !height) return
    const key = [view.x, view.y, view.pitch, view.azimuth, view.zoom, mode, showContext].join('/')
    if (key !== stamp) {
      orient(view, mode)
      context(showContext)
      stamp = key
    }
    ctx.drawImage(bg, 0, 0, width, height)
    if (hover?.group && showContext && !flat) {
      for (const node of backdrop.nodes) {
        if (node.group === hover.group && node.alpha > 0)
          disk(ctx, node.screen.x, node.screen.y, node.size * node.screen.scale, steel + 'cc')
      }
    }
    const neighbors = new Set([focus])
    const priceTags = []
    const wave = active && model.edges.find((e) => e.src === active.src && e.dst === active.dst)
    const highlight = model.layer && model.layer.at(-1).id === active?.id
    for (const e of model.edges) {
      const followed = e === wave
      const chosen = e === hover || e.src === focus || e.dst === focus
      if (chosen) {
        neighbors.add(e.src)
        neighbors.add(e.dst)
      }
      const future = model.caseReplay && wave && e.indices[0] > wave.indices[0]
      const lit = highlight ? model.layer.some((t) => t.src === e.src && t.dst === e.dst) : e.trace && !future
      const important = lit || followed
      const bright = chosen || followed
      const tone = important ? orange : steel
      const points = e.screen
      ctx.globalAlpha = focus && !chosen ? 0.18 : future && !chosen ? 0.55 : 1
      const weight = e === hover ? 3.2 : followed ? 2.55 : important ? 1.9 : bright ? 1.7 : 1.08
      if (important) {
        stroke(ctx, points, tone + '12', weight + 10)
        stroke(ctx, points, tone + '24', weight + 4)
      }
      stroke(ctx, points, important ? tone : bright ? steel : steel + '95', weight)
      if (!small || important || chosen)
        arrow(
          ctx,
          points[21],
          points[22],
          important ? hot : bright ? steel : wire,
          important ? 10 : 7,
        )
      if (chosen || (model.caseReplay ? followed : important)) priceTags.push(e)
      if (followed) {
        const time = playing || progress ? progress : 0.44
        const p = project(e.curve.getPoint(time))
        const tail = project(e.curve.getPoint(Math.max(0, time - 0.16)))
        const beam = ctx.createLinearGradient(tail.x, tail.y, p.x, p.y)
        beam.addColorStop(0, orange + '00')
        beam.addColorStop(1, color('focus'))
        stroke(ctx, [tail, p], beam, 3)
        bloom(ctx, p.x, p.y, 22, orange, 'b0')
        disk(ctx, p.x, p.y, 3.2, color('text'))
      }
    }
    ctx.globalAlpha = 1
    const occupied = [...controls]
    for (const node of [...model.nodes].sort((a, b) => b.screen.z - a.screen.z)) {
      const { x, y } = node.screen
      const r = node.r
      const tone = colors[node.risk]
      const main = !node.depth
      const hovered = focus === node.id
      ctx.globalAlpha = focus && !neighbors.has(node.id) && !main ? 0.34 : 1
      const pad = r + (main ? 13 : 2)
      occupied.push({ left: x - pad, right: x + pad, top: y - pad, bottom: y + pad })
      if (!flat) {
        bloom(
          ctx,
          x,
          y,
          r * (main ? 3.5 : 3.2),
          tone,
          node.risk === 'High' ? '51' : node.risk === 'Medium' ? '2e' : '18',
        )
        ctx.save()
        ctx.beginPath()
        ctx.arc(x, y, r, 0, tau)
        ctx.clip()
        ctx.drawImage(textures[node.risk], x - r - 0.5, y - r - 0.5, r * 2 + 1, r * 2 + 1)
        ctx.restore()
      } else disk(ctx, x, y, r, tone)
      if (main) markSelection(ctx, node.screen, tone, r)
      if (hovered && !main) {
        ctx.beginPath()
        ctx.arc(x, y, r + 5, 0, tau)
        ctx.lineWidth = 1.5
        ctx.strokeStyle = tone
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    const priority = [...model.nodes].sort(
      (a, b) => (b.id === focus) - (a.id === focus) || a.depth - b.depth || b.size - a.size,
    )
    for (const node of priority) {
      const { x, y } = node.screen
      const main = node.depth === 0
      const hovered = focus === node.id
      const label = labels.get(node.id)
      if (!label) continue
      const elem = label.firstElementChild
      const w = (main ? 9 : 7.6) * elem.textContent.length + 16
      const margin = node.r + (main ? 29 : 16)
      const offsets = [
        [0, margin],
        [0, -margin],
        [margin + w / 2 - 7, 0],
        [-margin - w / 2 + 7, 0],
      ]
      if (!main && y < cy - 50) [offsets[0], offsets[1]] = [offsets[1], offsets[0]]
      if (model.caseReplay && !main) {
        const side = node.depth === 2 ? 1 : -1
        offsets.unshift([side * (node.r + w / 2 + 3), 0])
      }
      const show =
        hovered ||
        main ||
        (showIds &&
          (!small || node.branch || (node.depth <= 1 && (node.r > 8 || node.delta))) &&
          (!focus || neighbors.has(node.id)))
      const point =
        show &&
        offsets.find(([dx, dy]) => {
          const left = x + dx - w / 2,
            right = left + w,
            top = y + dy - 12,
            bottom = top + 24
          const candidate = { left, right, top, bottom }
          if (
            !hovered &&
            !main &&
            (left < 1 ||
              right > width ||
              top < 64 ||
              bottom > height - 36 ||
              occupied.some((b) => overlaps(b, candidate)))
          )
            return false
          occupied.push(candidate)
          return true
        })
      const visible = x >= 0 && x <= width && y >= 0 && y <= height
      label.style.visibility = visible ? 'visible' : 'hidden'
      label.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%, -50%)'
      label.style.zIndex = hovered ? 4 : main ? 3 : node.depth === 1 ? 2 : 1
      elem.style.opacity = point ? 1 : 0
      if (point)
        elem.style.transform =
          'translate(-50%,-50%) translate(' + point[0] + 'px,' + point[1] + 'px)'
    }
    ctx.font = '500 12px "IBM Plex Mono", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const e of priceTags.sort((a, b) => (b === wave) - (a === wave))) {
      if (focus && e.src !== focus && e.dst !== focus) continue
      if (!showIds && !focus) continue
      const price = money(e === wave ? active.amount : e.amount)
      const w = ctx.measureText(price).width + 10
      if (small && !focus && e !== wave) continue
      for (const i of [16, 13, 19, 10, 22, -16, -13, -19]) {
        const n = Math.abs(i),
          p = e.screen[n],
          q = e.screen[n + 1]
        const length = Math.hypot(q.x - p.x, q.y - p.y) || 1
        const nx = (q.y - p.y) / length,
          ny = (p.x - q.x) / length
        const side = (ny > 0 ? -1 : 1) * Math.sign(i)
        const offset = ((Math.abs(nx) * w) / 2 + Math.abs(ny) * 10 + 6) * side
        const x = p.x + nx * offset,
          y = p.y + ny * offset
        const rect = { left: x - w / 2, right: x + w / 2, top: y - 12, bottom: y + 12 }
        if (
          rect.top < 65 ||
          rect.bottom > height - 40 ||
          rect.left < 0 ||
          rect.right > width ||
          occupied.some((b) => overlaps(b, rect))
        )
          continue
        occupied.push(rect)
        ctx.strokeStyle = color('surface')
        ctx.lineWidth = 5
        ctx.strokeText(price, x, y)
        ctx.fillStyle = e.trace || e === wave ? hot : steel
        ctx.fillText(price, x, y)
        break
      }
    }
  }
  return { draw, resize, pick }
}
