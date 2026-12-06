"use client";

import React, { useState } from "react";
import { FileText, Printer } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import type {
  CallSession,
  GroupCallRoom,
  PcbProject,
  ProjectImage,
  ProjectMessage,
} from "@/types/pcb";

interface ProjectReportButtonProps {
  project: PcbProject;
  images: ProjectImage[];
  messages?: ProjectMessage[];
  calls?: CallSession[];
  groupCalls?: GroupCallRoom[];
  includeStaffClientChat?: boolean;
}

export function ProjectReportButton({
  project,
  images,
  messages = [],
  calls = [],
  groupCalls = [],
  includeStaffClientChat = false,
}: ProjectReportButtonProps) {
  const [open, setOpen] = useState(false);
  const staffClientMessages = messages.filter(
    (m) => (m.channel || "group") === "staff_client"
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-3.5 text-xs font-semibold hover:border-[var(--brand)]"
      >
        <FileText className="h-4 w-4 text-emerald-500" aria-hidden="true" />
        Project Report / PDF
      </button>

      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`TraceSync PCB Engineering Report`}
        subtitle={`Project ID: ${project.id}`}
        maxWidthClass="w-full max-w-3xl"
      >
        <div className="space-y-5 text-sm">
          <div className="flex items-center justify-between border-b border-[var(--border-col)] pb-3 print:hidden">
            <p className="text-xs text-[var(--fg-muted)]">
              Click Print / Save PDF to export an engineering summary &amp; quote sheet.
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print / Save PDF
            </button>
          </div>

          <div className="space-y-4 rounded-xl border border-[var(--border-col)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-col)] pb-4">
              <div>
                <p className="text-xs font-mono uppercase tracking-wider text-emerald-500">
                  TraceSync Hardware &amp; PCB Lab
                </p>
                <h2 className="mt-1 text-xl font-bold">{project.title}</h2>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Client: {project.clientName} ({project.clientEmail})
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-semibold">Stage: {project.stage}</p>
                <p className="text-[var(--fg-muted)]">
                  Engineer: {project.assignedStaffName || "Unassigned"}
                </p>
                {project.quotedAmount !== undefined ? (
                  <p className="mt-1 font-bold text-emerald-500">
                    Quote: {project.currency || "INR"}{" "}
                    {project.quotedAmount.toLocaleString()} • ETA{" "}
                    {project.estimatedDays || 7} days
                  </p>
                ) : null}
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
              {project.description}
            </p>

            <div className="grid grid-cols-2 gap-3 rounded-lg bg-[var(--card-muted)]/50 p-3 text-xs sm:grid-cols-3">
              <div>
                <span className="text-[var(--fg-muted)]">Layers</span>
                <p className="font-semibold">{project.pcbSpecs.layers}</p>
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Dimensions</span>
                <p className="font-semibold">{project.pcbSpecs.dimensionsMm}</p>
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Finish</span>
                <p className="font-semibold">{project.pcbSpecs.surfaceFinish}</p>
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Solder Mask</span>
                <p className="font-semibold">{project.pcbSpecs.solderMask}</p>
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Thickness</span>
                <p className="font-semibold">{project.pcbSpecs.thicknessMm}</p>
              </div>
              <div>
                <span className="text-[var(--fg-muted)]">Quantity / Priority</span>
                <p className="font-semibold">
                  {project.pcbSpecs.quantity} ({project.pcbSpecs.urgency})
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)]">
                Milestone History
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {project.stageHistory.map((h, i) => (
                  <li key={`${h.stage}-${i}`} className="flex justify-between gap-4">
                    <span>
                      <strong>{h.stage}:</strong> {h.note} ({h.updatedBy})
                    </span>
                    <span className="shrink-0 text-[var(--fg-muted)]">
                      {new Date(h.updatedAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)]">
                Submitted Engineering Images ({images.length})
              </h3>
              {images.length === 0 ? (
                <p className="mt-1 text-xs text-[var(--fg-muted)]">None uploaded yet.</p>
              ) : (
                <ul className="mt-1.5 space-y-1 text-xs">
                  {images.map((im) => (
                    <li key={im.id}>
                      • [{im.stage}] {im.caption} — by {im.uploadedByName} (
                      {im.annotations?.length || 0} pin notes)
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {includeStaffClientChat ? (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)]">
                  Staff ↔ Client Private Chat ({staffClientMessages.length})
                </h3>
                {staffClientMessages.length === 0 ? (
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    No private Staff ↔ Client messages recorded yet.
                  </p>
                ) : (
                  <ul className="mt-1.5 max-h-60 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/35 p-3 text-xs">
                    {staffClientMessages.map((m) => (
                      <li key={m.id}>
                        <span className="font-semibold">
                          [{new Date(m.createdAt).toLocaleString()}] {m.senderName} ({m.senderRole}):
                        </span>{" "}
                        {m.text || (m.imageUrl ? "[Photo attached]" : "")}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            {(calls.length > 0 || groupCalls.length > 0 || includeStaffClientChat) ? (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)]">
                  Call Log &amp; Recordings ({calls.length + groupCalls.length})
                </h3>
                {calls.length === 0 && groupCalls.length === 0 ? (
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    No calls logged yet.
                  </p>
                ) : (
                  <ul className="mt-1.5 space-y-2 text-xs">
                    {calls.map((c) => (
                      <li
                        key={c.id}
                        className="rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong>{c.callerName} → {c.calleeName}</strong> ({c.callType}) •{" "}
                            {c.status} • {c.durationSec !== undefined ? `${c.durationSec}s` : "—"}
                          </span>
                          <span className="text-[var(--fg-muted)]">
                            {new Date(c.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {c.recordingUrl ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <audio controls src={c.recordingUrl} className="h-8 max-w-xs" />
                            <a
                              href={c.recordingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download
                              className="text-sky-500 underline"
                            >
                              Download Recording
                            </a>
                          </div>
                        ) : null}
                      </li>
                    ))}
                    {groupCalls.map((g) => (
                      <li
                        key={g.id}
                        className="rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong>Group: {g.title}</strong> ({g.callType}) • Host: {g.hostName} •{" "}
                            {g.status}
                          </span>
                          <span className="text-[var(--fg-muted)]">
                            {new Date(g.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </ModalDialog>
    </>
  );
}

