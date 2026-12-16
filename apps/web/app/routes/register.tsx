import { useState } from "react";
import type { FormEvent } from "react";
import type { Route } from "./+types/register";
import { AuthShell, PasswordToggle } from "../components/auth-shell";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Create account | Workbench" },
    {
      name: "description",
      content: "Create your Workbench account.",
    },
  ];
}

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (password.length < 8) {
      setNoticeIsError(true);
      setNotice("Choose a password with at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setNoticeIsError(true);
      setNotice("Your passwords do not match. Please check and try again.");
      return;
    }

    setNoticeIsError(false);
    setNotice(
      "Your registration form is ready. Account creation is not connected to the API yet.",
    );
  };

  return (
    <AuthShell
      eyebrow="Make your next move"
      title="Create your Workbench account."
      description="Join thoughtful conversations and connect with people who build."
      footerText="Already have an account?"
      footerLinkText="Sign in"
      footerTo="/login"
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-form-heading">
          <h2>Get started</h2>
          <p className="soft">Create an account with your email address.</p>
        </div>

        <label className="auth-field">
          <span>Full name</span>
          <input
            type="text"
            name="name"
            autoComplete="name"
            placeholder="Your name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNotice("");
            }}
            minLength={2}
            required
          />
        </label>

        <label className="auth-field">
          <span>Email address</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setNotice("");
            }}
            required
          />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <div className="auth-password-wrap">
            <input
              type={passwordVisible ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setNotice("");
              }}
              minLength={8}
              required
            />
            <PasswordToggle
              visible={passwordVisible}
              onToggle={() => setPasswordVisible((visible) => !visible)}
              label="password"
            />
          </div>
          <small className="auth-hint">Use at least 8 characters.</small>
        </label>

        <label className="auth-field">
          <span>Confirm password</span>
          <div className="auth-password-wrap">
            <input
              type={confirmVisible ? "text" : "password"}
              name="confirmPassword"
              autoComplete="new-password"
              placeholder="Enter your password again"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setNotice("");
              }}
              minLength={8}
              required
            />
            <PasswordToggle
              visible={confirmVisible}
              onToggle={() => setConfirmVisible((visible) => !visible)}
              label="confirm password"
            />
          </div>
        </label>

        <button className="primary auth-submit" type="submit">
          Create account
          <span aria-hidden="true">→</span>
        </button>

        {notice && (
          <p
            className={
              noticeIsError ? "auth-notice auth-notice-error" : "auth-notice"
            }
            role="status"
          >
            {notice}
          </p>
        )}
      </form>
    </AuthShell>
  );
}
