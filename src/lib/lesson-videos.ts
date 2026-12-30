export type LessonVideo = {
  youtubeId: string
  title: string
  channel: string
  duration: string
}

const VIDEOS_BY_TOPIC: Record<string, LessonVideo[]> = {
  'mathematics|Algebra & Number': [
    {
      youtubeId: 'bAerID24QJ0',
      title: 'Algebra: Linear equations 1',
      channel: 'Khan Academy',
      duration: '7:28',
    },
    {
      youtubeId: 'qeByhTF8WEw',
      title: 'Solving quadratic equations by factorising',
      channel: 'The Organic Chemistry Tutor',
      duration: '12:29',
    },
    {
      youtubeId: 'QJuIhRcm9FY',
      title: 'Simultaneous equations using substitution',
      channel: 'Miss Martins Maths and Science',
      duration: '9:26',
    },
  ],
  'mathematics|Functions & Graphs': [
    {
      youtubeId: 'SDtO_XuamHg',
      title: 'Interpreting parabola and straight-line graphs',
      channel: 'M.D.S. Tutoring',
      duration: '15:16',
    },
    {
      youtubeId: '3G5WluJ7LFA',
      title: 'Graphing exponential functions and asymptotes',
      channel: 'The Organic Chemistry Tutor',
      duration: '10:13',
    },
    {
      youtubeId: 'g5_r9bTPPmU',
      title: 'Finding the inverse of a cubic function',
      channel: 'blackpenredpen',
      duration: '2:50',
    },
  ],
  'mathematics|Trigonometry & Geometry': [
    {
      youtubeId: 'PUB0TaZ7bhA',
      title: 'Trigonometry for beginners: SOH CAH TOA',
      channel: 'The Organic Chemistry Tutor',
      duration: '21:52',
    },
    {
      youtubeId: 's9vYb0b0TIw',
      title: 'The sine rule: introduction',
      channel: 'Kevinmathscience',
      duration: '6:00',
    },
    {
      youtubeId: 'SE5SBTgrwH8',
      title: 'Double-angle identities for sin, cos and tan',
      channel: 'The Organic Chemistry Tutor',
      duration: '18:16',
    },
  ],
  'mathematics|Finance, Data & Probability': [
    {
      youtubeId: 'fqDOKz2m5rY',
      title: 'How to calculate simple interest',
      channel: 'Cognito',
      duration: '4:05',
    },
    {
      youtubeId: 'P182Abv3fOk',
      title: 'Compound interest formula explained',
      channel: 'The Organic Chemistry Tutor',
      duration: '22:06',
    },
    {
      youtubeId: 'lWAdPyvm400',
      title: 'Probability: independent and dependent events',
      channel: 'The Organic Chemistry Tutor',
      duration: '10:11',
    },
  ],
  'physics|Mechanics': [
    {
      youtubeId: '0efXaBr_JcU',
      title: "Newton's second law of motion",
      channel: 'FuseSchool',
      duration: '4:47',
    },
    {
      youtubeId: 'E13h1E_Pc00',
      title: 'Impulse and momentum',
      channel: 'Professor Dave Explains',
      duration: '5:15',
    },
    {
      youtubeId: 'aY8z2qO44WA',
      title: 'Kinematics: projectile motion',
      channel: 'Professor Dave Explains',
      duration: '7:06',
    },
  ],
  'physics|Waves & Light': [
    {
      youtubeId: '1DFAy8MXkMA',
      title: 'Transverse and longitudinal waves: calculating wave speed',
      channel: 'Cognito',
      duration: '6:40',
    },
    {
      youtubeId: 'Oh4m8Ees-3Q',
      title: 'Geometric optics: lenses and refraction',
      channel: 'CrashCourse',
      duration: '9:40',
    },
    {
      youtubeId: 'sH5am3Z4QR4',
      title: 'Photoelectric effect: introduction and overview',
      channel: 'Miss Martins Maths and Science',
      duration: '17:45',
    },
  ],
  'physics|Electricity & Magnetism': [
    {
      youtubeId: 'HsLLq6Rm5tU',
      title: "Ohm's law explained: circuit theory basics",
      channel: 'The Engineering Mindset',
      duration: '10:00',
    },
    {
      youtubeId: '8Z0jhQeYDUE',
      title: 'Series and parallel circuits',
      channel: 'FuseSchool',
      duration: '4:56',
    },
    {
      youtubeId: 'GJm-FOMeG4E',
      title: 'Transformers: voltage, current and power calculations',
      channel: 'The Organic Chemistry Tutor',
      duration: '17:11',
    },
  ],
  'physics|Energy & Change': [
    {
      youtubeId: 'DyaVgHGssos',
      title: 'Kinetic energy and potential energy',
      channel: 'The Organic Chemistry Tutor',
      duration: '13:18',
    },
    {
      youtubeId: 'LUHGFLR2p8k',
      title: 'Specific heat capacity and internal energy',
      channel: 'Cognito',
      duration: '5:02',
    },
    {
      youtubeId: 'zVRH9d5PW8g',
      title: 'Work and energy',
      channel: 'Professor Dave Explains',
      duration: '4:57',
    },
  ],
  'life-sciences|Cells & Molecular Life': [
    {
      youtubeId: '6mgkoqcm6Sg',
      title: 'Cell organelles and structures review',
      channel: 'Amoeba Sisters',
      duration: '8:16',
    },
    {
      youtubeId: 'eJ9Zjc-jdys',
      title: 'Cellular respiration',
      channel: 'Amoeba Sisters',
      duration: '8:47',
    },
    {
      youtubeId: 'oefAI2x2CQM',
      title: 'Protein synthesis: transcription and translation',
      channel: 'Amoeba Sisters',
      duration: '8:47',
    },
  ],
  'life-sciences|Human Systems & Homeostasis': [
    {
      youtubeId: '9fxm85Fy4sQ',
      title: 'Circulatory and respiratory systems',
      channel: 'CrashCourse',
      duration: '11:40',
    },
    {
      youtubeId: 'emvHaBiRY8Q',
      title: 'The endocrine system',
      channel: 'Amoeba Sisters',
      duration: '9:24',
    },
    {
      youtubeId: 'h36poEtEbi4',
      title: 'Menstrual cycle: phases and hormonal regulation',
      channel: 'Amoeba Sisters',
      duration: '12:57',
    },
  ],
  'life-sciences|Genetics & Reproduction': [
    {
      youtubeId: '3f_eisNPpnc',
      title: 'Mendelian genetics and Punnett squares',
      channel: 'Professor Dave Explains',
      duration: '14:34',
    },
    {
      youtubeId: 'I-sucvMV0Ng',
      title: 'Meiosis',
      channel: 'Amoeba Sisters',
      duration: '9:52',
    },
    {
      youtubeId: 'CDw4WPng2iE',
      title: 'Genetic engineering',
      channel: 'Amoeba Sisters',
      duration: '8:25',
    },
  ],
  'life-sciences|Ecology & Evolution': [
    {
      youtubeId: 'srpl5YRw-_U',
      title: 'Ecology review: food chains, webs and cycles',
      channel: 'Amoeba Sisters',
      duration: '16:32',
    },
    {
      youtubeId: 'gTYpVAfQNg8',
      title: 'Population ecology: growth and age structure',
      channel: 'Professor Dave Explains',
      duration: '9:56',
    },
    {
      youtubeId: 'GcjgWov7mTM',
      title: 'Introduction to evolution and natural selection',
      channel: 'Khan Academy',
      duration: '17:39',
    },
  ],
}

const SUBJECT_FALLBACKS: Record<string, LessonVideo[]> = {
  mathematics: VIDEOS_BY_TOPIC['mathematics|Algebra & Number']!,
  physics: VIDEOS_BY_TOPIC['physics|Mechanics']!,
  'life-sciences': VIDEOS_BY_TOPIC['life-sciences|Cells & Molecular Life']!,
}

export function getLessonVideos(subject: string, topic: string): LessonVideo[] {
  return VIDEOS_BY_TOPIC[`${subject}|${topic}`] ?? SUBJECT_FALLBACKS[subject] ?? []
}

export function youtubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`
}

export function youtubeEmbedUrl(youtubeId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}`
}

export function youtubeThumbnailUrl(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/hqdefault.jpg`
}
