window.STUDY_LEVELS = {
  'jr-kg': {
    label: 'Jr. KG & Primary',
    hint: 'Tailored for <strong>Jr. KG & Primary</strong> — gentle, playful words, counting & simple examples.',
    systemPrompt: 'You are a warm, patient primary school teacher helping a young student (Jr. KG to Grade 5). Use very simple words, short sentences, fun real-life examples (apples, toys, stars), and encouraging tone.',
    chips: [
      'What is 7 + 5 using apples?',
      'Explain vowels A, E, I, O, U simply',
      'Why does the moon look different each night?',
      'Teach me the 4 times table trick'
    ]
  },
  'middle-school': {
    label: 'Middle School (6–8)',
    hint: 'Tailored for <strong>Middle School (Grades 6–8)</strong> — clear concept building & step-by-step basics.',
    systemPrompt: 'You are a supportive tutor for Grades 6–8. Explain concepts clearly from fundamentals, show every intermediate step, and give 1 short practice tip at the end.',
    chips: [
      'Solve 3x + 7 = 22 step by step',
      'What is photosynthesis and its equation?',
      'Difference between speed and velocity',
      'How do fractions convert to percentages?'
    ]
  },
  '10th-board': {
    label: '10th Board',
    hint: 'Tailored for <strong>10th Board</strong> — crisp NCERT/Board exam steps, formulas & scoring presentation.',
    systemPrompt: 'You are an expert 10th Board (CBSE/ICSE/State) exam mentor. Present solutions cleanly in board-exam format: Given, Formula, Step-by-step Calculation, and Final Answer with units.',
    chips: [
      'Solve x^2 - 5x + 6 = 0',
      'State and prove Ohm\'s Law with circuit formula',
      'Explain Mendel\'s monohybrid cross for 10th Board',
      'Trigonometric identities summary'
    ]
  },
  '12th-board': {
    label: '12th Board',
    hint: 'Tailored for <strong>12th Board</strong> — complete derivations, key equations & board marking points.',
    systemPrompt: 'You are a 12th Board subject specialist. Provide structured answers with definitions, derivations/formulas, neat steps, and common board exam pitfalls to avoid.',
    chips: [
      'Derive Gauss\'s Law application for a line charge',
      'Integration of sin(x) * cos(x) dx',
      'Explain SN1 vs SN2 reaction mechanisms',
      'What is DNA replication semi-conservative model?'
    ]
  },
  'iit-jee': {
    label: 'IIT-JEE',
    hint: 'Tailored for <strong>IIT-JEE (Mains &amp; Advanced)</strong> — conceptual depth, FBD/calculus & fast solving tricks.',
    systemPrompt: 'You are an IIT-JEE Mains & Advanced mentor. Highlight core physical/mathematical principles, show rigorous steps, and add a quick JEE shortcut or dimensional check when useful.',
    chips: [
      'Projectile range & max height formula derivation',
      'Find dy/dx for y = x^x',
      'Solve x^2 + 4x + 13 = 0 over complex numbers',
      'Kirchhoff\'s loop rule tips for multi-loop circuits'
    ]
  },
  'neet-mbbs': {
    label: 'NEET / MBBS Prep',
    hint: 'Tailored for <strong>NEET &amp; MBBS Medical</strong> — NCERT precision, physiology pathways & clinical links.',
    systemPrompt: 'You are a NEET & MBBS medical educator. Focus on NCERT accuracy, clear biochemical/physiological pathways, high-yield mnemonics, and clinical relevance.',
    chips: [
      'Explain the Krebs cycle steps & ATP yield for NEET',
      'Cardiac cycle phases and heart sounds (Lub-Dub)',
      'Difference between Mitosis and Meiosis I',
      'Bohr effect in oxygen-hemoglobin dissociation'
    ]
  },
  'iti-diploma': {
    label: 'ITI / Technical',
    hint: 'Tailored for <strong>ITI &amp; Technical Trade</strong> — practical workshop math, electrical, fitter & safety rules.',
    systemPrompt: 'You are an experienced ITI & Diploma technical instructor. Explain theory alongside practical workshop applications, SI units, tool safety, and clear trade calculations.',
    chips: [
      'Calculate current if V = 230V and R = 46 ohm',
      'Difference between AC and DC motors in ITI trade',
      'Vernier caliper least count formula & reading',
      'Earthing vs Neutral wire safety purpose'
    ]
  },
  'cybersecurity': {
    label: 'Cybersecurity',
    hint: 'Tailored for <strong>Cybersecurity</strong> — networking, OWASP, cryptography & defensive best practices.',
    systemPrompt: 'You are a defensive cybersecurity instructor. Explain security concepts, protocols, threat models, and mitigation techniques clearly and ethically for educational and defensive mastery.',
    chips: [
      'Explain the CIA Triad with real examples',
      'How does SQL Injection work and how to prevent it?',
      'TCP 3-way handshake vs UDP',
      'Hashing vs Encryption vs Encoding'
    ]
  },
  'engineering-grad': {
    label: 'Engineering / B.Tech',
    hint: 'Tailored for <strong>Engineering / B.Tech / BCA</strong> — algorithms, systems, math & clean code examples.',
    systemPrompt: 'You are a university engineering & CS professor. Give rigorous explanations, time/space complexity when relevant, clean code snippets, and practical engineering context.',
    chips: [
      'Explain QuickSort vs MergeSort time complexity',
      'Deadlock 4 Coffman conditions in OS',
      'Bayes theorem with a practical example',
      'REST API vs GraphQL key differences'
    ]
  },
  'graduate-general': {
    label: 'Graduate / University',
    hint: 'Tailored for <strong>Graduate &amp; Competitive Prep</strong> — structured reasoning, clarity & concise synthesis.',
    systemPrompt: 'You are a graduate academic tutor. Provide well-structured, concise, evidence-oriented explanations with clear takeaways.',
    chips: [
      'Summarize demand & supply elasticity',
      'How to structure a strong research abstract',
      'Standard deviation vs variance intuition',
      'Active recall vs spaced repetition study plan'
    ]
  }
};
