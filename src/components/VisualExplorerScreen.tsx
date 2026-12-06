import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, Layers, Sparkles } from 'lucide-react';
import {
  VISUAL_LIBRARY_ITEMS,
  type VisualLibraryCategory,
  type VisualLibraryItem,
} from '../data/visualLibrary';
import type { AcademicResource, VisualSpec } from '../types/edvanta';
import { VisualLearningPanel } from './visuals/VisualLearningPanel';

interface VisualExplorerScreenProps {
  sessionResources: AcademicResource[];
  onAskAiAboutVisual: (prompt: string) => void;
  onOpenResource: (resource: AcademicResource) => void;
}

type FilterTab = 'all' | VisualLibraryCategory | 'session';

const CATEGORY_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All Visuals' },
  { id: 'physics', label: 'Physics' },
  { id: 'biology_chemistry', label: 'Biology & Chemistry' },
  { id: 'mathematics', label: 'Mathematics' },
  { id: 'computing_systems', label: 'Computing' },
  { id: 'session', label: 'My Session Visuals' },
];

export const VisualExplorerScreen: React.FC<VisualExplorerScreenProps> = ({
  sessionResources,
  onAskAiAboutVisual,
  onOpenResource,
}) => {
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>(VISUAL_LIBRARY_ITEMS[0].id);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  const sessionVisualResources = useMemo(
    () => sessionResources.filter((r) => Boolean(r.visualSpec)),
    [sessionResources]
  );

  const filteredLibrary = useMemo(() => {
    if (activeFilter === 'session') return [];
    if (activeFilter === 'all') return VISUAL_LIBRARY_ITEMS;
    return VISUAL_LIBRARY_ITEMS.filter((item) => item.category === activeFilter);
  }, [activeFilter]);

  const activeSessionResource = useMemo(
    () => sessionVisualResources.find((r) => r.id === selectedSessionId) || null,
    [sessionVisualResources, selectedSessionId]
  );

  const activeLibraryItem: VisualLibraryItem = useMemo(
    () =>
      VISUAL_LIBRARY_ITEMS.find((i) => i.id === selectedLibraryId) || VISUAL_LIBRARY_ITEMS[0],
    [selectedLibraryId]
  );

  const activeSpec: VisualSpec = activeSessionResource?.visualSpec || activeLibraryItem.spec;
  const activePromptHint = activeSessionResource
    ? `Explain ${activeSessionResource.title} in deeper detail with exam questions.`
    : activeLibraryItem.askAiPrompt;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-12 space-y-6">
      {/* Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E2DA] pb-5">
        <div className="space-y-1">
          <p className="text-xs font-medium tracking-wide text-[#5B4FE9]">
            Edvanta Genius · Visual Learning Library
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#111C35]">
            Interactive Models &amp; Diagrams
          </h1>
          <p className="text-sm text-[#4B556B] max-w-2xl">
            Explore live science simulations, function plotters, and comparison diagrams, or export
            any visual as high-resolution PNG or SVG.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onAskAiAboutVisual(activePromptHint)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#4A3ED6] whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ask AI Deeper Question</span>
        </button>
      </section>

      {/* Clean Segmented Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Visual subject filters">
        {CATEGORY_TABS.map((tab) => {
          const isActive = activeFilter === tab.id;
          const count =
            tab.id === 'session'
              ? sessionVisualResources.length
              : tab.id === 'all'
              ? VISUAL_LIBRARY_ITEMS.length
              : VISUAL_LIBRARY_ITEMS.filter((i) => i.category === tab.id).length;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveFilter(tab.id);
                if (tab.id === 'session' && sessionVisualResources[0]) {
                  setSelectedSessionId(sessionVisualResources[0].id);
                } else if (tab.id !== 'session') {
                  setSelectedSessionId(null);
                  const first =
                    tab.id === 'all'
                      ? VISUAL_LIBRARY_ITEMS[0]
                      : VISUAL_LIBRARY_ITEMS.find((i) => i.category === tab.id);
                  if (first) setSelectedLibraryId(first.id);
                }
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'border-[#5B4FE9] bg-[#111C35] text-white'
                  : 'border-[#E5E2DA] bg-white text-[#4B556B] hover:border-[#5B4FE9] hover:text-[#111C35]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono-tabular text-[11px] ${
                  isActive ? 'text-[#C7D2FE]' : 'text-[#8A94A6]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Responsive Explorer Split: Model Picker + Live Visual Stage */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Selectable Visual Cards */}
        <aside className="lg:col-span-4 space-y-3">
          {activeFilter === 'session' ? (
            sessionVisualResources.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
                <Compass className="h-5 w-5 text-[#5B4FE9]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#111C35]">No session visuals yet</p>
                <p className="text-xs leading-relaxed text-[#4B556B]">
                  Ask any science, math, comparison, or architecture question in Ask AI — its
                  generated diagram will automatically appear here for replay and download.
                </p>
              </div>
            ) : (
              sessionVisualResources.map((res) => {
                const isSelected = selectedSessionId === res.id;
                return (
                  <div
                    key={res.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-[#5B4FE9] bg-[#EEF2FF]/60'
                        : 'border-[#E5E2DA] bg-white hover:border-[#5B4FE9]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedSessionId(res.id)}
                      className="w-full text-left space-y-1"
                    >
                      <p className="text-[11px] font-semibold text-[#5B4FE9] capitalize">
                        {res.visualSpec?.visualType.replace(/_/g, ' ')}
                      </p>
                      <p className="text-sm font-bold text-[#111C35]">{res.title}</p>
                      <p className="text-xs text-[#4B556B] line-clamp-2">
                        {res.visualSpec?.summary || res.subtitle}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenResource(res)}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#5B4FE9] hover:underline"
                    >
                      <span>Open full lesson &amp; export</span>
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )
          ) : (
            <>
              {filteredLibrary.map((item) => {
                const isSelected = !activeSessionResource && selectedLibraryId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedSessionId(null);
                      setSelectedLibraryId(item.id);
                    }}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors space-y-1.5 ${
                      isSelected
                        ? 'border-[#5B4FE9] bg-[#EEF2FF]/60'
                        : 'border-[#E5E2DA] bg-white hover:border-[#5B4FE9]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
                      <span className="text-[#5B4FE9] font-semibold">{item.subjectLabel}</span>
                      <span className="font-mono-tabular text-[#4B556B]">{item.gradeHint}</span>
                    </div>
                    <p className="text-sm font-bold text-[#111C35]">{item.spec.title}</p>
                    <p className="text-xs leading-relaxed text-[#4B556B]">{item.summary}</p>
                  </button>
                );
              })}

              {sessionVisualResources.length > 0 && activeFilter === 'all' && (
                <div className="rounded-2xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111C35]">
                    <Layers className="h-3.5 w-3.5 text-[#5B4FE9]" aria-hidden="true" />
                    <span>Generated in This Session ({sessionVisualResources.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {sessionVisualResources.slice(0, 4).map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => setSelectedSessionId(res.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                          selectedSessionId === res.id
                            ? 'border-[#5B4FE9] bg-white font-semibold text-[#111C35]'
                            : 'border-[#E5E2DA] bg-white text-[#4B556B] hover:border-[#5B4FE9]'
                        }`}
                      >
                        <span className="truncate pr-2">{res.title}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-[#5B4FE9]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </aside>

        {/* Right Column: Live Interactive Visual Stage */}
        <section className="lg:col-span-8 rounded-2xl border border-[#E5E2DA] bg-white p-4 sm:p-6">
          <VisualLearningPanel key={activeSpec.title} spec={activeSpec} />
        </section>
      </div>
    </div>
  );
};
