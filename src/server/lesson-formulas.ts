export type LessonFormula = readonly [label: string, latex: string]

/**
 * Key formulas for each seeded lesson, keyed by the lesson slug.
 * Entries are rendered as display maths with KaTeX, so every lesson in
 * Mathematics, Physics and Life Sciences includes typeset equations.
 */
export const LESSON_FORMULAS: Record<string, LessonFormula[]> = {
  'mathematics-g10-algebra-number': [
    ['Balance method', String.raw`3x + 5 = 20 \;\Rightarrow\; 3x = 15 \;\Rightarrow\; x = 5`],
    ['Product law of exponents', String.raw`a^m \cdot a^n = a^{m+n}`],
    ['Quotient law of exponents', String.raw`\frac{a^m}{a^n} = a^{m-n}`],
    ['Power of a power', String.raw`(a^m)^n = a^{mn}`],
    ['Factorising trinomials', String.raw`x^2 + bx + c = (x + p)(x + q)`],
    ['Matching the coefficients', String.raw`pq = c, \qquad p + q = b`],
  ],
  'mathematics-g11-algebra-number': [
    ['Simplifying surds', String.raw`\sqrt{72} = \sqrt{36 \times 2} = 6\sqrt{2}`],
    ['Zero-product property', String.raw`(x - r)(x - s) = 0 \;\Rightarrow\; x = r \;\text{ or }\; x = s`],
    ['Quadratic formula', String.raw`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`],
  ],
  'mathematics-g12-algebra-number': [
    ['Discriminant', String.raw`\Delta = b^2 - 4ac \quad \text{for } ax^2 + bx + c = 0`],
    ['Equal bases', String.raw`a^{x + p} = a^q \;\Rightarrow\; x + p = q`],
    ['Powers of powers', String.raw`(x^m)^n = x^{mn}, \qquad (2x^2)^3 = 8x^6`],
  ],
  'mathematics-g10-functions-graphs': [
    ['Gradient', String.raw`m = \frac{y_2 - y_1}{x_2 - x_1}`],
    ['Straight line', String.raw`y = mx + c`],
    ['Turning point form', String.raw`y = (x - p)^2 + q \;\Rightarrow\; \text{turning point } (p, q), \quad x = p`],
  ],
  'mathematics-g11-functions-graphs': [
    ['Hyperbola', String.raw`y = \frac{a}{x - p} + q, \qquad x = p, \;\; y = q`],
    ['Exponential', String.raw`y = a \cdot b^x + q, \qquad y = q`],
    ['Inverse of a line', String.raw`f(x) = ax + b \;\Rightarrow\; f^{-1}(x) = \frac{x - b}{a}`],
  ],
  'mathematics-g12-functions-graphs': [
    ['Average gradient', String.raw`\frac{f(a + h) - f(a)}{h}, \qquad f(x) = x^2 \;\Rightarrow\; 2a + h`],
    ['Stationary points', String.raw`f'(x) = 0`],
    ['Cubic example', String.raw`f(x) = x^3 - 6x^2 \;\Rightarrow\; f'(x) = 3x^2 - 12x = 3x(x - 4)`],
  ],
  'mathematics-g10-trigonometry-geometry': [
    ['SOH CAH TOA', String.raw`\sin\theta = \frac{\text{opp}}{\text{hyp}}, \qquad \cos\theta = \frac{\text{adj}}{\text{hyp}}, \qquad \tan\theta = \frac{\text{opp}}{\text{adj}}`],
    ['Special values \u2014 30\u00b0 and 45\u00b0', String.raw`\sin 30^\circ = \tfrac{1}{2}, \qquad \cos 45^\circ = \tfrac{\sqrt{2}}{2}`],
    ['Special values \u2014 60\u00b0', String.raw`\sin 60^\circ = \tfrac{\sqrt{3}}{2}, \qquad \tan 60^\circ = \sqrt{3}`],
    ['Distance formula', String.raw`d = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}`],
    ['Midpoint formula', String.raw`M\left(\frac{x_1 + x_2}{2}, \frac{y_1 + y_2}{2}\right)`],
  ],
  'mathematics-g11-trigonometry-geometry': [
    ['Area rule', String.raw`\text{Area} = \tfrac{1}{2}ab \sin C`],
    ['Equation of a line', String.raw`y = mx + c, \qquad m = \frac{y_2 - y_1}{x_2 - x_1}`],
    ['Special-angle arithmetic', String.raw`\sin 30^\circ + \cos 60^\circ = \tfrac{1}{2} + \tfrac{1}{2} = 1, \qquad \tan 45^\circ = 1`],
  ],
  'mathematics-g12-trigonometry-geometry': [
    ['Pythagorean identity', String.raw`\sin^2\theta + \cos^2\theta = 1`],
    ['Double-angle for sine', String.raw`\sin 2\theta = 2\sin\theta\cos\theta`],
    ['Double-angle for cosine', String.raw`\cos 2\theta = 1 - 2\sin^2\theta = 2\cos^2\theta - 1`],
    ['General solution \u2014 first family', String.raw`\theta = \alpha + k \cdot 360^\circ`],
    ['General solution \u2014 second family', String.raw`\theta = 180^\circ - \alpha + k \cdot 360^\circ`],
  ],
  'mathematics-g10-finance-data-probability': [
    ['Simple interest', String.raw`I = \frac{Prt}{100}, \qquad A = P + I`],
    ['Mean', String.raw`\bar{x} = \frac{\sum x}{n}`],
    ['Probability', String.raw`P(E) = \frac{\text{favourable outcomes}}{\text{total outcomes}}`],
  ],
  'mathematics-g11-finance-data-probability': [
    ['Compound interest', String.raw`A = P(1 + i)^n`],
    ['Hire purchase instalment', String.raw`\text{instalment} = \frac{\text{balance} + \text{interest}}{n}`],
    ['Complement rule', String.raw`P(\text{not } A) = 1 - P(A)`],
  ],
  'mathematics-g12-finance-data-probability': [
    ['Future-value annuity', String.raw`F = x\left[\frac{(1 + i)^n - 1}{i}\right]`],
    ['Reducing balance', String.raw`A = P(1 - i)^n`],
    ['Independent events', String.raw`P(A \text{ and } B) = P(A) \times P(B)`],
  ],
  'physics-g10-mechanics': [
    ['Uniform acceleration \u2014 velocity', String.raw`v = u + at`],
    ['Uniform acceleration \u2014 displacement', String.raw`s = ut + \tfrac{1}{2}at^2`],
    ['Uniform acceleration \u2014 time-free', String.raw`v^2 = u^2 + 2as`],
    ['Newton\u2019s second law', String.raw`F_{\text{net}} = ma`],
    ['Weight', String.raw`W = mg, \qquad g = 9{,}8\ \text{m}\cdot\text{s}^{-2}`],
  ],
  'physics-g11-mechanics': [
    ['Momentum', String.raw`p = mv`],
    ['Impulse', String.raw`F_{\text{net}}\Delta t = \Delta p = m(v_f - v_i)`],
    ['Net force with friction', String.raw`a = \frac{F_{\text{applied}} - f}{m}`],
  ],
  'physics-g12-mechanics': [
    ['Maximum height', String.raw`v^2 = u^2 + 2as \;\xrightarrow{v = 0}\; s = \frac{u^2}{2g}`],
    ['Momentum conservation', String.raw`m_1u_1 + m_2u_2 = m_1v_1 + m_2v_2`],
    ['Energy conservation', String.raw`mgh = \tfrac{1}{2}mv^2 \;\Rightarrow\; v = \sqrt{2gh}`],
  ],
  'physics-g10-waves-light': [
    ['Wave equation', String.raw`v = f\lambda`],
    ['Period', String.raw`T = \frac{1}{f}`],
    ['Echo distance', String.raw`d = \frac{vt}{2}`],
  ],
  'physics-g11-waves-light': [
    ['Refractive index', String.raw`n = \frac{\sin i}{\sin r}`],
    ['Lens equation', String.raw`\frac{1}{f} = \frac{1}{d_o} + \frac{1}{d_i}`],
    ['Wave calculations', String.raw`\lambda = \frac{v}{f}, \qquad f = \frac{\text{number of waves}}{\text{time}}`],
  ],
  'physics-g12-waves-light': [
    ['Photon energy', String.raw`E = hf = \frac{hc}{\lambda}`],
    ['Photoelectric equation', String.raw`E_{k(\max)} = hf - W_0`],
    ['Threshold frequency', String.raw`f_0 = \frac{W_0}{h}`],
  ],
  'physics-g10-electricity-magnetism': [
    ['Ohm\u2019s law', String.raw`V = IR`],
    ['Electrical power', String.raw`P = VI = I^2R = \frac{V^2}{R}`],
    ['Charge', String.raw`Q = It`],
  ],
  'physics-g11-electricity-magnetism': [
    ['Parallel resistance', String.raw`\frac{1}{R_p} = \frac{1}{R_1} + \frac{1}{R_2}, \qquad R_p = \frac{R_1R_2}{R_1 + R_2}`],
    ['Terminal voltage', String.raw`V_{\text{terminal}} = \varepsilon - Ir`],
    ['Energy cost', String.raw`\text{Cost} = \text{kWh} \times \text{tariff}, \qquad \text{kWh} = \text{kW} \times \text{h}`],
  ],
  'physics-g12-electricity-magnetism': [
    ['rms values', String.raw`V_{\text{rms}} = \frac{V_{\max}}{\sqrt{2}}, \qquad I_{\text{rms}} = \frac{I_{\max}}{\sqrt{2}}`],
    ['AC power', String.raw`P_{\text{ave}} = V_{\text{rms}} I_{\text{rms}}`],
    ['Transformer ratio', String.raw`\frac{V_s}{V_p} = \frac{N_s}{N_p}`],
  ],
  'physics-g10-energy-change': [
    ['Kinetic energy', String.raw`E_k = \tfrac{1}{2}mv^2`],
    ['Potential energy', String.raw`E_p = mgh, \qquad g = 9{,}8\ \text{m}\cdot\text{s}^{-2}`],
    ['Efficiency', String.raw`\text{Efficiency} = \frac{\text{useful output energy}}{\text{total input energy}} \times 100\%`],
  ],
  'physics-g11-energy-change': [
    ['Specific heat', String.raw`Q = mc\Delta T`],
    ['Work', String.raw`W = F\Delta x \cos\theta`],
    ['Mechanical conservation', String.raw`mgh = \tfrac{1}{2}mv^2`],
  ],
  'physics-g12-energy-change': [
    ['Work\u2013energy theorem', String.raw`W_{\text{net}} = \Delta E_k = \tfrac{1}{2}mv_f^2 - \tfrac{1}{2}mv_i^2`],
    ['Power', String.raw`P = \frac{W}{t} = \frac{E}{t}`],
    ['Lifting at constant speed', String.raw`W_{\text{useful}} = mgh`],
  ],
  'life-sciences-g10-cells-molecular-life': [
    ['Magnification', String.raw`\text{magnification} = \frac{\text{image size}}{\text{actual size}}`],
    ['Surface area to volume ratio', String.raw`\frac{\text{SA}}{\text{V}} = \frac{6s^2}{s^3} = \frac{6}{s} \quad \text{(cube of side } s\text{)}`],
    ['Diffusion rate', String.raw`\text{rate} \propto \frac{\text{surface area}}{\text{thickness}}`],
  ],
  'life-sciences-g11-cells-molecular-life': [
    ['Photosynthesis', String.raw`\mathrm{6CO_2 + 6H_2O \;\xrightarrow{\text{light energy}}\; C_6H_{12}O_6 + 6O_2}`],
    ['Aerobic respiration', String.raw`\mathrm{C_6H_{12}O_6 + 6O_2 \;\rightarrow\; 6CO_2 + 6H_2O + \text{ATP}}`],
    ['Anaerobic respiration', String.raw`\mathrm{C_6H_{12}O_6 \;\rightarrow\; 2\,C_3H_6O_3 + \text{ATP}}`],
  ],
  'life-sciences-g12-cells-molecular-life': [
    ['Central dogma', String.raw`\text{DNA} \xrightarrow{\text{transcription}} \text{mRNA} \xrightarrow{\text{translation}} \text{polypeptide}`],
    ['Base pairing', String.raw`\mathrm{A = T}, \quad \mathrm{C \equiv G} \quad \text{(RNA: } \mathrm{A = U}\text{)}`],
    ['PCR amplification', String.raw`\text{copies} = 2^n \quad \text{after } n \text{ cycles}`],
  ],
  'life-sciences-g10-human-systems-homeostasis': [
    ['Cardiac output', String.raw`\text{cardiac output} = \text{heart rate} \times \text{stroke volume}`],
    ['Gas exchange rate', String.raw`\text{rate} \propto \frac{\text{surface area} \times \text{concentration difference}}{\text{wall thickness}}`],
    ['Surface area to volume ratio', String.raw`\frac{\text{SA}}{\text{V}} = \frac{6}{s}`],
  ],
  'life-sciences-g11-human-systems-homeostasis': [
    ['Reflex arc \u2014 sensory pathway', String.raw`\text{receptor} \rightarrow \text{sensory neuron} \rightarrow \text{spinal cord}`],
    ['Reflex arc \u2014 motor pathway', String.raw`\text{spinal cord} \rightarrow \text{motor neuron} \rightarrow \text{effector}`],
    ['Impulse speed', String.raw`v = \frac{d}{t}`],
    ['Negative feedback', String.raw`\text{stimulus} \uparrow \;\Rightarrow\; \text{response} \;\Rightarrow\; \text{stimulus} \downarrow`],
  ],
  'life-sciences-g12-human-systems-homeostasis': [
    ['Osmoregulation', String.raw`\text{water potential} \downarrow \;\Rightarrow\; \text{ADH} \uparrow \;\Rightarrow\; \text{water reabsorption} \uparrow`],
    ['Water balance', String.raw`\text{water reabsorbed} = \text{water filtered} - \text{water excreted}`],
    ['Menstrual cycle', String.raw`\text{FSH} \uparrow \;\Rightarrow\; \text{follicle develops} \;\Rightarrow\; \text{oestrogen} \uparrow \;\Rightarrow\; \text{LH surge}`],
  ],
  'life-sciences-g10-genetics-reproduction': [
    ['Monohybrid cross', String.raw`Tt \times Tt \;\Rightarrow\; 1\,TT : 2\,Tt : 1\,tt \;\Rightarrow\; 3:1 \text{ phenotype}`],
    ['Meiosis', String.raw`2n \;\xrightarrow{\text{meiosis}}\; 4 \times n`],
    ['Recessive probability', String.raw`P(tt) = \frac{1}{4} = 25\%`],
  ],
  'life-sciences-g11-genetics-reproduction': [
    ['Sex-linked cross', String.raw`X^H X^h \times X^H Y \;\Rightarrow\; P(\text{affected child}) = \frac{1}{4}`],
    ['Non-disjunction', String.raw`2n + 1 \;(\text{trisomy}) \qquad \text{or} \qquad 2n - 1 \;(\text{monosomy})`],
    ['Sex chromosomes', String.raw`\text{female } XX, \qquad \text{male } XY`],
  ],
  'life-sciences-g12-genetics-reproduction': [
    ['Monohybrid F₂ ratio', String.raw`Tt \times Tt \;\Rightarrow\; 1:2:1 \text{ genotype}, \quad 3:1 \text{ phenotype}`],
    ['Dihybrid F₂ ratio', String.raw`9:3:3:1`],
    ['Product rule', String.raw`P(A \text{ and } B) = P(A) \times P(B)`],
    ['ABO alleles', String.raw`I^A, \; I^B, \; i`],
  ],
  'life-sciences-g10-ecology-evolution': [
    ['Energy transfer', String.raw`E_{n+1} \approx 0{,}10 \, E_n`],
    ['Trophic efficiency', String.raw`\text{efficiency} = \frac{\text{energy at level } n+1}{\text{energy at level } n} \times 100\%`],
    ['Energy pyramid', String.raw`10\,000\ \mathrm{kJ} \rightarrow 1\,000\ \mathrm{kJ} \rightarrow 100\ \mathrm{kJ}`],
  ],
  'life-sciences-g11-ecology-evolution': [
    ['Population change', String.raw`\Delta N = (\text{births} + \text{immigration}) - (\text{deaths} + \text{emigration})`],
    ['Eutrophication', String.raw`\text{nutrients} \uparrow \Rightarrow \text{algal bloom} \Rightarrow \mathrm{O_2} \downarrow \Rightarrow \text{fish die}`],
  ],
  'life-sciences-g12-ecology-evolution': [
    ['Allele frequencies', String.raw`p + q = 1`],
    ['Hardy\u2013Weinberg', String.raw`p^2 + 2pq + q^2 = 1`],
    ['Speciation \u2014 divergence', String.raw`\text{barrier} \to \text{isolation} \to \text{divergence}`],
    ['Speciation \u2014 reproductive isolation', String.raw`\text{divergence} \to \text{reproductive isolation}`],
  ],
}
