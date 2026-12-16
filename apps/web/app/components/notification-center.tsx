import { useEffect, useState } from "react";

import { apiData, apiRequest } from "../lib/api";
import type { ApiUser } from "../lib/api";
import { useAuth } from "../lib/auth-context";

type NotificationItem = {
  id: string;
  type: string;
  entityId: string | null;
  createdAt: string;
  readAt: string | null;
  actor: Pick<ApiUser, "id" | "fullName" | "avatarUrl" | "headline"> | null;
};

type NotificationList = {
  items: NotificationItem[];
  nextCursor: string | null;
  unreadCount: number;
};

function notificationText(type: string): string {
  const labels: Record<string, string> = {
    FOLLOW: "started following you",
    POST_LIKE: "liked your post",
    COMMENT: "commented on a post",
    COMMENT_LIKE: "liked your comment",
    POST_RESHARE: "reshared your post",
    MESSAGE: "sent you a message",
  };
  return labels[type] ?? "interacted with you";
}

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return minutes + "m";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h";
  return Math.floor(hours / 24) + "d";
}

export function NotificationCenter() {
  const { user, socket } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;

    void apiData<NotificationList>("/notifications?limit=20")
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        setUnreadCount(result.unreadCount);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = (notification: NotificationItem) => {
      setItems((current) => [
        notification,
        ...current.filter((item) => item.id !== notification.id),
      ].slice(0, 30));
      setUnreadCount((count) => count + (notification.readAt ? 0 : 1));
    };

    socket.on("notification:new", handleNotification);
    return () => {
      socket.off("notification:new", handleNotification);
    };
  }, [socket]);

  const markRead = async (notification: NotificationItem) => {
    if (!notification.readAt) {
      try {
        await apiRequest("/notifications/" + notification.id + "/read", {
          method: "PATCH",
        });
        setItems((current) =>
          current.map((item) =>
            item.id === notification.id
              ? { ...item, readAt: new Date().toISOString() }
              : item,
          ),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        return;
      }
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest("/notifications/read-all", { method: "PATCH" });
      const readAt = new Date().toISOString();
      setItems((current) => current.map((item) => ({ ...item, readAt })));
      setUnreadCount(0);
    } catch {
      // Keep the unread state unchanged when the API request fails.
    }
  };

  if (!user) return null;

  return (
    <div className="notification-center">
      <button
        className="notification-launcher"
        type="button"
        aria-label={"Notifications" + (unreadCount ? ", " + unreadCount + " unread" : "")}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="notification-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && (
        <section className="notification-panel" aria-label="Notifications">
          <header className="notification-panel-head">
            <div>
              <b>Notifications</b>
              <small>{unreadCount ? unreadCount + " unread" : "You're all caught up"}</small>
            </div>
            <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0}>
              Mark all read
            </button>
          </header>

          <div className="notification-list">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                className={"notification-item" + (item.readAt ? "" : " is-unread")}
                onClick={() => void markRead(item)}
              >
                <span className="notification-avatar">
                  {(item.actor?.fullName ?? "W").slice(0, 1).toUpperCase()}
                </span>
                <span className="notification-copy">
                  <span>
                    <b>{item.actor?.fullName ?? "Someone"}</b> {notificationText(item.type)}
                  </span>
                  <small>{relativeTime(item.createdAt)}</small>
                </span>
                {!item.readAt && <i aria-label="Unread" />}
              </button>
            ))}
            {items.length === 0 && (
              <p className="notification-empty">No notifications yet.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
