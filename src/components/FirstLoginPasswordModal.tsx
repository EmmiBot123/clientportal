"use client";

import React, { useId, useState } from "react";
import { AlertCircle, Calendar, Eye, EyeOff, KeyRound } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useAuth } from "@/context/AuthContext";

export function FirstLoginPasswordModal() {
  const { user, completeFirstLoginPasswordChange } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pwdId = useId();
  const confirmId = useId();
  const dobId = useId();

  const needsPasswordChange = Boolean(user?.mustChangePassword);
  const requiresDob = user?.role === "staff" && !user?.dateOfBirth;
  const open = needsPasswordChange || requiresDob;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (needsPasswordChange) {
      if (newPassword.length < 8) {
        setErrorMsg("New password must be at least 8 characters long.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg("Passwords do not match.");
        return;
      }
    }
    if (requiresDob) {
      const todayIso = new Date().toISOString().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
        setErrorMsg("Please enter a valid date of birth.");
        return;
      }
      if (dateOfBirth > todayIso || dateOfBirth < "1900-01-01") {
        setErrorMsg("Please enter a valid past date of birth.");
        return;
      }
    }

    setSaving(true);
    try {
      await completeFirstLoginPasswordChange(
        needsPasswordChange ? newPassword : null,
        requiresDob ? dateOfBirth : undefined
      );
      setNewPassword("");
      setConfirmPassword("");
      setDateOfBirth("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save your details."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {}}
      closeOnBackdrop={false}
      title={requiresDob ? "Complete Your Staff Onboarding" : "Set Your New Password"}
      subtitle={
        requiresDob && needsPasswordChange
          ? "Welcome to TraceSync! Please replace your temporary password and enter your date of birth before continuing."
          : requiresDob
          ? "Welcome to TraceSync! Please enter your date of birth before continuing."
          : "Welcome to TraceSync! Please replace your temporary password before continuing."
      }
      maxWidthClass="w-full max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-500"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {needsPasswordChange ? (
          <>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor={pwdId} className="text-xs font-semibold">
                  New Password (min 8 characters)
                </label>
                <button
                  type="button"
                  onClick={() => setShowPwd((p) => !p)}
                  aria-pressed={showPwd}
                  className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  {showPwd ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {showPwd ? "Hide" : "Show"}
                </button>
              </div>
              <input
                id={pwdId}
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="aron-input"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={confirmId} className="block text-xs font-semibold">
                Confirm New Password
              </label>
              <input
                id={confirmId}
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="aron-input"
              />
            </div>
          </>
        ) : null}

        {requiresDob ? (
          <div className="space-y-1.5">
            <label
              htmlFor={dobId}
              className="flex items-center gap-1.5 text-xs font-semibold"
            >
              <Calendar className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              Date of Birth
            </label>
            <input
              id={dobId}
              type="date"
              required
              min="1900-01-01"
              onFocus={(e) => {
                e.currentTarget.max = new Date().toISOString().slice(0, 10);
              }}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="aron-input"
            />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {saving ? "Saving..." : requiresDob ? "Save & Continue" : "Save Password & Continue"}
        </button>
      </form>
    </ModalDialog>
  );
}

