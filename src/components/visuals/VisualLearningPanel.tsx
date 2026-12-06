import React, { useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  downloadVisualAsPng,
  downloadVisualAsSvg,
} from '../../services/export/visualDownload';
import type { VisualSpec } from '../../types/edvanta';
import { ChartRenderer } from './ChartRenderer';
import { DiagramRenderer } from './DiagramRenderer';
import { InteractivePresetModel, StepProcessControls } from './InteractiveModels';
import { MathGraphRenderer } from './MathGraphRenderer';
import { MermaidRenderer } from './MermaidRenderer';

export type VisualLearningMode = 'overview' | 'explanation' | 'visual' | 'practice';

interface VisualLearningPanelProps {
  spec: VisualSpec;
  explanationSlot?: React.ReactNode;
  isUrduPrimary?: boolean;
}

const MODE_TABS: Array<{ id: VisualLearningMode; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'explanation', label: 'Explanation' },
  { id: 'visual', label: 'Visual' },
  { id: 'practice', label: 'Practice' },
];

const PRESET_MODEL_IDS = new Set([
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

export const VisualLearningPanel: React.FC<VisualLearningPanelProps> = ({
  spec,
  explanationSlot,
  isUrduPrimary = false,
}) => {
  const [mode, setMode] = useState<VisualLearningMode>('overview');
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [mermaidFailed, setMermaidFailed] = useState(false);
  const [preferDiagramView, setPreferDiagramView] = useState<
    'auto' | 'structured_svg' | 'mermaid'
  >('auto');
  const [showHint, setShowHint] = useState(false);
  const [showPracticeAnswer, setShowPracticeAnswer] = useState(false);
  const [revealedCards, setRevealedCards] = useState<Record<number, boolean>>({});
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const visualCanvasRef = useRef<HTMLDivElement | null>(null);

  const rtlProps = isUrduPrimary ? { dir: 'rtl' as const } : { dir: 'ltr' as const };
  const rtlTextClass = isUrduPrimary ? 'font-urdu text-right' : '';

  const hasPresetSimulation = PRESET_MODEL_IDS.has(spec.interactivePreset);
  const hasNodeGraph = Boolean(spec.nodes && spec.nodes.length > 0);
  const hasMermaid = Boolean(spec.mermaidCode && !mermaidFailed);
  const isChart = spec.visualType === 'statistical_chart' && Boolean(spec.chartData);
  const isMathGraph = spec.visualType === 'math_graph' && Boolean(spec.mathPlot);

  const showingInteractiveModel =
    hasPresetSimulation && preferDiagramView !== 'structured_svg' && !isMathGraph && !isChart;

  const showingMermaid =
    !showingInteractiveModel &&
    !isMathGraph &&
    !isChart &&
    hasMermaid &&
    (preferDiagramView === 'mermaid' || (preferDiagramView === 'auto' && !hasNodeGraph));

  const handleDownloadSvg = () => {
    const res = downloadVisualAsSvg(visualCanvasRef.current, spec);
    setDownloadStatus(res.message);
    setTimeout(() => setDownloadStatus(null), 3500);
  };

  const handleDownloadPng = async () => {
    if (isDownloadingPng) return;
    setIsDownloadingPng(true);
    try {
      const res = await downloadVisualAsPng(visualCanvasRef.current, spec);
      setDownloadStatus(res.message);
      setTimeout(() => setDownloadStatus(null), 3500);
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const renderVisualCanvas = (inModal = false) => {
    const wrap = (node: React.ReactNode) =>
      inModal ? <>{node}</> : <div ref={visualCanvasRef}>{node}</div>;

    if (isMathGraph && spec.mathPlot) {
      return wrap(<MathGraphRenderer mathPlot={spec.mathPlot} title={spec.title} />);
    }

    if (isChart && spec.chartData) {
      return wrap(<ChartRenderer chartData={spec.chartData} title={spec.title} />);
    }

    if (showingInteractiveModel) {
      return wrap(<InteractivePresetModel spec={spec} />);
    }

    if (showingMermaid && spec.mermaidCode) {
      return wrap(
        <div className="rounded-xl border border-[#E5E2DA] bg-white overflow-x-auto touch-pan-x">
          <div
            style={{
              transform: `scale(${inModal ? Math.max(1, zoom) : zoom})`,
              transformOrigin: 'top center',
            }}
            className="transition-transform duration-150"
          >
            <MermaidRenderer
              code={spec.mermaidCode}
              title={spec.title}
              onRenderError={() => setMermaidFailed(true)}
            />
          </div>
        </div>
      );
    }

    const hasRenderableStructuredDiagram =
      hasNodeGraph ||
      Boolean(spec.comparisonSpec) ||
      Boolean(spec.visualType === 'timeline' && spec.timelineEvents?.length) ||
      Boolean(spec.illustrationElements?.length);

    if (!hasRenderableStructuredDiagram) {
      return wrap(
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950 space-y-1.5">
          <p className="font-semibold">Visual diagram preview unavailable on this screen</p>
          <p>
            {spec.limitationNote ||
              'The diagram syntax could not be rendered cleanly. Review the concept summary, key components, and step-by-step working below.'}
          </p>
        </div>
      );
    }

    const isTimeline = spec.visualType === 'timeline' && Boolean(spec.timelineEvents?.length);

    return wrap(
      <div className="space-y-3">
        <div className="rounded-xl border border-[#E5E2DA] bg-white overflow-auto touch-pan-x touch-pan-y p-2 sm:p-3">
          <div
            style={
              isTimeline
                ? undefined
                : {
                    width: `${Math.round((inModal ? Math.max(1, zoom) : zoom) * 100)}%`,
                    minWidth: '100%',
                  }
            }
            className="transition-all duration-150"
          >
            <DiagramRenderer
              spec={spec}
              activeStepIndex={activeStep}
              onSelectNode={(nodeId) => {
                const idx = (spec.nodes || []).findIndex((n) => n.id === nodeId);
                if (idx >= 0) setActiveStep(idx);
              }}
            />
          </div>
        </div>

        {spec.operationSteps.length > 0 && spec.visualType !== 'timeline' && (
          <StepProcessControls
            steps={spec.operationSteps}
            activeStep={activeStep}
            onChangeStep={setActiveStep}
          />
        )}
      </div>
    );
  };

  const renderDiagramControlsBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {hasPresetSimulation && hasNodeGraph && !isMathGraph && !isChart && (
          <div className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5">
            <button
              type="button"
              onClick={() => setPreferDiagramView('auto')}
              className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                showingInteractiveModel
                  ? 'bg-[#5B4FE9] text-white'
                  : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              Interactive Model
            </button>
            <button
              type="button"
              onClick={() => setPreferDiagramView('structured_svg')}
              className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                !showingInteractiveModel
                  ? 'bg-[#5B4FE9] text-white'
                  : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              Flow Diagram
            </button>
          </div>
        )}

        {!hasPresetSimulation && hasMermaid && hasNodeGraph && (
          <div className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5">
            <button
              type="button"
              onClick={() => setPreferDiagramView('structured_svg')}
              className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                !showingMermaid ? 'bg-[#5B4FE9] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              Structured SVG
            </button>
            <button
              type="button"
              onClick={() => setPreferDiagramView('mermaid')}
              className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                showingMermaid ? 'bg-[#5B4FE9] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              Mermaid Chart
            </button>
          </div>
        )}
      </div>

      {/* Zoom, Download & Fullscreen Controls */}
      <div className="no-print flex flex-wrap items-center gap-1.5 ml-auto">
        {!isChart && !showingInteractiveModel && !isMathGraph && spec.visualType !== 'timeline' && (
          <>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}
              aria-label="Zoom out diagram"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-[#111C35] hover:bg-[#F3F1EC]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset diagram zoom"
              className="min-h-[36px] rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2 font-mono-tabular text-[11px] font-semibold text-[#4B556B] hover:text-[#111C35]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.2).toFixed(2))))}
              aria-label="Zoom in diagram"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] text-[#111C35] hover:bg-[#F3F1EC]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={isDownloadingPng}
          aria-label="Download diagram as PNG"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#111C35] hover:border-[#5B4FE9] disabled:opacity-60 whitespace-nowrap"
        >
          <ImageIcon className="h-3.5 w-3.5 text-[#5B4FE9]" aria-hidden="true" />
          <span>{isDownloadingPng ? 'Saving...' : 'PNG'}</span>
        </button>

        {!isChart && (
          <button
            type="button"
            onClick={handleDownloadSvg}
            aria-label="Download diagram as SVG"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#111C35] hover:border-[#5B4FE9] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>SVG</span>
          </button>
        )}

        {!isChart && (
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            aria-label="Expand visual fullscreen"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#111C35] hover:bg-[#F3F1EC] whitespace-nowrap"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#5B4FE9]" />
            <span className="hidden sm:inline">Expand</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar: Overview | Explanation | Visual | Practice */}
      <div className="no-print flex items-center justify-between gap-3 border-b border-[#F0EDE6] pb-3 overflow-x-auto">
        <div className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-1 gap-1">
          {MODE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                mode === tab.id
                  ? 'bg-[#5B4FE9] text-white'
                  : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#4B556B] capitalize whitespace-nowrap">
          <Sparkles className="h-3.5 w-3.5 text-[#5B4FE9]" aria-hidden="true" />
          <span>{spec.visualType.replace(/_/g, ' ')}</span>
        </span>
      </div>

      {/* 1. Concept Title + Visual Section (Overview & Visual Modes) */}
      {(mode === 'overview' || mode === 'visual') && (
        <section className="space-y-3" aria-label="Visual learning diagram">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={`text-lg font-bold text-[#111C35] ${rtlTextClass}`} {...rtlProps}>
              {spec.title}
            </h2>
            <span className="text-xs font-medium text-[#5B4FE9] capitalize sm:hidden">
              {spec.visualType.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="rounded-2xl border border-[#E5E2DA] bg-[#FDFCFA] p-3 sm:p-4">
            {renderDiagramControlsBar()}
            {downloadStatus && (
              <p
                role="status"
                className="no-print mb-2.5 rounded-lg border border-[#5B4FE9]/25 bg-[#EEF2FF] px-3 py-1.5 text-xs font-medium text-[#111C35]"
              >
                {downloadStatus}
              </p>
            )}
            {renderVisualCanvas(false)}
          </div>
        </section>
      )}

      {/* 3. Short Explanation & Detailed Academic Content (Overview & Explanation Modes) */}
      {(mode === 'overview' || mode === 'explanation') && (
        <section className={`space-y-4 ${rtlTextClass}`} {...rtlProps}>
          {spec.summary && (
            <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Concept Summary</span>
              </div>
              <p className="text-sm leading-relaxed text-[#111C35]">{spec.summary}</p>
            </div>
          )}

          {explanationSlot && <div className="space-y-4">{explanationSlot}</div>}
        </section>
      )}

      {/* 4. Component Breakdown (Overview & Explanation Modes) */}
      {(mode === 'overview' || mode === 'explanation') && spec.components.length > 0 && (
        <section className={`space-y-2.5 ${rtlTextClass}`} {...rtlProps}>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
              Key Components &amp; Roles
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {spec.components.map((comp, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#F0EDE6] bg-[#FDFCFA] p-3.5 space-y-1"
              >
                <p className="text-sm font-semibold text-[#111C35]">{comp.name}</p>
                <p className="text-xs leading-relaxed text-[#4B556B]">{comp.role}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Step-by-Step Operation (Overview & Explanation Modes) */}
      {(mode === 'overview' || mode === 'explanation') && spec.operationSteps.length > 0 && (
        <section className={`space-y-2.5 ${rtlTextClass}`} {...rtlProps}>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
            Step-by-Step Working
          </h3>
          <ol className="space-y-2">
            {spec.operationSteps.map((step, idx) => {
              const isActive = activeStep === idx;
              return (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors ${
                      isActive
                        ? 'border-[#5B4FE9]/50 bg-[#EEF2FF]/60 text-[#111C35]'
                        : 'border-[#F0EDE6] bg-white text-[#111C35] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-xs font-bold ${
                        isActive ? 'bg-[#5B4FE9] text-white' : 'bg-[#F3F1EC] text-[#111C35]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 6. Key Takeaway (Overview & Explanation Modes) */}
      {(mode === 'overview' || mode === 'explanation') && spec.keyTakeaway && (
        <section
          className={`rounded-xl border border-[#5B4FE9]/25 bg-[#5B4FE9]/5 p-4 space-y-1 ${rtlTextClass}`}
          {...rtlProps}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
            <Lightbulb className="h-4 w-4" aria-hidden="true" />
            <span>Key Takeaway</span>
          </div>
          <p className="text-sm font-medium leading-relaxed text-[#111C35]">{spec.keyTakeaway}</p>
        </section>
      )}

      {/* 7. Interactive Practice Mode (Overview & Practice Modes) */}
      {(mode === 'overview' || mode === 'practice') && (
        <section className={`space-y-4 ${rtlTextClass}`} {...rtlProps}>
          {spec.practiceQuestion && (
            <div className="rounded-2xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                <span>Check Understanding</span>
              </div>
              <p className="text-sm font-semibold leading-relaxed text-[#111C35]">
                {spec.practiceQuestion.prompt}
              </p>

              <div className="no-print flex flex-wrap items-center gap-2">
                {spec.practiceQuestion.hint && (
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="min-h-[40px] rounded-xl border border-[#E5E2DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#111C35] hover:border-[#5B4FE9]"
                  >
                    {showHint ? 'Hide Hint' : 'Show Hint'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPracticeAnswer((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#5B4FE9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4A3ED6]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showPracticeAnswer ? 'Hide Answer' : 'Reveal Answer'}</span>
                </button>
              </div>

              {showHint && spec.practiceQuestion.hint && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <span className="font-semibold">Hint: </span>
                  {spec.practiceQuestion.hint}
                </p>
              )}

              {showPracticeAnswer && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs leading-relaxed text-emerald-950">
                  <span className="font-semibold">Answer: </span>
                  {spec.practiceQuestion.answer}
                </div>
              )}
            </div>
          )}

          {/* Component Active Recall Cards (in dedicated Practice tab) */}
          {mode === 'practice' && spec.components.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                  Component Recall Cards (Tap to check function)
                </h3>
                <button
                  type="button"
                  onClick={() => setRevealedCards({})}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5B4FE9] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {spec.components.map((comp, idx) => {
                  const revealed = Boolean(revealedCards[idx]);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setRevealedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="rounded-xl border border-[#E5E2DA] bg-white p-3.5 text-left transition-colors hover:border-[#5B4FE9]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#111C35]">{comp.name}</span>
                        {revealed && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        )}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4B556B]">
                        {revealed ? comp.role : 'Tap to reveal its role in the system'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Fullscreen Visual Inspection Modal */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded visual: ${spec.title}`}
          className="no-print fixed inset-0 z-50 flex flex-col bg-[#111C35]/70 backdrop-blur-xs p-2 sm:p-6"
        >
          <div className="mx-auto flex h-full w-full max-w-5xl flex-col rounded-2xl border border-[#E5E2DA] bg-white overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E2DA] px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#5B4FE9] capitalize">
                  {spec.visualType.replace(/_/g, ' ')}
                </p>
                <h2 className="truncate text-sm font-bold text-[#111C35] sm:text-base">
                  {spec.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC]"
              >
                <Minimize2 className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#FAF9F6]">
              {renderVisualCanvas(true)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
