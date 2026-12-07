export type InlineSegment = { text: string, style: 'plain' | 'bold' | 'code' }

/**
 * Splits model text into plain, **bold** and `code` runs, so the UI can render them as elements
 * instead of showing the markers or reaching for v-html. Unclosed markers stay as literal text.
 */
export function parseInlineMarkdown(text: string): InlineSegment[] {
  const segments: InlineSegment[] = []
  const pattern = /\*\*(.+?)\*\*|`([^`\n]+)`/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) segments.push({ text: text.slice(last, match.index), style: 'plain' })
    segments.push(match[1] !== undefined ? { text: match[1], style: 'bold' } : { text: match[2]!, style: 'code' })
    last = match.index + match[0].length
  }
  if (last < text.length) segments.push({ text: text.slice(last), style: 'plain' })
  return segments
}
