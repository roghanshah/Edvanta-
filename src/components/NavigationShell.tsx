import React from 'react';
import {
  BookOpen,
  FileText,
  GraduationCap,
  Home,
  MessageSquare,
} from 'lucide-react';
import type { ScreenId } from '../types/edvanta';

interface NavigationShellProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  hasActiveResource: boolean;
  onStartNewDraft: () => void;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: Exclude<ScreenId, 'preview' | 'visuals' | 'profile'>;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'workspace', label: 'Ask AI', mobileLabel: 'Ask AI', icon: Home },
  { id: 'knowledge', label: 'Library', mobileLabel: 'Library', icon: BookOpen },
  { id: 'connect', label: 'Connect', mobileLabel: 'Connect', icon: MessageSquare },
  { id: 'learning', label: 'Learning', mobileLabel: 'Learning', icon: GraduationCap },
];

export const NavigationShell: React.FC<NavigationShellProps> = ({
  activeScreen,
  onNavigate,
  hasActiveResource,
  onStartNewDraft,
}) => {
  const effectivePrimary: Exclude<ScreenId, 'preview' | 'visuals' | 'profile'> =
    activeScreen === 'preview' || activeScreen === 'visuals'
      ? 'workspace'
      : activeScreen === 'profile'
      ? 'learning'
      : activeScreen;

  return (
    <>
      {/* Top Bar: 3-zone contract, compact height, hidden when printing */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E5E2DA] bg-[#FAF9F6]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            className="flex min-h-[44px] items-center text-left text-xl font-bold tracking-tight text-[#111C35] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B4FE9]"
          >
            Edvanta
          </button>

          {/* Zone 2: Desktop concise single-line navigation links (4 primary items) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B556B]" aria-label="Primary">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const isActive = effectivePrimary === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`min-h-[44px] border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5B4FE9] ${
                    isActive
                      ? 'border-[#5B4FE9] text-[#111C35] font-semibold'
                      : 'border-transparent hover:text-[#111C35]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary contextual action */}
          <div className="flex items-center shrink-0">
            {hasActiveResource && activeScreen !== 'preview' ? (
              <button
                type="button"
                onClick={() => onNavigate('preview')}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4A3ED6] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B4FE9]"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View Result</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartNewDraft}
                className="inline-flex min-h-[40px] items-center rounded-xl bg-[#111C35] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D2B4F] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B4FE9]"
              >
                New Question
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar: Strictly 4 single-line items, >= 48px touch targets */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E5E2DA] bg-[#FFFFFF]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-16 px-2">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = effectivePrimary === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#5B4FE9] ${
                  isActive ? 'text-[#5B4FE9]' : 'text-[#4B556B] hover:text-[#111C35]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
