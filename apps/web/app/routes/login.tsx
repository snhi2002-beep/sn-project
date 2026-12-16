import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/login";
import { AuthShell, PasswordToggle } from "../components/auth-shell";
import { useAuth } from "../lib/auth-context";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Sign in | Workbench" },
    { name: "description", content: "Sign in to your Workbench account." },
  ];
}

export default function Login() {
  const { signIn, user, isLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && user) navigate("/", { replace: true });
  }, [isLoading, user, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setNotice("");
    try {
      await signIn(email.trim(), password);
      navigate("/", { replace: true });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Sign in failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to Workbench."
      description="Pick up where your work and conversations left off."
      footerText="New to Workbench?"
      footerLinkText="Create an account"
      footerTo="/register"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-form-heading">
          <h2>Welcome back</h2>
          <p className="soft">Enter your account details to continue.</p>
        </div>

        <label className="auth-field">
          <span>Email address</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => { setEmail(event.target.value); setNotice(""); }}
            required
          />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <div className="auth-password-wrap">
            <input
              type={passwordVisible ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => { setPassword(event.target.value); setNotice(""); }}
              required
            />
            <PasswordToggle
              visible={passwordVisible}
              onToggle={() => setPasswordVisible((visible) => !visible)}
              label="password"
            />
          </div>
        </label>

        <div className="auth-options">
          <label className="auth-checkbox">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />
            <span>Remember me</span>
          </label>
          <Link className="auth-forgot-link" to="/forgot-password">Forgot password?</Link>
        </div>

        <button className="primary auth-submit" type="submit" disabled={submitting || isLoading}>
          {submitting ? "Signing in…" : "Sign in"}
          <span aria-hidden="true">→</span>
        </button>

        {notice && <p className="auth-notice auth-notice-error" role="alert">{notice}</p>}
      </form>
    </AuthShell>
  );
}
