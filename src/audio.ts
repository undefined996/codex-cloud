import { randomSource } from './atlas'

export class AtmosphereAudio {
  private context?: AudioContext
  private atmosphere?: GainNode
  private wind?: GainNode
  private enabled = { atmosphere: false, wind: false }

  private async open() {
    if (!this.context) {
      const context = new AudioContext()
      const atmosphere = context.createGain()
      const wind = context.createGain()
      atmosphere.gain.value = 0
      wind.gain.value = 0
      atmosphere.connect(context.destination)
      wind.connect(context.destination)
      this.context = context
      this.atmosphere = atmosphere
      this.wind = wind

      const random = randomSource(11090)
      const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate)
      const wave = buffer.getChannelData(0)
      let memory = 0
      for (let i = 0; i < wave.length; i++) {
        memory = .84 * memory + (random() - .5) * .31
        wave[i] = memory
      }
      const air = context.createBufferSource()
      const filter = context.createBiquadFilter()
      const interior = context.createBiquadFilter()
      air.buffer = buffer
      air.loop = true
      filter.type = 'lowpass'
      filter.frequency.value = 600
      interior.type = 'lowpass'
      interior.frequency.value = 155
      air.connect(filter).connect(wind)
      air.connect(interior).connect(atmosphere)
      air.start()

      for (const [frequency, strength] of [[55, .036], [82.41, .015], [110, .010], [164.81, .007]]) {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = 'sine'
        oscillator.frequency.value = frequency
        gain.gain.value = strength
        oscillator.connect(gain).connect(atmosphere)
        oscillator.start()
      }
    }
    await this.context.resume()
  }

  async set(kind: 'atmosphere' | 'wind', enabled: boolean) {
    this.enabled[kind] = enabled
    if (enabled) { await this.open() }
    const gain = kind === 'atmosphere' ? this.atmosphere : this.wind
    if (this.context && gain) {
      const volume = kind === 'wind' ? .19 : .34
      gain.gain.setTargetAtTime(this.enabled[kind] ? volume : 0, this.context.currentTime, .15)
    }
  }
}
