"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ImagePlus,
  Layers,
  MessageSquare,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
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
import { ModalDialog } from "@/components/ModalDialog";
import { PcbWorkingOverlay } from "@/components/PcbWorkingOverlay";
import { ProjectChat } from "@/components/ProjectChat";
import { ProjectReportButton } from "@/components/ProjectReportButton";
import { ShippingTrackerCard } from "@/components/ShippingTrackerCard";
import { getStageProgressPercent, StageTimeline } from "@/components/StageTimeline";
import { TeamCallModal } from "@/components/TeamCallModal";
import { TeamStandupPanel } from "@/components/TeamStandupPanel";
import { useAuth } from "@/context/AuthContext";
import { getDashboardRoute } from "@/lib/role-routing";
import {
  markAllNotificationsRead,
  markNotificationRead,
  markProjectNotificationsRead,
  subscribeAllUsers,
  subscribeNotifications,
  subscribeProjectImages,
  subscribeProjectMeetings,
  subscribeProjectMessages,
  subscribeProjectsForUser,
  toggleDfmAndShipping,
  updateProjectStage,
  updateProjectStagesList,
  uploadProjectAttachment,
  uploadProjectImage,
} from "@/lib/pcb-service";
import { subscribeProjectCalls, subscribeProjectGroupCalls } from "@/lib/webrtc";
import {
  PCB_STAGES,
  type AppNotification,
  type AppUser,
  type CallSession,
  type GroupCallRoom,
  type PcbProject,
  type PcbStage,
  type ProjectImage,
  type ProjectMeeting,
  type ProjectMessage,
} from "@/types/pcb";

export default function StaffWorkspacePage() {
  const router = useRouter();
  const { user, loading, isDemoMode } = useAuth();
  const [projects, setProjects] = useState<PcbProject[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const [showStandup, setShowStandup] = useState(false);
  const [activeTab, setActiveTab] = useState<"stage" | "dfm" | "photos" | "chat" | "calls">("stage");
  const [mobileTab, setMobileTab] = useState<"projects" | "alerts">("projects");
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [newCustomStage, setNewCustomStage] = useState("");
  const [savingStages, setSavingStages] = useState(false);

  // Stage update form state
  const [nextStage, setNextStage] = useState<PcbStage>("Schematic & PCB Layout");
  const [stageNote, setStageNote] = useState("");
  const [updatingStage, setUpdatingStage] = useState(false);

  // Image upload form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageCaption, setImageCaption] = useState("");
  const [imageStage, setImageStage] = useState<PcbStage>("Schematic & PCB Layout");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [gerberFile, setGerberFile] = useState<File | null>(null);
  const [uploadingGerber, setUploadingGerber] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const stageSelectId = useId();
  const stageNoteId = useId();
  const imgFileId = useId();
  const imgCaptionId = useId();
  const imgStageId = useId();

  useEffect(() => {
    if (isDemoMode || loading) return;
    if (!user) {
      router.replace("/auth");
      return;
    }
    if (user.role !== "staff" && user.role !== "admin") {
      router.replace(getDashboardRoute(user.role));
    }
  }, [isDemoMode, loading, user, router]);

  useEffect(() => {
    if (!user || (user.role !== "staff" && user.role !== "admin")) return;
    const unsubProj = subscribeProjectsForUser(user, (list) => {
      setProjects(list);
      setSelectedId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        if (list[0]) {
          setNextStage(list[0].stage);
          setImageStage(list[0].stage);
          return list[0].id;
        }
        return null;
      });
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

  const handleStageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !user) return;
    setUpdatingStage(true);
    setFeedback(null);
    setErrorBanner(null);
    try {
      await updateProjectStage({
        project: selectedProject,
        stage: nextStage,
        note: stageNote,
        actor: user,
      });
      setStageNote("");
      setFeedback(`Updated stage to "${nextStage}" and notified the client.`);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to update project stage."
      );
    } finally {
      setUpdatingStage(false);
    }
  };

  const handleImageUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !user || !imageFile) return;
    setUploadingImg(true);
    setFeedback(null);
    setErrorBanner(null);
    try {
      const isGerberOrDoc = /\.(zip|gbr|gtl|gbl|gts|gbs|gto|gbo|gtp|gbp|gm1|gm2|gko|drl|xln|ger|csv|pdf|txt)$/i.test(
        imageFile.name
      );
      if (isGerberOrDoc) {
        const added = await uploadProjectAttachment({
          project: selectedProject,
          file: imageFile,
          uploader: user,
        });
        setImageFile(null);
        setImageCaption("");
        const input = document.getElementById(imgFileId) as HTMLInputElement | null;
        if (input) input.value = "";
        setFeedback(
          `Uploaded Gerber / project file "${added.name}" — now viewable in Client, Staff & Admin.`
        );
        return;
      }

      await uploadProjectImage({
        project: selectedProject,
        file: imageFile,
        caption: imageCaption,
        stage: imageStage,
        uploader: user,
      });
      setImageFile(null);
      setImageCaption("");
      const input = document.getElementById(imgFileId) as HTMLInputElement | null;
      if (input) input.value = "";
      setFeedback("Uploaded PCB progress image! Client & Admin can inspect it now.");
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to upload PCB image."
      );
    } finally {
      setUploadingImg(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppNavbar />
        <main className="mx-auto max-w-7xl px-5 py-16 text-sm text-[var(--fg-muted)]">
          Loading Staff Workspace...
        </main>
      </div>
    );
  }

  if (!user || (user.role !== "staff" && user.role !== "admin")) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppNavbar />
        <DemoBanner />
        <main className="mx-auto max-w-xl px-5 py-20 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" aria-hidden="true" />
          <h1 className="mt-3 text-2xl font-bold">Staff Engineer Access Required</h1>
          <p className="mt-2 text-sm text-[var(--fg-muted)]">
            {isDemoMode
              ? "Use the Demo Role switcher in the top bar and select Staff to manage assigned PCB builds."
              : "Ask your TraceSync Admin to assign the Staff role to your account."}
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

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 pb-24 sm:px-5 lg:py-8 lg:pb-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="cred-kicker">Engineering Desk</span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Staff Workspace
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStandup(true)}
              className="cred-btn-secondary"
            >
              <MessageSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Team Standup
            </button>
            <button
              type="button"
              onClick={() => setShowTeamCall(true)}
              className="cred-btn-secondary"
            >
              <Users className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Call Admin / Group Call
            </button>
          </div>
        </div>

        {errorBanner ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-400"
          >
            {errorBanner}
          </div>
        ) : null}

        {feedback ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm font-medium text-emerald-500"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        ) : null}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="cred-card p-4">
            <span className="cred-kicker">Assigned Projects</span>
            <p className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight">
              {projects.length}
            </p>
          </div>
          <div className="cred-card p-4">
            <span className="cred-kicker">In Progress</span>
            <p className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight">
              {projects.filter((p) => p.stage !== "Completed").length}
            </p>
          </div>
          <div className="cred-card p-4">
            <span className="cred-kicker">Completed</span>
            <p className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight">
              {projects.filter((p) => p.stage === "Completed").length}
            </p>
          </div>
          <div className="cred-card p-4">
            <span className="cred-kicker">Unread Updates</span>
            <p className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight">
              {notifications.filter((n) => !n.read).length}
            </p>
          </div>
        </section>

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

        <div className={`grid grid-cols-1 gap-6 lg:grid-cols-12 ${mobileTab === "alerts" ? "hidden lg:grid" : ""}`}>
          <aside className={`space-y-3 lg:col-span-4 ${mobileShowDetail ? "hidden lg:block" : ""}`}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              Assigned Projects ({projects.length})
            </h2>
            {projects.length > 0 ? (
              <input
                type="search"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Search assigned projects..."
                className="aron-input !min-h-[38px] text-xs"
              />
            ) : null}
            {projects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-col)] bg-[var(--card)] p-6 text-center text-sm text-[var(--fg-muted)]">
                No PCB projects assigned to you yet. Admin will assign incoming requests here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {projects
                  .filter((p) => {
                    const q = projectSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      p.title.toLowerCase().includes(q) ||
                      p.clientName.toLowerCase().includes(q) ||
                      p.stage.toLowerCase().includes(q)
                    );
                  })
                  .map((p) => {
                    const active = p.id === selectedProject?.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(p.id);
                          setNextStage(p.stage);
                          setImageStage(p.stage);
                          setMobileShowDetail(true);
                        }}
                        className={`cred-card cred-project-tile w-full p-4 text-start transition ${active
                          ? "!border-slate-900 ring-2 ring-slate-900/10"
                          : "hover:!border-slate-400"
                          }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold leading-snug">{p.title}</p>
                          {unreadByProject[p.id] ? (
                            <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              {unreadByProject[p.id]} msg
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-[var(--fg-muted)]">
                          Client: {p.clientName} • {p.pcbSpecs.layers}
                        </p>
                        <div className="mt-3 flex items-center justify-between text-xs">
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700">
                            {p.stage}
                          </span>
                          <span className="font-extrabold text-emerald-700">
                            {getStageProgressPercent(p.stage, p.customStages)}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                            style={{
                              width: `${getStageProgressPercent(p.stage, p.customStages)}%`,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </aside>

          <section className={`space-y-6 lg:col-span-8 ${!mobileShowDetail ? "hidden lg:block" : ""}`}>
            {selectedProject ? (
              <div key={selectedProject.id} className="cred-detail-enter space-y-6">
                <button
                  type="button"
                  onClick={() => setMobileShowDetail(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm lg:hidden"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  All Projects
                </button>
                <div className="cred-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
                        {selectedProject.stage}
                      </span>
                      <h2 className="mt-2 text-xl font-bold">{selectedProject.title}</h2>
                      <p className="mt-1 text-sm text-[var(--fg-muted)]">
                        Client: <strong>{selectedProject.clientName}</strong> ({selectedProject.clientEmail})
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--fg-muted)]">
                        {selectedProject.description}
                      </p>
                      <AttachmentList
                        attachments={selectedProject.attachments}
                        projectId={selectedProject.id}
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOutgoingCall({
                            project: selectedProject,
                            calleeUid: selectedProject.clientId,
                            calleeName: selectedProject.clientName,
                            callType: "audio",
                          })
                        }
                        className="cred-btn-secondary !min-h-[38px] !px-3 text-xs"
                      >
                        <Phone className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Voice Call
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOutgoingCall({
                            project: selectedProject,
                            calleeUid: selectedProject.clientId,
                            calleeName: selectedProject.clientName,
                            callType: "video",
                          })
                        }
                        className="cred-btn-primary !min-h-[38px] !px-3 text-xs"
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
                        Team Call
                      </button>
                      <ProjectReportButton project={selectedProject} images={images} />
                      <button
                        type="button"
                        onClick={() => {
                          const next = !selectedProject.showDfmAndShipping;
                          void toggleDfmAndShipping({
                            projectId: selectedProject.id,
                            show: next,
                          });
                          if (!next && activeTab === "dfm") {
                            setActiveTab("stage");
                          }
                        }}
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition ${
                          selectedProject.showDfmAndShipping
                            ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                            : "border-[var(--border-col)] bg-white text-slate-600 hover:border-slate-400"
                        }`}
                      >
                        {selectedProject.showDfmAndShipping
                          ? "DFM & Shipping: Shown"
                          : "+ Show DFM & Shipping"}
                      </button>
                    </div>
                  </div>
                </div>

                <nav
                  aria-label="Workspace sections"
                  className="cred-tab-bar"
                >
                  {(
                    [
                      { id: "stage", label: "Stages" },
                      { id: "chat", label: `Chat (${messages.length})` },
                      { id: "calls", label: `Calls (${calls.length + groupCalls.length + meetings.length})` },
                      { id: "photos", label: `Photos (${images.length})` },
                      ...(selectedProject.showDfmAndShipping
                        ? [{ id: "dfm", label: "DFM & Shipping" } as const]
                        : []),
                    ] as const
                  ).map((t) => {
                    const effectiveTab =
                      activeTab === "dfm" && !selectedProject.showDfmAndShipping
                        ? "stage"
                        : activeTab;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`cred-tab-pill ${
                          effectiveTab === t.id ? "is-active" : ""
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </nav>

                {(activeTab === "stage" || (activeTab === "dfm" && !selectedProject.showDfmAndShipping)) ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                      <form
                        onSubmit={handleStageSubmit}
                        className="space-y-4 rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-5"
                      >
                        <h3 className="flex items-center gap-2 text-base font-bold">
                          <Layers className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                          Update Project Stage
                        </h3>

                        <div className="space-y-1.5">
                          <label htmlFor={stageSelectId} className="block text-xs font-semibold">
                            Current / Next Stage
                          </label>
                          <select
                            id={stageSelectId}
                            value={
                              (selectedProject.customStages?.length
                                ? selectedProject.customStages
                                : [...PCB_STAGES]
                              ).includes(nextStage)
                                ? nextStage
                                : selectedProject.stage
                            }
                            onChange={(e) => setNextStage(e.target.value as PcbStage)}
                            className="aron-select"
                          >
                            {(selectedProject.customStages?.length
                              ? selectedProject.customStages
                              : [...PCB_STAGES]
                            ).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor={stageNoteId} className="block text-xs font-semibold">
                            Engineering Progress Note
                          </label>
                          <textarea
                            id={stageNoteId}
                            value={stageNote}
                            onChange={(e) => setStageNote(e.target.value)}
                            placeholder="e.g., Completed DRC/ERC checks and generated Gerber X2 + Pick-and-Place files."
                            className="aron-textarea"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={updatingStage}
                          className="cred-btn-primary w-full"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          {updatingStage ? "Saving Stage..." : "Publish Stage Update"}
                        </button>
                      </form>

                      <form
                        onSubmit={handleImageUpload}
                        className="cred-card space-y-4 p-6"
                      >
                        <h3 className="flex items-center gap-2 text-base font-bold">
                          <ImagePlus className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                          Submit PCB Work Image
                        </h3>

                        <div className="space-y-1.5">
                          <label htmlFor={imgFileId} className="block text-xs font-semibold">
                            Select Render / Fabrication Photo
                          </label>
                          <input
                            id={imgFileId}
                            type="file"
                            accept="image/*"
                            required
                            onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                            className="w-full rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/40 p-2.5 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3 file:py-1.5 file:font-semibold file:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor={imgStageId} className="block text-xs font-semibold">
                            Stage Tag
                          </label>
                          <select
                            id={imgStageId}
                            value={imageStage}
                            onChange={(e) => setImageStage(e.target.value as PcbStage)}
                            className="aron-select"
                          >
                            {PCB_STAGES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor={imgCaptionId} className="block text-xs font-semibold">
                            Image Caption
                          </label>
                          <input
                            id={imgCaptionId}
                            type="text"
                            required
                            value={imageCaption}
                            onChange={(e) => setImageCaption(e.target.value)}
                            placeholder="e.g., Top copper 3D render & SMD reflow QC"
                            className="aron-input"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={uploadingImg || !imageFile}
                          className="cred-btn-primary w-full"
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          {uploadingImg ? "Uploading..." : "Upload Image to Client & Admin"}
                        </button>
                      </form>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!selectedProject || !user || !gerberFile) return;
                        setUploadingGerber(true);
                        setFeedback(null);
                        setErrorBanner(null);
                        try {
                          const added = await uploadProjectAttachment({
                            project: selectedProject,
                            file: gerberFile,
                            uploader: user,
                          });
                          setGerberFile(null);
                          setFeedback(
                            added.url === "#"
                              ? `File "${added.name}" could not be stored.`
                              : `Uploaded "${added.name}" — now viewable in Client, Staff & Admin.`
                          );
                        } catch (err) {
                          setErrorBanner(
                            err instanceof Error ? err.message : "Failed to upload Gerber file."
                          );
                        } finally {
                          setUploadingGerber(false);
                        }
                      }}
                      className="cred-card flex flex-wrap items-center justify-between gap-3 p-5"
                    >
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold">Upload Gerber ZIP / BOM / Schematic</h3>
                        <p className="text-xs text-[var(--fg-muted)]">
                          Supports .zip, .gbr, .gtl, .gbl, .drl, .csv, .pdf (auto-compressed for Spark plan)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          accept=".zip,.gbr,.gtl,.gbl,.gts,.gbs,.gto,.gbo,.gm1,.gko,.drl,.csv,.pdf,.txt"
                          onChange={(e) => setGerberFile(e.target.files?.[0] || null)}
                          className="max-w-xs rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/40 p-2 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-600 file:px-2.5 file:py-1 file:font-semibold file:text-white"
                        />
                        <button
                          type="submit"
                          disabled={uploadingGerber || !gerberFile}
                          className="cred-btn-primary !min-h-[40px] !px-4 !text-xs"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          {uploadingGerber ? "Uploading..." : "Upload File"}
                        </button>
                      </div>
                    </form>

                    <div className="cred-card p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-semibold">Design Project Stages</h3>
                        <span className="text-xs text-[var(--fg-muted)]">
                          Customize workflow stages for this project
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(selectedProject.customStages?.length
                          ? selectedProject.customStages
                          : [...PCB_STAGES]
                        ).map((st, idx, arr) => (
                          <span
                            key={`${st}-${idx}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card-muted)]/50 px-2.5 py-1.5 text-xs font-medium"
                          >
                            <span>
                              {idx + 1}. {st}
                            </span>
                            {arr.length > 1 ? (
                              <button
                                type="button"
                                disabled={savingStages}
                                aria-label={`Remove stage ${st}`}
                                onClick={async () => {
                                  setSavingStages(true);
                                  try {
                                    await updateProjectStagesList({
                                      project: selectedProject,
                                      stages: arr.filter((_, i) => i !== idx),
                                    });
                                  } finally {
                                    setSavingStages(false);
                                  }
                                }}
                                className="text-[var(--fg-muted)] hover:text-red-500"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            ) : null}
                          </span>
                        ))}
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const trimmed = newCustomStage.trim();
                          if (!trimmed || savingStages) return;
                          const current = selectedProject.customStages?.length
                            ? selectedProject.customStages
                            : [...PCB_STAGES];
                          if (current.includes(trimmed)) return;
                          setSavingStages(true);
                          setNewCustomStage("");
                          try {
                            await updateProjectStagesList({
                              project: selectedProject,
                              stages: [...current, trimmed],
                            });
                          } finally {
                            setSavingStages(false);
                          }
                        }}
                        className="mt-3 flex gap-2"
                      >
                        <input
                          type="text"
                          value={newCustomStage}
                          onChange={(e) => setNewCustomStage(e.target.value)}
                          placeholder="Add new custom stage (e.g. DFM Sign-off)..."
                          className="aron-input !min-h-[38px] flex-1 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={savingStages || !newCustomStage.trim()}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add Stage
                        </button>
                      </form>
                    </div>

                    <div className="cred-card p-6">
                      <h3 className="mb-4 text-base font-bold">Stage History</h3>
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
                      editable
                    />
                    <ShippingTrackerCard
                      project={selectedProject}
                      currentUser={user}
                      editable
                    />
                  </div>
                ) : null}

                {activeTab === "photos" ? (
                  <div className="cred-card p-6">
                    <h3 className="mb-4 text-base font-bold">
                      Submitted Work Images ({images.length})
                    </h3>
                    <ImageGalleryModal images={images} currentUser={user} />
                  </div>
                ) : null}

                {activeTab === "chat" ? (
                  <div className="cred-card p-6">
                    <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
                      <MessageSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      Group Chat (Client, Admin &amp; Staff)
                    </h3>
                    <ProjectChat
                      project={selectedProject}
                      currentUser={user}
                      onStartCall={(callType) =>
                        setOutgoingCall({
                          project: selectedProject,
                          calleeUid: selectedProject.clientId,
                          calleeName: selectedProject.clientName,
                          callType,
                        })
                      }
                    />
                  </div>
                ) : null}

                {activeTab === "calls" ? (
                  <div className="space-y-6">
                    <div className="cred-card p-6">
                      <h3 className="mb-3 text-base font-bold">
                        Call History ({calls.length + groupCalls.length})
                      </h3>
                      <CallHistoryList calls={calls} groupCalls={groupCalls} />
                    </div>

                    <div className="cred-card p-6">
                      <h3 className="mb-3 text-base font-bold">
                        Scheduled Calls &amp; Reviews ({meetings.length})
                      </h3>
                      <MeetingScheduler
                        project={selectedProject}
                        currentUser={user}
                        meetings={meetings}
                        onStartCall={(callType) =>
                          setOutgoingCall({
                            project: selectedProject,
                            calleeUid: selectedProject.clientId,
                            calleeName: selectedProject.clientName,
                            callType,
                          })
                        }
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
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
          project={selectedProject}
          onStartDirectCall={setOutgoingCall}
          onStartGroupCall={setOutgoingGroup}
        />
      ) : null}

      {user ? (
        <ModalDialog
          open={showStandup}
          onClose={() => setShowStandup(false)}
          title="Staff & Admin Standup Group"
          subtitle="Share completed work, active tasks, and blockers with the whole engineering team."
          maxWidthClass="w-full max-w-3xl"
        >
          <TeamStandupPanel currentUser={user} projects={projects} />
        </ModalDialog>
      ) : null}

      <MobileBottomNav
        tabs={[
          { id: "projects", label: "Projects", icon: "projects" },
          { id: "standup", label: "Standup", icon: "standup" },
          { id: "calls", label: "Calls", icon: "calls" },
          {
            id: "alerts",
            label: "Alerts",
            icon: "alerts",
            badge: notifications.filter((n) => !n.read).length,
          },
        ]}
        activeTab={mobileTab}
        onSelect={(id) => {
          if (id === "standup") {
            setShowStandup(true);
          } else if (id === "calls") {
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
