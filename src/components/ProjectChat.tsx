"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  CheckCheck,
  Download,
  ImagePlus,
  Phone,
  Reply,
  Send,
  Video,
  X,
} from "lucide-react";
import { EmojiPickerButton } from "@/components/EmojiPickerButton";
import { ModalDialog } from "@/components/ModalDialog";
import { sendProjectMessage, subscribeProjectMessages } from "@/lib/pcb-service";
import type {
  AppUser,
  CallType,
  ChatChannel,
  PcbProject,
  ProjectMessage,
  ReplyPreview,
} from "@/types/pcb";

interface ProjectChatProps {
  project: PcbProject;
  currentUser: AppUser;
  messages?: ProjectMessage[];
  onStartCall?: (callType: CallType) => void;
}

function formatDayPill(ts: number): string {
  const msgDate = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsg = new Date(
    msgDate.getFullYear(),
    msgDate.getMonth(),
    msgDate.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return msgDate.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getDayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function ProjectChat({
  project,
  currentUser,
  messages: externalMessages,
  onStartCall,
}: ProjectChatProps) {
  const defaultChannel: ChatChannel =
    currentUser.role === "admin" ? "group" : "staff_client";
  const [activeChannel, setActiveChannel] = useState<ChatChannel>(defaultChannel);
  const [subscribedMessages, setSubscribedMessages] = useState<ProjectMessage[]>([]);
  const [text, setText] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyPreview | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();

  useEffect(() => {
    if (externalMessages) return;
    return subscribeProjectMessages(
      project.id,
      setSubscribedMessages,
      activeChannel
    );
  }, [externalMessages, project.id, activeChannel]);

  const messages = React.useMemo(() => {
    if (externalMessages) {
      return externalMessages.filter(
        (m) => (m.channel || "group") === activeChannel
      );
    }
    return subscribedMessages;
  }, [externalMessages, subscribedMessages, activeChannel]);

  const channelTabs: Array<{ id: ChatChannel; label: string }> =
    currentUser.role === "client"
      ? [
          { id: "staff_client", label: "Staff Chat" },
          { id: "client_admin", label: "Admin Chat" },
          { id: "group", label: "Group Chat" },
        ]
      : currentUser.role === "staff"
      ? [
          { id: "staff_client", label: "Client Chat" },
          { id: "staff_admin", label: "Admin Chat" },
          { id: "group", label: "Group Chat" },
        ]
      : [
          { id: "group", label: "Group Chat" },
          { id: "client_admin", label: "Client Chat" },
          { id: "staff_admin", label: "Staff Chat" },
          { id: "staff_client", label: "Staff ↔ Client (Oversight)" },
        ];

  const isReadOnlyOversight =
    currentUser.role === "admin" && activeChannel === "staff_client";

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const peerName =
    activeChannel === "group"
      ? `${project.title} — Group`
      : activeChannel === "client_admin"
      ? currentUser.role === "client"
        ? "Admin Support"
        : project.clientName
      : activeChannel === "staff_admin"
      ? currentUser.role === "staff"
        ? "Admin Desk"
        : project.assignedStaffName || "Unassigned Staff"
      : currentUser.role === "admin"
      ? `${project.clientName} ↔ ${project.assignedStaffName || "Unassigned Staff"}`
      : currentUser.role === "client"
      ? project.assignedStaffName || "TraceSync Engineering Desk"
      : project.clientName;

  const peerSub =
    activeChannel === "group"
      ? `Admin, Client & Staff • ${project.stage}`
      : activeChannel === "client_admin"
      ? `Private Client ↔ Admin • ${project.stage}`
      : activeChannel === "staff_admin"
      ? `Private Staff ↔ Admin • ${project.stage}`
      : currentUser.role === "admin"
      ? `Private Staff ↔ Client (Read-only) • ${project.stage}`
      : `Private Staff ↔ Client • ${project.stage}`;

  const canCall =
    Boolean(onStartCall) &&
    (currentUser.role !== "client" || Boolean(project.assignedStaffId));

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(f);
    setPhotoPreview(URL.createObjectURL(f));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if ((!trimmed && !photoFile) || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await sendProjectMessage({
        project,
        sender: currentUser,
        text: trimmed,
        channel: activeChannel,
        imageFile: photoFile,
        replyTo,
      });
      setText("");
      setReplyTo(null);
      clearPhoto();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleExportTranscript = () => {
    const lines = [
      `TraceSync PCB Chat Transcript — ${project.title} (${project.id})`,
      `Client: ${project.clientName} | Assigned Staff: ${
        project.assignedStaffName || "Unassigned"
      }`,
      `Exported: ${new Date().toLocaleString()}`,
      "------------------------------------------------------------",
      ...messages.map((m) => {
        const photoTag = m.imageUrl ? " [Photo attached]" : "";
        return `[${new Date(m.createdAt).toLocaleString()}] ${m.senderName} (${
          m.senderRole
        }): ${m.text}${photoTag}`;
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aronlabz-chat-${project.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="flex h-[520px] flex-col overflow-hidden rounded-2xl border border-[var(--border-col)] shadow-sm">
        {/* WhatsApp-style top contact bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-col)] bg-[#f0f2f5] px-4 py-2.5 text-slate-900 dark:bg-[#202c33] dark:text-slate-100">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
              {peerName.slice(0, 1).toUpperCase()}
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#f0f2f5] bg-emerald-400 dark:border-[#202c33]"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">{peerName}</p>
              <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                {peerSub} • {messages.length} saved
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onStartCall ? (
              <>
                <button
                  type="button"
                  disabled={!canCall}
                  onClick={() => onStartCall("video")}
                  title={canCall ? "Start Video & Screen-Share Call" : "Assign staff first"}
                  aria-label="Start Video Call"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-black/10 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Video className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!canCall}
                  onClick={() => onStartCall("audio")}
                  title={canCall ? "Start Voice Call" : "Assign staff first"}
                  aria-label="Start Voice Call"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-black/10 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            ) : null}
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={handleExportTranscript}
                title="Download saved chat transcript (.txt)"
                aria-label="Download saved chat transcript"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition hover:bg-black/10 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Channel switcher */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-col)] bg-[#f8f9fa] px-3 py-2 dark:bg-[#182229]">
          {channelTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveChannel(tab.id);
                setReplyTo(null);
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                activeChannel === tab.id
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-white/80 text-slate-700 hover:bg-white dark:bg-[#202c33] dark:text-slate-300"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* WhatsApp-style scrollable chat canvas */}
        <div
          ref={listRef}
          className="aron-scroll flex-1 space-y-1.5 overflow-y-auto bg-[#efeae2] px-3 py-3 dark:bg-[#0b141a]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(148,163,184,0.16) 1px, transparent 0)",
            backgroundSize: "18px 18px",
          }}
          aria-live="polite"
          aria-label="Project chat messages"
        >
          {messages.length === 0 ? (
            <div className="mx-auto my-12 max-w-xs rounded-xl bg-white/90 px-4 py-3 text-center text-xs text-slate-600 shadow-sm dark:bg-[#182229] dark:text-slate-300">
              Messages &amp; photos sent here are saved permanently to this PCB
              project&apos;s chat history.
            </div>
          ) : (
            messages.map((m, idx) => {
              const mine = m.senderUid === currentUser.uid;
              const prev = idx > 0 ? messages[idx - 1] : null;
              const showDatePill =
                !prev || getDayKey(prev.createdAt) !== getDayKey(m.createdAt);
              const showSenderHeader =
                !mine && (!prev || prev.senderUid !== m.senderUid || showDatePill);

              return (
                <React.Fragment key={m.id}>
                  {showDatePill ? (
                    <div className="my-2 flex justify-center">
                      <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs dark:bg-[#182229] dark:text-slate-300">
                        {formatDayPill(m.createdAt)}
                      </span>
                    </div>
                  ) : null}

                  <div
                    className={`group flex items-end gap-1.5 ${
                      mine ? "justify-end" : "justify-start"
                    }`}
                  >
                    {mine ? (
                      <button
                        type="button"
                        onClick={() =>
                          setReplyTo({
                            id: m.id,
                            senderName: m.senderName,
                            text: (m.text || "📷 Photo").slice(0, 120),
                          })
                        }
                        aria-label="Reply to message"
                        className="mb-1 rounded-full p-1 text-slate-500 opacity-0 transition hover:bg-black/10 group-hover:opacity-100 focus-visible:opacity-100 dark:text-slate-400"
                      >
                        <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}

                    <div
                      className={`relative max-w-[82%] px-3 py-2 text-sm shadow-xs sm:max-w-[72%] ${
                        mine
                          ? "rounded-2xl rounded-tr-xs bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-slate-50"
                          : "rounded-2xl rounded-tl-xs bg-white text-slate-900 dark:bg-[#202c33] dark:text-slate-100"
                      }`}
                    >
                      {showSenderHeader ? (
                        <p className="mb-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          {m.senderName}{" "}
                          <span className="font-normal opacity-75">({m.senderRole})</span>
                        </p>
                      ) : null}

                      {m.replyTo ? (
                        <div className="mb-1.5 rounded-lg border-l-4 border-[#00a884] bg-black/5 px-2.5 py-1.5 text-xs dark:bg-black/25">
                          <p className="font-semibold text-[#00a884]">
                            {m.replyTo.senderName}
                          </p>
                          <p className="truncate opacity-80">{m.replyTo.text}</p>
                        </div>
                      ) : null}

                      {m.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(m.imageUrl || null)}
                          className="mb-1.5 block overflow-hidden rounded-xl border border-black/10"
                          aria-label="View shared chat photo"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.imageUrl}
                            alt={m.text || "Shared PCB photo"}
                            className="max-h-56 w-full object-cover"
                          />
                        </button>
                      ) : null}

                      {m.text ? (
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {m.text}
                        </p>
                      ) : null}

                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-70">
                        <span>
                          {new Date(m.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {mine ? (
                          <CheckCheck
                            className="h-3.5 w-3.5 text-sky-500 dark:text-sky-300"
                            aria-label="Saved"
                          />
                        ) : null}
                      </div>
                    </div>

                    {!mine ? (
                      <button
                        type="button"
                        onClick={() =>
                          setReplyTo({
                            id: m.id,
                            senderName: m.senderName,
                            text: (m.text || "📷 Photo").slice(0, 120),
                          })
                        }
                        aria-label="Reply to message"
                        className="mb-1 rounded-full p-1 text-slate-500 opacity-0 transition hover:bg-black/10 group-hover:opacity-100 focus-visible:opacity-100 dark:text-slate-400"
                      >
                        <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Reply / Photo Preview Strip */}
        {replyTo ? (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-col)] bg-[#f0f2f5] px-3 py-2 text-xs dark:bg-[#182229]">
            <div className="min-w-0 border-l-4 border-[#00a884] pl-2.5">
              <p className="font-semibold text-[#00a884]">
                Replying to {replyTo.senderName}
              </p>
              <p className="truncate text-[var(--fg-muted)]">{replyTo.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {photoPreview ? (
          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-col)] bg-[#f0f2f5] px-3 py-2 text-xs dark:bg-[#182229]">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoPreview}
                alt="Selected upload preview"
                className="h-12 w-16 rounded-lg object-cover"
              />
              <span className="truncate font-medium">{photoFile?.name}</span>
            </div>
            <button
              type="button"
              onClick={clearPhoto}
              aria-label="Remove attached photo"
              className="rounded-full p-1 hover:bg-black/10 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {sendError ? (
          <p
            role="alert"
            className="bg-[#f0f2f5] px-4 py-1 text-xs text-red-500 dark:bg-[#202c33]"
          >
            {sendError}
          </p>
        ) : null}

        {/* WhatsApp-style pill composer */}
        {isReadOnlyOversight ? (
          <div className="border-t border-[var(--border-col)] bg-[#f0f2f5] px-4 py-3 text-center text-xs font-medium text-slate-600 dark:bg-[#202c33] dark:text-slate-300">
            Admin Oversight — Private Staff ↔ Client chat is read-only here. Use Group, Client, or Staff tabs to message.
          </div>
        ) : (
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-[var(--border-col)] bg-[#f0f2f5] px-3 py-2.5 dark:bg-[#202c33]"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="hidden"
            aria-label="Attach photo to chat"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach PCB photo or screenshot"
            aria-label="Attach photo"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-black/10 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </button>
          <EmojiPickerButton
            onSelect={(emoji) => setText((prev) => `${prev}${emoji}`)}
            buttonClassName="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-black/10 dark:text-slate-300 dark:hover:bg-white/10"
          />

          <label htmlFor={inputId} className="visually-hidden">
            Type a message for {peerName}
          </label>
          <input
            id={inputId}
            name="message"
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                // Native submit handles Enter safely outside IME composition
              }
            }}
            enterKeyHint="send"
            placeholder="Type a message..."
            className="min-h-[44px] flex-1 rounded-full border border-transparent bg-white px-4 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-[var(--brand)] dark:bg-[#2a3942] dark:text-slate-100 dark:placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={sending || (!text.trim() && !photoFile)}
            aria-label="Send message"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-sm transition hover:bg-[#008f6f] disabled:opacity-45"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
        )}
      </div>

      <ModalDialog
        open={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        title="Chat Photo Preview"
        maxWidthClass="w-full max-w-3xl"
      >
        {lightboxImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={lightboxImage}
            alt="Chat attachment full view"
            className="max-h-[75dvh] w-full rounded-xl bg-slate-950 object-contain"
          />
        ) : null}
      </ModalDialog>
    </>
  );
}
