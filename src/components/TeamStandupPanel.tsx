"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import {
  deleteStandupMessage,
  sendStandupMessage,
  subscribeStandupMessages,
} from "@/lib/pcb-service";
import { EmojiPickerButton } from "@/components/EmojiPickerButton";
import type {
  AppUser,
  PcbProject,
  StandupCategory,
  StandupMessage,
} from "@/types/pcb";

interface TeamStandupPanelProps {
  currentUser: AppUser;
  projects: PcbProject[];
  fullHeight?: boolean;
}

const CATEGORY_META: Record<
  StandupCategory,
  {
    label: string;
    shortLabel: string;
    upperLabel: string;
    badgeClass: string;
    pillBg: string;
    pillFg: string;
    icon: React.ReactNode;
  }
> = {
  completed: {
    label: "Work Completed",
    shortLabel: "Completed",
    upperLabel: "COMPLETED",
    badgeClass: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
    pillBg: "bg-[#ECFDF5]",
    pillFg: "text-[#065F46]",
    icon: <CheckCircle2 className="h-3 w-3" aria-hidden="true" />,
  },
  in_progress: {
    label: "In Progress",
    shortLabel: "In Progress",
    upperLabel: "IN PROGRESS",
    badgeClass: "bg-sky-500/15 text-sky-600 border-sky-500/30",
    pillBg: "bg-[#E0F2FE]",
    pillFg: "text-[#0369A1]",
    icon: <Clock className="h-3 w-3" aria-hidden="true" />,
  },
  blocker: {
    label: "Blocker",
    shortLabel: "Blocker",
    upperLabel: "BLOCKER",
    badgeClass: "bg-red-500/15 text-red-600 border-red-500/30",
    pillBg: "bg-[#FEF2F2]",
    pillFg: "text-[#DC2626]",
    icon: <AlertTriangle className="h-3 w-3" aria-hidden="true" />,
  },
  general: {
    label: "Update",
    shortLabel: "Update",
    upperLabel: "UPDATE",
    badgeClass: "bg-amber-500/15 text-amber-600 border-amber-500/30",
    pillBg: "bg-[#F1F5F9]",
    pillFg: "text-[#334155]",
    icon: <MessageSquare className="h-3 w-3" aria-hidden="true" />,
  },
};

export function TeamStandupPanel({
  currentUser,
  projects,
  fullHeight = false,
}: TeamStandupPanelProps) {
  const [messages, setMessages] = useState<StandupMessage[]>([]);
  const [filter, setFilter] = useState<StandupCategory | "all">("all");
  const [category, setCategory] = useState<StandupCategory>("completed");
  const [projectTitle, setProjectTitle] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return subscribeStandupMessages(setMessages);
  }, []);

  const visibleMessages =
    filter === "all"
      ? messages
      : messages.filter((m) => m.category === filter);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [visibleMessages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await sendStandupMessage({
        sender: currentUser,
        category,
        projectTitle: projectTitle || undefined,
        text: text.trim(),
      });
      setText("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to post standup update."
      );
    } finally {
      setSending(false);
    }
  };

  if (fullHeight) {
    return (
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+64px)] top-[56px] z-20 flex flex-col bg-[#F2F4F7] lg:hidden">
        <div className="aron-scroll flex-1 overflow-y-auto px-4 py-3.5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-8 text-center">
              <div className="flex h-[54px] w-[54px] items-center justify-center rounded-full border border-[#E2E8F0] bg-white">
                <MessageSquare
                  className="h-6 w-6 text-[#94A3B8]"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-3 text-[16px] font-extrabold text-[#0F172A]">
                Team Standup
              </p>
              <p className="mt-1 text-[12.5px] text-[#64748B]">
                Post completed work, progress, or blockers for Staff &amp; Admin.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {messages.map((msg) => {
                const meta = CATEGORY_META[msg.category] || CATEGORY_META.general;
                const canDelete =
                  currentUser.role === "admin" || msg.senderUid === currentUser.uid;
                return (
                  <div
                    key={msg.id}
                    className="rounded-[18px] border border-[#E2E8F0] bg-white p-[15px] shadow-[0_3px_10px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-extrabold text-[#0F172A]">
                          {msg.senderName}
                        </span>
                        <span className="shrink-0 text-[9.5px] font-bold uppercase tracking-[0.6px] text-[#94A3B8]">
                          {msg.senderRole}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold tracking-[0.6px] ${meta.pillBg} ${meta.pillFg}`}
                        >
                          {meta.upperLabel}
                        </span>
                        {canDelete ? (
                          <button
                            type="button"
                            aria-label="Delete update"
                            onClick={() => void deleteStandupMessage(msg.id)}
                            className="rounded-full p-1 text-slate-400 hover:bg-red-50 hover:text-red-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-[1.4] text-[#334155]">
                      {msg.text}
                    </p>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mx-3 mb-2 rounded-xl border border-red-500/40 bg-red-50 px-3 py-2 text-xs text-red-600"
          >
            {errorMsg}
          </div>
        ) : null}

        <form
          onSubmit={handleSubmit}
          className="shrink-0 border-t border-[#E2E8F0] bg-white px-3.5 py-2.5"
        >
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-2">
            {(["completed", "in_progress", "blocker", "general"] as const).map(
              (key) => {
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key)}
                    className={`shrink-0 rounded-full border px-[11px] py-[5px] text-[11.5px] font-bold transition ${
                      active
                        ? "border-[#0F172A] bg-[#0F172A] text-white"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                    }`}
                  >
                    {CATEGORY_META[key].shortLabel}
                  </button>
                );
              }
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Post standup update..."
              className="min-w-0 flex-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[13.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send standup update"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white transition active:scale-95 disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 px-3.5 py-2.5 text-xs">
        <span className="flex items-center gap-2 font-semibold text-emerald-500">
          <Users className="h-4 w-4" aria-hidden="true" />
          Staff &amp; Admin Standup Group ({messages.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "completed", "in_progress", "blocker", "general"] as const).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  filter === key
                    ? "bg-emerald-600 text-white"
                    : "border border-[var(--border-col)] bg-[var(--card)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {key === "all" ? "All" : CATEGORY_META[key].label}
              </button>
            )
          )}
        </div>
      </div>

      <div className="aron-scroll h-[360px] space-y-3 overflow-y-auto rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/20 p-3.5">
        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[var(--fg-muted)]">
            <Users className="mb-2 h-6 w-6 opacity-50" aria-hidden="true" />
            <p>No standup updates yet.</p>
            <p className="mt-0.5">
              Post completed tasks, in-progress work, or blockers for all Staff &amp; Admins.
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const meta = CATEGORY_META[msg.category] || CATEGORY_META.general;
            const canDelete =
              currentUser.role === "admin" || msg.senderUid === currentUser.uid;
            return (
              <div
                key={msg.id}
                className="rounded-xl border border-[var(--border-col)] bg-[var(--card)] p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{msg.senderName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        msg.senderRole === "admin"
                          ? "bg-amber-500/15 text-amber-500"
                          : "bg-sky-500/15 text-sky-400"
                      }`}
                    >
                      {msg.senderRole}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.icon}
                      {meta.label}
                    </span>
                    {msg.projectTitle ? (
                      <span className="rounded-md bg-[var(--card-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                        {msg.projectTitle}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--fg-muted)]">
                      {new Date(msg.createdAt).toLocaleString([], {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {canDelete ? (
                      <button
                        type="button"
                        title="Delete update"
                        onClick={() => void deleteStandupMessage(msg.id)}
                        className="rounded p-1 text-[var(--fg-muted)] hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--fg)]">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400"
        >
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            aria-label="Update category"
            value={category}
            onChange={(e) => setCategory(e.target.value as StandupCategory)}
            className="aron-select text-xs"
          >
            <option value="completed">Work Completed</option>
            <option value="in_progress">In Progress</option>
            <option value="blocker">Blocker / Need Help</option>
            <option value="general">General Update</option>
          </select>

          <select
            aria-label="Related project (optional)"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            className="aron-select text-xs"
          >
            <option value="">All / General (No specific project)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.title}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <EmojiPickerButton
            onSelect={(emoji) => setText((prev) => `${prev}${emoji}`)}
            buttonClassName="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-col)] bg-[var(--card)] text-[var(--fg-muted)] transition hover:text-[var(--fg)]"
          />
          <textarea
            rows={2}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Share what you completed today, what's next, or any blockers..."
            className="aron-input flex-1 resize-none text-xs"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {sending ? "Posting..." : "Post"}
          </button>
        </div>
      </form>
    </div>
  );
}
