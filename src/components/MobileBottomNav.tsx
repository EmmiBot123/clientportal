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
    const cls = `h-5 w-5 transition-transform duration-150 ${
      active ? "scale-110 text-emerald-600" : "text-slate-500"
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md lg:hidden"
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
              className={`relative flex min-h-[50px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 transition active:scale-95 ${
                active ? "bg-emerald-50/90 text-slate-900" : "text-slate-500"
              }`}
            >
              <div className="relative">
                {renderIcon(tab.icon, active)}
                {tab.badge && tab.badge > 0 ? (
                  <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                    {tab.badge > 9 ? "9+" : tab.badge}
                  </span>
                ) : null}
              </div>
              <span
                className={`text-[11px] tracking-tight ${
                  active ? "font-extrabold text-slate-900" : "font-semibold text-slate-500"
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
