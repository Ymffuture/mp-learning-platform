import type { Grade, SubjectSlug } from '@/lib/constants'
import { hashSeed, seededRandom, shuffleWithRng } from '@/lib/domain'

export type QuestionSeed = {
  id: string
  subject: SubjectSlug
  grade: Grade
  topic: string
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string
}

type Draft = {
  prompt: string
  correct: string
  wrong: string[]
  explanation: string
  id?: string
}

const num = (value: number): string => {
  const rounded = Math.round(value * 10000) / 10000
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/0+$/, '').replace(/\.$/, '')
}

const sci = (value: number, digits = 3): string => {
  const exponent = Math.floor(Math.log10(Math.abs(value)))
  const mantissa = value / 10 ** exponent
  return `${Number(mantissa.toFixed(digits))} × 10^${exponent}`
}

function finalise(subject: SubjectSlug, grade: Grade, topic: string, draft: Draft, key: string): QuestionSeed {
  const rng = seededRandom(hashSeed(`${subject}|${grade}|${topic}|${draft.prompt}|${draft.correct}`))
  const wrong = [...new Set(draft.wrong.map(String).filter((item) => item !== draft.correct && item.trim() !== ''))]
  const fallbacks = ['None of these', 'Cannot be determined', 'All of these']
  while (wrong.length < 3) {
    const fallback = fallbacks.find((item) => !wrong.includes(item) && item !== draft.correct)
    if (!fallback) break
    wrong.push(fallback)
  }
  const all = shuffleWithRng([draft.correct, ...wrong.slice(0, 3)], rng)
  return {
    id: `q_${hashSeed(key).toString(36)}_${hashSeed(`${key}|${draft.prompt}`).toString(36)}`,
    subject,
    grade,
    topic,
    prompt: draft.prompt,
    options: all,
    correctIndex: all.indexOf(draft.correct),
    explanation: draft.explanation,
  }
}

type Template = (variant: number) => Draft

function buildTopic(subject: SubjectSlug, grade: Grade, topic: string, templates: Template[], variants = 4): QuestionSeed[] {
  const out: QuestionSeed[] = []
  const seenPrompts = new Set<string>()
  for (const template of templates) {
    for (let variant = 1; variant <= variants; variant++) {
      const draft = template(variant)
      if (seenPrompts.has(draft.prompt)) continue
      seenPrompts.add(draft.prompt)
      out.push(finalise(subject, grade, topic, draft, `${subject}:${grade}:${topic}:${template.name}:${variant}`))
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Mathematics templates
// ---------------------------------------------------------------------------

const maths: Record<Grade, Record<string, Template[]>> = {
  10: {
    'Algebra & Number': [
      (v) => {
        const a = v + 1, n = v + 3, b = 2 * v + 1, c = a * n + b
        return {
          prompt: `Solve for x: ${a}x + ${b} = ${c}`,
          correct: num(n),
          wrong: [num(n + 1), num(n - 1), num(n + a)],
          explanation: `Subtract ${b} from both sides: ${a}x = ${a * n}. Divide by ${a}: x = ${n}.`,
        }
      },
      (v) => {
        const m = v + 3, n = v + 2, p = v, answer = m + n - p
        return {
          prompt: `Simplify: x^${m} × x^${n} ÷ x^${p}`,
          correct: `x^${answer}`,
          wrong: [`x^${m + n + p}`, `x^${answer + 1}`, `x^${m * n - p}`],
          explanation: `Add exponents when multiplying and subtract when dividing: ${m} + ${n} − ${p} = ${answer}.`,
        }
      },
      (v) => {
        const p = v + 1, q = v + 2
        return {
          prompt: `In the expansion of (x + ${p})(x + ${q}), what is the coefficient of x?`,
          correct: num(p + q),
          wrong: [num(p * q), num(p - q), num(p + q + 2)],
          explanation: `The x-term is (${p} + ${q})x, so the coefficient is ${p + q}.`,
        }
      },
      (v) => {
        const p = v + 1, q = v + 3, b = p + q, c = p * q
        return {
          prompt: `Which expression is the factorised form of x² + ${b}x + ${c}?`,
          correct: `(x + ${p})(x + ${q})`,
          wrong: [`(x − ${p})(x − ${q})`, `(x + ${p})(x − ${q})`, `(x + ${q + 1})(x + ${p - 1})`],
          explanation: `We need two numbers that multiply to ${c} and add to ${b}: ${p} and ${q}.`,
        }
      },
    ],
    'Functions & Graphs': [
      (v) => {
        const a = v + 1, b = 2 * v - 1, x = v + 2
        return {
          prompt: `If f(x) = ${a}x + ${b}, what is f(${x})?`,
          correct: num(a * x + b),
          wrong: [num(a * x), num(a * x + b + 1), num(a * (x + b))],
          explanation: `Substitute x = ${x}: ${a}(${x}) + ${b} = ${a * x + b}.`,
        }
      },
      (v) => {
        const dx = v + 1, dy = v + 2, x1 = 1, y1 = 2
        return {
          prompt: `Find the gradient of the line through (${x1}, ${y1}) and (${x1 + dx}, ${y1 + dy}).`,
          correct: `${dy}/${dx}`,
          wrong: [`${dx}/${dy}`, `${dy + dx}/${dx}`, `${dy}/${dx + 1}`],
          explanation: `m = (y₂ − y₁)/(x₂ − x₁) = ${dy}/${dx}.`,
        }
      },
      (v) => {
        const p = v + 1, q = -v
        return {
          prompt: `What are the coordinates of the turning point of y = (x − ${p})² − ${Math.abs(q)}?`,
          correct: `(${p}, ${q})`,
          wrong: [`(${-p}, ${q})`, `(${p}, ${-q})`, `(${q}, ${p})`],
          explanation: `The graph is y = (x − p)² + q with p = ${p} and q = ${q}, so the turning point is (${p}, ${q}).`,
        }
      },
      (v) => {
        const b = [2, 3, 4, 5, 6][v - 1]!, yInt = v + 2, c = b * yInt, a = 2
        return {
          prompt: `What is the y-intercept of the line ${a}x + ${b}y = ${c}?`,
          correct: num(yInt),
          wrong: [num(yInt + 1), num(c), num(c - b)],
          explanation: `Set x = 0: ${b}y = ${c}, so y = ${yInt}.`,
        }
      },
    ],
    'Trigonometry & Geometry': [
      (v) => ({
        prompt: [
          'What is the exact value of sin 30°?',
          'What is the exact value of cos 45°?',
          'What is the exact value of tan 60°?',
          'What is the exact value of sin 60°?',
        ][v - 1]!,
        correct: ['1/2', '√2/2', '√3', '√3/2'][v - 1]!,
        wrong: [
          ['√3/2', '√2/2', '1'],
          ['√3/2', '1/2', '1'],
          ['√3/3', '1/2', '√2/2'],
          ['1/2', '√2/2', '1'],
        ][v - 1]!,
        explanation: 'These values come from the special triangles: 45°–45°–90° and 30°–60°–90°.',
      }),
      (v) => ({
        prompt: [
          'What is the exact value of cos 30°?',
          'What is the exact value of tan 45°?',
          'What is the exact value of sin 45°?',
          'What is the exact value of cos 60°?',
        ][v - 1]!,
        correct: ['√3/2', '1', '√2/2', '1/2'][v - 1]!,
        wrong: [
          ['1/2', '√2/2', '√3/3'],
          ['0', '√3/2', '1/2'],
          ['√3/2', '1/2', '1'],
          ['√3/2', '√2/2', '1'],
        ][v - 1]!,
        explanation: 'Use the exact values from the 45°–45°–90° and 30°–60°–90° triangles.',
      }),
      (v) => {
        const k = v + 1
        return {
          prompt: `In a right-angled triangle, the side opposite θ is ${3 * k} cm, the adjacent side is ${4 * k} cm and the hypotenuse is ${5 * k} cm. What is sin θ?`,
          correct: '3/5',
          wrong: ['4/5', '3/4', '5/3'],
          explanation: 'sin θ = opposite / hypotenuse = 3k / 5k = 3/5.',
        }
      },
      (v) => {
        const k = v + 1
        return {
          prompt: `What is the distance between the points (0, 0) and (${3 * k}, ${4 * k})?`,
          correct: `${5 * k}`,
          wrong: [`${7 * k}`, `${12 * k}`, `${5 * k + 1}`],
          explanation: `d = √((${3 * k})² + (${4 * k})²) = √(${25 * k * k}) = ${5 * k}.`,
        }
      },
      (v) => {
        const a = v + 1
        return {
          prompt: `What is the midpoint of the line segment joining (${2 * a}, 4) and (${4 * a}, 8)?`,
          correct: `(${3 * a}, 6)`,
          wrong: [`(${3 * a}, 8)`, `(${2 * a}, 6)`, `(${6 * a}, 12)`],
          explanation: `Midpoint = ((${2 * a} + ${4 * a})/2, (4 + 8)/2) = (${3 * a}, 6).`,
        }
      },
    ],
    'Finance, Data & Probability': [
      (v) => {
        const p = 2000 * v
        return {
          prompt: `Calculate the simple interest on R${p} invested at 5% per year for 2 years.`,
          correct: `R${200 * v}`,
          wrong: [`R${100 * v}`, `R${110 * v}`, `R${2000 * v}`],
          explanation: `I = Prt/100 = ${p} × 5 × 2 / 100 = R${200 * v}.`,
        }
      },
      (v) => {
        const original = [400, 500, 600, 800, 1000][v - 1]!, saving = (original * 15) / 100
        return {
          prompt: `A jersey costing R${original} is reduced by 15%. How much can you save?`,
          correct: `R${saving}`,
          wrong: [`R${saving * 2}`, `R${saving / 2}`, `R${original - saving}`],
          explanation: `15% of R${original} = 0.15 × ${original} = R${saving}.`,
        }
      },
      (v) => {
        const values = [v + 2, v + 4, v + 6, v + 8, v + 10]
        return {
          prompt: `What is the mean of the data set: ${values.join(', ')}?`,
          correct: num(v + 6),
          wrong: [num(v + 5), num(v + 7), num(6 * v)],
          explanation: `The numbers are evenly spaced, so the mean is the middle value: ${v + 6}.`,
        }
      },
      (v) => {
        const red = v + 2, blue = 2 * v + 2, total = red + blue
        return {
          prompt: `A bag contains ${red} red marbles and ${blue} blue marbles. One marble is drawn at random. What is the probability that it is red?`,
          correct: `${red}/${total}`,
          wrong: [`${blue}/${total}`, `${red}/${blue}`, `${red + 1}/${total}`],
          explanation: `P(red) = number of red marbles / total marbles = ${red}/${total}.`,
        }
      },
    ],
  },
  11: {
    'Algebra & Number': [
      (v) => {
        const m = [2, 3, 5, 6, 7][v - 1]!, k = v + 1, n = k * k * m
        return {
          prompt: `Simplify: √${n}`,
          correct: `${k}√${m}`,
          wrong: [`${k + 1}√${m}`, `${m}√${k}`, `${k}√${2 * m}`],
          explanation: `√${n} = √(${k * k} × ${m}) = ${k}√${m}.`,
        }
      },
      (v) => {
        const r = v + 3, s = v + 1, b = r + s, c = r * s
        return {
          prompt: `Solve for x: x² − ${b}x + ${c} = 0. What is the larger root?`,
          correct: num(r),
          wrong: [num(s), num(-r), num(b)],
          explanation: `Factorise as (x − ${r})(x − ${s}) = 0, so x = ${r} or x = ${s}. The larger root is ${r}.`,
        }
      },
      (v) => {
        const a = v + 1, b = v + 2
        return {
          prompt: `Evaluate: (${a}/${b})⁻²`,
          correct: `${b * b}/${a * a}`,
          wrong: [`${a * a}/${b * b}`, `${b}/${a}`, `−${b * b}/${a * a}`],
          explanation: `A negative exponent flips the fraction: (${a}/${b})⁻² = (${b}/${a})² = ${b * b}/${a * a}.`,
        }
      },
      (v) => {
        const x = v + 2, y = v + 1
        return {
          prompt: `Solve the simultaneous equations x + y = ${x + y} and x − y = 1. What is x?`,
          correct: num(x),
          wrong: [num(y), num(x + y), num(x + 1)],
          explanation: `Add the equations: 2x = ${2 * x}, so x = ${x}.`,
        }
      },
    ],
    'Functions & Graphs': [
      (v) => {
        const p = v + 1, q = -v
        return {
          prompt: `For the hyperbola y = ${v + 2}/(x − ${p}) − ${v}, what is the equation of the vertical asymptote?`,
          correct: `x = ${p}`,
          wrong: [`x = ${-p}`, `y = ${q}`, `y = ${p}`],
          explanation: `The denominator is zero when x = ${p}, so x = ${p} is the vertical asymptote.`,
        }
      },
      (v) => {
        const q = v - 3
        return {
          prompt: `What is the horizontal asymptote of f(x) = ${v + 1}·2^x ${q >= 0 ? '+' : '−'} ${Math.abs(q)}?`,
          correct: `y = ${q}`,
          wrong: [`y = ${v + 1}`, `y = ${-q}`, `x = ${q}`],
          explanation: `For y = a·bˣ + q, the horizontal asymptote is y = q. Here q = ${q}.`,
        }
      },
      (v) => {
        const p = v + 1, b = -2 * p, c = v + 2
        return {
          prompt: `What is the equation of the axis of symmetry of y = x² − ${Math.abs(b)}x + ${c}?`,
          correct: `x = ${p}`,
          wrong: [`x = ${-p}`, `x = ${num(b)}`, `y = ${p}`],
          explanation: `For y = ax² + bx + c, the axis is x = −b/(2a). Here x = ${-b}/2 = ${p}.`,
        }
      },
      (v) => {
        const a = v + 1, b = v + 1
        return {
          prompt: `If f(x) = ${a}x + ${b}, what is the inverse function f⁻¹(x)?`,
          correct: `(x − ${b})/${a}`,
          wrong: [`(x + ${b})/${a}`, `${a}x − ${b}`, `(x − ${a})/${b}`],
          explanation: `Swap x and y: x = ${a}y + ${b}, so y = (x − ${b})/${a}.`,
        }
      },
    ],
    'Trigonometry & Geometry': [
      (v) => {
        const m = v + 1, c = v - 1
        return {
          prompt: `A straight line with gradient ${m} passes through (2, ${3 * v + 1}). What is the y-intercept c in y = ${m}x + c?`,
          correct: num(c),
          wrong: [num(c + m), num(c - m), num(3 * v + 1 + 2 * m)],
          explanation: `Substitute: ${3 * v + 1} = ${m}(2) + c, so c = ${c}.`,
        }
      },
      (v) => ({
        prompt: [
          'What is the value of sin 30° + cos 60°?',
          'What is the value of tan 45° + sin 30°?',
          'What is the value of 2 sin 30°?',
          'What is the value of cos 60° + sin 90°?',
          'What is the value of sin²30° + cos²30°?',
        ][v - 1]!,
        correct: ['1', '1.5', '1', '1.5', '1'][v - 1]!,
        wrong: [
          ['0.5', '1.5', '0.75'],
          ['1', '0.5', '2'],
          ['0.5', '2', '0.25'],
          ['1', '0.5', '0'],
          ['0', '0.5', '1.5'],
        ][v - 1]!,
        explanation: 'Use the exact values for special angles: sin 30° = 1/2, cos 60° = 1/2, tan 45° = 1, sin 90° = 1, and sin²θ + cos²θ = 1.',
      }),
      (v) => {
        const a = 2 * v, b = v + 1, area = (a * b) / 4
        return {
          prompt: `Two sides of a triangle measure ${a} cm and ${b} cm, and the angle between them is 30°. What is the area of the triangle?`,
          correct: `${num(area)} cm²`,
          wrong: [`${num((a * b) / 2)} cm²`, `${num(a * b)} cm²`, `${num((a * b) / 8)} cm²`],
          explanation: `Area = ½ab sin C = ½ × ${a} × ${b} × ½ = ${num(area)} cm².`,
        }
      },
      (v) => ({
        prompt: `What is the midpoint of the segment joining (${-v}, ${2 * v}) and (${v + 2}, ${4 * v})?`,
        correct: `(1, ${3 * v})`,
        wrong: [`(1, ${2 * v})`, `(${v + 1}, ${3 * v})`, `(0, ${3 * v})`],
        explanation: `Average the coordinates: x = (−${v} + ${v + 2})/2 = 1 and y = (${2 * v} + ${4 * v})/2 = ${3 * v}.`,
      }),
    ],
    'Finance, Data & Probability': [
      (v) => {
        const p = [1000, 2000, 4000, 5000, 8000][v - 1]!, a = p * 1.21
        return {
          prompt: `R${p} is invested at 10% per year compound interest for 2 years. What is the amount after 2 years?`,
          correct: `R${num(a)}`,
          wrong: [`R${num(p * 1.2)}`, `R${num(p * 1.1)}`, `R${num(p * 1.31)}`],
          explanation: `A = P(1 + i)ⁿ = ${p}(1.10)² = R${num(a)}.`,
        }
      },
      (v) => {
        const monthly = 550 * v
        return {
          prompt: `A lounge suite has a cash price of R${7500 * v}. A shopper pays a 20% deposit and the balance over 12 equal months with 10% simple interest on the balance. What is the monthly instalment?`,
          correct: `R${monthly}`,
          wrong: [`R${500 * v}`, `R${600 * v}`, `R${625 * v}`],
          explanation: `Deposit = R${1500 * v}; balance = R${6000 * v}; interest = R${600 * v}; total credit = R${6600 * v}; monthly = R${monthly}.`,
        }
      },
      (v) => {
        const p = [0.3, 0.25, 0.4, 0.35, 0.2][v - 1]!, q = 1 - p
        return {
          prompt: `The probability that it rains tomorrow is ${p}. What is the probability that it does not rain?`,
          correct: num(q),
          wrong: [num(q + 0.1), num(p), num(q - 0.1)],
          explanation: `P(not A) = 1 − P(A) = 1 − ${p} = ${num(q)}.`,
        }
      },
      (v) => ({
        prompt: `What is the range of the data set: ${v + 2}, ${2 * v + 3}, ${3 * v + 1}, ${5 * v + 2}, ${v + 5}?`,
        correct: num(4 * v),
        wrong: [num(3 * v), num(4 * v + 1), num(5 * v)],
        explanation: `Range = maximum − minimum = ${5 * v + 2} − ${v + 2} = ${4 * v}.`,
      }),
    ],
  },
  12: {
    'Algebra & Number': [
      (v) => {
        const b = 2 * (v + 2), c = v + 1, d = b * b - 4 * c
        return {
          prompt: `What is the discriminant of x² + ${b}x + ${c} = 0?`,
          correct: num(d),
          wrong: [num(b * b + 4 * c), num(b * b - 2 * c), num(4 * c - b * b)],
          explanation: `Δ = b² − 4ac = ${b}² − 4(1)(${c}) = ${d}.`,
        }
      },
      (v) => {
        const n = v + 2, rhs = v + 3
        return {
          prompt: `Solve for x: 2^(x + 1) = 2^${rhs}`,
          correct: num(n),
          wrong: [num(rhs), num(rhs + 1), num(n - 1)],
          explanation: `Equate the exponents: x + 1 = ${rhs}, so x = ${n}.`,
        }
      },
      (v) => {
        const k = v + 1
        return {
          prompt: `In the expansion of (2x²)^${k}, what is the exponent of x?`,
          correct: num(2 * k),
          wrong: [num(k), num(k + 2), num(2 * k + 1)],
          explanation: `(2x²)^${k} = 2^${k} · x^${2 * k}, so the exponent of x is ${2 * k}.`,
        }
      },
      (v) => {
        const root = [2, 3, 4, 5, 6][v - 1]!, c = root * root, k = 2 * root
        return {
          prompt: `For which positive value of k will x² + kx + ${c} = 0 have equal roots?`,
          correct: num(k),
          wrong: [num(root), num(k + 2), num(c)],
          explanation: `Equal roots require b² − 4ac = 0: k² = 4(${c}) = ${k * k}, so k = ${k} (positive).`,
        }
      },
    ],
    'Functions & Graphs': [
      () => ({
        prompt: 'If f(x) = x² for x ≥ 0, what is f⁻¹(x)?',
        correct: '√x',
        wrong: ['x²', '−√x', '1/x²'],
        explanation: 'Swap x and y: x = y², so y = √x for the restricted domain x ≥ 0.',
      }),
      (v) => {
        const p = v + 1
        return {
          prompt: `For f(x) = x³ − ${3 * p}x², at which non-zero value of x is the gradient zero?`,
          correct: num(2 * p),
          wrong: [num(p), num(p * p), num(3 * p)],
          explanation: `f′(x) = 3x² − ${6 * p}x = 3x(x − ${2 * p}). The gradient is zero at x = 0 or x = ${2 * p}.`,
        }
      },
      (v) => {
        const c = v + 2, a = v + 1, b = v - 1
        return {
          prompt: `What is the equation of the vertical asymptote of f(x) = (${a}x + ${b})/(x − ${c})?`,
          correct: `x = ${c}`,
          wrong: [`x = ${-c}`, `y = ${c}`, `x = ${a}`],
          explanation: `The denominator is zero when x = ${c}. The numerator is not zero there, so x = ${c} is the vertical asymptote.`,
        }
      },
      (v) => {
        const a = v + 1, h = v, answer = 2 * a + h
        return {
          prompt: `What is the average gradient of f(x) = x² between x = ${a} and x = ${a + h}?`,
          correct: num(answer),
          wrong: [num(a + h), num(2 * a), num(a * h)],
          explanation: `Average gradient = ((a + h)² − a²)/h = 2a + h = ${2 * a} + ${h} = ${answer}.`,
        }
      },
    ],
    'Trigonometry & Geometry': [
      () => ({
        prompt: 'Simplify: 1 − sin²θ',
        correct: 'cos²θ',
        wrong: ['−cos²θ', 'tan²θ', '1 + cos²θ'],
        explanation: 'From sin²θ + cos²θ = 1, we get 1 − sin²θ = cos²θ.',
      }),
      (v) => ({
        prompt: [
          'Solve for θ in [0°, 360°]: sin θ = 1/2',
          'Solve for θ in [0°, 360°]: cos θ = 1/2',
          'Solve for θ in [0°, 360°]: tan θ = √3',
          'Solve for θ in [0°, 360°]: cos θ = 0',
          'Solve for θ in [0°, 360°]: tan θ = 1',
        ][v - 1]!,
        correct: ['30°, 150°', '60°, 300°', '60°, 240°', '90°, 270°', '45°, 225°'][v - 1]!,
        wrong: [
          ['30°, 330°', '60°, 120°', '150° only'],
          ['60°, 120°', '30°, 330°', '300° only'],
          ['60°, 300°', '30°, 210°', '240° only'],
          ['0°, 180°', '90° only', '180°, 360°'],
          ['45°, 135°', '45°, 315°', '225° only'],
        ][v - 1]!,
        explanation: 'Find the reference angle, then use the CAST diagram to place solutions in the correct quadrants within 0° to 360°.',
      }),
      (v) => {
        const table = [
          { prompt: 'If sin θ = 3/5 and θ is acute, what is sin 2θ?', correct: '24/25', wrong: ['12/25', '7/25', '24/7'], explanation: 'sin 2θ = 2 sin θ cos θ = 2(3/5)(4/5) = 24/25.' },
          { prompt: 'If sin θ = 3/5 and θ is acute, what is cos 2θ?', correct: '7/25', wrong: ['24/25', '−7/25', '18/25'], explanation: 'cos 2θ = 1 − 2sin²θ = 1 − 2(9/25) = 7/25.' },
          { prompt: 'If cos θ = 4/5 and θ is acute, what is sin 2θ?', correct: '24/25', wrong: ['8/25', '7/25', '12/25'], explanation: 'sin θ = 3/5, so sin 2θ = 2(3/5)(4/5) = 24/25.' },
          { prompt: 'If cos θ = 4/5 and θ is acute, what is cos 2θ?', correct: '7/25', wrong: ['−7/25', '24/25', '16/25'], explanation: 'cos 2θ = 2cos²θ − 1 = 2(16/25) − 1 = 7/25.' },
        ]
        return table[v - 1]!
      },
      (v) => ({
        prompt: [
          'Simplify: sin θ ÷ cos θ',
          'Simplify: sin²θ ÷ cos²θ',
          'Simplify: sin(180° − θ)',
          'Simplify: cos(180° − θ)',
          'Simplify: tan θ · cos θ',
        ][v - 1]!,
        correct: ['tan θ', 'tan²θ', 'sin θ', '−cos θ', 'sin θ'][v - 1]!,
        wrong: [
          ['cos θ', '1/tan θ', 'sin²θ'],
          ['tan θ', 'sin²θ', 'cos²θ'],
          ['−sin θ', 'cos θ', '−cos θ'],
          ['cos θ', 'sin θ', '−sin θ'],
          ['cos θ', 'tan θ', '1'],
        ][v - 1]!,
        explanation: 'Use the quotient and reduction identities. For example tan θ = sin θ / cos θ, and sin(180° − θ) = sin θ.',
      }),
    ],
    'Finance, Data & Probability': [
      (v) => {
        const p = [1000, 2000, 4000, 5000, 10000][v - 1]!, a = p * 1.331
        return {
          prompt: `R${p} is invested at 10% per year compound interest for 3 years. What is the amount after 3 years?`,
          correct: `R${num(a)}`,
          wrong: [`R${num(p * 1.3)}`, `R${num(p * 1.21)}`, `R${num(p * 1.331 + 100)}`],
          explanation: `A = P(1 + i)ⁿ = ${p}(1.10)³ = R${num(a)}.`,
        }
      },
      (v) => {
        const p = [10000, 20000, 40000, 50000, 100000][v - 1]!
        return {
          prompt: `A machine costing R${p} depreciates at 10% per year on the reducing-balance method. What is its value after 2 years?`,
          correct: `R${num(p * 0.81)}`,
          wrong: [`R${num(p * 0.8)}`, `R${num(p * 0.9)}`, `R${num(p * 0.79)}`],
          explanation: `A = P(1 − i)ⁿ = ${p}(0.9)² = R${num(p * 0.81)}.`,
        }
      },
      (v) => {
        const x = 1000 * v, fv = x * 2.1
        return {
          prompt: `R${x} is paid into an account at the end of each year for 2 years. Interest is 10% per year compounded annually. What is the future value of the annuity?`,
          correct: `R${num(fv)}`,
          wrong: [`R${num(2 * x)}`, `R${num(2.2 * x)}`, `R${num(1.1 * x)}`],
          explanation: `F = x[((1 + i)ⁿ − 1)/i] = ${x}[(1.1² − 1)/0.1] = ${x}(2.1) = R${num(fv)}.`,
        }
      },
      (v) => {
        const pairs = [
          { a: 0.5, b: 0.4, correct: '0.2', wrong: ['0.9', '0.1', '0.45'] },
          { a: 0.4, b: 0.5, correct: '0.2', wrong: ['0.9', '0.1', '0.35'] },
          { a: 0.6, b: 0.5, correct: '0.3', wrong: ['1.1', '0.1', '0.55'] },
          { a: 0.3, b: 0.6, correct: '0.18', wrong: ['0.9', '0.3', '0.36'] },
          { a: 0.8, b: 0.25, correct: '0.2', wrong: ['1.05', '0.55', '0.6'] },
        ][v - 1]!
        return {
          prompt: `Events A and B are independent with P(A) = ${pairs.a} and P(B) = ${pairs.b}. What is P(A and B)?`,
          correct: pairs.correct,
          wrong: pairs.wrong,
          explanation: `For independent events, P(A and B) = P(A) × P(B) = ${pairs.a} × ${pairs.b} = ${pairs.correct}.`,
        }
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Physics templates
// ---------------------------------------------------------------------------

const physics: Record<Grade, Record<string, Template[]>> = {
  10: {
    Mechanics: [
      (v) => {
        const u = v + 1, a = 2 * v, t = 3, answer = u + a * t
        return {
          prompt: `A car starts at ${u} m·s⁻¹ and accelerates uniformly at ${a} m·s⁻² for ${t} s. What is its final velocity?`,
          correct: `${answer} m·s⁻¹`,
          wrong: [`${u + a + t} m·s⁻¹`, `${u + a} m·s⁻¹`, `${u * a * t} m·s⁻¹`],
          explanation: `Use v = u + at = ${u} + (${a})(${t}) = ${answer} m·s⁻¹.`,
        }
      },
      (v) => {
        const a = 2 * v, t = 2, s = 0.5 * a * t * t
        return {
          prompt: `An object starts from rest and accelerates at ${a} m·s⁻² for ${t} s. How far does it travel?`,
          correct: `${s} m`,
          wrong: [`${2 * v} m`, `${8 * v} m`, `${v} m`],
          explanation: `s = ut + ½at² = 0 + ½(${a})(${t})² = ${s} m.`,
        }
      },
      (v) => {
        const m = 2 * v, a = v + 1, f = m * a
        return {
          prompt: `What net force is needed to accelerate a ${m} kg object at ${a} m·s⁻²?`,
          correct: `${f} N`,
          wrong: [`${m + a} N`, `${m * a + 2} N`, `${v * (v + 1)} N`],
          explanation: `F_net = ma = (${m})(${a}) = ${f} N.`,
        }
      },
      (v) => {
        const m = [2, 4, 5, 8, 10][v - 1]!, w = m * 9.8
        return {
          prompt: `What is the weight of a ${m} kg object on Earth? Use g = 9.8 m·s⁻².`,
          correct: `${num(w)} N`,
          wrong: [`${num(w / 2)} N`, `${m * 10} N`, `${m} N`],
          explanation: `W = mg = (${m})(9.8) = ${num(w)} N.`,
        }
      },
    ],
    'Waves & Light': [
      (v) => {
        const f = [20, 50, 100, 250, 400][v - 1]!, lambda = [3, 4, 2, 5, 1.5][v - 1]!, speed = f * lambda
        return {
          prompt: `A wave has a frequency of ${f} Hz and a wavelength of ${lambda} m. What is its speed?`,
          correct: `${num(speed)} m·s⁻¹`,
          wrong: [`${num(f + lambda)} m·s⁻¹`, `${num(f / lambda)} m·s⁻¹`, `${num(2 * speed)} m·s⁻¹`],
          explanation: `v = fλ = (${f})(${lambda}) = ${num(speed)} m·s⁻¹.`,
        }
      },
      (v) => {
        const f = [2, 4, 5, 10, 20][v - 1]!, t = 1 / f
        return {
          prompt: `What is the period of a wave with a frequency of ${f} Hz?`,
          correct: `${num(t)} s`,
          wrong: [`${f} s`, `${num(t + 0.1)} s`, `${num(1 / (2 * f))} s`],
          explanation: `T = 1/f = 1/${f} = ${num(t)} s.`,
        }
      },
      (v) => {
        const t = [2, 4, 1, 6, 3][v - 1]!, d = (340 * t) / 2
        return {
          prompt: `A sound pulse is sent towards a cliff and its echo returns after ${t} s. The speed of sound is 340 m·s⁻¹. How far is the cliff?`,
          correct: `${d} m`,
          wrong: [`${340 * t} m`, `${340 / t} m`, `${340 * t * 2} m`],
          explanation: `The sound travels to the cliff and back: d = vt/2 = (340)(${t})/2 = ${d} m.`,
        }
      },
      (v) => {
        const t = [0.02, 0.04, 0.05, 0.1, 0.5][v - 1]!, f = 1 / t
        return {
          prompt: `A wave has a period of ${t} s. What is its frequency?`,
          correct: `${num(f)} Hz`,
          wrong: [`${num(t)} Hz`, `${num(f / 2)} Hz`, `${num(2 * f)} Hz`],
          explanation: `f = 1/T = 1/${t} = ${num(f)} Hz.`,
        }
      },
    ],
    'Electricity & Magnetism': [
      (v) => {
        const i = [0.5, 1, 1.5, 2, 2.5][v - 1]!, r = [4, 6, 8, 10, 12][v - 1]!, volt = i * r
        return {
          prompt: `A current of ${i} A flows through a resistor of ${r} Ω. What is the potential difference across it?`,
          correct: `${num(volt)} V`,
          wrong: [`${num(i + r)} V`, `${num(r / i)} V`, `${num(volt + 2)} V`],
          explanation: `V = IR = (${i})(${r}) = ${num(volt)} V.`,
        }
      },
      (v) => {
        const volt = [12, 24, 6, 9, 15][v - 1]!, i = [2, 4, 3, 2, 4][v - 1]!, p = volt * i
        return {
          prompt: `A device operates at ${volt} V and draws a current of ${i} A. What is its power?`,
          correct: `${p} W`,
          wrong: [`${volt + i} W`, `${num(volt / i)} W`, `${p / 2} W`],
          explanation: `P = VI = (${volt})(${i}) = ${p} W.`,
        }
      },
      (v) => {
        const pairs = [[2, 3], [4, 6], [5, 10], [8, 12], [15, 25]][v - 1]!
        const r1 = pairs[0]!, r2 = pairs[1]!, total = r1 + r2
        return {
          prompt: `Two resistors of ${r1} Ω and ${r2} Ω are connected in series. What is the total resistance?`,
          correct: `${total} Ω`,
          wrong: [`${num((r1 * r2) / total)} Ω`, `${r1 * r2} Ω`, `${total + 2} Ω`],
          explanation: `In series, R_total = R₁ + R₂ = ${r1} + ${r2} = ${total} Ω.`,
        }
      },
      (v) => {
        const i = [2, 3, 4, 5, 6][v - 1]!, t = [5, 10, 4, 6, 3][v - 1]!, q = i * t
        return {
          prompt: `A current of ${i} A flows for ${t} s. How much charge passes a point in the circuit?`,
          correct: `${q} C`,
          wrong: [`${i + t} C`, `${num(i / t)} C`, `${2 * q} C`],
          explanation: `Q = It = (${i})(${t}) = ${q} C.`,
        }
      },
    ],
    'Energy & Change': [
      (v) => {
        const m = [2, 4, 1, 2, 5][v - 1]!, vel = [4, 6, 10, 8, 2][v - 1]!, ek = 0.5 * m * vel * vel
        return {
          prompt: `What is the kinetic energy of a ${m} kg object moving at ${vel} m·s⁻¹?`,
          correct: `${ek} J`,
          wrong: [`${m * vel * vel} J`, `${m * vel} J`, `${ek / 2} J`],
          explanation: `E_k = ½mv² = ½(${m})(${vel})² = ${ek} J.`,
        }
      },
      (v) => {
        const m = [1, 2, 3, 4, 5][v - 1]!, h = [10, 5, 4, 2, 6][v - 1]!, ep = m * 9.8 * h
        return {
          prompt: `What is the gravitational potential energy of a ${m} kg object lifted ${h} m above the ground? Use g = 9.8 m·s⁻².`,
          correct: `${num(ep)} J`,
          wrong: [`${m * h} J`, `${num(ep * 2)} J`, `${num(m * 9.8 + h)} J`],
          explanation: `E_p = mgh = (${m})(9.8)(${h}) = ${num(ep)} J.`,
        }
      },
      (v) => {
        const rows = [
          { useful: 30, total: 100 }, { useful: 54, total: 180 }, { useful: 80, total: 200 },
          { useful: 90, total: 300 }, { useful: 150, total: 500 },
        ]
        const row = rows[v - 1]!, efficiency = (row.useful / row.total) * 100
        return {
          prompt: `A machine receives ${row.total} J of energy and delivers ${row.useful} J of useful energy. What is its efficiency?`,
          correct: `${num(efficiency)}%`,
          wrong: [`${num((row.total / row.useful) * 100)}%`, `${num(efficiency / 2)}%`, `${num(100 - efficiency)}%`],
          explanation: `Efficiency = (useful output / total input) × 100 = ${row.useful}/${row.total} × 100 = ${num(efficiency)}%.`,
        }
      },
      (v) => {
        const work = [200, 450, 600, 750, 1000][v - 1]!, t = [4, 5, 3, 5, 8][v - 1]!, p = work / t
        return {
          prompt: `A motor does ${work} J of work in ${t} s. What is its power output?`,
          correct: `${num(p)} W`,
          wrong: [`${work * t} W`, `${num(p / 2)} W`, `${work - t} W`],
          explanation: `P = W/t = ${work}/${t} = ${num(p)} W.`,
        }
      },
    ],
  },
  11: {
    Mechanics: [
      (v) => {
        const mass = 2 * v, vel = 3 * v, p = mass * vel
        return {
          prompt: `What is the momentum of a ${mass} kg trolley moving at ${vel} m·s⁻¹?`,
          correct: `${p} kg·m·s⁻¹`,
          wrong: [`${mass + vel} kg·m·s⁻¹`, `${6 * v} kg·m·s⁻¹`, `${3 * v * v} kg·m·s⁻¹`],
          explanation: `p = mv = (${mass})(${vel}) = ${p} kg·m·s⁻¹.`,
        }
      },
      (v) => {
        const momentum = 12 * v, time = 3, force = momentum / time
        return {
          prompt: `A net force acts for ${time} s and changes an object's momentum by ${momentum} kg·m·s⁻¹. What is the magnitude of the net force?`,
          correct: `${force} N`,
          wrong: [`${momentum * time} N`, `${4} N`, `${3 * v} N`],
          explanation: `F_net = Δp/Δt = ${momentum}/${time} = ${force} N.`,
        }
      },
      (v) => {
        const applied = 40 + 4 * v, friction = 8, mass = 4, accel = (applied - friction) / mass
        return {
          prompt: `A ${mass} kg crate experiences a forward force of ${applied} N and a friction force of ${friction} N. What is its acceleration?`,
          correct: `${accel} m·s⁻²`,
          wrong: [`${accel + 2} m·s⁻²`, `${accel - 2} m·s⁻²`, `${applied / mass} m·s⁻²`],
          explanation: `F_net = ${applied} − ${friction} = ${applied - friction} N. a = F_net/m = ${applied - friction}/${mass} = ${accel} m·s⁻².`,
        }
      },
      (v) => {
        const force = 5 * v, dist = 4, work = force * dist
        return {
          prompt: `A force of ${force} N pulls a crate ${dist} m across a frictionless floor in the direction of motion. How much work is done?`,
          correct: `${work} J`,
          wrong: [`${force + dist} J`, `${force} J`, `${4 * work} J`],
          explanation: `W = FΔx cos θ = (${force})(${dist})(1) = ${work} J.`,
        }
      },
    ],
    'Waves & Light': [
      (v) => {
        const rows = [
          { i: 0.8, r: 0.4 }, { i: 0.9, r: 0.3 }, { i: 0.6, r: 0.4 }, { i: 0.8, r: 0.5 }, { i: 0.5, r: 0.25 },
        ]
        const row = rows[v - 1]!, n = row.i / row.r
        return {
          prompt: `Light passes from air into a medium. sin i = ${row.i} and sin r = ${row.r}. What is the refractive index of the medium?`,
          correct: num(n),
          wrong: [num(row.r / row.i), num(row.i + row.r), num(row.i - row.r)],
          explanation: `n = sin i / sin r = ${row.i}/${row.r} = ${num(n)}.`,
        }
      },
      (v) => {
        const rows = [
          { f: 10, object: 20, image: 20 }, { f: 10, object: 15, image: 30 }, { f: 10, object: 30, image: 15 },
          { f: 20, object: 30, image: 60 }, { f: 12, object: 24, image: 24 },
        ]
        const row = rows[v - 1]!
        return {
          prompt: `A converging lens has a focal length of ${row.f} cm. An object is placed ${row.object} cm from the lens. Where is the image formed?`,
          correct: `${row.image} cm from the lens`,
          wrong: [`${row.object - row.f} cm from the lens`, `${row.object + row.f} cm from the lens`, `${num((row.f * row.object) / (row.object + row.f))} cm from the lens`],
          explanation: `Use 1/f = 1/d_o + 1/d_i. Solving gives d_i = ${row.image} cm.`,
        }
      },
      (v) => {
        const f = [110, 220, 330, 440, 550][v - 1]!, speed = 330, lambda = speed / f
        return {
          prompt: `A sound wave of frequency ${f} Hz travels at 330 m·s⁻¹. What is its wavelength?`,
          correct: `${num(lambda)} m`,
          wrong: [`${num(f / speed)} m`, `${speed * f} m`, `${num((2 * speed) / f)} m`],
          explanation: `λ = v/f = 330/${f} = ${num(lambda)} m.`,
        }
      },
      (v) => {
        const cycles = [20, 30, 40, 50, 60][v - 1]!, time = 2, f = cycles / time
        return {
          prompt: `A wave completes ${cycles} full oscillations in ${time} s. What is its frequency?`,
          correct: `${f} Hz`,
          wrong: [`${cycles * time} Hz`, `${num(time / cycles)} Hz`, `${cycles + time} Hz`],
          explanation: `f = number of waves / time = ${cycles}/${time} = ${f} Hz.`,
        }
      },
    ],
    'Electricity & Magnetism': [
      (v) => {
        const rows = [[6, 3, 2], [12, 4, 3], [10, 15, 6], [20, 5, 4], [6, 12, 4]] as const
        const [r1, r2, total] = rows[v - 1]!
        return {
          prompt: `Resistors of ${r1} Ω and ${r2} Ω are connected in parallel. What is the equivalent resistance?`,
          correct: `${total} Ω`,
          wrong: [`${r1 + r2} Ω`, `${r1 * r2} Ω`, `${Math.min(r1, r2)} Ω`],
          explanation: `1/R = 1/${r1} + 1/${r2}; R = (${r1} × ${r2})/(${r1} + ${r2}) = ${total} Ω.`,
        }
      },
      (v) => {
        const emf = 12, r = 0.5, current = [2, 4, 1, 3, 5][v - 1]!, terminal = emf - current * r
        return {
          prompt: `A battery has an emf of 12 V and internal resistance 0.5 Ω. What is its terminal potential difference when it supplies a current of ${current} A?`,
          correct: `${num(terminal)} V`,
          wrong: [`${num(emf + current * r)} V`, `${num(current * r)} V`, `${emf - current} V`],
          explanation: `V_terminal = emf − Ir = 12 − (${current})(0.5) = ${num(terminal)} V.`,
        }
      },
      (v) => {
        const kw = [1, 2, 1.5, 0.5, 2.5][v - 1]!, hours = [2, 3, 2, 4, 2][v - 1]!, tariff = [2, 3, 3, 2.5, 2][v - 1]!, cost = kw * hours * tariff
        return {
          prompt: `A ${kw} kW heater runs for ${hours} hours. Electricity costs R${tariff} per kWh. What is the cost?`,
          correct: `R${num(cost)}`,
          wrong: [`R${num(kw + hours * tariff)}`, `R${num(kw * hours)}`, `R${num(cost / 2)}`],
          explanation: `Energy = ${kw} kW × ${hours} h = ${num(kw * hours)} kWh. Cost = ${num(kw * hours)} × R${tariff} = R${num(cost)}.`,
        }
      },
      (v) => {
        const current = [2, 3, 1, 4, 2.5][v - 1]!, r = [5, 4, 10, 2, 8][v - 1]!, p = current * current * r
        return {
          prompt: `A current of ${current} A flows through a ${r} Ω resistor. How much power is dissipated?`,
          correct: `${p} W`,
          wrong: [`${current * r} W`, `${current * 2 * r} W`, `${current * current + r} W`],
          explanation: `P = I²R = (${current})²(${r}) = ${p} W.`,
        }
      },
    ],
    'Energy & Change': [
      (v) => {
        const rows = [
          { m: 1, dt: 10 }, { m: 2, dt: 15 }, { m: 0.5, dt: 20 }, { m: 3, dt: 5 }, { m: 1.5, dt: 8 },
        ]
        const row = rows[v - 1]!, q = row.m * 4200 * row.dt
        return {
          prompt: `How much heat energy is needed to raise the temperature of ${row.m} kg of water by ${row.dt} °C? Use c = 4200 J·kg⁻¹·°C⁻¹.`,
          correct: `${num(q)} J`,
          wrong: [`${num(q / 2)} J`, `${num(row.m * 4200)} J`, `${num(4200 * row.dt)} J`],
          explanation: `Q = mcΔT = (${row.m})(4200)(${row.dt}) = ${num(q)} J.`,
        }
      },
      (v) => {
        const rows = [
          { f: 20, d: 5 }, { f: 30, d: 4 }, { f: 50, d: 2 }, { f: 15, d: 6 }, { f: 40, d: 3 },
        ]
        const row = rows[v - 1]!, work = row.f * row.d
        return {
          prompt: `A force of ${row.f} N moves a box ${row.d} m in the direction of the force. How much work is done?`,
          correct: `${work} J`,
          wrong: [`${num(row.f / row.d)} J`, `${row.f + row.d} J`, `${2 * work} J`],
          explanation: `W = FΔx cos 0° = (${row.f})(${row.d}) = ${work} J.`,
        }
      },
      (v) => {
        const rows = [{ m: 2, h: 5 }, { m: 3, h: 8 }, { m: 4, h: 10 }, { m: 5, h: 12 }, { m: 1, h: 3 }]
        const row = rows[v - 1]!, ek = row.m * 9.8 * row.h
        return {
          prompt: `A frictionless roller-coaster car of mass ${row.m} kg starts from rest ${row.h} m above the ground. What is its kinetic energy at ground level? Use g = 9.8 m·s⁻².`,
          correct: `${num(ek)} J`,
          wrong: [`${num(ek / 2)} J`, `${num(2 * ek)} J`, `${row.m * row.h} J`],
          explanation: `Mechanical energy is conserved: E_k at the bottom equals the initial E_p = mgh = (${row.m})(9.8)(${row.h}) = ${num(ek)} J.`,
        }
      },
      (v) => {
        const rows = [
          { e: 600, t: 5 }, { e: 1200, t: 10 }, { e: 900, t: 6 }, { e: 1500, t: 5 }, { e: 3000, t: 12 },
        ]
        const row = rows[v - 1]!, p = row.e / row.t
        return {
          prompt: `An appliance transfers ${row.e} J of energy in ${row.t} s. What is its power?`,
          correct: `${num(p)} W`,
          wrong: [`${row.e * row.t} W`, `${num(p / 2)} W`, `${num(row.t / row.e)} W`],
          explanation: `P = E/t = ${row.e}/${row.t} = ${num(p)} W.`,
        }
      },
    ],
  },
  12: {
    Mechanics: [
      (v) => {
        const u = 9.8 * v, h = (u * u) / (2 * 9.8)
        return {
          prompt: `A ball is thrown vertically upwards at ${num(u)} m·s⁻¹. Ignoring air resistance, what maximum height does it reach? Use g = 9.8 m·s⁻².`,
          correct: `${num(h)} m`,
          wrong: [`${num(2 * h)} m`, `${num(h / 2)} m`, `${num(u)} m`],
          explanation: `At the top v = 0. Using v² = u² + 2as: 0 = (${num(u)})² − 2(9.8)s, so s = ${num(h)} m.`,
        }
      },
      (v) => {
        const u1 = 3 * v, finalV = v
        return {
          prompt: `A 2 kg trolley moving at ${u1} m·s⁻¹ collides and locks with a stationary 4 kg trolley. What is their common velocity after the collision?`,
          correct: `${finalV} m·s⁻¹`,
          wrong: [`${3 * v} m·s⁻¹`, `${2 * v} m·s⁻¹`, `${num(v / 2)} m·s⁻¹`],
          explanation: `Conserve momentum: (2)(${u1}) + (4)(0) = (2 + 4)v, so v = ${finalV} m·s⁻¹.`,
        }
      },
      (v) => {
        const mass = 2, accel = 3 * v, force = mass * accel
        return {
          prompt: `A net force acts on a ${mass} kg object and gives it an acceleration of ${accel} m·s⁻². What is the net force?`,
          correct: `${force} N`,
          wrong: [`${mass + accel} N`, `${force / 2} N`, `${accel - mass} N`],
          explanation: `F_net = ma = (${mass})(${accel}) = ${force} N.`,
        }
      },
      (v) => {
        const mass = 2 * v, height = 5, energy = mass * 10 * height
        return {
          prompt: `A ${mass} kg object is released from rest ${height} m above the ground. Use g = 10 m·s⁻². What is its kinetic energy just before it hits the ground?`,
          correct: `${energy} J`,
          wrong: [`${10 * v} J`, `${energy / 2} J`, `${energy * 2} J`],
          explanation: `E_k at the bottom equals the lost gravitational potential energy: mgh = (${mass})(10)(${height}) = ${energy} J.`,
        }
      },
    ],
    'Waves & Light': [
      (v) => {
        const f = [5.0e14, 6.0e14, 4.0e14, 7.5e14, 3.0e14][v - 1]!, energy = 6.63e-34 * f
        return {
          prompt: `What is the energy of a photon with frequency ${sci(f, 2)} Hz? Use h = 6.63 × 10⁻³⁴ J·s.`,
          correct: `${sci(energy)} J`,
          wrong: [`${sci(energy * 2)} J`, `${sci(energy / 2)} J`, `${sci(energy * 0.75)} J`],
          explanation: `E = hf = (6.63 × 10⁻³⁴)(${sci(f, 2)}) = ${sci(energy)} J.`,
        }
      },
      (v) => {
        const rows = [
          { w: 2.0, e: 3.5 }, { w: 1.8, e: 3.0 }, { w: 2.5, e: 4.5 }, { w: 3.0, e: 4.4 }, { w: 1.5, e: 4.0 },
        ]
        const row = rows[v - 1]!, maxKe = row.e - row.w
        return {
          prompt: `A metal has a work function of ${row.w} eV. Light with photon energy ${row.e} eV shines on it. What is the maximum kinetic energy of the emitted photoelectrons?`,
          correct: `${num(maxKe)} eV`,
          wrong: [`${num(row.e + row.w)} eV`, `${num(row.w)} eV`, `${num(row.e)} eV`],
          explanation: `E_k(max) = hf − W₀ = ${row.e} − ${row.w} = ${num(maxKe)} eV.`,
        }
      },
      (v) => {
        const f0 = [5.0e14, 4.0e14, 6.0e14, 7.5e14, 3.0e14][v - 1]!, w = 6.63e-34 * f0
        return {
          prompt: `The work function of a metal is ${sci(w)} J. What is its threshold frequency? Use h = 6.63 × 10⁻³⁴ J·s.`,
          correct: `${sci(f0, 2)} Hz`,
          wrong: [`${sci(f0 * 2, 2)} Hz`, `${sci(f0 / 2, 2)} Hz`, `${sci(f0 * 1.5, 2)} Hz`],
          explanation: `f₀ = W₀/h = ${sci(w)} / (6.63 × 10⁻³⁴) = ${sci(f0, 2)} Hz.`,
        }
      },
      (v) => {
        const lambdaNm = [600, 500, 750, 400, 300][v - 1]!, lambda = lambdaNm * 1e-9, f = 3e8 / lambda
        return {
          prompt: `What is the frequency of light with a wavelength of ${lambdaNm} nm in a vacuum? Use c = 3.0 × 10⁸ m·s⁻¹.`,
          correct: `${sci(f, 2)} Hz`,
          wrong: [`${sci(f * 2, 2)} Hz`, `${sci(f / 2, 2)} Hz`, `${sci(f * 1.5, 2)} Hz`],
          explanation: `c = fλ, so f = c/λ = (3.0 × 10⁸)/(${lambdaNm} × 10⁻⁹) = ${sci(f, 2)} Hz.`,
        }
      },
    ],
    'Electricity & Magnetism': [
      (v) => {
        const rows = [
          { vmax: 340, vrms: 240.4 }, { vmax: 240, vrms: 169.7 }, { vmax: 170, vrms: 120.2 },
          { vmax: 100, vrms: 70.7 }, { vmax: 400, vrms: 282.8 },
        ]
        const row = rows[v - 1]!
        return {
          prompt: `An alternating voltage has a maximum value of ${row.vmax} V. What is its root-mean-square value?`,
          correct: `${row.vrms} V`,
          wrong: [`${row.vmax / 2} V`, `${num(row.vmax * Math.SQRT2)} V`, `${row.vmax} V`],
          explanation: `V_rms = V_max/√2 = ${row.vmax}/1.414 ≈ ${row.vrms} V.`,
        }
      },
      (v) => {
        const rows = [{ vrms: 230, irms: 2 }, { vrms: 120, irms: 5 }, { vrms: 240, irms: 1.5 }, { vrms: 110, irms: 4 }, { vrms: 220, irms: 3 }]
        const row = rows[v - 1]!, p = row.vrms * row.irms
        return {
          prompt: `A resistive AC circuit has V_rms = ${row.vrms} V and I_rms = ${row.irms} A. What is the average power dissipated?`,
          correct: `${num(p)} W`,
          wrong: [`${num(p / 2)} W`, `${num(p * 2)} W`, `${num(row.vrms + row.irms)} W`],
          explanation: `For a resistive load, P_ave = V_rms I_rms = (${row.vrms})(${row.irms}) = ${num(p)} W.`,
        }
      },
      (v) => {
        const rows = [
          { np: 200, ratio: 2, ns: 400 }, { np: 400, ratio: 0.5, ns: 200 }, { np: 100, ratio: 5, ns: 500 },
          { np: 500, ratio: 0.2, ns: 100 }, { np: 250, ratio: 4, ns: 1000 },
        ]
        const row = rows[v - 1]!
        return {
          prompt: `An ideal transformer has ${row.np} turns in its primary coil and a turns ratio N_s/N_p of ${row.ratio}. How many turns are in the secondary coil?`,
          correct: `${row.ns} turns`,
          wrong: [`${row.np + row.ratio} turns`, `${num(row.np / row.ratio)} turns`, `${row.ns * 2} turns`],
          explanation: `N_s/N_p = V_s/V_p, so N_s = ${row.ratio} × ${row.np} = ${row.ns} turns.`,
        }
      },
      (v) => {
        const rows = [{ v: 12, r: 4 }, { v: 24, r: 6 }, { v: 6, r: 2 }, { v: 20, r: 5 }, { v: 10, r: 10 }]
        const row = rows[v - 1]!, p = (row.v * row.v) / row.r
        return {
          prompt: `A resistor of ${row.r} Ω is connected across a ${row.v} V DC supply. What power does it dissipate?`,
          correct: `${num(p)} W`,
          wrong: [`${num(row.v / row.r)} W`, `${num(p / 2)} W`, `${num(row.v * row.r)} W`],
          explanation: `P = V²/R = (${row.v})²/${row.r} = ${num(p)} W.`,
        }
      },
    ],
    'Energy & Change': [
      (v) => {
        const rows = [{ f: 10, d: 4 }, { f: 20, d: 5 }, { f: 15, d: 2 }, { f: 30, d: 6 }, { f: 25, d: 8 }]
        const row = rows[v - 1]!, work = row.f * row.d
        return {
          prompt: `A resultant force of ${row.f} N acts on a moving object over ${row.d} m in the direction of motion. By how much does the object's kinetic energy increase?`,
          correct: `${work} J`,
          wrong: [`${num(row.f / row.d)} J`, `${row.f + row.d} J`, `${2 * work} J`],
          explanation: `By the work–energy theorem, ΔE_k = W_net = FΔx = (${row.f})(${row.d}) = ${work} J.`,
        }
      },
      (v) => {
        const rows = [
          { m: 20, h: 6, t: 5 }, { m: 50, h: 4, t: 4 }, { m: 10, h: 10, t: 2 }, { m: 40, h: 5, t: 10 }, { m: 25, h: 8, t: 4 },
        ]
        const row = rows[v - 1]!, power = (row.m * 9.8 * row.h) / row.t
        return {
          prompt: `A motor lifts a ${row.m} kg load through a height of ${row.h} m in ${row.t} s at constant speed. What is the useful power output? Use g = 9.8 m·s⁻².`,
          correct: `${num(power)} W`,
          wrong: [`${num(power * 2)} W`, `${num(power / 2)} W`, `${num(row.m * row.h)} W`],
          explanation: `Work done = mgh = (${row.m})(9.8)(${row.h}). Power = W/t = ${num(power)} W.`,
        }
      },
      (v) => {
        const rows = [{ m: 2, dt: 10 }, { m: 3, dt: 20 }, { m: 1.5, dt: 30 }, { m: 4, dt: 5 }, { m: 0.5, dt: 80 }]
        const row = rows[v - 1]!, q = row.m * 2000 * row.dt
        return {
          prompt: `How much heat is needed to warm ${row.m} kg of oil by ${row.dt} °C? The specific heat capacity of the oil is 2000 J·kg⁻¹·°C⁻¹.`,
          correct: `${num(q)} J`,
          wrong: [`${num(q / 2)} J`, `${num(row.m * 2000)} J`, `${num(q * 2)} J`],
          explanation: `Q = mcΔT = (${row.m})(2000)(${row.dt}) = ${num(q)} J.`,
        }
      },
      (v) => {
        const rows = [
          { input: 500, useful: 150 }, { input: 800, useful: 200 }, { input: 1200, useful: 300 },
          { input: 1500, useful: 600 }, { input: 2000, useful: 700 },
        ]
        const row = rows[v - 1]!, eff = (row.useful / row.input) * 100
        return {
          prompt: `A power station produces ${row.useful} MJ of useful electrical energy from ${row.input} MJ of input energy. What is its efficiency?`,
          correct: `${num(eff)}%`,
          wrong: [`${num((row.input / row.useful) * 100)}%`, `${num(100 - eff)}%`, `${num(eff / 2)}%`],
          explanation: `Efficiency = useful output / total input × 100 = ${row.useful}/${row.input} × 100 = ${num(eff)}%.`,
        }
      },
    ],
  },
}

// ---------------------------------------------------------------------------
// Life Sciences: fact pairs produce two complementary question forms each.
// ---------------------------------------------------------------------------

const lifeSciencesFacts: Record<Grade, Record<string, [string, string][]>> = {
  10: {
    'Cells & Molecular Life': [
      ['Cell membrane', 'selectively permeable boundary that controls the movement of substances into and out of the cell'],
      ['Mitochondrion', 'organelle where aerobic cellular respiration releases energy in the form of ATP'],
      ['Chloroplast', 'plant organelle containing chlorophyll where photosynthesis takes place'],
      ['Nucleus', 'control centre of the cell that contains the genetic material DNA'],
      ['Osmosis', 'movement of water across a selectively permeable membrane from higher to lower water potential'],
      ['Mitosis', 'cell division that produces two genetically identical daughter cells for growth and repair'],
      ['Enzyme', 'biological catalyst that speeds up a reaction by lowering its activation energy'],
      ['Vacuole', 'fluid-filled sac that stores water, salts and waste and is large in plant cells'],
    ],
    'Human Systems & Homeostasis': [
      ['Alveoli', 'tiny air sacs in the lungs where gas exchange takes place between air and blood'],
      ['Villi', 'finger-like projections of the small intestine that increase the surface area for absorption'],
      ['Haemoglobin', 'red blood cell protein that binds oxygen and transports it around the body'],
      ['Homeostasis', 'maintenance of a constant internal environment within narrow limits'],
      ['Insulin', 'pancreatic hormone that lowers blood glucose by promoting glucose uptake by cells'],
      ['Peristalsis', 'wave-like muscular contractions that move food along the alimentary canal'],
      ['Nephron', 'functional unit of the kidney that filters blood and forms urine'],
      ['Arteries', 'thick-walled blood vessels that carry blood away from the heart under high pressure'],
    ],
    'Genetics & Reproduction': [
      ['Gene', 'segment of DNA that codes for a protein or a trait'],
      ['Allele', 'different version of the same gene'],
      ['Meiosis', 'cell division that produces four haploid gametes with genetic variation'],
      ['Dominant allele', 'allele that is expressed in the phenotype even when only one copy is present'],
      ['Homozygous', 'condition of having two identical alleles for a particular gene'],
      ['Genotype', 'genetic makeup of an organism for a particular trait'],
      ['Phenotype', 'observable characteristics resulting from the genotype and the environment'],
      ['Punnett square', 'diagram used to predict the possible genotypes of offspring from two parents'],
    ],
    'Ecology & Evolution': [
      ['Biosphere', 'zone of Earth where life exists, including land, water and the atmosphere'],
      ['Population', 'group of individuals of the same species living in the same area at the same time'],
      ['Producer', 'organism that makes its own food by photosynthesis and forms the base of a food chain'],
      ['Decomposer', 'organism that breaks down dead organic matter and recycles nutrients into the soil'],
      ['Carrying capacity', 'maximum population size that an environment can sustain over time'],
      ['Natural selection', 'process in which organisms better adapted to their environment survive and reproduce more successfully'],
      ['Biodiversity', 'variety of species, genes and ecosystems in a particular area'],
      ['Invasive species', 'non-native species that spreads rapidly and harms native ecosystems'],
    ],
  },
  11: {
    'Cells & Molecular Life': [
      ['Photosynthesis', 'process in which chloroplasts use light energy to convert carbon dioxide and water into glucose and oxygen'],
      ['Cellular respiration', 'breakdown of glucose to release energy as ATP, occurring in the cytoplasm and mitochondria'],
      ['ATP', 'energy-carrying molecule produced during cellular respiration'],
      ['Light-dependent phase', 'stage of photosynthesis that splits water, releases oxygen and produces ATP and NADPH'],
      ['Calvin cycle', 'light-independent stage of photosynthesis that uses carbon dioxide, ATP and NADPH to form glucose'],
      ['Lactic acid fermentation', 'anaerobic respiration in muscle cells that produces lactic acid and a small yield of ATP'],
      ['Turgor pressure', 'pressure of the cell contents against the cell wall that keeps plant cells firm'],
      ['Limiting factor', 'factor in shortest supply that restricts the rate of photosynthesis'],
    ],
    'Human Systems & Homeostasis': [
      ['Neuron', 'nerve cell that transmits electrical impulses around the body'],
      ['Synapse', 'junction between two neurons where a neurotransmitter carries the impulse across'],
      ['Reflex arc', 'rapid involuntary pathway from receptor to effector through the spinal cord'],
      ['Antidiuretic hormone (ADH)', 'hormone that increases water reabsorption in the kidney tubules'],
      ['Thermoregulation', 'control of body temperature through sweating, vasodilation and shivering'],
      ['Negative feedback', 'mechanism in which a response reverses the original change to restore balance'],
      ['Diaphragm', 'dome-shaped muscle that contracts and flattens to increase thoracic volume during inhalation'],
      ['Loop of Henle', 'section of the nephron that creates a salt gradient to concentrate urine'],
    ],
    'Genetics & Reproduction': [
      ['Crossing over', 'exchange of genetic material between homologous chromosomes during prophase I, increasing variation'],
      ['Independent assortment', 'random alignment of homologous pairs at metaphase I that produces different gamete combinations'],
      ['Mutation', 'change in the DNA base sequence that can create new alleles'],
      ['Sex-linked gene', 'gene located on a sex chromosome, usually the X chromosome'],
      ['Karyotype', 'picture of all the chromosomes in a cell arranged by size and shape'],
      ['Non-disjunction', 'failure of chromosomes to separate correctly during meiosis, causing an abnormal chromosome number'],
      ['Test cross', 'cross between an unknown dominant phenotype and a homozygous recessive individual to reveal the unknown genotype'],
      ['Amniocentesis', 'prenatal test that samples amniotic fluid to analyse fetal chromosomes'],
    ],
    'Ecology & Evolution': [
      ['Ecosystem', 'community of organisms interacting with one another and with their physical environment'],
      ['Energy pyramid', 'diagram showing energy transfer between trophic levels, with only about 10% passed to the next level'],
      ['Nitrogen fixation', 'conversion of atmospheric nitrogen into ammonia or nitrates by bacteria'],
      ['Competitive exclusion', 'principle that two species competing for the same limiting resource cannot coexist indefinitely'],
      ['Succession', 'gradual change in the species composition of an ecosystem over time'],
      ['Eutrophication', 'nutrient enrichment of water that causes algal blooms and low oxygen levels'],
      ['Homologous structures', 'body parts with a similar structure but different functions that indicate common ancestry'],
      ['Speciation', 'formation of a new species when populations become reproductively isolated'],
    ],
  },
  12: {
    'Cells & Molecular Life': [
      ['DNA replication', 'semi-conservative process that makes two identical DNA molecules before cell division'],
      ['Transcription', 'copying of a DNA template into mRNA in the nucleus'],
      ['Translation', 'decoding of mRNA into a polypeptide chain at the ribosome'],
      ['Codon', 'triplet of mRNA bases that codes for one amino acid'],
      ['DNA profile', 'pattern of bands from repeated DNA regions used in identification and paternity testing'],
      ['Stem cell', 'unspecialised cell that can divide and differentiate into specialised cell types'],
      ['Human Genome Project', 'international project that mapped the sequence of the human genome'],
      ['Gel electrophoresis', 'technique that separates DNA fragments by size using an electric field'],
    ],
    'Human Systems & Homeostasis': [
      ['Pituitary gland', 'master endocrine gland that secretes hormones controlling other endocrine glands'],
      ['Thyroxine', 'hormone secreted by the thyroid gland that regulates the basal metabolic rate'],
      ['Adrenaline', 'adrenal hormone that prepares the body for an emergency by raising heart rate and blood glucose'],
      ['Corpus luteum', 'structure formed from the follicle after ovulation that secretes progesterone'],
      ['Oestrogen', 'hormone that thickens the endometrium during the follicular phase of the menstrual cycle'],
      ['Prolactin', 'pituitary hormone that stimulates milk production in the mammary glands'],
      ['Osmoregulation', 'control of the water and salt balance of body fluids'],
      ['Acrosome', 'cap of enzymes on a sperm head that helps the sperm penetrate the ovum'],
    ],
    'Genetics & Reproduction': [
      ['Complete dominance', 'pattern of inheritance in which one allele completely masks the expression of the other'],
      ['Incomplete dominance', 'pattern of inheritance in which the heterozygote shows an intermediate phenotype'],
      ['Codominance', 'pattern of inheritance in which both alleles are fully expressed in the heterozygote, as in blood group AB'],
      ['Sex-linked inheritance', 'transmission of genes on sex chromosomes, producing different patterns in males and females'],
      ['Haemophilia', 'X-linked recessive disorder in which blood clotting is impaired'],
      ['Pedigree chart', 'family tree diagram used to trace the inheritance of a trait across generations'],
      ['Dihybrid cross', 'genetic cross involving two traits controlled by two pairs of alleles'],
      ['Genetic counselling', 'guidance about the risk of inherited disorders using pedigree and test information'],
    ],
    'Ecology & Evolution': [
      ['Allopatric speciation', 'formation of new species when populations are separated by a geographic barrier'],
      ['Adaptive radiation', 'rapid diversification of one ancestral lineage into many species that fill different niches'],
      ['Homology', 'similarity in body structure resulting from shared ancestry'],
      ['Analogy', 'similar function in unrelated organisms resulting from convergent evolution'],
      ['Founder effect', 'reduction in genetic diversity when a small group colonises a new area'],
      ['Coevolution', 'reciprocal evolutionary change in interacting species, such as pollinators and flowers'],
      ['Mitochondrial DNA', 'maternally inherited DNA used to trace maternal lineages and evolutionary relationships'],
      ['Extinction', 'permanent loss of a species when it cannot adapt or reproduce'],
    ],
  },
}

function buildLifeSciences(): QuestionSeed[] {
  const out: QuestionSeed[] = []
  for (const grade of [10, 11, 12] as Grade[]) {
    for (const [topic, facts] of Object.entries(lifeSciencesFacts[grade])) {
      facts.forEach(([term, definition], index) => {
        const otherDefs = facts.filter((_, i) => i !== index).map(([, def]) => def)
        const otherTerms = facts.filter((_, i) => i !== index).map(([t]) => t)
        out.push(finalise('life-sciences', grade, topic, {
          prompt: `Which statement best describes ${term}?`,
          correct: definition,
          wrong: otherDefs.slice(0, 3),
          explanation: `${term}: ${definition}.`,
        }, `lfs:${grade}:${topic}:term:${index}`))
        out.push(finalise('life-sciences', grade, topic, {
          prompt: `Which term matches this description? ${definition.charAt(0).toUpperCase()}${definition.slice(1)}.`,
          correct: term,
          wrong: otherTerms.slice(0, 3),
          explanation: `The description defines ${term}.`,
        }, `lfs:${grade}:${topic}:def:${index}`))
      })
    }
  }
  return out
}

let cachedBank: QuestionSeed[] | null = null

export function getQuestionBank(): QuestionSeed[] {
  if (cachedBank) return cachedBank
  const all: QuestionSeed[] = []
  for (const grade of [10, 11, 12] as Grade[]) {
    for (const [topic, templates] of Object.entries(maths[grade])) {
      all.push(...buildTopic('mathematics', grade, topic, templates))
    }
    for (const [topic, templates] of Object.entries(physics[grade])) {
      all.push(...buildTopic('physics', grade, topic, templates))
    }
  }
  all.push(...buildLifeSciences())
  cachedBank = all
  return all
}

export const QUESTION_BANK_COUNTS = () => {
  const bank = getQuestionBank()
  return {
    total: bank.length,
    mathematics: bank.filter((q) => q.subject === 'mathematics').length,
    physics: bank.filter((q) => q.subject === 'physics').length,
    'life-sciences': bank.filter((q) => q.subject === 'life-sciences').length,
  }
}
