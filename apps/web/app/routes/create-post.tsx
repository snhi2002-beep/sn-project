import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/create-post";

import { apiRequest } from "../lib/api";
import { useAuth } from "../lib/auth-context";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Create a post | Workbench" },
    { name: "description", content: "Share an update with the Workbench community." },
  ];
}

export default function CreatePost() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const [content, setContent] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLoading && !user) navigate("/login?redirect=/create-post", { replace: true });
  }, [isLoading, user, navigate]);

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = content.trim();
    if (!value || isPublishing) return;
    setIsPublishing(true);
    setError("");
    try {
      await apiRequest("/posts", { method: "POST", body: { content: value } });
      navigate("/", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your post could not be published.");
    } finally {
      setIsPublishing(false);
    }
  };

  if (isLoading || !user) {
    return <main className="create-post-page"><p className="soft">Checking your account…</p></main>;
  }

  return (
    <div className="create-post-page">
      <header className="create-post-header">
        <Link className="logo serif" to="/"><b>W</b><span>Workbench</span></Link>
        <Link className="auth-back-link" to="/">Back to feed</Link>
      </header>
      <main className="create-post-content">
        <div className="create-post-heading">
          <span className="auth-eyebrow">Community</span>
          <h1>Create a post</h1>
          <p>Share an idea, an update, or something you have learned.</p>
        </div>
        <form className="box create-post-card" onSubmit={publish}>
          <div className="create-post-author">
            <div className="create-post-avatar">{user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : user.fullName.trim().slice(0, 1).toUpperCase()}</div>
            <div><b>{user.fullName}</b><span className="soft">Posting to the Workbench community</span></div>
          </div>
          <label className="sr-only" htmlFor="post-content">Post content</label>
          <textarea
            id="post-content"
            autoFocus
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="What would you like to share?"
            maxLength={10000}
            required
          />
          <div className="create-post-footer">
            <span className="soft">{content.length.toLocaleString()} / 10,000</span>
            <div>
              <Link className="create-post-cancel" to="/">Cancel</Link>
              <button className="primary" type="submit" disabled={!content.trim() || isPublishing}>
                {isPublishing ? "Publishing…" : "Publish post"}
              </button>
            </div>
          </div>
          {error && <p className="auth-notice auth-notice-error" role="alert">{error}</p>}
        </form>
      </main>
    </div>
  );
}
