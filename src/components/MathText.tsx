import katex from 'katex'
import { useMemo, type ReactNode } from 'react'
import 'katex/dist/katex.min.css'
import { formatMathText } from '@/lib/math-notation'
import { cn } from '@/lib/utils'

const MATH_SEGMENT = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g

function renderMath(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    })
  } catch {
    return latex
  }
}

/**
 * Renders inline prose or question text with KaTeX-typeset maths.
 * Plain notation such as `x^4`, `x²` or `√50` is converted automatically;
 * explicit `$...$` and `$$...$$` segments are rendered as authored.
 */
export function MathText({
  text,
  className,
  id,
  as: Component = 'span',
}: {
  text: string
  className?: string
  id?: string
  as?: 'span' | 'div' | 'p' | 'h2' | 'h3'
}) {
  const nodes = useMemo<ReactNode[]>(() => {
    const markup = formatMathText(text)
    const parts: ReactNode[] = []
    let cursor = 0
    let key = 0
    for (const match of markup.matchAll(MATH_SEGMENT)) {
      const index = match.index ?? 0
      if (index > cursor) parts.push(markup.slice(cursor, index))
      const display = match[1] !== undefined
      const latex = display ? match[1]! : match[2]!
      parts.push(
        <span
          key={`math-${key++}`}
          className={display ? 'math-block' : 'math-inline'}
          dangerouslySetInnerHTML={{ __html: renderMath(latex, display) }}
        />,
      )
      cursor = index + match[0].length
    }
    if (cursor < markup.length) parts.push(markup.slice(cursor))
    return parts
  }, [text])

  return (
    <Component id={id} className={cn('math-text', className)}>
      {nodes}
    </Component>
  )
}
