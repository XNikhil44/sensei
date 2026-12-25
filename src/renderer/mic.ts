import { encodeWav } from '../shared/wav'

const RATE = 16000
const MAX_MS = 30_000

/** Recording shuru karo. stop() WAV bytes deta hai; 30s baad onLimit chalta hai. */
export async function record(onLimit: () => void): Promise<{ stop(): Promise<Uint8Array> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => chunks.push(e.data)
  recorder.start()
  const limit = setTimeout(onLimit, MAX_MS)

  return {
    async stop() {
      clearTimeout(limit)
      await new Promise((done) => { recorder.onstop = done; recorder.stop() })
      stream.getTracks().forEach((t) => t.stop())
      const context = new AudioContext({ sampleRate: RATE })
      try {
        const audio = await context.decodeAudioData(await new Blob(chunks).arrayBuffer())
        return encodeWav(audio.getChannelData(0), audio.sampleRate)
      } finally {
        await context.close()
      }
    }
  }
}
