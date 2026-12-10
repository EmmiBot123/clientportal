"use client";

import React from "react";
import { Bell, CheckCheck } from "lucide-react";
import type { AppNotification } from "@/types/pcb";

interface MobileAlertsViewProps {
  notifications: AppNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenProject?: (projectId: string) => void;
}

export function MobileAlertsView({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenProject,
}: MobileAlertsViewProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <section className="cred-detail-enter space-y-3 lg:hidden">
      <div className="flex items-center justify-between">
        <div>
          <span className="cred-kicker text-emerald-700">Live Updates</span>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
            Alerts ({unreadCount} unread)
          </h2>
        </div>
        {unreadCount > 0 ? (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Mark all read
          </button>
        ) : null}
      </div>

      {notifications.length === 0 ? (
        <div className="cred-card flex flex-col items-center justify-center p-10 text-center">
          <Bell className="h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">All caught up</p>
          <p className="mt-1 text-xs text-slate-500">
            Stage updates, messages, and call alerts will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.slice(0, 30).map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                if (!n.read) onMarkRead(n.id);
                if (n.projectId && onOpenProject) onOpenProject(n.projectId);
              }}
              className={`cred-card cred-project-tile w-full p-4 text-start ${
                n.read ? "opacity-75" : "!border-emerald-300 bg-emerald-50/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!n.read ? (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                  ) : null}
                  <span className="text-sm font-bold text-slate-900">{n.title}</span>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-slate-400">
                  {new Date(n.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.body}</p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
