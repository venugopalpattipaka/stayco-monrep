import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { notificationLink } from "@/utils/notificationLink";

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  status: "read" | "unread";
  path?: string;
  createdAt?: { toDate?: () => Date };
};

export function NotificationCenter({ admin = false }: { admin?: boolean }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const userId = user?.uid ?? null;

  useEffect(() => {
    if (!firestore || !userId) {
      setItems((prev) => (prev.length ? [] : prev));
      return;
    }
    return onSnapshot(
      query(
        collection(firestore, "notifications"),
        where("userId", "==", userId),
        orderBy("createdAt", "desc"),
        limit(20),
      ),
      (snapshot) =>
        setItems(
          snapshot.docs.map((item) => {
            const data = item.data();
            return {
              id: item.id,
              title: String(data.title ?? "Notification"),
              body: String(data.body ?? ""),
              path: notificationLink(data.url),
              status: data.status === "read" ? "read" : "unread",
              createdAt: data.createdAt as NotificationItem["createdAt"],
            };
          }),
        ),
      () => setItems([]),
    );
  }, [userId]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!user) return null;
  const unread = items.filter((item) => item.status === "unread");
  const markRead = async (id: string) => {
    if (!firestore) return;
    await updateDoc(doc(firestore, "notifications", id), {
      status: "read",
      updatedAt: serverTimestamp(),
    });
  };
  const markAllRead = async () => Promise.all(unread.map((item) => markRead(item.id)));
  const tone = admin
    ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
    : "border-[var(--color-border-strong)] bg-white text-[var(--color-navy)] hover:bg-[var(--color-surface)]";

  return (
    <div ref={menuRef} className="relative z-[60]">
      <button
        type="button"
        onClick={() => setOpen((visible) => !visible)}
        aria-label={`Notifications${unread.length ? ` (${unread.length} unread)` : ""}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`focus-ring relative inline-flex h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold ${tone}`}
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-4 w-4 fill-none stroke-current stroke-[1.8]"
        >
          <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        <span className="hidden lg:inline">Notifications</span>
        {unread.length ? (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--color-navy)] px-1 text-[10px] text-white">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <section
          role="menu"
          aria-label="Notifications"
          className="fixed inset-x-3 top-[calc(100%+0.5rem)] z-[70] w-auto overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:inset-x-auto sm:absolute sm:right-0 sm:top-[calc(100%+0.5rem)] sm:w-[22rem]"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="font-semibold text-[var(--color-navy)]">Notifications</p>
              <p className="text-xs text-slate-500">
                {unread.length ? `${unread.length} unread` : "You're all caught up"}
              </p>
            </div>
            {unread.length ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="focus-ring rounded text-xs font-semibold text-[var(--color-navy)] underline underline-offset-4"
              >
                Mark all read
              </button>
            ) : null}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length ? (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (item.status === "unread") void markRead(item.id);
                    if (item.path) {
                      setOpen(false);
                      navigate(item.path);
                    }
                  }}
                  className={`block w-full border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${item.status === "unread" ? "bg-amber-50/45" : ""}`}
                >
                  <p className="text-sm font-semibold text-[var(--color-navy)]">{item.title}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{item.body}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {item.createdAt?.toDate?.().toLocaleString() ?? "Just now"}
                  </p>
                </button>
              ))
            ) : (
              <p className="px-4 py-8 text-center text-sm text-slate-500">No notifications yet.</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
