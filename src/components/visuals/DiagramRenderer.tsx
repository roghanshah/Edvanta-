import React, { useMemo } from 'react';
import type {
  ComparisonDiagramSpec,
  IllustrationPrimitive,
  TimelineEventSpec,
  VisualConnection,
  VisualNode,
  VisualSpec,
} from '../../types/edvanta';

interface DiagramRendererProps {
  spec: VisualSpec;
  activeStepIndex?: number;
  onSelectNode?: (nodeId: string) => void;
}

interface PositionedNode extends VisualNode {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
}

function wrapLabel(text: string, maxCharsPerLine = 18): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxCharsPerLine) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
    if (lines.length === 3) break;
  }
  if (current && lines.length < 3) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

function getNodeColors(type?: VisualNode['type'], isHighlighted?: boolean) {
  if (isHighlighted) {
    return { fill: '#EEF2FF', stroke: '#5B4FE9', text: '#111C35', accent: '#5B4FE9' };
  }
  switch (type) {
    case 'source':
    case 'input':
      return { fill: '#EFF6FF', stroke: '#2563EB', text: '#111C35', accent: '#2563EB' };
    case 'channel':
    case 'decision':
      return { fill: '#FFFBEB', stroke: '#D97706', text: '#111C35', accent: '#D97706' };
    case 'output':
    case 'destination':
      return { fill: '#ECFDF5', stroke: '#059669', text: '#111C35', accent: '#059669' };
    case 'storage':
      return { fill: '#F5F3FF', stroke: '#5B4FE9', text: '#111C35', accent: '#5B4FE9' };
    default:
      return { fill: '#FAF9F6', stroke: '#111C35', text: '#111C35', accent: '#5B4FE9' };
  }
}

function layoutGraph(
  nodes: VisualNode[],
  connections: VisualConnection[],
  visualType: VisualSpec['visualType']
): { positioned: PositionedNode[]; width: number; height: number; isHorizontal: boolean } {
  const isHorizontal =
    visualType === 'block_diagram' ||
    visualType === 'computer_architecture' ||
    visualType === 'engineering_system' ||
    (nodes.length <= 6 && visualType !== 'flowchart' && visualType !== 'concept_map');

  // Compute topological layers via BFS from zero-indegree roots
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  });
  connections.forEach((c) => {
    if (adj.has(c.from) && inDegree.has(c.to) && c.from !== c.to) {
      adj.get(c.from)!.push(c.to);
      inDegree.set(c.to, (inDegree.get(c.to) || 0) + 1);
    }
  });

  const layerOf = new Map<string, number>();
  const queue: string[] = [];
  nodes.forEach((n) => {
    if ((inDegree.get(n.id) || 0) === 0) {
      layerOf.set(n.id, 0);
      queue.push(n.id);
    }
  });
  if (queue.length === 0 && nodes.length > 0) {
    layerOf.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    const curLayer = layerOf.get(cur) || 0;
    for (const next of adj.get(cur) || []) {
      if (!layerOf.has(next)) {
        layerOf.set(next, curLayer + 1);
        queue.push(next);
      }
    }
  }
  nodes.forEach((n, idx) => {
    if (!layerOf.has(n.id)) layerOf.set(n.id, idx % 3);
  });

  const layers = new Map<number, VisualNode[]>();
  nodes.forEach((n) => {
    const l = layerOf.get(n.id) || 0;
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l)!.push(n);
  });

  const sortedLayerKeys = Array.from(layers.keys()).sort((a, b) => a - b);
  const boxW = 166;
  const gapX = 68;
  const gapY = 58;
  const pad = 42;

  const positioned: PositionedNode[] = [];
  let maxW = 0;
  let maxH = 0;

  if (isHorizontal) {
    const maxPerCol = Math.max(...sortedLayerKeys.map((k) => layers.get(k)!.length), 1);
    const totalH = Math.max(260, pad * 2 + maxPerCol * 76 + (maxPerCol - 1) * gapY);

    sortedLayerKeys.forEach((lKey, colIdx) => {
      const colNodes = layers.get(lKey)!;
      const colContentH = colNodes.length * 76 + (colNodes.length - 1) * gapY;
      const startY = (totalH - colContentH) / 2;

      colNodes.forEach((n, rowIdx) => {
        const lines = wrapLabel(n.label, 18);
        const h = Math.max(66, 26 + lines.length * 17 + (n.sublabel ? 16 : 0));
        const x = pad + colIdx * (boxW + gapX);
        const y = startY + rowIdx * (h + gapY);
        positioned.push({ ...n, x, y, w: boxW, h, lines });
        maxW = Math.max(maxW, x + boxW + pad);
        maxH = Math.max(maxH, y + h + pad);
      });
    });
  } else {
    const maxPerRow = Math.max(...sortedLayerKeys.map((k) => layers.get(k)!.length), 1);
    const totalW = Math.max(480, pad * 2 + maxPerRow * boxW + (maxPerRow - 1) * gapX);
    let currentY = pad;

    sortedLayerKeys.forEach((lKey) => {
      const rowNodes = layers.get(lKey)!;
      const rowContentW = rowNodes.length * boxW + (rowNodes.length - 1) * gapX;
      const startX = (totalW - rowContentW) / 2;
      let rowMaxH = 66;

      rowNodes.forEach((n, colIdx) => {
        const lines = wrapLabel(n.label, 18);
        const h = Math.max(66, 26 + lines.length * 17 + (n.sublabel ? 16 : 0));
        rowMaxH = Math.max(rowMaxH, h);
        const x = startX + colIdx * (boxW + gapX);
        const y = currentY;
        positioned.push({ ...n, x, y, w: boxW, h, lines });
        maxW = Math.max(maxW, x + boxW + pad);
        maxH = Math.max(maxH, y + h + pad);
      });

      currentY += rowMaxH + gapY;
    });
  }

  return {
    positioned,
    width: Math.max(520, maxW),
    height: Math.max(260, maxH),
    isHorizontal,
  };
}

function getEdgeAnchor(
  from: PositionedNode,
  to: PositionedNode
): { x1: number; y1: number; x2: number; y2: number; curveOffset: number } {
  const cx1 = from.x + from.w / 2;
  const cy1 = from.y + from.h / 2;
  const cx2 = to.x + to.w / 2;
  const cy2 = to.y + to.h / 2;
  const dx = cx2 - cx1;
  const dy = cy2 - cy1;

  if (Math.abs(dx) >= Math.abs(dy)) {
    const x1 = dx >= 0 ? from.x + from.w : from.x;
    const x2 = dx >= 0 ? to.x : to.x + to.w;
    return { x1, y1: cy1, x2, y2: cy2, curveOffset: dx < 0 ? -48 : 0 };
  }
  const y1 = dy >= 0 ? from.y + from.h : from.y;
  const y2 = dy >= 0 ? to.y : to.y + to.h;
  return { x1: cx1, y1, x2: cx2, y2, curveOffset: dy < 0 ? -48 : 0 };
}

const TimelineRenderer: React.FC<{ events: TimelineEventSpec[]; activeIndex?: number }> = ({
  events,
  activeIndex,
}) => (
  <div className="space-y-3 p-3 sm:p-4">
    {events.map((ev, idx) => {
      const isActive = activeIndex === idx;
      return (
        <div key={idx} className="relative flex gap-3.5 items-start">
          <div className="flex flex-col items-center shrink-0 pt-1">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-mono-tabular font-bold ${
                isActive
                  ? 'border-[#5B4FE9] bg-[#5B4FE9] text-white'
                  : 'border-[#5B4FE9]/40 bg-[#FAF9F6] text-[#111C35]'
              }`}
            >
              {idx + 1}
            </div>
            {idx < events.length - 1 && (
              <div className="mt-1 h-8 w-px bg-[#D7D2C6]" aria-hidden="true" />
            )}
          </div>
          <div
            className={`flex-1 rounded-xl border p-3.5 transition-colors ${
              isActive
                ? 'border-[#5B4FE9] bg-[#EEF2FF]/60'
                : 'border-[#E5E2DA] bg-[#FAF9F6]'
            }`}
          >
            {ev.dateOrOrder && (
              <p className="font-mono-tabular text-[11px] font-semibold text-[#5B4FE9]">
                {ev.dateOrOrder}
              </p>
            )}
            <p className="mt-0.5 text-sm font-bold text-[#111C35]">{ev.title}</p>
            {ev.detail && <p className="mt-1 text-xs leading-relaxed text-[#4B556B]">{ev.detail}</p>}
          </div>
        </div>
      );
    })}
  </div>
);

const IllustrationPrimitivesSvg: React.FC<{
  elements: IllustrationPrimitive[];
  title: string;
}> = ({ elements, title }) => (
  <svg
    viewBox="0 0 800 480"
    role="img"
    aria-label={`Illustration: ${title}`}
    className="w-full h-auto block"
  >
    <defs>
      <marker id="edv-illus-arrow" markerWidth="9" markerHeight="7" refX="8" refY="3.5" orient="auto">
        <polygon points="0 0, 9 3.5, 0 7" fill="#111C35" />
      </marker>
    </defs>
    <rect x="0" y="0" width="800" height="480" fill="#FDFCFA" />
    {elements.map((el, idx) => {
      const fill = el.fill || '#EEF2FF';
      const stroke = el.stroke || '#111C35';
      if (el.shape === 'rect') {
        return (
          <g key={idx}>
            <rect
              x={el.x ?? 50}
              y={el.y ?? 50}
              width={el.width ?? 120}
              height={el.height ?? 60}
              rx={8}
              fill={fill}
              stroke={stroke}
              strokeWidth={1.75}
            />
            {el.label && (
              <text
                x={(el.x ?? 50) + (el.width ?? 120) / 2}
                y={(el.y ?? 50) + (el.height ?? 60) / 2 + 4}
                textAnchor="middle"
                fontSize="13"
                fontWeight="600"
                fill="#111C35"
              >
                {el.label}
              </text>
            )}
          </g>
        );
      }
      if (el.shape === 'circle') {
        return (
          <g key={idx}>
            <circle
              cx={el.x ?? 100}
              cy={el.y ?? 100}
              r={el.r ?? 36}
              fill={fill}
              stroke={stroke}
              strokeWidth={1.75}
            />
            {el.label && (
              <text
                x={el.x ?? 100}
                y={(el.y ?? 100) + 4}
                textAnchor="middle"
                fontSize="12"
                fontWeight="600"
                fill="#111C35"
              >
                {el.label}
              </text>
            )}
          </g>
        );
      }
      if (el.shape === 'ellipse') {
        return (
          <g key={idx}>
            <ellipse
              cx={el.x ?? 150}
              cy={el.y ?? 150}
              rx={el.rx ?? 60}
              ry={el.ry ?? 36}
              fill={fill}
              stroke={stroke}
              strokeWidth={1.75}
            />
            {el.label && (
              <text
                x={el.x ?? 150}
                y={(el.y ?? 150) + 4}
                textAnchor="middle"
                fontSize="12"
                fontWeight="600"
                fill="#111C35"
              >
                {el.label}
              </text>
            )}
          </g>
        );
      }
      if (el.shape === 'line' || el.shape === 'arrow') {
        return (
          <g key={idx}>
            <line
              x1={el.x ?? 0}
              y1={el.y ?? 0}
              x2={el.x2 ?? 100}
              y2={el.y2 ?? 100}
              stroke={stroke}
              strokeWidth={2}
              markerEnd={el.shape === 'arrow' ? 'url(#edv-illus-arrow)' : undefined}
            />
            {el.label && (
              <text
                x={((el.x ?? 0) + (el.x2 ?? 100)) / 2}
                y={((el.y ?? 0) + (el.y2 ?? 100)) / 2 - 8}
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="600"
                fill="#111C35"
              >
                {el.label}
              </text>
            )}
          </g>
        );
      }
      if (el.shape === 'polygon' && el.points) {
        return (
          <polygon
            key={idx}
            points={el.points}
            fill={fill}
            stroke={stroke}
            strokeWidth={1.75}
          />
        );
      }
      if (el.shape === 'path' && el.d) {
        return (
          <path
            key={idx}
            d={el.d}
            fill={el.fill || 'none'}
            stroke={stroke}
            strokeWidth={2}
          />
        );
      }
      if (el.shape === 'text' && (el.text || el.label)) {
        return (
          <text
            key={idx}
            x={el.x ?? 100}
            y={el.y ?? 100}
            fontSize="13"
            fontWeight="600"
            fill="#111C35"
          >
            {el.text || el.label}
          </text>
        );
      }
      return null;
    })}
  </svg>
);

const ComparisonDiagramSvg: React.FC<{
  comparison: ComparisonDiagramSpec;
  title: string;
  activeStepIndex?: number;
}> = ({ comparison, title, activeStepIndex }) => {
  const wrapPoint = (text: string, maxChars = 34) => wrapLabel(text, maxChars);
  const leftWrapped = comparison.left.points.map((p) => wrapPoint(p));
  const rightWrapped = comparison.right.points.map((p) => wrapPoint(p));
  const maxRows = Math.max(leftWrapped.length, rightWrapped.length, 1);

  const rowHeights = Array.from({ length: maxRows }, (_, idx) => {
    const linesCount = Math.max(
      leftWrapped[idx]?.length || 1,
      rightWrapped[idx]?.length || 1
    );
    return Math.max(40, linesCount * 16 + 18);
  });

  const rowsStartY = 112;
  const totalRowsH = rowHeights.reduce((sum, h) => sum + h + 10, 0);
  const sharedHeight = comparison.sharedBasis?.length
    ? 44 + comparison.sharedBasis.length * 20
    : 0;
  const cardH = 68 + totalRowsH + 14;
  const svgW = 760;
  const svgH = Math.max(300, rowsStartY - 52 + cardH + (sharedHeight ? sharedHeight + 24 : 24));
  const colW = 316;
  const leftX = 32;
  const rightX = svgW - 32 - colW;

  let runningY = rowsStartY;
  const rowTops = rowHeights.map((h) => {
    const y = runningY;
    runningY += h + 10;
    return y;
  });

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      role="img"
      aria-label={`Comparison diagram: ${title}`}
      className="w-full h-auto block select-none"
    >
      <rect x="0" y="0" width={svgW} height={svgH} fill="#FFFFFF" />

      {/* Left Column Card */}
      <rect
        x={leftX}
        y={24}
        width={colW}
        height={cardH}
        rx={14}
        fill="#F8FAFF"
        stroke="#2563EB"
        strokeWidth={1.75}
      />
      <rect x={leftX} y={24} width={colW} height={62} rx={14} fill="#EFF6FF" />
      <rect x={leftX} y={70} width={colW} height={16} fill="#EFF6FF" />
      <line x1={leftX} y1={86} x2={leftX + colW} y2={86} stroke="#BFDBFE" strokeWidth={1.2} />
      <text
        x={leftX + colW / 2}
        y={comparison.left.badge ? 50 : 60}
        textAnchor="middle"
        fontSize="15"
        fontWeight="700"
        fill="#111C35"
      >
        {comparison.left.name.slice(0, 32)}
      </text>
      {comparison.left.badge && (
        <text
          x={leftX + colW / 2}
          y={70}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="#2563EB"
        >
          {comparison.left.badge}
        </text>
      )}

      {/* Right Column Card */}
      <rect
        x={rightX}
        y={24}
        width={colW}
        height={cardH}
        rx={14}
        fill="#FAF9FF"
        stroke="#5B4FE9"
        strokeWidth={1.75}
      />
      <rect x={rightX} y={24} width={colW} height={62} rx={14} fill="#EEF2FF" />
      <rect x={rightX} y={70} width={colW} height={16} fill="#EEF2FF" />
      <line x1={rightX} y1={86} x2={rightX + colW} y2={86} stroke="#C7D2FE" strokeWidth={1.2} />
      <text
        x={rightX + colW / 2}
        y={comparison.right.badge ? 50 : 60}
        textAnchor="middle"
        fontSize="15"
        fontWeight="700"
        fill="#111C35"
      >
        {comparison.right.name.slice(0, 32)}
      </text>
      {comparison.right.badge && (
        <text
          x={rightX + colW / 2}
          y={70}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="#5B4FE9"
        >
          {comparison.right.badge}
        </text>
      )}

      {/* Center VS Marker */}
      <circle cx={svgW / 2} cy={55} r={19} fill="#111C35" />
      <text x={svgW / 2} y={59} textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">
        VS
      </text>
      <line
        x1={svgW / 2}
        y1={78}
        x2={svgW / 2}
        y2={24 + cardH - 12}
        stroke="#E5E2DA"
        strokeDasharray="4 4"
        strokeWidth={1.5}
      />

      {/* Paired Comparison Rows */}
      {rowTops.map((ry, idx) => {
        const rh = rowHeights[idx];
        const isActive = activeStepIndex === idx;
        const leftLines = leftWrapped[idx] || [];
        const rightLines = rightWrapped[idx] || [];

        return (
          <g key={idx}>
            <line
              x1={leftX + colW}
              y1={ry + rh / 2}
              x2={rightX}
              y2={ry + rh / 2}
              stroke={isActive ? '#5B4FE9' : '#D7D2C6'}
              strokeWidth={isActive ? 2 : 1.2}
            />
            <circle
              cx={svgW / 2}
              cy={ry + rh / 2}
              r={10}
              fill={isActive ? '#5B4FE9' : '#FAF9F6'}
              stroke={isActive ? '#5B4FE9' : '#D7D2C6'}
              strokeWidth={1.5}
            />
            <text
              x={svgW / 2}
              y={ry + rh / 2 + 4}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={isActive ? '#FFFFFF' : '#4B556B'}
            >
              {idx + 1}
            </text>

            {/* Left Cell */}
            {leftLines.length > 0 && (
              <g>
                <rect
                  x={leftX + 12}
                  y={ry}
                  width={colW - 24}
                  height={rh}
                  rx={8}
                  fill="#FFFFFF"
                  stroke={isActive ? '#2563EB' : '#E5E2DA'}
                  strokeWidth={isActive ? 1.8 : 1}
                />
                {leftLines.map((ln, lIdx) => (
                  <text
                    key={lIdx}
                    x={leftX + 24}
                    y={ry + 21 + lIdx * 16}
                    fontSize="12"
                    fontWeight="500"
                    fill="#111C35"
                  >
                    {ln}
                  </text>
                ))}
              </g>
            )}

            {/* Right Cell */}
            {rightLines.length > 0 && (
              <g>
                <rect
                  x={rightX + 12}
                  y={ry}
                  width={colW - 24}
                  height={rh}
                  rx={8}
                  fill="#FFFFFF"
                  stroke={isActive ? '#5B4FE9' : '#E5E2DA'}
                  strokeWidth={isActive ? 1.8 : 1}
                />
                {rightLines.map((ln, lIdx) => (
                  <text
                    key={lIdx}
                    x={rightX + 24}
                    y={ry + 21 + lIdx * 16}
                    fontSize="12"
                    fontWeight="500"
                    fill="#111C35"
                  >
                    {ln}
                  </text>
                ))}
              </g>
            )}
          </g>
        );
      })}

      {/* Shared / Key Contrast Bridge */}
      {comparison.sharedBasis && comparison.sharedBasis.length > 0 && (
        <g>
          <rect
            x={leftX}
            y={24 + cardH + 14}
            width={svgW - leftX * 2}
            height={sharedHeight}
            rx={12}
            fill="#FAF9F6"
            stroke="#E5E2DA"
            strokeWidth={1.25}
          />
          <text x={leftX + 16} y={24 + cardH + 34} fontSize="11.5" fontWeight="700" fill="#5B4FE9">
            SHARED BASIS &amp; KEY DISTINCTION
          </text>
          {comparison.sharedBasis.map((item, bIdx) => (
            <text
              key={bIdx}
              x={leftX + 16}
              y={24 + cardH + 54 + bIdx * 19}
              fontSize="12"
              fontWeight="500"
              fill="#111C35"
            >
              • {item.slice(0, 86)}
            </text>
          ))}
        </g>
      )}
    </svg>
  );
};

export const DiagramRenderer: React.FC<DiagramRendererProps> = ({
  spec,
  activeStepIndex,
  onSelectNode,
}) => {
  if (spec.comparisonSpec) {
    return (
      <ComparisonDiagramSvg
        comparison={spec.comparisonSpec}
        title={spec.title}
        activeStepIndex={activeStepIndex}
      />
    );
  }

  if (spec.visualType === 'timeline' && spec.timelineEvents?.length) {
    return <TimelineRenderer events={spec.timelineEvents} activeIndex={activeStepIndex} />;
  }

  if (spec.illustrationElements?.length && !spec.nodes?.length) {
    return <IllustrationPrimitivesSvg elements={spec.illustrationElements} title={spec.title} />;
  }

  const nodes = spec.nodes || [];
  const connections = spec.connections || [];

  const layout = useMemo(
    () => layoutGraph(nodes, connections, spec.visualType),
    [nodes, connections, spec.visualType]
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    layout.positioned.forEach((n) => map.set(n.id, n));
    return map;
  }, [layout.positioned]);

  const highlightedNodeId =
    typeof activeStepIndex === 'number' && nodes[activeStepIndex]
      ? nodes[activeStepIndex].id
      : undefined;

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="img"
      aria-label={`Diagram: ${spec.title}`}
      className="w-full h-auto block select-none"
    >
      <defs>
        <marker
          id="edv-arrow"
          markerWidth="10"
          markerHeight="7"
          refX="9"
          refY="3.5"
          orient="auto"
        >
          <polygon points="0 0, 10 3.5, 0 7" fill="#4B556B" />
        </marker>
        <marker
          id="edv-arrow-active"
          markerWidth="10"
          markerHeight="7"
          refX="9"
          refY="3.5"
          orient="auto"
        >
          <polygon points="0 0, 10 3.5, 0 7" fill="#5B4FE9" />
        </marker>
        <marker
          id="edv-arrow-start"
          markerWidth="10"
          markerHeight="7"
          refX="1"
          refY="3.5"
          orient="auto"
        >
          <polygon points="10 0, 0 3.5, 10 7" fill="#4B556B" />
        </marker>
      </defs>

      {/* Directional Connections */}
      {connections.map((conn, idx) => {
        const from = nodeById.get(conn.from);
        const to = nodeById.get(conn.to);
        if (!from || !to) return null;

        const { x1, y1, x2, y2, curveOffset } = getEdgeAnchor(from, to);
        const isEdgeActive = Boolean(highlightedNodeId && conn.from === highlightedNodeId);
        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2 + curveOffset;

        const pathD =
          curveOffset !== 0
            ? `M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`
            : `M ${x1} ${y1} L ${x2} ${y2}`;

        const labelX = midX;
        const labelY = curveOffset !== 0 ? (y1 + y2) / 2 + curveOffset * 0.55 : midY;

        return (
          <g key={`edge-${idx}`}>
            <path
              d={pathD}
              fill="none"
              stroke={isEdgeActive ? '#5B4FE9' : '#4B556B'}
              strokeWidth={isEdgeActive ? 2.4 : 1.75}
              strokeDasharray={conn.style === 'dashed' ? '5 4' : undefined}
              markerEnd={isEdgeActive ? 'url(#edv-arrow-active)' : 'url(#edv-arrow)'}
              markerStart={conn.style === 'bidirectional' ? 'url(#edv-arrow-start)' : undefined}
            />
            {conn.label && (
              <g>
                <rect
                  x={labelX - Math.min(conn.label.length * 3.4 + 10, 74)}
                  y={labelY - 11}
                  width={Math.min(conn.label.length * 6.8 + 20, 148)}
                  height={20}
                  rx={5}
                  fill="#FFFFFF"
                  stroke="#E5E2DA"
                />
                <text
                  x={labelX}
                  y={labelY + 3}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={isEdgeActive ? '#5B4FE9' : '#111C35'}
                >
                  {conn.label}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {/* Nodes */}
      {layout.positioned.map((node) => {
        const isHighlighted = highlightedNodeId === node.id;
        const colors = getNodeColors(node.type, isHighlighted);
        const cx = node.x + node.w / 2;
        const cy = node.y + node.h / 2;
        const isDecision = node.type === 'decision';

        return (
          <g
            key={node.id}
            onClick={() => onSelectNode?.(node.id)}
            style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
          >
            {isDecision ? (
              <polygon
                points={`${cx},${node.y - 4} ${node.x + node.w + 6},${cy} ${cx},${
                  node.y + node.h + 4
                } ${node.x - 6},${cy}`}
                fill={colors.fill}
                stroke={colors.stroke}
                strokeWidth={isHighlighted ? 2.5 : 1.75}
              />
            ) : (
              <rect
                x={node.x}
                y={node.y}
                width={node.w}
                height={node.h}
                rx={11}
                fill={colors.fill}
                stroke={colors.stroke}
                strokeWidth={isHighlighted ? 2.5 : 1.6}
              />
            )}

            {node.lines.map((line, lIdx) => {
              const totalTextH = node.lines.length * 16;
              const baseLineY =
                cy - totalTextH / 2 + 12 + lIdx * 16 - (node.sublabel ? 7 : 0);
              return (
                <text
                  key={lIdx}
                  x={cx}
                  y={baseLineY}
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="700"
                  fill={colors.text}
                >
                  {line}
                </text>
              );
            })}

            {node.sublabel && (
              <text
                x={cx}
                y={node.y + node.h - 11}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="500"
                fill="#4B556B"
              >
                {node.sublabel.slice(0, 24)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};
