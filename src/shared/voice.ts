// Gemini TTS (streaming): audio ke tukde aate hi bajne lagte hain, poori file ka wait nahi.
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts'
export const DEFAULT_VOICE = 'Leda' // "Youthful"
export const DEFAULT_STYLE = 'sweet, soft and bubbly young anime girl, cheerful and playful, slightly high pitched, brisk lively pace'
export const VOICES = ['Leda', 'Zephyr', 'Aoede', 'Achernar', 'Sulafat']
export const SAMPLE_RATE = 24000

/** onChunk ko 16-bit mono PCM milta hai, hamesha poore samples (even bytes). */
export async function streamSpeech(
  text: string,
  key: string,
  onChunk: (pcm: Uint8Array) => void,
  voice = DEFAULT_VOICE,
  style = DEFAULT_STYLE,
  fetcher: typeof fetch = fetch
): Promise<void> {
  const res = await fetcher(
    `https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: text.slice(0, 600), speech_metadata: { style } }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } }
      }),
      signal: AbortSignal.timeout(30_000)
    }
  )
  if (!res.ok || !res.body) throw new Error(`TTS error ${res.status}`)

  let line = ''
  let carry = Buffer.alloc(0)
  let got = false
  const handle = (row: string) => {
    if (!row.startsWith('data:')) return
    const data = JSON.parse(row.slice(5)) as { candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[] }
    for (const part of data.candidates?.[0]?.content?.parts ?? []) {
      if (!part.inlineData?.data) continue
      let bytes = Buffer.concat([carry, Buffer.from(part.inlineData.data, 'base64')])
      if (!got && bytes.subarray(0, 4).toString() === 'RIFF') bytes = bytes.subarray(44)
      const even = bytes.length - (bytes.length % 2)
      carry = bytes.subarray(even)
      if (even) { got = true; onChunk(new Uint8Array(bytes.subarray(0, even))) }
    }
  }
  const decoder = new TextDecoder()
  for await (const piece of res.body as unknown as AsyncIterable<Uint8Array>) {
    const rows = (line + decoder.decode(piece, { stream: true })).split('\n')
    line = rows.pop()!
    rows.forEach(handle)
  }
  handle(line)
  if (!got) throw new Error('TTS ne audio nahi diya')
}
