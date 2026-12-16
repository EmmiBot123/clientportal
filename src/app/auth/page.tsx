"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertCircle, Download, Eye, EyeOff, LockKeyhole, LogIn, ShieldCheck, X } from "lucide-react";
import { AppNavbar } from "@/components/AppNavbar";
import { DemoBanner } from "@/components/DemoBanner";
import { triggerPostSignInAnimation } from "@/components/PcbWorkingOverlay";
import { useAuth } from "@/context/AuthContext";
import { APK_DOWNLOAD_URL } from "@/lib/app-links";
import { getDashboardRoute } from "@/lib/role-routing";

export default function AuthPage() {
  const router = useRouter();
  const {
    user,
    loading,
    isDemoMode,
    demoUsers,
    signInWithEmail,
    sendPasswordReset,
    switchDemoUser,
  } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [invalidMap, setInvalidMap] = useState<Record<string, boolean>>({});

  const formRef = useRef<HTMLFormElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const emailId = useId();
  const emailErrId = useId();
  const passwordId = useId();
  const passwordErrId = useId();
  const passwordHintId = useId();
  const toggleWarnId = useId();

  useEffect(() => {
    if (!isDemoMode && !loading && user && !user.mustChangePassword) {
      router.replace(getDashboardRoute(user.role));
    }
  }, [isDemoMode, loading, user, router]);

  const handleFieldBlur = (el: HTMLInputElement) => {
    setInvalidMap((prev) => ({ ...prev, [el.name]: !el.validity.valid }));
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err || "");
    const lower = raw.toLowerCase();
    if (
      lower.includes("invalid-credential") ||
      lower.includes("wrong-password") ||
      lower.includes("user-not-found") ||
      lower.includes("invalid-login-credentials")
    ) {
      return "The email/username or password you entered doesn't match our records. Please double-check and try again.";
    }
    if (lower.includes("invalid-email")) {
      return "Please enter a valid email address or your assigned username.";
    }
    if (lower.includes("too-many-requests")) {
      return "Too many unsuccessful sign-in attempts. Please wait a moment or reset your password.";
    }
    if (lower.includes("network-request-failed")) {
      return "Network error while signing in. Check your internet connection and try again.";
    }
    return raw || "Authentication failed. Please check your credentials and try again.";
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    const form = formRef.current;
    if (!form) return;

    if (!form.checkValidity()) {
      const nextInvalid: Record<string, boolean> = {};
      let firstBad: HTMLElement | null = null;
      for (const el of Array.from(form.elements)) {
        if (el instanceof HTMLInputElement && !el.validity.valid) {
          nextInvalid[el.name] = true;
          el.classList.add("user-invalid-fallback");
          if (!firstBad) firstBad = el;
        }
      }
      setInvalidMap(nextInvalid);
      firstBad?.focus();
      return;
    }

    setSubmitting(true);
    try {
      triggerPostSignInAnimation();
      await signInWithEmail(email, password);
      if (isDemoMode) {
        router.push(getDashboardRoute(user?.role));
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none fixed inset-0 -z-10 h-full w-full opacity-75"
      >
        <g fill="none" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 140 H260 L340 220 H560" />
          <path d="M0 200 H210 L270 260 V420" />
          <path d="M1200 180 H920 L840 260 H650" />
          <path d="M1200 620 H940 L860 540 H640" />
          <path d="M0 650 H280 L360 570 H540" />
        </g>
        <g fill="none" stroke="rgba(16, 185, 129, 0.35)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 140 H260 L340 220 H560" className="pcb-trace-pulse" />
          <path d="M1200 180 H920 L840 260 H650" className="pcb-trace-pulse-slow" />
          <path d="M1200 620 H940 L860 540 H640" className="pcb-trace-pulse" />
          <path d="M0 650 H280 L360 570 H540" className="pcb-trace-pulse-slow" />
        </g>
        <g fill="#E2E8F0">
          <circle cx="560" cy="220" r="4" />
          <circle cx="270" cy="420" r="4" />
          <circle cx="650" cy="260" r="4" />
          <circle cx="640" cy="540" r="4" />
          <circle cx="540" cy="570" r="4" />
        </g>
      </svg>
      <AppNavbar />
      <DemoBanner />

      <main
        className={`mx-auto flex w-full flex-1 flex-col gap-8 px-5 py-12 ${
          isDemoMode
            ? "max-w-4xl lg:flex-row lg:items-start"
            : "max-w-md justify-center"
        }`}
      >
        <section className="cred-card flex-1 p-7 sm:p-8">
          <Image
            src="/aronlabz-logo-dark.svg"
            alt="AronLabz"
            width={130}
            height={42}
            className="mb-3 h-8 w-auto"
            priority
          />
          <span className="cred-kicker text-emerald-700">TraceSync • PCB Engineering</span>
          <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">
            Welcome back.
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            Sign in to open your Client, Staff, or Admin workspace.
          </p>

          {resetNotice ? (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-600"
            >
              {resetNotice}
            </div>
          ) : null}

          <form ref={formRef} noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor={emailId} className="block text-sm font-semibold">
                Email or Username <span aria-hidden="true" className="text-red-500">*</span>
              </label>
              <input
                id={emailId}
                name="email"
                type="text"
                required
                minLength={3}
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="name@company.com or username"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  e.target.classList.remove("user-invalid-fallback");
                  if (invalidMap.email) handleFieldBlur(e.target);
                }}
                onBlur={(e) => handleFieldBlur(e.target)}
                aria-invalid={invalidMap.email ? "true" : "false"}
                aria-describedby={invalidMap.email ? emailErrId : undefined}
                className="aron-input"
              />
              <div id={emailErrId} className="aron-error-msg">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Enter your email address or username (3+ chars).</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={passwordId} className="block text-sm font-semibold">
                  Password <span aria-hidden="true" className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-describedby={toggleWarnId}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--fg)]"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{showPassword ? "Hide" : "Show"}</span>
                </button>
                <span id={toggleWarnId} className="visually-hidden">
                  Warning: this will display your password on the screen.
                </span>
              </div>
              <input
                ref={passwordInputRef}
                id={passwordId}
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete="current-password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  e.target.classList.remove("user-invalid-fallback");
                  if (invalidMap.password) handleFieldBlur(e.target);
                }}
                onBlur={(e) => handleFieldBlur(e.target)}
                aria-invalid={invalidMap.password ? "true" : "false"}
                aria-describedby={
                  invalidMap.password
                    ? `${passwordHintId} ${passwordErrId}`
                    : passwordHintId
                }
                className="aron-input"
              />
              <div id={passwordErrId} className="aron-error-msg">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Password must be at least 8 characters long.</span>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    setErrorMsg(null);
                    setResetNotice(null);
                    if (!email.trim()) {
                      setErrorMsg("Enter your email address first, then click Forgot password.");
                      return;
                    }
                    try {
                      await sendPasswordReset(email);
                      setResetNotice(
                        `Password reset email sent to ${email.trim()}. Check your inbox (and spam folder).`
                      );
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error ? err.message : "Could not send password reset email."
                      );
                    }
                  }}
                  className="text-xs font-medium text-emerald-600 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="cred-btn-primary w-full"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submitting ? "Please wait..." : "Sign In"}
            </button>
          </form>

          <a
            href={APK_DOWNLOAD_URL}
            download="TraceSync.apk"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download Android App (.apk)
          </a>
        </section>

        {isDemoMode ? (
          <section className="w-full space-y-4 lg:w-80">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <ShieldCheck className="h-5 w-5 text-amber-500" aria-hidden="true" />
                Quick Demo Accounts
              </h2>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                Click any persona below to test its portal immediately:
              </p>
              <div className="mt-4 space-y-2">
                {demoUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => {
                      triggerPostSignInAnimation();
                      switchDemoUser(u.uid);
                      router.push(getDashboardRoute(u.role));
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-start transition ${
                      user?.uid === u.uid
                        ? "border-emerald-500 bg-emerald-500/15"
                        : "border-[var(--border-col)] bg-[var(--card)] hover:border-[var(--brand)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{u.name}</p>
                      <p className="truncate text-xs text-[var(--fg-muted)]">
                        {u.specialty || u.email}
                      </p>
                    </div>
                    <span className="ml-2 rounded-md bg-emerald-600/20 px-2 py-0.5 text-[11px] font-bold uppercase text-emerald-500">
                      {u.role}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      {errorMsg ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-error-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          onClick={() => setErrorMsg(null)}
        >
          <div
            className="cred-card cred-pop-in relative w-full max-w-sm p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close alert"
              onClick={() => setErrorMsg(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 border border-red-100 text-red-600">
              <LockKeyhole className="h-6 w-6" aria-hidden="true" />
            </div>

            <span className="cred-kicker mt-4 block text-red-600">Sign-In Issue</span>
            <h2
              id="auth-error-title"
              className="mt-1 text-lg font-extrabold tracking-tight text-slate-900"
            >
              Incorrect Credentials
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {errorMsg}
            </p>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  passwordInputRef.current?.focus();
                  passwordInputRef.current?.select();
                }}
                className="cred-btn-primary flex-1"
              >
                Try Again
              </button>
              {email.includes("@") ? (
                <button
                  type="button"
                  onClick={async () => {
                    const target = email.trim();
                    setErrorMsg(null);
                    try {
                      await sendPasswordReset(target);
                      setResetNotice(
                        `Password reset email sent to ${target}. Check your inbox (and spam folder).`
                      );
                    } catch (err) {
                      setErrorMsg(formatAuthError(err));
                    }
                  }}
                  className="cred-btn-secondary flex-1"
                >
                  Reset Password
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

