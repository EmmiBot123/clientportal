"use client";

import React, { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { EmojiPickerButton } from "@/components/EmojiPickerButton";
import { sendInCallMessage, subscribeInCallMessages } from "@/lib/webrtc";
import type { AppUser, InCallChatMessage } from "@/types/pcb";

interface InCallChatPanelProps {
  scope: "calls" | "groupCalls";
  sessionId: string | null;
  currentUser: AppUser | null;
}

export function InCallChatPanel({
  scope,
  sessionId,
  currentUser,
}: InCallChatPanelProps) {
  const [messages, setMessages] = useState<InCallChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    return subscribeInCallMessages(scope, sessionId, setMessages);
  }, [scope, sessionId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || !currentUser || !draft.trim() || sending) return;
    setSending(true);
    const text = draft;
    setDraft("");
    try {
      await sendInCallMessage(scope, sessionId, currentUser, text);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-64 flex-col rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40">
      <div className="border-b border-[var(--border-col)] px-3 py-2 text-xs font-semibold">
        In-Call Chat ({messages.length})
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
            Share part numbers, Digikey/Mouser links, or notes during the call.
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderUid === currentUser?.uid;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs ${
                  mine
                    ? "ml-6 bg-emerald-600/20 text-[var(--fg)]"
                    : "mr-6 border border-[var(--border-col)] bg-[var(--card)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--fg-muted)]">
                  <span className="font-semibold text-[var(--fg)]">
                    {m.senderName} ({m.senderRole})
                  </span>
                  <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words">{m.text}</p>
              </div>
            );
          })
        )}
      </div>
      <form
        onSubmit={(e) => void handleSend(e)}
        className="flex items-center gap-2 border-t border-[var(--border-col)] p-2"
      >
        <EmojiPickerButton
          onSelect={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
          buttonClassName="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--fg-muted)] transition hover:bg-[var(--card-muted)] hover:text-[var(--fg)]"
        />
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message during call..."
          className="aron-input min-h-[38px] flex-1 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          aria-label="Send in-call message"
          className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-emerald-600 px-3 text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
