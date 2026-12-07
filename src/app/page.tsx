"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircuitBoard, Download, LogIn } from "lucide-react";
import { AppNavbar } from "@/components/AppNavbar";
import { CallModal } from "@/components/CallModal";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { APK_DOWNLOAD_URL } from "@/lib/app-links";
import { getDashboardLabel, getDashboardRoute } from "@/lib/role-routing";
import { PCB_STAGES } from "@/types/pcb";

export default function HomePage() {
  const router = useRouter();
  const { user, loading, isDemoMode } = useAuth();

  useEffect(() => {
    if (!isDemoMode && !loading && user) {
      router.replace(getDashboardRoute(user.role));
    }
  }, [isDemoMode, loading, user, router]);

  if (!isDemoMode && (loading || user)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F4F7]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppNavbar />
      <DemoBanner />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-5 py-16">
        <section className="space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
              TraceSync Engineering Portal
            </p>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              PCB design, fabrication tracking, and engineering reviews.
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--fg-muted)] sm:text-base">
              Submit board specifications, follow fabrication stages, review layout renders,
              and join direct voice, video, or screen-share calls from one workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {user ? (
              <Link
                href={getDashboardRoute(user.role)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white transition hover:bg-emerald-700"
              >
                <CircuitBoard className="h-4 w-4" aria-hidden="true" />
                {getDashboardLabel(user.role)}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href="/auth"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white transition hover:bg-emerald-700"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign In
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
            <a
              href={APK_DOWNLOAD_URL}
              download="TraceSync.apk"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-4 text-sm font-medium text-[var(--fg)] transition hover:bg-[var(--card-muted)]"
            >
              <Download className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              Download Android App (.apk)
            </a>
            <span className="text-xs text-[var(--fg-muted)]">
              Automatically opens your Client, Staff, or Admin dashboard.
            </span>
          </div>
        </section>

        <section className="mt-14 border-t border-[var(--border-col)] pt-8">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <h2 className="text-sm font-semibold">1. Submit Specs</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                Provide layer stackup, dimensions, finish, quantity, and Gerber or BOM files.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold">2. Track Stages</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                Follow progress across {PCB_STAGES.length} stages with board photos, pin notes, and chat.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold">3. Review &amp; Call</h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                Approve layouts or start a 1-on-1 or group screen-share call with your team.
              </p>
            </div>
          </div>
        </section>
      </main>

      <CallModal
        currentUser={user}
        outgoingTarget={null}
        onClearOutgoing={() => {}}
      />
    </div>
  );
}
