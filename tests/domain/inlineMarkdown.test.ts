import { describe, expect, it } from 'vitest'
import { parseInlineMarkdown } from '../../shared/inlineMarkdown'

describe('parseInlineMarkdown', () => {
  it('splits bold and code runs out of plain text', () => {
    expect(parseInlineMarkdown('Now **5 hours a week**, run `pnpm dev`.')).toEqual([
      { text: 'Now ', style: 'plain' },
      { text: '5 hours a week', style: 'bold' },
      { text: ', run ', style: 'plain' },
      { text: 'pnpm dev', style: 'code' },
      { text: '.', style: 'plain' },
    ])
  })

  it('keeps unclosed markers and line breaks as plain text', () => {
    expect(parseInlineMarkdown('a ** b\n- c')).toEqual([{ text: 'a ** b\n- c', style: 'plain' }])
  })
})
