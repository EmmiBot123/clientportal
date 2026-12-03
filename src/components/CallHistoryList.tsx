"use client";

import React from "react";
import { Phone, PhoneOff, Users, Video } from "lucide-react";
import type { CallSession, GroupCallRoom } from "@/types/pcb";

interface CallHistoryListProps {
  calls: CallSession[];
  groupCalls?: GroupCallRoom[];
}

function formatSec(sec?: number): string {
  if (sec === undefined || sec === null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function CallHistoryList({
  calls,
  groupCalls = [],
}: CallHistoryListProps) {
  type HistoryItem =
    | { kind: "direct"; createdAt: number; call: CallSession }
    | { kind: "group"; createdAt: number; room: GroupCallRoom };

  const combined: HistoryItem[] = [
    ...calls.map((call) => ({ kind: "direct" as const, createdAt: call.createdAt, call })),
    ...groupCalls.map((room) => ({ kind: "group" as const, createdAt: room.createdAt, room })),
  ].sort((a, b) => b.createdAt - a.createdAt);

  if (combined.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/30 p-4 text-center text-xs text-[var(--fg-muted)]">
        No voice, video, or group calls logged for this project yet.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {combined.map((item) => {
        if (item.kind === "group") {
          const r = item.room;
          const durSec =
            r.endedAt && r.endedAt > r.createdAt
              ? Math.round((r.endedAt - r.createdAt) / 1000)
              : undefined;
          return (
            <li
              key={`grp-${r.id}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/35 px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-semibold">
                    {r.title}{" "}
                    <span className="ml-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-400">
                      Group ({r.invitedUids.length})
                    </span>
                  </p>
                  <p className="text-[var(--fg-muted)]">
                    {new Date(r.createdAt).toLocaleString()} • Host: {r.hostName} •{" "}
                    {r.callType === "video" ? "Video Room" : "Voice Room"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold">{formatSec(durSec)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    r.status === "active"
                      ? "bg-amber-500/15 text-amber-500"
                      : "bg-emerald-500/15 text-emerald-500"
                  }`}
                >
                  {r.status}
                </span>
              </div>
            </li>
          );
        }

        const c = item.call;
        return (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/35 px-3.5 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                {c.status === "declined" ? (
                  <PhoneOff className="h-4 w-4 text-red-500" aria-hidden="true" />
                ) : c.callType === "video" ? (
                  <Video className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Phone className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <div>
                <p className="font-semibold">
                  {c.callerName} → {c.calleeName}
                </p>
                <p className="text-[var(--fg-muted)]">
                  {new Date(c.createdAt).toLocaleString()} •{" "}
                  {c.callType === "video" ? "Video Call" : "Voice Call"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {c.recordingUrl ? (
                <a
                  href={c.recordingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-500 hover:bg-sky-500/25"
                >
                  Recording ({formatSec(c.recordingDurationSec ?? c.durationSec)})
                </a>
              ) : null}
              <span className="font-mono font-semibold">
                {formatSec(c.durationSec)}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  c.status === "declined"
                    ? "bg-red-500/15 text-red-400"
                    : c.status === "active"
                    ? "bg-amber-500/15 text-amber-500"
                    : "bg-emerald-500/15 text-emerald-500"
                }`}
              >
                {c.status}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

