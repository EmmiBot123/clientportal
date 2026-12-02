"use client";

import React, { useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { DEFAULT_DFM_CHECKLIST, updateDfmChecklist } from "@/lib/pcb-service";
import type { AppUser, DfmChecklistItem, PcbProject } from "@/types/pcb";

interface DfmChecklistCardProps {
  project: PcbProject;
  currentUser: AppUser;
  editable?: boolean;
}

export function DfmChecklistCard({
  project,
  currentUser,
  editable = false,
}: DfmChecklistCardProps) {
  const [savingId, setSavingId] = useState<string | null>(null);
  const items: DfmChecklistItem[] =
    project.dfmChecklist && project.dfmChecklist.length > 0
      ? project.dfmChecklist
      : DEFAULT_DFM_CHECKLIST;

  const passedCount = items.filter((i) => i.checked).length;

  const toggleItem = async (id: string) => {
    if (!editable || savingId) return;
    setSavingId(id);
    const next = items.map((item) =>
      item.id === id
        ? {
            ...item,
            checked: !item.checked,
            checkedBy: !item.checked ? currentUser.name : undefined,
          }
        : item
    );
    try {
      const sanitized = next.map((i) => {
        const entry: DfmChecklistItem = {
          id: i.id,
          label: i.label,
          checked: i.checked,
        };
        if (i.checkedBy) entry.checkedBy = i.checkedBy;
        if (i.checkedAt) entry.checkedAt = i.checkedAt;
        return entry;
      });
      await updateDfmChecklist({ projectId: project.id, checklist: sanitized });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">DFM Verification Checklist</h3>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            passedCount === items.length
              ? "bg-emerald-500/15 text-emerald-600"
              : "bg-[var(--card-muted)] text-[var(--fg-muted)]"
          }`}
        >
          {passedCount}/{items.length} Verified
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item.id}>
            {editable ? (
              <button
                type="button"
                disabled={savingId === item.id}
                onClick={() => void toggleItem(item.id)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/40 px-3.5 py-2.5 text-left text-xs transition hover:border-emerald-500"
              >
                <span className="flex items-center gap-2.5 font-medium">
                  {item.checked ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[var(--fg-muted)]" aria-hidden="true" />
                  )}
                  <span>{item.label}</span>
                </span>
                {item.checkedBy ? (
                  <span className="shrink-0 text-[11px] text-[var(--fg-muted)]">
                    {item.checkedBy}
                  </span>
                ) : null}
              </button>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/30 px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-2.5 font-medium">
                  {item.checked ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[var(--fg-muted)]" aria-hidden="true" />
                  )}
                  <span>{item.label}</span>
                </span>
                {item.checkedBy ? (
                  <span className="shrink-0 text-[11px] text-[var(--fg-muted)]">
                    Verified by {item.checkedBy}
                  </span>
                ) : (
                  <span className="shrink-0 text-[11px] text-[var(--fg-muted)]">Pending</span>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
