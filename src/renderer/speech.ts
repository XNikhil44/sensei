import { SAMPLE_RATE } from '../shared/voice'

/** Gemini ke PCM tukde lagataar bajao aur loudness se honth hilao; warna Windows ki awaaz. */
export class Speech {
  private context = new AudioContext()
  private analyser = this.context.createAnalyser()
  private playing = new Set<AudioBufferSourceNode>()
  private nextAt = 0
  private fallback = false
  private samples = new Uint8Array(512)
  private turn = 0

  constructor() {
    this.analyser.fftSize = this.samples.length
    this.analyser.connect(this.context.destination)
    speechSynthesis.getVoices() // voices pehle se load kar lo
  }

  stop() {
    this.turn++
    speechSynthesis.cancel()
    this.playing.forEach((s) => s.stop())
    this.playing.clear()
    this.nextAt = 0
    this.fallback = false
  }

  /** 16-bit mono PCM ka agla tukda, pichhle ke turant baad */
  push(pcm: Uint8Array) {
    const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
    const buffer = this.context.createBuffer(1, pcm.byteLength / 2, SAMPLE_RATE)
    const out = buffer.getChannelData(0)
    for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 0x8000
    void this.context.resume()
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(this.analyser)
    source.onended = () => this.playing.delete(source)
    this.nextAt = Math.max(this.nextAt, this.context.currentTime + 0.05)
    source.start(this.nextAt)
    this.nextAt += buffer.duration
    this.playing.add(source)
  }

  say(text: string) {
    this.stop()
    const turn = this.turn
    const speech = new SpeechSynthesisUtterance(text)
    const voices = speechSynthesis.getVoices()
    const voice = voices.find((v) => /(en|hi)[-_]IN/i.test(v.lang) && /female|heera|neerja|swara|kalpana/i.test(v.name))
      ?? voices.find((v) => /(en|hi)[-_]IN/i.test(v.lang))
    if (voice) speech.voice = voice
    speech.pitch = 1.6
    speech.rate = 1.15
    speech.onstart = () => { if (turn === this.turn) this.fallback = true }
    speech.onend = speech.onerror = () => { if (turn === this.turn) this.fallback = false }
    speechSynthesis.speak(speech)
  }

  /** har frame par: muh kitna khula ho */
  mouth(time: number): number | null {
    if (this.playing.size) {
      this.analyser.getByteTimeDomainData(this.samples)
      const rms = Math.sqrt(this.samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / this.samples.length)
      return Math.min(1, rms * 5)
    }
    return this.fallback ? Math.abs(Math.sin(time * 11) * Math.sin(time * 4.3)) * 0.8 : null
  }
}
