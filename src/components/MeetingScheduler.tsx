"use client";

import React, { useId, useState } from "react";
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Phone,
  Video,
  XCircle,
} from "lucide-react";
import { scheduleProjectMeeting, updateMeetingStatus } from "@/lib/pcb-service";
import type {
  AppUser,
  CallType,
  MeetingStatus,
  PcbProject,
  ProjectMeeting,
} from "@/types/pcb";

interface MeetingSchedulerProps {
  project: PcbProject;
  currentUser: AppUser;
  meetings: ProjectMeeting[];
  onStartCall?: (callType: CallType) => void;
}

function defaultDateTimeValue(): string {
  const d = new Date(Date.now() + 3600000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function toIcsTimestamp(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function downloadIcsInvite(meeting: ProjectMeeting) {
  const start = toIcsTimestamp(meeting.scheduledFor);
  const end = toIcsTimestamp(
    meeting.scheduledFor + meeting.durationMinutes * 60000
  );
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aronlabz PCB//Portal//EN",
    "BEGIN:VEVENT",
    `UID:${meeting.id}@aronlabz.com`,
    `DTSTAMP:${toIcsTimestamp(meeting.createdAt)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:[Aronlabz] ${meeting.title}`,
    `DESCRIPTION:${meeting.projectTitle} — ${meeting.agenda || "PCB Review Call"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `aronlabz-meeting-${meeting.id}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

function googleCalendarUrl(meeting: ProjectMeeting): string {
  const start = toIcsTimestamp(meeting.scheduledFor);
  const end = toIcsTimestamp(
    meeting.scheduledFor + meeting.durationMinutes * 60000
  );
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `[Aronlabz] ${meeting.title}`,
    dates: `${start}/${end}`,
    details: `Project: ${meeting.projectTitle}\n${meeting.agenda || ""}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function MeetingScheduler({
  project,
  currentUser,
  meetings,
  onStartCall,
}: MeetingSchedulerProps) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("PCB Layout & Schematic Review");
  const [meetingType, setMeetingType] = useState<CallType>("video");
  const [dateTime, setDateTime] = useState(defaultDateTimeValue);
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [agenda, setAgenda] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const titleId = useId();
  const dtId = useId();
  const durId = useId();
  const agendaId = useId();

  const canCallNow =
    Boolean(onStartCall) &&
    (currentUser.role !== "client" || Boolean(project.assignedStaffId));

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const scheduledMs = new Date(dateTime).getTime();
    if (!Number.isFinite(scheduledMs) || !title.trim()) {
      setErrorMsg("Please choose a valid meeting title and date/time.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await scheduleProjectMeeting({
        project,
        creator: currentUser,
        title: title.trim(),
        meetingType,
        scheduledFor: scheduledMs,
        durationMinutes: Number(durationMinutes) || 30,
        agenda: agenda.trim(),
      });
      setAgenda("");
      setShowForm(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not schedule meeting."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    meeting: ProjectMeeting,
    status: MeetingStatus
  ) => {
    await updateMeetingStatus({
      projectId: project.id,
      meetingId: meeting.id,
      status,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--fg-muted)]">
          Schedule a voice or video/screen-share review session and sync with Google Calendar or .ics.
        </p>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          {showForm ? "Close Scheduler" : "Schedule Call / Meeting"}
        </button>
      </div>

      {showForm ? (
        <form
          onSubmit={handleSchedule}
          className="space-y-4 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-4"
        >
          {errorMsg ? (
            <p role="alert" className="text-xs text-red-500">
              {errorMsg}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor={titleId} className="block text-xs font-semibold">
                Meeting Title
              </label>
              <input
                id={titleId}
                type="text"
                required
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="aron-input !min-h-[42px] text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={dtId} className="block text-xs font-semibold">
                Date &amp; Time
              </label>
              <input
                id={dtId}
                type="datetime-local"
                required
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="aron-input !min-h-[42px] text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={durId} className="block text-xs font-semibold">
                Duration
              </label>
              <select
                id={durId}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="aron-select !min-h-[42px] text-sm"
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </div>

            <fieldset className="space-y-1">
              <legend className="text-xs font-semibold">Call Format</legend>
              <div className="flex min-h-[42px] items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                  <input
                    type="radio"
                    name="meetingType"
                    value="video"
                    checked={meetingType === "video"}
                    onChange={() => setMeetingType("video")}
                  />
                  <span>Video &amp; Screen Share</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                  <input
                    type="radio"
                    name="meetingType"
                    value="audio"
                    checked={meetingType === "audio"}
                    onChange={() => setMeetingType("audio")}
                  />
                  <span>Voice Call</span>
                </label>
              </div>
            </fieldset>
          </div>

          <div className="space-y-1">
            <label htmlFor={agendaId} className="block text-xs font-semibold">
              Agenda / Topics (Optional)
            </label>
            <input
              id={agendaId}
              type="text"
              maxLength={1000}
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="e.g., Walk through 4-layer stackup & connector clearances"
              className="aron-input !min-h-[42px] text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[40px] rounded-xl border border-[var(--border-col)] px-4 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? "Scheduling..." : "Confirm Meeting"}
            </button>
          </div>
        </form>
      ) : null}

      {meetings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-col)] bg-[var(--card-muted)]/30 px-4 py-6 text-center">
          <Calendar className="h-7 w-7 text-[var(--fg-muted)]" aria-hidden="true" />
          <p className="mt-2 text-xs text-[var(--fg-muted)]">
            No scheduled calls or meetings yet.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {meetings.map((m) => (
            <li
              key={m.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/30 p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{m.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                      m.status === "scheduled"
                        ? "bg-emerald-500/15 text-emerald-500"
                        : m.status === "completed"
                        ? "bg-sky-500/15 text-sky-400"
                        : "bg-red-500/15 text-red-400"
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <p className="flex flex-wrap items-center gap-3 text-xs text-[var(--fg-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {new Date(m.scheduledFor).toLocaleString()} ({m.durationMinutes} min)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {m.meetingType === "video" ? (
                      <Video className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    ) : (
                      <Phone className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    )}
                    {m.meetingType === "video" ? "Video & Screen Share" : "Voice Call"}
                  </span>
                </p>
                {m.agenda ? (
                  <p className="text-xs text-[var(--fg-muted)]">Agenda: {m.agenda}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {m.status === "scheduled" && canCallNow ? (
                  <button
                    type="button"
                    onClick={() => onStartCall?.(m.meetingType)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    {m.meetingType === "video" ? (
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Join Now
                  </button>
                ) : null}

                {m.status === "scheduled" ? (
                  <>
                    <a
                      href={googleCalendarUrl(m)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium hover:border-[var(--brand)]"
                    >
                      Google Cal
                    </a>
                    <button
                      type="button"
                      onClick={() => downloadIcsInvite(m)}
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-2.5 text-xs font-medium hover:border-[var(--brand)]"
                    >
                      .ics Invite
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(m, "completed")}
                      title="Mark completed"
                      aria-label={`Mark ${m.title} completed`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-col)] px-2.5 text-xs text-emerald-500 hover:bg-emerald-500/10"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(m, "cancelled")}
                      title="Cancel meeting"
                      aria-label={`Cancel ${m.title}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border-col)] px-2.5 text-xs text-red-500 hover:bg-red-500/10"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

