"use client";

import React, { useEffect, useRef, useState } from "react";
import { Flame, MoreVertical, Star, Trash2, UserPlus } from "lucide-react";

interface WhatsappProjectRowProps {
  title: string;
  subtitle: string;
  progressPercent: number;
  active?: boolean;
  isPriority?: boolean;
  unreadCount?: number;
  badgeText?: string;
  badgeTone?: "neutral" | "amber" | "emerald";
  onClick: () => void;
  onTogglePriority?: () => void;
  onAssign?: () => void;
  onDelete?: () => void;
}

function getInitials(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return title.trim().slice(0, 2).toUpperCase() || "PC";
}

export function WhatsappProjectRow({
  title,
  subtitle,
  progressPercent,
  active = false,
  isPriority = false,
  unreadCount = 0,
  badgeText,
  badgeTone = "neutral",
  onClick,
  onTogglePriority,
  onAssign,
  onDelete,
}: WhatsappProjectRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  const parts = subtitle.split("•").map((s) => s.trim());
  const stageLabel = parts[0] || "Active";
  const personLabel = parts.slice(1).join(" • ");

  const badgeCls =
    badgeTone === "amber"
      ? "bg-amber-100/90 text-amber-800"
      : badgeTone === "emerald"
        ? "bg-emerald-100/90 text-emerald-800"
        : "bg-slate-200/70 text-slate-700";

  const hasMenu = Boolean(onTogglePriority || onAssign || onDelete);

  return (
    <div
      className={`cred-project-tile group relative w-full rounded-2xl border border-b-[3px] transition ${
        isPriority
          ? active
            ? "border-amber-400 border-b-amber-500 bg-gradient-to-br from-amber-50 via-white to-rose-50/40 shadow-md ring-2 ring-amber-400/20"
            : "border-amber-200 border-b-amber-300 bg-gradient-to-br from-amber-50/70 via-white to-white shadow-[0_8px_20px_-8px_rgba(245,158,11,0.22)] hover:border-amber-300"
          : active
            ? "border-slate-900 border-b-slate-950 bg-white shadow-[0_10px_24px_-8px_rgba(15,23,42,0.16)]"
            : "border-slate-200/90 border-b-slate-300/80 bg-white shadow-[0_6px_16px_-6px_rgba(15,23,42,0.07)] hover:border-slate-300"
      }`}
    >
      <div className="px-3.5 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onClick}
            className="flex min-w-0 flex-1 flex-col text-start focus:outline-none"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                  isPriority
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isPriority ? "bg-rose-500" : "bg-emerald-500"
                  }`}
                />
                {stageLabel}
              </span>

              {isPriority ? (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-white">
                  <Flame className="h-2.5 w-2.5" aria-hidden="true" />
                  Important
                </span>
              ) : null}

              {unreadCount > 0 ? (
                <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {unreadCount} new
                </span>
              ) : null}
            </div>

            <h3 className="mt-1.5 truncate text-[15px] font-extrabold tracking-tight text-slate-900">
              {title}
            </h3>

            {personLabel ? (
              <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                {personLabel}
              </p>
            ) : null}
          </button>

          {hasMenu ? (
            <div ref={menuRef} className="relative shrink-0">
              <button
                type="button"
                aria-label={`More actions for ${title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  className="cred-pop-in absolute right-0 top-9 z-40 w-48 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl"
                >
                  {onTogglePriority ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onTogglePriority();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-800 transition hover:bg-amber-50 hover:text-amber-900"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          isPriority
                            ? "fill-amber-500 text-amber-500"
                            : "text-amber-600"
                        }`}
                        aria-hidden="true"
                      />
                      {isPriority ? "Remove Important" : "Mark Very Important"}
                    </button>
                  ) : null}

                  {onAssign ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onAssign();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Assign Engineer
                    </button>
                  ) : null}

                  {onDelete ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onDelete();
                      }}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-red-600 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete Project
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Footer strip */}
        <button
          type="button"
          onClick={onClick}
          className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl bg-slate-50/90 px-2.5 py-1.5 text-start focus:outline-none"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[9.5px] font-extrabold text-white ${
                isPriority ? "bg-amber-600" : "bg-slate-900"
              }`}
            >
              {getInitials(title)}
            </span>
            {badgeText ? (
              <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${badgeCls}`}>
                {badgeText}
              </span>
            ) : (
              <span className="truncate text-[11px] font-semibold text-slate-500">
                Tap to open
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200/80">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isPriority
                    ? "bg-gradient-to-r from-amber-500 to-rose-500"
                    : "bg-emerald-600"
                }`}
                style={{ width: `${Math.max(6, progressPercent)}%` }}
              />
            </div>
            <span
              className={`text-[11.5px] font-extrabold tabular-nums ${
                isPriority ? "text-amber-700" : "text-slate-900"
              }`}
            >
              {progressPercent}%
            </span>
          </div>
        </button>
      </div>
    </div>
  );
}
