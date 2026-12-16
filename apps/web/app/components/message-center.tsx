import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";

type ChatMessage = {
  id: string;
  sender: "me" | "them";
  text: string;
  time: string;
};

type Conversation = {
  id: string;
  name: string;
  initials: string;
  color: string;
  role: string;
  online: boolean;
  unread: number;
  lastMessage: string;
  time: string;
  messages: ChatMessage[];
};

const initialConversations: Conversation[] = [
  {
    id: "nadia",
    name: "Nadia Perera",
    initials: "NP",
    color: "#8a3b12",
    role: "Product designer",
    online: true,
    unread: 2,
    lastMessage: "I can share the updated prototype.",
    time: "2m",
    messages: [
      { id: "n1", sender: "them", text: "Hey Alex! How is the new feed coming along?", time: "10:24" },
      { id: "n2", sender: "me", text: "Pretty well. I'm polishing the interaction details now.", time: "10:26" },
      { id: "n3", sender: "them", text: "Nice. I can share the updated prototype.", time: "10:28" },
    ],
  },
  {
    id: "sam",
    name: "Sam Okafor",
    initials: "SO",
    color: "#2b5f75",
    role: "Engineering manager",
    online: false,
    unread: 0,
    lastMessage: "Thanks for the notes!",
    time: "1h",
    messages: [
      { id: "s1", sender: "me", text: "I sent over the architecture notes.", time: "09:12" },
      { id: "s2", sender: "them", text: "Thanks for the notes!", time: "09:30" },
    ],
  },
  {
    id: "meera",
    name: "Meera Joshi",
    initials: "MJ",
    color: "#57436e",
    role: "Data analyst",
    online: true,
    unread: 0,
    lastMessage: "That sounds great. Let's do it.",
    time: "Yesterday",
    messages: [
      { id: "m1", sender: "them", text: "Would you be free to review the dashboard flow?", time: "Yesterday" },
      { id: "m2", sender: "me", text: "Absolutely. Send me a link when you're ready.", time: "Yesterday" },
      { id: "m3", sender: "them", text: "That sounds great. Let's do it.", time: "Yesterday" },
    ],
  },
];

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "message-" + Date.now().toString(36);
}

function Avatar({
  initials,
  color,
  small = false,
}: {
  initials: string;
  color: string;
  small?: boolean;
}) {
  return (
    <div
      className={"avatar chat-avatar" + (small ? " chat-avatar-small" : "")}
      style={{ "--c": color } as CSSProperties}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

export function MessageCenter() {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("nadia");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [conversations, setConversations] =
    useState<Conversation[]>(initialConversations);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const selectedConversation = conversations.find(
    (conversation) => conversation.id === selectedId,
  );

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter((conversation) =>
      (conversation.name + " " + conversation.role + " " + conversation.lastMessage)
        .toLowerCase()
        .includes(query),
    );
  }, [conversations, search]);

  useEffect(() => {
    if (!open) return;
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [open, selectedId, selectedConversation?.messages.length]);

  useEffect(() => {
    if (!open || !selectedId) return;
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === selectedId && conversation.unread > 0
          ? { ...conversation, unread: 0 }
          : conversation,
      ),
    );
  }, [open, selectedId]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: WindowEventMap["keydown"]) => {
      if (event.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || !selectedConversation) return;
    draftRef.current?.focus();
  }, [open, selectedId]);

  const openConversation = (id: string) => {
    setSelectedId(id);
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === id ? { ...conversation, unread: 0 } : conversation,
      ),
    );
  };

  const sendMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !selectedId) return;

    const now = new Date();
    const time = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === selectedId
          ? {
              ...conversation,
              lastMessage: text,
              time: "Now",
              messages: [
                ...conversation.messages,
                { id: makeId(), sender: "me", text, time },
              ],
            }
          : conversation,
      ),
    );
    setDraft("");
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const unreadTotal = conversations.reduce(
    (total, conversation) => total + conversation.unread,
    0,
  );

  return (
    <div className="message-center">
      <button
        ref={launcherRef}
        className="message-launcher"
        type="button"
        aria-expanded={open}
        aria-controls="workbench-chat-window"
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5a2.5 2.5 0 0 1-1-2z" />
          <path d="M8 8h8M8 12h5" />
        </svg>
        <span>Messages</span>
        {unreadTotal > 0 && <span className="message-unread">{unreadTotal}</span>}
      </button>

      {open && (
        <section
          className="chat-window"
          id="workbench-chat-window"
          role="dialog"
          aria-label="Messages"
        >
          <header className="chat-topbar">
            <div>
              <h2>Messages</h2>
              <p>Workspace conversations</p>
            </div>
            <button
              className="chat-close"
              type="button"
              aria-label="Close messages"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </header>

          <div className={"chat-layout" + (selectedId ? " chat-has-selection" : "")}>
            <div className="chat-sidebar">
              <div className="chat-sidebar-heading">
                <h3>Inbox</h3>
                <span>{conversations.length}</span>
              </div>
              <label className="chat-search">
                <span className="sr-only">Search messages</span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m16 16 4 4" />
                </svg>
                <input
                  type="search"
                  placeholder="Search people"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <div className="chat-contacts">
                {filteredConversations.map((conversation) => (
                  <button
                    className={
                      "chat-contact" +
                      (selectedId === conversation.id ? " is-selected" : "")
                    }
                    type="button"
                    key={conversation.id}
                    onClick={() => openConversation(conversation.id)}
                  >
                    <span className="chat-contact-avatar">
                      <Avatar initials={conversation.initials} color={conversation.color} />
                      {conversation.online && <i />}
                    </span>
                    <span className="chat-contact-copy">
                      <span className="chat-contact-line">
                        <b>{conversation.name}</b>
                        <small>{conversation.time}</small>
                      </span>
                      <span className="chat-contact-preview">
                        {conversation.lastMessage}
                      </span>
                    </span>
                    {conversation.unread > 0 && (
                      <span className="chat-contact-unread">{conversation.unread}</span>
                    )}
                  </button>
                ))}
                {filteredConversations.length === 0 && (
                  <p className="chat-no-results">No conversations found.</p>
                )}
              </div>
            </div>

            {selectedConversation ? (
              <section className="chat-thread" aria-label={"Chat with " + selectedConversation.name}>
                <header className="chat-thread-header">
                  <button
                    className="chat-back"
                    type="button"
                    onClick={() => setSelectedId("")}
                  >
                    ← Chats
                  </button>
                  <span className="chat-thread-person">
                    <span className="chat-contact-avatar">
                      <Avatar initials={selectedConversation.initials} color={selectedConversation.color} small />
                      {selectedConversation.online && <i />}
                    </span>
                    <span>
                      <b>{selectedConversation.name}</b>
                      <small>
                        {selectedConversation.online ? "Active now" : selectedConversation.role}
                      </small>
                    </span>
                  </span>
                  <span className="chat-thread-mark" aria-hidden="true">•••</span>
                </header>

                <div className="chat-messages" aria-live="polite">
                  <div className="chat-day-label">Today</div>
                  {selectedConversation.messages.map((message) => (
                    <div
                      className={"chat-message-row " + (message.sender === "me" ? "mine" : "theirs")}
                      key={message.id}
                    >
                      {message.sender === "them" && (
                        <Avatar
                          initials={selectedConversation.initials}
                          color={selectedConversation.color}
                          small
                        />
                      )}
                      <div className="chat-message-content">
                        <div className="chat-bubble">{message.text}</div>
                        <time>{message.time}</time>
                      </div>
                    </div>
                  ))}
                  <div ref={messageEndRef} />
                </div>

                <form className="chat-composer" onSubmit={sendMessage}>
                  <textarea
                    ref={draftRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={"Message " + selectedConversation.name.split(" ")[0] + "..."}
                    rows={1}
                    aria-label="Write a message"
                  />
                  <div className="chat-composer-footer">
                    <span>Enter to send · Shift + Enter for a new line</span>
                    <button type="submit" disabled={!draft.trim()} aria-label="Send message">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m21 3-7.2 18-3.6-7.2L3 10.2 21 3Z" />
                        <path d="M10.2 13.8 15 9" />
                      </svg>
                    </button>
                  </div>
                </form>
              </section>
            ) : (
              <div className="chat-empty">
                <div className="chat-empty-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5a2.5 2.5 0 0 1-1-2z" />
                  </svg>
                </div>
                <h3>Your conversations</h3>
                <p>Choose a person to open your conversation.</p>
              </div>
            )}
          </div>

          <p className="chat-demo-note">
            Demo inbox · Messages are local to this session and are not delivered.
          </p>
        </section>
      )}
    </div>
  );
}
