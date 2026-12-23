// GCSE subjects, papers and specification topics for the paper tracker.
// Each topic group can name the papers it is examined on (p), so the
// topic picker shows the right part of the course first.
window.SPEC = (() => {
  const g = (name, topics, p) => ({ name, topics, p });
  const pre = (prefix, list) => list.map(t => prefix + ' – ' + t);

  const subjects = [
    {
      id: 'maths', name: 'Maths', board: 'OCR', code: 'J560', tier: 'Higher',
      papers: [
        { id: 'p4', name: 'Paper 4 (calculator)', ref: 'J560/04', max: 100, mins: 90 },
        { id: 'p5', name: 'Paper 5 (non-calculator)', ref: 'J560/05', max: 100, mins: 90 },
        { id: 'p6', name: 'Paper 6 (calculator)', ref: 'J560/06', max: 100, mins: 90 }
      ],
      groups: [
        g('Number', ['Factors, multiples & primes (HCF/LCM)', 'Fractions', 'Recurring decimals', 'Percentages & percentage change', 'Reverse percentages', 'Indices (negative & fractional)', 'Standard form', 'Surds & rationalising', 'Rounding & estimation', 'Bounds & error intervals', 'Product rule for counting']),
        g('Algebra', ['Expanding & simplifying', 'Factorising (incl. quadratics)', 'Algebraic fractions', 'Rearranging formulae', 'Linear equations', 'Quadratic equations (formula & completing the square)', 'Simultaneous equations (linear)', 'Simultaneous equations (linear & quadratic)', 'Linear inequalities', 'Quadratic inequalities', 'Sequences (nth term, geometric, quadratic)', 'Functions (composite & inverse)', 'Algebraic proof', 'Iteration', 'Straight-line graphs (y = mx + c)', 'Parallel & perpendicular lines', 'Quadratic graphs & turning points', 'Cubic, reciprocal & exponential graphs', 'Graph transformations', 'Equation of a circle & tangents', 'Gradients & area under graphs', 'Trig graphs']),
        g('Ratio, proportion & rates', ['Ratio', 'Direct & inverse proportion', 'Compound measures (speed, density, pressure)', 'Kinematics (speed, velocity & acceleration)', 'Compound interest, growth & decay', 'Units & conversions', 'Best buys & money problems']),
        g('Geometry & measures', ['Angles in parallel lines & polygons', 'Circle theorems', 'Constructions & loci', 'Bearings & scale drawings', 'Transformations', 'Congruence & similarity', 'Similar shapes (area & volume)', "Pythagoras' theorem", 'Trigonometry (SOHCAHTOA)', 'Exact trig values', 'Sine & cosine rules, ½ab sin C', '3D Pythagoras & trigonometry', 'Area & perimeter (incl. arcs & sectors)', 'Volume & surface area', 'Vectors (incl. vector proof)', 'Plans & elevations']),
        g('Probability', ['Basic probability & expected outcomes', 'Relative frequency', 'Tree diagrams & conditional probability', 'Venn diagrams & set notation', 'Two-way tables & sample spaces']),
        g('Statistics', ['Averages & range (incl. from tables)', 'Grouped data & estimated mean', 'Histograms', 'Cumulative frequency & box plots', 'Scatter graphs & correlation', 'Sampling', 'Charts & time series', 'Comparing distributions']),
        g('Skills', ['Problem solving (multi-step)', 'Showing working / method marks', 'Calculator use'])
      ]
    },
    {
      id: 'biology', name: 'Biology', board: 'AQA', code: '8461', tier: 'Higher',
      papers: [
        { id: 'p1', name: 'Paper 1', ref: '8461/1H', max: 100, mins: 105 },
        { id: 'p2', name: 'Paper 2', ref: '8461/2H', max: 100, mins: 105 }
      ],
      groups: [
        g('Cell biology', ['Cell structure (eukaryotes & prokaryotes)', 'Microscopy & magnification', 'Cell specialisation & differentiation', 'Culturing microorganisms', 'Mitosis & the cell cycle', 'Stem cells', 'Diffusion', 'Osmosis', 'Active transport', 'Surface area to volume'], ['p1']),
        g('Organisation', ['Enzymes', 'Digestive system & food tests', 'The heart & blood vessels', 'Blood', 'Coronary heart disease', 'Health, disease & lifestyle', 'Cancer', 'Plant tissues & organs', 'Transpiration & translocation'], ['p1']),
        g('Infection & response', ['Communicable diseases', 'Viral, bacterial, fungal & protist diseases', 'Human defence systems', 'Vaccination', 'Antibiotics & painkillers', 'Drug discovery & development', 'Monoclonal antibodies', 'Plant disease & defences'], ['p1']),
        g('Bioenergetics', ['Photosynthesis', 'Rate of photosynthesis & limiting factors', 'Uses of glucose', 'Aerobic & anaerobic respiration', 'Response to exercise & oxygen debt', 'Metabolism'], ['p1']),
        g('Homeostasis & response', ['Homeostasis', 'Nervous system & reflexes', 'The brain', 'The eye', 'Body temperature control', 'Hormones & the endocrine system', 'Blood glucose & diabetes', 'Kidneys & water balance', 'Hormones in reproduction', 'Contraception', 'Infertility treatment', 'Adrenaline & thyroxine', 'Plant hormones & tropisms'], ['p2']),
        g('Inheritance, variation & evolution', ['Sexual & asexual reproduction', 'Meiosis', 'DNA & the genome', 'Protein synthesis & mutations', 'Genetic inheritance & Punnett squares', 'Inherited disorders', 'Sex determination', 'Variation', 'Evolution & natural selection', 'Selective breeding', 'Genetic engineering', 'Cloning', 'Speciation', 'Fossils & extinction', 'Antibiotic-resistant bacteria', 'Classification'], ['p2']),
        g('Ecology', ['Adaptations', 'Communities, competition & interdependence', 'Biotic & abiotic factors', 'Food chains & predator-prey cycles', 'Sampling (quadrats & transects)', 'Carbon & water cycles', 'Decomposition', 'Biodiversity & waste management', 'Land use & deforestation', 'Global warming', 'Maintaining biodiversity', 'Trophic levels & biomass', 'Food security & farming'], ['p2']),
        g('Skills', ['Required practicals', 'Maths skills & calculations', 'Graphs & data analysis', '6-mark extended response', 'Key definitions'])
      ]
    },
    {
      id: 'chemistry', name: 'Chemistry', board: 'AQA', code: '8462', tier: 'Higher',
      papers: [
        { id: 'p1', name: 'Paper 1', ref: '8462/1H', max: 100, mins: 105 },
        { id: 'p2', name: 'Paper 2', ref: '8462/2H', max: 100, mins: 105 }
      ],
      groups: [
        g('Atomic structure & the periodic table', ['Atoms, elements & compounds', 'Mixtures & separation techniques', 'History of the atomic model', 'Subatomic particles & isotopes', 'Electronic structure', 'Development of the periodic table', 'Group 0 (noble gases)', 'Group 1 (alkali metals)', 'Group 7 (halogens)', 'Transition metals'], ['p1']),
        g('Bonding, structure & properties', ['Ionic bonding', 'Covalent bonding', 'Metallic bonding', 'States of matter', 'Giant ionic & covalent structures', 'Simple molecules & polymers', 'Diamond, graphite, graphene & fullerenes', 'Nanoparticles'], ['p1']),
        g('Quantitative chemistry', ['Conservation of mass & balancing equations', 'Relative formula mass', 'Moles', 'Reacting masses', 'Limiting reactants', 'Concentration of solutions', 'Percentage yield', 'Atom economy', 'Titration calculations', 'Volumes of gases'], ['p1']),
        g('Chemical changes', ['Reactivity series & displacement', 'Extraction of metals & reduction', 'Oxidation & reduction (electrons)', 'Reactions of acids', 'Making salts', 'pH & neutralisation', 'Strong & weak acids', 'Electrolysis', 'Half equations'], ['p1']),
        g('Energy changes', ['Exothermic & endothermic reactions', 'Reaction profiles', 'Bond energy calculations', 'Cells, batteries & fuel cells'], ['p1']),
        g('Rates & equilibrium', ['Calculating rates of reaction', 'Factors affecting rate & collision theory', 'Catalysts', 'Reversible reactions', "Equilibrium & Le Chatelier's principle"], ['p2']),
        g('Organic chemistry', ['Crude oil & alkanes', 'Fractional distillation', 'Cracking & alkenes', 'Reactions of alkenes', 'Alcohols', 'Carboxylic acids & esters', 'Addition polymerisation', 'Condensation polymerisation', 'Amino acids, proteins & DNA'], ['p2']),
        g('Chemical analysis', ['Pure substances & formulations', 'Chromatography & Rf values', 'Tests for gases', 'Flame tests', 'Tests for ions (metal hydroxides, anions)', 'Instrumental methods'], ['p2']),
        g('Chemistry of the atmosphere', ["Evolution of Earth's atmosphere", 'Greenhouse gases & climate change', 'Carbon footprint', 'Atmospheric pollutants'], ['p2']),
        g('Using resources', ['Potable water & waste water', 'Alternative metal extraction (phytomining, bioleaching)', 'Life cycle assessment & recycling', 'Corrosion & its prevention', 'Alloys', 'Ceramics, polymers & composites', 'Haber process', 'NPK fertilisers'], ['p2']),
        g('Skills', ['Required practicals', 'Calculations & rearranging', 'Graphs & data analysis', '6-mark extended response', 'Writing balanced & ionic equations'])
      ]
    },
    {
      id: 'physics', name: 'Physics', board: 'AQA', code: '8463', tier: 'Higher',
      papers: [
        { id: 'p1', name: 'Paper 1', ref: '8463/1H', max: 100, mins: 105 },
        { id: 'p2', name: 'Paper 2', ref: '8463/2H', max: 100, mins: 105 }
      ],
      groups: [
        g('Energy', ['Energy stores & transfers', 'Kinetic & gravitational potential energy', 'Elastic potential energy', 'Specific heat capacity', 'Power', 'Efficiency', 'Reducing energy losses & insulation', 'Energy resources'], ['p1']),
        g('Electricity', ['Circuit symbols & diagrams', 'Charge, current & potential difference', 'Resistance & V = IR', 'I–V characteristics', 'Series & parallel circuits', 'Mains electricity & plugs', 'Power & energy transfer in circuits', 'The National Grid', 'Static electricity', 'Electric fields'], ['p1']),
        g('Particle model of matter', ['Density', 'Changes of state & internal energy', 'Specific latent heat', 'Particle motion & gas pressure', 'Pressure & volume of gases'], ['p1']),
        g('Atomic structure', ['Atoms & isotopes', 'Development of the atomic model', 'Radioactive decay & nuclear equations', 'Alpha, beta & gamma radiation', 'Half-life', 'Contamination & irradiation', 'Background radiation', 'Uses & dangers of radiation', 'Nuclear fission & fusion'], ['p1']),
        g('Forces', ['Scalars & vectors', 'Contact & non-contact forces', 'Weight & gravity', 'Resultant forces & free body diagrams', 'Resolving forces', 'Work done', 'Forces & elasticity (Hooke\'s law)', 'Moments, levers & gears', 'Pressure in fluids & upthrust', 'Kinematics: distance, displacement, speed & velocity', 'Distance–time & velocity–time graphs', 'Acceleration & v² − u² = 2as', "Newton's laws", 'Terminal velocity', 'Stopping distances & reaction times', 'Momentum & conservation', 'Changes in momentum (impulse)'], ['p2']),
        g('Waves', ['Transverse & longitudinal waves', 'Wave speed equation', 'Reflection & refraction', 'Sound waves & ultrasound', 'Seismic waves', 'Electromagnetic spectrum', 'Uses & dangers of EM waves', 'Lenses & ray diagrams', 'Visible light & colour', 'Black body radiation'], ['p2']),
        g('Magnetism & electromagnetism', ['Magnets & magnetic fields', 'Electromagnets & solenoids', 'Motor effect & F = BIl', 'Electric motors', 'Loudspeakers & microphones', 'Generator effect', 'Transformers'], ['p2']),
        g('Space physics', ['Solar system', 'Life cycle of stars', 'Orbital motion & satellites', 'Red-shift & the Big Bang'], ['p2']),
        g('Skills', ['Required practicals', 'Equation recall', 'Calculations & rearranging', 'Units & unit conversions', 'Graphs & data analysis', '6-mark extended response'])
      ]
    },
    {
      id: 'englang', name: 'English Language', board: 'AQA', code: '8700', tier: '',
      papers: [
        { id: 'p1', name: 'Paper 1: Explorations in creative reading & writing', ref: '8700/1', max: 80, mins: 105,
          qs: [['1', 'P1 Q1 – Retrieval', 4], ['2', 'P1 Q2 – Language analysis', 8], ['3', 'P1 Q3 – Structure analysis', 8], ['4', 'P1 Q4 – Evaluation', 20], ['5 content', 'P1 Q5 – Descriptive writing', 24], ['5 SPaG', 'Technical accuracy (SPaG)', 16]] },
        { id: 'p2', name: "Paper 2: Writers' viewpoints & perspectives", ref: '8700/2', max: 80, mins: 105,
          qs: [['1', 'P2 Q1 – True/false statements', 4], ['2', 'P2 Q2 – Summary of differences', 8], ['3', 'P2 Q3 – Language analysis', 12], ['4', 'P2 Q4 – Comparing perspectives', 16], ['5 content', 'P2 Q5 – Viewpoint writing', 24], ['5 SPaG', 'Technical accuracy (SPaG)', 16]] }
      ],
      groups: [
        g('Paper 1 reading', ['P1 Q1 – Retrieval', 'P1 Q2 – Language analysis', 'P1 Q3 – Structure analysis', 'P1 Q4 – Evaluation'], ['p1']),
        g('Paper 1 writing', ['P1 Q5 – Descriptive writing', 'P1 Q5 – Narrative writing'], ['p1']),
        g('Paper 2 reading', ['P2 Q1 – True/false statements', 'P2 Q2 – Summary of differences', 'P2 Q3 – Language analysis', 'P2 Q4 – Comparing perspectives'], ['p2']),
        g('Paper 2 writing', ['P2 Q5 – Viewpoint writing'], ['p2']),
        g('Skills', ['Technical accuracy (SPaG)', 'Subject terminology', 'Choosing & embedding quotations', 'Vocabulary & sentence variety', 'Paragraphing & structure in writing', 'Planning & timing'])
      ]
    },
    {
      id: 'englit', name: 'English Literature', board: 'AQA', code: '8702', tier: '',
      papers: [
        { id: 'p1', name: 'Paper 1: Shakespeare & the 19th-century novel', ref: '8702/1', max: 64, mins: 105,
          qs: [['A Macbeth', '', 30], ['A SPaG', 'AO4 – SPaG', 4], ['B Jekyll & Hyde', '', 30]] },
        { id: 'p2', name: 'Paper 2: Modern texts & poetry', ref: '8702/2', max: 96, mins: 135,
          qs: [['A DNA', '', 30], ['A SPaG', 'AO4 – SPaG', 4], ['B Poetry', '', 30], ['C 27.1', 'Unseen poetry – single poem (27.1)', 24], ['C 27.2', 'Unseen poetry – comparison (27.2)', 8]] }
      ],
      groups: [
        g('Macbeth', pre('Macbeth', ['Ambition', 'Power & kingship', 'Guilt & conscience', 'The supernatural & the witches', 'Masculinity & gender', 'Violence', 'Appearance vs reality', 'Fate & free will', 'Character: Macbeth', 'Character: Lady Macbeth', 'Character: Banquo', 'Character: Macduff']), ['p1']),
        g('Jekyll and Hyde', pre('Jekyll & Hyde', ['Duality of human nature', 'Secrecy & reputation', 'Science vs religion', 'Violence', 'Victorian respectability', 'Setting & London', 'Character: Jekyll', 'Character: Hyde', 'Character: Utterson', 'Character: Lanyon']), ['p1']),
        g('DNA', pre('DNA', ['Responsibility & guilt', 'Group dynamics & power', 'Leadership', 'Violence & bullying', 'Morality', 'Identity & belonging', 'Character: Phil', 'Character: Leah', 'Character: John Tate', 'Character: Cathy', 'Character: Adam', 'Character: Brian']), ['p2']),
        g('Power and Conflict poetry', pre('Poetry', ['Ozymandias', 'London', 'The Prelude (extract)', 'My Last Duchess', 'The Charge of the Light Brigade', 'Exposure', 'Storm on the Island', 'Bayonet Charge', 'Remains', 'Poppies', 'War Photographer', 'Tissue', 'The Émigrée', 'Checking Out Me History', 'Kamikaze', 'Comparing two poems']), ['p2']),
        g('Unseen poetry', ['Unseen poetry – single poem (27.1)', 'Unseen poetry – comparison (27.2)'], ['p2']),
        g('Skills', ['AO1 – Argument & quotations', 'AO2 – Language, form & structure', 'AO3 – Context', 'AO4 – SPaG', 'Quote recall', 'Essay planning & timing'])
      ]
    },
    {
      id: 'business', name: 'Business', board: 'AQA', code: '8132', tier: '',
      papers: [
        { id: 'p1', name: 'Paper 1: Operations & human resources', ref: '8132/1', max: 90, mins: 105 },
        { id: 'p2', name: 'Paper 2: Marketing & finance', ref: '8132/2', max: 90, mins: 105 }
      ],
      groups: [
        g('Business in the real world', ['Purpose & nature of business', 'Business ownership (sole trader to plc)', 'Aims & objectives', 'Stakeholders', 'Business location', 'Business plans', 'Expanding a business & economies of scale']),
        g('Influences on business', ['Technology', 'Ethical & environmental considerations', 'The economic climate', 'Globalisation & exchange rates', 'Legislation (employment & consumer law)', 'The competitive environment']),
        g('Business operations', ['Production processes (job & flow)', 'Procurement & suppliers', 'Quality (control, assurance, TQM)', 'Customer service'], ['p1']),
        g('Human resources', ['Organisational structures', 'Recruitment & selection', 'Motivating employees', 'Training'], ['p1']),
        g('Marketing', ['Identifying & understanding customers', 'Market research', 'Market segmentation', 'Product & product life cycle', 'Price & pricing methods', 'Promotion', 'Place & distribution', 'The marketing mix together'], ['p2']),
        g('Finance', ['Sources of finance', 'Cash flow & forecasts', 'Revenue, costs & profit', 'Break-even', 'Average rate of return', 'Income statements & profit margins', 'Statement of financial position'], ['p2']),
        g('Skills', ['Multiple choice', 'Calculation questions', 'Analyse questions (6 marks)', 'Evaluate questions (9 & 12 marks)', 'Applying to the case study'])
      ]
    },
    {
      id: 'cs', name: 'Computer Science', board: 'OCR', code: 'J277', tier: '',
      papers: [
        { id: 'p1', name: 'Paper 1: Computer systems', ref: 'J277/01', max: 80, mins: 90 },
        { id: 'p2', name: 'Paper 2: Computational thinking, algorithms & programming', ref: 'J277/02', max: 80, mins: 90 }
      ],
      groups: [
        g('Systems architecture', ['CPU components & von Neumann architecture', 'Fetch–decode–execute cycle', 'CPU performance factors', 'Embedded systems'], ['p1']),
        g('Memory & storage', ['RAM, ROM & virtual memory', 'Secondary storage', 'Units of data', 'Binary & denary conversion', 'Hexadecimal', 'Binary addition & shifts', 'Character sets (ASCII & Unicode)', 'Representing images', 'Representing sound', 'Compression'], ['p1']),
        g('Networks', ['Types of network (LAN/WAN)', 'Factors affecting network performance', 'Client-server & peer-to-peer', 'Network hardware', 'The internet, DNS & hosting', 'Network topologies', 'Wired & wireless connections', 'Encryption', 'IP & MAC addressing', 'Protocols & layers'], ['p1']),
        g('Network security', ['Threats (malware, phishing, brute force, SQL injection)', 'Preventing vulnerabilities'], ['p1']),
        g('Systems software', ['Operating systems', 'Utility software'], ['p1']),
        g('Ethical, legal, cultural & environmental', ['Ethical, cultural & environmental impacts', 'Legislation (DPA, CMA, CDPA)', 'Open source vs proprietary software'], ['p1']),
        g('Algorithms', ['Abstraction, decomposition & algorithmic thinking', 'Flowcharts & pseudocode', 'Trace tables', 'Linear & binary search', 'Bubble, merge & insertion sort'], ['p2']),
        g('Programming fundamentals', ['Variables, constants & operators', 'Selection & iteration', 'Data types & casting', 'String manipulation', 'File handling', 'Records & SQL', 'Arrays (1D & 2D)', 'Functions & procedures', 'Random numbers'], ['p2']),
        g('Robust programs', ['Defensive design & validation', 'Maintainability', 'Testing & test data', 'Syntax & logic errors'], ['p2']),
        g('Boolean logic', ['Logic gates & truth tables', 'Logic diagrams'], ['p2']),
        g('Languages & IDEs', ['High- & low-level languages', 'Compilers, interpreters & assemblers', 'IDE features'], ['p2']),
        g('Skills', ['Writing code (Section B)', 'Exam reference language', 'Extended response (8 marks)'])
      ]
    }
  ];

  // Why marks were lost. Order is fixed: it sets each reason's chart colour.
  const reasons = [
    { id: 'knowledge', label: "Didn't know it", short: 'Content gap' },
    { id: 'careless', label: 'Careless slip', short: 'Careless' },
    { id: 'misread', label: 'Misread question', short: 'Misread' },
    { id: 'technique', label: 'Exam technique', short: 'Technique' },
    { id: 'time', label: 'Ran out of time', short: 'Time' },
    { id: 'blank', label: "Didn't attempt", short: 'Blank' }
  ];

  // Mistakes particular to a subject. Each one also counts towards a general reason above (its parent),
  // so the charts stay comparable across subjects.
  const D = (id, label, parent) => ({ id, label, parent });
  const detail = [
    D('m_arith', 'Arithmetic or sign slip', 'careless'), D('m_working', "Didn't show working", 'technique'),
    D('m_accuracy', 'Rounding or accuracy', 'careless'), D('m_method', 'Wrong method', 'knowledge'),
    D('m_formula', 'Forgot the formula', 'knowledge'), D('m_calc', 'Calculator slip', 'careless'),
    D('s_units', 'Units missing or wrong', 'careless'), D('s_equation', "Didn't recall the equation", 'knowledge'),
    D('s_rearrange', 'Rearranging slip', 'careless'), D('s_sigfig', 'Significant figures', 'careless'),
    D('s_practical', 'Required practical', 'knowledge'), D('s_terms', 'Missing key words', 'technique'),
    D('s_detail', 'Not enough points for the marks', 'technique'), D('s_six', '6-mark answer structure', 'technique'),
    D('s_data', "Didn't use the data or graph", 'technique'), D('c_balance', 'Equation not balanced', 'careless'),
    D('c_moles', 'Moles or ratio calculation', 'knowledge'),
    D('e_quotes', 'No quotes or evidence', 'technique'), D('e_analysis', "Explained but didn't analyse", 'technique'),
    D('e_methods', "Missed the writer's methods", 'knowledge'), D('e_terms', 'No subject terminology', 'technique'),
    D('e_focus', "Drifted from the question's focus", 'misread'), D('e_plan', 'Weak structure or planning', 'technique'),
    D('e_crafting', 'Writing not crafted enough', 'technique'), D('e_spag', 'Spelling, punctuation & grammar', 'careless'),
    D('l_context', 'Missing context (AO3)', 'knowledge'), D('l_argument', 'No clear argument', 'technique'),
    D('l_text', "Didn't know the text well enough", 'knowledge'), D('l_whole', "Didn't cover the whole text", 'technique'),
    D('b_apply', "Didn't apply it to the case study", 'technique'), D('b_eval', 'No judgement or evaluation', 'technique'),
    D('b_chain', "Didn't develop the point", 'technique'), D('b_onesided', 'One-sided answer', 'technique'),
    D('b_define', 'Wrong definition', 'knowledge'), D('b_calc', 'Calculation slip', 'careless'),
    D('cs_trace', 'Trace table slip', 'careless'), D('cs_code', 'Code or pseudocode error', 'careless'),
    D('cs_logic', 'Logic error', 'knowledge'), D('cs_edge', 'Missed an edge case', 'careless'),
    D('cs_scenario', "Didn't use the scenario", 'technique'), D('cs_terms', 'Missing key terms', 'technique'),
    D('g_terms', 'Missing key words', 'technique'), D('g_detail', 'Not enough detail for the marks', 'technique'),
    D('g_evidence', 'No example or evidence', 'technique'), D('g_spag', 'Spelling & grammar', 'careless')
  ];
  const detailFor = {
    maths: ['m_arith', 'm_working', 'm_accuracy', 'm_method', 'm_formula', 'm_calc'],
    biology: ['s_terms', 's_detail', 's_practical', 's_data', 's_six', 's_units'],
    chemistry: ['c_balance', 'c_moles', 's_units', 's_sigfig', 's_practical', 's_terms', 's_six'],
    physics: ['s_units', 's_equation', 's_rearrange', 's_sigfig', 's_practical', 's_data', 's_six'],
    englang: ['e_quotes', 'e_analysis', 'e_methods', 'e_terms', 'e_focus', 'e_plan', 'e_crafting', 'e_spag'],
    englit: ['e_quotes', 'e_analysis', 'l_context', 'l_argument', 'l_text', 'l_whole', 'e_spag'],
    business: ['b_apply', 'b_eval', 'b_chain', 'b_onesided', 'b_define', 'b_calc'],
    cs: ['cs_trace', 'cs_code', 'cs_logic', 'cs_edge', 'cs_scenario', 'cs_terms'],
    other: ['g_terms', 'g_detail', 'g_evidence', 'g_spag']
  };

  // Other names people search topics by.
  const aliases = {
    kinematics: ['kinematics', 'speed', 'velocity', 'accelerat', 'distance–time', 'velocity–time', '2as'],
    suvat: ['kinematics', 'accelerat', '2as', 'velocity'],
    motion: ['kinematics', 'speed', 'velocity', 'accelerat', 'motion'],
    sohcahtoa: ['trigonometry'], trig: ['trig'], pythagoras: ['pythagoras'],
    moles: ['mole'], 'rates of reaction': ['rate'], electrolysis: ['electrolysis'],
    poems: ['poetry', 'power & conflict'], poetry: ['poetry', 'power & conflict'],
    jekyll: ['jekyll'], macbeth: ['macbeth'], dna: ['dna']
  };

  return { subjects, reasons, detail, detailFor, aliases };
})();
