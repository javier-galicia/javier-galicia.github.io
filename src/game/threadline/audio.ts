/**
 * Tactile Web Audio synthesizer for Threadline.
 * Zero external assets — generates crisp marimba/silk foley on the fly.
 */

let audioCtx: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    audioCtx = new AudioCtx()
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99]

function playTone(
  frequency: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
  freqEnd?: number,
) {
  const ctx = getContext()
  if (!ctx) return
  const now = ctx.currentTime + delay

  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(frequency, now)
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration)
  }

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export const soundFx = {
  step(progressRatio: number) {
    const clamped = Math.max(0, Math.min(1, progressRatio))
    const base = 240 + clamped * 340
    playTone(base, 0.065, 'triangle', 0.07, 0, base * 1.12)
  },

  backtrack(progressRatio: number) {
    const clamped = Math.max(0, Math.min(1, progressRatio))
    const base = 210 + clamped * 230
    playTone(base, 0.055, 'sine', 0.045, 0, base * 0.82)
  },

  checkpoint(nodeIndex: number) {
    const freq = PENTATONIC[nodeIndex % PENTATONIC.length]
    playTone(freq, 0.22, 'sine', 0.11, 0)
    playTone(freq * 1.5, 0.18, 'triangle', 0.045, 0.03)
  },

  blocked() {
    playTone(135, 0.11, 'triangle', 0.09, 0, 82)
  },

  hint() {
    playTone(587.33, 0.14, 'sine', 0.075, 0)
    playTone(783.99, 0.2, 'sine', 0.065, 0.07)
  },

  reset() {
    playTone(330, 0.09, 'sine', 0.05, 0, 196)
  },

  victory() {
    const chord = [392.0, 493.88, 587.33, 783.99, 987.77]
    chord.forEach((freq, i) => {
      playTone(freq, 0.55, 'triangle', 0.075, i * 0.065)
      playTone(freq * 2, 0.35, 'sine', 0.025, i * 0.065 + 0.02)
    })
  },
}
