// One shared output for the simulator. Unlock only from a user gesture.
let context, noise, output
let enabled = true
try {
  enabled = localStorage.getItem('mg-sound') !== 'off'
} catch {}
export const soundEnabled = () => enabled

export function unlockAudio() {
  if (!enabled || !window.AudioContext) return
  try {
    if (!context) {
      context = new AudioContext()
      output = context.createGain()
      output.gain.value = 2.3
      output.connect(context.destination)
      noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    if (context.state === 'suspended') context.resume().catch(() => {})
  } catch {
    // Playback still works if the browser denies audio.
    context = null
  }
}

export function setSound(value) {
  enabled = value
  try {
    localStorage.setItem('mg-sound', value ? 'on' : 'off')
  } catch {}
  if (value) unlockAudio()
  if (context) output.gain.setTargetAtTime(value ? 2.3 : 0, context.currentTime, 0.006)
}

// Each moving payment owns its sound. Drive the sweep from the same progress
// value as the marker so changing speed or pausing never leaves a timer behind.
export function transferSound(payment, edge, canvas, progress) {
  if (!enabled || !context) return
  const ctx = context
  const pan = ctx.createStereoPanner()
  pan.connect(output)
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 1.5
  const wind = ctx.createGain()
  wind.gain.value = 0
  source.connect(filter).connect(wind).connect(pan)
  source.start()

  // A muted pluck and a brighter two-part metallic strike on receipt.
  // The same account always has the same note, including when a loop returns.
  function pitch(id) {
    let key = 0
    for (const c of id) key = (key * 31 + c.charCodeAt(0)) % 7
    return [329.63, 392, 440, 493.88, 587.33, 659.25, 783.99][key]
  }
  function note(hz, level, seconds) {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.frequency.value = hz
    env.gain.setValueAtTime(0, now)
    env.gain.linearRampToValueAtTime(level, now + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
    osc.connect(env).connect(pan)
    osc.start(now)
    osc.stop(now + seconds)
  }
  let arrived = progress >= 0.93
  function update(t) {
    const now = ctx.currentTime
    const points = edge?.screen
    if (points && canvas.clientWidth) {
      const x = points[Math.round(t * (points.length - 1))].x
      pan.pan.setTargetAtTime(
        Math.max(-0.85, Math.min(0.85, (2 * x) / canvas.clientWidth - 1)),
        now,
        0.025,
      )
    }
    filter.frequency.setTargetAtTime(380 + 1200 * t, now, 0.025)
    wind.gain.setTargetAtTime(0.08 * Math.sin(Math.PI * t) ** 2, now, 0.022)
    if (!arrived && t >= 0.93) {
      arrived = true
      note(pitch(payment.dst) * 2, 0.085, 0.45)
      note(pitch(payment.dst) * 4.04, 0.025, 0.14)
    }
  }
  update(progress)
  if (progress === 0) note(pitch(payment.src), 0.095, 0.39)
  return {
    update,
    stop() {
      wind.gain.setTargetAtTime(0, ctx.currentTime, 0.008)
      source.stop(ctx.currentTime + 0.05)
    },
  }
}
