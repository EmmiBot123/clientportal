"use client";

import React, { useState } from "react";
import { CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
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
  const [newLabel, setNewLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const items: DfmChecklistItem[] =
    project.dfmChecklist && project.dfmChecklist.length > 0
      ? project.dfmChecklist
      : DEFAULT_DFM_CHECKLIST;

  const passedCount = items.filter((i) => i.checked).length;

  const persist = async (next: DfmChecklistItem[]) => {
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
  };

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
      await persist(next);
    } finally {
      setSavingId(null);
    }
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!editable || !trimmed || adding) return;
    setAdding(true);
    setNewLabel("");
    try {
      await persist([
        ...items,
        {
          id: `dfm-${Math.random().toString(36).slice(2, 8)}`,
          label: trimmed,
          checked: false,
        },
      ]);
    } finally {
      setAdding(false);
    }
  };

  const removeItem = async (id: string) => {
    if (!editable || savingId) return;
    setSavingId(id);
    try {
      await persist(items.filter((i) => i.id !== id));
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
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingId === item.id}
                  onClick={() => void toggleItem(item.id)}
                  className="flex flex-1 items-center justify-between gap-3 rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/40 px-3.5 py-2.5 text-left text-xs transition hover:border-emerald-500"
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
                <button
                  type="button"
                  aria-label={`Remove ${item.label}`}
                  onClick={() => void removeItem(item.id)}
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[var(--border-col)] text-[var(--fg-muted)] hover:border-red-500/40 hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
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

      {editable ? (
        <form onSubmit={(e) => void addItem(e)} className="mt-3 flex gap-2">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Add custom checklist item..."
            className="aron-input !min-h-[38px] flex-1 text-xs"
          />
          <button
            type="submit"
            disabled={adding || !newLabel.trim()}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </form>
      ) : null}
    </div>
  );
}
