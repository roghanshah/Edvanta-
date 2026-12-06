import { Type } from '@google/genai';
import type {
  IntentCategory,
  InteractivePresetId,
  RenderFormat,
  VisualType,
} from '../types/edvanta.ts';

export interface VisualClassification {
  needsVisual: boolean;
  visualType: VisualType;
  interactivePreset: InteractivePresetId;
  guidance: string;
}

const NON_VISUAL_INTENTS = new Set<IntentCategory>([
  'application',
  'letter',
  'email',
  'notice',
  'translation',
  'dialogue',
  'debate',
  'speech',
  'essay',
  'story',
  'creative_writing',
]);

const ASSESSMENT_INTENTS = new Set<IntentCategory>([
  'worksheet',
  'question_paper',
  'quiz',
  'mcqs',
  'homework',
  'assignment',
  'educational_assessment',
]);

export function classifyVisualNeed(
  prompt: string,
  intent: IntentCategory,
  renderFormat: RenderFormat
): VisualClassification {
  const lower = prompt.toLowerCase();

  const explicitVisualVerb =
    /\b(diagrams?|draw|sketch|illustrat(?:e|ion|ions)|visual(?:ize|ise)?|models?|charts?|graphs?|plot|flowcharts?|flow\s+charts?|block\s+diagrams?|schematics?|circuits?|timelines?|concept\s+maps?|mind\s+maps?|architectures?)\b/i.test(
      lower
    );

  const explicitNoVisual = /\b(only\s+answer|just\s+the\s+answer|no\s+diagram|without\s+diagram|text\s+only)\b/i.test(
    lower
  );

  if (explicitNoVisual) {
    return {
      needsVisual: false,
      visualType: 'block_diagram',
      interactivePreset: 'none',
      guidance: '',
    };
  }

  // Interactive & high-value domain matchers (ordered from most specific to general)
  if (
    /\b(series|parallel)\b.*\bcircuits?\b|\belectrical?\s+circuits?\b|\bohm'?s?\s+law\b|\bresistors?\b.*\bcircuits?\b|\bcircuit\s+diagrams?\b/i.test(
      lower
    )
  ) {
    return {
      needsVisual: true,
      visualType: 'electrical_circuit',
      interactivePreset: 'circuit_dc',
      guidance:
        'Generate an accurate electrical circuit visualSpec with interactivePreset="circuit_dc", clear components (Battery/Voltage Source, Switch, Resistors/Bulbs, Ammeter), circuitMode ("series", "parallel", or "both"), nodes/connections representing the circuit path, step-by-step current operation, key takeaway, and a practice question.',
    };
  }

  if (/\belectric\s+motor\b|\bdc\s+motor\b|\bcommutator\b|\bfleming\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'physics_model',
      interactivePreset: 'electric_motor',
      guidance:
        'Generate a DC Electric Motor visualSpec with interactivePreset="electric_motor", nodes/connections showing electrical-to-mechanical energy flow, exact components (Magnetic Poles N/S, Armature Coil, Split-Ring Commutator, Carbon Brushes, DC Battery), step-by-step rotation operation, key takeaway, and a practice question.',
    };
  }

  if (/\btransformer\b|\bstep[- ]up\b|\bstep[- ]down\b|\bmutual\s+induction\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'physics_model',
      interactivePreset: 'transformer',
      guidance:
        'Generate a Transformer visualSpec with interactivePreset="transformer", nodes/connections (AC Primary Input -> Primary Coil -> Laminated Iron Core Magnetic Flux -> Secondary Coil -> Load Output), detailed component roles, step-by-step electromagnetic induction operation, key takeaway, and a practice question.',
    };
  }

  if (/\bphotosynthesis\b|\bchloroplast\b|\bcalvin\s+cycle\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'biological_model',
      interactivePreset: 'photosynthesis',
      guidance:
        'Generate a Photosynthesis model visualSpec with interactivePreset="photosynthesis", nodes/connections showing inputs (Sunlight, Water H2O, Carbon Dioxide CO2) entering Chloroplast/Chlorophyll and producing Glucose (C6H12O6) + Oxygen (O2), component roles, step-by-step light & dark reactions, key takeaway, and a practice question.',
    };
  }

  if (/\bdigestive\s+system\b|\bdigestion\b|\bstomach\b.*\bintestine\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'biological_model',
      interactivePreset: 'digestive_system',
      guidance:
        'Generate a Human Digestive System visualSpec with interactivePreset="digestive_system", sequential nodes/connections (Mouth -> Esophagus -> Stomach -> Liver/Pancreas enzymes -> Small Intestine -> Large Intestine), exact anatomical component roles, step-by-step digestion stages, key takeaway, and a practice question.',
    };
  }

  if (/\bwater\s+cycle\b|\bhydrologic(?:al)?\s+cycle\b|\bevaporation\b.*\bcondensation\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'process_diagram',
      interactivePreset: 'water_cycle',
      guidance:
        'Generate a Water Cycle visualSpec with interactivePreset="water_cycle", cyclic nodes/connections (Solar Heating -> Evaporation & Transpiration -> Condensation/Clouds -> Precipitation -> Runoff & Collection), component roles, step-by-step cycle operation, key takeaway, and a practice question.',
    };
  }

  if (
    /\binput[- ]process[- ]output\b|\bipo\s+model\b|\bcomputer\s+architecture\b|\bvon\s+neumann\b|\bcpu\b.*\bmemory\b/i.test(
      lower
    )
  ) {
    return {
      needsVisual: true,
      visualType: 'computer_architecture',
      interactivePreset: 'ipo_computer',
      guidance:
        'Generate a Computer Input-Process-Output / Architecture visualSpec with interactivePreset="ipo_computer", nodes/connections (Input Devices -> Control Unit & ALU [CPU] <-> Memory/Storage -> Output Devices), clear component roles, step-by-step instruction cycle, key takeaway, and a practice question.',
    };
  }

  if (/\bstructure\s+of\s+(?:an?\s+)?atom\b|\bbohr\s+(?:model|atom)\b|\batomic\s+structure\b|\bprotons?\b.*\bneutrons?\b.*\belectrons?\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'chemical_molecular_model',
      interactivePreset: 'bohr_atom',
      guidance:
        'Generate an Atomic Structure visualSpec with interactivePreset="bohr_atom". Populate "atomicSpec" accurately (elementName, symbol, atomicNumber, massNumber, protons, neutrons, electrons, shells array e.g. [2, 4] for Carbon), plus component roles (Nucleus, Protons, Neutrons, Electron Shells K/L/M), operation/stability steps, key takeaway, and a practice question.',
    };
  }

  // Mathematical function graphs (e.g. "Graph y = x²", "Plot y = 2x + 1", "Graph sin(x)")
  if (
    /\b(?:graph|plot|sketch)\b.*\b(?:y\s*=|f\s*\(\s*x\s*\)\s*=|x\^|x²|sin|cos|tan|parabola|quadratic|linear\s+equation)\b/i.test(
      lower
    ) ||
    /\by\s*=\s*[-+0-9a-zA-Z^²³().\s/*]+/i.test(lower)
  ) {
    return {
      needsVisual: true,
      visualType: 'math_graph',
      interactivePreset: 'math_graph',
      guidance:
        'Generate a Mathematical Graph visualSpec with interactivePreset="math_graph". Populate "mathPlot" with exact normalized expressions using ASCII math syntax (e.g., "x^2", "2*x + 3", "a*x^2 + b*x + c"), appropriate xMin/xMax/yMin/yMax bounds, notablePoints (vertex/intercepts), and optional parameter sliders. Also provide components (axes/curve/vertex), step-by-step evaluation, key takeaway, and a practice question.',
    };
  }

  // Geometry diagrams
  if (
    /\b(pythagor(?:as|ean)|right\s+triangle|equilateral\s+triangle|circle\s+theorem|circumference|hypotenuse|triangle\s+angles|geometry\s+diagram)\b/i.test(
      lower
    )
  ) {
    return {
      needsVisual: true,
      visualType: 'geometry_diagram',
      interactivePreset: 'geometry',
      guidance:
        'Generate a Geometry visualSpec with interactivePreset="geometry" and populate "geometrySpec" (shape: right_triangle | triangle | circle | rectangle | angle, base, height, radius, angleDeg, theoremNote) plus component explanations, steps, key takeaway, and a practice question.',
    };
  }

  // Statistical charts
  if (
    /\b(bar\s+chart|pie\s+chart|line\s+chart|line\s+graph|histogram|doughnut\s+chart|statistical\s+chart|chart\s+of|data\s+visualization)\b/i.test(
      lower
    )
  ) {
    return {
      needsVisual: true,
      visualType: 'statistical_chart',
      interactivePreset: 'none',
      guidance:
        'Generate a Statistical Chart visualSpec with visualType="statistical_chart" and populate "chartData" (chartType: bar | line | pie | doughnut, labels array, numeric datasets matching labels length, axis labels). Never invent false real-world statistics — label illustrative classroom examples clearly.',
    };
  }

  // Timeline
  if (/\btimeline\b|\bchronology\b|\bchronological\b|\bhistorical\s+events\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'timeline',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Timeline visualSpec with visualType="timeline", interactivePreset="step_process", and ordered "timelineEvents" (dateOrOrder, title, detail), plus key takeaway.',
    };
  }

  // Flowchart / Algorithm
  if (/\bflowchart\b|\bflow\s+chart\b|\balgorithm\s+steps\b|\bdecision\s+tree\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'flowchart',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Flowchart visualSpec with visualType="flowchart", interactivePreset="step_process", clean connected "nodes" (including type="decision" for branches) and "connections", AND optional valid "mermaidCode" starting with "flowchart TD".',
    };
  }

  // Block diagram / Engineering system
  if (/\bblock\s+diagram\b|\bcommunication\s+system\b|\bcontrol\s+system\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'block_diagram',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Block Diagram visualSpec with visualType="block_diagram", interactivePreset="step_process", ordered "nodes" (source/process/channel/destination) and labeled directional "connections", component roles, step-by-step signal/data flow, and a practice question.',
    };
  }

  // Comparison diagram (when user requests a diagram/visual comparison)
  if (
    /\bcomparison\s+(?:diagram|visual|chart|model)\b/i.test(lower) ||
    (explicitVisualVerb &&
      (intent === 'comparison' ||
        /\b(compare|comparison|versus|vs\.?|difference\s+between|contrast)\b/i.test(lower)))
  ) {
    return {
      needsVisual: true,
      visualType: 'comparison_diagram',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Comparison Diagram visualSpec with visualType="comparison_diagram", interactivePreset="step_process", and populate "comparisonSpec" (left: { name, badge, points }, right: { name, badge, points }, sharedBasis array of 1-3 similarities/contrasts), plus component summaries, operation/key distinction steps, key takeaway, and a practice question.',
    };
  }

  // Concept map
  if (/\bconcept\s+map\b|\bmind\s+map\b|\bhierarchy\s+diagram\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'concept_map',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Concept Map visualSpec with visualType="concept_map", interactivePreset="step_process", clear central and branch "nodes" with labeled "connections".',
    };
  }

  // Chemical molecular / reactions (without Bohr keyword)
  if (/\bmolecule\b|\bcovalent\s+bond\b|\bionic\s+bond\b|\bchemical\s+bonding\b|\bh2o\s+molecule\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'chemical_molecular_model',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Chemical Molecular Model visualSpec using accurate nodes/connections or clean illustrationElements showing atoms and bonds clearly.',
    };
  }

  // Geography / Maps / Earth systems
  if (/\b(tectonic\s+plates|layers\s+of\s+(?:the\s+)?earth|atmosphere\s+layers|river\s+system|indus\s+river|map\s+of|latitude\s+and\s+longitude|seasons\s+earth)\b/i.test(lower)) {
    return {
      needsVisual: true,
      visualType: 'geography_map',
      interactivePreset: 'step_process',
      guidance:
        'Generate a Geography / Earth model visualSpec using clear structured nodes/connections or clean labeled illustrationElements (avoid fabricating exact borders if uncertain; disclose scale/diagrammatic nature honestly).',
    };
  }

  // If this is non-visual correspondence/writing/assessment AND user did NOT explicitly ask for a diagram, skip visual overhead
  if (NON_VISUAL_INTENTS.has(intent) && !explicitVisualVerb) {
    return {
      needsVisual: false,
      visualType: 'block_diagram',
      interactivePreset: 'none',
      guidance: '',
    };
  }
  if (ASSESSMENT_INTENTS.has(intent) && !explicitVisualVerb) {
    return {
      needsVisual: false,
      visualType: 'block_diagram',
      interactivePreset: 'none',
      guidance: '',
    };
  }
  if (renderFormat === 'table' || renderFormat === 'math_solution') {
    if (!explicitVisualVerb) {
      return {
        needsVisual: false,
        visualType: 'block_diagram',
        interactivePreset: 'none',
        guidance: '',
      };
    }
  }

  // Automatic Visual Detection for conceptual/scientific/technical questions & explanations
  const conceptVisualSignals =
    /\b(how\s+does|working\s+of|mechanism|cycle|process|system|anatomy|cell|heart|respiration|circulation|nervous|brain|kidney|osmosis|diffusion|xylem|phloem|newton|force|motion|pendulum|wave|optics|refraction|reflection|prism|magnet|generator|engine|turbine|compiler|operating\s+system|network|osi\s+model|database|supply\s+chain|food\s+chain|ecosystem|mitosis|meiosis|rocket|solar\s+system|eclipse)\b/i.test(
      lower
    );

  if (explicitVisualVerb || conceptVisualSignals || intent === 'science_practical') {
    let inferredType: VisualType = 'process_diagram';
    if (/\bcircuit|voltage|current|resistor|diode|transistor\b/i.test(lower)) {
      inferredType = 'electrical_circuit';
    } else if (/\bcell|heart|lung|kidney|brain|plant|xylem|phloem|mitosis|meiosis|ecosystem|food\s+chain|biology|respiration\b/i.test(lower)) {
      inferredType = 'biological_model';
    } else if (/\bforce|motion|newton|pendulum|wave|light|refraction|magnet|generator|gravity|physics\b/i.test(lower)) {
      inferredType = 'physics_model';
    } else if (/\bnetwork|cpu|memory|osi|compiler|database|computer|system\s+architecture\b/i.test(lower)) {
      inferredType = 'computer_architecture';
    } else if (/\bengine|turbine|hydraulic|pneumatic|engineering|bridge\b/i.test(lower)) {
      inferredType = 'engineering_system';
    } else if (/\bmicroscope|distillation|titration|apparatus|lab|solar\s+system|eclipse\b/i.test(lower)) {
      inferredType = 'scientific_schematic';
    } else if (/\billustrat|scene\b/i.test(lower)) {
      inferredType = 'educational_illustration';
    }

    return {
      needsVisual: true,
      visualType: inferredType,
      interactivePreset: 'step_process',
      guidance: `Generate an accurate structured visualSpec with visualType="${inferredType}" and interactivePreset="step_process" using clean nodes/connections (and illustrationElements only if geometric shapes help), component explanations, step-by-step operation, key takeaway, and a practice question.`,
    };
  }

  return {
    needsVisual: false,
    visualType: 'block_diagram',
    interactivePreset: 'none',
    guidance: '',
  };
}

export function buildVisualSpecSchema(
  visualType: VisualType,
  interactivePreset: InteractivePresetId
) {
  const baseVisualProps: Record<string, unknown> = {
    visualType: {
      type: Type.STRING,
      description: `Use "${visualType}".`,
    },
    interactivePreset: {
      type: Type.STRING,
      description: `Use "${interactivePreset}".`,
    },
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    canRenderReliably: { type: Type.BOOLEAN },
    limitationNote: { type: Type.STRING },
    components: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          role: { type: Type.STRING },
        },
        required: ['name', 'role'],
      },
    },
    operationSteps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    keyTakeaway: { type: Type.STRING },
    practiceQuestion: {
      type: Type.OBJECT,
      properties: {
        prompt: { type: Type.STRING },
        answer: { type: Type.STRING },
        hint: { type: Type.STRING },
      },
      required: ['prompt', 'answer'],
    },
  };

  const nodesProp = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        label: { type: Type.STRING },
        sublabel: { type: Type.STRING },
        type: { type: Type.STRING },
        group: { type: Type.STRING },
      },
      required: ['id', 'label'],
    },
  };

  const connectionsProp = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        from: { type: Type.STRING },
        to: { type: Type.STRING },
        label: { type: Type.STRING },
        style: { type: Type.STRING },
      },
      required: ['from', 'to'],
    },
  };

  const requiredFields = [
    'visualType',
    'interactivePreset',
    'title',
    'summary',
    'canRenderReliably',
    'components',
    'operationSteps',
    'keyTakeaway',
  ];

  if (visualType === 'math_graph') {
    baseVisualProps.mathPlot = {
      type: Type.OBJECT,
      properties: {
        equations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              expr: { type: Type.STRING, description: 'Valid expression in x, e.g. "x^2" or "a*x^2 + b*x + c"' },
              label: { type: Type.STRING },
            },
            required: ['expr', 'label'],
          },
        },
        xMin: { type: Type.NUMBER },
        xMax: { type: Type.NUMBER },
        yMin: { type: Type.NUMBER },
        yMax: { type: Type.NUMBER },
        xAxisLabel: { type: Type.STRING },
        yAxisLabel: { type: Type.STRING },
        parameters: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              label: { type: Type.STRING },
              defaultVal: { type: Type.NUMBER },
              min: { type: Type.NUMBER },
              max: { type: Type.NUMBER },
              step: { type: Type.NUMBER },
            },
            required: ['name', 'label', 'defaultVal', 'min', 'max', 'step'],
          },
        },
        notablePoints: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              x: { type: Type.NUMBER },
              y: { type: Type.NUMBER },
              label: { type: Type.STRING },
            },
            required: ['x', 'y', 'label'],
          },
        },
      },
      required: ['equations', 'xMin', 'xMax', 'yMin', 'yMax'],
    };
    requiredFields.push('mathPlot');
  } else if (visualType === 'statistical_chart') {
    baseVisualProps.chartData = {
      type: Type.OBJECT,
      properties: {
        chartType: { type: Type.STRING },
        labels: { type: Type.ARRAY, items: { type: Type.STRING } },
        datasets: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              data: { type: Type.ARRAY, items: { type: Type.NUMBER } },
            },
            required: ['label', 'data'],
          },
        },
        xAxisLabel: { type: Type.STRING },
        yAxisLabel: { type: Type.STRING },
      },
      required: ['chartType', 'labels', 'datasets'],
    };
    requiredFields.push('chartData');
  } else if (visualType === 'geometry_diagram') {
    baseVisualProps.geometrySpec = {
      type: Type.OBJECT,
      properties: {
        shape: { type: Type.STRING },
        base: { type: Type.NUMBER },
        height: { type: Type.NUMBER },
        radius: { type: Type.NUMBER },
        angleDeg: { type: Type.NUMBER },
        labels: { type: Type.ARRAY, items: { type: Type.STRING } },
        theoremNote: { type: Type.STRING },
      },
      required: ['shape'],
    };
    requiredFields.push('geometrySpec');
  } else if (interactivePreset === 'bohr_atom') {
    baseVisualProps.atomicSpec = {
      type: Type.OBJECT,
      properties: {
        elementName: { type: Type.STRING },
        symbol: { type: Type.STRING },
        atomicNumber: { type: Type.INTEGER },
        massNumber: { type: Type.INTEGER },
        protons: { type: Type.INTEGER },
        neutrons: { type: Type.INTEGER },
        electrons: { type: Type.INTEGER },
        shells: { type: Type.ARRAY, items: { type: Type.INTEGER } },
      },
      required: ['elementName', 'symbol', 'atomicNumber', 'protons', 'neutrons', 'electrons', 'shells'],
    };
    requiredFields.push('atomicSpec');
  } else if (visualType === 'comparison_diagram') {
    const sideSchema = {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        badge: { type: Type.STRING },
        points: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['name', 'points'],
    };
    baseVisualProps.comparisonSpec = {
      type: Type.OBJECT,
      properties: {
        left: sideSchema,
        right: sideSchema,
        sharedBasis: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['left', 'right'],
    };
    requiredFields.push('comparisonSpec');
  } else if (visualType === 'timeline') {
    baseVisualProps.timelineEvents = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dateOrOrder: { type: Type.STRING },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
        },
        required: ['dateOrOrder', 'title', 'detail'],
      },
    };
    requiredFields.push('timelineEvents');
  } else if (visualType === 'educational_illustration' || visualType === 'geography_map') {
    baseVisualProps.nodes = nodesProp;
    baseVisualProps.connections = connectionsProp;
    baseVisualProps.illustrationElements = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          shape: { type: Type.STRING },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          x2: { type: Type.NUMBER },
          y2: { type: Type.NUMBER },
          width: { type: Type.NUMBER },
          height: { type: Type.NUMBER },
          r: { type: Type.NUMBER },
          rx: { type: Type.NUMBER },
          ry: { type: Type.NUMBER },
          points: { type: Type.STRING },
          d: { type: Type.STRING },
          text: { type: Type.STRING },
          fill: { type: Type.STRING },
          stroke: { type: Type.STRING },
          label: { type: Type.STRING },
        },
        required: ['shape'],
      },
    };
    requiredFields.push('nodes', 'connections');
  } else {
    baseVisualProps.nodes = nodesProp;
    baseVisualProps.connections = connectionsProp;
    if (visualType === 'flowchart' || visualType === 'concept_map') {
      baseVisualProps.mermaidCode = { type: Type.STRING };
    }
    if (interactivePreset === 'circuit_dc') {
      baseVisualProps.circuitMode = { type: Type.STRING };
    }
    requiredFields.push('nodes', 'connections');
  }

  return {
    type: Type.OBJECT,
    properties: baseVisualProps,
    required: requiredFields,
  };
}
