import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { AtomicSpec, GeometrySpec, VisualSpec } from '../../types/edvanta';

/* ============================================================================
 * 1. SERIES & PARALLEL ELECTRICAL CIRCUIT SIMULATION (Ohm's Law + Electrons)
 * ========================================================================== */
export const CircuitSimulation: React.FC<{ initialMode?: 'series' | 'parallel' | 'both' }> = ({
  initialMode,
}) => {
  const [mode, setMode] = useState<'series' | 'parallel'>(
    initialMode === 'parallel' ? 'parallel' : 'series'
  );
  const [switchClosed, setSwitchClosed] = useState(true);
  const [voltage, setVoltage] = useState(12);
  const [r1, setR1] = useState(4);
  const [r2, setR2] = useState(6);
  const [tick, setTick] = useState(0);

  const req = mode === 'series' ? r1 + r2 : (r1 * r2) / (r1 + r2);
  const totalCurrent = switchClosed ? voltage / req : 0;
  const i1 = switchClosed ? (mode === 'series' ? totalCurrent : voltage / r1) : 0;
  const i2 = switchClosed ? (mode === 'series' ? totalCurrent : voltage / r2) : 0;

  useEffect(() => {
    if (!switchClosed) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const speed = Math.min(2.8, Math.max(0.25, totalCurrent * 0.25));
      setTick((t) => (t + dt * speed) % 1);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [switchClosed, totalCurrent]);

  const electronDotsSeries = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84].map((offset) => {
    const p = (offset + tick) % 1;
    // Perimeter loop: top (90,65)->(550,65), right ->(550,255), bottom ->(90,255), left ->(90,65)
    if (p < 0.35) {
      const k = p / 0.35;
      return { x: 90 + k * 460, y: 65 };
    }
    if (p < 0.5) {
      const k = (p - 0.35) / 0.15;
      return { x: 550, y: 65 + k * 190 };
    }
    if (p < 0.85) {
      const k = (p - 0.5) / 0.35;
      return { x: 550 - k * 460, y: 255 };
    }
    const k = (p - 0.85) / 0.15;
    return { x: 90, y: 255 - k * 190 };
  });

  const electronDotsParallelTop = [0, 0.2, 0.4, 0.6, 0.8].map((offset) => {
    const p = (offset + tick) % 1;
    if (p < 0.4) return { x: 110 + (p / 0.4) * 420, y: 75 };
    if (p < 0.5) return { x: 530, y: 75 + ((p - 0.4) / 0.1) * 190 };
    if (p < 0.9) return { x: 530 - ((p - 0.5) / 0.4) * 420, y: 265 };
    return { x: 110, y: 265 - ((p - 0.9) / 0.1) * 190 };
  });

  const electronDotsParallelMid = [0.1, 0.35, 0.6, 0.85].map((offset) => {
    const p = (offset + tick * (i2 / Math.max(0.1, i1))) % 1;
    return { x: 200 + p * 250, y: 165 };
  });

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-1">
          <button
            type="button"
            onClick={() => setMode('series')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'series' ? 'bg-[#5B4FE9] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
            }`}
          >
            Series Circuit
          </button>
          <button
            type="button"
            onClick={() => setMode('parallel')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'parallel' ? 'bg-[#5B4FE9] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
            }`}
          >
            Parallel Circuit
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSwitchClosed((v) => !v)}
          className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
            switchClosed
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          Switch: {switchClosed ? 'CLOSED (ON)' : 'OPEN (OFF)'}
        </button>
      </div>

      {/* SVG Circuit Canvas */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg
          viewBox="0 0 640 315"
          role="img"
          aria-label={`${mode} circuit simulation`}
          className="w-full h-auto block select-none"
        >
          {mode === 'series' ? (
            <g>
              {/* Wire Loop */}
              <path
                d="M 90 135 L 90 65 L 220 65 M 275 65 L 550 65 L 550 255 L 90 255 L 90 185"
                fill="none"
                stroke="#111C35"
                strokeWidth="3"
              />
              {/* Switch */}
              <circle cx="220" cy="65" r="4.5" fill="#111C35" />
              <circle cx="275" cy="65" r="4.5" fill="#111C35" />
              <line
                x1="220"
                y1="65"
                x2={switchClosed ? 275 : 265}
                y2={switchClosed ? 65 : 38}
                stroke="#5B4FE9"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <text x="247" y="28" textAnchor="middle" fontSize="12" fontWeight="600" fill="#4B556B">
                Switch ({switchClosed ? 'Closed' : 'Open'})
              </text>

              {/* DC Battery on Left */}
              <line x1="70" y1="145" x2="110" y2="145" stroke="#111C35" strokeWidth="4" />
              <line x1="78" y1="157" x2="102" y2="157" stroke="#111C35" strokeWidth="2.5" />
              <line x1="70" y1="169" x2="110" y2="169" stroke="#111C35" strokeWidth="4" />
              <line x1="78" y1="181" x2="102" y2="181" stroke="#111C35" strokeWidth="2.5" />
              <text x="58" y="148" textAnchor="end" fontSize="13" fontWeight="700" fill="#DC2626">
                +
              </text>
              <text x="58" y="185" textAnchor="end" fontSize="13" fontWeight="700" fill="#2563EB">
                −
              </text>
              <text x="48" y="167" textAnchor="end" fontSize="12" fontWeight="700" fill="#111C35">
                {voltage}V
              </text>

              {/* Resistor R1 */}
              <rect
                x="335"
                y="47"
                width="105"
                height="36"
                rx="6"
                fill="#EEF2FF"
                stroke="#5B4FE9"
                strokeWidth="2"
              />
              <text x="387" y="70" textAnchor="middle" fontSize="13" fontWeight="700" fill="#111C35">
                R1 = {r1} Ω
              </text>

              {/* Resistor R2 */}
              <rect
                x="265"
                y="237"
                width="110"
                height="36"
                rx="6"
                fill="#ECFDF5"
                stroke="#059669"
                strokeWidth="2"
              />
              <text x="320" y="260" textAnchor="middle" fontSize="13" fontWeight="700" fill="#111C35">
                R2 = {r2} Ω
              </text>

              {/* Ammeter */}
              <circle cx="550" cy="160" r="24" fill="#FFFFFF" stroke="#111C35" strokeWidth="2.5" />
              <text x="550" y="158" textAnchor="middle" fontSize="13" fontWeight="700" fill="#111C35">
                A
              </text>
              <text x="550" y="172" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#5B4FE9">
                {totalCurrent.toFixed(2)}A
              </text>

              {/* Moving Electrons */}
              {switchClosed &&
                electronDotsSeries.map((pt, idx) => (
                  <circle key={idx} cx={pt.x} cy={pt.y} r="5" fill="#2563EB" />
                ))}
            </g>
          ) : (
            <g>
              {/* Main Loop + Parallel Branches */}
              <path
                d="M 110 140 L 110 75 L 155 75 M 195 75 L 530 75 L 530 265 L 110 265 L 110 190"
                fill="none"
                stroke="#111C35"
                strokeWidth="3"
              />
              {/* Branch 1 (y=75) and Branch 2 (y=165) */}
              <line x1="210" y1="75" x2="210" y2="265" stroke="#111C35" strokeWidth="2.5" />
              <line x1="450" y1="75" x2="450" y2="265" stroke="#111C35" strokeWidth="2.5" />
              <line x1="210" y1="165" x2="450" y2="165" stroke="#111C35" strokeWidth="2.5" />

              {/* Junction Dots */}
              <circle cx="210" cy="75" r="4.5" fill="#111C35" />
              <circle cx="450" cy="75" r="4.5" fill="#111C35" />
              <circle cx="210" cy="165" r="4.5" fill="#111C35" />
              <circle cx="450" cy="165" r="4.5" fill="#111C35" />

              {/* Switch */}
              <circle cx="155" cy="75" r="4" fill="#111C35" />
              <circle cx="195" cy="75" r="4" fill="#111C35" />
              <line
                x1="155"
                y1="75"
                x2={switchClosed ? 195 : 187}
                y2={switchClosed ? 75 : 52}
                stroke="#5B4FE9"
                strokeWidth="3.5"
              />

              {/* Battery */}
              <line x1="90" y1="150" x2="130" y2="150" stroke="#111C35" strokeWidth="4" />
              <line x1="98" y1="162" x2="122" y2="162" stroke="#111C35" strokeWidth="2.5" />
              <line x1="90" y1="174" x2="130" y2="174" stroke="#111C35" strokeWidth="4" />
              <line x1="98" y1="186" x2="122" y2="186" stroke="#111C35" strokeWidth="2.5" />
              <text x="76" y="170" textAnchor="end" fontSize="12" fontWeight="700" fill="#111C35">
                {voltage}V
              </text>

              {/* R1 Branch */}
              <rect
                x="280"
                y="57"
                width="105"
                height="36"
                rx="6"
                fill="#EEF2FF"
                stroke="#5B4FE9"
                strokeWidth="2"
              />
              <text x="332" y="79" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#111C35">
                R1 = {r1} Ω ({i1.toFixed(1)}A)
              </text>

              {/* R2 Branch */}
              <rect
                x="280"
                y="147"
                width="105"
                height="36"
                rx="6"
                fill="#ECFDF5"
                stroke="#059669"
                strokeWidth="2"
              />
              <text x="332" y="169" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#111C35">
                R2 = {r2} Ω ({i2.toFixed(1)}A)
              </text>

              {/* Total Ammeter */}
              <circle cx="530" cy="170" r="24" fill="#FFFFFF" stroke="#111C35" strokeWidth="2.5" />
              <text x="530" y="168" textAnchor="middle" fontSize="13" fontWeight="700" fill="#111C35">
                A
              </text>
              <text x="530" y="182" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#5B4FE9">
                {totalCurrent.toFixed(2)}A
              </text>

              {/* Moving Electrons */}
              {switchClosed &&
                electronDotsParallelTop.map((pt, idx) => (
                  <circle key={`pt-${idx}`} cx={pt.x} cy={pt.y} r="4.5" fill="#2563EB" />
                ))}
              {switchClosed &&
                electronDotsParallelMid.map((pt, idx) => (
                  <circle key={`pm-${idx}`} cx={pt.x} cy={pt.y} r="4.5" fill="#059669" />
                ))}
            </g>
          )}
        </svg>
      </div>

      {/* Live Ohm's Law Readout & Parameter Sliders */}
      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-[#E5E2DA] bg-white p-2">
            <p className="text-[#4B556B]">Equivalent R</p>
            <p className="font-mono-tabular text-sm font-bold text-[#111C35]">{req.toFixed(2)} Ω</p>
          </div>
          <div className="rounded-lg border border-[#E5E2DA] bg-white p-2">
            <p className="text-[#4B556B]">Total Current I</p>
            <p className="font-mono-tabular text-sm font-bold text-[#5B4FE9]">
              {totalCurrent.toFixed(2)} A
            </p>
          </div>
          <div className="rounded-lg border border-[#E5E2DA] bg-white p-2">
            <p className="text-[#4B556B]">Branch I1 / I2</p>
            <p className="font-mono-tabular text-sm font-bold text-[#111C35]">
              {i1.toFixed(1)}A / {i2.toFixed(1)}A
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="font-medium text-[#111C35]">Voltage (V)</span>
              <span className="font-mono-tabular font-semibold text-[#5B4FE9]">{voltage} V</span>
            </div>
            <input
              type="range"
              min={3}
              max={24}
              step={1}
              value={voltage}
              onChange={(e) => setVoltage(Number(e.target.value))}
              className="w-full accent-[#5B4FE9]"
            />
          </label>
          <label className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="font-medium text-[#111C35]">Resistor R1</span>
              <span className="font-mono-tabular font-semibold text-[#5B4FE9]">{r1} Ω</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={r1}
              onChange={(e) => setR1(Number(e.target.value))}
              className="w-full accent-[#5B4FE9]"
            />
          </label>
          <label className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="font-medium text-[#111C35]">Resistor R2</span>
              <span className="font-mono-tabular font-semibold text-[#5B4FE9]">{r2} Ω</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={r2}
              onChange={(e) => setR2(Number(e.target.value))}
              className="w-full accent-[#5B4FE9]"
            />
          </label>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. DC ELECTRIC MOTOR SIMULATION (Armature, Commutator, Fleming's Rule)
 * ========================================================================== */
export const ElectricMotorSimulation: React.FC = () => {
  const [running, setRunning] = useState(true);
  const [reversePolarity, setReversePolarity] = useState(false);
  const [currentLevel, setCurrentLevel] = useState(60);
  const [angle, setAngle] = useState(25);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const dir = reversePolarity ? -1 : 1;
      const degPerSec = 35 + (currentLevel / 100) * 145;
      setAngle((a) => (a + dir * dt * degPerSec + 360) % 360);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running, reversePolarity, currentLevel]);

  const rad = (angle * Math.PI) / 180;
  const coilHalfSpan = Math.cos(rad) * 58;
  const leftSide = 320 - coilHalfSpan;
  const rightSide = 320 + coilHalfSpan;
  const torqueFactor = Math.abs(Math.cos(rad));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#5B4FE9] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4A3ED6]"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{running ? 'Pause Motor' : 'Run Motor'}</span>
          </button>
          <button
            type="button"
            onClick={() => setReversePolarity((v) => !v)}
            className="min-h-[40px] rounded-xl border border-[#E5E2DA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111C35] hover:bg-[#FAF9F6]"
          >
            Reverse Polarity ({reversePolarity ? 'CCW' : 'CW'})
          </button>
        </div>
        <span className="font-mono-tabular text-xs font-medium text-[#4B556B]">
          Coil Angle: {Math.round(angle)}° · Relative Torque: {(torqueFactor * 100).toFixed(0)}%
        </span>
      </div>

      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg viewBox="0 0 640 310" role="img" aria-label="DC Electric Motor interactive diagram" className="w-full h-auto block">
          {/* Magnetic Poles */}
          <rect x="44" y="88" width="94" height="124" rx="8" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
          <text x="91" y="156" textAnchor="middle" fontSize="22" fontWeight="700" fill="#991B1B">
            N
          </text>
          <text x="91" y="176" textAnchor="middle" fontSize="11" fontWeight="600" fill="#991B1B">
            North Pole
          </text>

          <rect x="502" y="88" width="94" height="124" rx="8" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2" />
          <text x="549" y="156" textAnchor="middle" fontSize="22" fontWeight="700" fill="#1E40AF">
            S
          </text>
          <text x="549" y="176" textAnchor="middle" fontSize="11" fontWeight="600" fill="#1E40AF">
            South Pole
          </text>

          {/* Magnetic Field Lines N -> S */}
          {[115, 150, 185].map((y) => (
            <line
              key={y}
              x1="142"
              y1={y}
              x2="498"
              y2={y}
              stroke="#94A3B8"
              strokeDasharray="6 6"
              strokeWidth="1.2"
            />
          ))}
          <text x="320" y="72" textAnchor="middle" fontSize="11.5" fontWeight="600" fill="#4B556B">
            Magnetic Field (B): N → S
          </text>

          {/* Armature Coil (Perspective width changes with cos(angle)) */}
          <polygon
            points={`${leftSide},102 ${rightSide},102 ${rightSide},198 ${leftSide},198`}
            fill="#FEF3C7"
            fillOpacity="0.45"
            stroke="#D97706"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <text x="320" y="154" textAnchor="middle" fontSize="12" fontWeight="700" fill="#111C35">
            Armature Coil
          </text>

          {/* Force Arrows (Fleming's Left-Hand Rule) */}
          {running && Math.abs(coilHalfSpan) > 12 && (
            <>
              <line
                x1={leftSide}
                y1="150"
                x2={leftSide}
                y2={reversePolarity ? 195 : 105}
                stroke="#059669"
                strokeWidth="3"
              />
              <text
                x={leftSide}
                y={reversePolarity ? 212 : 95}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#059669"
              >
                Force {reversePolarity ? '↓' : '↑'}
              </text>
              <line
                x1={rightSide}
                y1="150"
                x2={rightSide}
                y2={reversePolarity ? 105 : 195}
                stroke="#059669"
                strokeWidth="3"
              />
              <text
                x={rightSide}
                y={reversePolarity ? 95 : 212}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#059669"
              >
                Force {reversePolarity ? '↑' : '↓'}
              </text>
            </>
          )}

          {/* Split-ring Commutator & Carbon Brushes */}
          <line x1="305" y1="198" x2="305" y2="232" stroke="#D97706" strokeWidth="3" />
          <line x1="335" y1="198" x2="335" y2="232" stroke="#D97706" strokeWidth="3" />
          <path d="M 294 240 A 18 18 0 0 1 317 224" fill="none" stroke="#5B4FE9" strokeWidth="5" />
          <path d="M 323 224 A 18 18 0 0 1 346 240" fill="none" stroke="#5B4FE9" strokeWidth="5" />
          <rect x="278" y="236" width="14" height="16" fill="#111C35" rx="2" />
          <rect x="348" y="236" width="14" height="16" fill="#111C35" rx="2" />
          <text x="270" y="248" textAnchor="end" fontSize="11" fontWeight="600" fill="#111C35">
            Brush X
          </text>
          <text x="370" y="248" textAnchor="start" fontSize="11" fontWeight="600" fill="#111C35">
            Brush Y
          </text>
          <text x="320" y="268" textAnchor="middle" fontSize="11" fontWeight="600" fill="#5B4FE9">
            Split-Ring Commutator
          </text>

          {/* External DC Battery Circuit */}
          <path d="M 278 244 L 220 244 L 220 290 L 420 290 L 420 244 L 362 244" fill="none" stroke="#111C35" strokeWidth="2.5" />
          <rect x="285" y="278" width="70" height="24" rx="5" fill="#FAF9F6" stroke="#111C35" strokeWidth="1.5" />
          <text x="320" y="294" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#111C35">
            DC Supply
          </text>
        </svg>
      </div>

      <label className="block rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 text-xs space-y-1.5">
        <div className="flex justify-between">
          <span className="font-semibold text-[#111C35]">Armature Current Intensity</span>
          <span className="font-mono-tabular font-semibold text-[#5B4FE9]">{currentLevel}%</span>
        </div>
        <input
          type="range"
          min={15}
          max={100}
          step={5}
          value={currentLevel}
          onChange={(e) => setCurrentLevel(Number(e.target.value))}
          className="w-full accent-[#5B4FE9]"
        />
      </label>
    </div>
  );
};

/* ============================================================================
 * 3. STEP-UP / STEP-DOWN TRANSFORMER SIMULATION
 * ========================================================================== */
export const TransformerSimulation: React.FC = () => {
  const [vp, setVp] = useState(220);
  const [np, setNp] = useState(100);
  const [ns, setNs] = useState(200);
  const [running, setRunning] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? false
      : true
  );
  const [pulse, setPulse] = useState(0.8);

  const vs = (vp * ns) / np;
  const ratio = ns / np;
  const modeLabel = ratio > 1 ? 'Step-Up Transformer' : ratio < 1 ? 'Step-Down Transformer' : 'Isolation (1:1)';

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPulse((p) => (p + dt * 2.2) % (Math.PI * 2));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  const fluxOpacity = 0.35 + 0.55 * Math.abs(Math.sin(pulse));
  const primaryCoils = Math.max(3, Math.min(9, Math.round(np / 30)));
  const secondaryCoils = Math.max(3, Math.min(11, Math.round(ns / 30)));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setRunning((v) => !v)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#5B4FE9] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4A3ED6]"
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{running ? 'Pause Flux' : 'Animate Flux'}</span>
        </button>
        <span className="font-mono-tabular text-xs font-medium text-[#4B556B]">
          Turns Ratio {ns}:{np} ({ratio.toFixed(2)}x)
        </span>
      </div>
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg viewBox="0 0 640 300" role="img" aria-label="Transformer diagram" className="w-full h-auto block">
          {/* Laminated Iron Core */}
          <rect x="190" y="55" width="260" height="190" rx="14" fill="#E2E8F0" stroke="#475569" strokeWidth="2.5" />
          <rect x="242" y="102" width="156" height="96" rx="8" fill="#FFFFFF" stroke="#475569" strokeWidth="2" />
          <text x="320" y="84" textAnchor="middle" fontSize="12" fontWeight="700" fill="#111C35">
            Laminated Soft Iron Core
          </text>

          {/* Alternating Magnetic Flux Loop */}
          <rect
            x="216"
            y="78"
            width="208"
            height="144"
            rx="10"
            fill="none"
            stroke="#5B4FE9"
            strokeWidth="3"
            strokeDasharray="8 6"
            opacity={fluxOpacity}
          />
          <text x="320" y="220" textAnchor="middle" fontSize="11" fontWeight="600" fill="#5B4FE9">
            Alternating Magnetic Flux (Φ)
          </text>

          {/* Primary Winding (Left) */}
          {Array.from({ length: primaryCoils }).map((_, idx) => {
            const y = 110 + (idx / Math.max(1, primaryCoils - 1)) * 80;
            return (
              <ellipse key={`p-${idx}`} cx="216" cy={y} rx="34" ry="7" fill="none" stroke="#DC2626" strokeWidth="3" />
            );
          })}
          <path d="M 182 110 L 105 110 M 182 190 L 105 190" stroke="#111C35" strokeWidth="2.5" />
          <circle cx="95" cy="150" r="24" fill="#FEF2F2" stroke="#DC2626" strokeWidth="2" />
          <text x="95" y="148" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991B1B">
            AC In
          </text>
          <text x="95" y="162" textAnchor="middle" fontSize="11" fontWeight="700" fill="#111C35">
            {vp}V
          </text>
          <text x="216" y="42" textAnchor="middle" fontSize="12" fontWeight="700" fill="#991B1B">
            Primary (Np = {np})
          </text>

          {/* Secondary Winding (Right) */}
          {Array.from({ length: secondaryCoils }).map((_, idx) => {
            const y = 108 + (idx / Math.max(1, secondaryCoils - 1)) * 84;
            return (
              <ellipse key={`s-${idx}`} cx="424" cy={y} rx="34" ry="7" fill="none" stroke="#059669" strokeWidth="3" />
            );
          })}
          <path d="M 458 108 L 535 108 M 458 192 L 535 192" stroke="#111C35" strokeWidth="2.5" />
          <rect x="515" y="126" width="84" height="48" rx="8" fill="#ECFDF5" stroke="#059669" strokeWidth="2" />
          <text x="557" y="146" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065F46">
            Output Vs
          </text>
          <text x="557" y="164" textAnchor="middle" fontSize="13" fontWeight="700" fill="#111C35">
            {vs.toFixed(0)}V
          </text>
          <text x="424" y="42" textAnchor="middle" fontSize="12" fontWeight="700" fill="#065F46">
            Secondary (Ns = {ns})
          </text>
        </svg>
      </div>

      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#111C35]">{modeLabel}</span>
          <span className="font-mono-tabular font-semibold text-[#5B4FE9]">
            Vs = Vp × (Ns / Np) = {vs.toFixed(1)} V
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Primary Voltage (Vp)</span>
              <span className="font-mono-tabular font-semibold">{vp} V</span>
            </div>
            <input type="range" min={12} max={440} step={10} value={vp} onChange={(e) => setVp(Number(e.target.value))} className="w-full accent-[#5B4FE9]" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Primary Turns (Np)</span>
              <span className="font-mono-tabular font-semibold">{np}</span>
            </div>
            <input type="range" min={50} max={300} step={25} value={np} onChange={(e) => setNp(Number(e.target.value))} className="w-full accent-[#5B4FE9]" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Secondary Turns (Ns)</span>
              <span className="font-mono-tabular font-semibold">{ns}</span>
            </div>
            <input type="range" min={50} max={400} step={25} value={ns} onChange={(e) => setNs(Number(e.target.value))} className="w-full accent-[#5B4FE9]" />
          </label>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. PHOTOSYNTHESIS LABELED MODEL
 * ========================================================================== */
export const PhotosynthesisSimulation: React.FC = () => {
  const [sunlight, setSunlight] = useState(80);
  const [co2, setCo2] = useState(75);
  const rate = Math.round(Math.min(sunlight, co2));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg viewBox="0 0 640 310" role="img" aria-label="Photosynthesis labeled biological model" className="w-full h-auto block">
          {/* Sun */}
          <circle cx="88" cy="64" r={24 + (sunlight / 100) * 10} fill="#FDE047" stroke="#CA8A04" strokeWidth="2" />
          <text x="88" y="68" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#713F12">
            Sunlight
          </text>
          <line x1="120" y1="84" x2="225" y2="132" stroke="#CA8A04" strokeWidth="3" strokeDasharray="6 4" />
          <text x="165" y="96" textAnchor="middle" fontSize="11" fontWeight="600" fill="#92400E">
            Light Energy
          </text>

          {/* Leaf / Chloroplast Cross-Section */}
          <ellipse cx="330" cy="165" rx="145" ry="86" fill="#DCFCE7" stroke="#15803D" strokeWidth="3" />
          <ellipse cx="330" cy="165" rx="122" ry="66" fill="#BBF7D0" stroke="#16A34A" strokeWidth="1.5" strokeDasharray="5 4" />
          <text x="330" y="106" textAnchor="middle" fontSize="13" fontWeight="700" fill="#14532D">
            Chloroplast (Chlorophyll)
          </text>

          {/* Two Internal Stages */}
          <rect x="225" y="128" width="95" height="72" rx="10" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.75" />
          <text x="272" y="152" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#14532D">
            Light Reactions
          </text>
          <text x="272" y="170" textAnchor="middle" fontSize="10.5" fill="#4B556B">
            Thylakoids
          </text>
          <text x="272" y="186" textAnchor="middle" fontSize="10.5" fill="#0284C7">
            Splits H₂O → O₂
          </text>

          <rect x="342" y="128" width="98" height="72" rx="10" fill="#FFFFFF" stroke="#15803D" strokeWidth="1.75" />
          <text x="391" y="152" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#14532D">
            Calvin Cycle
          </text>
          <text x="391" y="170" textAnchor="middle" fontSize="10.5" fill="#4B556B">
            Stroma
          </text>
          <text x="391" y="186" textAnchor="middle" fontSize="10.5" fill="#CA8A04">
            Fixes CO₂ → Glucose
          </text>

          {/* Inputs: H2O & CO2 */}
          <path d="M 110 225 L 222 185" stroke="#0284C7" strokeWidth="3" />
          <text x="90" y="238" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0369A1">
            Water (6 H₂O)
          </text>
          <path d="M 330 28 L 376 124" stroke="#475569" strokeWidth="2.5" />
          <text x="330" y="20" textAnchor="middle" fontSize="12" fontWeight="700" fill="#111C35">
            Carbon Dioxide (6 CO₂ via Stomata)
          </text>

          {/* Outputs: O2 & Glucose */}
          <path d="M 442 140 L 545 102" stroke="#2563EB" strokeWidth="3" />
          <text x="560" y="96" textAnchor="middle" fontSize="12" fontWeight="700" fill="#1D4ED8">
            Oxygen (6 O₂)
          </text>
          <path d="M 442 185 L 542 225" stroke="#D97706" strokeWidth="3" />
          <text x="556" y="242" textAnchor="middle" fontSize="12" fontWeight="700" fill="#B45309">
            Glucose (C₆H₁₂O₆)
          </text>

          {/* Equation Footer */}
          <text x="320" y="292" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#111C35">
            6 CO₂ + 6 H₂O + Light Energy → C₆H₁₂O₆ + 6 O₂
          </text>
        </svg>
      </div>

      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3 text-xs">
        <div className="flex justify-between font-semibold">
          <span className="text-[#111C35]">Estimated Photosynthesis Rate (Limiting Factor Model)</span>
          <span className="font-mono-tabular text-[#059669]">{rate}% Output</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>Sunlight Intensity</span>
              <span className="font-mono-tabular font-semibold">{sunlight}%</span>
            </div>
            <input type="range" min={10} max={100} step={5} value={sunlight} onChange={(e) => setSunlight(Number(e.target.value))} className="w-full accent-[#CA8A04]" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span>CO₂ Concentration</span>
              <span className="font-mono-tabular font-semibold">{co2}%</span>
            </div>
            <input type="range" min={10} max={100} step={5} value={co2} onChange={(e) => setCo2(Number(e.target.value))} className="w-full accent-[#15803D]" />
          </label>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. HUMAN DIGESTIVE SYSTEM INTERACTIVE ANATOMICAL SCHEMATIC
 * ========================================================================== */
const DIGESTIVE_ORGANS = [
  { id: 'mouth', name: 'Mouth & Salivary Glands', role: 'Mechanical chewing + salivary amylase begins starch digestion.', y: 42 },
  { id: 'esophagus', name: 'Esophagus', role: 'Muscular peristalsis pushes food bolus down to the stomach.', y: 92 },
  { id: 'stomach', name: 'Stomach', role: 'HCl acid kills microbes; pepsin breaks proteins into peptides.', y: 146 },
  { id: 'liver_pancreas', name: 'Liver & Pancreas', role: 'Liver makes bile (emulsifies fats); pancreas supplies amylase, trypsin & lipase.', y: 178 },
  { id: 'small_intestine', name: 'Small Intestine', role: 'Completes chemical digestion and absorbs nutrients via finger-like villi.', y: 222 },
  { id: 'large_intestine', name: 'Large Intestine & Rectum', role: 'Absorbs remaining water and electrolytes; forms solid waste.', y: 266 },
];

export const DigestiveSystemSimulation: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = DIGESTIVE_ORGANS[activeIdx];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-start">
        <div className="md:col-span-7 rounded-xl border border-[#E5E2DA] bg-white p-2">
          <svg viewBox="0 0 420 320" role="img" aria-label="Human digestive system schematic" className="w-full h-auto block">
            {/* Silhouette Head & Torso */}
            <path
              d="M 150 22 C 125 22 115 44 125 65 L 132 78 C 102 88 84 115 84 155 L 84 298 L 246 298 L 246 155 C 246 115 228 88 198 78 L 205 65 C 215 44 205 22 180 22 Z"
              fill="#FAF9F6"
              stroke="#CBD5E1"
              strokeWidth="2"
            />
            {/* Mouth */}
            <ellipse
              cx="165"
              cy="46"
              rx="18"
              ry="9"
              fill={activeIdx === 0 ? '#5B4FE9' : '#FCA5A5'}
              stroke="#111C35"
              strokeWidth="1.5"
              onClick={() => setActiveIdx(0)}
              style={{ cursor: 'pointer' }}
            />
            {/* Esophagus */}
            <rect
              x="159"
              y="55"
              width="12"
              height="68"
              rx="5"
              fill={activeIdx === 1 ? '#5B4FE9' : '#FDBA74'}
              stroke="#111C35"
              strokeWidth="1.5"
              onClick={() => setActiveIdx(1)}
              style={{ cursor: 'pointer' }}
            />
            {/* Liver */}
            <path
              d="M 120 128 L 164 128 L 146 164 L 116 158 Z"
              fill={activeIdx === 3 ? '#5B4FE9' : '#B45309'}
              stroke="#111C35"
              strokeWidth="1.5"
              onClick={() => setActiveIdx(3)}
              style={{ cursor: 'pointer' }}
            />
            {/* Stomach */}
            <path
              d="M 165 122 C 204 122 208 168 176 176 C 154 180 148 162 158 142 Z"
              fill={activeIdx === 2 ? '#5B4FE9' : '#FB923C'}
              stroke="#111C35"
              strokeWidth="1.5"
              onClick={() => setActiveIdx(2)}
              style={{ cursor: 'pointer' }}
            />
            {/* Pancreas */}
            <ellipse
              cx="172"
              cy="184"
              rx="22"
              ry="7"
              fill={activeIdx === 3 ? '#5B4FE9' : '#FDE047'}
              stroke="#111C35"
              strokeWidth="1.2"
              onClick={() => setActiveIdx(3)}
              style={{ cursor: 'pointer' }}
            />
            {/* Large Intestine Frame */}
            <path
              d="M 122 256 L 122 200 L 208 200 L 208 260 L 168 260 L 168 290"
              fill="none"
              stroke={activeIdx === 5 ? '#5B4FE9' : '#059669'}
              strokeWidth="14"
              strokeLinecap="round"
              strokeLinejoin="round"
              onClick={() => setActiveIdx(5)}
              style={{ cursor: 'pointer' }}
            />
            {/* Small Intestine Coils */}
            <path
              d="M 138 214 Q 165 206 190 216 Q 165 228 140 232 Q 165 242 190 246 Q 165 254 142 252"
              fill="none"
              stroke={activeIdx === 4 ? '#5B4FE9' : '#F472B6'}
              strokeWidth="9"
              strokeLinecap="round"
              onClick={() => setActiveIdx(4)}
              style={{ cursor: 'pointer' }}
            />

            {/* Callout Labels on Right */}
            {DIGESTIVE_ORGANS.map((org, idx) => (
              <g key={org.id} onClick={() => setActiveIdx(idx)} style={{ cursor: 'pointer' }}>
                <line x1="215" y1={org.y} x2="258" y2={org.y} stroke={activeIdx === idx ? '#5B4FE9' : '#94A3B8'} strokeWidth="1.5" />
                <text
                  x="264"
                  y={org.y + 4}
                  fontSize="11.5"
                  fontWeight={activeIdx === idx ? '700' : '500'}
                  fill={activeIdx === idx ? '#5B4FE9' : '#111C35'}
                >
                  {idx + 1}. {org.name.split(' &')[0]}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="md:col-span-5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3">
          <p className="text-xs font-semibold text-[#5B4FE9]">
            Stage {activeIdx + 1} of {DIGESTIVE_ORGANS.length}
          </p>
          <h3 className="text-base font-bold text-[#111C35]">{current.name}</h3>
          <p className="text-xs leading-relaxed text-[#4B556B]">{current.role}</p>

          <div className="flex flex-wrap gap-1.5 pt-2">
            {DIGESTIVE_ORGANS.map((org, idx) => (
              <button
                key={org.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  activeIdx === idx
                    ? 'border-[#5B4FE9] bg-[#5B4FE9] text-white'
                    : 'border-[#E5E2DA] bg-white text-[#111C35]'
                }`}
              >
                {idx + 1}. {org.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. WATER CYCLE INTERACTIVE MODEL
 * ========================================================================== */
const WATER_STAGES = [
  { label: '1. Evaporation', note: 'Solar heat warms oceans/rivers, turning liquid water into rising water vapor.' },
  { label: '2. Condensation', note: 'Warm vapor rises, cools high in the atmosphere, and forms liquid cloud droplets.' },
  { label: '3. Precipitation', note: 'Heavy cloud droplets fall back to Earth as rain, sleet, or snow.' },
  { label: '4. Collection', note: 'Water flows over land as runoff into rivers, groundwater, and oceans.' },
];

export const WaterCycleSimulation: React.FC = () => {
  const [stage, setStage] = useState(0);
  const [heat, setHeat] = useState(75);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg viewBox="0 0 640 300" role="img" aria-label="Water cycle diagram" className="w-full h-auto block">
          {/* Sky & Ground */}
          <rect x="0" y="0" width="640" height="220" fill="#F0F9FF" />
          <path d="M 0 220 L 0 130 L 140 168 L 260 218 L 640 218 L 640 300 L 0 300 Z" fill="#D1FAE5" />
          <rect x="260" y="218" width="380" height="82" fill="#BAE6FD" />

          {/* Sun */}
          <circle cx="555" cy="58" r={22 + (heat / 100) * 10} fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
          <text x="555" y="106" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#92400E">
            Solar Heat ({heat}%)
          </text>

          {/* Clouds */}
          <g opacity={stage === 1 || stage === 2 ? 1 : 0.85}>
            <ellipse cx="210" cy="68" rx="68" ry="26" fill={stage === 1 ? '#CBD5E1' : '#FFFFFF'} stroke="#64748B" strokeWidth="2" />
            <ellipse cx="255" cy="62" rx="44" ry="22" fill={stage === 1 ? '#CBD5E1' : '#FFFFFF'} stroke="#64748B" strokeWidth="2" />
            <text x="230" y="72" textAnchor="middle" fontSize="12" fontWeight="700" fill="#111C35">
              2. Condensation
            </text>
          </g>

          {/* Evaporation Arrows */}
          {[360, 415, 470].map((x) => (
            <path
              key={x}
              d={`M ${x} 210 Q ${x - 8} 165 ${x} 118`}
              fill="none"
              stroke={stage === 0 ? '#5B4FE9' : '#0284C7'}
              strokeWidth={stage === 0 ? 3 : 2}
              strokeDasharray="5 4"
            />
          ))}
          <text x="420" y="160" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0369A1">
            1. Evaporation ↑
          </text>

          {/* Precipitation Rain Drops */}
          {[145, 175, 205, 235].map((x) => (
            <line
              key={x}
              x1={x}
              y1="96"
              x2={x - 8}
              y2="155"
              stroke={stage === 2 ? '#5B4FE9' : '#2563EB'}
              strokeWidth={stage === 2 ? 3 : 2}
              strokeDasharray="6 5"
            />
          ))}
          <text x="112" y="122" textAnchor="middle" fontSize="12" fontWeight="700" fill="#1D4ED8">
            3. Precipitation ↓
          </text>

          {/* Runoff & Collection */}
          <path d="M 120 184 L 250 232" stroke={stage === 3 ? '#5B4FE9' : '#059669'} strokeWidth="3" />
          <text x="450" y="264" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0C4A6E">
            4. Collection (Ocean &amp; Surface Runoff)
          </text>
        </svg>
      </div>

      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {WATER_STAGES.map((st, idx) => (
            <button
              key={st.label}
              type="button"
              onClick={() => setStage(idx)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 font-semibold ${
                stage === idx ? 'border-[#5B4FE9] bg-[#5B4FE9] text-white' : 'border-[#E5E2DA] bg-white text-[#111C35]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-[#111C35]">{WATER_STAGES[stage].note}</p>
        <label className="block space-y-1">
          <div className="flex justify-between">
            <span>Solar Heating Intensity</span>
            <span className="font-mono-tabular font-semibold">{heat}%</span>
          </div>
          <input type="range" min={20} max={100} step={5} value={heat} onChange={(e) => setHeat(Number(e.target.value))} className="w-full accent-[#CA8A04]" />
        </label>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. COMPUTER INPUT-PROCESS-OUTPUT (IPO) MODEL SIMULATION
 * ========================================================================== */
const IPO_STEPS = [
  { title: '1. Input Stage', detail: 'Keyboard / Mouse sends raw data ("5 + 3") into the computer.' },
  { title: '2. Control Unit & Memory', detail: 'Memory stores instructions; Control Unit fetches and decodes them.' },
  { title: '3. ALU Processing', detail: 'Arithmetic Logic Unit (ALU) computes 5 + 3 = 8 and writes back to Memory.' },
  { title: '4. Output Stage', detail: 'Monitor / Printer displays the processed result "8" to the user.' },
];

export const ComputerIpoSimulation: React.FC = () => {
  const [step, setStep] = useState(0);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg viewBox="0 0 640 270" role="img" aria-label="Computer Input-Process-Output model" className="w-full h-auto block">
          {/* Input Box */}
          <rect
            x="24"
            y="78"
            width="136"
            height="86"
            rx="10"
            fill={step === 0 ? '#EEF2FF' : '#EFF6FF'}
            stroke={step === 0 ? '#5B4FE9' : '#2563EB'}
            strokeWidth={step === 0 ? 3 : 2}
          />
          <text x="92" y="114" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#111C35">
            INPUT
          </text>
          <text x="92" y="135" textAnchor="middle" fontSize="11" fill="#4B556B">
            Keyboard, Mouse
          </text>

          {/* CPU Container */}
          <rect
            x="212"
            y="36"
            width="216"
            height="148"
            rx="12"
            fill={step === 1 || step === 2 ? '#EEF2FF' : '#FAF9F6'}
            stroke={step === 1 || step === 2 ? '#5B4FE9' : '#111C35'}
            strokeWidth={step === 1 || step === 2 ? 3 : 2}
          />
          <text x="320" y="60" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#111C35">
            PROCESS (CPU)
          </text>
          <rect x="230" y="74" width="180" height="42" rx="7" fill="#FFFFFF" stroke={step === 1 ? '#5B4FE9' : '#CBD5E1'} strokeWidth="2" />
          <text x="320" y="99" textAnchor="middle" fontSize="12" fontWeight="600" fill="#111C35">
            Control Unit (CU)
          </text>
          <rect x="230" y="126" width="180" height="42" rx="7" fill="#FFFFFF" stroke={step === 2 ? '#5B4FE9' : '#CBD5E1'} strokeWidth="2" />
          <text x="320" y="151" textAnchor="middle" fontSize="12" fontWeight="600" fill="#111C35">
            ALU (Arithmetic Logic)
          </text>

          {/* Memory / Storage */}
          <rect
            x="236"
            y="206"
            width="168"
            height="48"
            rx="9"
            fill={step === 1 ? '#F5F3FF' : '#FFFFFF'}
            stroke="#5B4FE9"
            strokeWidth="2"
          />
          <text x="320" y="234" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#111C35">
            Memory &amp; Storage
          </text>

          {/* Output Box */}
          <rect
            x="480"
            y="78"
            width="136"
            height="86"
            rx="10"
            fill={step === 3 ? '#ECFDF5' : '#FAF9F6'}
            stroke={step === 3 ? '#059669' : '#059669'}
            strokeWidth={step === 3 ? 3 : 2}
          />
          <text x="548" y="114" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="#111C35">
            OUTPUT
          </text>
          <text x="548" y="135" textAnchor="middle" fontSize="11" fill="#4B556B">
            Monitor, Printer
          </text>

          {/* Connecting Buses */}
          <line x1="160" y1="120" x2="210" y2="120" stroke="#2563EB" strokeWidth="3" />
          <line x1="428" y1="120" x2="478" y2="120" stroke="#059669" strokeWidth="3" />
          <line x1="320" y1="184" x2="320" y2="206" stroke="#5B4FE9" strokeWidth="3" />
        </svg>
      </div>

      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {IPO_STEPS.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStep(idx)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                step === idx ? 'border-[#5B4FE9] bg-[#5B4FE9] text-white' : 'border-[#E5E2DA] bg-white text-[#111C35]'
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
        <p className="text-sm font-medium text-[#111C35]">{IPO_STEPS[step].detail}</p>
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. BOHR ATOMIC STRUCTURE SIMULATION
 * ========================================================================== */
const PRESET_ELEMENTS: Array<{ z: number; name: string; symbol: string; n: number }> = [
  { z: 1, name: 'Hydrogen', symbol: 'H', n: 0 },
  { z: 2, name: 'Helium', symbol: 'He', n: 2 },
  { z: 6, name: 'Carbon', symbol: 'C', n: 6 },
  { z: 7, name: 'Nitrogen', symbol: 'N', n: 7 },
  { z: 8, name: 'Oxygen', symbol: 'O', n: 8 },
  { z: 11, name: 'Sodium', symbol: 'Na', n: 12 },
  { z: 17, name: 'Chlorine', symbol: 'Cl', n: 18 },
];

export const BohrAtomSimulation: React.FC<{ atomicSpec?: AtomicSpec }> = ({ atomicSpec }) => {
  const [atomicNumber, setAtomicNumber] = useState(atomicSpec?.atomicNumber || 6);
  const [running, setRunning] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? false
      : true
  );
  const [orbitOffset, setOrbitOffset] = useState(0.5);

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setOrbitOffset((o) => (o + dt * 0.7) % (Math.PI * 2));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  const matched = PRESET_ELEMENTS.find((e) => e.z === atomicNumber);
  const elName =
    atomicSpec && atomicSpec.atomicNumber === atomicNumber
      ? atomicSpec.elementName
      : matched?.name || `Element Z=${atomicNumber}`;
  const symbol =
    atomicSpec && atomicSpec.atomicNumber === atomicNumber
      ? atomicSpec.symbol
      : matched?.symbol || 'X';
  const neutrons =
    atomicSpec && atomicSpec.atomicNumber === atomicNumber
      ? atomicSpec.neutrons
      : matched?.n ?? atomicNumber;

  const shells: number[] = [];
  let rem = atomicNumber;
  for (const cap of [2, 8, 8]) {
    if (rem <= 0) break;
    const take = Math.min(rem, cap);
    shells.push(take);
    rem -= take;
  }

  const cx = 210;
  const cy = 165;
  const shellRadii = [64, 102, 138];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {PRESET_ELEMENTS.map((el) => (
            <button
              key={el.z}
              type="button"
              onClick={() => setAtomicNumber(el.z)}
              className={`min-h-[38px] rounded-lg border px-3 py-1 text-xs font-semibold ${
                atomicNumber === el.z
                  ? 'border-[#5B4FE9] bg-[#5B4FE9] text-white'
                  : 'border-[#E5E2DA] bg-white text-[#111C35]'
              }`}
            >
              {el.symbol} (Z={el.z})
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRunning((v) => !v)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-1 text-xs font-semibold text-[#111C35] hover:bg-[#FAF9F6]"
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{running ? 'Pause Orbits' : 'Orbit'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-center">
        <div className="md:col-span-7 rounded-xl border border-[#E5E2DA] bg-white p-2">
          <svg viewBox="0 0 420 330" role="img" aria-label={`Bohr model of ${elName}`} className="w-full h-auto block">
            {/* Electron Shells K, L, M */}
            {shells.map((count, sIdx) => {
              const r = shellRadii[sIdx];
              return (
                <g key={sIdx}>
                  <circle cx={cx} cy={cy} r={r} fill="none" stroke="#CBD5E1" strokeWidth="1.75" strokeDasharray="5 4" />
                  <text x={cx} y={cy - r - 5} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#4B556B">
                    {['K', 'L', 'M'][sIdx]} Shell ({count}e⁻)
                  </text>
                  {Array.from({ length: count }).map((_, eIdx) => {
                    const theta = orbitOffset * (sIdx % 2 === 0 ? 1 : -0.75) + (eIdx / count) * Math.PI * 2;
                    const ex = cx + Math.cos(theta) * r;
                    const ey = cy + Math.sin(theta) * r;
                    return <circle key={eIdx} cx={ex} cy={ey} r="6.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5" />;
                  })}
                </g>
              );
            })}

            {/* Nucleus */}
            <circle cx={cx} cy={cy} r="30" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
            <text x={cx} y={cy - 3} textAnchor="middle" fontSize="13" fontWeight="700" fill="#111C35">
              {symbol}
            </text>
            <text x={cx} y={cy + 12} textAnchor="middle" fontSize="10" fontWeight="600" fill="#92400E">
              {atomicNumber}p⁺ {neutrons}n⁰
            </text>
          </svg>
        </div>

        <div className="md:col-span-5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2.5 text-xs">
          <h3 className="text-base font-bold text-[#111C35]">
            {elName} ({symbol})
          </h3>
          <p className="text-[#4B556B]">
            <span className="font-semibold text-[#111C35]">Protons (+):</span>{' '}
            <span className="font-mono-tabular">{atomicNumber}</span>
          </p>
          <p className="text-[#4B556B]">
            <span className="font-semibold text-[#111C35]">Neutrons (0):</span>{' '}
            <span className="font-mono-tabular">{neutrons}</span>
          </p>
          <p className="text-[#4B556B]">
            <span className="font-semibold text-[#111C35]">Electrons (−):</span>{' '}
            <span className="font-mono-tabular">{atomicNumber}</span>
          </p>
          <p className="text-[#4B556B]">
            <span className="font-semibold text-[#111C35]">Shell Configuration:</span>{' '}
            <span className="font-mono-tabular font-semibold text-[#5B4FE9]">{shells.join(', ')}</span>
          </p>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 9. INTERACTIVE GEOMETRY EXPLORER
 * ========================================================================== */
export const GeometrySimulation: React.FC<{ geometrySpec?: GeometrySpec }> = ({ geometrySpec }) => {
  const shape = geometrySpec?.shape || 'right_triangle';
  const [dimA, setDimA] = useState(geometrySpec?.base || geometrySpec?.radius || 6);
  const [dimB, setDimB] = useState(geometrySpec?.height || 8);

  if (shape === 'circle') {
    const area = Math.PI * dimA * dimA;
    const circ = 2 * Math.PI * dimA;
    const rPx = Math.min(105, Math.max(35, dimA * 10));
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
          <svg viewBox="0 0 460 270" role="img" aria-label="Interactive circle geometry diagram" className="w-full h-auto block">
            <circle cx="230" cy="135" r={rPx} fill="#EEF2FF" stroke="#5B4FE9" strokeWidth="2.5" />
            <circle cx="230" cy="135" r="4" fill="#111C35" />
            <line x1="230" y1="135" x2={230 + rPx} y2="135" stroke="#DC2626" strokeWidth="2.5" />
            <text x={230 + rPx / 2} y="126" textAnchor="middle" fontSize="12" fontWeight="700" fill="#991B1B">
              r = {dimA}
            </text>
          </svg>
        </div>
        <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2 text-xs">
          <div className="flex justify-between font-mono-tabular font-semibold text-[#111C35]">
            <span>Circumference = {circ.toFixed(2)}</span>
            <span>Area = {area.toFixed(2)} sq units</span>
          </div>
          <label className="block space-y-1">
            <span>Radius (r = {dimA})</span>
            <input type="range" min={2} max={12} step={0.5} value={dimA} onChange={(e) => setDimA(Number(e.target.value))} className="w-full accent-[#5B4FE9]" />
          </label>
        </div>
      </div>
    );
  }

  const hyp = Math.sqrt(dimA * dimA + dimB * dimB);
  const area = 0.5 * dimA * dimB;
  const maxD = Math.max(dimA, dimB, 10);
  const scale = 175 / maxD;
  const wPx = dimA * scale;
  const hPx = dimB * scale;
  const x0 = 140;
  const y0 = 230;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-2">
        <svg viewBox="0 0 460 270" role="img" aria-label="Interactive triangle geometry diagram" className="w-full h-auto block">
          <polygon
            points={`${x0},${y0} ${x0 + wPx},${y0} ${x0},${y0 - hPx}`}
            fill="#EEF2FF"
            stroke="#5B4FE9"
            strokeWidth="2.5"
          />
          <rect x={x0} y={y0 - 14} width="14" height="14" fill="none" stroke="#111C35" strokeWidth="1.5" />
          <text x={x0 + wPx / 2} y={y0 + 18} textAnchor="middle" fontSize="12" fontWeight="700" fill="#111C35">
            Base (a) = {dimA}
          </text>
          <text x={x0 - 12} y={y0 - hPx / 2} textAnchor="end" fontSize="12" fontWeight="700" fill="#111C35">
            Height (b) = {dimB}
          </text>
          <text x={x0 + wPx / 2 + 24} y={y0 - hPx / 2 - 8} fontSize="12" fontWeight="700" fill="#5B4FE9">
            c = {hyp.toFixed(2)}
          </text>
        </svg>
      </div>

      <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3 text-xs">
        <div className="flex flex-wrap justify-between gap-2 font-mono-tabular font-semibold text-[#111C35]">
          <span>c = √(a² + b²) = {hyp.toFixed(2)}</span>
          <span>Area = {area.toFixed(2)} sq units</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span>Base a = {dimA}</span>
            <input type="range" min={2} max={15} step={1} value={dimA} onChange={(e) => setDimA(Number(e.target.value))} className="w-full accent-[#5B4FE9]" />
          </label>
          <label className="space-y-1">
            <span>Height b = {dimB}</span>
            <input type="range" min={2} max={15} step={1} value={dimB} onChange={(e) => setDimB(Number(e.target.value))} className="w-full accent-[#5B4FE9]" />
          </label>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * DISPATCHER FOR PRESET MODELS
 * ========================================================================== */
export const InteractivePresetModel: React.FC<{ spec: VisualSpec }> = ({ spec }) => {
  switch (spec.interactivePreset) {
    case 'circuit_dc':
      return <CircuitSimulation initialMode={spec.circuitMode} />;
    case 'electric_motor':
      return <ElectricMotorSimulation />;
    case 'transformer':
      return <TransformerSimulation />;
    case 'photosynthesis':
      return <PhotosynthesisSimulation />;
    case 'digestive_system':
      return <DigestiveSystemSimulation />;
    case 'water_cycle':
      return <WaterCycleSimulation />;
    case 'ipo_computer':
      return <ComputerIpoSimulation />;
    case 'bohr_atom':
      return <BohrAtomSimulation atomicSpec={spec.atomicSpec} />;
    case 'geometry':
      return <GeometrySimulation geometrySpec={spec.geometrySpec} />;
    default:
      return null;
  }
};

export const StepProcessControls: React.FC<{
  steps: string[];
  activeStep: number;
  onChangeStep: (idx: number) => void;
}> = ({ steps, activeStep, onChangeStep }) => {
  if (steps.length === 0) return null;
  return (
    <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-tabular text-xs font-semibold text-[#5B4FE9]">
          Step {activeStep + 1} of {steps.length}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={activeStep <= 0}
            onClick={() => onChangeStep(Math.max(0, activeStep - 1))}
            className="min-h-[36px] rounded-lg border border-[#E5E2DA] bg-white px-3 py-1 text-xs font-semibold text-[#111C35] disabled:opacity-40"
          >
            Prev
          </button>
          <button
            type="button"
            disabled={activeStep >= steps.length - 1}
            onClick={() => onChangeStep(Math.min(steps.length - 1, activeStep + 1))}
            className="min-h-[36px] rounded-lg bg-[#5B4FE9] px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
          >
            Next Step
          </button>
          <button
            type="button"
            onClick={() => onChangeStep(0)}
            aria-label="Reset steps"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#E5E2DA] bg-white text-[#4B556B] hover:text-[#111C35]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-[#111C35]">{steps[activeStep]}</p>
    </div>
  );
};
