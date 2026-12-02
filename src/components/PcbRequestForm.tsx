"use client";

import React, { useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileUp, Send } from "lucide-react";
import { createPcbRequest } from "@/lib/pcb-service";
import type { AppUser, PcbSpecs } from "@/types/pcb";

export interface PcbRequestTemplate {
  title: string;
  description: string;
  pcbSpecs: PcbSpecs;
}

interface PcbRequestFormProps {
  client: AppUser;
  initialTemplate?: PcbRequestTemplate | null;
  onSubmitted?: (projectId: string) => void;
}

export function PcbRequestForm({
  client,
  initialTemplate,
  onSubmitted,
}: PcbRequestFormProps) {
  const headingId = useId();
  const titleId = useId();
  const titleErrId = useId();
  const descId = useId();
  const descErrId = useId();
  const dimId = useId();
  const dimErrId = useId();
  const qtyId = useId();
  const qtyErrId = useId();
  const layersId = useId();
  const finishId = useId();
  const maskId = useId();
  const thicknessId = useId();
  const filesId = useId();

  const formRef = useRef<HTMLFormElement | null>(null);
  const [title, setTitle] = useState(initialTemplate?.title || "");
  const [description, setDescription] = useState(initialTemplate?.description || "");
  const [layers, setLayers] = useState(
    initialTemplate?.pcbSpecs.layers || "4 Layers (2oz Copper)"
  );
  const [dimensionsMm, setDimensionsMm] = useState(
    initialTemplate?.pcbSpecs.dimensionsMm || ""
  );
  const [thicknessMm, setThicknessMm] = useState(
    initialTemplate?.pcbSpecs.thicknessMm || "1.6 mm"
  );
  const [surfaceFinish, setSurfaceFinish] = useState(
    initialTemplate?.pcbSpecs.surfaceFinish || "ENIG (Gold)"
  );
  const [solderMask, setSolderMask] = useState(
    initialTemplate?.pcbSpecs.solderMask || "Aron Emerald Green"
  );
  const [quantity, setQuantity] = useState(
    initialTemplate ? String(initialTemplate.pcbSpecs.quantity) : "10"
  );
  const [urgency, setUrgency] = useState<"Standard" | "Express">(
    initialTemplate?.pcbSpecs.urgency || "Standard"
  );
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [invalidMap, setInvalidMap] = useState<Record<string, boolean>>({});

  const syncControlValidity = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => {
    const key = el.name;
    if (!key) return;
    setInvalidMap((prev) => ({
      ...prev,
      [key]: !el.validity.valid,
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);

    const form = formRef.current;
    if (!form) return;

    if (!form.checkValidity()) {
      const nextInvalid: Record<string, boolean> = {};
      let firstBad: HTMLElement | null = null;
      for (const el of Array.from(form.elements)) {
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement ||
          el instanceof HTMLSelectElement
        ) {
          if (!el.validity.valid) {
            nextInvalid[el.name] = true;
            el.classList.add("user-invalid-fallback");
            if (!firstBad) firstBad = el;
          }
        }
      }
      setInvalidMap(nextInvalid);
      firstBad?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const projectId = await createPcbRequest({
        client,
        title: title.trim(),
        description: description.trim(),
        pcbSpecs: {
          layers,
          dimensionsMm: dimensionsMm.trim(),
          thicknessMm,
          surfaceFinish,
          solderMask,
          quantity: Math.max(1, Number(quantity) || 1),
          urgency,
        },
        attachmentFiles: files,
      });

      setTitle("");
      setDescription("");
      setDimensionsMm("");
      setQuantity("10");
      setFiles([]);
      setInvalidMap({});
      form.reset();
      setStatusMessage(
        "PCB work request submitted! Admin has been notified to assign an engineer."
      );
      onSubmitted?.(projectId);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to submit PCB work request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      aria-labelledby={headingId}
      className="space-y-5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5 sm:p-6"
    >
      <div>
        <h2 id={headingId} className="text-xl font-bold">
          New Project
        </h2>
        <p className="mt-1 text-sm text-[var(--fg-muted)]">
          Provide board specifications and notes to start a new engineering project.
        </p>
      </div>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm font-medium text-emerald-500"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-500"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor={titleId} className="block text-sm font-semibold">
          Project Title <span aria-hidden="true" className="text-red-500">*</span>
        </label>
        <span className="block text-xs text-[var(--fg-muted)]">
          Example: Dual BMS Controller v1.2 or ESP32 Carrier Board
        </span>
        <input
          id={titleId}
          name="title"
          type="text"
          required
          minLength={4}
          maxLength={120}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            e.target.classList.remove("user-invalid-fallback");
            if (invalidMap.title) syncControlValidity(e.target);
          }}
          onBlur={(e) => syncControlValidity(e.target)}
          aria-invalid={invalidMap.title ? "true" : "false"}
          aria-describedby={invalidMap.title ? titleErrId : undefined}
          placeholder="e.g., 48V BLDC Motor Driver Rev C"
          className="aron-input"
        />
        <div id={titleErrId} className="aron-error-msg">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Please enter a project title (at least 4 characters).</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={descId} className="block text-sm font-semibold">
          Circuit &amp; Layout Requirements{" "}
          <span aria-hidden="true" className="text-red-500">*</span>
        </label>
        <span className="block text-xs text-[var(--fg-muted)]">
          Describe MCU/ICs, power rails, high-current traces, impedance needs, or enclosure constraints.
        </span>
        <textarea
          id={descId}
          name="description"
          required
          minLength={10}
          maxLength={2000}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            e.target.classList.remove("user-invalid-fallback");
            if (invalidMap.description) syncControlValidity(e.target);
          }}
          onBlur={(e) => syncControlValidity(e.target)}
          aria-invalid={invalidMap.description ? "true" : "false"}
          aria-describedby={invalidMap.description ? descErrId : undefined}
          placeholder="Include schematic scope, target voltage/current, connector pinouts, and delivery goals..."
          className="aron-textarea"
        />
        <div id={descErrId} className="aron-error-msg">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Please add at least 10 characters describing your PCB requirements.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={layersId} className="block text-sm font-semibold">
            Layer Stackup
          </label>
          <select
            id={layersId}
            name="layers"
            value={layers}
            onChange={(e) => setLayers(e.target.value)}
            className="aron-select"
          >
            <option>1 Layer (Single-Sided)</option>
            <option>2 Layers</option>
            <option>4 Layers (1oz Copper)</option>
            <option>4 Layers (2oz Copper)</option>
            <option>6 Layers (Impedance Controlled)</option>
            <option>8+ Layers (HDI / BGA)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={dimId} className="block text-sm font-semibold">
            Board Dimensions (mm){" "}
            <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id={dimId}
            name="dimensionsMm"
            type="text"
            required
            value={dimensionsMm}
            onChange={(e) => {
              setDimensionsMm(e.target.value);
              e.target.classList.remove("user-invalid-fallback");
              if (invalidMap.dimensionsMm) syncControlValidity(e.target);
            }}
            onBlur={(e) => syncControlValidity(e.target)}
            aria-invalid={invalidMap.dimensionsMm ? "true" : "false"}
            aria-describedby={invalidMap.dimensionsMm ? dimErrId : undefined}
            placeholder="e.g., 100 x 80 mm"
            className="aron-input"
          />
          <div id={dimErrId} className="aron-error-msg">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Enter approximate board dimensions (e.g., 85 x 55 mm).</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={finishId} className="block text-sm font-semibold">
            Surface Finish
          </label>
          <select
            id={finishId}
            name="surfaceFinish"
            value={surfaceFinish}
            onChange={(e) => setSurfaceFinish(e.target.value)}
            className="aron-select"
          >
            <option>ENIG (Gold)</option>
            <option>Lead-Free HASL</option>
            <option>Leaded HASL</option>
            <option>OSP</option>
            <option>Immersion Silver</option>
            <option>Hard Gold Edge Fingers</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={maskId} className="block text-sm font-semibold">
            Solder Mask Color
          </label>
          <select
            id={maskId}
            name="solderMask"
            value={solderMask}
            onChange={(e) => setSolderMask(e.target.value)}
            className="aron-select"
          >
            <option>Aron Emerald Green</option>
            <option>Matte Black</option>
            <option>Deep Blue</option>
            <option>Crimson Red</option>
            <option>Matte White</option>
            <option>Purple</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={thicknessId} className="block text-sm font-semibold">
            Board Thickness
          </label>
          <select
            id={thicknessId}
            name="thicknessMm"
            value={thicknessMm}
            onChange={(e) => setThicknessMm(e.target.value)}
            className="aron-select"
          >
            <option>0.8 mm</option>
            <option>1.0 mm</option>
            <option>1.2 mm</option>
            <option>1.6 mm</option>
            <option>2.0 mm</option>
            <option>2.4 mm</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={qtyId} className="block text-sm font-semibold">
            Prototype / Batch Quantity{" "}
            <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id={qtyId}
            name="quantity"
            type="text"
            inputMode="numeric"
            pattern="[1-9][0-9]*"
            required
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              e.target.classList.remove("user-invalid-fallback");
              if (invalidMap.quantity) syncControlValidity(e.target);
            }}
            onBlur={(e) => syncControlValidity(e.target)}
            aria-invalid={invalidMap.quantity ? "true" : "false"}
            aria-describedby={invalidMap.quantity ? qtyErrId : undefined}
            className="aron-input"
          />
          <div id={qtyErrId} className="aron-error-msg">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Enter a valid whole number quantity (1 or higher).</span>
          </div>
        </div>
      </div>

      <fieldset className="rounded-xl border border-[var(--border-col)] p-4">
        <legend className="px-2 text-sm font-semibold">Turnaround Priority</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="urgency"
              value="Standard"
              checked={urgency === "Standard"}
              onChange={() => setUrgency("Standard")}
              className="h-4 w-4"
            />
            <span>Standard (5–7 business days)</span>
          </label>
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm">
            <input
              type="radio"
              name="urgency"
              value="Express"
              checked={urgency === "Express"}
              onChange={() => setUrgency("Express")}
              className="h-4 w-4"
            />
            <span>Express Priority (48–72 hours)</span>
          </label>
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor={filesId} className="block text-sm font-semibold">
          Optional Files (Gerber ZIP, BOM CSV, Schematic PDF)
        </label>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5">
          <FileUp className="h-5 w-5 text-[var(--fg-muted)]" aria-hidden="true" />
          <input
            id={filesId}
            name="attachments"
            type="file"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files || []))}
            className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-emerald-700"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        {submitting ? "Creating Project..." : "Create Project"}
      </button>
    </form>
  );
}

