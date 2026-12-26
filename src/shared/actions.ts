// PC par kya khul sakta hai, ye list fixed hai. Model ka jawab kabhi action nahi chalata,
// sirf user ka apna message.
export type Target =
  | { kind: 'url'; url: string }
  | { kind: 'app'; exe: string }
  | { kind: 'folder'; folder: 'home' | 'downloads' | 'documents' | 'desktop' | 'pictures' }

const ITEMS: { label: string; names: string[]; target: Target }[] = [
  { label: 'VS Code', names: ['vs code', 'vscode', 'visual studio code'], target: { kind: 'url', url: 'vscode://' } },
  { label: 'Notepad', names: ['notepad'], target: { kind: 'app', exe: 'notepad.exe' } },
  { label: 'Calculator', names: ['calculator', 'calc'], target: { kind: 'app', exe: 'calc.exe' } },
  { label: 'Paint', names: ['paint', 'ms paint'], target: { kind: 'app', exe: 'mspaint.exe' } },
  { label: 'YouTube', names: ['youtube', 'you tube'], target: { kind: 'url', url: 'https://www.youtube.com' } },
  { label: 'Google', names: ['google'], target: { kind: 'url', url: 'https://www.google.com' } },
  { label: 'GitHub', names: ['github', 'git hub'], target: { kind: 'url', url: 'https://github.com' } },
  { label: 'Gmail', names: ['gmail'], target: { kind: 'url', url: 'https://mail.google.com' } },
  { label: 'File Explorer', names: ['file explorer', 'explorer'], target: { kind: 'folder', folder: 'home' } },
  { label: 'Downloads folder', names: ['downloads', 'downloads folder'], target: { kind: 'folder', folder: 'downloads' } },
  { label: 'Documents folder', names: ['documents', 'documents folder'], target: { kind: 'folder', folder: 'documents' } },
  { label: 'Desktop folder', names: ['desktop', 'desktop folder'], target: { kind: 'folder', folder: 'desktop' } },
  { label: 'Pictures folder', names: ['pictures', 'pictures folder'], target: { kind: 'folder', folder: 'pictures' } }
]

export type Action =
  | { type: 'open'; label: string; target: Target }
  | { type: 'unknownApp'; name: string }
  | { type: 'screen'; question: string }

export const OPEN_LIST = ITEMS.map((i) => i.label).join(', ')

const SCREEN = /^(?:(?:meri |my )?screen (?:dekho|dekh lo|check karo)|dekho (?:meri )?screen|look at (?:my |the )?screen)(?![a-z])/i

export function parseAction(input: string): Action | null {
  const s = input.trim().replace(/^shushi[, ]+/i, '').replace(/[.!?।]+$/, '').trim()
  if (SCREEN.test(s)) return { type: 'screen', question: input.trim() }

  const m =
    s.match(/^(?:mera |meri )?(.+?) (?:kholo|khol do|khol de|open karo|open kar do|chalao)(?: na| please)?$/i) ??
    s.match(/^(?:please )?(?:open|launch) (?:my )?(.+?)(?: please)?$/i)
  if (!m) return null
  const name = m[1].toLowerCase()
  const item = ITEMS.find((i) => i.names.includes(name))
  if (item) return { type: 'open', label: item.label, target: item.target }
  // lambi baat ("ye error kaise kholo") normal chat hai
  return name.split(' ').length <= 2 ? { type: 'unknownApp', name: m[1] } : null
}
