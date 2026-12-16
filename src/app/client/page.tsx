"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CircuitBoard,
  Image as ImageIcon,
  MessageSquare,
  Phone,
  Upload,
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
import { MobileAlertsView } from "@/components/MobileAlertsView";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import {
  MobileProjectDetailShell,
  type MobileDetailTab,
} from "@/components/MobileProjectDetailShell";
import { PcbWorkingOverlay } from "@/components/PcbWorkingOverlay";
import { WhatsappProjectRow } from "@/components/WhatsappProjectRow";
import { ProjectChat } from "@/components/ProjectChat";
import { ProjectReportButton } from "@/components/ProjectReportButton";
import { ShippingTrackerCard } from "@/components/ShippingTrackerCard";
import { getStageProgressPercent, StageTimeline } from "@/components/StageTimeline";
import { TeamCallModal } from "@/components/TeamCallModal";
import { useAuth } from "@/context/AuthContext";
import { getDashboardRoute } from "@/lib/role-routing";
import {
  markAllNotificationsRead,
  markNotificationRead,
  markProjectNotificationsRead,
  sendProjectMessage,
  subscribeAllUsers,
  subscribeNotifications,
  subscribeProjectImages,
  subscribeProjectMeetings,
  subscribeProjectMessages,
  subscribeProjectsForUser,
  toggleProjectPriority,
  updateQuoteStatus,
  uploadProjectAttachment,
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
  const [projectSearch, setProjectSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState<"all" | "active" | "completed">("all");
  const [images, setImages] = useState<ProjectImage[]>([]);
  const [messages, setMessages] = useState<ProjectMessage[]>([]);
  const [meetings, setMeetings] = useState<ProjectMeeting[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);
  const [groupCalls, setGroupCalls] = useState<GroupCallRoom[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [allUsers, setAllUsers] = useState<AppUser[]>([]);
  const [outgoingCall, setOutgoingCall] = useState<OutgoingCallTarget | null>(null);
  const [outgoingGroup, setOutgoingGroup] = useState<OutgoingGroupCallRequest | null>(null);
  const [showTeamCall, setShowTeamCall] = useState(false);
  const [activeTab, setActiveTab] = useState<"stages" | "dfm" | "photos" | "chat" | "calls">("chat");
  const [layoutFile, setLayoutFile] = useState<File | null>(null);
  const [uploadingLayout, setUploadingLayout] = useState(false);
  const [layoutNotice, setLayoutNotice] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"projects" | "alerts">("projects");
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.role]);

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

  const stageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of projects) {
      counts.set(p.stage, (counts.get(p.stage) || 0) + 1);
    }
    return Array.from(counts.entries());
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (stageFilter !== "all" && p.stage !== stageFilter) return false;
      if (projectFilter === "active" && p.stage === "Completed") return false;
      if (projectFilter === "completed" && p.stage !== "Completed") return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.stage.toLowerCase().includes(q) ||
        (p.assignedStaffName || "").toLowerCase().includes(q)
      );
    });
  }, [projects, projectSearch, projectFilter, stageFilter]);

  const unreadNotifsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  useEffect(() => {
    const projectId = selectedProject?.id || null;
    const unsubImg = subscribeProjectImages(projectId, setImages);
    const unsubMsg = subscribeProjectMessages(projectId, setMessages, "group");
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
      <PcbWorkingOverlay />
      <AppNavbar />
      <DemoBanner />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 pb-24 sm:px-5 lg:px-6 lg:py-5 lg:pb-5">
        {mobileTab === "alerts" ? (
          <MobileAlertsView
            notifications={notifications}
            onMarkRead={(id) => void markNotificationRead(id)}
            onMarkAllRead={() => void markAllNotificationsRead(notifications)}
            onOpenProject={(pid) => {
              setSelectedId(pid);
              setMobileTab("projects");
              setMobileShowDetail(true);
            }}
          />
        ) : null}

        <div
          className={`lg:flex lg:h-[calc(100dvh-108px)] lg:overflow-hidden lg:rounded-3xl lg:border lg:border-slate-200/90 lg:bg-white lg:shadow-[0_14px_34px_-10px_rgba(15,23,42,0.08)] ${mobileTab === "alerts" ? "hidden lg:flex" : ""
            }`}
        >
          <aside
            className={`w-full lg:flex lg:w-[340px] lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white xl:w-[370px] ${mobileShowDetail ? "hidden lg:flex" : ""
              }`}
          >
            {projects.length > 0 ? (
              <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto px-2.5 pb-2 pt-0.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => setStageFilter("all")}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    stageFilter === "all"
                      ? "bg-slate-900 text-white shadow-sm"
                      : "border border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  All ({projects.length})
                </button>
                {stageCounts.map(([stage, count]) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setStageFilter(stageFilter === stage ? "all" : stage)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      stageFilter === stage
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {stage} ({count})
                  </button>
                ))}
              </div>
            ) : null}

            <div className="hidden space-y-3 border-b border-slate-100 p-4 lg:block">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  Projects
                </h1>
                <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
                  {(["all", "active", "completed"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setProjectFilter(f)}
                      className={`rounded-lg px-2.5 py-1 capitalize transition ${projectFilter === f
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                        }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {projects.length > 0 ? (
                <input
                  type="search"
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  placeholder="Search projects..."
                  className="aron-input !min-h-[38px] !rounded-xl !bg-slate-50 text-xs"
                />
              ) : null}
            </div>

            <div className="aron-scroll flex-1 overflow-y-auto">
              {projects.length === 0 ? (
                <div className="m-4 rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
                  <CircuitBoard className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 text-sm font-bold text-slate-800">No projects assigned yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    TraceSync Admin will create your project shortly.
                  </p>
                </div>
              ) : filteredProjects.length === 0 ? (
                <div className="m-4 rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  No projects match your filter.
                </div>
              ) : (
                <div className="space-y-2.5 p-2.5 lg:p-3">
                  {filteredProjects.map((p) => (
                    <WhatsappProjectRow
                      key={p.id}
                      title={p.title}
                      subtitle={`${p.stage} • ${p.assignedStaffName || "Unassigned"}`}
                      progressPercent={getStageProgressPercent(p.stage, p.customStages)}
                      active={p.id === selectedProject?.id}
                      isPriority={Boolean(p.isPriority)}
                      unreadCount={unreadByProject[p.id] || 0}
                      onClick={() => {
                        setSelectedId(p.id);
                        setMobileShowDetail(true);
                      }}
                      onTogglePriority={() =>
                        void toggleProjectPriority({
                          projectId: p.id,
                          isPriority: !p.isPriority,
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </aside>

          <ResponsiveClientDetailShell
            isMobile={isMobile}
            mobileOpen={Boolean(mobileShowDetail && selectedProject)}
            title={selectedProject?.title || "Project Details"}
            onBack={() => setMobileShowDetail(false)}
            tabs={
              selectedProject
                ? [
                    { id: "chat", label: "Chat" },
                    { id: "stages", label: "Stages" },
                    { id: "calls", label: "Calls" },
                    { id: "photos", label: "Gerber" },
                    ...(selectedProject.showDfmAndShipping
                      ? [{ id: "dfm", label: "DFM & Ship" }]
                      : []),
                  ]
                : []
            }
            activeTab={
              selectedProject && activeTab === "dfm" && !selectedProject.showDfmAndShipping
                ? "chat"
                : activeTab
            }
            onTabChange={(id) =>
              setActiveTab(id as "stages" | "dfm" | "photos" | "chat" | "calls")
            }
            onCallClick={() => setShowTeamCall(true)}
          >
            {selectedProject ? (
              <div
                key={selectedProject.id}
                className={
                  isMobile && activeTab === "chat"
                    ? "flex min-h-0 flex-1 flex-col"
                    : "cred-detail-enter space-y-6"
                }
              >
                <div className="cred-card hidden p-6 lg:block">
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
                        className="cred-btn-secondary !min-h-[38px] !px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Voice Call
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
                        className="cred-btn-primary !min-h-[38px] !px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Video className="h-3.5 w-3.5" aria-hidden="true" />
                        Video Call
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTeamCall(true)}
                        className="cred-btn-secondary !min-h-[38px] !px-3 text-xs"
                      >
                        <Users className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Admin / Group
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
                    {(selectedProject.customFields || []).map((cf, idx) => (
                      <div key={`${cf.label}-${idx}`}>
                        <span className="text-[var(--fg-muted)]">{cf.label}</span>
                        <p className="mt-0.5 font-semibold">{cf.value || "—"}</p>
                      </div>
                    ))}
                  </div>

                  <AttachmentList
                    attachments={selectedProject.attachments}
                    projectId={selectedProject.id}
                  />
                </div>

                <nav
                  aria-label="Project sections"
                  className="cred-tab-bar hidden lg:flex"
                >
                  {(
                    [
                      { id: "chat", label: `Chat (${messages.length})` },
                      { id: "stages", label: "Stages" },
                      { id: "calls", label: `Calls (${calls.length + groupCalls.length + meetings.length})` },
                      { id: "photos", label: `Gerber (${selectedProject.attachments.length + images.length})` },
                      ...(selectedProject.showDfmAndShipping
                        ? [{ id: "dfm", label: "DFM & Shipping" } as const]
                        : []),
                    ] as const
                  ).map((t) => {
                    const effectiveTab =
                      activeTab === "dfm" && !selectedProject.showDfmAndShipping
                        ? "chat"
                        : activeTab;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`cred-tab-pill ${effectiveTab === t.id ? "is-active" : ""
                          }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </nav>

                {(activeTab === "stages" || (activeTab === "dfm" && !selectedProject.showDfmAndShipping)) ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="cred-card p-4">
                        <span className="cred-kicker">Estimated Quote</span>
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
                      <div className="cred-card p-4">
                        <span className="cred-kicker">Production Specs</span>
                        <p className="mt-1 text-sm font-semibold">
                          Qty {selectedProject.pcbSpecs.quantity} • {selectedProject.pcbSpecs.urgency}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {selectedProject.pcbSpecs.thicknessMm} • {selectedProject.pcbSpecs.surfaceFinish}
                        </p>
                      </div>
                      <div className="cred-card p-4">
                        <span className="cred-kicker">Deliverables &amp; Activity</span>
                        <p className="mt-1 text-sm font-semibold">
                          {images.length} Photos • {selectedProject.attachments.length} Files
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                          {messages.length} Messages • {meetings.length} Meetings
                        </p>
                      </div>
                    </div>

                    <div className="cred-card p-6">
                      <h3 className="mb-4 text-base font-extrabold tracking-tight">
                        Live Stage Progress
                      </h3>
                      <StageTimeline
                        currentStage={selectedProject.stage}
                        stages={selectedProject.customStages}
                        history={selectedProject.stageHistory}
                      />
                    </div>
                  </div>
                ) : null}

                {activeTab === "dfm" && selectedProject.showDfmAndShipping ? (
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
                  <div className="space-y-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!selectedProject || !user || !layoutFile) return;
                        setUploadingLayout(true);
                        setLayoutNotice(null);
                        try {
                          const added = await uploadProjectAttachment({
                            project: selectedProject,
                            file: layoutFile,
                            uploader: user,
                          });
                          setLayoutFile(null);
                          setLayoutNotice(
                            added.url === "#"
                              ? `File "${added.name}" could not be stored.`
                              : `Uploaded "${added.name}" — now visible to Staff & Admin.`
                          );
                        } finally {
                          setUploadingLayout(false);
                        }
                      }}
                      className="cred-card flex flex-wrap items-center justify-between gap-3 p-5"
                    >
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-slate-900">
                          Upload PCB Layout or Gerber File
                        </h3>
                        <p className="text-xs text-slate-500">
                          Supports .zip, .gbr, .ger, .kicad_pcb, .brd, .sch, .drl, .pdf
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          accept=".zip,.gbr,.ger,.gtl,.gbl,.gts,.gbs,.gto,.gbo,.gm1,.gko,.drl,.kicad_pcb,.brd,.sch,.pcb,.csv,.pdf,.txt,.png,.jpg,.jpeg,.webp"
                          onChange={(e) => setLayoutFile(e.target.files?.[0] || null)}
                          className="max-w-xs rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-2.5 file:py-1 file:font-semibold file:text-white"
                        />
                        <button
                          type="submit"
                          disabled={uploadingLayout || !layoutFile}
                          className="cred-btn-primary !min-h-[40px] !px-4 !text-xs"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          {uploadingLayout ? "Uploading..." : "Upload File"}
                        </button>
                      </div>
                      {layoutNotice ? (
                        <p className="w-full text-xs font-medium text-emerald-700">{layoutNotice}</p>
                      ) : null}
                    </form>

                    {selectedProject.attachments.length > 0 ? (
                      <div className="cred-card p-5">
                        <h3 className="mb-3 text-sm font-bold text-slate-900">
                          PCB Layouts &amp; Gerber Files ({selectedProject.attachments.length})
                        </h3>
                        <AttachmentList
                          attachments={selectedProject.attachments}
                          projectId={selectedProject.id}
                        />
                      </div>
                    ) : null}

                    <div className="cred-card p-5">
                      <h3 className="mb-4 flex items-center gap-2 text-base font-bold">
                        <ImageIcon className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                        Board Renders &amp; Photos ({images.length})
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
                  isMobile ? (
                    <ProjectChat
                      project={selectedProject}
                      currentUser={user}
                      messages={messages}
                      fullHeight
                      hideHeader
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
                  ) : (
                    <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                      <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                        <MessageSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                        Group Chat (Client, Admin &amp; Staff)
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
                  )
                ) : null}
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-10 text-center text-sm text-[var(--fg-muted)]">
                Select a project from the left to view its live status.
              </div>
            )}
          </ResponsiveClientDetailShell>
        </div>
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
          project={isMobile ? (mobileShowDetail ? selectedProject : null) : selectedProject}
          clientProjects={projects}
          onStartDirectCall={setOutgoingCall}
          onStartGroupCall={setOutgoingGroup}
        />
      ) : null}

      <MobileBottomNav
        tabs={[
          { id: "projects", label: "Projects", icon: "projects" },
          { id: "calls", label: "Calls", icon: "calls" },
          {
            id: "alerts",
            label: "Alerts",
            icon: "alerts",
            badge: unreadNotifsCount,
          },
        ]}
        activeTab={mobileTab}
        onSelect={(id) => {
          if (id === "calls") {
            setShowTeamCall(true);
          } else if (id === "projects" || id === "alerts") {
            setMobileTab(id);
            if (id === "projects") setMobileShowDetail(false);
          }
        }}
      />
    </div>
  );
}

function ResponsiveClientDetailShell({
  isMobile,
  mobileOpen,
  title,
  onBack,
  tabs,
  activeTab,
  onTabChange,
  onCallClick,
  children,
}: {
  isMobile: boolean;
  mobileOpen: boolean;
  title: string;
  onBack: () => void;
  tabs: MobileDetailTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onCallClick?: () => void;
  children: React.ReactNode;
}) {
  if (isMobile) {
    if (!mobileOpen) return null;
    return (
      <MobileProjectDetailShell
        title={title}
        onBack={onBack}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={onTabChange}
        onCallClick={onCallClick}
      >
        {children}
      </MobileProjectDetailShell>
    );
  }

  return (
    <section className="aron-scroll min-w-0 flex-1 lg:overflow-y-auto lg:bg-[#F7F9FB] lg:p-6">
      {children}
    </section>
  );
}
