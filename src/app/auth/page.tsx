"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { AppNavbar } from "@/components/AppNavbar";
import { DemoBanner } from "@/components/DemoBanner";
import { useAuth } from "@/context/AuthContext";
import { getDashboardRoute } from "@/lib/role-routing";

export default function AuthPage() {
  const router = useRouter();
  const {
    user,
    loading,
    isDemoMode,
    demoUsers,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    sendPasswordReset,
    switchDemoUser,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [invalidMap, setInvalidMap] = useState<Record<string, boolean>>({});

  const formRef = useRef<HTMLFormElement | null>(null);
  const nameId = useId();
  const nameErrId = useId();
  const emailId = useId();
  const emailErrId = useId();
  const phoneId = useId();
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
      if (mode === "signin") {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password, phone);
      }
      if (isDemoMode) {
        router.push(getDashboardRoute(user?.role));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppNavbar />
      <DemoBanner />

      <main
        className={`mx-auto flex w-full flex-1 flex-col gap-8 px-5 py-12 ${
          isDemoMode
            ? "max-w-4xl lg:flex-row lg:items-start"
            : "max-w-md justify-center"
        }`}
      >
        <section className="flex-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-6">
          <div className="flex gap-2 rounded-xl bg-[var(--card-muted)] p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => {
                setMode("signin");
                setErrorMsg(null);
                setInvalidMap({});
              }}
              className={`min-h-[44px] flex-1 rounded-lg text-sm font-semibold transition ${
                mode === "signin"
                  ? "bg-emerald-600 text-white"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setErrorMsg(null);
                setInvalidMap({});
              }}
              className={`min-h-[44px] flex-1 rounded-lg text-sm font-semibold transition ${
                mode === "signup"
                  ? "bg-emerald-600 text-white"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
            >
              Create Client Account
            </button>
          </div>

          <h1 className="mt-5 text-2xl font-bold">
            {mode === "signin" ? "Sign in to Aronlabz" : "Create your Aronlabz account"}
          </h1>
          <p className="mt-1 text-sm text-[var(--fg-muted)]">
            {mode === "signin"
              ? "Sign in once — your Client, Staff Engineer, or Admin dashboard opens automatically."
              : "Register as a client to submit PCB projects and collaborate with our engineers."}
          </p>

          {errorMsg ? (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-500"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {resetNotice ? (
            <div
              role="status"
              className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-600"
            >
              {resetNotice}
            </div>
          ) : null}

          <form ref={formRef} noValidate onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "signup" ? (
              <>
                <div className="space-y-1.5">
                  <label htmlFor={nameId} className="block text-sm font-semibold">
                    Full Name <span aria-hidden="true" className="text-red-500">*</span>
                  </label>
                  <input
                    id={nameId}
                    name="name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      e.target.classList.remove("user-invalid-fallback");
                      if (invalidMap.name) handleFieldBlur(e.target);
                    }}
                    onBlur={(e) => handleFieldBlur(e.target)}
                    aria-invalid={invalidMap.name ? "true" : "false"}
                    aria-describedby={invalidMap.name ? nameErrId : undefined}
                    className="aron-input"
                  />
                  <div id={nameErrId} className="aron-error-msg">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Please enter your full name.</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor={phoneId} className="block text-sm font-semibold">
                    Phone Number (Optional)
                  </label>
                  <input
                    id={phoneId}
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="aron-input"
                  />
                </div>
              </>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor={emailId} className="block text-sm font-semibold">
                Email Address <span aria-hidden="true" className="text-red-500">*</span>
              </label>
              <span className="block text-xs text-[var(--fg-muted)]">
                Format: name@company.com
              </span>
              <input
                id={emailId}
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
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
                <span>Enter a valid email address (e.g., you@company.com).</span>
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
              <span id={passwordHintId} className="block text-xs text-[var(--fg-muted)]">
                Minimum 8 characters.
              </span>
              <input
                id={passwordId}
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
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
              {mode === "signin" ? (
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
              ) : null}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {mode === "signin" ? (
                <LogIn className="h-4 w-4" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              {submitting
                ? "Please wait..."
                : mode === "signin"
                ? "Sign In"
                : "Create Account"}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[var(--fg-muted)]">
            <span className="h-px flex-1 bg-[var(--border-col)]" />
            <span>OR</span>
            <span className="h-px flex-1 bg-[var(--border-col)]" />
          </div>

          <button
            type="button"
            onClick={async () => {
              setErrorMsg(null);
              try {
                await signInWithGoogle();
                if (isDemoMode) {
                  router.push(getDashboardRoute(user?.role));
                }
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : "Google Sign-In failed.");
              }
            }}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-5 text-sm font-semibold transition hover:bg-[var(--card)]"
          >
            Continue with Google
          </button>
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
    </div>
  );
}

