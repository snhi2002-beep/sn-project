import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/profile";

import { apiData } from "../lib/api";
import type { ApiUser } from "../lib/api";
import { useAuth } from "../lib/auth-context";

type ProfileStats = {
  posts: number;
  followers: number;
  following: number;
  profileViews: number;
  postImpressions: number;
};

export function meta({}: Route.MetaArgs) {
  return [{ title: "Your profile | Workbench" }];
}

export default function Profile() {
  const { user, isLoading, updateUser, signOut } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [location, setLocation] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) navigate("/login", { replace: true });
  }, [isLoading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setHeadline(user.headline ?? "");
    setBio(user.bio ?? "");
    setLocation(user.location ?? "");
    setAvatarUrl(user.avatarUrl ?? "");
    void apiData<ProfileStats>("/users/me/stats")
      .then(setStats)
      .catch(() => undefined);
  }, [user]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    setNotice("");
    try {
      const result = await apiData<{ user: ApiUser }>("/users/me", {
        method: "PATCH",
        body: {
          fullName: fullName.trim(),
          headline: headline.trim() || null,
          bio: bio.trim() || null,
          location: location.trim() || null,
          avatarUrl: avatarUrl.trim() || null,
        },
      });
      updateUser({ ...user!, ...result.user });
      setNotice("Your profile has been updated.");
      setIsError(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not update your profile.");
      setIsError(true);
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !user) {
    return <main className="profile-page"><p className="soft">Loading your profile…</p></main>;
  }

  return (
    <main className="profile-page">
      <header className="profile-page-head">
        <Link className="logo serif auth-brand" to="/" aria-label="Workbench home">
          <b>W</b><span>Workbench</span>
        </Link>
        <div className="profile-page-actions">
          <Link className="auth-back-link" to="/">Back to feed</Link>
          <button type="button" className="profile-signout" onClick={() => void signOut().then(() => navigate("/login", { replace: true })).catch((error) => { setNotice(error instanceof Error ? error.message : "Could not sign out."); setIsError(true); })}>
            Sign out
          </button>
        </div>
      </header>

      <div className="profile-page-content">
        <section className="box profile-summary">
          <div className="profile-avatar-large">
            {avatarUrl ? <img src={avatarUrl} alt="" /> : user.fullName.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1>{user.fullName}</h1>
            <p className="soft">{headline || "Add a professional headline"}</p>
            <p className="soft">{user.email}</p>
          </div>
          {stats && (
            <div className="profile-stat-grid">
              <div><b>{stats.posts}</b><span>Posts</span></div>
              <div><b>{stats.followers}</b><span>Followers</span></div>
              <div><b>{stats.following}</b><span>Following</span></div>
              <div><b>{stats.profileViews}</b><span>Profile views</span></div>
              <div><b>{stats.postImpressions}</b><span>Post impressions</span></div>
            </div>
          )}
        </section>

        <section className="box profile-edit-card">
          <div className="profile-section-heading">
            <h2>Edit your profile</h2>
            <p className="soft">These details are shown on your public Workbench profile.</p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <label className="auth-field">
              <span>Full name</span>
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={100} required />
            </label>
            <label className="auth-field">
              <span>Professional headline</span>
              <input value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={160} placeholder="e.g. Backend engineer" />
            </label>
            <label className="auth-field">
              <span>About</span>
              <textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={600} rows={4} placeholder="A little about your work and interests…" />
            </label>
            <label className="auth-field">
              <span>Location</span>
              <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={120} placeholder="City, country" />
            </label>
            <label className="auth-field">
              <span>Profile image URL</span>
              <input type="url" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} maxLength={2048} placeholder="https://…" />
              <small className="auth-hint">Use an image URL. Image upload is not provided by the current API.</small>
            </label>
            <button className="primary auth-submit" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save profile"}
              <span aria-hidden="true">→</span>
            </button>
            {notice && <p className={isError ? "auth-notice auth-notice-error" : "auth-notice"} role="status">{notice}</p>}
          </form>
        </section>
      </div>
    </main>
  );
}
