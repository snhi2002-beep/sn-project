import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import type { Route } from "./+types/home";
import { MessageCenter } from "../components/message-center";

type Person = {
  name: string;
  initials: string;
  color: string;
  role: string;
  time: string;
};

type ReshareSource = Person & {
  text: string;
};

type FeedComment = {
  id: string;
  name: string;
  initials: string;
  color: string;
  text: string;
  time: string;
  likes: number;
  replies: FeedComment[];
};

type FeedPost = Person & {
  id: string;
  likes: number;
  text: string;
  compare?: boolean;
  comments: FeedComment[];
  reshare?: ReshareSource;
};

const currentUser: Person = {
  name: "Alex Rivera",
  initials: "AR",
  color: "#14263f",
  role: "Front-end developer",
  time: "Just now",
};

const initialPosts: FeedPost[] = [
  {
    id: "post-nadia",
    name: "Nadia Perera",
    initials: "NP",
    color: "#8a3b12",
    role: "Product designer",
    time: "2 hours ago",
    likes: 84,
    text: "We cut our sign-up form from 11 fields to 4.\n\nThe lesson: every question needs a reason to be there on day one.",
    compare: true,
    comments: [
      {
        id: "comment-sam",
        name: "Sam Okafor",
        initials: "SO",
        color: "#2b5f75",
        text: "Which field was hardest to remove?",
        time: "3h",
        likes: 3,
        replies: [
          {
            id: "reply-nadia",
            name: "Nadia Perera",
            initials: "NP",
            color: "#8a3b12",
            text: "The phone number. We moved it to step two.",
            time: "1h",
            likes: 1,
            replies: [],
          },
        ],
      },
    ],
  },
  {
    id: "post-sam",
    name: "Sam Okafor",
    initials: "SO",
    color: "#2b5f75",
    role: "Engineering manager",
    time: "5 hours ago",
    likes: 212,
    text: "Our team now writes a one-paragraph note before any meeting. If the note solves the problem, we cancel the meeting.\n\nThree cancelled this week.",
    comments: [],
  },
  {
    id: "post-meera",
    name: "Meera Joshi",
    initials: "MJ",
    color: "#57436e",
    role: "Data analyst",
    time: "Yesterday",
    likes: 47,
    text: "Looking for a mentor who has moved from analysis into data engineering. Happy to trade: I can help with dashboards and storytelling.",
    comments: [],
  },
];

const suggestedPeople = [
  { name: "Daniel Cho", initials: "DC", color: "#6e5312", role: "Technical recruiter" },
  { name: "Ines Duarte", initials: "ID", color: "#245f55", role: "UX researcher" },
  { name: "Kofi Mensah", initials: "KM", color: "#7a2f4e", role: "Studio founder" },
];

function createId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

function countComments(comments: FeedComment[]): number {
  return comments.reduce(
    (count, comment) => count + 1 + countComments(comment.replies),
    0,
  );
}

function updateCommentLikes(
  comments: FeedComment[],
  targetId: string,
  change: number,
): FeedComment[] {
  return comments.map((comment) =>
    comment.id === targetId
      ? { ...comment, likes: comment.likes + change }
      : {
          ...comment,
          replies: updateCommentLikes(comment.replies, targetId, change),
        },
  );
}

function appendReply(
  comments: FeedComment[],
  targetId: string,
  reply: FeedComment,
): FeedComment[] {
  return comments.map((comment) =>
    comment.id === targetId
      ? { ...comment, replies: [...comment.replies, reply] }
      : {
          ...comment,
          replies: appendReply(comment.replies, targetId, reply),
        },
  );
}

function deleteComment(
  comments: FeedComment[],
  targetId: string,
): FeedComment[] {
  return comments
    .filter((comment) => comment.id !== targetId)
    .map((comment) => ({
      ...comment,
      replies: deleteComment(comment.replies, targetId),
    }));
}

function Avatar({
  initials,
  color,
  className = "",
}: {
  initials: string;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={"avatar " + className}
      style={color ? ({ "--c": color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

function Comparison() {
  return (
    <div>
      <div className="compare">
        <figure>
          <figcaption>Before: 11 fields</figcaption>
          {Array.from({ length: 11 }, (_, index) => (
            <div className="field" key={index} />
          ))}
        </figure>
        <figure>
          <figcaption>After: 4 fields</figcaption>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              className={index === 3 ? "field go" : "field"}
              key={index}
            />
          ))}
        </figure>
      </div>
      <p className="result">23% more people finished signing up.</p>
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
}: {
  comment: FeedComment;
  onLike: (id: string, change: number) => void;
  onReply: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  onCopy: (text: string) => void;
  onReport: () => void;
}) {
  const [liked, setLiked] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const replyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (menuOpen) {
      menuRef.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
        ?.focus();
    }
  }, [menuOpen]);

  useEffect(() => {
    if (replyOpen) replyInputRef.current?.focus();
  }, [replyOpen]);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest(".cmt-menu-wrap")
      ) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const submitReply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = replyText.trim();
    if (!text) return;
    onReply(comment.id, text);
    setReplyText("");
    setReplyOpen(false);
  };

  const toggleLike = () => {
    const nextLiked = !liked;
    setLiked(nextLiked);
    onLike(comment.id, nextLiked ? 1 : -1);
  };

  return (
    <div className="cmt">
      <div className="cmt-row">
        <Avatar initials={comment.initials} color={comment.color} />
        <div className="cmt-body">
          <div className="cmt-head">
            <div className="cmt-who">
              <b>{comment.name}</b>
              <span className="soft cmt-time">{comment.time}</span>
            </div>
            <div className="cmt-menu-wrap" ref={menuRef}>
              <button
                className="icon-btn"
                type="button"
                aria-label={"Options for " + comment.name + "'s comment"}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <svg aria-hidden="true">
                  <use href="#more" />
                </svg>
              </button>
              <div className="menu" role="menu" hidden={!menuOpen}>
                <button
                  className="menu-item"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopy(comment.text);
                  }}
                >
                  Copy text
                </button>
                <button
                  className="menu-item"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport();
                  }}
                >
                  Report comment
                </button>
                {comment.name === currentUser.name && (
                  <button
                    className="menu-item danger"
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(comment.id);
                    }}
                  >
                    Delete comment
                  </button>
                )}
              </div>
            </div>
          </div>
          <div>{comment.text}</div>
          <div className="cmt-meta">
            <button
              className="cmt-act"
              type="button"
              aria-pressed={liked}
              onClick={toggleLike}
            >
              {liked ? "Liked" : "Like"}
            </button>
            <button
              className="cmt-act"
              type="button"
              onClick={() => setReplyOpen((open) => !open)}
            >
              Reply
            </button>
            <span className="soft">
              {comment.likes
                ? comment.likes + (comment.likes === 1 ? " like" : " likes")
                : ""}
            </span>
          </div>
        </div>
      </div>

      <div className="replies">
        {comment.replies.map((reply) => (
          <CommentItem
            key={reply.id}
            comment={reply}
            onLike={onLike}
            onReply={onReply}
            onDelete={onDelete}
            onCopy={onCopy}
            onReport={onReport}
          />
        ))}
      </div>

      <form
        className="reply-form"
        hidden={!replyOpen}
        onSubmit={submitReply}
      >
        <input
          ref={replyInputRef}
          value={replyText}
          onChange={(event) => setReplyText(event.target.value)}
          placeholder={"Reply to " + comment.name}
          aria-label={"Reply to " + comment.name}
        />
      </form>
    </div>
  );
}

function ResharedPost({ source }: { source: ReshareSource }) {
  return (
    <div className="embed">
      <div className="row">
        <Avatar
          initials={source.initials}
          color={source.color}
        />
        <div>
          <b>{source.name}</b>
          <p className="soft">{source.role}</p>
          <p className="soft">{source.time}</p>
        </div>
      </div>
      {source.text && <p className="embed-text">{source.text}</p>}
    </div>
  );
}

function PostCard({
  post,
  onLikePost,
  onAddComment,
  onLikeComment,
  onAddReply,
  onDeleteComment,
  onCopyComment,
  onReportComment,
  onReshare,
  notify,
}: {
  post: FeedPost;
  onLikePost: (id: string, change: number) => void;
  onAddComment: (id: string, text: string) => void;
  onLikeComment: (postId: string, commentId: string, change: number) => void;
  onAddReply: (postId: string, commentId: string, text: string) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onCopyComment: (text: string) => void;
  onReportComment: () => void;
  onReshare: (post: FeedPost) => void;
  notify: (message: string) => void;
}) {
  const [liked, setLiked] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reshared, setReshared] = useState(false);
  const [commentText, setCommentText] = useState("");

  const submitComment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    onAddComment(post.id, text);
    setCommentText("");
  };

  const toggleLike = () => {
    const nextLiked = !liked;
    setLiked(nextLiked);
    onLikePost(post.id, nextLiked ? 1 : -1);
  };

  const handleReshare = () => {
    if (reshared) {
      notify("You already reshared this post");
      return;
    }
    setReshared(true);
    onReshare(post);
  };

  const source: ReshareSource = post.reshare ?? {
    name: post.name,
    initials: post.initials,
    color: post.color,
    role: post.role,
    time: post.time,
    text: post.text,
  };

  return (
    <article className="box post">
      <header>
        <Avatar initials={post.initials} color={post.color} />
        <div>
          <h3>{post.name}</h3>
          <p className="soft">{post.role}</p>
          <p className="soft">{post.time}</p>
        </div>
      </header>

      {post.text && <p className="text">{post.text}</p>}
      {post.compare && <Comparison />}
      {post.reshare && <ResharedPost source={post.reshare} />}

      <div className="counts soft">
        <span>{post.likes + (post.likes === 1 ? " like" : " likes")}</span>
        <span>
          {countComments(post.comments) +
            (countComments(post.comments) === 1 ? " comment" : " comments")}
        </span>
      </div>

      <div className="actions">
        <button type="button" aria-pressed={liked} onClick={toggleLike}>
          <svg aria-hidden="true">
            <use href="#like" />
          </svg>
          <span>{liked ? "Liked" : "Like"}</span>
        </button>
        <button
          type="button"
          aria-expanded={commentsOpen}
          onClick={() => setCommentsOpen((open) => !open)}
        >
          <svg aria-hidden="true">
            <use href="#msg" />
          </svg>
          <span>Comment</span>
        </button>
        <button
          type="button"
          aria-pressed={reshared}
          onClick={handleReshare}
        >
          <svg aria-hidden="true">
            <use href="#reshare" />
          </svg>
          <span>{reshared ? "Reshared" : "Reshare"}</span>
        </button>
      </div>

      <div className="comments" hidden={!commentsOpen}>
        <div className="cmt-list">
          {post.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onLike={(commentId, change) =>
                onLikeComment(post.id, commentId, change)
              }
              onReply={(commentId, text) =>
                onAddReply(post.id, commentId, text)
              }
              onDelete={(commentId) =>
                onDeleteComment(post.id, commentId)
              }
              onCopy={onCopyComment}
              onReport={onReportComment}
            />
          ))}
        </div>
        <form onSubmit={submitComment}>
          <input
            value={commentText}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder="Add a comment, then press Enter"
            aria-label="Add a comment"
          />
        </form>
      </div>
    </article>
  );
}

function FollowPerson({
  person,
}: {
  person: (typeof suggestedPeople)[number];
}) {
  const [following, setFollowing] = useState(false);

  return (
    <div className="person">
      <Avatar initials={person.initials} color={person.color} />
      <div>
        <b>{person.name}</b>
        <div className="soft">{person.role}</div>
      </div>
      <button
        className="follow"
        type="button"
        aria-pressed={following}
        onClick={() => setFollowing((value) => !value)}
      >
        {following ? "Following" : "Follow"}
      </button>
    </div>
  );
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Workbench feed" },
    {
      name: "description",
      content: "A professional community feed.",
    },
  ];
}

export default function Home() {
  const [posts, setPosts] = useState<FeedPost[]>(initialPosts);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = (message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2000);
  };

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const visiblePosts = useMemo(() => {
    const query = search.toLowerCase();
    return posts.filter((post) =>
      (
        post.name +
        " " +
        post.role +
        " " +
        post.text +
        " " +
        (post.reshare?.text ?? "")
      )
        .toLowerCase()
        .includes(query),
    );
  }, [posts, search]);

  const publishPost = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;

    setPosts((current) => [
      {
        ...currentUser,
        id: createId(),
        likes: 0,
        text,
        comments: [],
      },
      ...current,
    ]);
    setSearch("");
    setDraft("");
  };

  const handleReshare = (post: FeedPost) => {
    const source: ReshareSource = post.reshare ?? {
      name: post.name,
      initials: post.initials,
      color: post.color,
      role: post.role,
      time: post.time,
      text: post.text,
    };

    setPosts((current) => [
      {
        ...currentUser,
        id: createId(),
        likes: 0,
        text: "",
        comments: [],
        reshare: source,
      },
      ...current,
    ]);
    setSearch("");
    notify("Reshared to your feed");
  };

  const addComment = (postId: string, text: string) => {
    const comment: FeedComment = {
      id: createId(),
      name: currentUser.name,
      initials: currentUser.initials,
      color: currentUser.color,
      text,
      time: "Just now",
      likes: 0,
      replies: [],
    };

    setPosts((current) =>
      current.map((post) =>
        post.id === postId
          ? { ...post, comments: [...post.comments, comment] }
          : post,
      ),
    );
  };

  const addReply = (postId: string, commentId: string, text: string) => {
    const reply: FeedComment = {
      id: createId(),
      name: currentUser.name,
      initials: currentUser.initials,
      color: currentUser.color,
      text,
      time: "Just now",
      likes: 0,
      replies: [],
    };

    setPosts((current) =>
      current.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: appendReply(post.comments, commentId, reply),
            }
          : post,
      ),
    );
  };

  const likeComment = (
    postId: string,
    commentId: string,
    change: number,
  ) => {
    setPosts((current) =>
      current.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: updateCommentLikes(
                post.comments,
                commentId,
                change,
              ),
            }
          : post,
      ),
    );
  };

  const removeComment = (postId: string, commentId: string) => {
    setPosts((current) =>
      current.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: deleteComment(post.comments, commentId),
            }
          : post,
      ),
    );
    notify("Comment deleted");
  };

  const copyComment = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Comment copied");
    } catch {
      notify("Couldn't copy. Select the text instead.");
    }
  };

  return (
    <>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: "none" }}
        aria-hidden="true"
      >
        <symbol id="msg" viewBox="0 0 24 24">
          <path d="M4 5h16v11H10l-5 4v-4H4z" />
        </symbol>
        <symbol id="like" viewBox="0 0 24 24">
          <path d="M7 11l4-8c2 0 3 1.500 2.500 4L13 9h6c1.500 0 2 1 1.800 2.200l-1.500 7c-.2 1-1 1.800-2.300 1.800H7zM3 11h4v9H3z" />
        </symbol>
        <symbol id="reshare" viewBox="0 0 24 24">
          <path d="M17 1l4 4-4 4" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <path d="M7 23l-4-4 4-4" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </symbol>
        <symbol id="more" viewBox="0 0 24 24">
          <circle
            cx="5"
            cy="12"
            r="1.7"
            fill="currentColor"
            stroke="none"
          />
          <circle
            cx="12"
            cy="12"
            r="1.7"
            fill="currentColor"
            stroke="none"
          />
          <circle
            cx="19"
            cy="12"
            r="1.7"
            fill="currentColor"
            stroke="none"
          />
        </symbol>
        <symbol id="search-icon" viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </symbol>
      </svg>

      <header className="top">
        <div className="bar">
          <span className="logo serif">
            <b>W</b>
            <span>Workbench</span>
          </span>
          <label className="find">
            <svg aria-hidden="true">
              <use href="#search-icon" />
            </svg>
            <input
              id="search"
              type="search"
              placeholder="Search posts"
              aria-label="Search posts"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <MessageCenter />
        </div>
      </header>

      <div className="layout">
        <aside className="left">
          <div className="box">
            <div className="cover" />
            <div className="me">
              <Avatar initials="AR" />
              <h2>Alex Rivera</h2>
              <p className="soft">
                Front-end developer building friendly interfaces
              </p>
            </div>
            <div className="stats">
              <div>
                Profile views <b>128</b>
              </div>
              <div>
                Post impressions <b>1,042</b>
              </div>
              <div>
                Connections <b>317</b>
              </div>
            </div>
          </div>
        </aside>

        <main>
          <form className="box composer" id="composer" onSubmit={publishPost}>
            <div className="row">
              <Avatar initials="AR" />
              <textarea
                id="draft"
                rows={1}
                placeholder="Share an update, Alex"
                aria-label="Write a post"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <div className="composer-foot">
              <button
                className="primary"
                id="publish"
                type="submit"
                disabled={!draft.trim()}
              >
                Post
              </button>
            </div>
          </form>

          <div id="feed" style={{ display: "grid", gap: 12 }}>
            {visiblePosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onLikePost={(id, change) =>
                  setPosts((current) =>
                    current.map((item) =>
                      item.id === id
                        ? { ...item, likes: item.likes + change }
                        : item,
                    ),
                  )
                }
                onAddComment={addComment}
                onLikeComment={likeComment}
                onAddReply={addReply}
                onDeleteComment={removeComment}
                onCopyComment={copyComment}
                onReportComment={() =>
                  notify("Thanks. We'll review this comment.")
                }
                onReshare={handleReshare}
                notify={notify}
              />
            ))}
          </div>

          <p className="box soft" id="empty" hidden={visiblePosts.length > 0}>
            No posts match. Try a different word.
          </p>
        </main>

        <aside className="right">
          <div className="box side">
            <h2>People to follow</h2>
            <div id="people">
              {suggestedPeople.map((person) => (
                <FollowPerson key={person.name} person={person} />
              ))}
            </div>
          </div>
          <div className="box side news">
            <h2>Trending at work</h2>
            <ol>
              <li>
                <div>
                  Four-day week trials
                  <span className="soft">2,310 readers</span>
                </div>
              </li>
              <li>
                <div>
                  Hiring juniors in 2027
                  <span className="soft">1,874 readers</span>
                </div>
              </li>
              <li>
                <div>
                  Design systems that last
                  <span className="soft">962 readers</span>
                </div>
              </li>
            </ol>
          </div>
          <p className="soft note">
            Demo page. All people and posts are fictional.
          </p>
        </aside>
      </div>

      <div id="toast" role="status" hidden={!toastVisible}>
        {toastMessage}
      </div>
    </>
  );
}
