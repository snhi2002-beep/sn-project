import type { ReactNode } from "react";
import { Link } from "react-router";

type AuthShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  footerText: string;
  footerLinkText: string;
  footerTo: "/login" | "/register" | "/forgot-password";
  children: ReactNode;
};

export function AuthShell({
  eyebrow,
  title,
  description,
  footerText,
  footerLinkText,
  footerTo,
  children,
}: AuthShellProps) {
  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <div className="auth-topbar-inner">
          <Link className="logo serif auth-brand" to="/" aria-label="Workbench home">
            <b>W</b>
            <span>Workbench</span>
          </Link>
          <Link className="auth-back-link" to="/">
            Back to feed
          </Link>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-intro">
          <span className="auth-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>

        <section className="box auth-card">
          {children}
          <div className="auth-switch">
            <span>{footerText}</span>
            <Link to={footerTo}>{footerLinkText}</Link>
          </div>
        </section>

        <p className="auth-legal">
          By continuing, you agree to use Workbench respectfully and responsibly.
        </p>
      </main>
    </div>
  );
}

export function PasswordToggle({
  visible,
  onToggle,
  label,
}: {
  visible: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      className="auth-password-toggle"
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide " + label : "Show " + label}
      aria-pressed={visible}
    >
      {visible ? "Hide" : "Show"}
    </button>
  );
}
