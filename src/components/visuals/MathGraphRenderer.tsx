import React, { useMemo, useState } from 'react';
import type { MathPlotSpec } from '../../types/edvanta';
import { evaluateMathExpression } from '../../utils/mathExpression';

interface MathGraphRendererProps {
  mathPlot: MathPlotSpec;
  title: string;
}

const CURVE_COLORS = ['#5B4FE9', '#2563EB', '#059669', '#D97706'];

function buildNiceTicks(min: number, max: number, targetCount = 6): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const rawStep = span / targetCount;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow10;
  let step = pow10;
  if (norm >= 5) step = 5 * pow10;
  else if (norm >= 2) step = 2 * pow10;

  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.001; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

export const MathGraphRenderer: React.FC<MathGraphRendererProps> = ({ mathPlot, title }) => {
  const initialParams = useMemo(() => {
    const map: Record<string, number> = {};
    mathPlot.parameters?.forEach((p) => {
      map[p.name] = p.defaultVal;
    });
    return map;
  }, [mathPlot]);

  const [paramValues, setParamValues] = useState<Record<string, number>>(initialParams);
  const [traceX, setTraceX] = useState<number>(() =>
    Number(((mathPlot.xMin + mathPlot.xMax) / 2).toFixed(2))
  );

  const width = 640;
  const height = 400;
  const pad = { top: 24, right: 24, bottom: 42, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { xMin, xMax, yMin, yMax } = mathPlot;
  const toSvgX = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * plotW;
  const toSvgY = (y: number) => pad.top + ((yMax - y) / (yMax - yMin)) * plotH;

  const xTicks = useMemo(() => buildNiceTicks(xMin, xMax, 8), [xMin, xMax]);
  const yTicks = useMemo(() => buildNiceTicks(yMin, yMax, 6), [yMin, yMax]);

  const sampledCurves = useMemo(() => {
    const samples = 220;
    const ySpan = yMax - yMin;

    return mathPlot.equations.map((eq, eqIdx) => {
      const segments: string[] = [];
      let currentPath = '';
      let prevY: number | null = null;

      for (let i = 0; i <= samples; i += 1) {
        const x = xMin + (i / samples) * (xMax - xMin);
        let y = Number.NaN;
        try {
          y = evaluateMathExpression(eq.expr, x, paramValues);
        } catch {
          y = Number.NaN;
        }

        const outOfRange =
          !Number.isFinite(y) || y < yMin - ySpan * 0.6 || y > yMax + ySpan * 0.6;
        const jumpDiscontinuity = prevY !== null && Math.abs(y - prevY) > ySpan * 1.4;

        if (outOfRange || jumpDiscontinuity) {
          if (currentPath) {
            segments.push(currentPath);
            currentPath = '';
          }
          prevY = Number.isFinite(y) ? y : null;
          continue;
        }

        const sx = toSvgX(x).toFixed(2);
        const sy = toSvgY(y).toFixed(2);
        currentPath += currentPath ? ` L ${sx} ${sy}` : `M ${sx} ${sy}`;
        prevY = y;
      }

      if (currentPath) segments.push(currentPath);

      return {
        label: eq.label || `y = ${eq.expr}`,
        expr: eq.expr,
        color: eq.color || CURVE_COLORS[eqIdx % CURVE_COLORS.length],
        segments,
      };
    });
  }, [mathPlot, paramValues, xMin, xMax, yMin, yMax]);

  const traceY = useMemo(() => {
    const first = mathPlot.equations[0];
    if (!first) return Number.NaN;
    try {
      return evaluateMathExpression(first.expr, traceX, paramValues);
    } catch {
      return Number.NaN;
    }
  }, [mathPlot.equations, traceX, paramValues]);

  const zeroX = xMin <= 0 && xMax >= 0 ? toSvgX(0) : null;
  const zeroY = yMin <= 0 && yMax >= 0 ? toSvgY(0) : null;

  return (
    <div className="space-y-3">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#111C35]">
        {sampledCurves.map((c, idx) => (
          <div key={idx} className="flex items-center gap-2 font-mono-tabular font-medium">
            <span
              className="inline-block h-2.5 w-5 rounded-xs"
              style={{ backgroundColor: c.color }}
              aria-hidden="true"
            />
            <span>{c.label}</span>
          </div>
        ))}
      </div>

      {/* SVG Coordinate Plane */}
      <div className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Coordinate graph for ${title}`}
          className="w-full h-auto block select-none"
        >
          <defs>
            <clipPath id="math-plot-clip">
              <rect x={pad.left} y={pad.top} width={plotW} height={plotH} />
            </clipPath>
          </defs>

          {/* Gridlines */}
          {xTicks.map((tick) => {
            const sx = toSvgX(tick);
            return (
              <g key={`x-${tick}`}>
                <line
                  x1={sx}
                  y1={pad.top}
                  x2={sx}
                  y2={pad.top + plotH}
                  stroke="#EFECE6"
                  strokeWidth={1}
                />
                <text
                  x={sx}
                  y={pad.top + plotH + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#4B556B"
                  className="font-mono-tabular"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {yTicks.map((tick) => {
            const sy = toSvgY(tick);
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={pad.left}
                  y1={sy}
                  x2={pad.left + plotW}
                  y2={sy}
                  stroke="#EFECE6"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={sy + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#4B556B"
                  className="font-mono-tabular"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Plot Border */}
          <rect
            x={pad.left}
            y={pad.top}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#D7D2C6"
            strokeWidth={1}
          />

          {/* Primary Axes x=0 and y=0 */}
          {zeroX !== null && (
            <line
              x1={zeroX}
              y1={pad.top}
              x2={zeroX}
              y2={pad.top + plotH}
              stroke="#111C35"
              strokeWidth={1.5}
            />
          )}
          {zeroY !== null && (
            <line
              x1={pad.left}
              y1={zeroY}
              x2={pad.left + plotW}
              y2={zeroY}
              stroke="#111C35"
              strokeWidth={1.5}
            />
          )}

          {/* Curves */}
          <g clipPath="url(#math-plot-clip)">
            {sampledCurves.map((c, idx) =>
              c.segments.map((d, sIdx) => (
                <path
                  key={`${idx}-${sIdx}`}
                  d={d}
                  fill="none"
                  stroke={c.color}
                  strokeWidth={2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))
            )}

            {/* Notable Points (vertex / intercepts) */}
            {mathPlot.notablePoints?.map((pt, idx) => {
              const px = toSvgX(pt.x);
              const py = toSvgY(pt.y);
              if (px < pad.left || px > pad.left + plotW || py < pad.top || py > pad.top + plotH) {
                return null;
              }
              return (
                <g key={`pt-${idx}`}>
                  <circle cx={px} cy={py} r={4.5} fill="#FFFFFF" stroke="#111C35" strokeWidth={2} />
                  <rect
                    x={Math.min(px + 6, pad.left + plotW - 110)}
                    y={Math.max(py - 20, pad.top + 4)}
                    width={Math.min(pt.label.length * 6.5 + 14, 130)}
                    height={18}
                    rx={4}
                    fill="#FAF9F6"
                    stroke="#D7D2C6"
                  />
                  <text
                    x={Math.min(px + 12, pad.left + plotW - 104)}
                    y={Math.max(py - 8, pad.top + 16)}
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#111C35"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}

            {/* Interactive Trace Point */}
            {Number.isFinite(traceY) && traceY >= yMin && traceY <= yMax && (
              <g>
                <line
                  x1={toSvgX(traceX)}
                  y1={pad.top}
                  x2={toSvgX(traceX)}
                  y2={pad.top + plotH}
                  stroke="#5B4FE9"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
                <circle
                  cx={toSvgX(traceX)}
                  cy={toSvgY(traceY)}
                  r={5.5}
                  fill="#5B4FE9"
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              </g>
            )}
          </g>

          {/* Axis Labels */}
          <text
            x={pad.left + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            fontSize="12"
            fontWeight="600"
            fill="#111C35"
          >
            {mathPlot.xAxisLabel || 'x'}
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fontSize="12"
            fontWeight="600"
            fill="#111C35"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          >
            {mathPlot.yAxisLabel || 'y'}
          </text>
        </svg>
      </div>

      {/* Interactive Controls: Coordinate Tracer + Optional Equation Parameters */}
      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 space-y-3">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <label htmlFor="math-trace-x" className="text-xs font-semibold text-[#111C35]">
            Inspect Coordinate Value
          </label>
          <span className="font-mono-tabular text-xs font-semibold text-[#5B4FE9]">
            x = {traceX.toFixed(2)} {'->'} y ={' '}
            {Number.isFinite(traceY) ? traceY.toFixed(2) : 'undefined'}
          </span>
        </div>
        <input
          id="math-trace-x"
          type="range"
          min={xMin}
          max={xMax}
          step={(xMax - xMin) / 100}
          value={traceX}
          onChange={(e) => setTraceX(Number(e.target.value))}
          className="w-full accent-[#5B4FE9] min-h-[32px]"
        />

        {mathPlot.parameters && mathPlot.parameters.length > 0 && (
          <div className="grid grid-cols-1 gap-3 border-t border-[#E5E2DA] pt-3 sm:grid-cols-2">
            {mathPlot.parameters.map((p) => {
              const val = paramValues[p.name] ?? p.defaultVal;
              return (
                <div key={p.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#111C35]">{p.label}</span>
                    <span className="font-mono-tabular font-semibold text-[#5B4FE9]">
                      {p.name} = {val}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={val}
                    onChange={(e) =>
                      setParamValues((prev) => ({
                        ...prev,
                        [p.name]: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#5B4FE9]"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
