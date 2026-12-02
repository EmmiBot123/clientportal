"use client";

import React from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { resetDemoDb } from "@/lib/demo-store";
import type { UserRole } from "@/types/pcb";

export function DemoBanner() {
  const { isDemoMode, user, switchDemoRoleQuick } = useAuth();
  if (!isDemoMode) return null;

  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
          <p>
            <strong>Interactive Demo Mode</strong> (Firebase keys not set in{" "}
            <code className="rounded bg-black/15 px-1 py-0.5 font-mono">.env.local</code>
            ) — changes sync across browser tabs in real time! Active:{" "}
            <strong className="capitalize">
              {user?.role} ({user?.name})
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 sm:hidden">
            {(["client", "staff", "admin"] as UserRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => switchDemoRoleQuick(role)}
                className={`rounded-md px-2 py-1 font-semibold capitalize ${
                  user?.role === role
                    ? "bg-emerald-600 text-white"
                    : "border border-[var(--border-col)] bg-[var(--card)]"
                }`}
              >
                {role}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => resetDemoDb()}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 font-medium hover:bg-[var(--card-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Demo Data
          </button>
        </div>
      </div>
    </div>
  );
}

