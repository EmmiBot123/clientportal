"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  UserPlus,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { InCallChatPanel } from "@/components/InCallChatPanel";
import { ModalDialog } from "@/components/ModalDialog";
import { updateUserAvailability } from "@/lib/pcb-service";
import {
  createGroupCallRoom,
  endGroupCallRoom,
  ICE_SERVERS,
  inviteToGroupCallRoom,
  joinGroupCallRoom,
  leaveGroupCallRoom,
  sendGroupCallSignal,
  subscribeActiveGroupCalls,
  subscribeGroupCallRoom,
  subscribeGroupCallSignals,
  updateGroupParticipantMedia,
  VIDEO_MEDIA_CONSTRAINTS,
} from "@/lib/webrtc";
import type {
  AppUser,
  CallType,
  GroupCallRoom,
  GroupCallSignal,
  PcbProject,
} from "@/types/pcb";

export interface OutgoingGroupCallRequest {
  project?: PcbProject | null;
  title: string;
  invitedUids: string[];
  callType: CallType;
}

interface GroupCallModalProps {
  currentUser: AppUser | null;
  allUsers: AppUser[];
  outgoingGroup: OutgoingGroupCallRequest | null;
  onClearOutgoingGroup: () => void;
}

function RemotePeerTile({
  uid,
  name,
  role,
  stream,
  micMuted,
  camEnabled,
  screenSharing,
}: {
  uid: string;
  name: string;
  role: string;
  stream: MediaStream | undefined;
  micMuted?: boolean;
  camEnabled?: boolean;
  screenSharing?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
      void audioRef.current.play().catch(() => {});
    }
  }, [stream]);

  const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0 && (camEnabled || screenSharing));

  return (
    <div
      key={uid}
      className="relative flex aspect-video flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--border-col)] bg-[#0b1220]"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`h-full w-full object-cover ${hasVideo ? "block" : "hidden"}`}
      />
      <audio ref={audioRef} autoPlay playsInline />
      {!hasVideo ? (
        <div className="flex flex-col items-center gap-2 p-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600/20 text-lg font-bold text-emerald-400">
            {name.slice(0, 1).toUpperCase()}
          </div>
          <p className="text-xs font-semibold text-white">{name}</p>
        </div>
      ) : null}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 rounded-lg bg-black/60 px-2.5 py-1 text-[11px] text-white backdrop-blur-sm">
        <span className="truncate font-medium">
          {name}{" "}
          <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] uppercase">
            {role}
          </span>
        </span>
        {micMuted ? (
          <MicOff className="h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
        ) : (
          <Mic className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

export function GroupCallModal({
  currentUser,
  allUsers,
  outgoingGroup,
  onClearOutgoingGroup,
}: GroupCallModalProps) {
  const [activeInvites, setActiveInvites] = useState<GroupCallRoom[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [room, setRoom] = useState<GroupCallRoom | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [showInCallChat, setShowInCallChat] = useState(false);

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const videoSendersRef = useRef<Map<string, RTCRtpSender | null>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const activeRoomIdRef = useRef<string | null>(null);

  const currentUid = currentUser?.uid || null;
  const lastAvailRef = useRef<"available" | "in_call" | null>(null);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
    if (!currentUid) return;
    const target: "available" | "in_call" = activeRoomId ? "in_call" : "available";
    if (lastAvailRef.current === null) {
      lastAvailRef.current = target;
      return;
    }
    if (lastAvailRef.current === target) return;
    lastAvailRef.current = target;
    void updateUserAvailability(currentUid, target).catch(() => {});
  }, [activeRoomId, currentUid]);

  const cleanupAll = useCallback(() => {
    for (const pc of pcsRef.current.values()) {
      pc.close();
    }
    pcsRef.current.clear();
    videoSendersRef.current.clear();
    pendingIceRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setRemoteStreams({});
    setMicMuted(false);
    setCamEnabled(false);
    setIsScreenSharing(false);
    setShowInvitePicker(false);
  }, []);

  const acquireLocalMedia = useCallback(async (callType: CallType) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Camera and microphone access requires a secure browser context (https:// or http://localhost:3000)."
      );
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === "video" ? VIDEO_MEDIA_CONSTRAINTS : false,
    });
    localStreamRef.current = stream;
    setCamEnabled(callType === "video");
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    return stream;
  }, []);

  const getOrCreatePeer = useCallback(
    (peerUid: string, roomId: string) => {
      const existing = pcsRef.current.get(peerUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcsRef.current.set(peerUid, pc);

      const stream = localStreamRef.current;
      let vSender: RTCRtpSender | null = null;
      if (stream) {
        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) pc.addTrack(audioTrack, stream);
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          vSender = pc.addTrack(videoTrack, stream);
        } else {
          const t = pc.addTransceiver("video", { direction: "sendrecv" });
          vSender = t.sender;
        }
      }
      videoSendersRef.current.set(peerUid, vSender);

      const rStream = new MediaStream();
      pc.ontrack = (event) => {
        const incoming = event.streams[0];
        if (incoming) {
          incoming.getTracks().forEach((track) => {
            if (!rStream.getTracks().some((t) => t.id === track.id)) {
              rStream.addTrack(track);
            }
          });
        } else if (!rStream.getTracks().some((t) => t.id === event.track.id)) {
          rStream.addTrack(event.track);
        }
        // Pass a fresh MediaStream reference so RemotePeerTile's effect re-binds new tracks
        setRemoteStreams((prev) => ({
          ...prev,
          [peerUid]: new MediaStream(rStream.getTracks()),
        }));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && currentUser) {
          void sendGroupCallSignal(roomId, {
            fromUid: currentUser.uid,
            fromName: currentUser.name,
            fromRole: currentUser.role,
            toUid: peerUid,
            kind: "ice",
            candidate: {
              candidate: event.candidate.candidate,
              sdpMid: event.candidate.sdpMid,
              sdpMLineIndex: event.candidate.sdpMLineIndex,
            },
          });
        }
      };

      return pc;
    },
    [currentUser]
  );

  // Listen for active group calls where currentUser is invited
  useEffect(() => {
    if (!currentUser) return;
    return subscribeActiveGroupCalls(currentUser, (rooms) => {
      setActiveInvites(
        rooms.filter((r) => !r.activeUids.includes(currentUser.uid))
      );
    });
  }, [currentUser]);

  // Start outgoing group call
  useEffect(() => {
    if (!outgoingGroup || !currentUser) return;
    if (activeRoomIdRef.current) {
      setCallError("Leave your current group call before starting a new one.");
      onClearOutgoingGroup();
      return;
    }
    let cancelled = false;

    const start = async () => {
      setCallError(null);
      try {
        await acquireLocalMedia(outgoingGroup.callType);
        if (cancelled) return;
        const roomId = await createGroupCallRoom({
          project: outgoingGroup.project,
          host: currentUser,
          invitedUids: outgoingGroup.invitedUids,
          title: outgoingGroup.title,
          callType: outgoingGroup.callType,
        });
        if (!cancelled) {
          setActiveRoomId(roomId);
        }
      } catch (err) {
        setCallError(
          err instanceof Error ? err.message : "Could not start group call."
        );
      } finally {
        onClearOutgoingGroup();
      }
    };
    void start();

    return () => {
      cancelled = true;
    };
  }, [outgoingGroup, currentUser, acquireLocalMedia, onClearOutgoingGroup]);

  // Subscribe to active group call room state and manage peer connections
  useEffect(() => {
    if (!activeRoomId || !currentUser) return;

    const unsubRoom = subscribeGroupCallRoom(activeRoomId, (nextRoom) => {
      setRoom(nextRoom);
      if (!nextRoom || nextRoom.status === "ended") {
        cleanupAll();
        setActiveRoomId(null);
        setRoom(null);
        return;
      }

      const activePeers = nextRoom.activeUids.filter((u) => u !== currentUser.uid);
      // Close peers that left
      for (const [peerUid, pc] of pcsRef.current.entries()) {
        if (!activePeers.includes(peerUid)) {
          pc.close();
          pcsRef.current.delete(peerUid);
          videoSendersRef.current.delete(peerUid);
          pendingIceRef.current.delete(peerUid);
          setRemoteStreams((prev) => {
            const copy = { ...prev };
            delete copy[peerUid];
            return copy;
          });
        }
      }

      // Connect to newly joined peers (deterministic offerer: smaller uid creates offer)
      for (const peerUid of activePeers) {
        if (!pcsRef.current.has(peerUid)) {
          const pc = getOrCreatePeer(peerUid, nextRoom.id);
          if (currentUser.uid < peerUid) {
            void (async () => {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await sendGroupCallSignal(nextRoom.id, {
                fromUid: currentUser.uid,
                fromName: currentUser.name,
                fromRole: currentUser.role,
                toUid: peerUid,
                kind: "offer",
                sdp: { type: "offer", sdp: offer.sdp || "" },
              });
            })();
          }
        }
      }
    });

    const unsubSignals = subscribeGroupCallSignals(
      activeRoomId,
      currentUser.uid,
      (sig: GroupCallSignal) => {
        void (async () => {
          const pc = getOrCreatePeer(sig.fromUid, activeRoomId);
          if (sig.kind === "offer" && sig.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
            const queued = pendingIceRef.current.get(sig.fromUid) || [];
            pendingIceRef.current.delete(sig.fromUid);
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendGroupCallSignal(activeRoomId, {
              fromUid: currentUser.uid,
              fromName: currentUser.name,
              fromRole: currentUser.role,
              toUid: sig.fromUid,
              kind: "answer",
              sdp: { type: "answer", sdp: answer.sdp || "" },
            });
          } else if (sig.kind === "answer" && sig.sdp) {
            if (!pc.currentRemoteDescription) {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
              const queued = pendingIceRef.current.get(sig.fromUid) || [];
              pendingIceRef.current.delete(sig.fromUid);
              for (const c of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
              }
            }
          } else if (sig.kind === "ice" && sig.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
            } else {
              const list = pendingIceRef.current.get(sig.fromUid) || [];
              list.push(sig.candidate);
              pendingIceRef.current.set(sig.fromUid, list);
            }
          }
        })();
      }
    );

    const handlePageExit = () => {
      void leaveGroupCallRoom(activeRoomId, currentUser.uid);
    };
    window.addEventListener("pagehide", handlePageExit);
    window.addEventListener("beforeunload", handlePageExit);

    return () => {
      window.removeEventListener("pagehide", handlePageExit);
      window.removeEventListener("beforeunload", handlePageExit);
      unsubRoom();
      unsubSignals();
    };
  }, [activeRoomId, currentUser, cleanupAll, getOrCreatePeer]);

  // Bind local video element once the group call modal mounts
  useEffect(() => {
    if (!activeRoomId || !localVideoRef.current) return;
    const src =
      isScreenSharing && screenStreamRef.current
        ? screenStreamRef.current
        : localStreamRef.current;
    if (localVideoRef.current.srcObject !== src) {
      localVideoRef.current.srcObject = src;
    }
    if (src) {
      localVideoRef.current.muted = true;
      void localVideoRef.current.play().catch(() => {});
    }
  }, [activeRoomId, camEnabled, isScreenSharing]);

  const handleJoinRoom = async (target: GroupCallRoom) => {
    if (!currentUser) return;
    setCallError(null);
    try {
      await acquireLocalMedia(target.callType);
      await joinGroupCallRoom(target.id, currentUser, target.callType);
      setActiveRoomId(target.id);
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : "Could not join group call."
      );
      cleanupAll();
    }
  };

  const handleLeave = async () => {
    if (activeRoomId && currentUser) {
      await leaveGroupCallRoom(activeRoomId, currentUser.uid);
    }
    cleanupAll();
    setActiveRoomId(null);
    setRoom(null);
  };

  const handleEndForAll = async () => {
    if (activeRoomId) {
      await endGroupCallRoom(activeRoomId);
    }
    cleanupAll();
    setActiveRoomId(null);
    setRoom(null);
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream || !currentUser || !activeRoomId) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    void updateGroupParticipantMedia(activeRoomId, currentUser.uid, {
      micMuted: nextMuted,
    });
  };

  const toggleCam = async () => {
    if (!currentUser || !activeRoomId) return;
    const stream = localStreamRef.current;
    if (!stream) return;
    const existing = stream.getVideoTracks()[0];
    if (existing) {
      const next = !camEnabled;
      existing.enabled = next;
      setCamEnabled(next);
      void updateGroupParticipantMedia(activeRoomId, currentUser.uid, {
        camEnabled: next,
      });
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: VIDEO_MEDIA_CONSTRAINTS,
      });
      const track = camStream.getVideoTracks()[0];
      if (!track) return;
      stream.addTrack(track);
      for (const sender of videoSendersRef.current.values()) {
        if (sender) await sender.replaceTrack(track);
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      setCamEnabled(true);
      void updateGroupParticipantMedia(activeRoomId, currentUser.uid, {
        camEnabled: true,
      });
    } catch {
      setCallError("Unable to enable camera.");
    }
  };

  const toggleScreenShare = async () => {
    if (!currentUser || !activeRoomId) return;
    if (isScreenSharing) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      for (const sender of videoSendersRef.current.values()) {
        if (sender) await sender.replaceTrack(camTrack);
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      setIsScreenSharing(false);
      void updateGroupParticipantMedia(activeRoomId, currentUser.uid, {
        screenSharing: false,
      });
      return;
    }

    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screen.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = screen;
      for (const sender of videoSendersRef.current.values()) {
        if (sender) await sender.replaceTrack(screenTrack);
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = screen;
      setIsScreenSharing(true);
      void updateGroupParticipantMedia(activeRoomId, currentUser.uid, {
        screenSharing: true,
      });
      screenTrack.onended = () => {
        void toggleScreenShare();
      };
    } catch {
      // User cancelled screen picker
    }
  };

  const visibleInvites = activeInvites.filter((r) => !dismissedIds.has(r.id));
  const remoteUids = room && currentUser
    ? room.activeUids.filter((u) => u !== currentUser.uid)
    : [];
  const invitableUsers = room
    ? allUsers.filter((u) => !room.invitedUids.includes(u.uid))
    : [];

  return (
    <>
      {!activeRoomId && visibleInvites.length > 0 ? (
        <div
          role="dialog"
          aria-label="Incoming group call"
          className="fixed bottom-4 left-4 z-40 w-[min(92vw,24rem)] space-y-2"
        >
          {visibleInvites.map((invite) => (
            <div
              key={invite.id}
              className="rounded-2xl border border-emerald-500/60 bg-[var(--card)] p-4 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-500">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                    Live Group {invite.callType === "video" ? "Video" : "Voice"} Call
                  </p>
                  <p className="truncate text-sm font-bold">{invite.title}</p>
                  <p className="truncate text-xs text-[var(--fg-muted)]">
                    Hosted by {invite.hostName} ({invite.hostRole}) •{" "}
                    {invite.activeUids.length} in call
                  </p>
                </div>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleJoinRoom(invite)}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Join Call
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedIds((prev) => new Set([...prev, invite.id]))
                  }
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border-col)] px-3 text-xs font-semibold text-[var(--fg-muted)] hover:bg-[var(--card-muted)]"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <ModalDialog
        open={Boolean(activeRoomId)}
        onClose={() => void handleLeave()}
        title={room ? room.title : "Group Engineering Call"}
        subtitle={
          room
            ? `${room.activeUids.length} active • ${room.projectTitle}`
            : "Connecting to group room..."
        }
        maxWidthClass="max-w-5xl"
      >
        <div className="space-y-4">
          {callError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400"
            >
              {callError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* Local participant tile */}
            <div className="relative flex aspect-video flex-col items-center justify-center overflow-hidden rounded-xl border border-emerald-500/40 bg-[#0b1220]">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  camEnabled || isScreenSharing ? "block" : "hidden"
                }`}
              />
              {!camEnabled && !isScreenSharing ? (
                <div className="flex flex-col items-center gap-2 p-3 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600/20 text-lg font-bold text-emerald-400">
                    {currentUser?.name.slice(0, 1).toUpperCase()}
                  </div>
                  <p className="text-xs font-semibold text-white">
                    {currentUser?.name} (You)
                  </p>
                </div>
              ) : null}
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 rounded-lg bg-black/60 px-2.5 py-1 text-[11px] text-white backdrop-blur-sm">
                <span className="truncate font-medium">
                  You{" "}
                  <span className="ml-1 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] uppercase text-emerald-300">
                    {currentUser?.role}
                  </span>
                </span>
                {micMuted ? (
                  <MicOff className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                ) : (
                  <Mic className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                )}
              </div>
            </div>

            {remoteUids.map((uid) => {
              const p = room?.participants[uid];
              return (
                <RemotePeerTile
                  key={uid}
                  uid={uid}
                  name={p?.name || "Participant"}
                  role={p?.role || "member"}
                  stream={remoteStreams[uid]}
                  micMuted={p?.micMuted}
                  camEnabled={p?.camEnabled}
                  screenSharing={p?.screenSharing}
                />
              );
            })}
          </div>

          {showInvitePicker && room ? (
            <div className="rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-3">
              <p className="mb-2 text-xs font-semibold">
                Invite more members to this group call:
              </p>
              {invitableUsers.length === 0 ? (
                <p className="text-xs text-[var(--fg-muted)]">
                  Everyone in your directory is already invited.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {invitableUsers.map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      onClick={() => void inviteToGroupCallRoom(room.id, [u.uid])}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-col)] bg-[var(--card)] px-3 text-xs font-medium hover:border-emerald-500"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                      {u.name}
                      <span className="rounded bg-[var(--card-muted)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--fg-muted)]">
                        {u.role}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[var(--border-col)] pt-3">
            <button
              type="button"
              onClick={toggleMic}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-xs font-semibold ${
                micMuted
                  ? "border-red-500/40 bg-red-500/15 text-red-400"
                  : "border-[var(--border-col)] bg-[var(--card-muted)]"
              }`}
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {micMuted ? "Unmute" : "Mute"}
            </button>

            <button
              type="button"
              onClick={() => void toggleCam()}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-xs font-semibold ${
                camEnabled
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                  : "border-[var(--border-col)] bg-[var(--card-muted)]"
              }`}
            >
              {camEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              {camEnabled ? "Camera On" : "Camera Off"}
            </button>

            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-xs font-semibold ${
                isScreenSharing
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-400"
                  : "border-[var(--border-col)] bg-[var(--card-muted)]"
              }`}
            >
              {isScreenSharing ? (
                <MonitorOff className="h-4 w-4" />
              ) : (
                <Monitor className="h-4 w-4" />
              )}
              {isScreenSharing ? "Stop Share" : "Share Screen"}
            </button>

            <button
              type="button"
              onClick={() => setShowInvitePicker((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)] px-4 text-xs font-semibold hover:border-emerald-500"
            >
              <UserPlus className="h-4 w-4 text-emerald-500" />
              Add People
            </button>

            <button
              type="button"
              onClick={() => setShowInCallChat((v) => !v)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-xs font-semibold ${
                showInCallChat
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                  : "border-[var(--border-col)] bg-[var(--card-muted)] hover:border-emerald-500"
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              Chat
            </button>

            <button
              type="button"
              onClick={() => void handleLeave()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700"
            >
              <PhoneOff className="h-4 w-4" />
              Leave Call
            </button>

            {room && currentUser && (room.hostUid === currentUser.uid || currentUser.role === "admin") ? (
              <button
                type="button"
                onClick={() => void handleEndForAll()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 text-xs font-semibold text-red-400 hover:bg-red-500/25"
              >
                End for All
              </button>
            ) : null}
          </div>

          {showInCallChat && activeRoomId ? (
            <InCallChatPanel
              scope="groupCalls"
              sessionId={activeRoomId}
              currentUser={currentUser}
            />
          ) : null}
        </div>
      </ModalDialog>
    </>
  );
}
