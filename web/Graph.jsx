import { unlockAudio, soundEnabled, setSound, transferSound } from './sound'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Volume2,
  VolumeX,
  ChevronDown,
  ArrowUpRight,
  Plus,
  Minus,
  Scan,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  StepBack,
  StepForward,
  RotateCcw,
  ArrowRight,
  SlidersHorizontal,
  Search,
  X,
  Settings2,
  Move3d,
  CircleHelp,
} from 'lucide-react'
import { moment, money, number, shortDate, signals, groupName } from './common'
import { distantNetwork, isolate, networkModel } from './layout'
import { home, makeStage } from './scene'

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

function IconButton({ label, icon: Icon, ...props }) {
  return (
    <button className="icon" title={label} aria-label={label} {...props}>
      <Icon />
    </button>
  )
}

function Scene({
  model,
  audible,
  backdrop,
  hover,
  setHover,
  cue,
  focus,
  setFocus,
  select,
  flat,
  showContext,
  showIds,
  active,
  playing,
  speed,
  onStep,
  track,
  view,
  redraw,
}) {
  const canvas = useRef()
  const stage = useRef()
  const labels = useRef(new Map())
  const pointers = useRef(new Map())
  const motion = useRef({ progress: 0 })
  const press = useRef(null)
  const motionPreference = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])
  const [grabbing, setGrabbing] = useState(false)
  const control = useRef({})
  const [tip, setTip] = useState(null)

  useLayoutEffect(() => {
    stage.current = makeStage(canvas.current, model, backdrop, labels.current)
    const resize = () => {
      stage.current.resize()
      redraw.current()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas.current)
    // Rebuild cached canvas textures while preserving the camera and playback clock.
    const palette = new MutationObserver(() => {
      stage.current = makeStage(canvas.current, model, backdrop, labels.current)
      resize()
    })
    palette.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    let live = true
    document.fonts.ready.then(() => {
      if (live) resize()
    })
    return () => {
      palette.disconnect()
      observer.disconnect()
      live = false
    }
  }, [model, backdrop])

  useLayoutEffect(() => {
    motion.current.progress = 0
  }, [active])
  useLayoutEffect(() => {
    control.current = {
      active,
      playing,
      focus,
      hover,
      showContext,
      showIds,
      mode: flat ? 'flat' : 'space',
      flat,
      onStep,
      speed,
    }
    redraw.current = () => {
      const progress = motionPreference.matches ? 0 : motion.current.progress
      if (track.current) track.current.style.setProperty('--fraction', progress)
      stage.current.draw({
        ...control.current,
        view: view.current,
        progress,
        playing: control.current.playing && !motionPreference.matches,
      })
    }
    redraw.current()
  })
  useEffect(() => {
    const change = () => redraw.current()
    motionPreference.addEventListener('change', change)
    return () => motionPreference.removeEventListener('change', change)
  }, [motionPreference])
  useEffect(() => {
    if (!playing) return
    if (motion.current.progress >= 1) motion.current.progress = 0
    const edge = model.edges.find((e) => e.src === active.src && e.dst === active.dst)
    const audio = audible
      ? transferSound(active, edge, canvas.current, motion.current.progress)
      : null
    // Use the frame clock throughout. Its first timestamp can precede performance.now().
    let frame, last
    function tick(now) {
      const delta = last === undefined ? 0 : Math.min(100, now - last)
      last = now
      motion.current.progress += (delta * control.current.speed) / 1800
      audio?.update(Math.min(1, motion.current.progress))
      if (motion.current.progress >= 1) {
        motion.current.progress = 1
        control.current.onStep()
        return
      }
      if (!motionPreference.matches) redraw.current()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      audio?.stop()
    }
  }, [playing, active, audible, model])
  function adjust(dx, dy, pan) {
    const v = view.current
    if (control.current.flat || pan) {
      v.x += dx
      v.y += dy
    } else {
      v.azimuth -= dx * 0.007
      v.pitch = clamp(v.pitch + dy * 0.006, -1.35, 1.42)
    }
    redraw.current()
  }
  function zoom(factor) {
    const v = view.current
    v.zoom = clamp(v.zoom * factor, 0.47, 3.1)
    redraw.current()
  }
  useEffect(() => {
    const el = canvas.current
    function wheel(e) {
      e.preventDefault()
      setHover(null)
      zoom(Math.exp(-clamp(e.deltaY, -100, 100) * 0.0022))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  function hit(e) {
    const bounds = e.currentTarget.getBoundingClientRect()
    return stage.current.pick(
      { x: e.clientX - bounds.left, y: e.clientY - bounds.top },
      showContext,
    )
  }
  function start(e) {
    press.current =
      pointers.current.size || e.button !== 0
        ? null
        : { x: e.clientX, y: e.clientY, target: hit(e) }
    setHover(null)
    setFocus(null)
    setTip(null)
    pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    e.currentTarget.setPointerCapture(e.pointerId)
    setGrabbing(true)
  }
  function move(e) {
    const points = pointers.current
    if (!points.has(e.pointerId)) {
      if (e.pointerType === 'mouse') setHover(hit(e))
      return
    }
    if (press.current) {
      if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < 5) return
      press.current = null
    }
    const [x, y] = points.get(e.pointerId)
    const dx = e.clientX - x,
      dy = e.clientY - y
    if (points.size === 2) {
      const [mx, my] = [...points].find(([id]) => id !== e.pointerId)[1]
      zoom(Math.hypot(e.clientX - mx, e.clientY - my) / Math.max(1, Math.hypot(x - mx, y - my)))
      adjust(dx * 0.5, dy * 0.5, true)
    } else adjust(dx, dy, e.shiftKey || e.buttons === 2)
    points.set(e.pointerId, [e.clientX, e.clientY])
  }
  function end(e) {
    if (e.type === 'pointerup' && press.current?.target) cue(press.current.target)
    press.current = null
    pointers.current.delete(e.pointerId)
    if (!pointers.current.size) setGrabbing(false)
  }
  function keys(e) {
    const d = { ArrowUp: [0, -22], ArrowDown: [0, 22], ArrowLeft: [-22, 0], ArrowRight: [22, 0] }
    if (Object.hasOwn(d, e.key)) adjust(...d[e.key], e.shiftKey)
    else if (e.key === '+' || e.key === '=') zoom(1.2)
    else if (e.key === '-') zoom(1 / 1.2)
    else if (e.key === 'Home') {
      view.current = home()
      redraw.current()
    } else return
    e.preventDefault()
  }
  return (
    <div className="scene">
      <canvas
        className={'canvas' + (grabbing ? ' grabbing' : hover ? ' hovering' : '')}
        ref={canvas}
        tabIndex={0}
        aria-label="Transaction graph. Use arrow keys to orbit, shift and arrows to pan, plus and minus to zoom, Home to reset."
        onPointerDown={start}
        onPointerMove={move}
        onPointerLeave={() => setHover(null)}
        onPointerUp={end}
        onLostPointerCapture={end}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={keys}
      />
      {model.nodes.map((n) => (
        <button
          className={
            'node ' + n.risk + (n.depth === 0 ? ' selected' : n.depth === 1 ? ' parent' : ' leaf')
          }
          key={n.id}
          ref={(el) => {
            if (el) labels.current.set(n.id, el)
            else labels.current.delete(n.id)
          }}
          onMouseEnter={() => {
            if (!grabbing) {
              setFocus(n.id)
              setTip(n.id)
            }
          }}
          onFocus={() => setFocus(n.id)}
          onBlur={() => setFocus(null)}
          onMouseLeave={() => {
            setFocus(null)
            setTip(null)
          }}
          onClick={() => select(n.id)}
          aria-label={'Inspect ' + n.id}
        >
          <span>
            {n.id.length > 14 ? n.id.slice(0, 6) + '…' + n.id.slice(-5) : n.id}
            {n.delta !== 0 && (
              <b className={'delta' + (n.delta > 0 ? ' up' : '')}>
                {n.delta > 0 ? '+' : ''}
                {n.delta}
              </b>
            )}
          </span>
          {tip === n.id && (
            <small>
              {n.risk} risk · {n.score}/100
            </small>
          )}
        </button>
      ))}
    </div>
  )
}

function CaseSteps({ study, index, move, detail }) {
  const events = study.path
  const trigger = events.findIndex((t) => t.id === study.trigger)
  const firstDebit = events.findIndex((t) => t.src === study.hub)
  const layer = detail.signals.find((s) => s.name === 'Layering')?.path
  const onward = events.findIndex((t) => t.id === layer?.at(-1).id)
  const played = events.slice(0, index + 1)
  const total = (key) => played.reduce((sum, t) => sum + (t[key] === study.hub ? t.amount : 0), 0)
  const sent = total('src')
  const received = total('dst')
  const share = 100 * sent / received
  const jumps = [
    ['Collection', firstDebit - 1],
    ['Before alert', trigger - 1],
    ['Mule alert', trigger],
    ['Three hops', onward],
  ]
  return (
    <div className="case-steps">
      <div className="case-steps-buttons">
        {jumps.map(([label, step], i) => step >= 0 && (
          <button key={label} aria-pressed={index === step} onClick={() => move(step)}>
            <span>{i + 1}</span>{label}
          </button>
        ))}
      </div>
      <div className={'case-running' + (index >= trigger ? ' matched' : '')}>
        {index === onward
          ? [layer[0].src, ...layer.map((t) => t.dst)].join(' → ')
          : index < firstDebit
          ? money(received) + ' received from ' + (index + 1) + ' of ' + firstDebit + ' payers'
          : share.toFixed(1) + '% forwarded · ' + (index >= trigger ? 'Rule met at ' + study.trigger : '80% required')}
      </div>
    </div>
  )
}

function Playback({
  audible,
  toggleSound,
  events,
  index,
  move,
  playing,
  toggle,
  speed,
  setSpeed,
  track,
  open,
  isolated,
  exit,
  limited,
  scenario,
  resetScenario,
}) {
  const current = events[index]
  const end = events.length - 1
  const max = Math.max(...events.map((e) => e.amount))
  const many = events.length > 90
  const bars =
    events.length > 140
      ? Array.from({ length: 140 }, (_, i) => {
          const slice = events.slice(
            Math.floor((i * events.length) / 140),
            Math.floor(((i + 1) * events.length) / 140),
          )
          return slice.reduce((a, b) => (a.amount > b.amount ? a : b))
        })
      : events
  return (
    <div className="playback">
      <div className="replay-title">
        <div className="row">
          {isolated ? (
            <button onClick={exit} className="path-scope" title="Return to neighborhood">
              {isolated.caseReplay ? 'CBI replay' : isolated.joined ? 'Linked sequence' : signals[isolated.name][1]} <X />
            </button>
          ) : (
            <b>Transfer replay</b>
          )}
          <span
            className="mono counter"
            title={limited ? 'Latest ' + events.length + ' local transfers' : 'Transfers in view'}
          >
            {String(index + 1).padStart(2, '0')} / {String(events.length).padStart(2, '0')}
            {limited ? ' latest' : ''}
          </span>
        </div>
        <button
          className="transfer-readout"
          title="Inspect this transfer"
          onClick={() => open({ transfer: current })}
        >
          <span>{current.src}</span>
          <ArrowRight />
          <span>{current.dst}</span>
          <strong>{money(current.amount)}</strong>
        </button>
        {scenario ? (
          <button className="small-button" onClick={resetScenario}>
            <RotateCcw />
            Restore original
          </button>
        ) : (
          <button
            className="small-button"
            aria-label="Simulate a delay"
            onClick={() => open({ delay: current })}
          >
            <SlidersHorizontal />
            What if
          </button>
        )}
      </div>
      <div className="transport">
        <div className="player">
          <IconButton
            icon={StepBack}
            label="Previous transfer"
            disabled={index === 0}
            onClick={() => move(index - 1)}
          />
          <button
            className="play"
            title={playing ? 'Pause' : 'Play transfers'}
            aria-label={playing ? 'Pause' : 'Play transfers'}
            onClick={toggle}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <IconButton
            icon={StepForward}
            label="Next transfer"
            disabled={index >= end}
            onClick={() => move(index + 1)}
          />
          <button
            className="speed"
            title="Change playback speed"
            onClick={() => setSpeed(speed === 4 ? 0.5 : speed * 2)}
          >
            {speed}×
          </button>
          <IconButton
            className="audio-switch"
            icon={audible ? Volume2 : VolumeX}
            label={audible ? 'Mute transfer sounds' : 'Enable transfer sounds'}
            onClick={toggleSound}
          />
        </div>
        <div
          className="scrubber"
          ref={track}
          style={{ '--at': end ? index / end : 0, '--step': end && index !== end ? 1 / end : 0 }}
        >
          <div className={'bars' + (many ? ' dense' : '')} aria-hidden>
            {bars.map((tx, i) => (
              <i
                key={tx.id}
                className={
                  tx.id === current.id
                    ? 'now'
                    : tx.time < current.time || (tx.time === current.time && tx.id < current.id)
                      ? 'past'
                      : ''
                }
                style={{ height: 19 + Math.sqrt(tx.amount / max) * 76 + '%' }}
              />
            ))}
          </div>
          <div className="rail">
            <i />
          </div>
          <input
            aria-label="Replay position"
            type="range"
            min="0"
            max={end}
            value={index}
            aria-valuetext={current.id + ' at ' + moment(current.time) + ' UTC'}
            onChange={(e) => move(Number(e.target.value))}
          />
        </div>
        <button
          className="event-time"
          onClick={() => open({ transfer: current })}
          title={current.id}
        >
          <b>
            {moment(current.time).slice(11)} <span>UTC</span>
          </b>
          <span>{shortDate(current.time)}</span>
        </button>
      </div>
    </div>
  )
}

export default function Graph({
  detail,
  linked,
  accounts,
  select,
  hops,
  setHops,
  data,
  open,
  isolated,
  exit,
  scenario,
  resetScenario,
  onFlagged,
  openGroup,
  find,
  mode,
  setMode,
  showContext,
  setContext,
  showIds,
  setIds,
  full,
  setFull,
  modalOpen,
}) {
  const [focus, setFocus] = useState(null)
  const [hover, setHover] = useState(null)
  const [settings, setSettings] = useState(false)
  const graph = useMemo(() => isolate(detail, isolated?.path), [detail, isolated])
  const model = useMemo(
    () => networkModel(graph, accounts, isolated, scenario, linked),
    [graph, accounts, isolated, scenario, linked],
  )
  const backdrop = useMemo(() => distantNetwork(data.context, accounts), [data, accounts])
  const flat = mode === 'flat'
  const view = useRef(home()),
    redraw = useRef(() => {}),
    track = useRef(null)
  const events = graph.timeline
  const delayedIndex = scenario ? events.findIndex((t) => t.id === scenario.transaction) : -1
  const start = isolated
    ? 0
    : delayedIndex >= 0
      ? delayedIndex
      : events.findIndex((t) => t.id === detail.signals[0]?.path[0].id)
  const [index, setIndex] = useState(Math.max(0, start))
  const stageLabel =
    isolated?.joined &&
    (index <= isolated.leadIn.length - isolated.loopLength
      ? 'Collection'
      : index <= isolated.leadIn.length
        ? 'Circular return'
        : events[index].src === isolated.splitter
          ? 'Split'
          : events[index].dst === isolated.sink
            ? 'Merge'
            : 'Onward transfer')
  const [playing, setPlaying] = useState(!!isolated)
  const [speed, setSpeed] = useState(isolated?.caseReplay ? 2 : 1)
  const [audible, setAudible] = useState(soundEnabled)
  function toggleSound() {
    setSound(!audible)
    setAudible(!audible)
  }
  function move(i) {
    setPlaying(false)
    setIndex(i)
  }
  function cue(item) {
    if (item.group) openGroup(item.group)
    else move(item.indices.find((i) => i > index) ?? item.indices[0])
  }
  function onStep() {
    if (index === events.length - 1) setPlaying(false)
    else setIndex(index + 1)
  }
  function toggle() {
    if (!playing) unlockAudio()
    if (!playing && index === events.length - 1 && events.length > 1) setIndex(0)
    setPlaying(!playing)
  }
  function reset() {
    view.current = home()
    redraw.current()
  }
  function zoom(factor) {
    view.current.zoom = clamp(view.current.zoom * factor, 0.47, 3.1)
    redraw.current()
  }
  useEffect(() => {
    if (modalOpen) setPlaying(false)
  }, [modalOpen])
  function showModal(value) {
    setPlaying(false)
    open(value)
  }
  useEffect(() => {
    function keyboard(e) {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        if (settings) setSettings(false)
        else setFull(false)
      }
      if (e.code === 'Space' && !e.target.closest('button,input,select,textarea')) {
        e.preventDefault()
        toggle()
      }
    }
    function hidden() {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('keydown', keyboard)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('keydown', keyboard)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [playing, index, settings])
  const flagged = useMemo(() => data.accounts.filter((a) => a.risk >= 40).length, [data])
  return (
    <section className={'graph' + (full ? ' full' : '')}>
      <div className="viewport">
        <Scene
          {...{
            model,
            audible,
            backdrop,
            hover,
            setHover,
            cue,
            focus,
            setFocus,
            flat,
            showContext,
            showIds,
            select,
            playing,
            speed,
            onStep,
            track,
            view,
            redraw,
          }}
          active={events[index]}
        />
        <header className="map-head">
          <div className="map-title">
            <h1>
              {isolated?.caseReplay
                ? 'Synthetic CBI replay'
                : isolated?.joined
                ? stageLabel
                : isolated?.branches
                  ? 'Split and merge'
                  : 'Transaction network'}
            </h1>
            {isolated?.caseReplay ? (
              <div className="summary case-summary">
                <span>{events.length} of {number(data.count)} transfers</span><i />
                <span>{events[index].id}</span><i />
                <span>+{(events[index].time - events[0].time) / 60} min</span>
              </div>
            ) : isolated?.branches ? (
              <div className="summary flow-summary">
                <span>{isolated.branches.length} branches</span>
                <i />
                <span>{events.length} transfers</span>
                <i />
                <span>{money(isolated.sent)} split</span>
                <i />
                <span>{money(isolated.received)} received</span>
              </div>
            ) : (
              <div
                className={
                  'summary' +
                  (data.count > 99999 ||
                  flagged > 999 ||
                  data.cycles > 999 ||
                  data.accounts.length > 99999
                    ? ' long'
                    : '')
                }
              >
                <span>{model.nodes.length} in view</span>
                <i />
                <span>{number(graph.timelineTotal)} local transfers</span>
                <i />
                <button
                  onClick={() => {
                    setFull(false)
                    onFlagged()
                  }}
                >
                  {number(flagged)} flagged overall
                </button>
                <i />
                <button aria-label="Circular paths" onClick={() => showModal('paths')}>
                  {number(data.cycles)} circular paths
                </button>
              </div>
            )}
          </div>
          <div className="map-options">
            <IconButton
              label="Find account"
              icon={Search}
              onClick={() => {
                setPlaying(false)
                find()
              }}
            />
            {!isolated && (
              <label className="dropdown">
                <select
                  aria-label="Network depth"
                  value={hops}
                  onChange={(e) => setHops(+e.target.value)}
                >
                  {[1, 2, 3].map((h) => (
                    <option value={h} key={h}>
                      {h} hop{h > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            )}
            <div className="switch">
              {['space', 'flat'].map((key, i) => (
                <button
                  key={key}
                  aria-pressed={key === mode}
                  onClick={() => {
                    setMode(key)
                    reset()
                  }}
                >
                  {i ? '2D' : '3D'}
                </button>
              ))}
            </div>
            <IconButton
              label={full ? 'Exit full screen' : 'Full screen'}
              icon={full ? Minimize2 : Maximize2}
              onClick={() => setFull(!full)}
            />
          </div>
          {scenario && (
            <button
              className="scenario-note"
              aria-label="Compare simulation scores"
              onClick={() => showModal('impact')}
              title={scenario.transaction + ' · Compare all changed scores'}
            >
              <span>+{scenario.minutes} min</span>
              {scenario.original.flowTotal !== data.flowTotal ? (
                scenario.original.flowTotal + ' → ' + data.flowTotal + ' flow cases'
              ) : (
                <>
                  {number(scenario.changed.length)}{' '}
                  {scenario.changed.length === 1 ? 'score' : 'scores'} changed
                </>
              )}{' '}
              <ArrowUpRight />
            </button>
          )}
        </header>
        <div className="map-bottom">
          <div className="legend">
            {['High', 'Medium', 'Low'].map((level) => (
              <span key={level} className={level}>
                <i />
                {level} risk
              </span>
            ))}
          </div>
          {hover ? (
            <span className="gesture hover-hint">
              {hover.group
                ? groupName(hover.group) + ' · Open members'
                : money(hover.amount) + ' total · Click to cue'}
            </span>
          ) : (
            <span className="gesture">
              <Move3d />
              {flat ? 'Drag to pan' : 'Drag to orbit'} · Scroll to zoom
            </span>
          )}
          <div className="map-tools">
            <IconButton
              label="View settings"
              icon={Settings2}
              onClick={() => setSettings(!settings)}
              aria-expanded={settings}
            />
            <IconButton label="Zoom out" icon={Minus} onClick={() => zoom(1 / 1.2)} />
            <IconButton label="Zoom in" icon={Plus} onClick={() => zoom(1.2)} />
            <IconButton label="Reset view" icon={Scan} onClick={reset} />
          </div>
        </div>
        {settings && (
          <div className="view-menu">
            <div className="spread">
              <b>View settings</b>
              <IconButton label="Close settings" icon={X} onClick={() => setSettings(false)} />
            </div>
            <label>
              <input type="checkbox" checked={showIds} onChange={() => setIds(!showIds)} />
              Account and amount labels
            </label>
            <label>
              <input
                type="checkbox"
                disabled={flat}
                checked={showContext && !flat}
                onChange={() => setContext(!showContext)}
              />
              Distant community sample
            </label>
            {!flat && (
              <div className="row orbit-controls">
                <span>Orbit</span>
                {[
                  ['Left', -0.44, 0],
                  ['Right', 0.44, 0],
                  ['Up', 0, 0.3],
                  ['Down', 0, -0.3],
                ].map(([name, dx, dy]) => (
                  <button
                    key={name}
                    className="icon"
                    title={'Orbit ' + name.toLowerCase()}
                    aria-label={'Orbit ' + name.toLowerCase()}
                    onClick={() => {
                      view.current.azimuth += dx
                      view.current.pitch = clamp(view.current.pitch + dy, -1.35, 1.42)
                      redraw.current()
                    }}
                  >
                    <ChevronDown className={'dir-' + name} />
                  </button>
                ))}
              </div>
            )}
            <button
              className="textbtn"
              onClick={() => {
                setSettings(false)
                showModal('help')
              }}
            >
              <CircleHelp />
              Controls and scoring
            </button>
          </div>
        )}
      </div>
      {isolated?.caseReplay && <CaseSteps study={isolated} {...{ index, move, detail }} />}
      <Playback
        {...{
          events,
          audible,
          toggleSound,
          index,
          move,
          toggle,
          playing,
          speed,
          setSpeed,
          track,
          isolated,
          exit,
          scenario,
          resetScenario,
        }}
        limited={graph.timelineTotal > events.length}
        open={showModal}
      />
    </section>
  )
}
