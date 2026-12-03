"use client";

import React, { useState } from "react";
import { Download, Eye, FileArchive } from "lucide-react";
import { GerberViewerModal } from "@/components/GerberViewerModal";
import { resolveAttachmentBlobUrl } from "@/lib/pcb-service";
import type { ProjectAttachment } from "@/types/pcb";

interface AttachmentListProps {
  attachments: ProjectAttachment[];
  projectId?: string;
}

export function AttachmentList({ attachments, projectId }: AttachmentListProps) {
  const [viewFile, setViewFile] = useState<ProjectAttachment | null>(null);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);

  if (!attachments || attachments.length === 0) {
    return null;
  }

  const handleDownload = async (file: ProjectAttachment) => {
    if (!file.url || file.url === "#") return;
    setDownloadingName(file.name);
    try {
      const resolved = await resolveAttachmentBlobUrl(projectId, file.url);
      const a = document.createElement("a");
      a.href = resolved.url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (resolved.revoke) {
        window.setTimeout(() => URL.revokeObjectURL(resolved.url), 10_000);
      }
    } finally {
      setDownloadingName(null);
    }
  };

  return (
    <>
      <div className="mt-4 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
          Client Uploaded Files ({attachments.length})
        </h3>
        <ul className="mt-2 flex flex-wrap gap-2">
          {attachments.map((file, idx) => (
            <li key={`${file.name}-${idx}`} className="flex items-center gap-1.5">
              {file.url && file.url !== "#" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setViewFile(file)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-400"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View {file.name}</span>
                  </button>
                  {file.url.startsWith("firestore-chunk://") ? (
                    <button
                      type="button"
                      disabled={downloadingName === file.name}
                      onClick={() => void handleDownload(file)}
                      title={`Download ${file.name}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium transition hover:border-[var(--brand)] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--fg-muted)]" aria-hidden="true" />
                    </button>
                  ) : (
                    <a
                      href={file.url}
                      download={file.name}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Download ${file.name}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium transition hover:border-[var(--brand)]"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--fg-muted)]" aria-hidden="true" />
                    </a>
                  )}
                </>
              ) : (
                <span className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 text-xs font-medium text-[var(--fg-muted)]">
                  <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{file.name}</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <GerberViewerModal
        file={viewFile}
        projectId={projectId}
        onClose={() => setViewFile(null)}
      />
    </>
  );
}

