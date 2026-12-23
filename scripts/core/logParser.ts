export type LogItem = {
  locale: string | null
  namespace: string
  isIndex?: boolean
  filepath: string
  count: number
}

export class LogParser {
  parse(content: string): LogItem[] {
    if (!content) return []
    const lines = content.split('\n')

    return lines.map(line => (line ? JSON.parse(line) : null)).filter(l => l)
  }
}
