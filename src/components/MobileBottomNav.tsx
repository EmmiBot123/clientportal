"use client";

import React from "react";
import { Bell, FolderKanban, MessageSquare, Phone, Users } from "lucide-react";

export interface MobileNavTab {
  id: string;
  label: string;
  icon: "projects" | "team" | "standup" | "calls" | "alerts";
  badge?: number;
}

interface MobileBottomNavProps {
  tabs: MobileNavTab[];
  activeTab: string;
  onSelect: (id: string) => void;
}

export function MobileBottomNav({
  tabs,
  activeTab,
  onSelect,
}: MobileBottomNavProps) {
  const renderIcon = (icon: MobileNavTab["icon"], active: boolean) => {
    const cls = `h-[19px] w-[19px] transition-transform duration-150 ${
      active ? "text-slate-900" : "text-slate-500"
    }`;
    switch (icon) {
      case "projects":
        return <FolderKanban className={cls} aria-hidden="true" />;
      case "team":
        return <Users className={cls} aria-hidden="true" />;
      case "standup":
        return <MessageSquare className={cls} aria-hidden="true" />;
      case "calls":
        return <Phone className={cls} aria-hidden="true" />;
      case "alerts":
        return <Bell className={cls} aria-hidden="true" />;
    }
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-2 py-1.5">
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelect(tab.id)}
              className="relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 px-1 py-1 transition active:scale-95"
            >
              <div
                className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                  active ? "bg-slate-200/80" : "bg-transparent"
                }`}
              >
                {renderIcon(tab.icon, active)}
                {tab.badge && tab.badge > 0 ? (
                  <span className="absolute right-2.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                    {tab.badge > 9 ? "9+" : tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={`text-[11px] tracking-tight ${
                  active ? "font-extrabold text-slate-900" : "font-medium text-slate-500"
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
