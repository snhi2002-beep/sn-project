import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/home";

import { MessageCenter } from "../components/message-center";
import { NotificationCenter } from "../components/notification-center";
import { apiData, apiQuery, apiRequest } from "../lib/api";
import type { ApiUser } from "../lib/api";
import { useAuth } from "../lib/auth-context";

type Person = {
  id: string;
  name: string;
  initials: string;
  color: string;
  role: string;
  time: string;
  avatarUrl?: string | null;
};

type ApiPerson = Pick<ApiUser, "id" | "fullName" | "headline" | "avatarUrl">;

type ApiComment = {
  id: string;
  content: string;
  createdAt: string;
  author: ApiPerson;
  likeCount: number;
  isLiked: boolean;
  replies?: ApiComment[];
};

type FeedComment = Person & {
  id: string;
  text: string;
  likes: number;
  isLiked: boolean;
  isMine: boolean;
  replies: FeedComment[];
};

type ApiPost = {
  id: string;
  authorId: string;
  content: string;
  createdAt: string;
  author: ApiPerson;
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  reshareOf?: {
    content: string;
    createdAt: string;
    author: ApiPerson;
  } | null;
};

type FeedPost = Person & {
  id: string;
  authorId: string;
  likes: number;
  commentCount: number;
  isLiked: boolean;
  text: string;
  comments: FeedComment[];
  commentsLoaded: boolean;
  reshare?: Person & { text: string };
};

type FeedPage = { items: ApiPost[]; nextCursor: string | null };
type CommentPage = { items: ApiComment[]; nextCursor: string | null };
type ProfileStats = {
  posts: number;
  followers: number;
  following: number;
  profileViews: number;
  postImpressions: number;
};

const avatarColors = ["#8a3b12", "#2b5f75", "#57436e", "#245f55", "#7a2f4e", "#6e5312"];

function colorFor(id: string): string {
  let value = 0;
  for (let index = 0; index < id.length; index += 1) {
    value = (value + id.charCodeAt(index)) % avatarColors.length;
  }
  return avatarColors[value];
}

function initialsFor(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "W";
}

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + (minutes === 1 ? " minute ago" : " minutes ago");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + (hours === 1 ? " hour ago" : " hours ago");
  const days = Math.floor(hours / 24);
  return days < 7 ? days + (days === 1 ? " day ago" : " days ago") : date.toLocaleDateString();
}

function toPerson(user: ApiPerson, createdAt?: string): Person {
  return {
    id: user.id,
    name: user.fullName,
    initials: initialsFor(user.fullName),
    color: colorFor(user.id),
    role: user.headline || "Workbench member",
    time: createdAt ? relativeTime(createdAt) : "",
    avatarUrl: user.avatarUrl,
  };
}

function toComment(comment: ApiComment, viewerId: string): FeedComment {
  return {
    ...toPerson(comment.author, comment.createdAt),
    id: comment.id,
    text: comment.content,
    likes: comment.likeCount ?? 0,
    isLiked: Boolean(comment.isLiked),
    isMine: comment.author.id === viewerId,
    replies: (comment.replies ?? []).map((reply) => toComment(reply, viewerId)),
  };
}

function toPost(post: ApiPost): FeedPost {
  const author = toPerson(post.author, post.createdAt);
  const reshare = post.reshareOf
    ? { ...toPerson(post.reshareOf.author, post.reshareOf.createdAt), text: post.reshareOf.content }
    : undefined;

  return {
    ...author,
    id: post.id,
    authorId: post.authorId,
    likes: post.likeCount ?? 0,
    commentCount: post.commentCount ?? 0,
    isLiked: Boolean(post.isLiked),
    text: post.content,
    comments: [],
    commentsLoaded: false,
    reshare,
  };
}

function Avatar({
  initials,
  color,
  avatarUrl,
  className = "",
}: {
  initials: string;
  color?: string;
  avatarUrl?: string | null;
  className?: string;
}) {
  return (
    <div className={"avatar " + className} style={color ? ({ "--c": color } as CSSProperties) : undefined} aria-hidden="true">
      {avatarUrl ? <img src={avatarUrl} alt="" /> : initials}
    </div>
  );
}

function CommentItem({
  comment,
  onLike,
  onReply,
  onDelete,
  onCopy,
  onReport,
  allowReply = true,
}: {
  comment: FeedComment;
  onLike: (id: string, liked: boolean) => void;
  onReply: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onCopy: (text: string) => void;
  onReport: (id: string) => void;
  allowReply?: boolean;
}) {
  const [liked, setLiked] = useState(comment.isLiked);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const replyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLiked(comment.isLiked);
  }, [comment.isLiked]);

  useEffect(() => {
    if (replyOpen) replyRef.current?.focus();
  }, [replyOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest(".cmt-menu-wrap")) setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);

  const submitReply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = replyText.trim();
    if (!value) return;
    onReply(comment.id, value);
    setReplyText("");
    setReplyOpen(false);
  };

  return (
    <div className="cmt">
      <div className="cmt-row">
        <Avatar initials={comment.initials} color={comment.color} avatarUrl={comment.avatarUrl} />
        <div className="cmt-body">
          <div className="cmt-head">
            <div className="cmt-who"><b>{comment.name}</b><span className="soft cmt-time">{comment.time}</span></div>
            <div className="cmt-menu-wrap" ref={menuRef}>
              <button className="icon-btn" type="button" aria-label="Comment options" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
                <svg aria-hidden="true"><use href="#more" /></svg>
              </button>
              <div className="menu" role="menu" hidden={!menuOpen}>
                <button className="menu-item" type="button" role="menuitem" onClick={() => { setMenuOpen(false); onCopy(comment.text); }}>Copy text</button>
                <button className="menu-item" type="button" role="menuitem" onClick={() => { setMenuOpen(false); onReport(comment.id); }}>Report comment</button>
                {comment.isMine && <button className="menu-item danger" type="button" role="menuitem" onClick={() => { setMenuOpen(false); onDelete(comment.id); }}>Delete comment</button>}
              </div>
            </div>
          </div>
          <div>{comment.text}</div>
          <div className="cmt-meta">
            <button className="cmt-act" type="button" aria-pressed={liked} onClick={() => { const next = !liked; setLiked(next); onLike(comment.id, next); }}>{liked ? "Liked" : "Like"}</button>
            {allowReply && <button className="cmt-act" type="button" onClick={() => setReplyOpen((value) => !value)}>Reply</button>}
            <span className="soft">{comment.likes ? comment.likes + (comment.likes === 1 ? " like" : " likes") : ""}</span>
          </div>
        </div>
      </div>

      <div className="replies">
        {comment.replies.map((reply) => (
          <CommentItem key={reply.id} comment={reply} onLike={onLike} onReply={onReply} onDelete={onDelete} onCopy={onCopy} onReport={onReport} allowReply={false} />
        ))}
      </div>

      <form className="reply-form" hidden={!replyOpen} onSubmit={submitReply}>
        <input ref={replyRef} value={replyText} onChange={(event) => setReplyText(event.target.value)} placeholder={"Reply to " + comment.name} aria-label={"Reply to " + comment.name} />
      </form>
    </div>
  );
}

function ResharedPost({ source }: { source: Person & { text: string } }) {
  return (
    <div className="embed">
      <div className="row">
        <Avatar initials={source.initials} color={source.color} avatarUrl={source.avatarUrl} />
        <div><b>{source.name}</b><p className="soft">{source.role}</p><p className="soft">{source.time}</p></div>
      </div>
      {source.text && <p className="embed-text">{source.text}</p>}
    </div>
  );
}

function PostCard({
  post,
  onLike,
  onComment,
  onCommentLike,
  onDeleteComment,
  onCopy,
  onReportComment,
  onReshare,
  onLoadComments,
  onView,
  notify,
}: {
  post: FeedPost;
  onLike: (id: string, liked: boolean) => void;
  onComment: (postId: string, text: string, parentId?: string) => void;
  onCommentLike: (postId: string, commentId: string, liked: boolean) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onCopy: (text: string) => void;
  onReportComment: (commentId: string) => void;
  onReshare: (post: FeedPost) => Promise<boolean>;
  onLoadComments: (postId: string) => void;
  onView: (postId: string) => void;
  notify: (message: string) => void;
}) {
  const [liked, setLiked] = useState(post.isLiked);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reshared, setReshared] = useState(false);
  const [resharing, setResharing] = useState(false);
  const [commentText, setCommentText] = useState("");
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => setLiked(post.isLiked), [post.isLiked]);
  useEffect(() => {
    const element = cardRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onView(post.id);
        observer.disconnect();
      }
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [post.id, onView]);
  useEffect(() => {
    if (commentsOpen && !post.commentsLoaded) onLoadComments(post.id);
  }, [commentsOpen, post.commentsLoaded, post.id, onLoadComments]);

  const submitComment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = commentText.trim();
    if (!value) return;
    onComment(post.id, value);
    setCommentText("");
  };

  const handleReshare = async () => {
    if (resharing) return;
    if (reshared) {
      notify("You already reshared this post.");
      return;
    }
    setResharing(true);
    try {
      setReshared(await onReshare(post));
    } finally {
      setResharing(false);
    }
  };

  const source = post.reshare ?? {
    id: post.id,
    name: post.name,
    initials: post.initials,
    color: post.color,
    role: post.role,
    time: post.time,
    avatarUrl: post.avatarUrl,
    text: post.text,
  };

  return (
    <article ref={cardRef} className="box post">
      <header>
        <Avatar initials={post.initials} color={post.color} avatarUrl={post.avatarUrl} />
        <div><h3>{post.name}</h3><p className="soft">{post.role}</p><p className="soft">{post.time}</p></div>
      </header>
      {post.text && <p className="text">{post.text}</p>}
      {post.reshare && <ResharedPost source={source} />}
      <div className="counts soft">
        <span>{post.likes + (post.likes === 1 ? " like" : " likes")}</span>
        <span>{post.commentCount + (post.commentCount === 1 ? " comment" : " comments")}</span>
      </div>
      <div className="actions">
        <button type="button" aria-pressed={liked} onClick={() => { const next = !liked; setLiked(next); onLike(post.id, next); }}>
          <svg aria-hidden="true"><use href="#like" /></svg><span>{liked ? "Liked" : "Like"}</span>
        </button>
        <button type="button" aria-expanded={commentsOpen} onClick={() => setCommentsOpen((value) => !value)}>
          <svg aria-hidden="true"><use href="#msg" /></svg><span>Comment</span>
        </button>
        <button type="button" aria-pressed={reshared} disabled={resharing} onClick={() => void handleReshare()}>
          <svg aria-hidden="true"><use href="#reshare" /></svg><span>{resharing ? "Sharing…" : reshared ? "Reshared" : "Reshare"}</span>
        </button>
      </div>
      <div className="comments" hidden={!commentsOpen}>
        {!post.commentsLoaded && <p className="soft">Loading comments…</p>}
        <div className="cmt-list">
          {post.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onLike={(id, likedState) => onCommentLike(post.id, id, likedState)}
              onReply={(id, text) => onComment(post.id, text, id)}
              onDelete={(id) => onDeleteComment(post.id, id)}
              onCopy={onCopy}
              onReport={onReportComment}
            />
          ))}
        </div>
        <form onSubmit={submitComment}>
          <input value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Add a comment, then press Enter" aria-label="Add a comment" />
        </form>
      </div>
    </article>
  );
}

function FollowPerson({ person, onFollow, onMessage, notify }: { person: Person; onFollow: (id: string) => Promise<void>; onMessage: (id: string) => void; notify: (message: string) => void }) {
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(false);

  const follow = async () => {
    if (loading || following) return;
    setLoading(true);
    try {
      await onFollow(person.id);
      setFollowing(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not follow this person.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="person">
      <Avatar initials={person.initials} color={person.color} avatarUrl={person.avatarUrl} />
      <div><b>{person.name}</b><div className="soft">{person.role}</div></div>
      <div className="person-actions"><button className="follow" type="button" aria-pressed={following} onClick={() => void follow()} disabled={loading}>{loading ? "…" : following ? "Following" : "Follow"}</button><button className="person-message" type="button" onClick={() => onMessage(person.id)}>Message</button></div>
    </div>
  );
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Workbench feed" },
    { name: "description", content: "A professional community feed." },
  ];
}

export default function Home() {
  const { user, isLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [suggestions, setSuggestions] = useState<Person[]>([]);
  const [trending, setTrending] = useState<{ id: string; name: string; postCount: number }[]>([]);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [search, setSearch] = useState("");
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [startConversationWith, setStartConversationWith] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedRequestId = useRef(0);
  const searchInitialized = useRef(false);

  const clearMessageTarget = useCallback(() => setStartConversationWith(null), []);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2500);
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  const refreshFeed = useCallback(async (query = "") => {
    const requestId = ++feedRequestId.current;
    setLoadingFeed(true);
    setFeedError(null);
    try {
      const page = await apiData<FeedPage>("/posts" + apiQuery({ limit: 50, q: query.trim() || undefined }));
      if (requestId !== feedRequestId.current) return;
      setPosts(page.items.map(toPost));
      setNextCursor(page.nextCursor);
    } catch (error) {
      if (requestId === feedRequestId.current) {
        setFeedError(error instanceof Error ? error.message : "Could not load posts.");
      }
      throw error;
    } finally {
      if (requestId === feedRequestId.current) setLoadingFeed(false);
    }
  }, []);

  const loadMorePosts = async () => {
    if (!nextCursor || loadingMore) return;
    const requestId = feedRequestId.current;
    setLoadingMore(true);
    setFeedError(null);
    try {
      const page = await apiData<FeedPage>("/posts" + apiQuery({ limit: 50, cursor: nextCursor, q: search.trim() || undefined }));
      if (requestId !== feedRequestId.current) return;
      setPosts((current) => {
        const existing = new Set(current.map((post) => post.id));
        return [...current, ...page.items.filter((post) => !existing.has(post.id)).map(toPost)];
      });
      setNextCursor(page.nextCursor);
    } catch (error) {
      if (requestId === feedRequestId.current) {
        setFeedError(error instanceof Error ? error.message : "Could not load older posts.");
      }
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    void refreshFeed().catch(() => undefined);
    if (user?.id) {
      void Promise.all([
        apiData<{ items: ApiPerson[] }>("/users/suggestions?limit=5"),
        apiData<ProfileStats>("/users/me/stats"),
        apiData<{ hashtags: { id: string; name: string; postCount: number }[] }>("/search/trending"),
      ]).then(([people, profileStats, trendingData]) => {
        if (!active) return;
        setSuggestions(people.items.map((person) => toPerson(person)));
        setStats(profileStats);
        setTrending(trendingData.hashtags);
      }).catch((error) => {
        if (active) notify(error instanceof Error ? error.message : "Could not load community suggestions.");
      });
    } else {
      setSuggestions([]);
      setStats(null);
      setTrending([]);
    }
    return () => { active = false; };
  }, [isLoading, user?.id, refreshFeed, notify]);

  useEffect(() => {
    if (isLoading) return;
    if (!searchInitialized.current) {
      searchInitialized.current = true;
      return;
    }
    const timer = setTimeout(() => {
      void refreshFeed(search).catch(() => undefined);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, isLoading, refreshFeed]);

  const loadComments = useCallback(async (postId: string) => {
    try {
      const result = await apiData<CommentPage>("/posts/" + postId + "/comments?limit=50");
      setPosts((current) => current.map((post) =>
        post.id === postId
          ? { ...post, comments: result.items.map((item) => toComment(item, user?.id ?? "")), commentsLoaded: true }
          : post,
      ));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Comments could not be loaded.");
    }
  }, [user?.id, notify]);


  const recordPostView = useCallback((postId: string) => {
    if (!user?.id) return;
    void apiRequest("/posts/" + postId + "/view", { method: "POST" }).catch(() => undefined);
  }, [user?.id]);

  const likePost = async (postId: string, liked: boolean) => {
    try {
      await apiRequest("/posts/" + postId + "/like", { method: liked ? "POST" : "DELETE" });
      setPosts((current) => current.map((post) => post.id === postId
        ? { ...post, likes: Math.max(0, post.likes + (liked ? 1 : -1)), isLiked: liked }
        : post));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update the like.");
      await refreshFeed(search).catch(() => undefined);
    }
  };

  const addComment = async (postId: string, text: string, parentId?: string) => {
    try {
      await apiRequest("/posts/" + postId + "/comments", {
        method: "POST",
        body: { content: text, ...(parentId ? { parentId } : {}) },
      });
      await loadComments(postId);
      setPosts((current) => current.map((post) => post.id === postId
        ? { ...post, commentCount: post.commentCount + 1 }
        : post));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Comment could not be added.");
    }
  };

  const likeComment = async (postId: string, commentId: string, liked: boolean) => {
    try {
      await apiRequest("/posts/comments/" + commentId + "/like", { method: liked ? "POST" : "DELETE" });
      await loadComments(postId);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update comment like.");
      await loadComments(postId);
    }
  };

  const deleteComment = async (postId: string, commentId: string) => {
    try {
      await apiRequest("/posts/comments/" + commentId, { method: "DELETE" });
      await loadComments(postId);
      setPosts((current) => current.map((post) => post.id === postId
        ? { ...post, commentCount: Math.max(0, post.commentCount - 1) }
        : post));
      notify("Comment deleted.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Comment could not be deleted.");
    }
  };

  const reportComment = async (commentId: string) => {
    try {
      await apiRequest("/posts/comments/" + commentId + "/report", { method: "POST", body: { reason: "OTHER" } });
      notify("Thanks. Your report has been sent for review.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "The report could not be submitted.");
    }
  };

  const resharePost = async (post: FeedPost): Promise<boolean> => {
    try {
      await apiRequest("/posts/" + post.id + "/reshare", { method: "POST", body: { content: "" } });
      await refreshFeed(search);
      notify("Reshared to your feed.");
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "This post could not be reshared.");
      return false;
    }
  };

  const followPerson = async (userId: string) => {
    await apiRequest("/users/" + userId + "/follow", { method: "POST" });
    setSuggestions((current) => current.filter((person) => person.id !== userId));
    setStats((current) => current ? { ...current, following: current.following + 1 } : current);
  };

  const copyComment = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Comment copied.");
    } catch {
      notify("Couldn't copy. Select the text instead.");
    }
  };

  if (isLoading) {
    return <main className="profile-page"><p className="soft">Loading Workbench…</p></main>;
  }

  const currentPerson: Person = user ? toPerson(user) : {
    id: "",
    name: "Guest",
    initials: "G",
    color: "var(--navy)",
    role: "Workbench community",
    time: "",
  };

  return (
    <>
      <svg xmlns="http://www.w3.org/2000/svg" style={{ display: "none" }} aria-hidden="true">
        <symbol id="msg" viewBox="0 0 24 24"><path d="M4 5h16v11H10l-5 4v-4H4z" /></symbol>
        <symbol id="like" viewBox="0 0 24 24"><path d="M7 11l4-8c2 0 3 1.5 2.5 4L13 9h6c1.5 0 2 1 1.8 2.2l-1.5 7c-.2 1-1 1.8-2.3 1.8H7zM3 11h4v9H3z" /></symbol>
        <symbol id="reshare" viewBox="0 0 24 24"><path d="M17 1l4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><path d="M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></symbol>
        <symbol id="more" viewBox="0 0 24 24">
          <circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none" />
        </symbol>
        <symbol id="search-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></symbol>
      </svg>

      <header className="top">
        <div className="bar">
          <Link className="logo serif" to="/" aria-label="Workbench home"><b>W</b><span>Workbench</span></Link>
          <label className="find">
            <svg aria-hidden="true"><use href="#search-icon" /></svg>
            <input id="search" type="search" placeholder="Search posts" aria-label="Search posts" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <div className="top-actions">
            {user ? (
              <>
                <NotificationCenter />
                <MessageCenter startConversationWith={startConversationWith} onConversationStarted={clearMessageTarget} />
                <Link className="top-profile-link" to="/profile" title="Edit profile">
                  <Avatar initials={currentPerson.initials} color={currentPerson.color} avatarUrl={user.avatarUrl} />
                </Link>
                <button className="top-signout" type="button" onClick={() => void signOut().then(() => navigate("/login", { replace: true })).catch((error) => notify(error instanceof Error ? error.message : "Could not sign out."))}>Sign out</button>
              </>
            ) : (
              <Link className="top-login" to="/login">Log in</Link>
            )}
          </div>
        </div>
      </header>

      <div className={user ? "layout" : "layout layout-guest"}>
        {user && <aside className="left">
          <div className="box">
            <div className="cover" />
            <div className="me">
              <Avatar initials={currentPerson.initials} color={currentPerson.color} avatarUrl={user.avatarUrl} />
              <h2>{user.fullName}</h2>
              <p className="soft">{user.headline || "Add a professional headline"}</p>
              {user.location && <p className="soft">{user.location}</p>}
              <Link className="profile-edit-link" to="/profile">View and edit profile</Link>
            </div>
            <div className="stats">
              <div>Posts <b>{stats?.posts ?? "—"}</b></div>
              <div>Profile views <b>{stats?.profileViews ?? "—"}</b></div>
              <div>Post impressions <b>{stats?.postImpressions ?? "—"}</b></div>
              <div>Followers <b>{stats?.followers ?? "—"}</b></div>
              <div>Following <b>{stats?.following ?? "—"}</b></div>
            </div>
          </div>
        </aside>}

        <main>
          {user ? (
            <Link className="create-post-prompt box" to="/create-post">
              <Avatar initials={currentPerson.initials} color={currentPerson.color} avatarUrl={user.avatarUrl} />
              <span>Share something with your community…</span>
              <b>Create post</b>
            </Link>
          ) : (
            <div className="public-feed-intro box">
              <div><h1>Ideas grow when shared.</h1><p>Explore the latest posts from the Workbench community.</p></div>
              <Link className="top-login" to="/login">Join the conversation</Link>
            </div>
          )}

          <div id="feed" style={{ display: "grid", gap: 12 }}>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLike={(id, liked) => { if (user) void likePost(id, liked); else navigate("/login"); }}
                onComment={(id, text, parentId) => { if (user) void addComment(id, text, parentId); else navigate("/login"); }}
                onCommentLike={(postId, commentId, liked) => { if (user) void likeComment(postId, commentId, liked); else navigate("/login"); }}
                onDeleteComment={(postId, commentId) => { if (user) void deleteComment(postId, commentId); else navigate("/login"); }}
                onCopy={copyComment}
                onReportComment={(id) => { if (user) void reportComment(id); else navigate("/login"); }}
                onReshare={(postItem) => user ? resharePost(postItem) : (navigate("/login"), Promise.resolve(false))}
                onLoadComments={(id) => { if (user) void loadComments(id); else navigate("/login"); }}
                onView={recordPostView}
                notify={notify}
              />
            ))}
          </div>
          {feedError && (
            <div className="box feed-error" role="alert">
              <p>{feedError}</p>
              <button type="button" onClick={() => void refreshFeed(search).catch(() => undefined)}>Retry loading posts</button>
            </div>
          )}
          {nextCursor && !loadingFeed && (
            <button className="load-more-posts" type="button" onClick={() => void loadMorePosts()} disabled={loadingMore}>
              {loadingMore ? "Loading older posts…" : "Load older posts"}
            </button>
          )}
          {loadingFeed && <p className="box soft" id="empty">Loading the latest posts…</p>}
          {!loadingFeed && !feedError && posts.length === 0 && <p className="box soft" id="empty">{search ? "No posts match your search. Try another word." : "No posts yet. Share the first update with your community."}</p>}
        </main>

        <aside className="right">
          {user && <div className="box side">
            <h2>People to follow</h2>
            <div id="people">
              {suggestions.map((person) => <FollowPerson key={person.id} person={person} onFollow={followPerson} onMessage={setStartConversationWith} notify={notify} />)}
              {suggestions.length === 0 && <p className="soft">You're all caught up on suggestions.</p>}
            </div>
          </div>}
          <div className="box side news">
            <h2>Trending at Workbench</h2>
            {trending.length > 0 ? (
              <ol>{trending.slice(0, 5).map((tag) => <li key={tag.id}><div>#{tag.name}<span className="soft">{tag.postCount} posts</span></div></li>)}</ol>
            ) : <p className="soft">Popular topics will appear as people post.</p>}
          </div>
          <p className="soft note">Showing the newest community posts first.</p>
        </aside>
      </div>

      <div id="toast" role="status" hidden={!toastVisible}>{toastMessage}</div>
    </>
  );
}
