import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { formatMathText } from '@/lib/math-notation'
import { LESSON_BLUEPRINTS, lessonToMarkdown } from '@/server/lesson-source'
import { getQuestionBank } from '@/server/question-bank'

const MATH_SEGMENT = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g

function renderableSegments(markup: string): string[] {
  return [...markup.matchAll(MATH_SEGMENT)].map((match) => match[1] ?? match[2] ?? '')
}

function assertRenderable(markup: string): void {
  for (const latex of renderableSegments(markup)) {
    expect(() => katex.renderToString(latex, { throwOnError: true, strict: 'ignore' })).not.toThrow()
  }
}

describe('formatMathText', () => {
  it('turns caret exponents into KaTeX', () => {
    expect(formatMathText('Simplify: x^4 × x^3 ÷ x^1')).toBe('Simplify: $x^{4} \\times x^{3} \\div x^{1}$')
    expect(formatMathText('x^8')).toBe('$x^{8}$')
    expect(formatMathText('Solve 2^(x + 1) = 32.')).toBe('Solve $2^{x + 1} = 32$.')
  })

  it('handles unicode maths, roots, fractions and subscripts', () => {
    expect(formatMathText('factorise x² + 7x + 12')).toBe('factorise $x^{2} + 7x + 12$')
    expect(formatMathText('Simplify √50')).toBe('Simplify $\\sqrt{50}$')
    expect(formatMathText('m = (y₂ − y₁)/(x₂ − x₁) = 3/2.')).toBe(
      '$m = \\frac{y_{2} - y_{1}}{x_{2} - x_{1}} = \\frac{3}{2}$.',
    )
    expect(formatMathText('P_ave = V_rms I_rms = 460 W.')).toBe(
      '$P_{\\text{ave}} = V_{\\text{rms}} I_{\\text{rms}} = 460\\ \\text{W}$.',
    )
  })

  it('leaves prose articles and ordinary words alone', () => {
    expect(formatMathText('Find the voltage across a 4 Ω resistor.')).toBe(
      'Find the voltage across a $4 \\Omega$ resistor.',
    )
    expect(formatMathText('Explain why eutrophication can kill fish.')).toBe(
      'Explain why eutrophication can kill fish.',
    )
  })

  it('keeps authored LaTeX untouched', () => {
    expect(formatMathText('Expand $(x + 2)^2$ carefully.')).toBe('Expand $(x + 2)^2$ carefully.')
    expect(formatMathText('$$\\frac{1}{2} + \\frac{1}{2} = 1$$')).toBe('$$\\frac{1}{2} + \\frac{1}{2} = 1$$')
  })
})

describe('question bank maths', () => {
  it('renders every prompt, option and explanation with valid KaTeX and no raw caret exponents', () => {
    const bank = getQuestionBank()
    expect(bank.length).toBeGreaterThan(100)
    for (const question of bank) {
      for (const raw of [question.prompt, ...question.options, question.explanation]) {
        const markup = formatMathText(raw)
        assertRenderable(markup)
        const prose = markup.replace(MATH_SEGMENT, '')
        expect(prose, `raw maths left in: ${raw}`).not.toMatch(/[\^²³⁻ⁿˣᵏᵐ√]/)
      }
    }
  })
})

describe('lesson practice sections', () => {
  it('typesets the Check yourself task for every lesson', () => {
    const withMath = LESSON_BLUEPRINTS.filter((blueprint) => renderableSegments(lessonToMarkdown(blueprint)).length > 0)
    expect(withMath.length).toBeGreaterThanOrEqual(20)
    for (const blueprint of LESSON_BLUEPRINTS) {
      const markup = lessonToMarkdown(blueprint)
      assertRenderable(markup)
      const checkSection = (markup.split('## Check yourself')[1]?.split('## Common mistakes')[0] ?? '').replace(
        MATH_SEGMENT,
        '',
      )
      expect(checkSection, `missing check section: ${blueprint.title}`).not.toMatch(/[\^²³⁻ⁿˣᵏᵐ√]/)
    }
  })
})
