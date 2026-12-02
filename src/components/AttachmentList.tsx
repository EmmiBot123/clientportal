"use client";

import React from "react";
import { Download, FileArchive } from "lucide-react";
import type { ProjectAttachment } from "@/types/pcb";

interface AttachmentListProps {
  attachments: ProjectAttachment[];
}

export function AttachmentList({ attachments }: AttachmentListProps) {
  if (!attachments || attachments.length === 0) {
    return null;
  }

  return (
    <div className="mt-4 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
        Client Uploaded Files ({attachments.length})
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {attachments.map((file, idx) => (
          <li key={`${file.name}-${idx}`}>
            {file.url && file.url !== "#" ? (
              <a
                href={file.url}
                download={file.name}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 text-xs font-medium transition hover:border-[var(--brand)]"
              >
                <FileArchive className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                <span>{file.name}</span>
                <Download className="h-3.5 w-3.5 text-[var(--fg-muted)]" aria-hidden="true" />
              </a>
            ) : (
              <span className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 text-xs font-medium text-[var(--fg-muted)]">
                <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{file.name} (Seed Sample)</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

