"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Disc,
  Download,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Square,
  Video,
  VideoOff,
} from "lucide-react";
import { InCallChatPanel } from "@/components/InCallChatPanel";
import { ModalDialog } from "@/components/ModalDialog";
import { updateUserAvailability } from "@/lib/pcb-service";
import {
  addIceCandidate,
  answerCallSession,
  createCallSession,
  endCallSession,
  hasTurnConfigured,
  ICE_SERVERS,
  saveCallRecording,
  subscribeCallSession,
  subscribeIceCandidates,
  subscribeIncomingCalls,
  updateCallOffer,
  updateCallScreenShare,
  VIDEO_MEDIA_CONSTRAINTS,
} from "@/lib/webrtc";
import type { AppUser, CallSession, CallType, PcbProject } from "@/types/pcb";

export interface OutgoingCallTarget {
  project: PcbProject;
  calleeUid: string;
  calleeName: string;
  callType: CallType;
}

interface CallModalProps {
  currentUser: AppUser | null;
  outgoingTarget: OutgoingCallTarget | null;
  onClearOutgoing: () => void;
}

export interface SavedRecording {
  id: string;
  url: string;
  filename: string;
  hasVideo: boolean;
  durationSec: number;
  createdAt: number;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function CallModal({
  currentUser,
  outgoingTarget,
  onClearOutgoing,
}: CallModalProps) {
  const [incomingCalls, setIncomingCalls] = useState<CallSession[]>([]);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [session, setSession] = useState<CallSession | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [connectionState, setConnectionState] = useState<string>("idle");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordings, setRecordings] = useState<SavedRecording[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [showInCallChat, setShowInCallChat] = useState(false);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [remoteTrackVersion, setRemoteTrackVersion] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const videoSenderRef = useRef<RTCRtpSender | null>(null);
  const lastOfferSdpRef = useRef<string | null>(null);
  const lastAnswerSdpRef = useRef<string | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const seenRemoteIceRef = useRef<Set<string>>(new Set());
  const disconnectTimerRef = useRef<number | null>(null);
  const iceRestartTimerRef = useRef<number | null>(null);
  const iceRestartAttemptedRef = useRef(false);
  const elapsedSecRef = useRef(0);
  const isCallerRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recordingSecRef = useRef(0);
  const sessionTitleRef = useRef("TraceSync Call");
  const activeCallIdRef = useRef<string | null>(null);
  const activeProjectIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (activeCallId) {
      activeCallIdRef.current = activeCallId;
    }
  }, [activeCallId]);

  useEffect(() => {
    const pid = session?.projectId || outgoingTarget?.project.id;
    if (pid) activeProjectIdRef.current = pid;
  }, [session?.projectId, outgoingTarget?.project.id]);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const currentUserRef = useRef(currentUser);
  const onClearOutgoingRef = useRef(onClearOutgoing);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    onClearOutgoingRef.current = onClearOutgoing;
  }, [onClearOutgoing]);

  const stopRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const cleanupMediaAndPc = useCallback(() => {
    stopRecording();
    if (disconnectTimerRef.current !== null) {
      window.clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
    if (iceRestartTimerRef.current !== null) {
      window.clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    videoSenderRef.current = null;
    remoteStreamRef.current = null;
    lastOfferSdpRef.current = null;
    lastAnswerSdpRef.current = null;
    pendingIceRef.current = [];
    seenRemoteIceRef.current.clear();
    iceRestartAttemptedRef.current = false;
    setAudioPlaybackBlocked(false);
    setRemoteTrackVersion(0);
    setMicMuted(false);
    setCamEnabled(false);
    setIsScreenSharing(false);
    setElapsedSec(0);
    elapsedSecRef.current = 0;
    setRecordingSec(0);
    recordingSecRef.current = 0;
    setConnectionState("idle");
  }, [stopRecording]);

  // Subscribe to ringing incoming calls for the current user (ignore stale >2m)
  useEffect(() => {
    if (!currentUser) return;
    return subscribeIncomingCalls(currentUser, (calls) => {
      const now = Date.now();
      setIncomingCalls(
        calls.filter(
          (c) =>
            c.calleeUid === currentUser.uid &&
            c.status === "ringing" &&
            now - c.createdAt < 120_000
        )
      );
    });
  }, [currentUser]);

  // Attach streams to media elements whenever rendered
  const bindVideoRefs = useCallback(() => {
    if (localVideoRef.current) {
      const localSrc =
        isScreenSharing && screenStreamRef.current
          ? screenStreamRef.current
          : localStreamRef.current;
      if (localVideoRef.current.srcObject !== localSrc) {
        localVideoRef.current.srcObject = localSrc;
      }
      if (localSrc) {
        localVideoRef.current.muted = true;
        void localVideoRef.current.play().catch(() => {});
      }
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.muted = true;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (remoteAudioRef.current && remoteStreamRef.current) {
      if (remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1;
      void remoteAudioRef.current
        .play()
        .then(() => setAudioPlaybackBlocked(false))
        .catch(() => setAudioPlaybackBlocked(true));
    }
  }, [isScreenSharing]);

  const bindVideoRefsRef = useRef(bindVideoRefs);
  useEffect(() => {
    bindVideoRefsRef.current = bindVideoRefs;
  }, [bindVideoRefs]);

  const clearDisconnectTimers = useCallback(() => {
    if (disconnectTimerRef.current !== null) {
      window.clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
    if (iceRestartTimerRef.current !== null) {
      window.clearTimeout(iceRestartTimerRef.current);
      iceRestartTimerRef.current = null;
    }
  }, []);

  const triggerIceRestart = useCallback(async (pc: RTCPeerConnection, callId: string) => {
    if (!isCallerRef.current || iceRestartAttemptedRef.current) return;
    if (pc.signalingState === "closed") return;
    iceRestartAttemptedRef.current = true;
    try {
      const offer = await pc.createOffer({ iceRestart: true });
      await pc.setLocalDescription(offer);
      if (offer.sdp) {
        lastOfferSdpRef.current = offer.sdp;
        await updateCallOffer(callId, { type: "offer", sdp: offer.sdp });
      }
    } catch {
      // If ICE restart fails, the disconnect timeout will clean up the call
    }
  }, []);

  const attachPcLifecycleHandlers = useCallback(
    (pc: RTCPeerConnection, getCallId: () => string | null) => {
      pc.ontrack = (event) => {
        const existingTracks = remoteStreamRef.current?.getTracks() || [];
        const incomingTracks =
          event.streams[0]?.getTracks() || [event.track];
        const merged = [...existingTracks];
        for (const t of incomingTracks) {
          if (!merged.some((m) => m.id === t.id)) {
            merged.push(t);
          }
        }
        // Always assign a fresh MediaStream instance so <video>/<audio> srcObject
        // picks up newly added video tracks after audio arrives first.
        remoteStreamRef.current = new MediaStream(merged);
        setRemoteTrackVersion((v) => v + 1);
        bindVideoRefsRef.current();
      };

      const handleStateEval = () => {
        const state: string = pc.connectionState || pc.iceConnectionState;
        if (!state) return;
        setConnectionState(state);

        if (state === "connected" || state === "completed") {
          clearDisconnectTimers();
          iceRestartAttemptedRef.current = false;
          setCallError(null);
          return;
        }

        if (state === "disconnected" || state === "failed") {
          const cid = getCallId();
          if (state === "failed" && cid) {
            void triggerIceRestart(pc, cid);
          } else if (state === "disconnected" && cid && iceRestartTimerRef.current === null) {
            iceRestartTimerRef.current = window.setTimeout(() => {
              iceRestartTimerRef.current = null;
              if (
                pcRef.current === pc &&
                (pc.connectionState === "disconnected" || pc.iceConnectionState === "disconnected")
              ) {
                void triggerIceRestart(pc, cid);
              }
            }, 5000);
          }

          if (disconnectTimerRef.current === null) {
            disconnectTimerRef.current = window.setTimeout(() => {
              disconnectTimerRef.current = null;
              const cur = pcRef.current;
              if (
                cur === pc &&
                (cur.connectionState === "disconnected" ||
                  cur.connectionState === "failed" ||
                  cur.iceConnectionState === "disconnected" ||
                  cur.iceConnectionState === "failed")
              ) {
                const activeCid = getCallId();
                if (activeCid) {
                  void endCallSession(activeCid, "ended", elapsedSecRef.current);
                }
                cleanupMediaAndPc();
                setActiveCallId(null);
                setSession(null);
                onClearOutgoingRef.current();
                setCallError(
                  !hasTurnConfigured()
                    ? "Call disconnected — peer unreachable or network changed (P2P STUN only, no TURN relay configured)."
                    : "Call ended — peer disconnected."
                );
              }
            }, 15_000);
          }
        } else if (state === "closed") {
          clearDisconnectTimers();
        }
      };

      pc.onconnectionstatechange = handleStateEval;
      pc.oniceconnectionstatechange = handleStateEval;
    },
    [clearDisconnectTimers, cleanupMediaAndPc, triggerIceRestart]
  );

  const createPeerConnection = useCallback(
    (callId: string, localSide: "caller" | "callee") => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      remoteStreamRef.current = new MediaStream();
      attachPcLifecycleHandlers(pc, () => callId);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void addIceCandidate(callId, localSide, {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
          });
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [attachPcLifecycleHandlers]
  );

  // Start outgoing call when outgoingTarget changes
  useEffect(() => {
    const activeUser = currentUserRef.current;
    if (!outgoingTarget || !activeUser) return;

    let cancelled = false;
    const startOutgoing = async () => {
      setCallError(null);
      cleanupMediaAndPc();

      let stream: MediaStream;
      if (!navigator.mediaDevices?.getUserMedia) {
        setCallError(
          "Camera and microphone access requires a secure browser context (https:// or http://localhost:3000). Plain http:// LAN IPs like 192.168.x.x are blocked by browser security."
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video:
            outgoingTarget.callType === "video" ? VIDEO_MEDIA_CONSTRAINTS : false,
        });
      } catch (err) {
        if (outgoingTarget.callType === "video") {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            setCallError("Camera unavailable — joined with voice only (you can still share screen).");
          } catch (audioErr) {
            setCallError(
              audioErr instanceof Error
                ? `Microphone permission failed: ${audioErr.message}`
                : "Could not access microphone."
            );
            return;
          }
        } else {
          setCallError(
            err instanceof Error
              ? `Microphone/camera permission failed: ${err.message}`
              : "Could not access microphone or camera."
          );
          return;
        }
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = stream;
      setCamEnabled(outgoingTarget.callType === "video");

      const pc = new RTCPeerConnection(ICE_SERVERS);
      remoteStreamRef.current = new MediaStream();

      stream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, stream);
        if (track.kind === "video") {
          videoSenderRef.current = sender;
        }
      });

      // Always allocate a video transceiver so screen sharing works even in voice calls
      if (outgoingTarget.callType === "audio") {
        const transceiver = pc.addTransceiver("video", { direction: "sendrecv" });
        videoSenderRef.current = transceiver.sender;
      }

      let createdCallId: string | null = null;
      attachPcLifecycleHandlers(pc, () => createdCallId);

      const bufferedLocalCandidates: RTCIceCandidate[] = [];
      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        if (createdCallId) {
          void addIceCandidate(createdCallId, "caller", {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
          });
        } else {
          bufferedLocalCandidates.push(event.candidate);
        }
      };

      pcRef.current = pc;
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        lastOfferSdpRef.current = offer.sdp || "";

        const callId = await createCallSession({
          project: outgoingTarget.project,
          caller: activeUser,
          calleeUid: outgoingTarget.calleeUid,
          calleeName: outgoingTarget.calleeName,
          callType: outgoingTarget.callType,
          offer: { type: "offer", sdp: offer.sdp || "" },
        });

        createdCallId = callId;
        for (const c of bufferedLocalCandidates) {
          void addIceCandidate(callId, "caller", {
            candidate: c.candidate,
            sdpMid: c.sdpMid,
            sdpMLineIndex: c.sdpMLineIndex,
          });
        }

        isCallerRef.current = true;
        setActiveCallId(callId);
        setConnectionState("ringing");
        bindVideoRefsRef.current();
      } catch (err) {
        setCallError(
          err instanceof Error
            ? `Failed to start call: ${err.message}`
            : "Failed to start call."
        );
      }
    };

    void startOutgoing();
    return () => {
      cancelled = true;
    };
  }, [outgoingTarget, cleanupMediaAndPc, attachPcLifecycleHandlers]);

  // Subscribe to active call session + remote ICE candidates
  useEffect(() => {
    const activeUser = currentUserRef.current;
    if (!activeCallId || !activeUser) return;

    const unsubSession = subscribeCallSession(activeCallId, async (sess) => {
      setSession(sess);
      if (!sess) return;

      if (sess.status === "ended" || sess.status === "declined") {
        cleanupMediaAndPc();
        setActiveCallId(null);
        setSession(null);
        onClearOutgoingRef.current();
        return;
      }

      const pc = pcRef.current;
      if (!pc || pc.signalingState === "closed") return;

      // Caller: apply new or renegotiated answer
      if (
        sess.callerUid === activeUser.uid &&
        sess.answer?.sdp &&
        sess.answer.sdp !== lastAnswerSdpRef.current
      ) {
        lastAnswerSdpRef.current = sess.answer.sdp;
        await pc.setRemoteDescription(new RTCSessionDescription(sess.answer));
        for (const cand of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingIceRef.current = [];
        setConnectionState(pc.connectionState || "connecting");
        bindVideoRefsRef.current();
      }

      // Callee: handle ICE-restart offer while call is active
      if (
        sess.calleeUid === activeUser.uid &&
        sess.status === "active" &&
        sess.offer?.sdp &&
        sess.offer.sdp !== lastOfferSdpRef.current
      ) {
        lastOfferSdpRef.current = sess.offer.sdp;
        await pc.setRemoteDescription(new RTCSessionDescription(sess.offer));
        for (const cand of pendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        pendingIceRef.current = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await answerCallSession(activeCallId, {
          type: "answer",
          sdp: answer.sdp || "",
        });
      }
    });

    const remoteSide: "caller" | "callee" = isCallerRef.current ? "callee" : "caller";

    const unsubIce = subscribeIceCandidates(activeCallId, remoteSide, async (cand) => {
      const pc = pcRef.current;
      if (!pc || pc.signalingState === "closed") return;
      const key = `${cand.candidate}|${cand.sdpMid}|${cand.sdpMLineIndex}`;
      if (seenRemoteIceRef.current.has(key)) return;
      seenRemoteIceRef.current.add(key);
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      } else {
        pendingIceRef.current.push(cand);
      }
    });

    const handlePageExit = () => {
      void endCallSession(activeCallId, "ended", elapsedSecRef.current);
    };
    window.addEventListener("pagehide", handlePageExit);
    window.addEventListener("beforeunload", handlePageExit);

    return () => {
      window.removeEventListener("pagehide", handlePageExit);
      window.removeEventListener("beforeunload", handlePageExit);
      unsubSession();
      unsubIce();
    };
  }, [activeCallId, cleanupMediaAndPc]);

  // Elapsed call timer while active
  useEffect(() => {
    if (session?.status !== "active") return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        elapsedSecRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session?.status]);

  const handleAcceptIncoming = async (incoming: CallSession, withVideo: boolean) => {
    if (!currentUser) return;
    isCallerRef.current = false;
    setCallError(null);
    cleanupMediaAndPc();

    let stream: MediaStream;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCallError(
        "Camera and microphone access requires a secure browser context (https:// or http://localhost:3000). Plain http:// LAN IPs like 192.168.x.x are blocked by browser security."
      );
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: withVideo ? VIDEO_MEDIA_CONSTRAINTS : false,
      });
    } catch (err) {
      if (withVideo) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          setCallError("Camera unavailable — joined with voice only.");
        } catch (audioErr) {
          setCallError(
            audioErr instanceof Error
              ? `Microphone error: ${audioErr.message}`
              : "Could not access microphone."
          );
          return;
        }
      } else {
        setCallError(
          err instanceof Error
            ? `Permission error: ${err.message}`
            : "Could not access microphone/camera."
        );
        return;
      }
    }

    localStreamRef.current = stream;
    setCamEnabled(stream.getVideoTracks().length > 0);

    try {
      const pc = createPeerConnection(incoming.id, "callee");

      if (incoming.offer) {
        lastOfferSdpRef.current = incoming.offer.sdp || "";
        await pc.setRemoteDescription(new RTCSessionDescription(incoming.offer));
      }

      stream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, stream);
        if (track.kind === "video") {
          videoSenderRef.current = sender;
        }
      });

      if (!videoSenderRef.current) {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === "video");
        if (videoTransceiver) {
          videoSenderRef.current = videoTransceiver.sender;
        }
      }

      if (incoming.offer) {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await answerCallSession(incoming.id, {
          type: "answer",
          sdp: answer.sdp || "",
        });
      }

      setActiveCallId(incoming.id);
      setSession({ ...incoming, status: "active" });
      setConnectionState(pc.connectionState || "connecting");
      bindVideoRefs();
    } catch (err) {
      setCallError(
        err instanceof Error
          ? `Could not connect call: ${err.message}`
          : "Could not connect call."
      );
    }
  };

  const handleDeclineIncoming = async (incoming: CallSession) => {
    await endCallSession(incoming.id, "declined");
  };

  const handleEndCall = async () => {
    if (activeCallId) {
      await endCallSession(activeCallId, "ended", elapsedSec);
    }
    cleanupMediaAndPc();
    setActiveCallId(null);
    setSession(null);
    onClearOutgoing();
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  };

  const toggleCamera = async () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const existingVideo = stream.getVideoTracks()[0];
    if (existingVideo) {
      const nextEnabled = !camEnabled;
      existingVideo.enabled = nextEnabled;
      setCamEnabled(nextEnabled);
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: VIDEO_MEDIA_CONSTRAINTS,
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;
      stream.addTrack(newTrack);
      if (videoSenderRef.current && !isScreenSharing) {
        await videoSenderRef.current.replaceTrack(newTrack);
      }
      setCamEnabled(true);
      bindVideoRefs();
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : "Could not enable camera."
      );
    }
  };

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    if (videoSenderRef.current) {
      await videoSenderRef.current.replaceTrack(camTrack);
    }
    setIsScreenSharing(false);
    if (activeCallId) {
      await updateCallScreenShare(activeCallId, null);
    }
    bindVideoRefs();
  }, [activeCallId, bindVideoRefs]);

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCallError("Screen sharing is not supported in this browser.");
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      if (videoSenderRef.current) {
        await videoSenderRef.current.replaceTrack(screenTrack);
      } else if (pcRef.current) {
        videoSenderRef.current = pcRef.current.addTrack(screenTrack, displayStream);
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }

      screenTrack.onended = () => {
        void stopScreenShare();
      };

      setIsScreenSharing(true);
      if (activeCallId && currentUser) {
        await updateCallScreenShare(activeCallId, currentUser.name);
      }
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        setCallError(`Screen share error: ${err.message}`);
      }
    }
  };

  useEffect(() => {
    sessionTitleRef.current =
      session?.projectTitle || outgoingTarget?.project.title || "TraceSync Call";
  }, [session?.projectTitle, outgoingTarget?.project.title]);

  useEffect(() => {
    if (!isRecording) return;
    const t = window.setInterval(() => {
      recordingSecRef.current += 1;
      setRecordingSec(recordingSecRef.current);
    }, 1000);
    return () => window.clearInterval(t);
  }, [isRecording]);

  const toggleRecording = () => {
    if (isRecording) {
      stopRecording();
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      setCallError("Call recording is not supported in this browser.");
      return;
    }

    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const dest = ctx.createMediaStreamDestination();

      if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
        const localSrc = ctx.createMediaStreamSource(
          new MediaStream(localStreamRef.current.getAudioTracks())
        );
        localSrc.connect(dest);
      }

      if (remoteStreamRef.current && remoteStreamRef.current.getAudioTracks().length > 0) {
        const remoteSrc = ctx.createMediaStreamSource(
          new MediaStream(remoteStreamRef.current.getAudioTracks())
        );
        remoteSrc.connect(dest);
      }

      const videoTrack =
        screenStreamRef.current?.getVideoTracks()[0] ||
        remoteStreamRef.current?.getVideoTracks().find((t) => t.readyState === "live") ||
        localStreamRef.current?.getVideoTracks().find((t) => t.readyState === "live") ||
        null;

      const tracks: MediaStreamTrack[] = [...dest.stream.getAudioTracks()];
      if (videoTrack) {
        tracks.unshift(videoTrack);
      }
      const combinedStream = new MediaStream(tracks);
      const hasVideo = Boolean(videoTrack);

      const candidateTypes = hasVideo
        ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
        : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

      const supportedType = candidateTypes.find((t) =>
        MediaRecorder.isTypeSupported(t)
      );

      const recorder = supportedType
        ? new MediaRecorder(combinedStream, { mimeType: supportedType })
        : new MediaRecorder(combinedStream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || (hasVideo ? "video/webm" : "audio/webm");
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        if (blob.size > 0) {
          const ext = mime.includes("mp4") ? "mp4" : "webm";
          const safeName = sessionTitleRef.current
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 32);
          const url = URL.createObjectURL(blob);
          const dur = recordingSecRef.current;
          const filename = `${safeName || "aronlabz-call"}-${new Date()
            .toISOString()
            .slice(0, 19)
            .replace(/[:T]/g, "-")}.${ext}`;
          setRecordings((prev) => [
            {
              id: `rec-${Date.now()}`,
              url,
              filename,
              hasVideo,
              durationSec: dur,
              createdAt: Date.now(),
            },
            ...prev,
          ]);
          const callIdForSave = activeCallIdRef.current;
          if (callIdForSave) {
            void saveCallRecording({
              callId: callIdForSave,
              projectId: activeProjectIdRef.current,
              blob,
              filename,
              durationSec: dur,
            });
          }
        }
        recordingSecRef.current = 0;
        setRecordingSec(0);
      };

      recorderRef.current = recorder;
      recordingSecRef.current = 0;
      setRecordingSec(0);
      recorder.start(1000);
      setIsRecording(true);
    } catch (err) {
      setCallError(
        err instanceof Error ? `Recording error: ${err.message}` : "Failed to start recording."
      );
    }
  };

  const modalOpen = Boolean(activeCallId || callError);
  useEffect(() => {
    if (!modalOpen) return;
    const raf = window.requestAnimationFrame(() => bindVideoRefs());
    return () => window.cancelAnimationFrame(raf);
  }, [modalOpen, connectionState, session?.status, bindVideoRefs]);

  const currentUid = currentUser?.uid || null;
  const lastAvailRef = useRef<"available" | "in_call" | null>(null);

  useEffect(() => {
    if (!currentUid) return;
    const target: "available" | "in_call" =
      activeCallId && session?.status === "active" ? "in_call" : "available";
    if (lastAvailRef.current === null) {
      lastAvailRef.current = target;
      return;
    }
    if (lastAvailRef.current === target) return;
    lastAvailRef.current = target;
    void updateUserAvailability(currentUid, target).catch(() => {});
  }, [currentUid, activeCallId, session?.status]);
  const firstRinging = !activeCallId ? incomingCalls[0] : null;
  const remoteSharing = Boolean(session?.screenSharingBy);
  const showVideoStage =
    session?.callType === "video" ||
    outgoingTarget?.callType === "video" ||
    camEnabled ||
    isScreenSharing ||
    remoteSharing;

  useEffect(() => {
    if (!activeCallId || !localStreamRef.current || micMuted) {
      return;
    }
    const audioTracks = localStreamRef.current.getAudioTracks();
    if (audioTracks.length === 0 || typeof AudioContext === "undefined") return;

    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 64;
    const src = ctx.createMediaStreamSource(new MediaStream(audioTracks));
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const timer = window.setInterval(() => {
      analyser.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;
      setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
    }, 120);

    return () => {
      window.clearInterval(timer);
      setAudioLevel(0);
      void ctx.close();
    };
  }, [activeCallId, micMuted, connectionState]);

  useEffect(() => {
    if (activeCallId) {
      bindVideoRefs();
    }
  }, [
    activeCallId,
    showVideoStage,
    camEnabled,
    isScreenSharing,
    remoteSharing,
    remoteTrackVersion,
    bindVideoRefs,
  ]);

  return (
    <>
      {firstRinging ? (
        <aside
          aria-live="assertive"
          className="fixed inset-x-0 top-20 z-50 mx-auto w-[min(92vw,26rem)] rounded-2xl border-2 border-emerald-500 bg-[var(--card)] p-5 shadow-2xl ring-4 ring-emerald-500/20"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-500">
              <PhoneIncoming className="h-5 w-5 animate-bounce" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                Incoming {firstRinging.callType === "video" ? "Video" : "Voice"} Call
              </p>
              <p className="truncate text-base font-semibold">
                {firstRinging.callerName}
              </p>
              <p className="truncate text-xs text-[var(--fg-muted)]">
                {firstRinging.projectTitle}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void handleAcceptIncoming(firstRinging, firstRinging.callType === "video")
              }
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              {firstRinging.callType === "video" ? (
                <Video className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Phone className="h-4 w-4" aria-hidden="true" />
              )}
              Accept
            </button>
            <button
              type="button"
              onClick={() => void handleDeclineIncoming(firstRinging)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 text-sm font-semibold text-red-500 hover:bg-red-500/20"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              Decline
            </button>
          </div>
        </aside>
      ) : null}

      <ModalDialog
        open={modalOpen}
        onClose={() => void handleEndCall()}
        closeOnBackdrop={false}
        title={
          session
            ? `${session.projectTitle}`
            : outgoingTarget?.project.title || "Live Engineering Call"
        }
        subtitle={
          session
            ? `${
                session.status === "active"
                  ? `Connected • ${formatDuration(elapsedSec)}`
                  : `Calling ${session.calleeName}...`
              }${session.screenSharingBy ? ` • ${session.screenSharingBy} is sharing screen` : ""}`
            : `Connecting (${connectionState})...`
        }
        maxWidthClass="w-full max-w-4xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/50 px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  connectionState === "connected"
                    ? "bg-emerald-500"
                    : connectionState === "failed"
                    ? "bg-red-500"
                    : "animate-pulse bg-amber-500"
                }`}
              />
              <span className="font-semibold capitalize">{connectionState}</span>
              <span className="text-[var(--fg-muted)]">
                • {hasTurnConfigured() ? "STUN + TURN Relay" : "P2P STUN"}
              </span>
            </div>

            <div className="flex items-center gap-2" aria-label="Microphone level meter">
              <span className="text-[var(--fg-muted)]">
                {micMuted ? "Mic Muted" : "Mic"}
              </span>
              <div className="flex h-4 items-end gap-0.5">
                {[15, 30, 45, 60, 75, 90].map((threshold) => (
                  <span
                    key={threshold}
                    className={`w-1 rounded-full transition-all ${
                      !micMuted && audioLevel >= threshold
                        ? "bg-emerald-500"
                        : "bg-[var(--border-col)]"
                    }`}
                    style={{ height: `${Math.max(25, threshold)}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {callError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-400"
            >
              {callError}
            </div>
          ) : null}

          {audioPlaybackBlocked ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-300">
              <span>Browser blocked automatic call audio playback.</span>
              <button
                type="button"
                onClick={() => bindVideoRefs()}
                className="rounded-lg bg-amber-500 px-3 py-1 font-semibold text-slate-950 hover:bg-amber-400"
              >
                Tap to Enable Audio
              </button>
            </div>
          ) : null}

          <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

          {showVideoStage ? (
            <div className="relative grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="relative overflow-hidden rounded-2xl border border-[var(--border-col)] bg-slate-950 md:col-span-3">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="aspect-video w-full object-contain"
                />
                <div className="absolute bottom-3 left-3 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
                  {session?.screenSharingBy
                    ? `${session.screenSharingBy} — Shared Screen`
                    : session?.callerUid === currentUser?.uid
                    ? session?.calleeName
                    : session?.callerName || "Remote Participant"}
                </div>
              </div>
              <div className="relative overflow-hidden rounded-2xl border border-[var(--border-col)] bg-slate-900">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="aspect-video h-full w-full object-cover"
                />
                <div className="absolute bottom-2 left-2 rounded-md bg-slate-950/75 px-2 py-0.5 text-[11px] text-white">
                  {isScreenSharing ? "Your Screen" : "You"}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-col)] bg-[var(--card-muted)]/60 py-14 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/20 text-2xl font-bold text-emerald-500">
                {(
                  (session?.callerUid === currentUser?.uid
                    ? session?.calleeName
                    : session?.callerName) || "A"
                )
                  .slice(0, 1)
                  .toUpperCase()}
              </div>
              <p className="mt-3 text-lg font-semibold">
                {session?.callerUid === currentUser?.uid
                  ? session?.calleeName
                  : session?.callerName || outgoingTarget?.calleeName}
              </p>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                {session?.status === "active"
                  ? `Voice Call Active • ${formatDuration(elapsedSec)}`
                  : "Ringing..."}
              </p>
              <p className="mt-2 text-xs text-[var(--fg-muted)]">
                Tip: Staff or Client can click &ldquo;Share Screen&rdquo; anytime to present schematics or PCB layouts.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={toggleMic}
              aria-pressed={micMuted}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-4 text-sm font-medium transition ${
                micMuted
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-500"
                  : "border-[var(--border-col)] bg-[var(--card-muted)] hover:bg-[var(--card)]"
              }`}
            >
              {micMuted ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
              {micMuted ? "Unmute" : "Mute"}
            </button>

            <button
              type="button"
              onClick={() => void toggleCamera()}
              aria-pressed={camEnabled}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-4 text-sm font-medium transition ${
                camEnabled
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
                  : "border-[var(--border-col)] bg-[var(--card-muted)] hover:bg-[var(--card)]"
              }`}
            >
              {camEnabled ? (
                <Video className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VideoOff className="h-4 w-4" aria-hidden="true" />
              )}
              {camEnabled ? "Camera On" : "Camera Off"}
            </button>

            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              aria-pressed={isScreenSharing}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
                isScreenSharing
                  ? "border-sky-500 bg-sky-600 text-white"
                  : "border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20"
              }`}
            >
              {isScreenSharing ? (
                <MonitorOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Monitor className="h-4 w-4" aria-hidden="true" />
              )}
              {isScreenSharing ? "Stop Screen Share" : "Share Screen"}
            </button>

            <button
              type="button"
              onClick={toggleRecording}
              aria-pressed={isRecording}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
                isRecording
                  ? "border-red-500 bg-red-600/20 text-red-400"
                  : "border-[var(--border-col)] bg-[var(--card-muted)] hover:border-red-500/50"
              }`}
            >
              {isRecording ? (
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Disc className="h-4 w-4 text-red-500" aria-hidden="true" />
              )}
              {isRecording ? `Stop Rec (${formatDuration(recordingSec)})` : "Record Call"}
            </button>

            <button
              type="button"
              onClick={() => setShowInCallChat((v) => !v)}
              aria-pressed={showInCallChat}
              className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
                showInCallChat
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                  : "border-[var(--border-col)] bg-[var(--card-muted)] hover:border-emerald-500"
              }`}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              Chat
            </button>

            <button
              type="button"
              onClick={() => void handleEndCall()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700"
            >
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              End Call
            </button>
          </div>

          {showInCallChat && activeCallId ? (
            <InCallChatPanel
              scope="calls"
              sessionId={activeCallId}
              currentUser={currentUser}
            />
          ) : null}

          {recordings.length > 0 ? (
            <div className="rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
                Recorded Call Clips ({recordings.length})
              </p>
              <ul className="mt-2 space-y-2">
                {recordings.map((rec) => (
                  <li
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-col)] bg-[var(--card)] p-2.5 text-xs"
                  >
                    <span className="font-medium">
                      {rec.filename} ({formatDuration(rec.durationSec)})
                    </span>
                    <a
                      href={rec.url}
                      download={rec.filename}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 font-semibold text-white hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </ModalDialog>

      {!modalOpen && recordings.length > 0 ? (
        <aside
          aria-label="Saved call recordings"
          className="fixed bottom-4 left-4 z-40 w-[min(92vw,24rem)] rounded-2xl border border-[var(--border-col)] bg-[var(--card)] p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-500">
              Saved Call Recording Ready
            </p>
            <button
              type="button"
              onClick={() => setRecordings([])}
              className="text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              Clear
            </button>
          </div>
          <div className="mt-2 space-y-2">
            {recordings.slice(0, 2).map((rec) => (
              <div
                key={rec.id}
                className="space-y-2 rounded-xl border border-[var(--border-col)] bg-[var(--card-muted)]/40 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{rec.filename}</span>
                  <a
                    href={rec.url}
                    download={rec.filename}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Save
                  </a>
                </div>
                {rec.hasVideo ? (
                  <video src={rec.url} controls className="max-h-36 w-full rounded-lg bg-black" />
                ) : (
                  <audio src={rec.url} controls className="w-full" />
                )}
              </div>
            ))}
          </div>
        </aside>
      ) : null}
    </>
  );
}
