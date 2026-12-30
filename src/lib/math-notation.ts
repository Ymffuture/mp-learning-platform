/**
 * Turns plain-text maths (for example `x^4`, `x²`, `√50`, `2^(x + 1)` or
 * `F_net = ma`) into `$...$` segments that KaTeX can typeset. Existing
 * `$...$` segments are left untouched so authored LaTeX always wins.
 */

const SUPERSCRIPT_CHARS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁻': '-', '⁺': '+', 'ⁿ': 'n', 'ˣ': 'x', 'ᵏ': 'k', 'ᵐ': 'm', 'ᵖ': 'p', 'ᵗ': 't', 'ʸ': 'y',
}

const SUBSCRIPT_CHARS: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
}

const SUPERSCRIPT_RUN = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿˣᵏᵐᵖᵗʸ]+/g
const SUBSCRIPT_RUN = /[₀₁₂₃₄₅₆₇₈₉]+/g

const SYMBOLS: Record<string, string> = {
  '−': '-', '×': '\\times ', '÷': '\\div ', '·': '\\cdot ', '±': '\\pm ', '≤': '\\le ', '≥': '\\ge ',
  '≠': '\\ne ', '→': '\\to ', '⇌': '\\rightleftharpoons ', '½': '\\frac{1}{2}', '¼': '\\frac{1}{4}',
  '¾': '\\frac{3}{4}', 'π': '\\pi ', 'θ': '\\theta ', 'λ': '\\lambda ', 'Δ': '\\Delta ', 'Ω': '\\Omega ',
  'α': '\\alpha ', 'β': '\\beta ', 'ω': '\\omega ', 'μ': '\\mu ', '°': '^{\\circ}', '%': '\\%',
}

const SYMBOL_RUN = /[−×÷·±≤≥≠→⇌½¼¾πθλΔΩαβωμ°%]/g

const MATH_WORDS = new Set([
  'sin', 'cos', 'tan', 'log', 'ln', 'net', 'max', 'min', 'not',
  'kg', 'cm', 'mm', 'km', 'Hz', 'kPa', 'kJ', 'mL', 'mol', 'mg', 'dm', 'kN', 'ms',
])

const STRONG_SIGNAL = /[\^²³¹⁰⁴⁵⁶⁷⁸⁹⁻⁺ⁿˣᵏᵐ√×÷·±≤≥≠→⇌½¼¾°_=]/

type Token = {
  type: 'space' | 'number' | 'word' | 'greek' | 'sup' | 'sub' | 'symbol' | 'other'
  value: string
  start: number
  end: number
  math: boolean
  isParen?: '(' | ')'
}

function isMathWord(word: string): boolean {
  // Lowercase "a" is usually an article in prose; it is promoted to a variable
  // later when it sits next to an operator.
  if (word === 'a') return false
  return word.length === 1 || MATH_WORDS.has(word)
}

function nextNonSpace(tokens: Token[], from: number): number {
  let index = from
  while (index < tokens.length && tokens[index]!.type === 'space') index += 1
  return index
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let index = 0
  while (index < text.length) {
    const rest = text.slice(index)
    let match: RegExpMatchArray | null
    let type: Token['type'] = 'other'
    let math = false
    if ((match = rest.match(/^\s+/))) {
      type = 'space'
    } else if ((match = rest.match(/^\d+(?:\.\d+)?|^\.\d+/))) {
      type = 'number'
      math = true
    } else if ((match = rest.match(/^[A-Za-z]+/))) {
      type = 'word'
      math = isMathWord(match[0])
    } else if ((match = rest.match(/^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿˣᵏᵐᵖᵗʸ]+/))) {
      type = 'sup'
      math = true
    } else if ((match = rest.match(/^[₀₁₂₃₄₅₆₇₈₉]+/))) {
      type = 'sub'
      math = true
    } else if ((match = rest.match(/^[ΔθλπΩαβωμ]/))) {
      type = 'greek'
      math = true
    } else if ((match = rest.match(/^[+\-−×÷·/=^_±≤≥≠→⇌()\[\]{}√°,%′½¼¾]/))) {
      type = 'symbol'
      math = true
    } else {
      match = rest.match(/^[\s\S]/)
    }
    const value = match![0]
    const token: Token = { type, value, start: index, end: index + value.length, math }
    if (type === 'symbol') {
      if (value === '(' || value === '[') token.isParen = '('
      if (value === ')' || value === ']') token.isParen = ')'
    }
    tokens.push(token)
    index += value.length
  }
  // A word attached to an underscore (P_ave, V_rms) is a subscript label, not prose.
  for (let index = 1; index < tokens.length; index += 1) {
    const previous = tokens[index - 1]!
    const current = tokens[index]!
    if (current.type === 'word' && !current.math && previous.value === '_' && previous.end === current.start) {
      current.math = true
    }
  }
  // Two-letter products like `ut`, `at` and `mv` are variables when they sit
  // inside an expression (between operators, or touching a number/power).
  const connectors = new Set(['=', '+', '-', '−', '×', '÷', '·', '/', '^', '_', '(', '½', '¼', '¾', '±'])
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!
    if (token.type !== 'word' || token.math) continue
    const prev = previousNonSpace(tokens, index)
    const next = nextNonSpace(tokens, index + 1)
    const prevToken = prev >= 0 ? tokens[prev] : undefined
    const nextToken = tokens[next]
    if (!prevToken && !nextToken) continue
    const prevConnector = Boolean(prevToken) && (connectors.has(prevToken!.value) || prevToken!.type === 'sup' || prevToken!.type === 'sub')
    const nextConnector = Boolean(nextToken) && (connectors.has(nextToken!.value) || nextToken!.type === 'sup' || nextToken!.type === 'sub')
    const nextNumeric = nextConnector || nextToken?.type === 'number'
    if (token.value === 'a') {
      if (prevConnector || nextConnector) token.math = true
      continue
    }
    if (!/^[A-Za-z]{2}$/.test(token.value)) continue
    if (!prevToken || !nextToken) continue
    const touchingVariables = prevToken.end === token.start && nextToken.start === token.end && prevToken.math && nextToken.math
    if ((prevConnector && nextNumeric) || touchingVariables) token.math = true
  }
  return tokens
}

function previousNonSpace(tokens: Token[], from: number): number {
  let index = from - 1
  while (index >= 0 && tokens[index]!.type === 'space') index -= 1
  return index
}

/** English words sitting directly before an equals sign are equation labels, e.g. `Deposit = R1500`. */
function markLabels(tokens: Token[]): Map<Token, true> {
  const labels = new Map<Token, true>()
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!
    if (token.type !== 'word' || token.math) continue
    let probe = nextNonSpace(tokens, index + 1)
    let lastWord = token
    let wordCount = 1
    while (wordCount < 2 && tokens[probe]?.type === 'word') {
      lastWord = tokens[probe]!
      wordCount += 1
      probe = nextNonSpace(tokens, probe + 1)
    }
    if (lastWord.math) continue
    if (tokens[probe]?.type === 'symbol' && tokens[probe]!.value === '=') {
      labels.set(token, true)
      let cursor = nextNonSpace(tokens, index + 1)
      let added = 1
      while (added < wordCount && tokens[cursor]?.type === 'word') {
        labels.set(tokens[cursor]!, true)
        cursor = nextNonSpace(tokens, cursor + 1)
        added += 1
      }
    }
  }
  return labels
}

function isMeaningfulMath(raw: string): boolean {
  if (STRONG_SIGNAL.test(raw)) return true
  if (/[ΔθλπΩαβωμ]/.test(raw)) return true
  if (/−/.test(raw) && /\d/.test(raw)) return true
  if (/\d\s*\/\s*[\d(]/.test(raw)) return true
  if (/[A-Za-zΔθλ]\s*\/\s*[A-Za-z0-9Δθλ(]/.test(raw)) return true
  if (/\(\s*[^()]*[A-Za-z\d][^()]*[+\-−×÷/][^()]*\)/.test(raw)) return true
  if (/\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)/.test(raw)) return true
  return false
}

function replaceSuperscripts(text: string): string {
  return text.replace(SUPERSCRIPT_RUN, (run) => {
    const inner = [...run].map((char) => SUPERSCRIPT_CHARS[char] ?? char).join('')
    return `^{${inner}}`
  })
}

function replaceSubscripts(text: string): string {
  return text.replace(SUBSCRIPT_RUN, (run) => {
    const inner = [...run].map((char) => SUBSCRIPT_CHARS[char] ?? char).join('')
    return `_{${inner}}`
  })
}

function replaceCarets(text: string): string {
  let result = text
  // x^(m + n) -> x^{m + n}
  result = result.replace(/\^\(([^()]*)\)/g, '^{$1}')
  // 10^-5 -> 10^{-5}
  result = result.replace(/\^(-?\d+(?:\.\d+)?)/g, '^{$1}')
  // x^m, b^x, x^k -> x^{m}
  result = result.replace(/\^([A-Za-z0-9]+)/g, '^{$1}')
  return result
}

function replaceRoots(text: string): string {
  let result = text
  let previous = ''
  while (result !== previous) {
    previous = result
    result = result
      .replace(/√\s*\(([^()]*)\)/g, '\\sqrt{$1}')
      .replace(/√\s*([A-Za-z0-9.]+)/g, '\\sqrt{$1}')
  }
  return result
}

function replaceFractions(text: string): string {
  let result = text
  let previous = ''
  while (result !== previous) {
    previous = result
    result = result
      // (x - 2)/(2a) or (x - 2)/2
      .replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}')
      .replace(/\(([^()]+)\)\s*\/\s*([A-Za-z0-9._]+)/g, '\\frac{$1}{$2}')
      .replace(/([A-Za-z0-9._]+)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}')
      .replace(/([A-Za-zΔθλπΩαβωμ0-9._]+)\s*\/\s*([A-Za-zΔθλπΩαβωμ0-9._]+)/g, '\\frac{$1}{$2}')
  }
  return result
}

function replaceSymbols(text: string): string {
  return text.replace(SYMBOL_RUN, (symbol) => SYMBOLS[symbol] ?? symbol)
}

function convertSpan(raw: string, labelPhrase: string | null): string {
  const placeholders: string[] = []
  const protect = (value: string) => {
    const index = placeholders.push(value) - 1
    return `\u0001${index}\u0002`
  }

  let result = raw.trim()
  if (labelPhrase) {
    const plainLabel = labelPhrase.replace(/\s+/g, ' ').trim()
    if (result.startsWith(plainLabel)) {
      result = protect(`\\text{${plainLabel}}`) + result.slice(plainLabel.length)
    }
  }

  result = replaceSuperscripts(result)
  result = replaceSubscripts(result)
  result = replaceCarets(result)
  result = replaceRoots(result)
  result = replaceFractions(result)
  result = result.replace(/_([A-Za-z]{2,})/g, (_match, word: string) => protect(`_{\\text{${word}}}`))
  result = result.replace(/_([A-Za-z0-9])/g, '_{$1}')
  result = replaceSymbols(result)

  // Function names and text-like tokens are protected so later rules cannot touch them.
  result = result.replace(/\b(sin|cos|tan|log|ln)\b/g, (_match, name: string) => protect(`\\${name}`))
  result = result.replace(/\bnet\b/g, () => protect('\\text{net}'))
  result = result.replace(/\bnot\b/g, () => protect('\\text{not}'))
  result = result.replace(/\b(max|min)\b/g, (_match, name: string) => protect(`\\${name}`))
  result = result.replace(/\b(kg|cm|mm|km|Hz|kPa|kJ|mL|mol|mg|dm|kN|ms)\b/g, (_match, unit: string) => protect(`\\text{${unit}}`))
  // Currency: R1500 -> \text{R}1500 (R as a variable in V = IR is left alone).
  result = result.replace(/R(?=\d)/g, () => protect('\\text{R}'))
  // Single-letter units after a number or a power: 36 N, 9 m·s⁻², 10⁻³⁴ J.
  result = result.replace(/(\d|\})\s*(N|J|W|V|A|m|s|K|C|g)\b/g, (_match, before: string, unit: string) => {
    if (unit === 'm' || unit === 's' || unit === 'g') {
      return `${before}\\ \\text{${unit}}`
    }
    return `${before}\\ \\text{${unit}}`
  })

  result = result.replace(/\u0001(\d+)\u0002/g, (_match, index: string) => placeholders[Number(index)] ?? '')
  result = result.replace(/\s+\^\{\\circ\}/g, '^{\\circ}')
  // Tidy spacing left by command replacements.
  result = result.replace(/\s+/g, ' ').replace(/\s+([,)\]}])/g, '$1').trim()
  return result
}

function convertPlainSegment(segment: string): string {
  const tokens = tokenize(segment)
  const labels = markLabels(tokens)
  let output = ''
  let cursor = 0
  let spanStart: number | null = null
  let spanEnd = 0
  let spanTokens: Token[] = []
  let parenDepth = 0

  const flushSpan = () => {
    if (spanStart === null) return
    const raw = segment.slice(spanStart, spanEnd)
    if (isMeaningfulMath(raw)) {
      const labelTokens = spanTokens.filter((token) => labels.has(token))
      const labelPhrase = labelTokens.length
        ? raw.slice(labelTokens[0]!.start - spanStart, labelTokens[labelTokens.length - 1]!.end - spanStart)
        : null
      output += segment.slice(cursor, spanStart)
      output += `$${convertSpan(raw, labelPhrase)}$`
      cursor = spanEnd
    }
    spanStart = null
    spanTokens = []
    parenDepth = 0
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!
    if (token.type === 'space') {
      if (spanStart === null) continue
      // Spaces inside a candidate span are allowed; trailing ones are dropped on flush.
      continue
    }
    const isComma = token.type === 'symbol' && token.value === ','
    const commaInside = isComma && parenDepth > 0
    const eligible = labels.has(token) || commaInside || (token.math && !isComma)
    if (eligible) {
      if (spanStart === null) spanStart = token.start
      spanEnd = token.end
      spanTokens.push(token)
      if (token.isParen === '(') parenDepth += 1
      if (token.isParen === ')' && parenDepth > 0) parenDepth -= 1
    } else {
      flushSpan()
    }
  }
  flushSpan()
  output += segment.slice(cursor)
  return output
}

/**
 * Converts plain-text maths into `$...$` segments. Text that already contains
 * `$...$` is preserved and processed around those segments.
 */
export function formatMathText(input: string): string {
  if (!input) return input
  const parts = input.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g)
  return parts
    .map((part) => {
      if (!part) return part
      if (/^\$\$[^$]+\$\$$/.test(part) || /^\$[^$\n]+\$$/.test(part)) return part
      return convertPlainSegment(part)
    })
    .join('')
}
