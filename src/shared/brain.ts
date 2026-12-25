// Gemini se baat karne ka logic (Electron se alag, test ho sakta hai).
export const DEFAULT_MODEL = 'gemini-3.8-flash'
export const MAX_TURNS = 12

export const PERSONA = `Tum Shushi ho, SENSEI app ki 3D desktop companion.
Hinglish mein (Roman script) baat karo, warm aur playful, 1-3 chhote sentences.
Tumhara jawab bol kar sunaya jayega, isliye markdown, list ya emoji mat use karo.
Jo nahi pata, saaf bolo. Abhi tum PC control ya reminders nahi kar sakti; aisa dikhawa mat karo.`

export interface Turn {
  role: 'user' | 'model'
  text: string
}

export function buildRequest(history: Turn[]) {
  return {
    systemInstruction: { parts: [{ text: PERSONA }] },
    contents: history.slice(-(MAX_TURNS * 2 - 1)).map((t) => ({ role: t.role, parts: [{ text: t.text }] }))
  }
}

export async function askGemini(
  history: Turn[],
  key: string,
  model = DEFAULT_MODEL,
  fetcher: typeof fetch = fetch
): Promise<string> {
  const res = await fetcher(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(buildRequest(history)),
      signal: AbortSignal.timeout(30_000)
    }
  )
  if (!res.ok) {
    if (res.status === 429) throw new Error('Free limit khatam ho gayi, thodi der baad try karo')
    if (res.status === 400 || res.status === 403) throw new Error('API key check karo (request reject hui)')
    if (res.status === 404) throw new Error(`Model "${model}" nahi mila`)
    throw new Error(`Gemini error ${res.status}`)
  }
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]
  }
  const text = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .trim()
  if (!text) throw new Error('Khali jawab aaya, dobara pucho')
  return text
}
