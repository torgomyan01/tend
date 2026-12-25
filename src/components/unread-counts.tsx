"use client";

import { useSession } from "next-auth/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type UnreadCountsValue = {
  notificationUnread: number;
  messageUnread: number;
  setNotificationUnread: (count: number) => void;
  refreshNotifications: () => Promise<void>;
  refreshMessages: () => Promise<void>;
};

const UnreadCountsContext = createContext<UnreadCountsValue | null>(null);

const MESSAGE_POLL_MS = 12_000;
const NOTIFICATION_POLL_MS = 30_000;

export function UnreadCountsProvider({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const isLoggedIn = status === "authenticated";
  const [notificationUnread, setNotificationUnread] = useState(0);
  const [messageUnread, setMessageUnread] = useState(0);

  const refreshNotifications = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const res = await fetch("/api/account/notifications/unread-count", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { unreadCount?: number };
      setNotificationUnread(
        typeof data.unreadCount === "number" ? data.unreadCount : 0,
      );
    } catch {
      /* ignore */
    }
  }, [isLoggedIn]);

  const refreshMessages = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const res = await fetch("/api/messages/unread-count", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { unreadCount?: number };
      setMessageUnread(
        typeof data.unreadCount === "number" ? data.unreadCount : 0,
      );
    } catch {
      /* ignore */
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) {
      setNotificationUnread(0);
      setMessageUnread(0);
      return;
    }
    void refreshNotifications();
    void refreshMessages();
    const notificationId = window.setInterval(
      () => void refreshNotifications(),
      NOTIFICATION_POLL_MS,
    );
    const messageId = window.setInterval(
      () => void refreshMessages(),
      MESSAGE_POLL_MS,
    );
    return () => {
      window.clearInterval(notificationId);
      window.clearInterval(messageId);
    };
  }, [isLoggedIn, refreshMessages, refreshNotifications]);

  const value = useMemo(
    () => ({
      notificationUnread,
      messageUnread,
      setNotificationUnread,
      refreshNotifications,
      refreshMessages,
    }),
    [
      messageUnread,
      notificationUnread,
      refreshMessages,
      refreshNotifications,
    ],
  );

  return (
    <UnreadCountsContext.Provider value={value}>
      {children}
    </UnreadCountsContext.Provider>
  );
}

export function useUnreadCounts(): UnreadCountsValue {
  const value = useContext(UnreadCountsContext);
  if (!value) {
    return {
      notificationUnread: 0,
      messageUnread: 0,
      setNotificationUnread: () => undefined,
      refreshNotifications: async () => undefined,
      refreshMessages: async () => undefined,
    };
  }
  return value;
}
