"use client";

import React, { useState } from "react";
import { ExternalLink, PackageCheck, Truck } from "lucide-react";
import { updateShippingInfo } from "@/lib/pcb-service";
import type { AppUser, PcbProject, ShippingInfo } from "@/types/pcb";

interface ShippingTrackerCardProps {
  project: PcbProject;
  currentUser: AppUser;
  editable?: boolean;
}

export function ShippingTrackerCard({
  project,
  currentUser,
  editable = false,
}: ShippingTrackerCardProps) {
  const existing = project.shippingInfo;
  const [courier, setCourier] = useState(existing?.courier || "");
  const [trackingNumber, setTrackingNumber] = useState(
    existing?.trackingNumber || ""
  );
  const [trackingUrl, setTrackingUrl] = useState(existing?.trackingUrl || "");
  const [status, setStatus] = useState<ShippingInfo["status"]>(
    existing?.status || "preparing"
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courier.trim() || !trackingNumber.trim()) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const payload: ShippingInfo = {
        courier: courier.trim(),
        trackingNumber: trackingNumber.trim(),
        status,
        updatedBy: currentUser.name,
        updatedAt: Date.now(),
      };
      if (trackingUrl.trim()) {
        payload.trackingUrl = trackingUrl.trim();
      }
      await updateShippingInfo({ project, shippingInfo: payload });
      setSavedMsg("Shipment tracking updated.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <Truck className="h-4 w-4 text-[var(--fg-muted)]" aria-hidden="true" />
          Shipping &amp; Delivery Tracking
        </h3>
        {existing ? (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
              existing.status === "delivered"
                ? "bg-emerald-500/15 text-emerald-600"
                : existing.status === "shipped"
                ? "bg-sky-500/15 text-sky-600"
                : "bg-amber-500/15 text-amber-600"
            }`}
          >
            {existing.status}
          </span>
        ) : null}
      </div>

      {existing ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5 text-xs">
          <div>
            <p className="font-semibold">
              {existing.courier} — <span className="font-mono">{existing.trackingNumber}</span>
            </p>
            <p className="mt-0.5 text-[var(--fg-muted)]">
              Updated by {existing.updatedBy} on{" "}
              {new Date(existing.updatedAt).toLocaleString()}
            </p>
          </div>
          {existing.trackingUrl ? (
            <a
              href={existing.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 font-semibold hover:border-emerald-500"
            >
              Track Package
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 text-xs text-[var(--fg-muted)]">
          No shipment tracking added yet. Tracking details appear once fabrication &amp; QC are ready for dispatch.
        </p>
      )}

      {editable ? (
        <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-3 border-t border-[var(--border-col)] pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              value={courier}
              onChange={(e) => setCourier(e.target.value)}
              placeholder="Courier (e.g. DHL, BlueDart)"
              className="aron-input text-xs"
            />
            <input
              type="text"
              required
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="Tracking Number"
              className="aron-input text-xs"
            />
            <select
              aria-label="Shipment status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ShippingInfo["status"])}
              className="aron-select text-xs"
            >
              <option value="preparing">Preparing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={trackingUrl}
              onChange={(e) => setTrackingUrl(e.target.value)}
              placeholder="Optional tracking URL (https://...)"
              className="aron-input flex-1 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving..." : "Save Tracking"}
            </button>
          </div>
          {savedMsg ? (
            <p className="text-xs font-medium text-emerald-600">{savedMsg}</p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
