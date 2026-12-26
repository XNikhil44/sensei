import type { Avatar } from './avatar'

/** Gemini ki WAV bajao aur loudness se honth hilao; audio na ho to Windows ki awaaz. */
export class Speech {
  private context = new AudioContext()
  private source: AudioBufferSourceNode | null = null
  private analyser: AnalyserNode | null = null
  private fallback = false
  private samples = new Uint8Array(512)
  private turn = 0

  constructor(private avatar: Avatar) {
    speechSynthesis.getVoices() // voices pehle se load kar lo
  }

  stop() {
    this.turn++
    speechSynthesis.cancel()
    this.source?.stop()
    this.source = this.analyser = null
    this.fallback = false
  }

  async say(text: string, audio?: Uint8Array) {
    this.stop()
    const turn = this.turn
    if (audio) {
      try {
        const buffer = await this.context.decodeAudioData(new Uint8Array(audio).buffer)
        if (turn !== this.turn) return
        await this.context.resume()
        const source = this.context.createBufferSource()
        const analyser = this.context.createAnalyser()
        analyser.fftSize = this.samples.length
        source.buffer = buffer
        source.connect(analyser).connect(this.context.destination)
        source.onended = () => { if (this.source === source) this.source = this.analyser = null }
        this.source = source
        this.analyser = analyser
        source.start()
        return
      } catch {
        if (turn !== this.turn) return
      }
    }
    const speech = new SpeechSynthesisUtterance(text)
    const voices = speechSynthesis.getVoices()
    const voice = voices.find((v) => /(en|hi)[-_]IN/i.test(v.lang) && /female|heera|neerja|swara|kalpana/i.test(v.name))
      ?? voices.find((v) => /(en|hi)[-_]IN/i.test(v.lang))
    if (voice) speech.voice = voice
    speech.pitch = 1.6
    speech.rate = 1.05
    speech.onstart = () => { if (turn === this.turn) this.fallback = true }
    speech.onend = speech.onerror = () => { if (turn === this.turn) this.fallback = false }
    speechSynthesis.speak(speech)
  }

  /** har frame par: muh kitna khula ho */
  mouth(time: number): number | null {
    if (this.analyser) {
      this.analyser.getByteTimeDomainData(this.samples)
      const rms = Math.sqrt(this.samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / this.samples.length)
      return Math.min(1, rms * 5)
    }
    return this.fallback ? Math.abs(Math.sin(time * 11) * Math.sin(time * 4.3)) * 0.8 : null
  }
}
