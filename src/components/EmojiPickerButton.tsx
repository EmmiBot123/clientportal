"use client";

import React, { useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";

const EMOJIS = [
  "👍", "👎", "✅", "❌", "⚠️", "🔥",
  "🚀", "🎉", "💡", "⚡", "🔌", "🛠️",
  "📐", "📎", "👀", "🙏", "👋", "📞",
  "😊", "😂", "🤔", "❤️", "💯", "✨",
];

interface EmojiPickerButtonProps {
  onSelect: (emoji: string) => void;
  buttonClassName?: string;
}

export function EmojiPickerButton({
  onSelect,
  buttonClassName = "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--fg-muted)] transition hover:bg-[var(--card-muted)] hover:text-[var(--fg)]",
}: EmojiPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Insert emoji"
        aria-label="Insert emoji"
        aria-expanded={open}
        className={buttonClassName}
      >
        <Smile className="h-5 w-5" aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Emoji picker"
          className="absolute bottom-12 left-0 z-30 grid w-60 grid-cols-6 gap-1 rounded-xl border border-[var(--border-col)] bg-[var(--card)] p-2 shadow-xl"
        >
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSelect(emoji);
                setOpen(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition hover:bg-[var(--card-muted)]"
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
