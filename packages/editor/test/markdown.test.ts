import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../src/lib/markdown'

const text = (value: string): object => ({ type: 'text', text: value })
const paragraph = (...children: object[]): object => ({ type: 'paragraph', children })

describe('markdown', () => {
  it('reads paragraphs, headings and styles', () => {
    expect(parseMarkdown('## Why\n\nThe **ball `x`** is *late*,\nsee _it_ in snake_case_name.')).toEqual([
      { type: 'heading', children: [text('Why')] },
      paragraph(
        text('The '),
        { type: 'bold', children: [text('ball '), { type: 'code', text: 'x' }] },
        text(' is '),
        { type: 'italic', children: [text('late')] },
        text(',\nsee '),
        { type: 'italic', children: [text('it')] },
        text(' in snake_case_name.'),
      ),
    ])
  })

  it('reads code, also before its end is written', () => {
    expect(parseMarkdown('Run:\n```ts\nconst a = **1**\n\nb()\n```\nDone')).toEqual([paragraph(text('Run:')), { type: 'code', text: 'const a = **1**\n\nb()' }, paragraph(text('Done'))])
    expect(parseMarkdown('```\nhalf')).toEqual([{ type: 'code', text: 'half' }])
    expect(parseMarkdown('| a | b |\n|---|---|')).toEqual([{ type: 'code', text: '| a | b |\n|---|---|' }])
  })

  it('reads lists in lists', () => {
    expect(parseMarkdown('1. One\n   - inside\n   - again\n\n2. Two\ngoes on\n\nAfter')).toEqual([
      {
        type: 'list',
        start: 1,
        items: [
          [paragraph(text('One')), { type: 'list', start: null, items: [[paragraph(text('inside'))], [paragraph(text('again'))]] }],
          [paragraph(text('Two\ngoes on'))],
        ],
      },
      paragraph(text('After')),
    ])
  })

  it('only links to the web', () => {
    expect(parseMarkdown('[docs](https://a.dev/x) and https://b.dev.')).toEqual([paragraph(
      { type: 'link', href: 'https://a.dev/x', children: [text('docs')] },
      text(' and '),
      { type: 'link', href: 'https://b.dev', children: [text('https://b.dev')] },
      text('.'),
    )])
    expect(parseMarkdown('[run](javascript:alert) <img onerror=x>')).toEqual([paragraph(text('run (javascript:alert)'), text(' <img onerror=x>'))])
  })

  it('always ends, whatever the text', () => {
    for (const source of ['', '\n\n', '- ', '-', '*', '**', '`', '> ', '#', '1.', '```', '- a\n\n\n- b\n\n', '***', '[a](', '  - x\n- y', '- a\n      - b\n   - c'])
      expect(() => parseMarkdown(source), source).not.toThrow()
    const start = performance.now()
    parseMarkdown(`${'*a '.repeat(1000)}${'`b '.repeat(1001)}${'_c'.repeat(1000)}`)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
