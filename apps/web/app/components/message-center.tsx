import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";

import { apiData, apiRequest } from "../lib/api";
import type { ApiUser } from "../lib/api";
import { useAuth } from "../lib/auth-context";

type Participant = Pick<ApiUser, "id" | "fullName" | "headline" | "avatarUrl">;

type ApiMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  createdAt: string;
  editedAt?: string | null;
  sender: Participant;
};

type ApiConversation = {
  id: string;
  type: string;
  createdAt: string;
  lastMessageAt: string | null;
  participant: Participant | null;
  lastMessage: ApiMessage | null;
  unreadCount: number;
};

type ConversationPage = {
  items: ApiConversation[];
  nextCursor: string | null;
};

type MessagePage = {
  items: ApiMessage[];
  nextCursor: string | null;
};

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
  avatarUrl?: string | null;
  role: string;
  unread: number;
  lastMessage: string;
  time: string;
  messages: ChatMessage[];
  messagesLoaded: boolean;
};

const avatarColors = ["#8a3b12", "#2b5f75", "#57436e", "#245f55", "#7a2f4e", "#6e5312"];

function initialsFor(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "W";
}

function colorFor(id: string): string {
  let value = 0;
  for (let index = 0; index < id.length; index += 1) value = (value + id.charCodeAt(index)) % avatarColors.length;
  return avatarColors[value];
}

function displayTime(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  return date.toDateString() === now.toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function mapMessage(message: ApiMessage, currentUserId: string): ChatMessage {
  return {
    id: message.id,
    sender: message.senderId === currentUserId ? "me" : "them",
    text: message.content,
    time: displayTime(message.createdAt),
  };
}

function mapConversation(row: ApiConversation): Conversation {
  const person = row.participant;
  const name = person?.fullName ?? "Conversation";
  const latestText = row.lastMessage?.content ?? "Start the conversation";
  const latestTime = row.lastMessage?.createdAt ?? row.lastMessageAt ?? row.createdAt;
  return {
    id: row.id,
    name,
    initials: initialsFor(name),
    color: colorFor(person?.id ?? row.id),
    avatarUrl: person?.avatarUrl,
    role: person?.headline ?? "Workbench member",
    unread: row.unreadCount ?? 0,
    lastMessage: latestText,
    time: displayTime(latestTime),
    messages: [],
    messagesLoaded: false,
  };
}

function Avatar({
  initials,
  color,
  avatarUrl,
  small = false,
}: {
  initials: string;
  color: string;
  avatarUrl?: string | null;
  small?: boolean;
}) {
  return (
    <div className={"avatar chat-avatar" + (small ? " chat-avatar-small" : "")} style={{ "--c": color } as CSSProperties} aria-hidden="true">
      {avatarUrl ? <img src={avatarUrl} alt="" /> : initials}
    </div>
  );
}

type MessageCenterProps = {
  startConversationWith?: string | null;
  onConversationStarted?: () => void;
};

export function MessageCenter({ startConversationWith, onConversationStarted }: MessageCenterProps) {
  const { user, socket } = useAuth();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [error, setError] = useState("");
  const messageEndRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const joinedRoomsRef = useRef<Set<string>>(new Set());

  const selectedConversation = conversations.find((conversation) => conversation.id === selectedId);

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter((conversation) =>
      (conversation.name + " " + conversation.role + " " + conversation.lastMessage).toLowerCase().includes(query),
    );
  }, [conversations, search]);

  const loadConversations = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError("");
    try {
      const page = await apiData<ConversationPage>("/conversations?limit=50");
      const mapped = page.items.map(mapConversation);
      setConversations(mapped);
      setSelectedId((current) => current && mapped.some((conversation) => conversation.id === current)
        ? current
        : mapped[0]?.id ?? "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setConversations([]);
      setSelectedId("");
      return;
    }
    void loadConversations();
  }, [user?.id, loadConversations]);

  useEffect(() => {
    if (!startConversationWith || !user?.id) return;
    let active = true;

    void (async () => {
      setError("");
      try {
        const result = await apiData<{ conversation: { id: string } }>("/conversations", {
          method: "POST",
          body: { participantId: startConversationWith },
        });
        if (!active) return;
        await loadConversations();
        if (!active) return;
        setSelectedId(result.conversation.id);
        setOpen(true);
        onConversationStarted?.();
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Could not start this conversation.");
      }
    })();

    return () => { active = false; };
  }, [startConversationWith, user?.id, loadConversations, onConversationStarted]);


  useEffect(() => {
    if (!open || !selectedId) return;
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [open, selectedId, selectedConversation?.messages.length]);

  useEffect(() => {
    if (!open || !selectedId || !user?.id) return;
    draftRef.current?.focus();
    void apiRequest("/conversations/" + selectedId + "/read", { method: "POST" })
      .then(() => setConversations((current) => current.map((conversation) =>
        conversation.id === selectedId ? { ...conversation, unread: 0 } : conversation,
      )))
      .catch(() => undefined);
  }, [open, selectedId, user?.id]);

  useEffect(() => {
    if (!open || !selectedId || !user) return;
    let active = true;
    setConversations((current) => current.map((conversation) =>
      conversation.id === selectedId ? { ...conversation, messagesLoaded: false } : conversation,
    ));

    void apiData<MessagePage>("/conversations/" + selectedId + "/messages?limit=50")
      .then((page) => {
        if (!active) return;
        const messages = page.items.map((message) => mapMessage(message, user.id));
        setConversations((current) => current.map((conversation) =>
          conversation.id === selectedId
            ? { ...conversation, messages, messagesLoaded: true, unread: 0 }
            : conversation,
        ));
        socket?.emit("conversation:join", { conversationId: selectedId });
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not load messages.");
      });

    return () => { active = false; };
  }, [open, selectedId, user?.id, socket]);

  useEffect(() => {
    if (!socket) return;
    const handleNewMessage = (message: ApiMessage) => {
      const mapped = mapMessage(message, user?.id ?? "");
      setConversations((current) => current.map((conversation) => {
        if (conversation.id !== message.conversationId) return conversation;
        const exists = conversation.messages.some((item) => item.id === message.id);
        const isCurrent = open && selectedId === conversation.id;
        return {
          ...conversation,
          lastMessage: message.content,
          time: displayTime(message.createdAt),
          unread: isCurrent || message.senderId === user?.id ? 0 : conversation.unread + 1,
          messages: exists ? conversation.messages : [...conversation.messages, mapped],
        };
      }));
    };
    const handleDeleted = (event: { conversationId: string; messageId: string }) => {
      setConversations((current) => current.map((conversation) => conversation.id === event.conversationId
        ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== event.messageId) }
        : conversation));
    };
    const handleUpdated = (message: ApiMessage) => {
      setConversations((current) => current.map((conversation) => conversation.id === message.conversationId
        ? { ...conversation, messages: conversation.messages.map((item) => item.id === message.id ? mapMessage(message, user?.id ?? "") : item) }
        : conversation));
    };
    const handleRead = (event: { conversationId: string; userId: string }) => {
      if (event.userId !== user?.id) return;
      setConversations((current) => current.map((conversation) => conversation.id === event.conversationId
        ? { ...conversation, unread: 0 }
        : conversation));
    };
    const handleTyping = (event: { conversationId: string; userId: string }) => {
      if (event.conversationId !== selectedId || event.userId === user?.id) return;
      setTypingUser(event.userId);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => setTypingUser(null), 1800);
    };
    const handleTypingStop = () => setTypingUser(null);

    socket.on("message:new", handleNewMessage);
    socket.on("message:deleted", handleDeleted);
    socket.on("message:updated", handleUpdated);
    socket.on("message:read", handleRead);
    socket.on("typing:start", handleTyping);
    socket.on("typing:stop", handleTypingStop);

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("message:deleted", handleDeleted);
      socket.off("message:updated", handleUpdated);
      socket.off("message:read", handleRead);
      socket.off("typing:start", handleTyping);
      socket.off("typing:stop", handleTypingStop);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [socket, user?.id, open, selectedId]);

  useEffect(() => {
    if (!socket) return;
    const joinAllRooms = () => {
      for (const conversation of conversations) {
        socket.emit("conversation:join", { conversationId: conversation.id });
      }
    };
    socket.on("connect", joinAllRooms);
    if (socket.connected) joinAllRooms();

    const currentIds = new Set(conversations.map((conversation) => conversation.id));
    for (const id of currentIds) {
      if (!joinedRoomsRef.current.has(id)) {
        socket.emit("conversation:join", { conversationId: id });
        joinedRoomsRef.current.add(id);
      }
    }
    for (const id of joinedRoomsRef.current) {
      if (!currentIds.has(id)) {
        socket.emit("conversation:leave", { conversationId: id });
        joinedRoomsRef.current.delete(id);
      }
    }
    return () => {
      socket.off("connect", joinAllRooms);
      // Rooms are left by the server when the socket disconnects.
    };
  }, [socket, conversations.map((conversation) => conversation.id).join("|")]);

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

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !selectedId || sending) return;
    setSending(true);
    setError("");
    socket?.emit("typing:stop", { conversationId: selectedId });
    try {
      const result = await apiData<{ message: ApiMessage }>("/conversations/" + selectedId + "/messages", {
        method: "POST",
        body: { content: text },
      });
      const message = mapMessage(result.message, user?.id ?? "");
      setConversations((current) => current.map((conversation) => {
        if (conversation.id !== selectedId) return conversation;
        const exists = conversation.messages.some((item) => item.id === message.id);
        return {
          ...conversation,
          lastMessage: text,
          time: displayTime(result.message.createdAt),
          messages: exists ? conversation.messages : [...conversation.messages, message],
        };
      }));
      setDraft("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!selectedId || !socket) return;
    socket.emit("typing:start", { conversationId: selectedId });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit("typing:stop", { conversationId: selectedId });
    }, 1200);
  };

  const unreadTotal = conversations.reduce((total, conversation) => total + conversation.unread, 0);

  if (!user) return null;

  return (
    <div className="message-center">
      <button
        ref={launcherRef}
        className="message-launcher"
        type="button"
        aria-expanded={open}
        aria-controls="workbench-chat-window"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next && conversations.length === 0) void loadConversations();
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5a2.5 2.5 0 0 1-1-2z" />
          <path d="M8 8h8M8 12h5" />
        </svg>
        <span>Messages</span>
        {unreadTotal > 0 && <span className="message-unread">{unreadTotal > 99 ? "99+" : unreadTotal}</span>}
      </button>

      {open && (
        <section className="chat-window" id="workbench-chat-window" role="dialog" aria-label="Messages">
          <header className="chat-topbar">
            <div><h2>Messages</h2><p>Workspace conversations</p></div>
            <button className="chat-close" type="button" aria-label="Close messages" onClick={() => setOpen(false)}>×</button>
          </header>

          <div className={"chat-layout" + (selectedId ? " chat-has-selection" : "")}>
            <div className="chat-sidebar">
              <div className="chat-sidebar-heading"><h3>Inbox</h3><span>{conversations.length}</span></div>
              <label className="chat-search">
                <span className="sr-only">Search messages</span>
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg>
                <input type="search" placeholder="Search people" value={search} onChange={(event) => setSearch(event.target.value)} />
              </label>
              <div className="chat-contacts">
                {filteredConversations.map((conversation) => (
                  <button className={"chat-contact" + (selectedId === conversation.id ? " is-selected" : "")} type="button" key={conversation.id} onClick={() => { setSelectedId(conversation.id); setError(""); }}>
                    <span className="chat-contact-avatar">
                      <Avatar initials={conversation.initials} color={conversation.color} avatarUrl={conversation.avatarUrl} />
                    </span>
                    <span className="chat-contact-copy">
                      <span className="chat-contact-line"><b>{conversation.name}</b><small>{conversation.time}</small></span>
                      <span className="chat-contact-preview">{conversation.lastMessage}</span>
                    </span>
                    {conversation.unread > 0 && <span className="chat-contact-unread">{conversation.unread}</span>}
                  </button>
                ))}
                {!loading && filteredConversations.length === 0 && <p className="chat-no-results">{search ? "No conversations found." : "No conversations yet. Start a conversation from a member profile."}</p>}
                {loading && <p className="chat-no-results">Loading conversations…</p>}
              </div>
            </div>

            {selectedConversation ? (
              <section className="chat-thread" aria-label={"Chat with " + selectedConversation.name}>
                <header className="chat-thread-header">
                  <button className="chat-back" type="button" onClick={() => setSelectedId("")}>← Chats</button>
                  <span className="chat-thread-person">
                    <span className="chat-contact-avatar"><Avatar initials={selectedConversation.initials} color={selectedConversation.color} avatarUrl={selectedConversation.avatarUrl} small /></span>
                    <span><b>{selectedConversation.name}</b><small>{selectedConversation.role}</small></span>
                  </span>
                  <span className="chat-thread-mark" aria-hidden="true">•••</span>
                </header>

                <div className="chat-messages" aria-live="polite">
                  <div className="chat-day-label">Conversation</div>
                  {!selectedConversation.messagesLoaded && <p className="soft chat-loading">Loading messages…</p>}
                  {selectedConversation.messages.map((message) => (
                    <div className={"chat-message-row " + (message.sender === "me" ? "mine" : "theirs")} key={message.id}>
                      {message.sender === "them" && <Avatar initials={selectedConversation.initials} color={selectedConversation.color} avatarUrl={selectedConversation.avatarUrl} small />}
                      <div className="chat-message-content"><div className="chat-bubble">{message.text}</div><time>{message.time}</time></div>
                    </div>
                  ))}
                  {typingUser && <p className="chat-typing">Typing…</p>}
                  <div ref={messageEndRef} />
                </div>

                <form className="chat-composer" onSubmit={(event) => void sendMessage(event)}>
                  <textarea
                    ref={draftRef}
                    value={draft}
                    onChange={(event) => handleDraftChange(event.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={"Message " + selectedConversation.name.split(" ")[0] + "…"}
                    rows={1}
                    aria-label="Write a message"
                  />
                  <div className="chat-composer-footer">
                    <span>Enter to send · Shift + Enter for a new line</span>
                    <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-7.2 18-3.6-7.2L3 10.2 21 3Z" /><path d="M10.2 13.8 15 9" /></svg>
                    </button>
                  </div>
                </form>
              </section>
            ) : (
              <div className="chat-empty">
                <div className="chat-empty-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5a2.5 2.5 0 0 1-1-2z" /></svg></div>
                <h3>Your conversations</h3>
                <p>Choose a person to open your conversation.</p>
              </div>
            )}
          </div>
          {error && <p className="chat-error" role="alert">{error}</p>}
          <p className="chat-demo-note">Messages are delivered to your Workbench conversations.</p>
        </section>
      )}
    </div>
  );
}
