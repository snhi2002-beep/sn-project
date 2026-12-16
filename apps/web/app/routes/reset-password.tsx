import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/reset-password";
import { AuthShell, PasswordToggle } from "../components/auth-shell";
import { apiRequest } from "../lib/api";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Reset password | Workbench" },
    { name: "description", content: "Choose a new password for your Workbench account." },
  ];
}

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!token) {
      setNoticeIsError(true);
      setNotice("This reset link is missing its token. Request a new reset link.");
      return;
    }
    if (password.length < 8) {
      setNoticeIsError(true);
      setNotice("Your new password must contain at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setNoticeIsError(true);
      setNotice("The passwords do not match. Please try again.");
      return;
    }

    setSubmitting(true);
    setNotice("");
    try {
      const response = await apiRequest("/auth/reset-password", {
        method: "POST",
        retryOnUnauthorized: false,
        body: { token, password },
      });
      setNotice(response.message ?? "Your password has been updated. Please sign in again.");
      setNoticeIsError(false);
      setCompleted(true);
    } catch (error) {
      setNoticeIsError(true);
      setNotice(error instanceof Error ? error.message : "Could not reset your password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Secure your account"
      title="Choose a new password."
      description="Create a password you haven't used on Workbench before."
      footerText="Need another reset link?"
      footerLinkText="Request one"
      footerTo="/forgot-password"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-form-heading">
          <h2>Set a new password</h2>
          <p className="soft">Use at least 8 characters and confirm it below.</p>
        </div>

        {!token && (
          <p className="auth-notice auth-notice-error" role="alert">
            No reset token was found in this URL. Request a new password reset link to continue.
          </p>
        )}

        <label className="auth-field">
          <span>New password</span>
          <div className="auth-password-wrap">
            <input
              type={passwordVisible ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => { setPassword(event.target.value); setNotice(""); }}
              minLength={8}
              maxLength={128}
              required
              disabled={completed}
            />
            <PasswordToggle visible={passwordVisible} onToggle={() => setPasswordVisible((visible) => !visible)} label="new password" />
          </div>
          <small className="auth-hint">Use at least 8 characters.</small>
        </label>

        <label className="auth-field">
          <span>Confirm new password</span>
          <div className="auth-password-wrap">
            <input
              type={confirmVisible ? "text" : "password"}
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Enter your new password again"
              value={confirmPassword}
              onChange={(event) => { setConfirmPassword(event.target.value); setNotice(""); }}
              minLength={8}
              required
              disabled={completed}
            />
            <PasswordToggle visible={confirmVisible} onToggle={() => setConfirmVisible((visible) => !visible)} label="confirm password" />
          </div>
        </label>

        {!completed ? (
          <button className="primary auth-submit" type="submit" disabled={!token || submitting}>
            {submitting ? "Updating…" : "Update password"}
            <span aria-hidden="true">→</span>
          </button>
        ) : (
          <Link className="primary auth-submit" to="/login">Continue to sign in →</Link>
        )}

        {notice && (
          <p className={noticeIsError ? "auth-notice auth-notice-error" : "auth-notice"} role="status">
            {notice}
          </p>
        )}

        <Link className="auth-inline-link" to="/login">← Back to sign in</Link>
      </form>
    </AuthShell>
  );
}
