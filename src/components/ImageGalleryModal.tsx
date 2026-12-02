"use client";

import React, { useState } from "react";
import {
  Expand,
  Image as ImageIcon,
  MapPin,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { deleteProjectImage, updateImageAnnotations } from "@/lib/pcb-service";
import type { AppUser, ImageAnnotation, ProjectImage } from "@/types/pcb";

interface ImageGalleryModalProps {
  images: ProjectImage[];
  currentUser?: AppUser | null;
  emptyMessage?: string;
}

export function ImageGalleryModal({
  images,
  currentUser,
  emptyMessage = "No work-in-progress PCB images uploaded yet.",
}: ImageGalleryModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pinMode, setPinMode] = useState(false);
  const [draftPin, setDraftPin] = useState<{ xPct: number; yPct: number } | null>(null);
  const [pinNote, setPinNote] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  const selected = images.find((i) => i.id === selectedId) || null;

  const canDelete = (img: ProjectImage) =>
    Boolean(
      currentUser &&
        (currentUser.role === "admin" || img.uploadedByUid === currentUser.uid)
    );

  const handleDelete = async (img: ProjectImage) => {
    setDeletingId(img.id);
    try {
      await deleteProjectImage({ projectId: img.projectId, imageId: img.id });
      if (selected?.id === img.id) setSelectedId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(2, Math.min(98, ((e.clientY - rect.top) / rect.height) * 100));
    setDraftPin({ xPct: Number(xPct.toFixed(1)), yPct: Number(yPct.toFixed(1)) });
    setPinNote("");
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !draftPin || !pinNote.trim() || !currentUser) return;
    setSavingPin(true);
    try {
      const nextPin: ImageAnnotation = {
        id: `pin-${Date.now().toString(36)}`,
        xPct: draftPin.xPct,
        yPct: draftPin.yPct,
        note: pinNote.trim().slice(0, 300),
        authorName: currentUser.name,
        authorRole: currentUser.role,
        createdAt: Date.now(),
      };
      const updated = [...(selected.annotations || []), nextPin];
      await updateImageAnnotations({
        projectId: selected.projectId,
        imageId: selected.id,
        annotations: updated,
      });
      setDraftPin(null);
      setPinNote("");
      setPinMode(false);
    } finally {
      setSavingPin(false);
    }
  };

  const handleDeletePin = async (pinId: string) => {
    if (!selected) return;
    const updated = (selected.annotations || []).filter((p) => p.id !== pinId);
    await updateImageAnnotations({
      projectId: selected.projectId,
      imageId: selected.id,
      annotations: updated,
    });
  };

  if (images.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/40 px-4 py-8 text-center">
        <ImageIcon className="h-8 w-8 text-[var(--fg-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm text-[var(--fg-muted)]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {images.map((img) => {
          const pinCount = img.annotations?.length || 0;
          return (
            <article
              key={img.id}
              className="group overflow-hidden rounded-xl border border-[var(--border-col)] bg-[var(--card)] transition hover:border-[var(--brand)]"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedId(img.id);
                  setZoom(1);
                  setPinMode(false);
                  setDraftPin(null);
                }}
                className="relative block w-full overflow-hidden bg-slate-950 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]"
                aria-label={`Inspect and annotate: ${img.caption}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.caption}
                  className="aspect-[16/10] w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                />
                <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  <Expand className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom &amp; Pins{pinCount > 0 ? ` (${pinCount})` : ""}
                </span>
              </button>
              <div className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-500">
                    {img.stage}
                  </span>
                  <span className="text-[11px] text-[var(--fg-muted)]">
                    {new Date(img.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium">{img.caption}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--fg-muted)]">
                    Uploaded by {img.uploadedByName}
                  </p>
                  {canDelete(img) ? (
                    <button
                      type="button"
                      disabled={deletingId === img.id}
                      onClick={() => void handleDelete(img)}
                      aria-label={`Delete ${img.caption}`}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-red-500 hover:bg-red-500/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <ModalDialog
        open={Boolean(selected)}
        onClose={() => {
          setSelectedId(null);
          setDraftPin(null);
          setPinMode(false);
        }}
        title={selected?.caption || "PCB Preview"}
        subtitle={
          selected
            ? `${selected.stage} • Uploaded by ${selected.uploadedByName} on ${new Date(
                selected.createdAt
              ).toLocaleString()}`
            : undefined
        }
        maxWidthClass="w-full max-w-5xl"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/50 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  aria-label="Zoom out"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom Out
                </button>
                <span className="font-mono text-xs font-semibold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                  aria-label="Zoom in"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom In
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>

              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setPinMode((p) => !p);
                    setDraftPin(null);
                  }}
                  aria-pressed={pinMode}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    pinMode
                      ? "bg-amber-600 text-white"
                      : "border border-amber-500/40 bg-amber-500/15 text-amber-500"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {pinMode ? "Click on PCB Image to Pin..." : "Add Pin Annotation"}
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="aron-scroll max-h-[62dvh] overflow-auto rounded-xl border border-[var(--border-col)] bg-slate-950 p-2 lg:col-span-8">
                <div
                  onClick={handleImageClick}
                  style={{ width: `${zoom * 100}%` }}
                  className={`relative mx-auto select-none ${
                    pinMode ? "cursor-crosshair" : "cursor-default"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selected.url}
                    alt={selected.caption}
                    className="block h-auto w-full rounded-lg"
                  />

                  {(selected.annotations || []).map((pin, idx) => (
                    <span
                      key={pin.id}
                      style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
                      title={`${pin.authorName}: ${pin.note}`}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-amber-500 text-[11px] font-bold text-slate-950 shadow-lg"
                    >
                      {idx + 1}
                    </span>
                  ))}

                  {draftPin ? (
                    <span
                      style={{ left: `${draftPin.xPct}%`, top: `${draftPin.yPct}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 animate-pulse items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[11px] font-bold text-white shadow-lg"
                    >
                      +
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="space-y-3 lg:col-span-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  PCB Callout Pins ({selected.annotations?.length || 0})
                </h2>

                {draftPin ? (
                  <form
                    onSubmit={handleSavePin}
                    className="space-y-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3"
                  >
                    <p className="text-xs font-semibold text-emerald-500">
                      New Pin ({draftPin.xPct}%, {draftPin.yPct}%)
                    </p>
                    <textarea
                      required
                      maxLength={300}
                      value={pinNote}
                      onChange={(e) => setPinNote(e.target.value)}
                      placeholder="Describe trace, pad, or component change..."
                      className="aron-textarea !min-h-[76px] text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDraftPin(null)}
                        className="rounded-lg border border-[var(--border-col)] px-2.5 py-1 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingPin}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        {savingPin ? "Saving..." : "Save Pin"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {(selected.annotations || []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-col)] p-4 text-xs text-[var(--fg-muted)]">
                    No callout pins yet. Click &ldquo;Add Pin Annotation&rdquo; then click any pad or trace on the render.
                  </p>
                ) : (
                  <ul className="aron-scroll max-h-72 space-y-2 overflow-y-auto">
                    {(selected.annotations || []).map((pin, idx) => (
                      <li
                        key={pin.id}
                        className="rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-slate-950">
                              {idx + 1}
                            </span>
                            {pin.authorName} ({pin.authorRole})
                          </span>
                          {currentUser &&
                          (currentUser.role === "admin" ||
                            pin.authorName === currentUser.name) ? (
                            <button
                              type="button"
                              onClick={() => void handleDeletePin(pin.id)}
                              aria-label={`Remove pin ${idx + 1}`}
                              className="text-red-500 hover:underline"
                            >
                              Remove
                            </button>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[var(--fg-muted)]">{pin.note}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
