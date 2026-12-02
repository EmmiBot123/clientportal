"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CircuitBoard,
  Image as ImageIcon,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  UserCheck,
  Users,
  Video,
} from "lucide-react";
import { AppNavbar } from "@/components/AppNavbar";
import { AttachmentList } from "@/components/AttachmentList";
import { CallHistoryList } from "@/components/CallHistoryList";
import { CallModal, type OutgoingCallTarget } from "@/components/CallModal";
import { DemoBanner } from "@/components/DemoBanner";
import { DfmChecklistCard } from "@/components/DfmChecklistCard";
import { GroupCallModal, type OutgoingGroupCallRequest } from "@/components/GroupCallModal";
import { ImageGalleryModal } from "@/components/ImageGalleryModal";
import { MeetingScheduler } from "@/components/MeetingScheduler";
import { PcbRequestForm, type PcbRequestTemplate } from "@/components/PcbRequestForm";
import { ProjectChat } from "@/components/ProjectChat";
import { ProjectReportButton } from "@/components/ProjectReportButton";
import { ShippingTrackerCard } from "@/components/ShippingTrackerCard";
import { getStageProgressPercent, StageTimeline } from "@/components/StageTimeline";
import { TeamCallModal } from "@/components/TeamCallModal";
import { useAuth } from "@/context/AuthContext";
import { getDashboardRoute } from "@/lib/role-routing";
import {
  markProjectNotificationsRead,
  sendProjectMessage,
  subscribeAllUsers,
  subscribeNotifications,
  subscribeProjectImages,
  subscribeProjectMeetings,
  subscribeProjectMessages,
  subscribeProjectsForUser,
  updateQuoteStatus,
} from "@/lib/pcb-service";
import { subscribeProjectCalls, subscribeProjectGroupCalls } from "@/lib/webrtc";
import type {
  AppNotification,
  AppUser,
  CallSession,
  GroupCallRoom,
  PcbProject,
  ProjectImage,
  ProjectMeeting,
  ProjectMessage,
} from "@/types/pcb";

export default function ClientPortalPage() {
  const router = useRouter();
  const { user, loading, isDemoMode } = useAuth();
  const [projects, setProjects] = useState<PcbProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState<"all" | "active" | "completed">("all");
  const [images, setImages] = useState<ProjectImage[]>([]);
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [meetings, setMeetings] = useState<ProjectMeeting[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);
  const [groupCalls, setGroupCalls] = useState<GroupCallRoom[]>([]);
  const [reorderTemplate, setReorderTemplate] = useState<PcbRequestTemplate | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [allUsers, setAllUsers] = useState<AppUser[]>([]);
  const [outgoingCall, setOutgoingCall] = useState<OutgoingCallTarget | null>(null);
  const [outgoingGroup, setOutgoingGroup] = useState<OutgoingGroupCallRequest | null>(null);
  const [showTeamCall, setShowTeamCall] = useState(false);
  const [activeTab, setActiveTab] = useState<"stages" | "dfm" | "photos" | "chat" | "calls">("stages");

  useEffect(() => {
    if (isDemoMode || loading) return;
    if (!user) {
      router.replace("/auth");
      return;
    }
    const target = getDashboardRoute(user.role);
    if (target !== "/client") {
      router.replace(target);
    }
  }, [isDemoMode, loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const unsubProj = subscribeProjectsForUser(user, (list) => {
      setProjects(list);
      setSelectedId((prev) =>
        prev && list.some((p) => p.id === prev) ? prev : list[0]?.id || null
      );
    });
    const unsubNotif = subscribeNotifications(user, setNotifications);
    const unsubUsers = subscribeAllUsers(setAllUsers);
    return () => {
      unsubProj();
      unsubNotif();
      unsubUsers();
    };
  }, [user]);

  const unreadByProject = useMemo(() => {
    const map: Record<string, number> = {};
    for (const n of notifications) {
      if (!n.read && n.type === "new_message" && n.projectId) {
        map[n.projectId] = (map[n.projectId] || 0) + 1;
      }
    }
    return map;
  }, [notifications]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || null,
    [projects, selectedId]
  );

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (projectFilter === "active" && p.stage === "Completed") return false;
      if (projectFilter === "completed" && p.stage !== "Completed") return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.stage.toLowerCase().includes(q) ||
        (p.assignedStaffName || "").toLowerCase().includes(q)
      );
    });
  }, [projects, projectSearch, projectFilter]);

  const activeProjectsCount = useMemo(
    () => projects.filter((p) => p.stage !== "Completed").length,
    [projects]
  );
  const completedProjectsCount = useMemo(
    () => projects.filter((p) => p.stage === "Completed").length,
    [projects]
  );
  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );
  const totalQuotedAmount = useMemo(
    () => projects.reduce((sum, p) => sum + (p.quotedAmount || 0), 0),
    [projects]
  );

  useEffect(() => {
    const projectId = selectedProject?.id || null;
    const unsubImg = subscribeProjectImages(projectId, setImages);
    const unsubMsg = subscribeProjectMessages(projectId, setMessages);
    const unsubMeet = subscribeProjectMeetings(projectId, setMeetings);
    const unsubCalls = subscribeProjectCalls(projectId, user, setCalls);
    const unsubGroupCalls = subscribeProjectGroupCalls(projectId, user, setGroupCalls);
    return () => {
      unsubImg();
      unsubMsg();
      unsubMeet();
      unsubCalls();
      unsubGroupCalls();
    };
  }, [selectedProject, user]);

  useEffect(() => {
    if (selectedProject && notifications.length > 0) {
      void markProjectNotificationsRead(
        notifications,
        selectedProject.id,
        "new_message"
      );
    }
  }, [selectedProject, notifications]);

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppNavbar />
        <main className="mx-auto max-w-7xl px-5 py-16 text-sm text-[var(--fg-muted)]">
          Loading Client Portal...
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppNavbar />
        <main className="mx-auto max-w-xl px-5 py-20 text-center">
          <h1 className="text-2xl font-bold">Sign in to access your PCB requests</h1>
          <p className="mt-2 text-sm text-[var(--fg-muted)]">
            Create an account or sign in to submit PCB projects, track stages, and call your engineer.
          </p>
          <Link
            href="/auth"
            className="mt-6 inline-flex min-h-[48px] items-center rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Go to Sign In
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppNavbar />
      <DemoBanner />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl font-semibold sm:text-2xl">Client Portal</h1>
          <button
            type="button"
            onClick={() => {
              setReorderTemplate(null);
              setShowNewForm((prev) => !prev);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showNewForm ? "Back to Projects" : "New Project"}
          </button>
        </div>

        {!showNewForm ? (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
              <span className="text-xs font-medium text-[var(--fg-muted)]">Active Projects</span>
              <p className="mt-1 text-2xl font-semibold">{activeProjectsCount}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
              <span className="text-xs font-medium text-[var(--fg-muted)]">Completed Boards</span>
              <p className="mt-1 text-2xl font-semibold">{completedProjectsCount}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
              <span className="text-xs font-medium text-[var(--fg-muted)]">Unread Updates</span>
              <p className="mt-1 text-2xl font-semibold">{unreadNotifsCount}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
              <span className="text-xs font-medium text-[var(--fg-muted)]">Total Quoted</span>
              <p className="mt-1 text-2xl font-semibold">
                {totalQuotedAmount > 0 ? totalQuotedAmount.toLocaleString() : "—"}
              </p>
            </div>
          </section>
        ) : null}

        {showNewForm ? (
          <div className="mx-auto max-w-3xl">
            <PcbRequestForm
              key={reorderTemplate ? reorderTemplate.title : "new"}
              client={user}
              initialTemplate={reorderTemplate}
              onSubmitted={(newId) => {
                setSelectedId(newId);
                setReorderTemplate(null);
                setShowNewForm(false);
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside className="space-y-3 lg:col-span-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Projects ({filteredProjects.length})
                </h2>
                <select
                  aria-label="Filter projects"
                  value={projectFilter}
                  onChange={(e) =>
                    setProjectFilter(e.target.value as "all" | "active" | "completed")
                  }
                  className="rounded-md border border-[var(--border-col)] bg-[var(--card)] px-2 py-1 text-xs font-medium"
                >
                  <option value="all">All</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              {projects.length > 0 ? (
                <input
                  type="search"
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Search projects..."
                  className="aron-input !min-h-[38px] text-xs"
                />
              ) : null}

              {projects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--border-col)] bg-[var(--card)] p-6 text-center">
                  <CircuitBoard className="mx-auto h-8 w-8 text-[var(--fg-muted)]" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium">No projects yet</p>
                  <button
                    type="button"
                    onClick={() => setShowNewForm(true)}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create First Project
                  </button>
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--border-col)] bg-[var(--card)] p-6 text-center text-xs text-[var(--fg-muted)]">
                  No projects match your filter.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredProjects.map((p) => {
                    const active = p.id === selectedProject?.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedId(p.id)}
                        className={`w-full rounded-lg border p-4 text-start transition ${
                          active
                            ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30"
                            : "border-[var(--border-col)] bg-[var(--card)] hover:border-[var(--brand)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold leading-snug">{p.title}</span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {unreadByProject[p.id] ? (
                              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                {unreadByProject[p.id]} msg
                              </span>
                            ) : null}
                            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-500">
                              {p.pcbSpecs.urgency}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[var(--fg-muted)]">
                          {p.pcbSpecs.layers} • {p.pcbSpecs.dimensionsMm} • Qty {p.pcbSpecs.quantity}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-500">
                            {p.stage} ({getStageProgressPercent(p.stage)}%)
                          </span>
                          <span className="text-[var(--fg-muted)]">
                            {p.assignedStaffName ? `Eng: ${p.assignedStaffName}` : "Awaiting assignment"}
                          </span>
                        </div>
                        <progress
                          value={getStageProgressPercent(p.stage)}
                          max={100}
                          aria-label={`${p.title} progress ${getStageProgressPercent(p.stage)}%`}
                          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            <section className="space-y-6 lg:col-span-8">
              {selectedProject ? (
                <>
                  <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
                            {selectedProject.stage}
                          </span>
                          <span className="font-mono text-xs text-[var(--fg-muted)]">
                            ID: {selectedProject.id}
                          </span>
                          {selectedProject.quotedAmount !== undefined ? (
                            <span className="rounded-md bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-400">
                              Quote: {selectedProject.currency || "INR"}{" "}
                              {selectedProject.quotedAmount.toLocaleString()} • ETA{" "}
                              {selectedProject.estimatedDays || 7}d
                            </span>
                          ) : null}
                        </div>
                        <h2 className="mt-2 text-xl font-bold">{selectedProject.title}</h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-[var(--fg-muted)]">
                          {selectedProject.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!selectedProject.assignedStaffId}
                          onClick={() => {
                            if (!selectedProject.assignedStaffId) return;
                            setOutgoingCall({
                              project: selectedProject,
                              calleeUid: selectedProject.assignedStaffId,
                              calleeName: selectedProject.assignedStaffName || "Staff Engineer",
                              callType: "audio",
                            });
                          }}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-4 text-sm font-semibold transition hover:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Phone className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                          Voice Call Staff
                        </button>
                        <button
                          type="button"
                          disabled={!selectedProject.assignedStaffId}
                          onClick={() => {
                            if (!selectedProject.assignedStaffId) return;
                            setOutgoingCall({
                              project: selectedProject,
                              calleeUid: selectedProject.assignedStaffId,
                              calleeName: selectedProject.assignedStaffName || "Staff Engineer",
                              callType: "video",
                            });
                          }}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Video className="h-4 w-4" aria-hidden="true" />
                          Video &amp; Screen Call
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowTeamCall(true)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-4 text-sm font-semibold transition hover:border-emerald-500"
                        >
                          <Users className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                          Call Admin / Group
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReorderTemplate({
                              title: `${selectedProject.title} (Reorder)`,
                              description: selectedProject.description,
                              pcbSpecs: selectedProject.pcbSpecs,
                            });
                            setShowNewForm(true);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-4 text-sm font-semibold transition hover:border-emerald-500"
                        >
                          <RefreshCw className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                          Reorder / Clone
                        </button>
                        <ProjectReportButton project={selectedProject} images={images} />
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/50 p-3.5 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-[var(--fg-muted)]">Stackup</span>
                        <p className="mt-0.5 font-semibold">{selectedProject.pcbSpecs.layers}</p>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)]">Size &amp; Finish</span>
                        <p className="mt-0.5 font-semibold">
                          {selectedProject.pcbSpecs.dimensionsMm} • {selectedProject.pcbSpecs.surfaceFinish}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)]">Solder Mask</span>
                        <p className="mt-0.5 font-semibold">
                          {selectedProject.pcbSpecs.solderMask} ({selectedProject.pcbSpecs.thicknessMm})
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--fg-muted)]">Assigned Engineer</span>
                        <p className="mt-0.5 flex items-center gap-1 font-semibold">
                          <UserCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                          {selectedProject.assignedStaffName || "Pending Admin"}
                        </p>
                      </div>
                    </div>

                    <AttachmentList attachments={selectedProject.attachments} />
                  </div>

                  <nav
                    aria-label="Project sections"
                    className="flex flex-wrap items-center gap-1 border-b border-[var(--border-col)]"
                  >
                    {(
                      [
                        { id: "stages", label: "Stage Progress" },
                        { id: "dfm", label: "DFM & Shipping" },
                        { id: "photos", label: `Photos (${images.length})` },
                        { id: "chat", label: `Chat (${messages.length})` },
                        { id: "calls", label: `Calls & Meetings (${calls.length + groupCalls.length + meetings.length})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
                          activeTab === t.id
                            ? "border-emerald-500 text-[var(--fg)]"
                            : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </nav>

                  {activeTab === "stages" ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
                        <span className="text-xs text-[var(--fg-muted)]">Estimated Quote</span>
                        <p className="mt-1 text-lg font-semibold">
                          {selectedProject.quotedAmount !== undefined
                            ? `${selectedProject.currency || "INR"} ${selectedProject.quotedAmount.toLocaleString()}`
                            : "Pending Quote"}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          Lead Time: {selectedProject.estimatedDays ? `${selectedProject.estimatedDays} days` : "TBD"}
                          {selectedProject.quoteStatus ? ` • ${selectedProject.quoteStatus.replace("_", " ")}` : ""}
                        </p>
                        {selectedProject.quotedAmount !== undefined && selectedProject.quoteStatus !== "accepted" ? (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void updateQuoteStatus({
                                  project: selectedProject,
                                  quoteStatus: "accepted",
                                  actorName: user.name,
                                })
                              }
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              Accept Quote
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateQuoteStatus({
                                  project: selectedProject,
                                  quoteStatus: "revision_requested",
                                  actorName: user.name,
                                })
                              }
                              className="rounded-md border border-[var(--border-col)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--card-muted)]"
                            >
                              Request Revision
                            </button>
                          </div>
                        ) : null}
                      </div>
                      <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
                        <span className="text-xs text-[var(--fg-muted)]">Production Specs</span>
                        <p className="mt-1 text-sm font-semibold">
                          Qty {selectedProject.pcbSpecs.quantity} • {selectedProject.pcbSpecs.urgency}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {selectedProject.pcbSpecs.thicknessMm} • {selectedProject.pcbSpecs.surfaceFinish}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
                        <span className="text-xs text-[var(--fg-muted)]">Deliverables &amp; Activity</span>
                        <p className="mt-1 text-sm font-semibold">
                          {images.length} Photos • {selectedProject.attachments.length} Files
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {messages.length} Messages • {meetings.length} Meetings
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                      <h3 className="mb-4 text-base font-semibold">
                        Live Stage Progress
                      </h3>
                      <StageTimeline
                        currentStage={selectedProject.stage}
                        history={selectedProject.stageHistory}
                      />
                    </div>
                  </div>
                  ) : null}

                  {activeTab === "dfm" ? (
                  <div className="space-y-5">
                    <DfmChecklistCard
                      project={selectedProject}
                      currentUser={user}
                      editable={false}
                    />
                    <ShippingTrackerCard
                      project={selectedProject}
                      currentUser={user}
                      editable={false}
                    />
                  </div>
                  ) : null}

                  {activeTab === "photos" ? (
                  <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                    <h3 className="mb-4 flex items-center gap-2 text-base font-bold">
                      <ImageIcon className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                      Engineer Work-in-Progress Images ({images.length})
                    </h3>
                    <ImageGalleryModal images={images} currentUser={user} />
                    {selectedProject.assignedStaffId && images.length > 0 ? (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5">
                        <p className="text-xs text-[var(--fg-muted)]">
                          Happy with the latest PCB render or want changes?
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void sendProjectMessage({
                                project: selectedProject,
                                sender: user,
                                text: `✅ Design Approved (${selectedProject.stage}): Looks great, please proceed to the next stage!`,
                              })
                            }
                            className="inline-flex min-h-[38px] items-center rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Approve Design
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void sendProjectMessage({
                                project: selectedProject,
                                sender: user,
                                text: `✏️ Revision Requested (${selectedProject.stage}): Please check my pin notes / chat feedback before proceeding.`,
                              })
                            }
                            className="inline-flex min-h-[38px] items-center rounded-lg border border-amber-500/50 bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-500 hover:bg-amber-500/20"
                          >
                            Request Revision
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                  ) : null}

                  {activeTab === "calls" ? (
                  <div className="space-y-6">
                  <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                    <h3 className="mb-3 text-base font-bold">
                      Call History ({calls.length + groupCalls.length})
                    </h3>
                    <CallHistoryList calls={calls} groupCalls={groupCalls} />
                  </div>

                  <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                    <h3 className="mb-3 text-base font-bold">
                      Scheduled Calls &amp; Reviews ({meetings.length})
                    </h3>
                    <MeetingScheduler
                      project={selectedProject}
                      currentUser={user}
                      meetings={meetings}
                      onStartCall={(callType) => {
                        if (!selectedProject.assignedStaffId) return;
                        setOutgoingCall({
                          project: selectedProject,
                          calleeUid: selectedProject.assignedStaffId,
                          calleeName:
                            selectedProject.assignedStaffName || "Staff Engineer",
                          callType,
                        });
                      }}
                    />
                  </div>
                  </div>
                  ) : null}

                  {activeTab === "chat" ? (
                  <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                      <MessageSquare className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                      Direct Chat with Assigned Staff
                    </h3>
                    <ProjectChat
                      project={selectedProject}
                      currentUser={user}
                      messages={messages}
                      onStartCall={(callType) => {
                        if (!selectedProject.assignedStaffId) return;
                        setOutgoingCall({
                          project: selectedProject,
                          calleeUid: selectedProject.assignedStaffId,
                          calleeName:
                            selectedProject.assignedStaffName || "Staff Engineer",
                          callType,
                        });
                      }}
                    />
                  </div>
                  ) : null}
                </>
              ) : (
                <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-10 text-center text-sm text-[var(--fg-muted)]">
                  Select a project from the left or submit a new PCB work request.
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <CallModal
        currentUser={user}
        outgoingTarget={outgoingCall}
        onClearOutgoing={() => setOutgoingCall(null)}
      />

      <GroupCallModal
        currentUser={user}
        allUsers={allUsers}
        outgoingGroup={outgoingGroup}
        onClearOutgoingGroup={() => setOutgoingGroup(null)}
      />

      {user ? (
        <TeamCallModal
          open={showTeamCall}
          onClose={() => setShowTeamCall(false)}
          currentUser={user}
          users={allUsers}
          project={selectedProject}
          onStartDirectCall={setOutgoingCall}
          onStartGroupCall={setOutgoingGroup}
        />
      ) : null}
    </div>
  );
}
