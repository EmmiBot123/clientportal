"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { Download, Eye, Layers, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { resolveAttachmentBlobUrl } from "@/lib/pcb-service";
import type { ProjectAttachment } from "@/types/pcb";

interface GerberViewerModalProps {
  file: ProjectAttachment | null;
  projectId?: string;
  onClose: () => void;
}

interface ParsedShape {
  kind: "line" | "circle" | "rect";
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  w: number;
  h?: number;
}

interface GerberLayer {
  name: string;
  color: string;
  kindLabel: string;
  visible: boolean;
  shapes: ParsedShape[];
  rawPreview: string;
}

function classifyLayer(filename: string): { color: string; kindLabel: string } {
  const low = filename.toLowerCase();
  if (low.endsWith(".gtl") || low.includes("top_copper") || low.includes("f_cu")) {
    return { color: "#ef4444", kindLabel: "Top Copper" };
  }
  if (low.endsWith(".gbl") || low.includes("bottom_copper") || low.includes("b_cu")) {
    return { color: "#3b82f6", kindLabel: "Bottom Copper" };
  }
  if (low.endsWith(".gts") || low.includes("f_mask") || low.includes("top_mask")) {
    return { color: "#10b981", kindLabel: "Top Mask" };
  }
  if (low.endsWith(".gbs") || low.includes("b_mask") || low.includes("bottom_mask")) {
    return { color: "#06b6d4", kindLabel: "Bottom Mask" };
  }
  if (low.endsWith(".gto") || low.includes("f_silks") || low.includes("top_silk")) {
    return { color: "#f8fafc", kindLabel: "Top Silkscreen" };
  }
  if (low.endsWith(".gbo") || low.includes("b_silks") || low.includes("bottom_silk")) {
    return { color: "#cbd5e1", kindLabel: "Bottom Silkscreen" };
  }
  if (
    low.endsWith(".gm1") ||
    low.endsWith(".gko") ||
    low.includes("edge_cuts") ||
    low.includes("outline")
  ) {
    return { color: "#eab308", kindLabel: "Board Outline" };
  }
  if (low.endsWith(".drl") || low.endsWith(".xln") || low.includes("drill")) {
    return { color: "#f97316", kindLabel: "Drill" };
  }
  return { color: "#a855f7", kindLabel: "Gerber Layer" };
}

function isGerberOrDrillFile(filename: string): boolean {
  const low = filename.toLowerCase();
  return (
    /\.(gbr|gtl|gbl|gts|gbs|gto|gbo|gtp|gbp|gm1|gm2|gko|drl|xln|ger)$/i.test(
      low
    ) ||
    low.includes("gerber") ||
    low.includes("drill")
  );
}

function parseGerberNumber(raw: string, intDigits: number, decDigits: number): number {
  const sign = raw.startsWith("-") ? -1 : 1;
  const digits = raw.replace(/^[+-]/, "");
  const padded = digits.padStart(intDigits + decDigits, "0");
  const intPart = padded.slice(0, padded.length - decDigits) || "0";
  const decPart = padded.slice(padded.length - decDigits) || "0";
  return sign * parseFloat(`${intPart}.${decPart}`);
}

function parseGerberOrDrill(filename: string, text: string): ParsedShape[] {
  const low = filename.toLowerCase();
  if (low.endsWith(".drl") || low.endsWith(".xln") || text.includes("M48")) {
    return parseExcellonDrill(text);
  }
  return parseRs274x(text);
}

function parseExcellonDrill(text: string): ParsedShape[] {
  const shapes: ParsedShape[] = [];
  let unitScale = 25.4;
  if (text.includes("METRIC")) unitScale = 1;
  const tools = new Map<string, number>();
  let currentDia = 0.8;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(";")) continue;
    if (line.includes("METRIC")) {
      unitScale = 1;
      continue;
    }
    if (line.includes("INCH")) {
      unitScale = 25.4;
      continue;
    }
    const toolDef = line.match(/^(T\d+)C([\d.]+)/);
    if (toolDef) {
      tools.set(toolDef[1], parseFloat(toolDef[2]) * unitScale);
      continue;
    }
    const toolSel = line.match(/^(T\d+)$/);
    if (toolSel && tools.has(toolSel[1])) {
      currentDia = tools.get(toolSel[1])!;
      continue;
    }
    const xy = line.match(/X([+-]?[\d.]+)Y([+-]?[\d.]+)/);
    if (xy) {
      const parseCoord = (s: string) =>
        s.includes(".")
          ? parseFloat(s) * unitScale
          : parseGerberNumber(s, 2, 4) * unitScale;
      shapes.push({
        kind: "circle",
        x1: parseCoord(xy[1]),
        y1: parseCoord(xy[2]),
        w: currentDia,
      });
    }
  }
  return shapes;
}

function parseRs274x(text: string): ParsedShape[] {
  const shapes: ParsedShape[] = [];
  let intDigits = 2;
  let decDigits = 4;
  let unitScale = 1;

  const fsMatch = text.match(/%FS[LT][AI]X(\d)(\d)Y(\d)(\d)\*%/);
  if (fsMatch) {
    intDigits = parseInt(fsMatch[1], 10);
    decDigits = parseInt(fsMatch[2], 10);
  }
  if (text.includes("%MOIN*%")) unitScale = 25.4;
  if (text.includes("%MOMM*%")) unitScale = 1;

  const apertures = new Map<string, { type: string; w: number; h: number }>();
  const addRegex = /%ADD(\d+)([CRO]),([^%*]+)\*%/g;
  let m: RegExpExecArray | null;
  while ((m = addRegex.exec(text)) !== null) {
    const code = `D${m[1]}`;
    const type = m[2];
    const parts = m[3].split("X").map((n) => parseFloat(n) * unitScale);
    apertures.set(code, {
      type,
      w: parts[0] || 0.2,
      h: parts[1] || parts[0] || 0.2,
    });
  }

  let curX = 0;
  let curY = 0;
  let curAperture = { type: "C", w: 0.2, h: 0.2 };

  const commands = text.split("*");
  for (const rawCmd of commands) {
    const cmd = rawCmd.replace(/\s+/g, "");
    if (!cmd || cmd.startsWith("%") || cmd.startsWith("G04")) continue;

    const dOnly = cmd.match(/^(D\d+)$/);
    if (dOnly && apertures.has(dOnly[1])) {
      curAperture = apertures.get(dOnly[1])!;
      continue;
    }

    const dSwitch = cmd.match(/G54(D\d+)/);
    if (dSwitch && apertures.has(dSwitch[1])) {
      curAperture = apertures.get(dSwitch[1])!;
      continue;
    }

    const xMatch = cmd.match(/X([+-]?\d+)/);
    const yMatch = cmd.match(/Y([+-]?\d+)/);
    const dMatch = cmd.match(/(D0[123])$/);

    const nextX = xMatch
      ? parseGerberNumber(xMatch[1], intDigits, decDigits) * unitScale
      : curX;
    const nextY = yMatch
      ? parseGerberNumber(yMatch[1], intDigits, decDigits) * unitScale
      : curY;
    const op = dMatch ? dMatch[1] : null;

    if (op === "D01") {
      shapes.push({
        kind: "line",
        x1: curX,
        y1: curY,
        x2: nextX,
        y2: nextY,
        w: Math.max(0.08, curAperture.w),
      });
    } else if (op === "D03") {
      if (curAperture.type === "R") {
        shapes.push({
          kind: "rect",
          x1: nextX,
          y1: nextY,
          w: curAperture.w,
          h: curAperture.h,
        });
      } else {
        shapes.push({
          kind: "circle",
          x1: nextX,
          y1: nextY,
          w: Math.max(0.1, curAperture.w),
        });
      }
    }

    curX = nextX;
    curY = nextY;
  }

  return shapes;
}

export function GerberViewerModal({
  file,
  projectId,
  onClose,
}: GerberViewerModalProps) {
  const [layers, setLayers] = useState<GerberLayer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [selectedRawLayer, setSelectedRawLayer] = useState<string | null>(null);
  const lastMouseRef = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!file || !file.url || file.url === "#") {
      return;
    }

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    const load = async () => {
      setLoading(true);
      setError(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setSelectedRawLayer(null);
      try {
        const resolved = await resolveAttachmentBlobUrl(projectId, file.url);
        if (resolved.revoke) {
          objectUrlToRevoke = resolved.url;
        }
        if (cancelled) {
          if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
          return;
        }
        setResolvedUrl(resolved.url);
        const res = await fetch(resolved.url);
        const buf = await res.arrayBuffer();
        const loadedLayers: GerberLayer[] = [];

        if (file.name.toLowerCase().endsWith(".zip")) {
          const zip = await JSZip.loadAsync(buf);
          const entries = Object.values(zip.files).filter((f) => !f.dir);
          for (const entry of entries) {
            const text = await entry.async("string");
            if (isGerberOrDrillFile(entry.name)) {
              const { color, kindLabel } = classifyLayer(entry.name);
              const shapes = parseGerberOrDrill(entry.name, text);
              loadedLayers.push({
                name: entry.name,
                color,
                kindLabel,
                visible: true,
                shapes,
                rawPreview: text.slice(0, 3000),
              });
            } else {
              loadedLayers.push({
                name: entry.name,
                color: "#94a3b8",
                kindLabel: "Text / BOM",
                visible: false,
                shapes: [],
                rawPreview: text.slice(0, 3000),
              });
            }
          }
        } else {
          const text = new TextDecoder().decode(buf);
          const { color, kindLabel } = classifyLayer(file.name);
          const shapes = isGerberOrDrillFile(file.name)
            ? parseGerberOrDrill(file.name, text)
            : [];
          loadedLayers.push({
            name: file.name,
            color,
            kindLabel: shapes.length > 0 ? kindLabel : "Document",
            visible: shapes.length > 0,
            shapes,
            rawPreview: text.slice(0, 4000),
          });
        }

        if (!cancelled) {
          setLayers(loadedLayers);
          if (loadedLayers.length === 0) {
            setError("No readable Gerber or text files were found in this attachment.");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? `Could not open attachment: ${err.message}`
              : "Failed to load Gerber file."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [file, projectId]);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const layer of layers) {
      if (!layer.visible) continue;
      for (const s of layer.shapes) {
        minX = Math.min(minX, s.x1 - s.w);
        minY = Math.min(minY, s.y1 - (s.h ?? s.w));
        maxX = Math.max(maxX, s.x1 + s.w);
        maxY = Math.max(maxY, s.y1 + (s.h ?? s.w));
        if (s.x2 !== undefined && s.y2 !== undefined) {
          minX = Math.min(minX, s.x2 - s.w);
          minY = Math.min(minY, s.y2 - s.w);
          maxX = Math.max(maxX, s.x2 + s.w);
          maxY = Math.max(maxY, s.y2 + s.w);
        }
      }
    }
    if (!Number.isFinite(minX)) return null;
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  }, [layers]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, w, h);

    if (!bounds) return;

    const pad = 28;
    const baseScale = Math.min(
      (w - pad * 2) / bounds.width,
      (h - pad * 2) / bounds.height
    );
    const scale = baseScale * zoom;
    const cx = bounds.minX + bounds.width / 2;
    const cy = bounds.minY + bounds.height / 2;

    ctx.save();
    ctx.translate(w / 2 + pan.x, h / 2 + pan.y);
    ctx.scale(scale, -scale);
    ctx.translate(-cx, -cy);

    for (const layer of layers) {
      if (!layer.visible || layer.shapes.length === 0) continue;
      ctx.strokeStyle = layer.color;
      ctx.fillStyle = layer.color;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = 0.85;

      for (const s of layer.shapes) {
        if (s.kind === "line" && s.x2 !== undefined && s.y2 !== undefined) {
          ctx.lineWidth = Math.max(s.w, 0.4 / scale);
          ctx.beginPath();
          ctx.moveTo(s.x1, s.y1);
          ctx.lineTo(s.x2, s.y2);
          ctx.stroke();
        } else if (s.kind === "circle") {
          ctx.beginPath();
          ctx.arc(s.x1, s.y1, Math.max(s.w / 2, 0.4 / scale), 0, Math.PI * 2);
          ctx.fill();
        } else if (s.kind === "rect") {
          const rw = Math.max(s.w, 0.5 / scale);
          const rh = Math.max(s.h ?? s.w, 0.5 / scale);
          ctx.fillRect(s.x1 - rw / 2, s.y1 - rh / 2, rw, rh);
        }
      }
    }

    ctx.restore();
  }, [layers, bounds, zoom, pan]);

  const rawLayerObj = layers.find((l) => l.name === selectedRawLayer) || null;

  return (
    <ModalDialog
      open={Boolean(file)}
      onClose={onClose}
      title={file ? `Gerber & File Viewer — ${file.name}` : "Gerber Viewer"}
      subtitle="Inspect PCB Gerber layers, drill hits, or attached documents in browser."
      maxWidthClass="w-full max-w-5xl"
    >
      {loading ? (
        <div className="py-12 text-center text-sm text-[var(--fg-muted)]">
          Loading and parsing Gerber layers...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-400">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="space-y-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-3 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--fg-muted)]">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Layers ({layers.length})
              </span>
              {file && resolvedUrl ? (
                <a
                  href={resolvedUrl}
                  download={file.name}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500 hover:underline"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  ZIP
                </a>
              ) : null}
            </div>

            <ul className="max-h-[380px] space-y-1.5 overflow-y-auto pr-1 text-xs">
              {layers.map((layer) => (
                <li
                  key={layer.name}
                  className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={layer.visible}
                        disabled={layer.shapes.length === 0}
                        onChange={() =>
                          setLayers((prev) =>
                            prev.map((l) =>
                              l.name === layer.name
                                ? { ...l, visible: !l.visible }
                                : l
                            )
                          )
                        }
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: layer.color }}
                      />
                      <span className="truncate font-medium">{layer.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRawLayer((cur) =>
                          cur === layer.name ? null : layer.name
                        )
                      }
                      title="Inspect raw file text"
                      className="rounded p-1 text-[var(--fg-muted)] hover:bg-[var(--card-muted)]"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-[var(--fg-muted)]">
                    {layer.kindLabel} • {layer.shapes.length} primitives
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 px-3 py-2 text-xs">
              <span className="text-[var(--fg-muted)]">
                Drag to pan • Use buttons to zoom
                {bounds
                  ? ` • Board span: ${bounds.width.toFixed(1)} × ${bounds.height.toFixed(1)} mm`
                  : ""}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(20, z * 1.3))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 py-1 font-semibold hover:bg-[var(--card-muted)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom +
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.25, z / 1.3))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 py-1 font-semibold hover:bg-[var(--card-muted)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Zoom -
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 py-1 font-semibold hover:bg-[var(--card-muted)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            {rawLayerObj ? (
              <pre className="max-h-[420px] overflow-auto rounded-xl border border-[var(--border-col)] bg-slate-950 p-3 font-mono text-[11px] text-emerald-300">
                {rawLayerObj.rawPreview}
              </pre>
            ) : bounds ? (
              <canvas
                ref={canvasRef}
                width={900}
                height={520}
                onMouseDown={(e) => {
                  setDragging(true);
                  lastMouseRef.current = { x: e.clientX, y: e.clientY };
                }}
                onMouseMove={(e) => {
                  if (!dragging || !lastMouseRef.current) return;
                  const dx = e.clientX - lastMouseRef.current.x;
                  const dy = e.clientY - lastMouseRef.current.y;
                  lastMouseRef.current = { x: e.clientX, y: e.clientY };
                  setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
                }}
                onMouseUp={() => setDragging(false)}
                onMouseLeave={() => setDragging(false)}
                className="h-[420px] w-full cursor-grab rounded-xl border border-[var(--border-col)] bg-[#090d16] active:cursor-grabbing"
              />
            ) : (
              <div className="flex h-[320px] items-center justify-center rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/20 p-6 text-center text-xs text-[var(--fg-muted)]">
                No vector Gerber primitives found in visible layers. Click the eye icon on any file on the left to inspect its raw text/BOM contents.
              </div>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
