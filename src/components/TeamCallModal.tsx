"use client";

import React, { useMemo, useState } from "react";
import { Phone, Search, Users, Video } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import type { OutgoingCallTarget } from "@/components/CallModal";
import type { OutgoingGroupCallRequest } from "@/components/GroupCallModal";
import type { AppUser, CallType, PcbProject } from "@/types/pcb";

interface TeamCallModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: AppUser;
  users: AppUser[];
  project?: PcbProject | null;
  clientProjects?: PcbProject[];
  onStartDirectCall: (target: OutgoingCallTarget) => void;
  onStartGroupCall: (req: OutgoingGroupCallRequest) => void;
}

const FALLBACK_PROJECT: PcbProject = {
  id: "general",
  title: "TraceSync Direct Call",
  description: "Direct engineering call",
  clientId: "general",
  clientName: "Team",
  clientEmail: "",
  pcbSpecs: {
    layers: "N/A",
    dimensionsMm: "N/A",
    thicknessMm: "1.6mm",
    surfaceFinish: "HASL",
    solderMask: "Green",
    quantity: 1,
    urgency: "Standard",
  },
  attachments: [],
  stage: "Request Submitted",
  assignedStaffId: null,
  assignedStaffName: null,
  stageHistory: [],
  createdAt: 0,
  updatedAt: 0,
};

export function TeamCallModal(props: TeamCallModalProps) {
  if (!props.open) return null;
  return (
    <TeamCallModalInner
      key={props.project?.id || "general"}
      {...props}
    />
  );
}

function TeamCallModalInner({
  open,
  onClose,
  currentUser,
  users,
  project,
  clientProjects,
  onStartDirectCall,
  onStartGroupCall,
}: TeamCallModalProps) {
  const [tab, setTab] = useState<"direct" | "group">("direct");
  const [roleSegment, setRoleSegment] = useState<"team" | "clients">("team");
  const [search, setSearch] = useState("");
  const [groupTitle, setGroupTitle] = useState(
    project ? `${project.title} Sync` : "TraceSync Engineering Sync"
  );
  const [groupCallType, setGroupCallType] = useState<CallType>("video");
  const [selectedUids, setSelectedUids] = useState<string[]>(() => {
    const initial: string[] = [];
    if (project?.clientId && project.clientId !== currentUser.uid) {
      initial.push(project.clientId);
    }
    if (project?.assignedStaffId && project.assignedStaffId !== currentUser.uid) {
      initial.push(project.assignedStaffId);
    }
    return initial;
  });

  const callableUsers = useMemo(() => {
    const isClient = currentUser.role === "client";
    const allowedStaffIds = new Set<string>();
    if (project?.assignedStaffId) {
      allowedStaffIds.add(project.assignedStaffId);
    } else if (clientProjects) {
      for (const p of clientProjects) {
        if (p.assignedStaffId) allowedStaffIds.add(p.assignedStaffId);
      }
    }

    const q = search.trim().toLowerCase();
    return users
      .filter((u) => u.uid !== currentUser.uid)
      .filter((u) => {
        if (project) {
          return (
            u.role === "admin" ||
            (Boolean(project.assignedStaffId) && u.uid === project.assignedStaffId) ||
            u.uid === project.clientId
          );
        }
        if (!isClient) return true;
        return u.role === "admin" || allowedStaffIds.has(u.uid);
      })
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q) ||
          (u.specialty || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order = { admin: 0, staff: 1, client: 2 };
        return order[a.role] - order[b.role] || a.name.localeCompare(b.name);
      });
  }, [users, currentUser.uid, currentUser.role, project, clientProjects, search]);

  const teamUsers = useMemo(
    () => callableUsers.filter((u) => u.role === "admin" || u.role === "staff"),
    [callableUsers]
  );
  const clientUsers = useMemo(
    () => callableUsers.filter((u) => u.role === "client"),
    [callableUsers]
  );
  const displayedUsers =
    currentUser.role === "client" || Boolean(project)
      ? callableUsers
      : roleSegment === "team"
      ? teamUsers
      : clientUsers;
  const toggleUid = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleDirect = (targetUser: AppUser, callType: CallType) => {
    onStartDirectCall({
      project: project || FALLBACK_PROJECT,
      calleeUid: targetUser.uid,
      calleeName: targetUser.name,
      callType,
    });
    onClose();
  };

  const handleGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUids.length === 0) return;
    onStartGroupCall({
      project: project || null,
      title: groupTitle.trim() || "TraceSync Engineering Sync",
      invitedUids: selectedUids,
      callType: groupCallType,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Call Directory & Group Calls"
      subtitle={
        project
          ? `Call team members or start a multi-party room for ${project.title}.`
          : "Call any Admin, Staff engineer, or Client 1-on-1 or start a group call."
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="cred-tab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "direct"}
            onClick={() => setTab("direct")}
            className={`cred-tab-pill flex-1 ${tab === "direct" ? "is-active" : ""}`}
          >
            1-on-1 Call
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "group"}
            onClick={() => setTab("group")}
            className={`cred-tab-pill flex-1 ${tab === "group" ? "is-active" : ""}`}
          >
            Create Group Call
          </button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, role (admin/staff/client), or specialty..."
            className="aron-input pl-9"
          />
        </div>

        {currentUser.role !== "client" && !project ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRoleSegment("team")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                roleSegment === "team"
                  ? "bg-slate-900 text-white"
                  : "border border-[var(--border-col)] bg-white text-slate-600 hover:text-slate-900"
              }`}
            >
              Staff &amp; Admin ({teamUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setRoleSegment("clients")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                roleSegment === "clients"
                  ? "bg-slate-900 text-white"
                  : "border border-[var(--border-col)] bg-white text-slate-600 hover:text-slate-900"
              }`}
            >
              Clients ({clientUsers.length})
            </button>
          </div>
        ) : null}

        {tab === "direct" ? (
          <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {displayedUsers.length === 0 ? (
              <li className="rounded-xl border border-dashed border-[var(--border-col)] p-6 text-center text-xs text-[var(--fg-muted)]">
                No matching users found.
              </li>
            ) : (
              displayedUsers.map((u) => (
                <li
                  key={u.uid}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{u.name}</span>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-500">
                        {u.role}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                          u.availability === "in_call"
                            ? "bg-amber-500/15 text-amber-500"
                            : u.availability === "busy"
                            ? "bg-red-500/15 text-red-400"
                            : "bg-emerald-500/10 text-emerald-400"
                        }`}
                      >
                        {(u.availability || "available").replace("_", " ")}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--fg-muted)]">
                      {u.specialty ? `${u.specialty} • ` : ""}
                      {u.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDirect(u, "audio")}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-semibold hover:border-emerald-500"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                      Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDirect(u, "video")}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                      Video
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        ) : (
          <form onSubmit={handleGroupSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Group Call Title
              </label>
              <input
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="e.g. Schematic Review with Admin & Staff"
                className="aron-input"
                required
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold">Call Mode:</span>
              <button
                type="button"
                onClick={() => setGroupCallType("video")}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                  groupCallType === "video"
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                    : "border-[var(--border-col)] text-[var(--fg-muted)]"
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                Video &amp; Screen Share
              </button>
              <button
                type="button"
                onClick={() => setGroupCallType("audio")}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                  groupCallType === "audio"
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                    : "border-[var(--border-col)] text-[var(--fg-muted)]"
                }`}
              >
                <Phone className="h-3.5 w-3.5" />
                Voice Only
              </button>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold">
                Select Participants ({selectedUids.length} selected):
              </p>
              <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {displayedUsers.map((u) => {
                  const checked = selectedUids.includes(u.uid);
                  return (
                    <li key={u.uid}>
                      <label
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                          checked
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-[var(--border-col)] bg-[var(--card-muted)]/30 hover:border-[var(--brand)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUid(u.uid)}
                            className="h-4 w-4 accent-emerald-600"
                          />
                          <span className="truncate font-semibold">{u.name}</span>
                          {u.specialty ? (
                            <span className="hidden truncate text-[var(--fg-muted)] sm:inline">
                              • {u.specialty}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 rounded bg-[var(--card-muted)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-500">
                          {u.role}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>

            <button
              type="submit"
              disabled={selectedUids.length === 0}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Start Group Call ({selectedUids.length + 1} members)
            </button>
          </form>
        )}
      </div>
    </ModalDialog>
  );
}
