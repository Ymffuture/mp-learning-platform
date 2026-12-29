import { generateText } from 'ai'
import type { Grade, SubjectSlug } from '@/lib/constants'
import { AppError } from '@/lib/errors'
import { requireUser } from './auth.server'
import { getDb } from './db.server'

const RATE_LIMIT = 10
const WINDOW_MS = 5 * 60 * 1000
const MODEL = 'openai/gpt-6-luna-fast'

export type SonaReply = {
  reply: string
  mode: 'ai' | 'coach'
  locked?: boolean
}

type CoachModule = {
  pattern: RegExp
  title: string
  idea: string
  steps: string[]
  check: string
}

const MODULES: CoachModule[] = [
  {
    pattern: /(derivative|differentiat|calculus|gradient function|stationary)/,
    title: 'Calculus: gradient at a point',
    idea: 'A derivative is the gradient of a curve at a single point. For a power term, multiply by the exponent and subtract one from the exponent.',
    steps: ['Rewrite each term as axⁿ.', 'Apply the power rule term by term.', 'Substitute the x-value to get the gradient.', 'Set the derivative equal to 0 if the question asks for stationary points.'],
    check: 'What is the derivative of 3x² − 4x + 5, and what does it tell you at x = 2?',
  },
  {
    pattern: /(photosynth|chloroplast|calvin|light-dependent)/,
    title: 'Photosynthesis: two linked stages',
    idea: 'Photosynthesis converts light energy into chemical energy stored in glucose. It happens in chloroplasts in two stages.',
    steps: ['Light-dependent phase: light splits water, releasing oxygen and making ATP and NADPH.', 'Calvin cycle: CO₂ is fixed using ATP and NADPH to form glucose.', 'Write the balanced equation: 6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂.', 'Link any experiment to the limiting factor: light, CO₂ or temperature.'],
    check: 'Which stage releases oxygen, and which molecules carry energy into the Calvin cycle?',
  },
  {
    pattern: /(respiration|atp|glycolysis|krebs|fermentation)/,
    title: 'Cellular respiration: releasing energy as ATP',
    idea: 'Respiration breaks down glucose in controlled steps so energy can be stored in ATP rather than lost as heat.',
    steps: ['Glycolysis happens in the cytoplasm and splits glucose into pyruvate.', 'Without oxygen, pyruvate is fermented into lactic acid or ethanol, with little ATP.', 'With oxygen, pyruvate enters the mitochondria for more ATP release.', 'State the site, the oxygen requirement and the ATP yield when comparing processes.'],
    check: 'Name the organelle where aerobic respiration continues after glycolysis.',
  },
  {
    pattern: /(ohm|resistan|circuit|series|parallel|voltage|current)/,
    title: 'Circuits: tracking voltage and current',
    idea: 'In circuits, current is the flow of charge and potential difference is energy transferred per unit charge. Ohm’s law connects them for a resistor: V = IR.',
    steps: ['Draw the circuit and label what you know.', 'In series: same current, voltages add, resistances add.', 'In parallel: same voltage, currents add, use 1/R = 1/R₁ + 1/R₂.', 'Check with P = VI if the question asks for power or energy.'],
    check: 'Two 6 Ω resistors are in parallel. What is their total resistance, and why is it less than 6 Ω?',
  },
  {
    pattern: /(momentum|impulse|collision|explosion)/,
    title: 'Momentum and impulse',
    idea: 'Momentum is p = mv. A change in momentum needs an impulse: FΔt = Δp. In an isolated collision, total momentum before equals total momentum after.',
    steps: ['Choose which direction is positive and state it.', 'Write total momentum before and total momentum after.', 'Set them equal for an isolated collision; use combined mass if objects lock.', 'For impulse questions, use F = Δp/Δt and watch the sign.'],
    check: 'A 2 kg trolley at 3 m·s⁻¹ locks with a stationary 4 kg trolley. What is their common velocity?',
  },
  {
    pattern: /(projectile|kinematic|acceleration|uniform velocity|equations of motion)/,
    title: 'Motion with constant acceleration',
    idea: 'When acceleration is constant, the equations of motion connect u, v, a, s and t. Choose the equation that omits the quantity you do not know.',
    steps: ['List u, v, a, s and t with units and state a positive direction.', 'For a vertical projectile, take a = −9.8 m·s⁻² if up is positive.', 'Pick the equation missing the unknown quantity you do not need.', 'At maximum height, v = 0 — that is the key condition.'],
    check: 'A ball is thrown straight up at 19.6 m·s⁻¹. Which equation gives its maximum height fastest?',
  },
  {
    pattern: /(trig|sin|cos|tan|identity|angle|triangle)/,
    title: 'Trigonometry: from ratio to equation',
    idea: 'Trigonometry links angles and side ratios in right triangles, then extends to all angles through identities.',
    steps: ['For right triangles, write SOH CAH TOA and label opposite, adjacent and hypotenuse.', 'Use special values like sin 30° = 1/2, cos 45° = √2/2 and tan 60° = √3.', 'For identities, try writing everything in terms of sin θ and cos θ.', 'For equations in [0°; 360°], find the reference angle then place every solution using the CAST diagram.'],
    check: 'How many solutions does sin θ = 1/2 have between 0° and 360°, and what are they?',
  },
  {
    pattern: /(quadratic|factoris|factoriz|solve for x|simultaneous|algebra|equation)/,
    title: 'Solving algebraic equations',
    idea: 'Almost every algebra problem starts by making the equation simpler or moving all terms to one side.',
    steps: ['Expand brackets and collect like terms.', 'For a quadratic, write it as ax² + bx + c = 0, then factorise or use the quadratic formula.', 'If it factorises, set each factor equal to 0 and solve.', 'Substitute each answer back into the original equation to check.'],
    check: 'How would you start solving x² − 7x + 12 = 0, and what two numbers do you need?',
  },
  {
    pattern: /(punnett|genetic|allele|dominant|recessive|cross|genotype|phenotype)/,
    title: 'Genetics: clear alleles, clear cross',
    idea: 'Genetics questions become much easier once you define your allele symbols and write the parents’ genotypes explicitly.',
    steps: ['Choose a capital letter for the dominant allele and the same lowercase letter for the recessive allele.', 'Write each parent’s genotype and the gametes they can make.', 'Draw the Punnett square and fill it in.', 'State genotype and phenotype ratios separately, and link them back to the question.'],
    check: 'In Tt × Tt, what fraction of offspring are expected to show the recessive phenotype?',
  },
  {
    pattern: /(meiosis|mitosis|gamete|crossing over|chromosome)/,
    title: 'Meiosis versus mitosis',
    idea: 'Mitosis produces two identical diploid cells for growth; meiosis produces four genetically varied haploid gametes.',
    steps: ['Mitosis: one division; meiosis: two divisions.', 'Meiosis includes crossing over and independent assortment, which increase variation.', 'Meiosis halves the chromosome number so fertilisation restores the diploid number.', 'Use genetic diagrams to show segregation of alleles.'],
    check: 'Which two meiosis events increase genetic variation, and in which phase does each happen?',
  },
  {
    pattern: /(kinetic|potential energy|efficiency|energy|work done|power)/,
    title: 'Energy: track the transfer',
    idea: 'Energy is conserved but can change form. Identify the input energy, useful output and losses before choosing a formula.',
    steps: ['Use E_k = ½mv² for motion and E_p = mgh for height.', 'Work is W = FΔx cos θ; power is P = W/t.', 'Efficiency = useful output ÷ total input × 100%.', 'Check that every energy value is in joules before comparing.'],
    check: 'A 2 kg object moves at 4 m·s⁻¹. What is its kinetic energy?',
  },
  {
    pattern: /(wave|frequency|wavelength|period|echo|sound|light|photon)/,
    title: 'Waves: the three-way relationship',
    idea: 'Wave speed, frequency and wavelength are linked by v = fλ. Period and frequency are reciprocals: T = 1/f.',
    steps: ['List what is given: v, f, λ or T, and convert units.', 'For echoes, the wave travels there and back, so d = vt/2.', 'For photons, use E = hf with h = 6.63 × 10⁻³⁴ J·s.', 'Check units: Hz, m, m·s⁻¹, J.'],
    check: 'A wave has frequency 50 Hz and wavelength 4 m. What is its speed?',
  },
  {
    pattern: /(study|exam|paper|memoris|remember|revision|prepare|time management)/,
    title: 'Studying so it sticks',
    idea: 'Rereading feels productive but recall is what builds memory. Short, active practice beats long passive sessions.',
    steps: ['Close your notes and write down everything you remember about the topic.', 'Check what you missed and turn each gap into a question.', 'Do a few practice questions without looking at the memo, then mark yourself.', 'Space the topic over days and revisit the questions you got wrong.'],
    check: 'Which topic could you test yourself on for 10 minutes today without looking at your notes?',
  },
]

function localCoach(message: string, subject: string, topic?: string, grade?: number): string {
  const text = message.toLowerCase()
  const matched = MODULES.find((moduleItem) => moduleItem.pattern.test(text))
  const gradeLine = grade ? ` at Grade ${grade} level` : ''
  if (matched) {
    return [
      matched.title,
      matched.idea,
      `A useful method${gradeLine}:`,
      ...matched.steps.map((step, index) => `${index + 1}. ${step}`),
      `Try this next: ${matched.check}`,
    ].join('\n\n')
  }
  const subjectLine = subject !== 'general' ? ` for ${subject.replace('-', ' ')}` : ''
  const topicLine = topic ? ` on “${topic}”` : ''
  return [
    `Let’s break this down${subjectLine}${topicLine}.`,
    `1. Say what you know. Underline the given values, units and exactly what the question asks you to find.`,
    `2. Name the relationship that links them. Write the formula or definition first, before substituting any numbers or facts.`,
    `3. Work one step at a time and keep units or key terms visible.`,
    `4. Check your answer against the question: Is it the right size? Does it have the right unit, sign or biological term?`,
    `Your question: “${message.trim().slice(0, 180)}”`,
    `Tell me the step you get stuck on — or try this check: can you explain the key idea in one sentence without looking at your notes?`,
  ].join('\n\n')
}

export async function askSona(input: {
  message: string
  subject: SubjectSlug | 'general'
  topic?: string
  grade?: Grade
}): Promise<SonaReply> {
  const user = await requireUser()
  const db = await getDb()

  const active = await db.one<{ id: string }>(
    `SELECT id FROM attempts WHERE user_id = $1 AND status = 'in_progress' AND expires_at > now() LIMIT 1`,
    [user.id],
  )
  if (active) {
    return {
      reply: 'Sona is paused while you have an assessment open. Finish or submit your paper first, then come back and I will help you understand the topic.',
      mode: 'coach',
      locked: true,
    }
  }

  const now = Date.now()
  const windowStart = Math.floor(now / WINDOW_MS) * WINDOW_MS
  const usage = await db.one<{ count: number }>(
    `INSERT INTO ai_usage (user_id, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (user_id, window_start) DO UPDATE SET count = ai_usage.count + 1
     RETURNING count`,
    [user.id, new Date(windowStart).toISOString()],
  )
  if (Number(usage?.count ?? 1) > RATE_LIMIT) {
    const minutes = Math.max(1, Math.ceil((windowStart + WINDOW_MS - now) / 60000))
    throw new AppError('RATE_LIMITED', `Sona has answered ${RATE_LIMIT} questions in the last five minutes. Take a moment to try the steps, then ask again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`)
  }

  const grade = input.grade ?? (user.role === 'student' ? user.grade : 11)
  const subjectLabel = input.subject === 'general' ? 'Mathematics, Physics or Life Sciences' : input.subject.replace('-', ' ')
  const hasGatewayCredentials = Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN)

  if (hasGatewayCredentials) {
    try {
      const { text } = await generateText({
        model: MODEL,
        instructions: `You are Sona, a patient study coach for MP Academy, a South African CAPS pathway for Grades 10 to 12. The learner is in Grade ${grade}, studying ${subjectLabel}${input.topic ? `, currently on the topic "${input.topic}"` : ''}. Reply in clear South African English. Use short paragraphs and simple numbered steps where useful. First build understanding, then show the method, then ask one short check-for-understanding question. Do not give a final answer to a live assessment, do not invent facts, and if the question is outside your confidence say what the learner should check with their teacher. Keep the full reply under 240 words. Use plain text only, with no tables or LaTeX.`,
        prompt: `Learner's question: ${input.message}`,
        maxOutputTokens: 520,
        temperature: 0.35,
        timeout: 20000,
      })
      const reply = text.trim()
      if (reply) return { reply, mode: 'ai' }
    } catch (error) {
      console.error('[sona] AI Gateway request failed, using built-in coach:', error instanceof Error ? error.message : error)
    }
  }

  return { reply: localCoach(input.message, input.subject, input.topic, grade), mode: 'coach' }
}
