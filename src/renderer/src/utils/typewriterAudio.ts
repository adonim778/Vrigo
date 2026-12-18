// Procedural Typewriter Sound Synthesizer via Web Audio API (Zero dependencies)
let audioCtx: AudioContext | null = null
let cachedNoiseBuffer: AudioBuffer | null = null

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!cachedNoiseBuffer || cachedNoiseBuffer.sampleRate !== ctx.sampleRate) {
    const bufferSize = Math.floor(ctx.sampleRate * 0.025)
    cachedNoiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const output = cachedNoiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1
    }
  }
  return cachedNoiseBuffer
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
    if (AudioContextClass) {
      audioCtx = new AudioContextClass()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function playTypewriterSound(type: 'key' | 'space' | 'enter' = 'key', volume: number = 0.25): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime

    if (type === 'enter') {
      // Mechanical carriage release + delicate bell ding
      // 1. Carriage thud
      const thud = ctx.createOscillator()
      const thudGain = ctx.createGain()
      thud.type = 'triangle'
      thud.frequency.setValueAtTime(120, now)
      thud.frequency.exponentialRampToValueAtTime(30, now + 0.08)
      thudGain.gain.setValueAtTime(volume * 0.4, now)
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
      thud.connect(thudGain)
      thudGain.connect(ctx.destination)
      thud.start(now)
      thud.stop(now + 0.1)

      // 2. Bell chime
      const bell = ctx.createOscillator()
      const bellGain = ctx.createGain()
      bell.type = 'sine'
      bell.frequency.setValueAtTime(2150, now + 0.02)
      bellGain.gain.setValueAtTime(volume * 0.35, now + 0.02)
      bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6)
      bell.connect(bellGain)
      bellGain.connect(ctx.destination)
      bell.start(now + 0.02)
      bell.stop(now + 0.65)
      return
    }

    if (type === 'space') {
      // Deeper, heavier wooden spacebar tap
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(140 + Math.random() * 20, now)
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.05)
      gain.gain.setValueAtTime(volume * 0.45, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.06)
      return
    }

    // Standard tactile mechanical key clack: fast noise burst + metallic ping
    // Metallic resonant transient
    const ping = ctx.createOscillator()
    const pingGain = ctx.createGain()
    ping.type = 'sine'
    // Slight random pitch variation (natural human feel)
    const baseFreq = 800 + Math.random() * 300
    ping.frequency.setValueAtTime(baseFreq, now)
    ping.frequency.exponentialRampToValueAtTime(baseFreq * 0.4, now + 0.035)
    pingGain.gain.setValueAtTime(volume * 0.3, now)
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035)
    ping.connect(pingGain)
    pingGain.connect(ctx.destination)
    ping.start(now)
    ping.stop(now + 0.04)

    // Noise burst for mechanical hammer impact (using cached buffer)
    const whiteNoise = ctx.createBufferSource()
    whiteNoise.buffer = getNoiseBuffer(ctx)

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1800 + Math.random() * 400, now)
    filter.Q.setValueAtTime(3.0, now)

    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(volume * 0.4, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025)

    whiteNoise.connect(filter)
    filter.connect(noiseGain)
    noiseGain.connect(ctx.destination)

    whiteNoise.start(now)
    whiteNoise.stop(now + 0.03)
  } catch (_) {
    // Audio contexts can be blocked until first user interaction; fail silently
  }
}
