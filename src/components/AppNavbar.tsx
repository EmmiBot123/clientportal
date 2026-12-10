"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BellRing,
  CheckCheck,
  Cpu,
  Download,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { FirstLoginPasswordModal } from "@/components/FirstLoginPasswordModal";
import { APK_DOWNLOAD_URL } from "@/lib/app-links";
import { getDashboardRoute } from "@/lib/role-routing";
import { registerWebPushToken, showSystemNotification } from "@/lib/web-push";
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
  updateUserAvailability,
} from "@/lib/pcb-service";
import type { AppNotification, UserAvailability, UserRole } from "@/types/pcb";

const NAV_ITEMS = [
  { href: "/client", label: "Client Portal", icon: Cpu },
  { href: "/staff", label: "Staff Workspace", icon: Wrench },
  { href: "/admin", label: "Admin Console", icon: ShieldCheck },
];

export function AppNavbar() {
  const pathname = usePathname();
  const { user, isDemoMode, switchDemoRoleQuick, signOut } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toastNotif, setToastNotif] = useState<AppNotification | null>(null);
  const [isWide, setIsWide] = useState(true);
  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "default"
  );

  const headerRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initializedNotifsRef = useRef(false);
  const menuId = useId();
  const notifPopoverId = useId();

  useEffect(() => {
    if (user?.uid && !isDemoMode) {
      void registerWebPushToken(user.uid, false).then((ok) => {
        if (ok && typeof window !== "undefined" && "Notification" in window) {
          setPushPerm(window.Notification.permission);
        }
      });
    }
  }, [user?.uid, isDemoMode]);

  useEffect(() => {
    initializedNotifsRef.current = false;
    seenNotifIdsRef.current = new Set();

    return subscribeNotifications(user, (items) => {
      setNotifications(items);

      if (!initializedNotifsRef.current) {
        initializedNotifsRef.current = true;
        items.forEach((n) => seenNotifIdsRef.current.add(n.id));
        return;
      }

      const fresh = items.find(
        (n) => !n.read && !seenNotifIdsRef.current.has(n.id)
      );
      items.forEach((n) => seenNotifIdsRef.current.add(n.id));

      if (fresh) {
        setToastNotif(fresh);
        void showSystemNotification(
          fresh.title,
          fresh.body,
          fresh.type === "incoming_call"
        );
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.role]);

  useEffect(() => {
    if (!toastNotif) return;
    const t = window.setTimeout(() => setToastNotif(null), 6000);
    return () => window.clearTimeout(t);
  }, [toastNotif]);

  useEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) return;

    let lastWidth = 0;

    const measure = () => {
      header.classList.add("is-measuring");
      const wasWide = header.classList.contains("is-wide");
      header.classList.add("is-wide");
      menu.removeAttribute("popover");

      const fits = inner.scrollWidth <= inner.clientWidth;

      if (!fits) {
        header.classList.remove("is-wide");
        menu.setAttribute("popover", "auto");
      } else {
        header.classList.add("is-wide");
        menu.removeAttribute("popover");
      }

      if (wasWide !== fits) {
        setIsWide(fits);
      }

      requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    measure();

    const ro = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width || inner.clientWidth;
      if (header.classList.contains("is-wide") || nextWidth > lastWidth) {
        lastWidth = nextWidth;
        measure();
      } else {
        lastWidth = nextWidth;
      }
    });

    ro.observe(header);
    ro.observe(menu);
    return () => ro.disconnect();
  }, [user, isDemoMode]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (isDemoMode) return true;
    if (!user) return item.href === "/";
    return item.href === getDashboardRoute(user.role);
  });

  return (
    <header
      ref={headerRef}
      className={`site-header !bg-[#F2F4F7] lg:!bg-white ${isWide ? "is-wide" : ""}`}
    >
      <div ref={innerRef} className="header-inner">
        <Link
          href={user && !isDemoMode ? getDashboardRoute(user.role) : "/"}
          className="inline-flex items-center gap-2.5 text-sm font-extrabold tracking-tight text-slate-900"
        >
          {user && !isDemoMode ? (
            <span className="inline-flex items-center gap-2 lg:hidden">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                {user.role === "admin"
                  ? "Admin"
                  : user.role === "staff"
                    ? "Staff"
                    : "Projects"}
              </span>
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-white">
                {user.role === "admin"
                  ? "CONSOLE"
                  : user.role === "staff"
                    ? "DESK"
                    : "CLIENT"}
              </span>
            </span>
          ) : null}
          <span
            className={`items-center gap-2.5 ${
              user && !isDemoMode ? "hidden lg:inline-flex" : "inline-flex"
            }`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 shadow-sm">
              <svg
                viewBox="0 0 32 32"
                className="h-5 w-5"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M7 9.5H18L23 14.5V22.5"
                  stroke="#ffffff"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 22.5V16.5H15L18 19.5"
                  stroke="#10B981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="7" cy="9.5" r="2.2" fill="#ffffff" />
                <circle cx="23" cy="22.5" r="2.2" fill="#ffffff" />
                <circle cx="9" cy="22.5" r="2.4" fill="#10B981" />
                <circle cx="18" cy="19.5" r="2.4" fill="#10B981" />
              </svg>
            </span>
            <span>TraceSync</span>
          </span>
        </Link>

        {isDemoMode || !user ? (
          <nav className="site-nav flex items-center gap-2" aria-label="Primary">
            <button
              type="button"
              className="menu-button inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 text-sm font-medium"
              popoverTarget={menuId}
              popoverTargetAction="toggle"
              aria-controls={menuId}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
              <span>Menu</span>
            </button>

            <ul ref={menuRef} id={menuId} className="site-menu">
              {visibleNavItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className="nav-link-item w-full"
                    >
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : (
          <div ref={menuRef as unknown as React.RefObject<HTMLDivElement>} className="hidden" />
        )}

        <div className="flex items-center gap-2">
          {isDemoMode ? (
            <div
              className="hidden sm:flex items-center gap-1 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] p-1"
              role="group"
              aria-label="Demo role switcher"
            >
              {(["client", "staff", "admin"] as UserRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => switchDemoRoleQuick(role)}
                  aria-pressed={user?.role === role}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold capitalize transition ${
                    user?.role === role
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          ) : null}

          <a
            href={APK_DOWNLOAD_URL}
            download="TraceSync.apk"
            target="_blank"
            rel="noopener noreferrer"
            title="Download Android App (.apk)"
            className="hidden min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-col)] bg-[var(--card)] px-3 text-xs font-semibold transition hover:bg-[var(--card-muted)] lg:inline-flex"
          >
            <Download className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            <span>Android APK</span>
          </a>

          {user ? (
            <div className="relative">
              <button
                type="button"
                popoverTarget={notifPopoverId}
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-200/60 lg:min-h-[44px] lg:min-w-[44px] lg:rounded-xl lg:border lg:border-[var(--border-col)] lg:bg-[var(--card)]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-slate-950">
                    {unreadCount}
                  </span>
                ) : null}
              </button>

              <div
                id={notifPopoverId}
                popover="auto"
                className="fixed inset-auto right-4 top-16 w-[min(92dvw,23rem)] rounded-2xl border border-[var(--border-col)] bg-[var(--card)] p-3 text-[var(--fg)] shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-col)] pb-2">
                  <span className="text-sm font-semibold">
                    Notifications ({user.role})
                  </span>
                  <div className="flex items-center gap-2">
                    {!isDemoMode && pushPerm !== "granted" ? (
                      <button
                        type="button"
                        onClick={() => {
                          void registerWebPushToken(user.uid, true).then(() => {
                            if (typeof window !== "undefined" && "Notification" in window) {
                              setPushPerm(window.Notification.permission);
                            }
                          });
                        }}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        Enable Alerts
                      </button>
                    ) : null}
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead(notifications)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500 hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                      </button>
                    ) : null}
                  </div>
                </div>
                <ul className="aron-scroll mt-2 max-h-80 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <li className="py-6 text-center text-xs text-[var(--fg-muted)]">
                      No notifications yet.
                    </li>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => void markNotificationRead(n.id)}
                          className={`w-full rounded-xl border p-2.5 text-start transition ${
                            n.read
                              ? "border-[var(--border-col)] bg-[var(--card)] opacity-75"
                              : "border-emerald-500/40 bg-emerald-500/10"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">{n.title}</span>
                            {!n.read ? (
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-[var(--fg-muted)]">{n.body}</p>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          ) : null}

          {user ? (
            <div className="flex items-center gap-2">
              {user.role === "staff" || user.role === "admin" ? (
                <select
                  aria-label="Availability status"
                  value={user.availability || "available"}
                  onChange={(e) =>
                    void updateUserAvailability(
                      user.uid,
                      e.target.value as UserAvailability
                    ).catch(() => {})
                  }
                  className="inline-flex min-h-[36px] rounded-full border border-slate-200 bg-slate-100/90 px-2.5 text-xs font-bold text-slate-800 lg:min-h-[40px] lg:rounded-xl"
                >
                  <option value="available">● Ready</option>
                  <option value="in_call">● In Call</option>
                  <option value="busy">● Busy</option>
                </select>
              ) : null}
              <Link
                href={isDemoMode ? "/auth" : getDashboardRoute(user.role)}
                className="hidden md:inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-3 text-xs font-medium"
              >
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
                  style={{ backgroundColor: user.avatarColor }}
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[8rem] truncate">{user.name}</span>
              </Link>
              {!isDemoMode ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label="Sign out"
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-slate-700 hover:bg-slate-200/60 lg:min-h-[44px] lg:min-w-[44px] lg:rounded-xl lg:border lg:border-[var(--border-col)]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : (
            <Link
              href="/auth"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>

      {toastNotif ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 top-20 z-50 flex w-[min(92vw,23rem)] items-start gap-3 rounded-2xl border border-emerald-500/50 bg-[var(--card)] p-3.5 shadow-2xl"
        >
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
            <BellRing className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold">{toastNotif.title}</p>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{toastNotif.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastNotif(null)}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 text-[var(--fg-muted)] hover:bg-[var(--card-muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <FirstLoginPasswordModal />
    </header>
  );
}
