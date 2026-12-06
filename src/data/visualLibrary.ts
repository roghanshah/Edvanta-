import type { VisualSpec } from '../types/edvanta';

export type VisualLibraryCategory =
  | 'physics'
  | 'biology_chemistry'
  | 'mathematics'
  | 'computing_systems';

export interface VisualLibraryItem {
  id: string;
  category: VisualLibraryCategory;
  subjectLabel: string;
  gradeHint: string;
  summary: string;
  askAiPrompt: string;
  spec: VisualSpec;
}

export const VISUAL_LIBRARY_ITEMS: VisualLibraryItem[] = [
  {
    id: 'lib-circuit-dc',
    category: 'physics',
    subjectLabel: 'Physics · Electricity',
    gradeHint: 'Grades 8–10',
    summary: 'Toggle series vs parallel loops, flip the switch, and tune V, R1, and R2 to watch Ohm’s Law current flow live.',
    askAiPrompt: 'Explain series and parallel circuits with Ohm’s Law worked examples for Grade 10 Physics.',
    spec: {
      visualType: 'electrical_circuit',
      interactivePreset: 'circuit_dc',
      circuitMode: 'series',
      title: 'Series & Parallel DC Electrical Circuits',
      summary: 'Interactive DC circuit comparing single-path series resistance with multi-branch parallel current division.',
      canRenderReliably: true,
      nodes: [
        { id: '1', label: 'DC Battery', type: 'source' },
        { id: '2', label: 'Switch', type: 'channel' },
        { id: '3', label: 'Resistors R1 & R2', type: 'process' },
        { id: '4', label: 'Ammeter', type: 'output' },
      ],
      connections: [
        { from: '1', to: '2', label: 'Voltage V' },
        { from: '2', to: '3', label: 'Current I' },
        { from: '3', to: '4', label: 'Measured A' },
      ],
      components: [
        { name: 'DC Battery (V)', role: 'Provides electromotive potential difference driving charges around the loop.' },
        { name: 'Resistors (R1, R2)', role: 'Limit current; series adds R1 + R2 while parallel lowers equivalent resistance.' },
        { name: 'Ammeter', role: 'Connected in series to measure total current in Amperes (I = V / R_eq).' },
      ],
      operationSteps: [
        'Closing the switch completes a closed conducting loop from battery positive to negative.',
        'In Series mode, identical current flows through R1 and R2 while voltage divides across them.',
        'In Parallel mode, both resistors receive full battery voltage while total current splits across branches.',
      ],
      keyTakeaway: 'Adding resistors in series increases total resistance and lowers current; adding branches in parallel decreases equivalent resistance and increases total current.',
      practiceQuestion: {
        prompt: 'If V = 12 V, R1 = 4 Ω, and R2 = 6 Ω in series, what is the total current?',
        hint: 'First find R_eq = R1 + R2, then apply I = V / R_eq.',
        answer: 'R_eq = 4 + 6 = 10 Ω, so total current I = 12 / 10 = 1.2 A.',
      },
    },
  },
  {
    id: 'lib-electric-motor',
    category: 'physics',
    subjectLabel: 'Physics · Electromagnetism',
    gradeHint: 'Grades 9–12',
    summary: 'Adjust current speed and polarity to inspect how a split-ring commutator maintains continuous armature rotation.',
    askAiPrompt: 'Explain the working principle of a DC electric motor and Fleming’s Left-Hand Rule.',
    spec: {
      visualType: 'physics_model',
      interactivePreset: 'electric_motor',
      title: 'DC Electric Motor & Split-Ring Commutator',
      summary: 'Converts electrical energy into mechanical rotation using magnetic force on a current-carrying coil.',
      canRenderReliably: true,
      nodes: [
        { id: '1', label: 'DC Power Supply', type: 'source' },
        { id: '2', label: 'Carbon Brushes & Split Ring', type: 'channel' },
        { id: '3', label: 'Armature Coil in B-Field', type: 'process' },
        { id: '4', label: 'Continuous Torque Output', type: 'output' },
      ],
      connections: [
        { from: '1', to: '2', label: 'DC Current' },
        { from: '2', to: '3', label: 'Reverses Every 180°' },
        { from: '3', to: '4', label: 'Rotation' },
      ],
      components: [
        { name: 'Stator Magnets (N / S)', role: 'Produce a steady horizontal magnetic field across the armature gap.' },
        { name: 'Armature Coil', role: 'Carries current and experiences opposite forces on its two sides (F = B·I·L).' },
        { name: 'Split-Ring Commutator', role: 'Reverses coil current direction every half-turn so torque stays in one rotational direction.' },
      ],
      operationSteps: [
        'Current flows through carbon brushes into the split ring and armature loop.',
        'By Fleming’s Left-Hand Rule, opposite sides of the coil experience upward and downward forces.',
        'After 180° rotation, the split-ring halves swap brushes, reversing current and sustaining continuous rotation.',
      ],
      keyTakeaway: 'Without the split-ring commutator, the armature would merely oscillate back and forth instead of spinning continuously.',
      practiceQuestion: {
        prompt: 'What happens to motor rotation if the DC battery polarity is reversed?',
        hint: 'Check Fleming’s Left-Hand Rule when current reverses while N/S poles stay fixed.',
        answer: 'The armature reverses its direction of rotation.',
      },
    },
  },
  {
    id: 'lib-transformer',
    category: 'physics',
    subjectLabel: 'Physics · Induction',
    gradeHint: 'Grades 10–12',
    summary: 'Modify primary and secondary coil turns to visualize step-up and step-down AC voltage transformation.',
    askAiPrompt: 'Compare step-up and step-down transformers with turns ratio equations.',
    spec: {
      visualType: 'physics_model',
      interactivePreset: 'transformer',
      title: 'AC Transformer & Mutual Induction',
      summary: 'Steps alternating voltage up or down via changing magnetic flux inside a laminated iron core.',
      canRenderReliably: true,
      components: [
        { name: 'Primary Coil (Np)', role: 'Receives AC input and sets up alternating magnetic flux in the iron core.' },
        { name: 'Laminated Soft Iron Core', role: 'Channels magnetic flux efficiently while laminations curb eddy-current heat loss.' },
        { name: 'Secondary Coil (Ns)', role: 'Links changing flux to induce output EMF proportional to Ns / Np.' },
      ],
      operationSteps: [
        'Alternating current in the primary coil produces a continuously changing magnetic field.',
        'The soft iron core guides magnetic flux through the secondary windings.',
        'Changing flux induces output voltage Vs = Vp × (Ns / Np).',
      ],
      keyTakeaway: 'Transformers work only with alternating or varying current because steady DC creates zero changing magnetic flux.',
      practiceQuestion: {
        prompt: 'A transformer has Np = 100 turns, Ns = 500 turns, and Vp = 20 V AC. Find Vs.',
        answer: 'Vs = 20 × (500 / 100) = 100 V (Step-up transformer).',
      },
    },
  },
  {
    id: 'lib-mitosis-meiosis-compare',
    category: 'biology_chemistry',
    subjectLabel: 'Biology · Cell Division',
    gradeHint: 'Grades 9–11',
    summary: 'Side-by-side comparison diagram contrasting Mitosis (diploid growth) with Meiosis (haploid gametes).',
    askAiPrompt: 'Explain mitosis and meiosis differences with a comparison table for exam prep.',
    spec: {
      visualType: 'comparison_diagram',
      interactivePreset: 'step_process',
      title: 'Mitosis vs Meiosis Comparison Diagram',
      summary: 'Structured visual contrast between equational somatic cell division and reductional gamete formation.',
      canRenderReliably: true,
      comparisonSpec: {
        left: {
          name: 'Mitosis',
          badge: 'Somatic / Growth Division',
          points: [
            '1 nuclear division producing 2 daughter cells',
            'Produces genetically identical clones (2n -> 2n)',
            'No crossing over or homologous pairing',
            'Drives growth, tissue repair, and asexual reproduction',
          ],
        },
        right: {
          name: 'Meiosis',
          badge: 'Reproductive / Gamete Division',
          points: [
            '2 sequential divisions producing 4 daughter cells',
            'Halves chromosome number (2n -> n haploid)',
            'Crossing over in Prophase I generates genetic variation',
            'Produces gametes (sperm, eggs, or spores)',
          ],
        },
        sharedBasis: [
          'Both replicate DNA once during Interphase (S phase) prior to division',
          'Both rely on spindle fibers and nuclear breakdown to segregate chromosomes',
        ],
      },
      components: [
        { name: 'Mitosis Outcome', role: 'Two diploid daughter cells identical to the parent cell.' },
        { name: 'Meiosis Outcome', role: 'Four genetically distinct haploid gametes with half the chromosome count.' },
      ],
      operationSteps: [
        'Compare number of divisions (1 in mitosis vs 2 in meiosis).',
        'Compare chromosome ploidy (diploid 2n preserved vs halved to haploid n).',
        'Compare genetic outcome (identical clones vs recombined variation via crossing over).',
        'Verify shared Interphase DNA replication before nuclear division begins.',
      ],
      keyTakeaway: 'Mitosis maintains chromosome number for body growth; meiosis halves it and shuffles alleles for sexual reproduction.',
      practiceQuestion: {
        prompt: 'If a parent cell has 46 chromosomes, how many chromosomes are in each cell after mitosis vs meiosis?',
        answer: 'After mitosis: 46 chromosomes (diploid). After meiosis: 23 chromosomes (haploid).',
      },
    },
  },
  {
    id: 'lib-photosynthesis',
    category: 'biology_chemistry',
    subjectLabel: 'Biology · Plant Science',
    gradeHint: 'Grades 5–10',
    summary: 'Adjust sunlight, CO2, and water inputs to observe glucose and oxygen production inside the chloroplast.',
    askAiPrompt: 'Explain light-dependent and light-independent (Calvin cycle) reactions in photosynthesis.',
    spec: {
      visualType: 'biological_model',
      interactivePreset: 'photosynthesis',
      title: 'Photosynthesis Inside the Chloroplast',
      summary: 'Green plants convert light energy, water, and carbon dioxide into glucose and oxygen.',
      canRenderReliably: true,
      components: [
        { name: 'Chlorophyll', role: 'Captures sunlight energy inside thylakoid membranes.' },
        { name: 'Stomata & Xylem', role: 'Supply CO2 from air and H2O from roots to leaf mesophyll cells.' },
        { name: 'Chloroplast Stroma', role: 'Fixes carbon into glucose (C6H12O6) via the Calvin cycle.' },
      ],
      operationSteps: [
        'Chlorophyll absorbs sunlight and splits water molecules (H2O), releasing O2.',
        'CO2 enters through leaf stomata and combines with hydrogen energy carriers.',
        'Glucose is synthesized and stored as starch or transported via phloem.',
      ],
      keyTakeaway: '6CO2 + 6H2O + Light Energy -> C6H12O6 + 6O2.',
      practiceQuestion: {
        prompt: 'Which gas is released as a by-product during the light stage of photosynthesis?',
        answer: 'Oxygen (O2), originating from water molecules.',
      },
    },
  },
  {
    id: 'lib-bohr-atom',
    category: 'biology_chemistry',
    subjectLabel: 'Chemistry · Atomic Structure',
    gradeHint: 'Grades 7–11',
    summary: 'Switch elements or inspect Carbon’s nucleus and K/L/M electron shell configuration interactively.',
    askAiPrompt: 'Explain Bohr atomic model, atomic number, mass number, and valence shells.',
    spec: {
      visualType: 'chemical_molecular_model',
      interactivePreset: 'bohr_atom',
      title: 'Bohr Model & Electron Shell Structure',
      summary: 'Visualizes protons and neutrons inside the central nucleus surrounded by quantized K, L, M electron shells.',
      canRenderReliably: true,
      atomicSpec: {
        elementName: 'Carbon',
        symbol: 'C',
        atomicNumber: 6,
        massNumber: 12,
        protons: 6,
        neutrons: 6,
        electrons: 6,
        shells: [2, 4],
      },
      components: [
        { name: 'Nucleus', role: 'Dense core containing positively charged protons and neutral neutrons.' },
        { name: 'K Shell (Inner)', role: 'Holds up to 2 electrons closest to the nucleus.' },
        { name: 'L / M Valence Shells', role: 'Hold outer electrons that govern chemical bonding behavior.' },
      ],
      operationSteps: [
        'Protons equal the atomic number Z and identify the element.',
        'Electrons fill inner shells first following the 2, 8, 8 rule.',
        'Valence electrons in the outermost shell determine ionic or covalent bonding.',
      ],
      keyTakeaway: 'A neutral atom has equal protons and electrons; its chemical reactivity depends primarily on outer-shell valence electrons.',
      practiceQuestion: {
        prompt: 'How are the 11 electrons of Sodium (Na, Z=11) arranged across K, L, M shells?',
        answer: '2 in K shell, 8 in L shell, and 1 valence electron in M shell (2, 8, 1).',
      },
    },
  },
  {
    id: 'lib-digestive-system',
    category: 'biology_chemistry',
    subjectLabel: 'Biology · Human Anatomy',
    gradeHint: 'Grades 6–10',
    summary: 'Step organ by organ from mouth to large intestine to trace mechanical and enzymatic digestion.',
    askAiPrompt: 'Explain human digestive enzymes (amylase, pepsin, lipase) and villi absorption.',
    spec: {
      visualType: 'biological_model',
      interactivePreset: 'digestive_system',
      title: 'Human Digestive System Pathway',
      summary: 'Breaks complex carbohydrates, proteins, and fats into absorbable nutrients across specialized organs.',
      canRenderReliably: true,
      components: [
        { name: 'Mouth & Salivary Glands', role: 'Chews food and begins starch breakdown with amylase.' },
        { name: 'Stomach', role: 'Produces hydrochloric acid and pepsin to digest proteins.' },
        { name: 'Small Intestine & Villi', role: 'Completes enzymatic digestion and absorbs glucose/amino acids into blood.' },
      ],
      operationSteps: [
        'Mechanical chewing and salivary amylase initiate digestion in the mouth.',
        'Peristalsis moves the bolus down the esophagus into the acidic stomach.',
        'Pancreatic enzymes and liver bile emulsify nutrients in the small intestine.',
        'Water and minerals are absorbed in the large intestine before egestion.',
      ],
      keyTakeaway: 'Most chemical digestion and nearly all nutrient absorption occur across the folded villi of the small intestine.',
    },
  },
  {
    id: 'lib-math-quadratic',
    category: 'mathematics',
    subjectLabel: 'Mathematics · Algebra Graphing',
    gradeHint: 'Grades 8–12',
    summary: 'Drag coefficients a, b, and c on y = ax² + bx + c and trace any x-coordinate live on the coordinate plane.',
    askAiPrompt: 'Explain vertex, axis of symmetry, and discriminant of a quadratic parabola y = ax^2 + bx + c.',
    spec: {
      visualType: 'math_graph',
      interactivePreset: 'math_graph',
      title: 'Interactive Parabola: y = ax² + bx + c',
      summary: 'Explore how leading coefficient a flips/stretches the parabola while b and c shift its vertex and y-intercept.',
      canRenderReliably: true,
      mathPlot: {
        equations: [{ expr: 'a*x^2 + b*x + c', label: 'y = ax² + bx + c', color: '#5B4FE9' }],
        xMin: -6,
        xMax: 6,
        yMin: -6,
        yMax: 12,
        xAxisLabel: 'x',
        yAxisLabel: 'y',
        parameters: [
          { name: 'a', label: 'Curvature (a)', defaultVal: 1, min: -3, max: 3, step: 0.5 },
          { name: 'b', label: 'Linear tilt (b)', defaultVal: 0, min: -4, max: 4, step: 0.5 },
          { name: 'c', label: 'y-intercept (c)', defaultVal: -1, min: -5, max: 5, step: 0.5 },
        ],
        notablePoints: [
          { x: 0, y: -1, label: 'Default Vertex (0, -1)' },
        ],
      },
      components: [
        { name: 'Leading Coefficient (a)', role: 'Controls upward/downward opening and curve steepness.' },
        { name: 'Constant Term (c)', role: 'Sets the exact point (0, c) where the parabola crosses the y-axis.' },
      ],
      operationSteps: [
        'Positive a opens the parabola upward; negative a flips it downward.',
        'Vertex x-coordinate sits at x = −b / (2a).',
        'Real roots correspond to where the curve crosses the horizontal x-axis.',
      ],
      keyTakeaway: 'Changing a, b, and c transforms the parabola predictably around its vertex x = −b / (2a).',
      practiceQuestion: {
        prompt: 'What happens to y = x² − 1 when a changes from +1 to −1?',
        answer: 'The parabola flips upside down, opening downward from vertex (0, −1).',
      },
    },
  },
  {
    id: 'lib-geometry-right-triangle',
    category: 'mathematics',
    subjectLabel: 'Mathematics · Geometry',
    gradeHint: 'Grades 7–10',
    summary: 'Resize base and height sliders to verify Pythagoras’ Theorem (a² + b² = c²) and triangle area dynamically.',
    askAiPrompt: 'Prove Pythagoras’ theorem with step-by-step numerical examples and applications.',
    spec: {
      visualType: 'geometry_diagram',
      interactivePreset: 'geometry',
      title: 'Pythagorean Right Triangle Explorer',
      summary: 'Dynamic right-angled triangle linking base, altitude, hypotenuse, and area.',
      canRenderReliably: true,
      geometrySpec: {
        shape: 'right_triangle',
        base: 6,
        height: 8,
        theoremNote: 'a² + b² = c² · Area = ½ × base × height',
      },
      components: [
        { name: 'Base & Perpendicular Legs', role: 'Meet at a strict 90° right angle.' },
        { name: 'Hypotenuse (c)', role: 'Longest side opposite the 90° angle, equal to √(a² + b²).' },
      ],
      operationSteps: [
        'Square both perpendicular legs: a² and b².',
        'Add them together and take the square root to get hypotenuse c.',
        'Compute enclosed area as ½ × base × height.',
      ],
      keyTakeaway: 'For any right triangle, the square on the hypotenuse equals the sum of the squares on the other two sides.',
      practiceQuestion: {
        prompt: 'Find the hypotenuse of a right triangle with legs 5 cm and 12 cm.',
        answer: 'c = √(5² + 12²) = √(25 + 144) = √169 = 13 cm.',
      },
    },
  },
  {
    id: 'lib-ipo-computer',
    category: 'computing_systems',
    subjectLabel: 'Computer Science · Architecture',
    gradeHint: 'Grades 6–12',
    summary: 'Inspect how data flows between Input devices, Control Unit, ALU, Memory/Storage, and Output devices.',
    askAiPrompt: 'Explain Von Neumann computer architecture, Control Unit, ALU, and registers.',
    spec: {
      visualType: 'computer_architecture',
      interactivePreset: 'ipo_computer',
      title: 'Computer Input-Process-Output (IPO) Architecture',
      summary: 'Shows how CPU (Control Unit + ALU) interacts with main memory and I/O devices during the fetch-execute cycle.',
      canRenderReliably: true,
      nodes: [
        { id: '1', label: 'Input Devices', sublabel: 'Keyboard, Sensors', type: 'input' },
        { id: '2', label: 'CPU (CU + ALU)', sublabel: 'Fetch-Decode-Execute', type: 'process' },
        { id: '3', label: 'Memory & Storage', sublabel: 'RAM & Disk', type: 'storage' },
        { id: '4', label: 'Output Devices', sublabel: 'Display, Printer', type: 'output' },
      ],
      connections: [
        { from: '1', to: '2', label: 'Raw Data' },
        { from: '2', to: '3', label: 'Read / Write', style: 'bidirectional' },
        { from: '2', to: '4', label: 'Processed Info' },
      ],
      components: [
        { name: 'Control Unit (CU)', role: 'Fetches instructions from memory, decodes them, and coordinates timing.' },
        { name: 'Arithmetic Logic Unit (ALU)', role: 'Executes arithmetic (+, −, ×) and logical comparisons (<, =, >).' },
        { name: 'Primary Memory (RAM)', role: 'Holds active programs and intermediate data for fast CPU access.' },
      ],
      operationSteps: [
        'Input units capture external data and convert it to binary signals.',
        'Control Unit fetches instructions while ALU performs computations.',
        'Memory exchanges active instructions and results with the CPU.',
        'Output devices present human-readable results.',
      ],
      keyTakeaway: 'Every computing device transforms raw input into useful output through synchronized CPU processing and memory storage.',
    },
  },
  {
    id: 'lib-water-cycle',
    category: 'biology_chemistry',
    subjectLabel: 'Geography & Earth Science',
    gradeHint: 'Grades 4–9',
    summary: 'Follow solar heating through evaporation, cloud condensation, precipitation, and groundwater runoff.',
    askAiPrompt: 'Explain the hydrological water cycle and how human activity affects evaporation and runoff.',
    spec: {
      visualType: 'process_diagram',
      interactivePreset: 'water_cycle',
      title: 'Hydrological Water Cycle Model',
      summary: 'Continuous Sun-driven circulation of Earth’s water across oceans, atmosphere, and land.',
      canRenderReliably: true,
      components: [
        { name: 'Solar Energy', role: 'Heats surface water to drive evaporation and plant transpiration.' },
        { name: 'Condensation', role: 'Cools rising water vapor high in the troposphere into liquid droplets forming clouds.' },
        { name: 'Precipitation & Runoff', role: 'Returns fresh water as rain/snow to rivers, glaciers, and aquifers.' },
      ],
      operationSteps: [
        'Sunlight warms oceans and lakes, turning liquid water into rising vapor.',
        'Cooling vapor condenses around atmospheric particles to form clouds.',
        'Heavy droplets fall as rain or snow and collect back into rivers and oceans.',
      ],
      keyTakeaway: 'The water cycle recycles Earth’s finite freshwater supply continuously using solar energy and gravity.',
    },
  },
];
