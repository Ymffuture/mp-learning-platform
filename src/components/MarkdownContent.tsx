import type { ReactNode } from 'react'

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
    const token = match[0]
    if (token.startsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('`')) {
      nodes.push(<code key={key++}>{token.slice(1, -1)}</code>)
    } else {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>)
    }
    lastIndex = pattern.lastIndex
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

/**
 * Renders the small Markdown subset used by lesson notes as React nodes.
 * No raw HTML is ever injected, so admin-authored content cannot run scripts.
 */
export function MarkdownContent({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let index = 0
  let key = 0

  while (index < lines.length) {
    const line = lines[index] ?? ''
    const trimmed = line.trim()

    if (!trimmed) {
      index += 1
      continue
    }

    if (trimmed.startsWith('### ')) {
      blocks.push(<h3 key={key++}>{renderInline(trimmed.slice(4))}</h3>)
      index += 1
      continue
    }
    if (trimmed.startsWith('## ')) {
      blocks.push(<h2 key={key++}>{renderInline(trimmed.slice(3))}</h2>)
      index += 1
      continue
    }
    if (trimmed.startsWith('# ')) {
      blocks.push(<h1 key={key++}>{renderInline(trimmed.slice(2))}</h1>)
      index += 1
      continue
    }
    if (trimmed.startsWith('> ')) {
      const quote: string[] = []
      while (index < lines.length && (lines[index] ?? '').trim().startsWith('> ')) {
        quote.push((lines[index] ?? '').trim().slice(2))
        index += 1
      }
      blocks.push(<blockquote key={key++}>{renderInline(quote.join(' '))}</blockquote>)
      continue
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const items: string[] = []
      while (index < lines.length) {
        const current = (lines[index] ?? '').trim()
        if (current.startsWith('- ') || current.startsWith('* ')) {
          items.push(current.slice(2))
          index += 1
        } else {
          break
        }
      }
      blocks.push(
        <ul key={key++}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ul>,
      )
      continue
    }
    if (/^\d+\.\s/.test(trimmed)) {
      const items: string[] = []
      while (index < lines.length && /^\d+\.\s/.test((lines[index] ?? '').trim())) {
        items.push((lines[index] ?? '').trim().replace(/^\d+\.\s/, ''))
        index += 1
      }
      blocks.push(
        <ol key={key++}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ol>,
      )
      continue
    }

    const paragraph: string[] = [trimmed]
    index += 1
    while (index < lines.length) {
      const next = (lines[index] ?? '').trim()
      if (!next || next.startsWith('#') || next.startsWith('- ') || next.startsWith('* ') || next.startsWith('> ') || /^\d+\.\s/.test(next)) break
      paragraph.push(next)
      index += 1
    }
    blocks.push(<p key={key++}>{renderInline(paragraph.join(' '))}</p>)
  }

  return <div className="markdown-body">{blocks}</div>
}
