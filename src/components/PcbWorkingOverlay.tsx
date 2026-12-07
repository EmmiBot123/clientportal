"use client";

import React, { useEffect, useState } from "react";

const POST_SIGNIN_KEY = "tracesync_post_signin_anim";

export function triggerPostSignInAnimation() {
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(POST_SIGNIN_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }
}

export function PcbWorkingOverlay() {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let shouldShow = false;
    try {
      if (window.sessionStorage.getItem(POST_SIGNIN_KEY) === "1") {
        window.sessionStorage.removeItem(POST_SIGNIN_KEY);
        shouldShow = true;
      }
    } catch {
      shouldShow = false;
    }
    if (!shouldShow) return;

    const showTimer = window.setTimeout(() => setVisible(true), 0);
    const fadeTimer = window.setTimeout(() => setFadingOut(true), 1250);
    const hideTimer = window.setTimeout(() => setVisible(false), 1650);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Powering up TraceSync workspace"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F2F4F7]/95 backdrop-blur-md transition-all duration-400 ${
        fadingOut ? "pointer-events-none scale-[1.03] opacity-0" : "scale-100 opacity-100"
      }`}
    >
      <div className="cred-card flex w-[min(90vw,360px)] flex-col items-center p-7 text-center">
        <div className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]">
          <svg
            viewBox="0 0 320 180"
            className="h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            {/* Copper ground grid dots */}
            <defs>
              <pattern id="pcb-boot-dots" width="16" height="16" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1" fill="#CBD5E1" opacity="0.55" />
              </pattern>
            </defs>
            <rect width="320" height="180" fill="url(#pcb-boot-dots)" />

            {/* Base PCB traces */}
            <g stroke="#CBD5E1" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M160 90 H92 L64 62 H28" />
              <path d="M160 90 H92 L64 118 H28" />
              <path d="M160 90 H228 L256 62 H292" />
              <path d="M160 90 H228 L256 118 H292" />
              <path d="M160 90 V42 L138 22" />
              <path d="M160 90 V138 L182 158" />
            </g>

            {/* Active energized emerald signal traces */}
            <g stroke="#10B981" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M160 90 H92 L64 62 H28" className="pcb-boot-trace" />
              <path d="M160 90 H92 L64 118 H28" className="pcb-boot-trace pcb-boot-delay-1" />
              <path d="M160 90 H228 L256 62 H292" className="pcb-boot-trace pcb-boot-delay-2" />
              <path d="M160 90 H228 L256 118 H292" className="pcb-boot-trace pcb-boot-delay-1" />
              <path d="M160 90 V42 L138 22" className="pcb-boot-trace pcb-boot-delay-2" />
              <path d="M160 90 V138 L182 158" className="pcb-boot-trace" />
            </g>

            {/* Endpoint solder pads & blinking status LEDs */}
            <g>
              <circle cx="28" cy="62" r="5" fill="#0F172A" />
              <circle cx="28" cy="62" r="3" fill="#10B981" className="pcb-led-blink" />
              <circle cx="28" cy="118" r="5" fill="#0F172A" />
              <circle cx="28" cy="118" r="3" fill="#34D399" className="pcb-led-blink-delay" />
              <circle cx="292" cy="62" r="5" fill="#0F172A" />
              <circle cx="292" cy="62" r="3" fill="#10B981" className="pcb-led-blink-delay" />
              <circle cx="292" cy="118" r="5" fill="#0F172A" />
              <circle cx="292" cy="118" r="3" fill="#F59E0B" className="pcb-led-blink" />
              <circle cx="138" cy="22" r="4.5" fill="#0F172A" />
              <circle cx="138" cy="22" r="2.5" fill="#10B981" />
              <circle cx="182" cy="158" r="4.5" fill="#0F172A" />
              <circle cx="182" cy="158" r="2.5" fill="#10B981" />
            </g>

            {/* Central IC Microcontroller package */}
            <g>
              {/* IC pins */}
              <g fill="#94A3B8">
                <rect x="130" y="72" width="6" height="4" rx="1" />
                <rect x="130" y="82" width="6" height="4" rx="1" />
                <rect x="130" y="94" width="6" height="4" rx="1" />
                <rect x="130" y="104" width="6" height="4" rx="1" />
                <rect x="184" y="72" width="6" height="4" rx="1" />
                <rect x="184" y="82" width="6" height="4" rx="1" />
                <rect x="184" y="94" width="6" height="4" rx="1" />
                <rect x="184" y="104" width="6" height="4" rx="1" />
              </g>
              <rect
                x="136"
                y="66"
                width="48"
                height="48"
                rx="10"
                fill="#0F172A"
                stroke="#334155"
                strokeWidth="1.5"
              />
              {/* Inner TraceSync emblem inside MCU */}
              <path
                d="M148 80H162L168 86V100"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M150 100V91H158L162 95"
                stroke="#10B981"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="148" cy="80" r="2" fill="#ffffff" />
              <circle cx="168" cy="100" r="2" fill="#ffffff" />
              <circle cx="150" cy="100" r="2.2" fill="#10B981" />
              <circle cx="162" cy="95" r="2.2" fill="#10B981" />
            </g>
          </svg>
        </div>

        <span className="cred-kicker mt-4 text-emerald-700">TraceSync Booting</span>
        <h2 className="mt-1 text-base font-extrabold tracking-tight text-slate-900">
          Energizing your workspace
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Syncing boards, stages, and live channels...
        </p>

        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="pcb-boot-bar h-full rounded-full bg-emerald-600" />
        </div>
      </div>
    </div>
  );
}
