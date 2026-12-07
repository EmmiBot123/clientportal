"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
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
import { ModalDialog } from "@/components/ModalDialog";
import { PcbWorkingOverlay } from "@/components/PcbWorkingOverlay";
import { ProjectChat } from "@/components/ProjectChat";
import { ProjectReportButton } from "@/components/ProjectReportButton";
import { ShippingTrackerCard } from "@/components/ShippingTrackerCard";
import { StageTimeline } from "@/components/StageTimeline";
import { TeamCallModal } from "@/components/TeamCallModal";
import { TeamStandupPanel } from "@/components/TeamStandupPanel";
import { useAuth } from "@/context/AuthContext";
import { getDashboardRoute } from "@/lib/role-routing";
import {
  assignStaffToProject,
  backfillLegacyMessageChannels,
  createProjectByAdmin,
  createUserAccountByAdmin,
  deleteProjectByAdmin,
  deleteUserAccountByAdmin,
  markNotificationRead,
  sendStaffPasswordSetupEmail,
  subscribeAllUsers,
  subscribeNotifications,
  subscribeProjectImages,
  subscribeProjectMeetings,
  subscribeProjectMessages,
  subscribeProjectsForUser,
  subscribeStaffUsers,
  toggleDfmAndShipping,
  updateProjectQuote,
  updateUserRole,
  uploadProjectAttachment,
} from "@/lib/pcb-service";
import { subscribeProjectCalls, subscribeProjectGroupCalls } from "@/lib/webrtc";
import {
  PCB_STAGES,
  type AppNotification,
  type AppUser,
  type CallSession,
  type GroupCallRoom,
  type PcbProject,
  type ProjectImage,
  type ProjectMeeting,
  type ProjectMessage,
  type UserRole,
} from "@/types/pcb";

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, loading, isDemoMode } = useAuth();
  const [projects, setProjects] = useState<PcbProject[]>([]);
  const [staffList, setStaffList] = useState<AppUser[]>([]);
  const [allUsers, setAllUsers] = useState<AppUser[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [assignTarget, setAssignTarget] = useState<PcbProject | null>(null);
  const [selectedStaffUid, setSelectedStaffUid] = useState<string>("");
  const [assignNote, setAssignNote] = useState("");
  const [assigning, setAssigning] = useState(false);

  const [inspectProject, setInspectProject] = useState<PcbProject | null>(null);
  const [inspectImages, setInspectImages] = useState<ProjectImage[]>([]);
  const [inspectMessages, setInspectMessages] = useState<ProjectMessage[]>([]);
  const [inspectMeetings, setInspectMeetings] = useState<ProjectMeeting[]>([]);
  const [inspectCalls, setInspectCalls] = useState<CallSession[]>([]);
  const [inspectGroupCalls, setInspectGroupCalls] = useState<GroupCallRoom[]>([]);
  const [auditFilter, setAuditFilter] = useState("");
  const [filterStage, setFilterStage] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteCurrency, setQuoteCurrency] = useState("INR");
  const [quoteDays, setQuoteDays] = useState("7");
  const [savingQuote, setSavingQuote] = useState(false);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<"client" | "staff">("client");
  const [newStaffSpec, setNewStaffSpec] = useState("");
  const [newUserPhone, setNewUserPhone] = useState("");
  const [newStaffTempPwd, setNewStaffTempPwd] = useState("AronUser#2026");
  const [sendSetupLink, setSendSetupLink] = useState(true);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Admin Create Project modal state
  const [showNewProjModal, setShowNewProjModal] = useState(false);
  const [npClientUid, setNpClientUid] = useState("");
  const [npStaffUid, setNpStaffUid] = useState("");
  const [npTitle, setNpTitle] = useState("");
  const [npDesc, setNpDesc] = useState("");
  const [npLayers, setNpLayers] = useState("4 Layers (2oz Copper)");
  const [npDim, setNpDim] = useState("100x80");
  const [npQty, setNpQty] = useState("10");
  const [npUrgency, setNpUrgency] = useState<"Standard" | "Express">("Standard");
  const [npVisibleSpecs, setNpVisibleSpecs] = useState({
    layers: true,
    dimensions: true,
    quantity: true,
    urgency: true,
  });
  const [npCustomFields, setNpCustomFields] = useState<
    Array<{ label: string; value: string }>
  >([]);
  const [creatingProj, setCreatingProj] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    email: string;
    role: "client" | "staff";
    phone?: string;
    tempPassword: string;
    setupEmailSent: boolean;
  } | null>(null);
  const [desktopNotifStatus, setDesktopNotifStatus] = useState<string | null>(null);
  const [outgoingCall, setOutgoingCall] = useState<OutgoingCallTarget | null>(null);
  const [outgoingGroup, setOutgoingGroup] = useState<OutgoingGroupCallRequest | null>(null);
  const [showTeamCall, setShowTeamCall] = useState(false);
  const [showStandup, setShowStandup] = useState(false);
  const [adminTab, setAdminTab] = useState<"requests" | "team" | "activity">("requests");
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | UserRole>("all");
  const [selectedMemberForProjects, setSelectedMemberForProjects] = useState<AppUser | null>(null);
  const [inspectTab, setInspectTab] = useState<
    "all" | "details" | "chat" | "stages" | "media"
  >("all");

  const openInspectProject = (
    proj: PcbProject,
    tab: "all" | "details" | "chat" | "stages" | "media" = "all"
  ) => {
    setInspectProject(proj);
    setInspectTab(tab);
    setQuoteAmount(proj.quotedAmount !== undefined ? String(proj.quotedAmount) : "");
    setQuoteCurrency(proj.currency || "INR");
    setQuoteDays(proj.estimatedDays !== undefined ? String(proj.estimatedDays) : "7");
  };

  const tableCaptionId = useId();
  const staffSelectId = useId();
  const assignNoteId = useId();

  useEffect(() => {
    if (isDemoMode || loading) return;
    if (!user) {
      router.replace("/auth");
      return;
    }
    if (user.role !== "admin") {
      router.replace(getDashboardRoute(user.role));
    }
  }, [isDemoMode, loading, user, router]);

  useEffect(() => {
    if (!user || user.role !== "admin") return;
    const unsubProj = subscribeProjectsForUser(user, setProjects);
    const unsubStaff = subscribeStaffUsers(setStaffList);
    const unsubUsers = subscribeAllUsers(setAllUsers);
    const unsubNotifs = subscribeNotifications(user, setNotifications);
    return () => {
      unsubProj();
      unsubStaff();
      unsubUsers();
      unsubNotifs();
    };
  }, [user]);

  useEffect(() => {
    const id = inspectProject?.id || null;
    const unsubImg = subscribeProjectImages(id, setInspectImages);
    const unsubMsg = subscribeProjectMessages(id, (msgs) => {
      setInspectMessages(msgs);
      if (id && msgs.some((m) => !m.channel)) {
        void backfillLegacyMessageChannels(id, msgs);
      }
    });
    const unsubMeet = subscribeProjectMeetings(id, setInspectMeetings);
    const unsubCalls = subscribeProjectCalls(id, user, setInspectCalls);
    const unsubGroupCalls = subscribeProjectGroupCalls(id, user, setInspectGroupCalls);
    return () => {
      unsubImg();
      unsubMsg();
      unsubMeet();
      unsubCalls();
      unsubGroupCalls();
    };
  }, [inspectProject, user]);

  const unreadAlerts = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (filterStage === "unassigned" && p.assignedStaffId) return false;
      if (
        filterStage !== "all" &&
        filterStage !== "unassigned" &&
        p.stage !== filterStage
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        (p.assignedStaffName || "").toLowerCase().includes(q)
      );
    });
  }, [projects, filterStage, searchQuery]);

  const totalQuotedRevenue = useMemo(
    () => projects.reduce((sum, p) => sum + (p.quotedAmount || 0), 0),
    [projects]
  );

  const staffWorkload = useMemo(() => {
    return staffList.map((s) => {
      const assigned = projects.filter(
        (p) => p.assignedStaffId === s.uid && p.stage !== "Completed"
      ).length;
      return { staff: s, activeCount: assigned };
    });
  }, [staffList, projects]);

  const unassignedCount = projects.filter((p) => !p.assignedStaffId).length;
  const completedCount = projects.filter((p) => p.stage === "Completed").length;

  const openAssignModal = (proj: PcbProject) => {
    setAssignTarget(proj);
    setSelectedStaffUid(proj.assignedStaffId || staffList[0]?.uid || "");
    setAssignNote("");
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !user) return;
    const chosenStaff = staffList.find((s) => s.uid === selectedStaffUid);
    if (!chosenStaff) return;

    setAssigning(true);
    try {
      await assignStaffToProject({
        project: assignTarget,
        staff: chosenStaff,
        adminName: user.name,
        note: assignNote,
      });
      setAssignTarget(null);
    } finally {
      setAssigning(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppNavbar />
        <main className="mx-auto max-w-7xl px-5 py-16 text-sm text-[var(--fg-muted)]">
          Loading Admin Console...
        </main>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppNavbar />
        <DemoBanner />
        <main className="mx-auto max-w-xl px-5 py-20 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" aria-hidden="true" />
          <h1 className="mt-3 text-2xl font-bold">Admin Access Required</h1>
          <p className="mt-2 text-sm text-[var(--fg-muted)]">
            {isDemoMode
              ? "Use the Demo Role switcher in the top bar and select Admin to manage PCB assignments."
              : "Sign in with an Admin account to assign engineers and oversee TraceSync PCB projects."}
          </p>
          <Link
            href="/auth"
            className="mt-6 inline-flex min-h-[48px] items-center rounded-xl bg-emerald-600 px-6 text-sm font-semibold text-white"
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

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-5 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl font-semibold sm:text-2xl">Admin Console</h1>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const firstClient = allUsers.find((u) => u.role === "client");
                setNpClientUid(firstClient?.uid || "");
                setNpStaffUid(staffList[0]?.uid || "");
                setShowNewProjModal(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Project
            </button>
            <button
              type="button"
              onClick={() => setShowStandup(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Team Standup
            </button>
            <button
              type="button"
              onClick={() => setShowTeamCall(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card)] px-4 text-xs font-semibold hover:bg-[var(--card-muted)]"
            >
              <Users className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              Call / Group Call
            </button>
            <button
              type="button"
              onClick={async () => {
                if (typeof window === "undefined" || !("Notification" in window)) {
                  setDesktopNotifStatus("Desktop notifications are not supported in this browser.");
                  return;
                }
                const res = await window.Notification.requestPermission();
                setDesktopNotifStatus(
                  res === "granted"
                    ? "Desktop request alerts enabled!"
                    : "Browser notification permission declined."
                );
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card)] px-4 text-xs font-semibold hover:bg-[var(--card-muted)]"
            >
              <BellRing className="h-4 w-4 text-amber-500" aria-hidden="true" />
              Enable Desktop Alerts
            </button>
          </div>
        </div>

        {desktopNotifStatus ? (
          <p role="status" className="text-xs font-medium text-emerald-500">
            {desktopNotifStatus}
          </p>
        ) : null}

        {unreadAlerts.length > 0 ? (
          <section
            aria-label="Unread admin alerts"
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-amber-500">
              <BellRing className="h-4 w-4 animate-bounce" aria-hidden="true" />
              <span>{unreadAlerts.length} Unread Request Alert(s)</span>
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {unreadAlerts.slice(0, 4).map((alert) => (
                <li
                  key={alert.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-col)] bg-[var(--card)] p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{alert.title}</p>
                    <p className="truncate text-[var(--fg-muted)]">{alert.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(alert.id)}
                    className="shrink-0 rounded-lg border border-[var(--border-col)] px-2.5 py-1 font-medium hover:bg-[var(--card-muted)]"
                  >
                    Dismiss
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
            <span className="text-xs font-medium text-[var(--fg-muted)]">
              Total Requests
            </span>
            <p className="mt-1.5 text-2xl font-semibold">{projects.length}</p>
          </div>
          <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
            <span className="text-xs font-medium text-[var(--fg-muted)]">
              Awaiting Assignment
            </span>
            <p className="mt-1.5 text-2xl font-semibold">{unassignedCount}</p>
          </div>
          <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
            <span className="text-xs font-medium text-[var(--fg-muted)]">
              Completed Boards
            </span>
            <p className="mt-1.5 text-2xl font-semibold">{completedCount}</p>
          </div>
          <div className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
            <span className="text-xs font-medium text-[var(--fg-muted)]">
              Quoted Pipeline
            </span>
            <p className="mt-1.5 text-2xl font-semibold">
              {totalQuotedRevenue.toLocaleString()}
            </p>
          </div>
        </section>

        <nav
          aria-label="Admin sections"
          className="flex items-center gap-1 border-b border-[var(--border-col)]"
        >
          {(
            [
              { id: "requests", label: `Requests (${projects.length})` },
              { id: "team", label: `Team & Roles (${allUsers.length})` },
              { id: "activity", label: "Activity Log" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id)}
              className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${adminTab === t.id
                  ? "border-emerald-500 text-[var(--fg)]"
                  : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {adminTab === "requests" ? (
          <div className="space-y-6">
            <section className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                  Pipeline Stage Distribution
                </h2>
                <span className="text-xs text-[var(--fg-muted)]">
                  {projects.filter((p) => p.quoteStatus === "accepted").length} quotes accepted •{" "}
                  {projects.filter((p) => p.pcbSpecs.urgency === "Express").length} express
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {PCB_STAGES.map((stage) => {
                  const count = projects.filter((p) => p.stage === stage).length;
                  const pct = projects.length > 0 ? Math.round((count / projects.length) * 100) : 0;
                  return (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => setFilterStage(filterStage === stage ? "all" : stage)}
                      className={`rounded-lg border p-2.5 text-left transition ${filterStage === stage
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-[var(--border-col)] bg-[var(--card-muted)]/35 hover:border-[var(--brand)]"
                        }`}
                    >
                      <p className="truncate text-[11px] font-medium text-[var(--fg-muted)]">{stage}</p>
                      <p className="mt-1 text-lg font-semibold">
                        {count}{" "}
                        <span className="text-[11px] font-normal text-[var(--fg-muted)]">({pct}%)</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id={tableCaptionId} className="text-base font-semibold">
                  PCB Work Requests
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <search className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Search PCB projects"
                      placeholder="Search project, client, staff..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="aron-input !min-h-[40px] !w-56 !pl-9 text-xs"
                    />
                  </search>
                  <label htmlFor="stage-filter" className="text-xs font-semibold text-[var(--fg-muted)]">
                    Filter:
                  </label>
                  <select
                    id="stage-filter"
                    value={filterStage}
                    onChange={(e) => setFilterStage(e.target.value)}
                    className="aron-select !min-h-[40px] !w-auto text-sm"
                  >
                    <option value="all">All Requests</option>
                    <option value="unassigned">Unassigned Only</option>
                    <option value="Request Submitted">Request Submitted</option>
                    <option value="Assigned">Assigned</option>
                    <option value="Schematic & PCB Layout">Schematic &amp; PCB Layout</option>
                    <option value="Fabrication & Assembly">Fabrication &amp; Assembly</option>
                    <option value="QC & Testing">QC &amp; Testing</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const rows = [
                        ["ID", "Title", "Client", "Email", "Stage", "Staff", "Quote", "QuoteStatus", "Urgency", "Quantity", "Created"],
                        ...filteredProjects.map((p) => [
                          p.id,
                          p.title,
                          p.clientName,
                          p.clientEmail,
                          p.stage,
                          p.assignedStaffName || "Unassigned",
                          p.quotedAmount !== undefined ? `${p.currency || "INR"} ${p.quotedAmount}` : "",
                          p.quoteStatus || "pending",
                          p.pcbSpecs.urgency,
                          String(p.pcbSpecs.quantity),
                          new Date(p.createdAt).toISOString(),
                        ]),
                      ];
                      const csv = rows
                        .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
                        .join("\n");
                      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `aronlabz-projects-${new Date().toISOString().slice(0, 10)}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 text-xs font-medium hover:bg-[var(--card-muted)]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </button>
                </div>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-labelledby={tableCaptionId}
                className="table-wrapper aron-scroll"
              >
                <table className="aron-table">
                  <thead>
                    <tr>
                      <th scope="col">Project</th>
                      <th scope="col">Client</th>
                      <th scope="col">Specs</th>
                      <th scope="col">Stage</th>
                      <th scope="col">Assigned Staff</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProjects.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-[var(--fg-muted)]">
                          No matching PCB requests found.
                        </td>
                      </tr>
                    ) : (
                      filteredProjects.map((proj) => (
                        <tr key={proj.id}>
                          <th scope="row">
                            <div className="font-semibold">{proj.title}</div>
                            <div className="mt-0.5 font-mono text-xs text-[var(--fg-muted)]">
                              {proj.id}
                            </div>
                          </th>
                          <td data-label="Client">
                            <div className="text-sm font-medium">{proj.clientName}</div>
                            <div className="text-xs text-[var(--fg-muted)]">{proj.clientEmail}</div>
                          </td>
                          <td data-label="Specs" className="text-xs">
                            {proj.pcbSpecs.layers} • {proj.pcbSpecs.dimensionsMm} • Qty{" "}
                            {proj.pcbSpecs.quantity}
                          </td>
                          <td data-label="Stage">
                            <span className="inline-flex rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-500">
                              {proj.stage}
                            </span>
                          </td>
                          <td data-label="Assigned Staff" className="text-sm">
                            {proj.assignedStaffName || (
                              <span className="font-medium text-amber-500">Unassigned</span>
                            )}
                          </td>
                          <td data-label="Actions">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => openAssignModal(proj)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                {proj.assignedStaffId ? "Reassign" : "Assign Staff"}
                              </button>
                              <button
                                type="button"
                                onClick={() => openInspectProject(proj, "all")}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-col)] px-3 text-xs font-medium hover:bg-[var(--card-muted)]"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => openInspectProject(proj, "chat")}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 text-xs font-medium text-sky-600 hover:bg-sky-500/20 dark:text-sky-400"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Chat
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : null}

        {adminTab === "team" ? (
          <div className="space-y-6">
            {staffWorkload.length > 0 ? (
              <section className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
                <h2 className="text-sm font-semibold text-[var(--fg)]">
                  Engineer Active Workload
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {staffWorkload.map(({ staff, activeCount }) => (
                    <div
                      key={staff.uid}
                      className="rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/35 p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="truncate">{staff.name}</span>
                        <span className="font-mono text-emerald-500">
                          {activeCount} active
                        </span>
                      </div>
                      <progress
                        value={Math.min(10, activeCount)}
                        max={10}
                        className="mt-2 h-2 w-full overflow-hidden rounded-full"
                      />
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
              <h2 className="text-base font-semibold">
                Team &amp; Role Management ({allUsers.length})
              </h2>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                Create Client or Staff accounts with a temporary password (forced change on first login) and/or send an email setup link.
              </p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newStaffName.trim() || !newStaffEmail.trim() || newStaffTempPwd.length < 8) {
                    setStaffError("Provide name, valid email, and temporary password (8+ chars).");
                    return;
                  }
                  setCreatingStaff(true);
                  setStaffError(null);
                  setStaffFeedback(null);
                  setCreatedCreds(null);
                  try {
                    const res = await createUserAccountByAdmin({
                      name: newStaffName,
                      email: newStaffEmail,
                      role: newUserRole,
                      specialty: newStaffSpec,
                      phone: newUserPhone,
                      tempPassword: newStaffTempPwd,
                      sendSetupEmail: sendSetupLink,
                    });
                    setCreatedCreds({
                      name: newStaffName.trim(),
                      email: res.email,
                      role: newUserRole,
                      phone: newUserPhone.trim(),
                      tempPassword: res.tempPassword,
                      setupEmailSent: res.setupEmailSent,
                    });
                    setStaffFeedback(
                      `${newUserRole === "staff" ? "Staff" : "Client"} account created for ${newStaffName.trim()}${res.setupEmailSent
                        ? " and a password setup email link was sent!"
                        : "!"
                      }`
                    );
                    setNewStaffName("");
                    setNewStaffEmail("");
                    setNewStaffSpec("");
                    setNewUserPhone("");
                  } catch (err) {
                    setStaffError(
                      err instanceof Error ? err.message : "Failed to create account."
                    );
                  } finally {
                    setCreatingStaff(false);
                  }
                }}
                className="mt-4 space-y-3 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-4"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  <select
                    aria-label="New account role"
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as "client" | "staff")}
                    className="aron-select !min-h-[42px] text-xs font-semibold"
                  >
                    <option value="client">Role: Client</option>
                    <option value="staff">Role: Staff</option>
                  </select>
                  <input
                    type="text"
                    required
                    aria-label="New user name"
                    placeholder="Full Name"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    className="aron-input !min-h-[42px] text-xs"
                  />
                  <input
                    type="text"
                    required
                    minLength={3}
                    aria-label="New user email or username"
                    placeholder="Email or Username (e.g. rahul_dev)"
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    className="aron-input !min-h-[42px] text-xs"
                  />
                  <input
                    type="text"
                    required={newUserRole === "staff"}
                    list={newUserRole === "staff" ? "staff-specialties" : undefined}
                    aria-label={
                      newUserRole === "staff"
                        ? "Staff speciality"
                        : "Phone or WhatsApp number (optional)"
                    }
                    placeholder={
                      newUserRole === "staff"
                        ? "Speciality (e.g. Software Dev, Hardware Eng)"
                        : "WhatsApp / Phone (with country code)"
                    }
                    value={newUserRole === "staff" ? newStaffSpec : newUserPhone}
                    onChange={(e) =>
                      newUserRole === "staff"
                        ? setNewStaffSpec(e.target.value)
                        : setNewUserPhone(e.target.value)
                    }
                    className="aron-input !min-h-[42px] text-xs"
                  />
                  <datalist id="staff-specialties">
                    <option value="Hardware Engineering" />
                    <option value="Software Dev" />
                    <option value="PCB Layout & Routing" />
                    <option value="Firmware & Embedded" />
                    <option value="QC & Testing" />
                    <option value="DFM & Fabrication" />
                  </datalist>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      minLength={8}
                      aria-label="Temporary password"
                      placeholder="Temp password (8+ chars)"
                      value={newStaffTempPwd}
                      onChange={(e) => setNewStaffTempPwd(e.target.value)}
                      className="aron-input !min-h-[42px] flex-1 font-mono text-xs"
                    />
                    <button
                      type="button"
                      title="Generate random temporary password"
                      onClick={() => {
                        const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
                        setNewStaffTempPwd(`Aron#${rand}`);
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs hover:bg-[var(--card-muted)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--fg-muted)]">
                    <input
                      type="checkbox"
                      checked={sendSetupLink}
                      onChange={(e) => setSendSetupLink(e.target.checked)}
                    />
                    <span>Also email password-setup link via Firebase Auth (free)</span>
                  </label>

                  <button
                    type="submit"
                    disabled={creatingStaff}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {creatingStaff
                      ? "Creating..."
                      : newUserRole === "staff"
                        ? "Create Staff Account"
                        : "Create Client Account"}
                  </button>
                </div>

                {staffError ? (
                  <p role="alert" className="text-xs text-red-500">
                    {staffError}
                  </p>
                ) : null}

                {staffFeedback ? (
                  <p role="status" className="text-xs font-medium text-emerald-500">
                    {staffFeedback}
                  </p>
                ) : null}

                {createdCreds ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-emerald-600">
                        Share these temporary credentials with {createdCreds.name} ({createdCreds.role}) — they will be prompted to set a new password on first login:
                      </p>
                      <p className="mt-1 font-mono">
                        Email: {createdCreds.email} | Temp Password: {createdCreds.tempPassword}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const loginUrl = window.location.href.replace(/\/admin\/?$/, "/auth");
                          const msg = `Welcome to TraceSync!\nLogin URL: ${loginUrl}\nEmail: ${createdCreds.email}\nTemporary Password: ${createdCreds.tempPassword}\n(You will be asked to change this password on your first sign-in.)`;
                          void navigator.clipboard?.writeText(msg);
                          setStaffFeedback("Copied login credentials to clipboard!");
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 font-semibold hover:bg-[var(--card-muted)]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy
                      </button>
                      <a
                        href={(() => {
                          const loginUrl =
                            typeof window !== "undefined"
                              ? window.location.href.replace(/\/admin\/?$/, "/auth")
                              : "https://emmibot123.github.io/clientportal/auth/";
                          const msg = `Welcome to TraceSync!\nLogin URL: ${loginUrl}\nEmail: ${createdCreds.email}\nTemporary Password: ${createdCreds.tempPassword}\n(You will be asked to change this password on your first sign-in.)`;
                          const digits = (createdCreds.phone || "").replace(/[^0-9]/g, "");
                          return digits
                            ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
                            : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                        })()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Share on WhatsApp
                      </a>
                    </div>
                  </div>
                ) : null}
              </form>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users by name or email..."
                  className="aron-input !min-h-[38px] max-w-xs text-xs"
                />
                <div className="flex items-center gap-1.5">
                  {(["all", "client", "staff", "admin"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setUserRoleFilter(r)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium capitalize ${userRoleFilter === r
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-600"
                          : "border-[var(--border-col)] bg-[var(--card)] text-[var(--fg-muted)]"
                        }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {allUsers
                  .filter((member) => {
                    if (userRoleFilter !== "all" && member.role !== userRoleFilter) return false;
                    const q = userSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      member.name.toLowerCase().includes(q) ||
                      member.email.toLowerCase().includes(q) ||
                      (member.specialty || "").toLowerCase().includes(q)
                    );
                  })
                  .map((member) => (
                    <div
                      key={member.uid}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedMemberForProjects(member)}
                            className="truncate text-left text-sm font-semibold hover:text-emerald-600 hover:underline"
                          >
                            {member.name}
                          </button>
                          <span className="rounded bg-[var(--card)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--fg-muted)]">
                            {member.role}
                          </span>
                          {member.role === "staff" && member.specialty ? (
                            <span className="rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                              {member.specialty}
                            </span>
                          ) : null}
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold capitalize ${member.availability === "in_call"
                                ? "bg-amber-500/15 text-amber-500"
                                : member.availability === "busy"
                                  ? "bg-red-500/15 text-red-400"
                                  : "bg-emerald-500/10 text-emerald-400"
                              }`}
                          >
                            {(member.availability || "available").replace("_", " ")}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[var(--fg-muted)]">
                          {member.username ? `@${member.username}` : member.email} {member.specialty ? `• ${member.specialty}` : ""}
                          {member.dateOfBirth ? ` • DOB: ${member.dateOfBirth}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {member.role === "staff" && !isDemoMode ? (
                          <button
                            type="button"
                            title="Send password setup/reset link to staff email"
                            onClick={async () => {
                              setStaffError(null);
                              try {
                                await sendStaffPasswordSetupEmail(member.email);
                                setStaffFeedback(`Password setup email sent to ${member.email}.`);
                              } catch (err) {
                                setStaffError(
                                  err instanceof Error ? err.message : "Could not send setup link."
                                );
                              }
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium hover:border-[var(--brand)]"
                          >
                            <Mail className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            Send Link
                          </button>
                        ) : null}
                        <select
                          aria-label={`Role for ${member.name}`}
                          value={member.role}
                          onChange={(e) =>
                            void updateUserRole({
                              uid: member.uid,
                              role: e.target.value as UserRole,
                            })
                          }
                          className="aron-select !min-h-[40px] !w-auto text-xs font-semibold"
                        >
                          <option value="client">Client</option>
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                        {member.uid !== user.uid ? (
                          <button
                            type="button"
                            title={`Delete ${member.name}`}
                            aria-label={`Delete ${member.name}`}
                            onClick={async () => {
                              if (
                                typeof window !== "undefined" &&
                                !window.confirm(
                                  `Remove ${member.name} (${member.role}) from TraceSync?`
                                )
                              ) {
                                return;
                              }
                              setStaffError(null);
                              try {
                                await deleteUserAccountByAdmin(member.uid);
                                setStaffFeedback(`Removed ${member.name} (${member.role}).`);
                              } catch (err) {
                                setStaffError(
                                  err instanceof Error ? err.message : "Could not delete user."
                                );
                              }
                            }}
                            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        ) : null}

        {adminTab === "activity" ? (
          <section className="rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Audit Log &amp; Global Activity Feed</h2>
                <p className="text-xs text-[var(--fg-muted)]">
                  Chronological feed of stage transitions, engineer assignments, quotes, and system alerts.
                </p>
              </div>
              <input
                type="search"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filter activity..."
                className="aron-input !min-h-[38px] max-w-xs text-xs"
              />
            </div>

            <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
              {(() => {
                const q = auditFilter.trim().toLowerCase();
                const stageEvents = projects.flatMap((p) =>
                  (p.stageHistory || []).map((h, idx) => ({
                    id: `st-${p.id}-${idx}-${h.updatedAt}`,
                    title: `${p.title} → ${h.stage}`,
                    detail: `${h.note} (by ${h.updatedBy})`,
                    ts: h.updatedAt,
                    badge: "Stage",
                  }))
                );
                const notifEvents = notifications.map((n) => ({
                  id: `nt-${n.id}`,
                  title: n.title,
                  detail: n.body,
                  ts: n.createdAt,
                  badge: n.type.replace("_", " "),
                }));
                const feed = [...stageEvents, ...notifEvents]
                  .filter((ev) =>
                    !q
                      ? true
                      : ev.title.toLowerCase().includes(q) ||
                      ev.detail.toLowerCase().includes(q) ||
                      ev.badge.toLowerCase().includes(q)
                  )
                  .sort((a, b) => b.ts - a.ts)
                  .slice(0, 40);

                if (feed.length === 0) {
                  return (
                    <li className="rounded-xl border border-dashed border-[var(--border-col)] p-6 text-center text-xs text-[var(--fg-muted)]">
                      No matching activity events yet.
                    </li>
                  );
                }

                return feed.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-500">
                          {ev.badge}
                        </span>
                        <span className="font-semibold">{ev.title}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[var(--fg-muted)]">{ev.detail}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--fg-muted)]">
                      {new Date(ev.ts).toLocaleString()}
                    </span>
                  </li>
                ));
              })()}
            </ul>
          </section>
        ) : null}
      </main>

      <ModalDialog
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title="Assign Staff Engineer"
        subtitle={assignTarget ? `Project: ${assignTarget.title}` : undefined}
        maxWidthClass="w-full max-w-lg"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor={staffSelectId} className="block text-sm font-semibold">
              Select Staff Engineer
            </label>
            <select
              id={staffSelectId}
              required
              value={selectedStaffUid}
              onChange={(e) => setSelectedStaffUid(e.target.value)}
              className="aron-select"
            >
              {staffList.length === 0 ? (
                <option value="">No staff engineers available yet</option>
              ) : (
                staffList.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name} {s.specialty ? `(${s.specialty})` : ""}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor={assignNoteId} className="block text-sm font-semibold">
              Assignment Note (visible on timeline)
            </label>
            <textarea
              id={assignNoteId}
              value={assignNote}
              onChange={(e) => setAssignNote(e.target.value)}
              placeholder="e.g., Prioritize 4-layer impedance control and send 3D render before fabrication."
              className="aron-textarea"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignTarget(null)}
              className="min-h-[44px] rounded-xl border border-[var(--border-col)] px-4 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={assigning || !selectedStaffUid}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {assigning ? "Assigning..." : "Confirm Assignment"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(inspectProject)}
        onClose={() => setInspectProject(null)}
        title={inspectProject?.title || "Project Details"}
        subtitle={
          inspectProject
            ? `Client: ${inspectProject.clientName} • Assigned: ${inspectProject.assignedStaffName || "Unassigned"
            }`
            : undefined
        }
        maxWidthClass="w-full max-w-4xl"
      >
        {inspectProject ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="cred-tab-bar flex-1">
                {(
                  [
                    { id: "all", label: "All Details" },
                    { id: "stages", label: "Stages" },
                    { id: "chat", label: `Chat (${inspectMessages.length})` },
                    {
                      id: "media",
                      label: `Calls & Photos (${inspectCalls.length + inspectGroupCalls.length + inspectImages.length})`,
                    },
                    { id: "details", label: "Specs & Quote" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInspectTab(tab.id)}
                    className={`cred-tab-pill ${inspectTab === tab.id ? "is-active" : ""}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={async () => {
                  const next = !inspectProject.showDfmAndShipping;
                  await toggleDfmAndShipping({
                    projectId: inspectProject.id,
                    show: next,
                  });
                  setInspectProject({
                    ...inspectProject,
                    showDfmAndShipping: next,
                  });
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  inspectProject.showDfmAndShipping
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                    : "border-[var(--border-col)] bg-white text-slate-600 hover:border-slate-400"
                }`}
              >
                {inspectProject.showDfmAndShipping
                  ? "DFM & Shipping: Shown"
                  : "+ Show DFM & Shipping"}
              </button>
            </div>

            {inspectTab === "chat" ? (
              <div>
                <h2 className="mb-3 text-base font-bold">
                  Group Chat — Client, Admin &amp; Staff ({inspectMessages.length})
                </h2>
                <ProjectChat
                  project={inspectProject}
                  currentUser={user}
                  messages={inspectMessages}
                />
              </div>
            ) : null}

            {(inspectTab === "all" || inspectTab === "details") ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex-1">
                    <p className="text-sm text-[var(--fg-muted)]">{inspectProject.description}</p>
                    <AttachmentList
                      attachments={inspectProject.attachments}
                      projectId={inspectProject.id}
                    />
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/40 px-3 py-1.5 text-xs font-medium hover:border-emerald-500">
                      <span>+ Upload Gerber ZIP / Project File</span>
                      <input
                        type="file"
                        accept=".zip,.gbr,.gtl,.gbl,.gts,.gbs,.gto,.gbo,.gm1,.gko,.drl,.csv,.pdf,.txt"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file || !user) return;
                          const added = await uploadProjectAttachment({
                            project: inspectProject,
                            file,
                            uploader: user,
                          });
                          setInspectProject({
                            ...inspectProject,
                            attachments: [...(inspectProject.attachments || []), added],
                          });
                        }}
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setOutgoingCall({
                          project: inspectProject,
                          calleeUid: inspectProject.clientId,
                          calleeName: inspectProject.clientName,
                          callType: "video",
                        })
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-3 text-xs font-semibold hover:border-emerald-500"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                      Call Client
                    </button>
                    {inspectProject.assignedStaffId ? (
                      <button
                        type="button"
                        onClick={() =>
                          setOutgoingCall({
                            project: inspectProject,
                            calleeUid: inspectProject.assignedStaffId!,
                            calleeName: inspectProject.assignedStaffName || "Staff Engineer",
                            callType: "video",
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-3 text-xs font-semibold hover:border-emerald-500"
                      >
                        <Video className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                        Call Staff
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setShowTeamCall(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Group Call
                    </button>
                    <ProjectReportButton
                      project={inspectProject}
                      images={inspectImages}
                      messages={inspectMessages}
                      calls={inspectCalls}
                      groupCalls={inspectGroupCalls}
                      includeStaffClientChat
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          typeof window !== "undefined" &&
                          !window.confirm(`Delete project "${inspectProject.title}" permanently?`)
                        ) {
                          return;
                        }
                        await deleteProjectByAdmin(inspectProject.id);
                        setInspectProject(null);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 text-xs font-semibold text-red-500 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete Project
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
                      Client Details
                    </p>
                    <p className="mt-1 font-semibold">{inspectProject.clientName}</p>
                    <p className="text-[var(--fg-muted)]">{inspectProject.clientEmail}</p>
                    <p className="text-[var(--fg-muted)]">
                      Phone: {inspectProject.clientPhone || "N/A"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
                      Engineering &amp; Stage
                    </p>
                    <p className="mt-1 font-semibold">
                      Staff: {inspectProject.assignedStaffName || "Unassigned"}
                    </p>
                    <p className="text-emerald-600 dark:text-emerald-400">
                      Stage: {inspectProject.stage}
                    </p>
                    <p className="text-[var(--fg-muted)]">
                      Updated: {new Date(inspectProject.updatedAt).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
                      PCB Specifications
                    </p>
                    <p className="mt-1">
                      {inspectProject.pcbSpecs.layers} • {inspectProject.pcbSpecs.dimensionsMm} mm
                    </p>
                    <p className="text-[var(--fg-muted)]">
                      Thickness: {inspectProject.pcbSpecs.thicknessMm} mm • Qty{" "}
                      {inspectProject.pcbSpecs.quantity}
                    </p>
                    <p className="text-[var(--fg-muted)]">
                      Finish: {inspectProject.pcbSpecs.surfaceFinish} • Mask:{" "}
                      {inspectProject.pcbSpecs.solderMask} ({inspectProject.pcbSpecs.urgency})
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--fg-muted)]">
                      Quote &amp; Status
                    </p>
                    <p className="mt-1 font-semibold">
                      {inspectProject.quotedAmount !== undefined
                        ? `${inspectProject.currency || "INR"} ${inspectProject.quotedAmount.toLocaleString()} (${inspectProject.estimatedDays ?? 7}d)`
                        : "Not quoted yet"}
                    </p>
                    <p className="text-[var(--fg-muted)]">
                      Status: {(inspectProject.quoteStatus || "pending").replace("_", " ")}
                    </p>
                    {inspectProject.quoteNote ? (
                      <p className="text-[var(--fg-muted)]">
                        Note: {inspectProject.quoteNote}
                      </p>
                    ) : null}
                  </div>
                </div>
              </>
            ) : null}

            {(inspectTab === "all" || inspectTab === "details") ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!user) return;
                  setSavingQuote(true);
                  try {
                    const amt = Math.max(0, Number(quoteAmount) || 0);
                    const days = Math.max(1, Number(quoteDays) || 7);
                    await updateProjectQuote({
                      project: inspectProject,
                      quotedAmount: amt,
                      currency: quoteCurrency,
                      estimatedDays: days,
                      adminName: user.name,
                    });
                    setInspectProject({
                      ...inspectProject,
                      quotedAmount: amt,
                      currency: quoteCurrency,
                      estimatedDays: days,
                    });
                  } finally {
                    setSavingQuote(false);
                  }
                }}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/35 p-3.5 sm:grid-cols-4"
              >
                <input
                  type="number"
                  min={0}
                  required
                  aria-label="Quoted amount"
                  placeholder="Quote Amount"
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                  className="aron-input !min-h-[40px] text-xs"
                />
                <select
                  aria-label="Currency"
                  value={quoteCurrency}
                  onChange={(e) => setQuoteCurrency(e.target.value)}
                  className="aron-select !min-h-[40px] text-xs"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={365}
                  required
                  aria-label="Estimated days"
                  placeholder="ETA Days"
                  value={quoteDays}
                  onChange={(e) => setQuoteDays(e.target.value)}
                  className="aron-input !min-h-[40px] text-xs"
                />
                <button
                  type="submit"
                  disabled={savingQuote}
                  className="min-h-[40px] rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
                >
                  {savingQuote ? "Saving..." : "Set Quote & ETA"}
                </button>
              </form>
            ) : null}

            {(inspectTab === "all" || inspectTab === "stages") ? (
              <>
                <StageTimeline
                  currentStage={inspectProject.stage}
                  stages={inspectProject.customStages}
                  history={inspectProject.stageHistory}
                />
                {inspectProject.showDfmAndShipping ? (
                  <>
                    <DfmChecklistCard
                      project={inspectProject}
                      currentUser={user}
                      editable
                    />
                    <ShippingTrackerCard
                      project={inspectProject}
                      currentUser={user}
                      editable
                    />
                  </>
                ) : null}
              </>
            ) : null}
            {(inspectTab === "all" || inspectTab === "media") ? (
              <>
                <div>
                  <h2 className="mb-3 text-base font-bold">
                    Uploaded PCB Images ({inspectImages.length})
                  </h2>
                  <ImageGalleryModal images={inspectImages} currentUser={user} />
                </div>
                <div>
                  <h2 className="mb-3 text-base font-bold">
                    Call History ({inspectCalls.length + inspectGroupCalls.length})
                  </h2>
                  <CallHistoryList calls={inspectCalls} groupCalls={inspectGroupCalls} />
                </div>
                <div>
                  <h2 className="mb-3 text-base font-bold">
                    Scheduled Calls &amp; Meetings ({inspectMeetings.length})
                  </h2>
                  <MeetingScheduler
                    project={inspectProject}
                    currentUser={user}
                    meetings={inspectMeetings}
                  />
                </div>
              </>
            ) : null}
            {inspectTab === "all" ? (
              <div>
                <h2 className="mb-3 text-base font-bold">
                  Group Chat — Client, Admin &amp; Staff ({inspectMessages.length})
                </h2>
                <ProjectChat
                  project={inspectProject}
                  currentUser={user}
                  messages={inspectMessages}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={Boolean(selectedMemberForProjects)}
        onClose={() => setSelectedMemberForProjects(null)}
        title={
          selectedMemberForProjects
            ? `${selectedMemberForProjects.name} — Projects & Reports`
            : "User Projects"
        }
        subtitle={
          selectedMemberForProjects
            ? `${selectedMemberForProjects.email} (${selectedMemberForProjects.role})`
            : undefined
        }
        maxWidthClass="w-full max-w-3xl"
      >
        {selectedMemberForProjects ? (
          <div className="space-y-3">
            {(() => {
              const memberProjects = projects.filter((p) =>
                selectedMemberForProjects.role === "staff"
                  ? p.assignedStaffId === selectedMemberForProjects.uid
                  : p.clientId === selectedMemberForProjects.uid
              );
              if (memberProjects.length === 0) {
                return (
                  <p className="rounded-lg border border-dashed border-[var(--border-col)] p-6 text-center text-xs text-[var(--fg-muted)]">
                    No projects found for {selectedMemberForProjects.name}.
                  </p>
                );
              }
              return memberProjects.map((p) => {
                const dfm = p.dfmChecklist || [];
                const dfmPassed = dfm.filter((d) => d.checked).length;
                return (
                  <div
                    key={p.id}
                    className="rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{p.title}</p>
                        <p className="mt-0.5 text-[var(--fg-muted)]">
                          Stage: <strong>{p.stage}</strong> • Staff:{" "}
                          {p.assignedStaffName || "Unassigned"} • Qty{" "}
                          {p.pcbSpecs.quantity}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMemberForProjects(null);
                            openInspectProject(p, "chat");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 font-semibold text-sky-600 hover:bg-sky-500/20 dark:text-sky-400"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMemberForProjects(null);
                            openInspectProject(p, "all");
                          }}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                        >
                          Inspect &amp; Report
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--fg-muted)]">
                      <span>
                        Quote:{" "}
                        {p.quotedAmount !== undefined
                          ? `${p.currency || "INR"} ${p.quotedAmount.toLocaleString()} (${p.quoteStatus || "pending"})`
                          : "Pending"}
                      </span>
                      {p.showDfmAndShipping ? (
                        <>
                          <span>
                            DFM: {dfm.length > 0 ? `${dfmPassed}/${dfm.length}` : "Default"}
                          </span>
                          <span>
                            Shipping: {p.shippingInfo ? `${p.shippingInfo.courier} (${p.shippingInfo.status})` : "Not shipped"}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        ) : null}
      </ModalDialog>

      <ModalDialog
        open={showNewProjModal}
        onClose={() => setShowNewProjModal(false)}
        title="Create New Project"
        subtitle="Select the Client and optional Staff Engineer for this project."
        maxWidthClass="w-full max-w-lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!user) return;
            const clientObj = allUsers.find((u) => u.uid === npClientUid);
            if (!clientObj || !npTitle.trim()) return;
            const staffObj = staffList.find((s) => s.uid === npStaffUid) || null;
            setCreatingProj(true);
            try {
              await createProjectByAdmin({
                client: clientObj,
                staff: staffObj,
                adminName: user.name,
                title: npTitle,
                description: npDesc,
                pcbSpecs: {
                  layers: npVisibleSpecs.layers ? npLayers : "Custom",
                  dimensionsMm: npVisibleSpecs.dimensions
                    ? npDim.trim() || "100x80"
                    : "N/A",
                  thicknessMm: "1.6 mm",
                  surfaceFinish: "ENIG (Gold)",
                  solderMask: "Aron Emerald Green",
                  quantity: npVisibleSpecs.quantity
                    ? Math.max(1, Number(npQty) || 10)
                    : 1,
                  urgency: npVisibleSpecs.urgency ? npUrgency : "Standard",
                },
                customFields: npCustomFields,
              });
              setNpTitle("");
              setNpDesc("");
              setNpCustomFields([]);
              setShowNewProjModal(false);
            } catch (err) {
              setStaffError(
                err instanceof Error ? err.message : "Failed to create project."
              );
            } finally {
              setCreatingProj(false);
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Client *</label>
              <select
                required
                value={npClientUid}
                onChange={(e) => setNpClientUid(e.target.value)}
                className="aron-select text-xs"
              >
                <option value="">Select Client...</option>
                {allUsers
                  .filter((u) => u.role === "client")
                  .map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.name} ({c.email})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Assign Staff Engineer
              </label>
              <select
                value={npStaffUid}
                onChange={(e) => setNpStaffUid(e.target.value)}
                className="aron-select text-xs"
              >
                <option value="">Unassigned (assign later)</option>
                {staffList.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Project Title *</label>
            <input
              type="text"
              required
              value={npTitle}
              onChange={(e) => setNpTitle(e.target.value)}
              placeholder="e.g. 48V BLDC Motor Controller v2"
              className="aron-input text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Description</label>
            <textarea
              value={npDesc}
              onChange={(e) => setNpDesc(e.target.value)}
              placeholder="Scope, requirements, and notes..."
              className="aron-textarea text-xs"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Project Fields</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["layers", "Layers"],
                    ["dimensions", "Size"],
                    ["quantity", "Qty"],
                    ["urgency", "Urgency"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setNpVisibleSpecs((prev) => ({
                        ...prev,
                        [key]: !prev[key],
                      }))
                    }
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                      npVisibleSpecs[key]
                        ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                        : "border border-[var(--border-col)] text-[var(--fg-muted)] line-through"
                    }`}
                  >
                    {npVisibleSpecs[key] ? `✓ ${label}` : `+ ${label}`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setNpCustomFields((prev) => [
                      ...prev,
                      { label: "", value: "" },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-500 hover:bg-emerald-500/20"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  Add Field
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {npVisibleSpecs.layers ? (
                <input
                  type="text"
                  value={npLayers}
                  onChange={(e) => setNpLayers(e.target.value)}
                  placeholder="Layers"
                  className="aron-input !min-h-[38px] text-xs"
                />
              ) : null}
              {npVisibleSpecs.dimensions ? (
                <input
                  type="text"
                  value={npDim}
                  onChange={(e) => setNpDim(e.target.value)}
                  placeholder="Size (mm)"
                  className="aron-input !min-h-[38px] text-xs"
                />
              ) : null}
              {npVisibleSpecs.quantity ? (
                <input
                  type="number"
                  min={1}
                  value={npQty}
                  onChange={(e) => setNpQty(e.target.value)}
                  placeholder="Qty"
                  className="aron-input !min-h-[38px] text-xs"
                />
              ) : null}
              {npVisibleSpecs.urgency ? (
                <select
                  value={npUrgency}
                  onChange={(e) =>
                    setNpUrgency(e.target.value as "Standard" | "Express")
                  }
                  className="aron-select !min-h-[38px] text-xs"
                >
                  <option value="Standard">Standard</option>
                  <option value="Express">Express</option>
                </select>
              ) : null}
            </div>

            {npCustomFields.length > 0 ? (
              <div className="space-y-2 pt-1">
                {npCustomFields.map((cf, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={cf.label}
                      onChange={(e) =>
                        setNpCustomFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Field name (e.g. MCU, Voltage)"
                      className="aron-input !min-h-[36px] flex-1 text-xs"
                    />
                    <input
                      type="text"
                      value={cf.value}
                      onChange={(e) =>
                        setNpCustomFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, value: e.target.value } : item
                          )
                        )
                      }
                      placeholder="Value"
                      className="aron-input !min-h-[36px] flex-1 text-xs"
                    />
                    <button
                      type="button"
                      title="Remove field"
                      onClick={() =>
                        setNpCustomFields((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowNewProjModal(false)}
              className="min-h-[40px] rounded-lg border border-[var(--border-col)] px-4 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingProj || !npClientUid || !npTitle.trim()}
              className="min-h-[40px] rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {creatingProj ? "Creating..." : "Create Project"}
            </button>
          </div>
        </form>
      </ModalDialog>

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
          project={inspectProject}
          onStartDirectCall={setOutgoingCall}
          onStartGroupCall={setOutgoingGroup}
        />
      ) : null}

      {user ? (
        <ModalDialog
          open={showStandup}
          onClose={() => setShowStandup(false)}
          title="Staff & Admin Standup Group"
          subtitle="View and post daily completed-work updates across all Staff and Admins."
          maxWidthClass="w-full max-w-3xl"
        >
          <TeamStandupPanel currentUser={user} projects={projects} />
        </ModalDialog>
      ) : null}
    </div>
  );
}
