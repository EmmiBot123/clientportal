"use client";

import React, { useId, useState } from "react";
import { AlertCircle, Eye, EyeOff, KeyRound } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useAuth } from "@/context/AuthContext";

export function FirstLoginPasswordModal() {
  const { user, completeFirstLoginPasswordChange } = useAuth();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pwdId = useId();
  const confirmId = useId();

  const open = Boolean(user?.mustChangePassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      await completeFirstLoginPasswordChange(newPassword);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not update password."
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
      title="Set Your New Password"
      subtitle="Welcome to Aronlabz! Please replace your temporary password before continuing."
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

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {saving ? "Updating Password..." : "Save Password & Continue"}
        </button>
      </form>
    </ModalDialog>
  );
}

