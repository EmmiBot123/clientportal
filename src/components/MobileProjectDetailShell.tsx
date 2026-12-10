"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ClipboardCheck,
  MoreVertical,
  Phone,
  Trash2,
} from "lucide-react";

export interface MobileDetailTab {
  id: string;
  label: string;
}

interface MobileProjectDetailShellProps {
  title: string;
  onBack: () => void;
  tabs: MobileDetailTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onCallClick?: () => void;
  callDisabled?: boolean;
  canToggleDfm?: boolean;
  showDfm?: boolean;
  onToggleDfm?: () => void;
  onDeleteProject?: () => void;
  children: React.ReactNode;
}

/**
 * Full-screen mobile project detail shell matching Flutter ProjectDetailScreen
 * (white AppBar, attached underline TabBar, and full-height body).
 */
export function MobileProjectDetailShell({
  title,
  onBack,
  tabs,
  activeTab,
  onTabChange,
  onCallClick,
  callDisabled,
  canToggleDfm,
  showDfm,
  onToggleDfm,
  onDeleteProject,
  children,
}: MobileProjectDetailShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="cred-detail-enter fixed inset-0 z-[45] flex flex-col bg-[#F2F4F7] lg:hidden">
      <header className="shrink-0 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 items-center justify-between gap-2 px-2">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to projects"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 transition hover:bg-slate-100"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <h1 className="truncate text-[18px] font-extrabold tracking-[-0.4px] text-[#0F172A]">
              {title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center">
            {canToggleDfm && onToggleDfm ? (
              <button
                type="button"
                onClick={onToggleDfm}
                aria-label={
                  showDfm ? "Hide DFM & Shipping section" : "Show DFM & Shipping section"
                }
                title={
                  showDfm ? "Hide DFM & Shipping section" : "Show DFM & Shipping section"
                }
                className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-slate-100 ${
                  showDfm ? "text-[#059669]" : "text-slate-700"
                }`}
              >
                <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}

            {onCallClick ? (
              <button
                type="button"
                disabled={callDisabled}
                onClick={onCallClick}
                aria-label="Call / Group Call"
                title="Call / Group Call"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-800 transition hover:bg-slate-100 disabled:opacity-40"
              >
                <Phone className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}

            {onDeleteProject ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="Project options"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-800 transition hover:bg-slate-100"
                >
                  <MoreVertical className="h-5 w-5" aria-hidden="true" />
                </button>
                {menuOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-11 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onDeleteProject();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#DC2626] hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>Delete Project</span>
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <nav
          aria-label="Project sections"
          className="flex overflow-x-auto px-2 no-scrollbar"
        >
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-[13px] transition ${
                  active
                    ? "border-[#0F172A] font-extrabold text-[#0F172A]"
                    : "border-transparent font-semibold text-[#64748B]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      <div
        className={
          activeTab === "chat"
            ? "flex min-h-0 flex-1 flex-col overflow-hidden"
            : "aron-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3.5 pb-[calc(env(safe-area-inset-bottom)+24px)]"
        }
      >
        {children}
      </div>
    </div>
  );
}
