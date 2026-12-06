import type {
  AtomicSpec,
  ChartSpec,
  ComparisonDiagramSpec,
  GeometrySpec,
  IllustrationPrimitive,
  InteractivePresetId,
  MathPlotSpec,
  TimelineEventSpec,
  VisualComponentItem,
  VisualConnection,
  VisualNode,
  VisualSpec,
  VisualType,
} from '../types/edvanta.ts';
import { validateMathExpression } from './mathExpression.ts';

const VALID_VISUAL_TYPES = new Set<VisualType>([
  'flowchart',
  'block_diagram',
  'scientific_schematic',
  'electrical_circuit',
  'math_graph',
  'geometry_diagram',
  'statistical_chart',
  'timeline',
  'concept_map',
  'process_diagram',
  'biological_model',
  'physics_model',
  'chemical_molecular_model',
  'computer_architecture',
  'engineering_system',
  'geography_map',
  'educational_illustration',
  'comparison_diagram',
]);

const VALID_PRESETS = new Set<InteractivePresetId>([
  'none',
  'circuit_dc',
  'electric_motor',
  'transformer',
  'photosynthesis',
  'digestive_system',
  'water_cycle',
  'ipo_computer',
  'bohr_atom',
  'math_graph',
  'geometry',
  'step_process',
]);

const SAFE_SVG_PATH_REGEX = /^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/;
const SAFE_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$|^(?:none|transparent|currentColor)$/;

function sanitizeText(value: unknown, maxLen = 240): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value)
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateMermaidCode(code: string): { valid: boolean; sanitized?: string } {
  const trimmed = code.trim();
  if (!trimmed || trimmed.length > 4000) {
    return { valid: false };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('<script') ||
    lower.includes('javascript:') ||
    lower.includes('onerror=') ||
    lower.includes('onload=') ||
    lower.includes('click ')
  ) {
    return { valid: false };
  }
  const validHeader =
    /^(flowchart|graph|sequencediagram|classdiagram|statediagram|timeline|mindmap|pie)\b/i.test(
      trimmed
    );
  if (!validHeader) {
    return { valid: false };
  }
  return { valid: true, sanitized: trimmed };
}

function validateGraph(
  rawNodes: unknown,
  rawConnections: unknown
): { nodes: VisualNode[]; connections: VisualConnection[] } | null {
  if (!Array.isArray(rawNodes) || rawNodes.length === 0) return null;

  const seenIds = new Set<string>();
  const nodes: VisualNode[] = [];
  for (const item of rawNodes.slice(0, 18)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = sanitizeText(obj.id || `n-${nodes.length + 1}`, 32);
    const label = sanitizeText(obj.label, 80);
    if (!id || !label || seenIds.has(id)) continue;
    seenIds.add(id);
    nodes.push({
      id,
      label,
      sublabel: obj.sublabel ? sanitizeText(obj.sublabel, 80) : undefined,
      type: typeof obj.type === 'string' ? (obj.type as VisualNode['type']) : 'process',
      group: obj.group ? sanitizeText(obj.group, 40) : undefined,
    });
  }

  if (nodes.length === 0) return null;

  const connections: VisualConnection[] = [];
  if (Array.isArray(rawConnections)) {
    for (const conn of rawConnections.slice(0, 32)) {
      if (!conn || typeof conn !== 'object') continue;
      const c = conn as Record<string, unknown>;
      const from = sanitizeText(c.from, 32);
      const to = sanitizeText(c.to, 32);
      if (!from || !to || !seenIds.has(from) || !seenIds.has(to)) continue;
      connections.push({
        from,
        to,
        label: c.label ? sanitizeText(c.label, 48) : undefined,
        style:
          c.style === 'dashed' || c.style === 'bidirectional' || c.style === 'solid'
            ? c.style
            : 'solid',
      });
    }
  }

  return { nodes, connections };
}

function validateMathPlot(raw: unknown): MathPlotSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (!Array.isArray(m.equations) || m.equations.length === 0) return null;

  const paramNames = Array.isArray(m.parameters)
    ? (m.parameters as Record<string, unknown>[])
        .map((p) => sanitizeText(p.name, 8))
        .filter(Boolean)
    : [];

  const equations = m.equations
    .slice(0, 4)
    .map((eq) => {
      if (!eq || typeof eq !== 'object') return null;
      const e = eq as Record<string, unknown>;
      const rawExpr = typeof e.expr === 'string' ? e.expr : '';
      const check = validateMathExpression(rawExpr, ['a', 'b', 'c', 'm', 'k', ...paramNames]);
      if (!check.valid || !check.normalized) return null;
      return {
        expr: check.normalized,
        label: e.label ? sanitizeText(e.label, 60) : `y = ${check.normalized}`,
        color:
          typeof e.color === 'string' && SAFE_COLOR_REGEX.test(e.color) ? e.color : undefined,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (equations.length === 0) return null;

  let xMin = Number.isFinite(Number(m.xMin)) ? Number(m.xMin) : -10;
  let xMax = Number.isFinite(Number(m.xMax)) ? Number(m.xMax) : 10;
  let yMin = Number.isFinite(Number(m.yMin)) ? Number(m.yMin) : -10;
  let yMax = Number.isFinite(Number(m.yMax)) ? Number(m.yMax) : 10;

  if (xMin >= xMax) {
    xMin = -10;
    xMax = 10;
  }
  if (yMin >= yMax) {
    yMin = -10;
    yMax = 10;
  }

  const parameters = Array.isArray(m.parameters)
    ? (m.parameters as Record<string, unknown>[])
        .slice(0, 4)
        .map((p) => ({
          name: sanitizeText(p.name, 8),
          label: sanitizeText(p.label || p.name, 40),
          defaultVal: Number.isFinite(Number(p.defaultVal)) ? Number(p.defaultVal) : 1,
          min: Number.isFinite(Number(p.min)) ? Number(p.min) : -5,
          max: Number.isFinite(Number(p.max)) ? Number(p.max) : 5,
          step: Number.isFinite(Number(p.step)) && Number(p.step) > 0 ? Number(p.step) : 0.5,
        }))
        .filter((p) => p.name && p.min < p.max)
    : undefined;

  const notablePoints = Array.isArray(m.notablePoints)
    ? (m.notablePoints as Record<string, unknown>[])
        .slice(0, 8)
        .map((pt) => ({
          x: Number(pt.x),
          y: Number(pt.y),
          label: sanitizeText(pt.label, 40),
        }))
        .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.label)
    : undefined;

  return {
    equations,
    xMin,
    xMax,
    yMin,
    yMax,
    xAxisLabel: m.xAxisLabel ? sanitizeText(m.xAxisLabel, 30) : 'x',
    yAxisLabel: m.yAxisLabel ? sanitizeText(m.yAxisLabel, 30) : 'y',
    parameters: parameters?.length ? parameters : undefined,
    notablePoints: notablePoints?.length ? notablePoints : undefined,
  };
}

function validateChartData(raw: unknown): ChartSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const labels = Array.isArray(c.labels)
    ? c.labels.slice(0, 16).map((l) => sanitizeText(l, 40)).filter(Boolean)
    : [];
  if (labels.length === 0 || !Array.isArray(c.datasets) || c.datasets.length === 0) return null;

  const datasets = (c.datasets as Record<string, unknown>[])
    .slice(0, 4)
    .map((ds) => {
      const data = Array.isArray(ds.data)
        ? ds.data.slice(0, labels.length).map((v) => Number(v))
        : [];
      if (data.length !== labels.length || data.some((n) => !Number.isFinite(n))) return null;
      return {
        label: sanitizeText(ds.label || 'Series', 40),
        data,
        color:
          typeof ds.color === 'string' && SAFE_COLOR_REGEX.test(ds.color) ? ds.color : undefined,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null);

  if (datasets.length === 0) return null;

  const chartType =
    c.chartType === 'line' || c.chartType === 'pie' || c.chartType === 'doughnut'
      ? c.chartType
      : 'bar';

  return {
    chartType,
    labels,
    datasets,
    xAxisLabel: c.xAxisLabel ? sanitizeText(c.xAxisLabel, 40) : undefined,
    yAxisLabel: c.yAxisLabel ? sanitizeText(c.yAxisLabel, 40) : undefined,
  };
}

function validateGeometry(raw: unknown): GeometrySpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  const shape =
    g.shape === 'right_triangle' ||
    g.shape === 'triangle' ||
    g.shape === 'circle' ||
    g.shape === 'rectangle' ||
    g.shape === 'angle'
      ? g.shape
      : 'right_triangle';
  return {
    shape,
    base: Number(g.base) > 0 ? Math.min(Number(g.base), 100) : 6,
    height: Number(g.height) > 0 ? Math.min(Number(g.height), 100) : 8,
    radius: Number(g.radius) > 0 ? Math.min(Number(g.radius), 100) : 5,
    angleDeg:
      Number(g.angleDeg) > 0 && Number(g.angleDeg) < 180 ? Number(g.angleDeg) : 45,
    labels: Array.isArray(g.labels) ? g.labels.slice(0, 6).map((l) => sanitizeText(l, 24)) : undefined,
    theoremNote: g.theoremNote ? sanitizeText(g.theoremNote, 120) : undefined,
  };
}

function validateAtomic(raw: unknown): AtomicSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  const atomicNumber = Math.max(1, Math.min(18, Math.round(Number(a.atomicNumber) || 6)));
  const protons = Math.max(1, Math.min(18, Math.round(Number(a.protons) || atomicNumber)));
  const electrons = Math.max(1, Math.min(18, Math.round(Number(a.electrons) || atomicNumber)));
  const neutrons = Math.max(0, Math.min(30, Math.round(Number(a.neutrons) || atomicNumber)));
  const massNumber = Math.max(protons + neutrons, Math.round(Number(a.massNumber) || protons + neutrons));

  // Derive physically accurate shell distribution if missing or mismatched
  const expectedShells: number[] = [];
  let rem = electrons;
  for (const cap of [2, 8, 8]) {
    if (rem <= 0) break;
    const take = Math.min(rem, cap);
    expectedShells.push(take);
    rem -= take;
  }

  return {
    elementName: sanitizeText(a.elementName || 'Carbon', 40),
    symbol: sanitizeText(a.symbol || 'C', 4),
    atomicNumber,
    massNumber,
    protons,
    neutrons,
    electrons,
    shells: expectedShells,
  };
}

function validateTimeline(raw: unknown): TimelineEventSpec[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const events = raw
    .slice(0, 14)
    .map((ev) => {
      if (!ev || typeof ev !== 'object') return null;
      const e = ev as Record<string, unknown>;
      const title = sanitizeText(e.title, 80);
      if (!title) return null;
      return {
        dateOrOrder: sanitizeText(e.dateOrOrder || '', 32),
        title,
        detail: sanitizeText(e.detail || '', 180),
      };
    })
    .filter((x): x is TimelineEventSpec => x !== null);
  return events.length > 0 ? events : null;
}

function validateComparisonSpec(raw: unknown): ComparisonDiagramSpec | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const parseSide = (sideRaw: unknown) => {
    if (!sideRaw || typeof sideRaw !== 'object') return null;
    const s = sideRaw as Record<string, unknown>;
    const name = sanitizeText(s.name, 60);
    const points = Array.isArray(s.points)
      ? s.points.slice(0, 6).map((p) => sanitizeText(p, 140)).filter(Boolean)
      : [];
    if (!name || points.length === 0) return null;
    return {
      name,
      badge: s.badge ? sanitizeText(s.badge, 32) : undefined,
      points,
    };
  };

  const left = parseSide(c.left);
  const right = parseSide(c.right);
  if (!left || !right) return null;

  const sharedBasis = Array.isArray(c.sharedBasis)
    ? c.sharedBasis.slice(0, 4).map((b) => sanitizeText(b, 140)).filter(Boolean)
    : undefined;

  return {
    left,
    right,
    sharedBasis: sharedBasis?.length ? sharedBasis : undefined,
  };
}

function validateIllustrationElements(raw: unknown): IllustrationPrimitive[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const allowedShapes = new Set(['rect', 'circle', 'ellipse', 'line', 'arrow', 'polygon', 'path', 'text']);
  const elements: IllustrationPrimitive[] = [];

  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const el = item as Record<string, unknown>;
    const shape = typeof el.shape === 'string' && allowedShapes.has(el.shape) ? (el.shape as IllustrationPrimitive['shape']) : null;
    if (!shape) continue;

    if (shape === 'path' && (typeof el.d !== 'string' || !SAFE_SVG_PATH_REGEX.test(el.d))) {
      continue;
    }

    const clampCoord = (v: unknown, max: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : undefined;
    };

    elements.push({
      shape,
      x: clampCoord(el.x, 800),
      y: clampCoord(el.y, 480),
      x2: clampCoord(el.x2, 800),
      y2: clampCoord(el.y2, 480),
      width: clampCoord(el.width, 800),
      height: clampCoord(el.height, 480),
      r: clampCoord(el.r, 240),
      rx: clampCoord(el.rx, 400),
      ry: clampCoord(el.ry, 240),
      points: typeof el.points === 'string' && /^[0-9.,\s]+$/.test(el.points) ? el.points : undefined,
      d: typeof el.d === 'string' ? el.d : undefined,
      text: el.text ? sanitizeText(el.text, 64) : undefined,
      fill: typeof el.fill === 'string' && SAFE_COLOR_REGEX.test(el.fill) ? el.fill : undefined,
      stroke: typeof el.stroke === 'string' && SAFE_COLOR_REGEX.test(el.stroke) ? el.stroke : undefined,
      label: el.label ? sanitizeText(el.label, 48) : undefined,
    });
  }

  return elements.length > 0 ? elements : null;
}

const SELF_CONTAINED_INTERACTIVE_PRESETS = new Set<InteractivePresetId>([
  'circuit_dc',
  'electric_motor',
  'transformer',
  'photosynthesis',
  'digestive_system',
  'water_cycle',
  'ipo_computer',
  'bohr_atom',
  'geometry',
]);

export function validateVisualSpec(
  raw: unknown
): { valid: boolean; sanitized?: VisualSpec; reason?: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, reason: 'No visual specification provided.' };
  }

  const v = raw as Record<string, unknown>;
  const canRenderReliably = v.canRenderReliably !== false;
  const limitationNote = v.limitationNote ? sanitizeText(v.limitationNote, 260) : undefined;

  if (!canRenderReliably) {
    return {
      valid: false,
      reason:
        limitationNote ||
        'Edvanta could not verify a sufficiently accurate visual diagram for this request and skipped rendering to avoid misleading visuals.',
    };
  }

  const visualType: VisualType =
    typeof v.visualType === 'string' && VALID_VISUAL_TYPES.has(v.visualType as VisualType)
      ? (v.visualType as VisualType)
      : 'block_diagram';

  const interactivePreset: InteractivePresetId =
    typeof v.interactivePreset === 'string' &&
    VALID_PRESETS.has(v.interactivePreset as InteractivePresetId)
      ? (v.interactivePreset as InteractivePresetId)
      : 'none';

  const title = sanitizeText(v.title, 120);
  if (!title) {
    return { valid: false, reason: 'Visual specification omitted a diagram title.' };
  }

  const summary = sanitizeText(v.summary, 420);
  const components: VisualComponentItem[] = Array.isArray(v.components)
    ? (v.components as Record<string, unknown>[])
        .slice(0, 12)
        .map((c) => ({
          name: sanitizeText(c.name, 60),
          role: sanitizeText(c.role, 220),
        }))
        .filter((c) => c.name && c.role)
    : [];

  const operationSteps: string[] = Array.isArray(v.operationSteps)
    ? v.operationSteps.slice(0, 10).map((s) => sanitizeText(s, 220)).filter(Boolean)
    : [];

  const keyTakeaway = sanitizeText(v.keyTakeaway, 260);

  let practiceQuestion: VisualSpec['practiceQuestion'];
  if (v.practiceQuestion && typeof v.practiceQuestion === 'object') {
    const pq = v.practiceQuestion as Record<string, unknown>;
    const prompt = sanitizeText(pq.prompt, 240);
    const answer = sanitizeText(pq.answer, 240);
    if (prompt && answer) {
      practiceQuestion = {
        prompt,
        answer,
        hint: pq.hint ? sanitizeText(pq.hint, 160) : undefined,
      };
    }
  }

  const graph = validateGraph(v.nodes, v.connections);
  const mermaidCheck =
    typeof v.mermaidCode === 'string' ? validateMermaidCode(v.mermaidCode) : { valid: false };
  const mathPlot = validateMathPlot(v.mathPlot);
  const chartData = validateChartData(v.chartData);
  const geometrySpec = validateGeometry(v.geometrySpec);
  const atomicSpec = validateAtomic(v.atomicSpec);
  const timelineEvents = validateTimeline(v.timelineEvents);
  const comparisonSpec = validateComparisonSpec(v.comparisonSpec);
  const illustrationElements = validateIllustrationElements(v.illustrationElements);

  // Check visual payload sufficiency for the chosen type/preset
  const hasInteractivePreset = SELF_CONTAINED_INTERACTIVE_PRESETS.has(interactivePreset);
  let hasVisualPayload = false;

  if (visualType === 'math_graph') {
    hasVisualPayload = Boolean(mathPlot);
  } else if (visualType === 'statistical_chart') {
    hasVisualPayload = Boolean(chartData);
  } else if (visualType === 'geometry_diagram') {
    hasVisualPayload = Boolean(geometrySpec || hasInteractivePreset);
  } else if (visualType === 'comparison_diagram') {
    hasVisualPayload = Boolean(comparisonSpec || graph || mermaidCheck.valid);
  } else if (visualType === 'timeline') {
    hasVisualPayload = Boolean(timelineEvents || graph || mermaidCheck.valid);
  } else if (visualType === 'educational_illustration') {
    hasVisualPayload = Boolean(illustrationElements || graph || hasInteractivePreset);
  } else {
    hasVisualPayload = Boolean(
      hasInteractivePreset ||
        graph ||
        mermaidCheck.valid ||
        atomicSpec ||
        illustrationElements ||
        timelineEvents ||
        comparisonSpec
    );
  }

  if (!hasVisualPayload) {
    return {
      valid: false,
      reason:
        limitationNote ||
        'The generated diagram lacked valid visual geometry or connected nodes, so it was withheld to prevent inaccurate output.',
    };
  }

  const sanitized: VisualSpec = {
    visualType,
    interactivePreset,
    title,
    summary,
    canRenderReliably: true,
    limitationNote,
    nodes: graph?.nodes,
    connections: graph?.connections,
    mermaidCode: mermaidCheck.valid ? mermaidCheck.sanitized : undefined,
    mathPlot: mathPlot ?? undefined,
    chartData: chartData ?? undefined,
    geometrySpec: geometrySpec ?? undefined,
    atomicSpec: atomicSpec ?? undefined,
    timelineEvents: timelineEvents ?? undefined,
    comparisonSpec: comparisonSpec ?? undefined,
    illustrationElements: illustrationElements ?? undefined,
    circuitMode:
      v.circuitMode === 'series' || v.circuitMode === 'parallel' || v.circuitMode === 'both'
        ? v.circuitMode
        : undefined,
    components,
    operationSteps,
    keyTakeaway,
    practiceQuestion,
  };

  return { valid: true, sanitized };
}
