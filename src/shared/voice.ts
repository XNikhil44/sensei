// Gemini TTS: jawab ko pyaari anime-style awaaz mein badalta hai (WAV base64).
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts'
export const DEFAULT_VOICE = 'Leda' // "Youthful"
export const DEFAULT_STYLE = 'sweet, soft and bubbly young anime girl, cheerful and playful, slightly high pitched'
export const VOICES = ['Leda', 'Zephyr', 'Aoede', 'Achernar', 'Sulafat']

export async function synthesize(
  text: string,
  key: string,
  voice = DEFAULT_VOICE,
  style = DEFAULT_STYLE,
  fetcher: typeof fetch = fetch
): Promise<string> {
  const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${TTS_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: text.slice(0, 600), speech_metadata: { style } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } }
    }),
    signal: AbortSignal.timeout(20_000)
  })
  if (!res.ok) throw new Error(`TTS error ${res.status}`)
  const data = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[] }
  const audio = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data
  if (!audio) throw new Error('TTS ne audio nahi diya')
  return audio
}
