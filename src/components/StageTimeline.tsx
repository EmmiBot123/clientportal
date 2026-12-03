"use client";

import React from "react";
import { Check, Clock, Cpu } from "lucide-react";
import { PCB_STAGES, type PcbStage, type StageHistoryEntry } from "@/types/pcb";

interface StageTimelineProps {
  currentStage: PcbStage;
  stages?: string[];
  history: StageHistoryEntry[];
}

export function getStageProgressPercent(
  stage: PcbStage,
  customStages?: string[]
): number {
  const list =
    customStages && customStages.length > 0 ? customStages : [...PCB_STAGES];
  const idx = list.indexOf(stage);
  if (idx === -1) return 10;
  return Math.round(((idx + 1) / list.length) * 100);
}

export function StageTimeline({
  currentStage,
  stages,
  history,
}: StageTimelineProps) {
  const stageList =
    stages && stages.length > 0 ? stages : [...PCB_STAGES];
  const rawIdx = stageList.indexOf(currentStage);
  const currentIdx = rawIdx >= 0 ? rawIdx : 0;
  const percent = getStageProgressPercent(currentStage, stageList);
  const lastStage = stageList[stageList.length - 1];

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span>
            Stage {currentIdx + 1} of {stageList.length}:{" "}
            <span className="text-emerald-500">{currentStage}</span>
          </span>
          <span className="font-mono text-emerald-500">{percent}%</span>
        </div>
        <progress
          value={currentIdx + 1}
          max={stageList.length}
          aria-label={`Project completion ${percent}%`}
          className="mt-2 h-2.5 w-full overflow-hidden rounded-full"
        />
      </div>

      <div aria-label="Project progress stages">
        <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {stageList.map((stage, idx) => {
            const isDone =
              idx < currentIdx ||
              (idx === currentIdx && currentStage === lastStage && currentStage === "Completed");
            const isCurrent = idx === currentIdx && !isDone;
            const matchedEntry = [...history]
              .reverse()
              .find((entry) => entry.stage === stage);

            return (
              <li
                key={stage}
                aria-current={isCurrent ? "step" : undefined}
                className={`rounded-xl border p-3.5 transition ${
                  isDone
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : isCurrent
                    ? "border-amber-500/60 bg-amber-500/10 ring-1 ring-amber-500/30"
                    : "border-[var(--border-col)] bg-[var(--card-muted)]/60 opacity-75"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-[var(--fg-muted)]">
                    Stage {idx + 1}
                  </span>
                  {isDone ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Done
                    </span>
                  ) : isCurrent ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      <Cpu className="h-3 w-3 animate-pulse" aria-hidden="true" />
                      In Progress
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-col)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Pending
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm font-semibold">{stage}</p>
                {matchedEntry ? (
                  <p className="mt-1 text-xs text-[var(--fg-muted)] line-clamp-2">
                    {matchedEntry.note}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
          Stage Activity Log
        </h3>
        <ul className="mt-3 space-y-2.5">
          {[...history].reverse().map((item, i) => (
            <li
              key={`${item.stage}-${item.updatedAt}-${i}`}
              className="flex flex-col gap-0.5 border-l-2 border-[var(--brand)] pl-3 text-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{item.stage}</span>
                <span className="text-xs text-[var(--fg-muted)]">
                  {new Date(item.updatedAt).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-[var(--fg-muted)]">
                {item.note} —{" "}
                <span className="font-medium text-[var(--fg)]">{item.updatedBy}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
