import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/forgot-password";
import { AuthShell } from "../components/auth-shell";
import { apiRequest } from "../lib/api";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Forgot password | Workbench" },
    { name: "description", content: "Request a password reset for your Workbench account." },
  ];
}

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    setNotice("");
    setSubmitted(false);
    try {
      const response = await apiRequest("/auth/forgot-password", {
        method: "POST",
        retryOnUnauthorized: false,
        body: { email: email.trim() },
      });
      setSubmitted(true);
      setNotice(response.message ?? "If an account exists for that email, password reset instructions will be sent.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not submit your recovery request.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Forgot your password?"
      description="It happens. Enter the email address connected to your account."
      footerText="Remembered your password?"
      footerLinkText="Sign in"
      footerTo="/login"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-form-heading">
          <h2>Reset your password</h2>
          <p className="soft">We'll use this address for your password recovery request.</p>
        </div>

        <label className="auth-field">
          <span>Email address</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => { setEmail(event.target.value); setNotice(""); setSubmitted(false); }}
            required
          />
        </label>

        <button className="primary auth-submit" type="submit" disabled={sending}>
          {sending ? "Sending…" : "Send reset instructions"}
          <span aria-hidden="true">→</span>
        </button>

        {notice && <p className="auth-notice" role="status">{notice}</p>}

        {submitted && (
          <p className="auth-hint auth-center">
            Check your inbox, including spam or junk mail. The response does not reveal whether the email is registered.
          </p>
        )}

        <Link className="auth-inline-link" to="/login">← Back to sign in</Link>
      </form>
    </AuthShell>
  );
}
