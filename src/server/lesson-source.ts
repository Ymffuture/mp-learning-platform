import type { Grade, SubjectSlug } from '@/lib/constants'
import { formatMathText } from '@/lib/math-notation'
import { LESSON_FORMULAS } from './lesson-formulas'

type Blueprint = {
  subject: SubjectSlug
  grade: Grade
  topic: string
  title: string
  summary: string
  minutes: number
  intro: string
  ideas: [string, string][]
  example: string
  practice: string
  pitfalls: string
}

const b = (item: Blueprint): Blueprint => item

export const LESSON_BLUEPRINTS: Blueprint[] = [
  // Mathematics — Algebra & Number
  b({
    subject: 'mathematics', grade: 10, topic: 'Algebra & Number',
    title: 'Algebra foundations: rearranging with confidence',
    summary: 'Solve linear equations, apply exponent laws and factorise simple trinomials.',
    minutes: 12,
    intro: 'Grade 10 algebra is the grammar of the rest of the subject. If you can rearrange an equation and explain each step, later topics feel much lighter.',
    ideas: [
      ['Balance method', 'Whatever you do to one side of an equation, do to the other. Undo addition and subtraction first, then multiplication and division.'],
      ['Exponent laws', 'When multiplying powers with the same base, add the exponents. When dividing, subtract them.'],
      ['Factorising trinomials', 'For x² + bx + c, find two numbers that multiply to c and add to b.'],
    ],
    example: 'Solve 3x + 5 = 20. Subtract 5: 3x = 15. Divide by 3: x = 5. Check: 3(5) + 5 = 20.',
    practice: 'Solve 4x − 7 = 21, then factorise x² + 7x + 12.',
    pitfalls: 'Do not change the sign of only one term when moving it across the equals sign, and always check your answer by substitution.',
  }),
  b({
    subject: 'mathematics', grade: 11, topic: 'Algebra & Number',
    title: 'Surds, quadratics and simultaneous equations',
    summary: 'Simplify surds, solve quadratic equations and work with two unknowns.',
    minutes: 14,
    intro: 'Grade 11 extends algebra in two directions: irrational numbers written as surds, and equations where the variable appears twice.',
    ideas: [
      ['Simplifying surds', 'Look for the largest perfect-square factor: √72 = √(36 × 2) = 6√2.'],
      ['Zero-product property', 'If (x − r)(x − s) = 0, then x = r or x = s. Factorise first whenever possible.'],
      ['Simultaneous equations', 'Adding or subtracting the equations can eliminate one variable; substitution works well when one equation is already solved for a variable.'],
    ],
    example: 'Solve x² − 7x + 12 = 0. Factorise: (x − 3)(x − 4) = 0, so x = 3 or x = 4.',
    practice: 'Simplify √50 and solve x + y = 9 with x − y = 3.',
    pitfalls: 'A square root is never negative, and you must give both roots of a quadratic unless the context rules one out.',
  }),
  b({
    subject: 'mathematics', grade: 12, topic: 'Algebra & Number',
    title: 'Discriminants, exponential equations and fluency',
    summary: 'Use the discriminant to classify roots and solve simple exponential equations.',
    minutes: 12,
    intro: 'Grade 12 algebra is about choosing the quickest valid route. The discriminant answers “how many real roots?” before you do any heavy solving.',
    ideas: [
      ['Discriminant', 'For ax² + bx + c = 0, Δ = b² − 4ac. Positive means two real roots, zero means equal roots, negative means non-real roots.'],
      ['Equal bases', 'To solve a^(x + p) = a^q, write both sides with the same base and equate exponents.'],
      ['Powers of powers', 'Multiply exponents: (x^m)^n = x^(mn). The coefficient is raised to the power too.'],
    ],
    example: 'x² + 6x + 5 = 0 has Δ = 36 − 20 = 16, so there are two unequal real roots.',
    practice: 'Find k if x² + kx + 16 = 0 has equal roots, then solve 2^(x + 1) = 32.',
    pitfalls: 'Forgetting to square the whole coefficient in (2x²)³, or treating a negative discriminant as a calculation error rather than a type of root.',
  }),

  // Mathematics — Functions & Graphs
  b({
    subject: 'mathematics', grade: 10, topic: 'Functions & Graphs',
    title: 'Reading straight lines and parabolas',
    summary: 'Find gradients, intercepts and turning points from equations and graphs.',
    minutes: 12,
    intro: 'A graph is a compact story about how two quantities change together. Learn to read its key features before you sketch it.',
    ideas: [
      ['Gradient', 'For a straight line, m = (y₂ − y₁)/(x₂ − x₁). Positive gradient rises to the right; negative falls.'],
      ['Intercepts', 'The y-intercept is found by setting x = 0; the x-intercept by setting y = 0.'],
      ['Turning point form', 'For y = (x − p)² + q, the turning point is (p, q) and the axis of symmetry is x = p.'],
    ],
    example: 'The line 2x + 3y = 12 has y-intercept 4 (set x = 0: 3y = 12).',
    practice: 'Find the gradient through (1, 2) and (4, 8), then give the turning point of y = (x − 3)² − 5.',
    pitfalls: 'Mixing up the signs inside the bracket: (x − 3)² shifts the graph 3 units right, not left.',
  }),
  b({
    subject: 'mathematics', grade: 11, topic: 'Functions & Graphs',
    title: 'Hyperbolas, exponentials and inverses',
    summary: 'Describe asymptotes, transformations and inverse functions.',
    minutes: 14,
    intro: 'Grade 11 functions are defined as much by what they approach as by what they pass through. Asymptotes are boundary behaviour.',
    ideas: [
      ['Hyperbola', 'For y = a/(x − p) + q, the vertical asymptote is x = p and the horizontal asymptote is y = q.'],
      ['Exponential', 'For y = a·bˣ + q, the horizontal asymptote is y = q. The graph never touches it.'],
      ['Inverse function', 'Swap x and y, then solve for y. For a linear function, f⁻¹(x) = (x − b)/a when f(x) = ax + b.'],
    ],
    example: 'For y = 2/(x − 1) − 3, the asymptotes are x = 1 and y = −3.',
    practice: 'State the asymptotes of y = 3·2ˣ + 4, and find the inverse of f(x) = 5x − 2.',
    pitfalls: 'Swapping the coordinates of the asymptotes, or writing f⁻¹ as 1/f(x). The inverse is about reversing the mapping, not taking a reciprocal.',
  }),
  b({
    subject: 'mathematics', grade: 12, topic: 'Functions & Graphs',
    title: 'Inverses, cubics and average gradient',
    summary: 'Restrict domains, find stationary points and compute average gradients.',
    minutes: 15,
    intro: 'Grade 12 asks you to connect graphs to calculus. A gradient that changes continuously can still be averaged over an interval.',
    ideas: [
      ['Restricted inverses', 'The inverse of f(x) = x² exists as a function only when the domain is restricted, for example x ≥ 0, giving f⁻¹(x) = √x.'],
      ['Stationary points', 'Solve f′(x) = 0. For a cubic these points mark local maxima or minima.'],
      ['Average gradient', 'The average gradient between x = a and x = a + h is (f(a + h) − f(a))/h. For f(x) = x² this simplifies to 2a + h.'],
    ],
    example: 'For f(x) = x³ − 6x², f′(x) = 3x² − 12x = 3x(x − 4). Stationary points occur at x = 0 and x = 4.',
    practice: 'Find the average gradient of f(x) = x² between x = 2 and x = 5.',
    pitfalls: 'Giving both branches of an inverse when the domain restriction allows only one, and forgetting that average gradient is not the same as gradient at a point.',
  }),

  // Mathematics — Trigonometry & Geometry
  b({
    subject: 'mathematics', grade: 10, topic: 'Trigonometry & Geometry',
    title: 'Special angles and right triangles',
    summary: 'Use SOH CAH TOA, exact special-angle values and coordinate geometry.',
    minutes: 12,
    intro: 'Trigonometry begins with ratios in right-angled triangles. The special angles 30°, 45° and 60° appear often enough to memorise.',
    ideas: [
      ['SOH CAH TOA', 'sin θ = opposite/hypotenuse, cos θ = adjacent/hypotenuse, tan θ = opposite/adjacent.'],
      ['Special values', 'sin 30° = 1/2, cos 45° = √2/2, sin 60° = √3/2 and tan 60° = √3.'],
      ['Distance and midpoint', 'Distance uses Pythagoras; midpoint averages the x- and y-coordinates.'],
    ],
    example: 'In a 3–4–5 triangle, the side opposite θ is 3 and the hypotenuse is 5, so sin θ = 3/5.',
    practice: 'Write down the exact value of cos 30° and the midpoint of (−2, 4) and (4, 8).',
    pitfalls: 'Using the wrong side as “opposite”, and forgetting that exact values should not be replaced by rounded decimals.',
  }),
  b({
    subject: 'mathematics', grade: 11, topic: 'Trigonometry & Geometry',
    title: 'Area rules and analytic geometry',
    summary: 'Apply the area rule, coordinate geometry and special-angle values.',
    minutes: 13,
    intro: 'Grade 11 moves beyond right triangles. The area rule lets you work with any triangle when you know two sides and the included angle.',
    ideas: [
      ['Area rule', 'Area = ½ab sin C, where a and b are two sides and C is the angle between them.'],
      ['Equation of a line', 'In y = mx + c, substitute a known point to find c after identifying the gradient m.'],
      ['Special-angle arithmetic', 'Combine exact values carefully: sin 30° + cos 60° = 1, and tan 45° = 1.'],
    ],
    example: 'A triangle with sides 6 cm and 8 cm and an included angle of 30° has area ½ × 6 × 8 × ½ = 12 cm².',
    practice: 'Find the area of a triangle with sides 10 cm and 6 cm and included angle 30°.',
    pitfalls: 'Using the wrong angle in ½ab sin C; it must be the angle between the two chosen sides.',
  }),
  b({
    subject: 'mathematics', grade: 12, topic: 'Trigonometry & Geometry',
    title: 'Identities, general solutions and double angles',
    summary: 'Simplify expressions and solve trigonometric equations across 0° to 360°.',
    minutes: 15,
    intro: 'Grade 12 trigonometry rewards structure. Simplify first, identify the reference angle, then use the CAST diagram to place every solution.',
    ideas: [
      ['Pythagorean identity', 'sin²θ + cos²θ = 1, so 1 − sin²θ = cos²θ.'],
      ['Double-angle formulas', 'sin 2θ = 2 sin θ cos θ and cos 2θ = 1 − 2 sin²θ = 2 cos²θ − 1.'],
      ['General solutions', 'Find the reference angle, then place solutions in the quadrants where the ratio is positive or negative.'],
    ],
    example: 'If sin θ = 3/5 and θ is acute, cos θ = 4/5, so sin 2θ = 2(3/5)(4/5) = 24/25.',
    practice: 'Solve sin θ = 1/2 for θ in [0°, 360°], then simplify 1 − sin²θ.',
    pitfalls: 'Stopping after one solution, and giving a negative value for sin 2θ when both ratios are positive for an acute angle.',
  }),

  // Mathematics — Finance, Data & Probability
  b({
    subject: 'mathematics', grade: 10, topic: 'Finance, Data & Probability',
    title: 'Simple interest, averages and basic probability',
    summary: 'Calculate simple interest, percentages, averages and single-event probability.',
    minutes: 11,
    intro: 'Financial and data questions are about reading the situation correctly before touching the calculator.',
    ideas: [
      ['Simple interest', 'I = Prt/100, where P is the amount invested, r the annual rate and t the time in years.'],
      ['Averages', 'The mean is the sum divided by the count; the median is the middle value when data is ordered.'],
      ['Probability', 'P(event) = favourable outcomes / total outcomes. Probabilities lie between 0 and 1.'],
    ],
    example: 'Simple interest on R2 000 at 5% for 2 years is R2 000 × 5 × 2 / 100 = R200.',
    practice: 'Calculate 15% of R600 and the probability of drawing a red marble from 3 red and 4 blue marbles.',
    pitfalls: 'Writing a percentage as a whole number in a formula instead of dividing by 100.',
  }),
  b({
    subject: 'mathematics', grade: 11, topic: 'Finance, Data & Probability',
    title: 'Compound growth, hire purchase and complements',
    summary: 'Use compound interest, credit calculations and probability complements.',
    minutes: 13,
    intro: 'Compound interest grows on interest already earned. Hire purchase is a loan with a deposit, so separate the cash price from the amount borrowed.',
    ideas: [
      ['Compound interest', 'A = P(1 + i)ⁿ, where i is the decimal rate per period and n the number of periods.'],
      ['Hire purchase', 'Subtract the deposit first, add interest to the balance, then divide by the number of instalments.'],
      ['Complement rule', 'P(not A) = 1 − P(A). This is faster than counting all the outcomes where A does not happen.'],
    ],
    example: 'R1 000 at 10% compounded annually for 2 years grows to 1000(1.1)² = R1 210.',
    practice: 'Find the probability of not winning when the probability of winning is 0.3.',
    pitfalls: 'Adding the deposit into the financed balance, and using simple interest when the question says compounded.',
  }),
  b({
    subject: 'mathematics', grade: 12, topic: 'Finance, Data & Probability',
    title: 'Annuities, reducing balance and independent events',
    summary: 'Handle future-value annuities, depreciation and independent events.',
    minutes: 14,
    intro: 'Grade 12 finance questions often involve regular payments or losing value each year. Identify the model before substituting.',
    ideas: [
      ['Future-value annuity', 'F = x[((1 + i)ⁿ − 1)/i], where x is the regular payment at the end of each period.'],
      ['Reducing balance', 'A = P(1 − i)ⁿ models depreciation by a fixed percentage of the remaining value each year.'],
      ['Independent events', 'If A and B are independent, P(A and B) = P(A) × P(B).'],
    ],
    example: 'R1 000 paid at the end of each year for 2 years at 10% grows to 1000[((1.1)² − 1)/0.1] = R2 100.',
    practice: 'Find the future value of R2 000 per year for 2 years at 10% per year.',
    pitfalls: 'Applying the annuity formula when payments are made at the start of each period without adjusting, and multiplying probabilities for events that are not independent.',
  }),

  // Physics — Mechanics
  b({
    subject: 'physics', grade: 10, topic: 'Mechanics',
    title: 'Describing motion and Newton’s second law',
    summary: 'Use the equations of uniform acceleration and F = ma.',
    minutes: 13,
    intro: 'Mechanics starts with describing motion precisely. Write down what you know with units before choosing an equation.',
    ideas: [
      ['Uniform acceleration', 'v = u + at, and s = ut + ½at² when acceleration is constant.'],
      ['Newton’s second law', 'A net force produces acceleration in the same direction: F_net = ma.'],
      ['Weight', 'Weight is the gravitational force on an object: W = mg, with g = 9.8 m·s⁻² on Earth.'],
    ],
    example: 'A car starting at 2 m·s⁻¹ accelerating at 4 m·s⁻² for 3 s reaches v = 2 + 4(3) = 14 m·s⁻¹.',
    practice: 'Find the net force needed to accelerate a 4 kg object at 5 m·s⁻².',
    pitfalls: 'Using the applied force instead of the net force in F = ma, and mixing units such as grams with m·s⁻².',
  }),
  b({
    subject: 'physics', grade: 11, topic: 'Mechanics',
    title: 'Momentum, impulse and connected forces',
    summary: 'Link momentum change to impulse and analyse motion with friction.',
    minutes: 14,
    intro: 'Momentum describes how hard it is to stop a moving object. Impulse explains why a longer contact time reduces the force needed.',
    ideas: [
      ['Momentum', 'p = mv, measured in kg·m·s⁻¹. Momentum is a vector.'],
      ['Impulse', 'F_netΔt = Δp. A longer collision time means a smaller force for the same momentum change.'],
      ['Net force with friction', 'Subtract friction from the applied force before using a = F_net/m.'],
    ],
    example: 'A 2 kg trolley at 3 m·s⁻¹ has momentum 6 kg·m·s⁻¹. Stopping it in 2 s needs F = Δp/Δt = 3 N.',
    practice: 'Calculate the momentum of a 3 kg object moving at 4 m·s⁻¹.',
    pitfalls: 'Ignoring direction when momentum changes, and forgetting to subtract friction when finding the net force.',
  }),
  b({
    subject: 'physics', grade: 12, topic: 'Mechanics',
    title: 'Vertical projectiles and conservation of momentum',
    summary: 'Solve projectile height problems and apply momentum conservation in collisions.',
    minutes: 15,
    intro: 'Grade 12 mechanics combines kinematics with forces and conservation laws. Choose upward positive and stay consistent.',
    ideas: [
      ['Vertical projectile', 'At maximum height v = 0. Using v² = u² + 2as with a = −9.8 gives s = u²/(2g).'],
      ['Momentum conservation', 'In an isolated collision, total momentum before equals total momentum after.'],
      ['Work–energy link', 'Gravitational potential energy lost becomes kinetic energy gained when air resistance is ignored.'],
    ],
    example: 'A ball thrown up at 19.6 m·s⁻¹ reaches s = (19.6)²/(2 × 9.8) = 19.6 m.',
    practice: 'A 2 kg trolley at 6 m·s⁻¹ locks with a stationary 4 kg trolley. Find their common velocity.',
    pitfalls: 'Using +9.8 for acceleration on the way up, and forgetting that locked objects move together as one mass.',
  }),

  // Physics — Waves & Light
  b({
    subject: 'physics', grade: 10, topic: 'Waves & Light',
    title: 'Wave basics: speed, frequency and echoes',
    summary: 'Use v = fλ and T = 1/f, and model reflection with echo timing.',
    minutes: 12,
    intro: 'A wave transfers energy without transferring matter. Frequency and period describe timing; wavelength describes spacing.',
    ideas: [
      ['Wave equation', 'v = fλ, where v is wave speed, f is frequency in hertz and λ is wavelength in metres.'],
      ['Period', 'T = 1/f. The period is the time for one complete oscillation.'],
      ['Echo distance', 'Sound travels to a reflector and back, so d = vt/2.'],
    ],
    example: 'A 50 Hz wave with wavelength 4 m travels at v = 50 × 4 = 200 m·s⁻¹.',
    practice: 'Find the period of a 20 Hz wave, then the distance to a cliff if an echo returns after 2 s (v = 340 m·s⁻¹).',
    pitfalls: 'Forgetting to divide by 2 for echo problems, and typing frequency into the period slot without taking the reciprocal.',
  }),
  b({
    subject: 'physics', grade: 11, topic: 'Waves & Light',
    title: 'Refraction, lenses and wave calculations',
    summary: 'Use Snell’s law, the lens equation and the wave equation.',
    minutes: 14,
    intro: 'When light enters a new medium its speed changes, so its direction can change. Lenses use refraction to form images.',
    ideas: [
      ['Refractive index', 'n = sin i / sin r, where angles are measured from the normal.'],
      ['Lens equation', '1/f = 1/d_o + 1/d_i for a thin lens, with sign conventions stated in the question.'],
      ['Wave calculations', 'λ = v/f and f = number of waves / time. Keep units consistent.'],
    ],
    example: 'For sin i = 0.8 and sin r = 0.4, n = 0.8/0.4 = 2.',
    practice: 'Find n when sin i = 0.6 and sin r = 0.3.',
    pitfalls: 'Measuring angles from the surface instead of the normal, and inverting the lens equation when rearranging.',
  }),
  b({
    subject: 'physics', grade: 12, topic: 'Waves & Light',
    title: 'Photons, work function and threshold frequency',
    summary: 'Apply E = hf, the photoelectric equation and the wave equation for light.',
    minutes: 15,
    intro: 'Light behaves as a stream of photons in the photoelectric effect. Each photon carries energy E = hf.',
    ideas: [
      ['Photon energy', 'E = hf, with Planck’s constant h = 6.63 × 10⁻³⁴ J·s.'],
      ['Photoelectric equation', 'E_k(max) = hf − W₀. No electrons are emitted if hf is below the work function.'],
      ['Threshold frequency', 'f₀ = W₀/h is the minimum frequency that can eject electrons.'],
    ],
    example: 'A metal with work function 2.0 eV is lit by 3.5 eV photons, giving electrons with maximum kinetic energy 1.5 eV.',
    practice: 'A photon has frequency 5.0 × 10¹⁴ Hz. Find its energy using h = 6.63 × 10⁻³⁴ J·s.',
    pitfalls: 'Mixing electron-volts and joules, and subtracting the work function from frequency instead of from photon energy.',
  }),

  // Physics — Electricity & Magnetism
  b({
    subject: 'physics', grade: 10, topic: 'Electricity & Magnetism',
    title: 'Current, voltage, resistance and power',
    summary: 'Use Ohm’s law, series resistors and electrical power equations.',
    minutes: 12,
    intro: 'Circuits are about energy transfer. Current is charge flow per second, and potential difference is energy per unit charge.',
    ideas: [
      ['Ohm’s law', 'V = IR for a conductor at constant temperature.'],
      ['Power', 'P = VI. Electrical power is the rate at which energy is transferred.'],
      ['Charge', 'Q = It, where I is current in amperes and t is time in seconds.'],
    ],
    example: 'A 12 V supply drives 2 A through a resistor: R = V/I = 6 Ω and P = VI = 24 W.',
    practice: 'Find the voltage across a 4 Ω resistor carrying 1.5 A.',
    pitfalls: 'Using minutes in Q = It without converting to seconds, and adding resistances when they are not in series.',
  }),
  b({
    subject: 'physics', grade: 11, topic: 'Electricity & Magnetism',
    title: 'Series and parallel circuits, emf and cost',
    summary: 'Calculate equivalent resistance, terminal voltage and electricity cost.',
    minutes: 14,
    intro: 'Grade 11 circuits introduce internal resistance and the real cost of electrical energy. Current is conserved at junctions; potential difference is shared across series components.',
    ideas: [
      ['Parallel resistance', 'For two resistors, R = R₁R₂/(R₁ + R₂). Equivalent resistance is smaller than the smallest resistor.'],
      ['Terminal voltage', 'V_terminal = emf − Ir, where r is internal resistance.'],
      ['Energy cost', 'Energy in kWh = power in kW × time in hours. Cost = kWh × tariff.'],
    ],
    example: 'A 12 V battery with internal resistance 0.5 Ω supplying 2 A has terminal voltage 12 − (2)(0.5) = 11 V.',
    practice: 'Find the equivalent resistance of 6 Ω and 3 Ω in parallel.',
    pitfalls: 'Adding parallel resistances directly, and using watts where kilowatts are needed for a kWh calculation.',
  }),
  b({
    subject: 'physics', grade: 12, topic: 'Electricity & Magnetism',
    title: 'Alternating current, transformers and power',
    summary: 'Work with rms values, AC power and ideal transformer turns ratios.',
    minutes: 14,
    intro: 'Mains electricity is alternating. Root-mean-square values give the same heating effect as an equivalent direct current.',
    ideas: [
      ['rms values', 'V_rms = V_max/√2 and I_rms = I_max/√2.'],
      ['AC power', 'For a resistive load, average power is P_ave = V_rms I_rms.'],
      ['Transformers', 'For an ideal transformer, V_s/V_p = N_s/N_p. Power is conserved.'],
    ],
    example: 'A 340 V peak supply has V_rms = 340/√2 ≈ 240.4 V.',
    practice: 'A transformer has 200 primary turns and a turns ratio N_s/N_p = 2. Find the number of secondary turns.',
    pitfalls: 'Using peak values in power calculations without converting to rms, and inverting the turns ratio.',
  }),

  // Physics — Energy & Change
  b({
    subject: 'physics', grade: 10, topic: 'Energy & Change',
    title: 'Kinetic energy, potential energy and efficiency',
    summary: 'Calculate mechanical energy, power and efficiency in everyday systems.',
    minutes: 12,
    intro: 'Energy is conserved but not always useful. Track where energy starts, where it ends up, and what is lost to the surroundings.',
    ideas: [
      ['Kinetic energy', 'E_k = ½mv². Doubling speed quadruples kinetic energy.'],
      ['Potential energy', 'E_p = mgh near Earth’s surface, with g = 9.8 m·s⁻².'],
      ['Efficiency', 'Efficiency = useful output energy / total input energy × 100%.'],
    ],
    example: 'A 2 kg object at 4 m·s⁻¹ has E_k = ½(2)(4)² = 16 J.',
    practice: 'Calculate the potential energy of a 3 kg object lifted 4 m (g = 9.8 m·s⁻²).',
    pitfalls: 'Forgetting to square the speed, and treating efficiency as a value greater than 100%.',
  }),
  b({
    subject: 'physics', grade: 11, topic: 'Energy & Change',
    title: 'Specific heat, work and conservation',
    summary: 'Use Q = mcΔT, W = FΔx and energy conservation in mechanical systems.',
    minutes: 14,
    intro: 'Thermal energy depends on mass, material and temperature change. In mechanical systems, energy can shift between potential and kinetic forms.',
    ideas: [
      ['Specific heat', 'Q = mcΔT, where c is the specific heat capacity in J·kg⁻¹·°C⁻¹.'],
      ['Work', 'W = FΔx cos θ. When force and displacement point the same way, W = FΔx.'],
      ['Conservation', 'For a frictionless object falling from rest, loss of E_p equals gain in E_k.'],
    ],
    example: 'Heating 1 kg of water by 10 °C needs Q = (1)(4200)(10) = 42 000 J.',
    practice: 'How much energy is needed to warm 2 kg of water by 5 °C?',
    pitfalls: 'Using the temperature in kelvin without converting the interval correctly (a change of 1 K equals a change of 1 °C), and forgetting to include the mass.',
  }),
  b({
    subject: 'physics', grade: 12, topic: 'Energy & Change',
    title: 'Work–energy theorem and power',
    summary: 'Relate net work to kinetic energy change and calculate mechanical power.',
    minutes: 13,
    intro: 'The work–energy theorem connects force and motion: the net work done on an object equals its change in kinetic energy.',
    ideas: [
      ['Work–energy theorem', 'W_net = ΔE_k = ½mv_f² − ½mv_i².'],
      ['Power', 'P = W/t = E/t. Power tells you how quickly energy is transferred.'],
      ['Lifting at constant speed', 'A motor’s useful work is mgh when lifting a load vertically at constant speed.'],
    ],
    example: 'A 20 N force acting over 5 m does 100 J of net work, increasing the object’s kinetic energy by 100 J.',
    practice: 'A motor lifts a 50 kg load 4 m in 4 s at constant speed. Find its useful power (g = 9.8 m·s⁻²).',
    pitfalls: 'Using applied force instead of net force for ΔE_k, and forgetting to convert minutes to seconds for power.',
  }),

  // Life Sciences — Cells & Molecular Life
  b({
    subject: 'life-sciences', grade: 10, topic: 'Cells & Molecular Life',
    title: 'The cell as a factory',
    summary: 'Match cell structures to their functions and explain movement across membranes.',
    minutes: 11,
    intro: 'A cell is a highly organised space where each structure does a specific job. Learn structure and function as a pair.',
    ideas: [
      ['Nucleus', 'Contains DNA and controls which proteins the cell makes.'],
      ['Mitochondria', 'Site of aerobic cellular respiration, releasing energy as ATP.'],
      ['Selective permeability', 'The cell membrane controls what enters and leaves; osmosis moves water across it.'],
    ],
    example: 'A plant cell stays firm in water because water enters by osmosis and turgor pressure pushes the membrane against the cell wall.',
    practice: 'Name the organelle where photosynthesis occurs and the organelle where aerobic respiration occurs.',
    pitfalls: 'Confusing chloroplasts (photosynthesis) with mitochondria (respiration), and saying osmosis moves solutes instead of water.',
  }),
  b({
    subject: 'life-sciences', grade: 11, topic: 'Cells & Molecular Life',
    title: 'Photosynthesis and cellular respiration',
    summary: 'Compare energy capture and energy release, including limiting factors and ATP yield.',
    minutes: 14,
    intro: 'Photosynthesis stores light energy in glucose; cellular respiration releases that energy as ATP. The two processes are chemically linked.',
    ideas: [
      ['Photosynthesis', '6CO₂ + 6H₂O + light energy → C₆H₁₂O₆ + 6O₂ in chloroplasts.'],
      ['Respiration', 'Glucose is broken down to release ATP; aerobic respiration uses oxygen and produces carbon dioxide and water.'],
      ['Limiting factors', 'Light intensity, carbon dioxide concentration and temperature can each limit the rate of photosynthesis.'],
    ],
    example: 'In low light, increasing light intensity raises the rate of photosynthesis until another factor, such as CO₂, becomes limiting.',
    practice: 'Write the word equation for photosynthesis and state where the light-dependent phase occurs.',
    pitfalls: 'Writing that respiration is the reverse of photosynthesis in every detail; the processes occur in different organelles and use different enzyme pathways.',
  }),
  b({
    subject: 'life-sciences', grade: 12, topic: 'Cells & Molecular Life',
    title: 'DNA, protein synthesis and biotechnology',
    summary: 'Explain replication, transcription, translation and DNA technologies.',
    minutes: 15,
    intro: 'DNA stores information; proteins do the work. Gene expression is the two-step process that turns a DNA sequence into a working protein.',
    ideas: [
      ['Replication', 'DNA unwinds and each strand acts as a template, producing two semi-conservative copies.'],
      ['Transcription and translation', 'DNA is copied into mRNA in the nucleus; ribosomes read mRNA codons to build a polypeptide.'],
      ['DNA technology', 'Gel electrophoresis separates DNA fragments by size, and DNA profiles compare repeating sequences.'],
    ],
    example: 'A DNA triplet template ACC produces the mRNA codon UGG, which codes for the amino acid tryptophan.',
    practice: 'State the molecule made during transcription and the organelle where translation occurs.',
    pitfalls: 'Using thymine in mRNA (mRNA uses uracil), and forgetting that transcription happens in the nucleus before mRNA leaves for the ribosome.',
  }),

  // Life Sciences — Human Systems & Homeostasis
  b({
    subject: 'life-sciences', grade: 10, topic: 'Human Systems & Homeostasis',
    title: 'Transport, digestion and gas exchange',
    summary: 'Connect structures in the lungs, intestines and circulatory system to their functions.',
    minutes: 12,
    intro: 'Organ systems work as exchange surfaces. Thin walls and large surface areas make diffusion efficient.',
    ideas: [
      ['Alveoli', 'Tiny air sacs with thin walls and a good blood supply for efficient gas exchange.'],
      ['Villi', 'Finger-like projections that increase surface area for absorbing digested nutrients.'],
      ['Haemoglobin', 'An iron-containing protein in red blood cells that binds oxygen.'],
    ],
    example: 'During exercise, breathing rate and heart rate increase to deliver more oxygen and glucose to muscles and remove carbon dioxide faster.',
    practice: 'Give two structural features of villi that help absorption.',
    pitfalls: 'Saying arteries always carry oxygenated blood; the pulmonary artery carries deoxygenated blood to the lungs.',
  }),
  b({
    subject: 'life-sciences', grade: 11, topic: 'Human Systems & Homeostasis',
    title: 'Nervous and endocrine control',
    summary: 'Explain reflex arcs, synapses and negative feedback loops.',
    minutes: 14,
    intro: 'The nervous system gives fast, short-lived responses; the endocrine system gives slower, longer-lasting control through hormones.',
    ideas: [
      ['Reflex arc', 'Receptor → sensory neuron → spinal cord → motor neuron → effector, allowing a rapid involuntary response.'],
      ['Synapse', 'A gap between neurons where a neurotransmitter diffuses across to pass the impulse on.'],
      ['Negative feedback', 'A response reverses the original change and returns a variable, such as temperature or water balance, towards its set point.'],
    ],
    example: 'On a hot day, sweating and vasodilation cool the body; this is negative feedback because it reverses the rise in temperature.',
    practice: 'List the components of a reflex arc in order.',
    pitfalls: 'Calling a reflex “brain-controlled”; many reflexes are completed at the spinal cord before the brain registers the pain.',
  }),
  b({
    subject: 'life-sciences', grade: 12, topic: 'Human Systems & Homeostasis',
    title: 'Hormonal regulation and reproduction',
    summary: 'Link pituitary and ovarian hormones to the menstrual cycle and homeostasis.',
    minutes: 15,
    intro: 'The endocrine system uses chemical messengers carried in the blood. Small changes in hormone concentration can coordinate the whole body.',
    ideas: [
      ['Pituitary gland', 'Secretes hormones that control other glands, including FSH and LH in the menstrual cycle.'],
      ['Ovarian hormones', 'Oestrogen thickens the endometrium; progesterone maintains it after ovulation.'],
      ['Osmoregulation', 'ADH from the pituitary increases water reabsorption in kidney tubules when blood water potential falls.'],
    ],
    example: 'After ovulation, the corpus luteum secretes progesterone, which maintains the endometrium in preparation for implantation.',
    practice: 'State the gland that secretes ADH and one effect of ADH on the kidney.',
    pitfalls: 'Mixing up FSH (stimulates follicle development) and LH (triggers ovulation), and saying ADH increases urine volume instead of reducing it.',
  }),

  // Life Sciences — Genetics & Reproduction
  b({
    subject: 'life-sciences', grade: 10, topic: 'Genetics & Reproduction',
    title: 'Genes, alleles and meiosis',
    summary: 'Use core genetic vocabulary and explain how meiosis creates variation.',
    minutes: 12,
    intro: 'Genetics starts with precise words. A gene is a section of DNA; alleles are its different versions; genotype describes the alleles present.',
    ideas: [
      ['Meiosis', 'Two divisions produce four haploid gametes, halving the chromosome number.'],
      ['Dominant and recessive', 'A dominant allele is expressed even when only one copy is present; a recessive trait needs two recessive alleles.'],
      ['Punnett square', 'A grid that predicts the possible allele combinations of offspring from two parents.'],
    ],
    example: 'Crossing two heterozygous parents (Tt × Tt) gives a 3 : 1 ratio of dominant to recessive phenotypes.',
    practice: 'Define allele and state the number of gametes produced from one cell by meiosis.',
    pitfalls: 'Using “gene” and “allele” as synonyms, and forgetting that gametes are haploid.',
  }),
  b({
    subject: 'life-sciences', grade: 11, topic: 'Genetics & Reproduction',
    title: 'Variation, sex linkage and genetic disorders',
    summary: 'Explain sources of variation and interpret sex-linked pedigrees and karyotypes.',
    minutes: 14,
    intro: 'Meiosis generates variation, and mutations create new alleles. Sex-linked traits show different inheritance patterns in males and females.',
    ideas: [
      ['Crossing over', 'Exchange of segments between homologous chromosomes in prophase I creates new allele combinations.'],
      ['Sex-linked inheritance', 'Genes on the X chromosome are inherited differently by males (XY) and females (XX).'],
      ['Non-disjunction', 'Failure of chromosomes to separate during meiosis can produce gametes with an extra or missing chromosome, as in Down syndrome.'],
    ],
    example: 'A carrier mother (X^H X^h) and unaffected father (X^H Y) have a 25% chance of a child with haemophilia; only sons can be affected in this cross.',
    practice: 'Give one source of genetic variation during meiosis.',
    pitfalls: 'Assuming a carrier mother always has affected children, and forgetting that fathers pass their X chromosome only to daughters.',
  }),
  b({
    subject: 'life-sciences', grade: 12, topic: 'Genetics & Reproduction',
    title: 'Mendelian patterns and pedigrees',
    summary: 'Solve monohybrid and dihybrid crosses and interpret inheritance patterns.',
    minutes: 15,
    intro: 'Grade 12 genetics asks you to infer genotypes from phenotypes and family histories. State the alleles clearly before you draw a cross.',
    ideas: [
      ['Complete dominance', 'One allele completely masks another, giving a 3 : 1 phenotypic ratio in the F₂ of a heterozygous cross.'],
      ['Codominance and incomplete dominance', 'Codominance expresses both alleles fully (blood group AB); incomplete dominance gives an intermediate phenotype.'],
      ['Pedigree analysis', 'Track whether a trait skips generations (recessive) or appears in every generation (dominant), and test for sex linkage.'],
    ],
    example: 'Crossing two heterozygous tall plants (Tt × Tt): 25% TT, 50% Tt, 25% tt, so 75% are tall.',
    practice: 'In a cross between blood group A (IAi) and blood group B (IBi), list the possible offspring blood groups.',
    pitfalls: 'Writing allele symbols without defining them, and confusing genotype ratio (1 : 2 : 1) with phenotype ratio (3 : 1).',
  }),

  // Life Sciences — Ecology & Evolution
  b({
    subject: 'life-sciences', grade: 10, topic: 'Ecology & Evolution',
    title: 'Ecosystems and energy flow',
    summary: 'Identify roles in ecosystems and explain energy loss between trophic levels.',
    minutes: 12,
    intro: 'An ecosystem is a community plus its physical environment. Energy enters as sunlight and flows in one direction.',
    ideas: [
      ['Trophic levels', 'Producers make food, consumers eat other organisms, and decomposers break down dead matter.'],
      ['Energy loss', 'Only about 10% of energy passes to the next trophic level; the rest is lost as heat and used for life processes.'],
      ['Carrying capacity', 'The maximum population an environment can sustain when resources are limiting.'],
    ],
    example: 'If producers store 10 000 kJ, primary consumers receive roughly 1 000 kJ and secondary consumers roughly 100 kJ.',
    practice: 'State one reason why food chains rarely have more than four or five links.',
    pitfalls: 'Drawing energy pyramids upside down, and saying energy is recycled; nutrients cycle, but energy flows and is lost.',
  }),
  b({
    subject: 'life-sciences', grade: 11, topic: 'Ecology & Evolution',
    title: 'Population ecology and evidence for evolution',
    summary: 'Explain succession, nutrient cycles and evidence from comparative anatomy.',
    minutes: 14,
    intro: 'Populations change as they interact with resources and other species. Over long periods, these interactions help shape species.',
    ideas: [
      ['Eutrophication', 'Excess nutrients cause rapid algal growth; decomposers then use up oxygen, harming aquatic life.'],
      ['Succession', 'Species gradually replace one another over time, from pioneer species to a more stable community.'],
      ['Homologous structures', 'Similar structures with different functions suggest common ancestry; analogous structures do not.'],
    ],
    example: 'A whale flipper and a human arm share the same basic bone pattern, so they are homologous structures.',
    practice: 'Explain why eutrophication can kill fish.',
    pitfalls: 'Calling all similarities evidence of close relatedness; analogous structures evolve independently in response to similar selection pressures.',
  }),
  b({
    subject: 'life-sciences', grade: 12, topic: 'Ecology & Evolution',
    title: 'Speciation and evolutionary evidence',
    summary: 'Distinguish types of speciation and evaluate evidence from fossils, DNA and biogeography.',
    minutes: 14,
    intro: 'Speciation happens when gene flow between populations stops and they diverge. Geography, reproductive isolation and selection all play a role.',
    ideas: [
      ['Allopatric speciation', 'A geographic barrier separates populations; different selection pressures eventually lead to reproductive isolation.'],
      ['Adaptive radiation', 'One ancestral species rapidly diversifies into many species filling different niches, as with Darwin’s finches.'],
      ['Molecular evidence', 'DNA and protein similarities, including mitochondrial DNA, provide evidence for common ancestry and evolutionary relationships.'],
    ],
    example: 'Finches on different islands evolved different beak shapes suited to the seeds available, illustrating adaptive radiation.',
    practice: 'Distinguish between homologous and analogous structures with one example of each.',
    pitfalls: 'Saying an individual “adapts” during its lifetime in an evolutionary sense; evolution acts on heritable variation in populations across generations.',
  }),
]

export function lessonToMarkdown(blueprint: Blueprint): string {
  const ideas = blueprint.ideas.map(([term, text]) => `- **${term}** — ${text}`).join('\n')
  const formulas = LESSON_FORMULAS[slugifyLesson(blueprint)] ?? []
  const formulaSection = formulas.length
    ? `\n\n## Key formulas\n${formulas.map(([label, latex]) => `\n**${label}**\n\n$$\n${latex}\n$$`).join('\n')}`
    : ''
  return `# ${blueprint.title}\n\n## Why this matters\n${blueprint.intro}\n\n## Core ideas\n${ideas}${formulaSection}\n\n## Worked example\n${blueprint.example}\n\n## Check yourself\n${formatMathText(blueprint.practice)}\n\n## Common mistakes\n${blueprint.pitfalls}\n`
}

export function slugifyLesson(blueprint: Blueprint): string {
  return `${blueprint.subject}-g${blueprint.grade}-${blueprint.topic
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')}`
}
