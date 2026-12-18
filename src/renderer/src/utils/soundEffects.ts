// Subtle, elegant chime synthesizer using Web Audio API

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (!audioCtx) {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext
      if (AudioCtxClass) {
        audioCtx = new AudioCtxClass()
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume()
    }
    return audioCtx
  } catch {
    return null
  }
}

export function playNotificationSound(): void {
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    const now = ctx.currentTime

    // Two-tone gentle literary chime (E5 -> A5)
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const gainNode = ctx.createGain()

    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(659.25, now) // E5
    osc1.frequency.exponentialRampToValueAtTime(880.0, now + 0.12) // A5

    osc2.type = 'triangle'
    osc2.frequency.setValueAtTime(1318.5, now) // E6 harmonic
    osc2.frequency.exponentialRampToValueAtTime(1760.0, now + 0.12)

    // Soft volume envelope
    gainNode.gain.setValueAtTime(0.001, now)
    gainNode.gain.linearRampToValueAtTime(0.08, now + 0.03)
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.55)

    osc1.connect(gainNode)
    osc2.connect(gainNode)
    gainNode.connect(ctx.destination)

    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + 0.56)
    osc2.stop(now + 0.56)
  } catch (err) {
    console.debug('Failed to play notification chime:', err)
  }
}
