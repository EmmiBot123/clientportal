import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { readDemoDb, subscribeDemoDb, writeDemoDb } from "@/lib/demo-store";
import { getFirebaseServices } from "@/lib/firebase";
import { dispatchPushNotification } from "@/lib/push-dispatch";
import type {
  AppUser,
  CallSession,
  CallType,
  GroupCallParticipant,
  GroupCallRoom,
  GroupCallSignal,
  IceCandidatePayload,
  InCallChatMessage,
  PcbProject,
} from "@/types/pcb";

const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
const turnUrls = turnUrl
  ? turnUrl
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean)
  : [];
function logWebRtcSnapError(scope: string, err: unknown) {
  if (!getFirebaseServices()?.auth.currentUser) return;
  console.warn(`[Aronlabz WebRTC] ${scope}:`, err);
}
const turnUser = process.env.NEXT_PUBLIC_TURN_USER?.trim();
const turnPass = process.env.NEXT_PUBLIC_TURN_PASS?.trim();

export const ICE_SERVERS: RTCConfiguration = {
  iceCandidatePoolSize: 10,
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    ...(turnUrls.length > 0
      ? [
        { urls: "stun:stun.relay.metered.ca:80" },
        ...turnUrls.map((url) => ({
          urls: url,
          ...(turnUser ? { username: turnUser } : {}),
          ...(turnPass ? { credential: turnPass } : {}),
        })),
      ]
      : []),
  ],
};

export function hasTurnConfigured(): boolean {
  return turnUrls.length > 0;
}

// Cap camera resolution & framerate so relayed TURN video calls stay lightweight on free quotas
export const VIDEO_MEDIA_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 640, max: 640 },
  height: { ideal: 360, max: 360 },
  frameRate: { ideal: 20, max: 20 },
};

function makeCallId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `call-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `call-${Math.random().toString(36).slice(2, 10)}`;
}

export function subscribeIncomingCalls(
  user: AppUser | null,
  cb: (calls: CallSession[]) => void
): Unsubscribe {
  if (!user) {
    cb([]);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const db = readDemoDb();
      cb(
        db.calls.filter(
          (c) =>
            (c.calleeUid === user.uid || c.callerUid === user.uid) &&
            (c.status === "ringing" || c.status === "active")
        )
      );
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(fb.db, "calls"),
    where("calleeUid", "==", user.uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs
          .map((d) => ({ ...(d.data() as CallSession), id: d.id }))
          .filter((c) => c.status === "ringing")
      );
    },
    (err) => logWebRtcSnapError("incoming calls listener", err)
  );
}

export function subscribeCallSession(
  callId: string | null,
  cb: (session: CallSession | null) => void
): Unsubscribe {
  if (!callId) {
    cb(null);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const found = readDemoDb().calls.find((c) => c.id === callId) || null;
      cb(found);
    };
    emit();
    return subscribeDemoDb(emit);
  }

  return onSnapshot(
    doc(fb.db, "calls", callId),
    (snap) => {
      cb(snap.exists() ? ({ ...(snap.data() as CallSession), id: snap.id }) : null);
    },
    (err) => logWebRtcSnapError("call session listener", err)
  );
}

export async function createCallSession(input: {
  project: PcbProject;
  caller: AppUser;
  calleeUid: string;
  calleeName: string;
  callType: CallType;
  offer: { type: "offer"; sdp: string };
}): Promise<string> {
  const now = Date.now();
  const fb = getFirebaseServices();

  if (!fb) {
    const id = makeCallId();
    const session: CallSession = {
      id,
      projectId: input.project.id,
      projectTitle: input.project.title,
      callerUid: input.caller.uid,
      callerName: input.caller.name,
      callerRole: input.caller.role,
      calleeUid: input.calleeUid,
      calleeName: input.calleeName,
      callType: input.callType,
      status: "ringing",
      offer: input.offer,
      screenSharingBy: null,
      createdAt: now,
    };

    writeDemoDb((db) => ({
      ...db,
      calls: [session, ...db.calls.filter((c) => c.status !== "ended")],
      candidates: { ...db.candidates, [id]: { caller: [], callee: [] } },
      notifications: [
        {
          id: `notif-call-${now}`,
          recipientRole: input.caller.role === "client" ? "staff" : "client",
          recipientUid: input.calleeUid,
          projectId: input.project.id,
          projectTitle: input.project.title,
          title: `Incoming ${input.callType === "video" ? "Video" : "Voice"} Call`,
          body: `${input.caller.name} is calling about "${input.project.title}".`,
          type: "incoming_call",
          read: false,
          createdAt: now,
        },
        ...db.notifications,
      ],
    }));
    return id;
  }

  const callRef = doc(collection(fb.db, "calls"));
  await setDoc(callRef, {
    projectId: input.project.id,
    projectTitle: input.project.title,
    callerUid: input.caller.uid,
    callerName: input.caller.name,
    callerRole: input.caller.role,
    calleeUid: input.calleeUid,
    calleeName: input.calleeName,
    callType: input.callType,
    status: "ringing",
    offer: input.offer,
    screenSharingBy: null,
    createdAt: now,
  });

  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: input.caller.role === "client" ? "staff" : "client",
    recipientUid: input.calleeUid,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: `Incoming ${input.callType === "video" ? "Video" : "Voice"} Call`,
    body: `${input.caller.name} is calling about "${input.project.title}".`,
    type: "incoming_call",
    read: false,
    createdAt: now,
  });

  void dispatchPushNotification({
    recipientUid: input.calleeUid,
    recipientRole: input.caller.role === "client" ? "staff" : "client",
    projectId: input.project.id,
    title: `Incoming ${input.callType === "video" ? "Video" : "Voice"} Call`,
    body: `${input.caller.name} is calling about "${input.project.title}".`,
    type: "incoming_call",
  });

  return callRef.id;
}

export async function answerCallSession(
  callId: string,
  answer: { type: "answer"; sdp: string }
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      calls: db.calls.map((c) =>
        c.id === callId ? { ...c, status: "active", answer } : c
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "calls", callId), {
    status: "active",
    answer,
  });
}

export async function updateCallOffer(
  callId: string,
  offer: { type: "offer"; sdp: string }
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      calls: db.calls.map((c) => (c.id === callId ? { ...c, offer } : c)),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "calls", callId), {
    offer,
  });
}

export async function updateCallScreenShare(
  callId: string,
  sharingByName: string | null
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      calls: db.calls.map((c) =>
        c.id === callId ? { ...c, screenSharingBy: sharingByName } : c
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "calls", callId), {
    screenSharingBy: sharingByName,
  });
}

export async function endCallSession(
  callId: string,
  status: "ended" | "declined" = "ended",
  durationSec?: number
): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      calls: db.calls.map((c) =>
        c.id === callId
          ? {
            ...c,
            status,
            endedAt: now,
            ...(durationSec !== undefined ? { durationSec } : {}),
          }
          : c
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "calls", callId), {
    status,
    endedAt: now,
    ...(durationSec !== undefined ? { durationSec } : {}),
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read recording blob"));
    reader.readAsDataURL(blob);
  });
}

export async function saveCallRecording(input: {
  callId: string;
  projectId?: string;
  blob: Blob;
  filename: string;
  durationSec: number;
}): Promise<string | null> {
  const fb = getFirebaseServices();
  const hasBucket =
    process.env.NEXT_PUBLIC_ENABLE_FIREBASE_STORAGE === "true" &&
    Boolean(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim());

  let recordingUrl: string | null = null;
  if (fb && hasBucket) {
    try {
      const storagePath = input.projectId
        ? `projects/${input.projectId}/calls/${input.callId}/${Date.now()}-${input.filename}`
        : `calls/${input.callId}/${Date.now()}-${input.filename}`;
      const storageRef = ref(fb.storage, storagePath);
      await uploadBytes(storageRef, input.blob);
      recordingUrl = await getDownloadURL(storageRef);
    } catch {
      recordingUrl = null;
    }
  }

  if (!recordingUrl && input.blob.size <= 250_000) {
    try {
      recordingUrl = await blobToDataUrl(input.blob);
    } catch {
      recordingUrl = null;
    }
  }

  if (!recordingUrl) return null;

  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      calls: db.calls.map((c) =>
        c.id === input.callId
          ? {
            ...c,
            recordingUrl,
            recordingDurationSec: input.durationSec,
          }
          : c
      ),
    }));
    return recordingUrl;
  }

  await updateDoc(doc(fb.db, "calls", input.callId), {
    recordingUrl,
    recordingDurationSec: input.durationSec,
  });
  return recordingUrl;
}

export function subscribeProjectCalls(
  projectId: string | null,
  user: AppUser | null,
  cb: (calls: CallSession[]) => void
): Unsubscribe {
  if (!projectId || !user) {
    cb([]);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = readDemoDb().calls.filter((c) => c.projectId === projectId);
      cb([...list].sort((a, b) => b.createdAt - a.createdAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  if (user.role === "admin") {
    const q = query(collection(fb.db, "calls"), where("projectId", "==", projectId));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as CallSession), id: d.id }))
          .sort((a, b) => b.createdAt - a.createdAt);
        cb(list);
      },
      (err) => logWebRtcSnapError("project calls listener", err)
    );
  }

  let asCaller: CallSession[] = [];
  let asCallee: CallSession[] = [];
  const emitMerged = () => {
    const map = new Map<string, CallSession>();
    [...asCaller, ...asCallee]
      .filter((c) => c.projectId === projectId)
      .forEach((c) => map.set(c.id, c));
    cb([...map.values()].sort((a, b) => b.createdAt - a.createdAt));
  };

  const unsub1 = onSnapshot(
    query(collection(fb.db, "calls"), where("callerUid", "==", user.uid)),
    (snap) => {
      asCaller = snap.docs.map((d) => ({ ...(d.data() as CallSession), id: d.id }));
      emitMerged();
    },
    (err) => logWebRtcSnapError("caller history listener", err)
  );
  const unsub2 = onSnapshot(
    query(collection(fb.db, "calls"), where("calleeUid", "==", user.uid)),
    (snap) => {
      asCallee = snap.docs.map((d) => ({ ...(d.data() as CallSession), id: d.id }));
      emitMerged();
    },
    (err) => logWebRtcSnapError("callee history listener", err)
  );

  return () => {
    unsub1();
    unsub2();
  };
}

export async function addIceCandidate(
  callId: string,
  side: "caller" | "callee",
  candidate: IceCandidatePayload
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => {
      const entry = db.candidates[callId] || { caller: [], callee: [] };
      return {
        ...db,
        candidates: {
          ...db.candidates,
          [callId]: {
            ...entry,
            [side]: [...entry[side], candidate],
          },
        },
      };
    });
    return;
  }

  const subCol = side === "caller" ? "callerCandidates" : "calleeCandidates";
  await addDoc(collection(fb.db, "calls", callId, subCol), candidate);
}

export function subscribeIceCandidates(
  callId: string | null,
  side: "caller" | "callee",
  onCandidate: (candidate: IceCandidatePayload) => void
): Unsubscribe {
  if (!callId) return () => { };

  const seen = new Set<string>();
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const entry = readDemoDb().candidates[callId];
      if (!entry) return;
      for (const cand of entry[side]) {
        const key = `${cand.candidate}|${cand.sdpMid}|${cand.sdpMLineIndex}`;
        if (!seen.has(key)) {
          seen.add(key);
          onCandidate(cand);
        }
      }
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const subCol = side === "caller" ? "callerCandidates" : "calleeCandidates";
  return onSnapshot(
    collection(fb.db, "calls", callId, subCol),
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === "added") {
          const data = change.doc.data() as IceCandidatePayload;
          onCandidate(data);
        }
      });
    },
    (err) => logWebRtcSnapError("ICE candidate listener", err)
  );
}

// ---------- Multi-Party Mesh Group Calls ----------

function makeGroupRoomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `grp-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `grp-${Math.random().toString(36).slice(2, 10)}`;
}

export function subscribeActiveGroupCalls(
  user: AppUser | null,
  cb: (rooms: GroupCallRoom[]) => void
): Unsubscribe {
  if (!user) {
    cb([]);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = readDemoDb()
        .groupCalls.filter(
          (r) => r.status === "active" && r.invitedUids.includes(user.uid)
        )
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(fb.db, "groupCalls"),
    where("invitedUids", "array-contains", user.uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as GroupCallRoom), id: d.id }))
        .filter((r) => r.status === "active")
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    },
    (err) => logWebRtcSnapError("group calls listener", err)
  );
}

export function subscribeGroupCallRoom(
  roomId: string | null,
  cb: (room: GroupCallRoom | null) => void
): Unsubscribe {
  if (!roomId) {
    cb(null);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const found =
        readDemoDb().groupCalls.find((r) => r.id === roomId) || null;
      cb(found);
    };
    emit();
    return subscribeDemoDb(emit);
  }

  return onSnapshot(
    doc(fb.db, "groupCalls", roomId),
    (snap) => {
      cb(
        snap.exists()
          ? ({ ...(snap.data() as GroupCallRoom), id: snap.id })
          : null
      );
    },
    (err) => logWebRtcSnapError("group call room listener", err)
  );
}

export async function createGroupCallRoom(input: {
  project?: PcbProject | null;
  host: AppUser;
  invitedUids: string[];
  title: string;
  callType: CallType;
}): Promise<string> {
  const now = Date.now();
  const invited = Array.from(new Set([input.host.uid, ...input.invitedUids]));
  const hostParticipant: GroupCallParticipant = {
    uid: input.host.uid,
    name: input.host.name,
    role: input.host.role,
    joinedAt: now,
    micMuted: false,
    camEnabled: input.callType === "video",
    screenSharing: false,
  };
  const projectId = input.project?.id || "general";
  const projectTitle = input.project?.title || "Team Engineering Room";

  const fb = getFirebaseServices();
  if (!fb) {
    const id = makeGroupRoomId();
    const room: GroupCallRoom = {
      id,
      projectId,
      projectTitle,
      title: input.title.trim() || projectTitle,
      callType: input.callType,
      hostUid: input.host.uid,
      hostName: input.host.name,
      hostRole: input.host.role,
      invitedUids: invited,
      activeUids: [input.host.uid],
      participants: { [input.host.uid]: hostParticipant },
      status: "active",
      createdAt: now,
    };
    writeDemoDb((db) => ({
      ...db,
      groupCalls: [room, ...db.groupCalls],
      groupSignals: { ...db.groupSignals, [id]: [] },
    }));
    return id;
  }

  const roomRef = doc(collection(fb.db, "groupCalls"));
  await setDoc(roomRef, {
    projectId,
    projectTitle,
    title: input.title.trim() || projectTitle,
    callType: input.callType,
    hostUid: input.host.uid,
    hostName: input.host.name,
    hostRole: input.host.role,
    invitedUids: invited,
    activeUids: [input.host.uid],
    participants: { [input.host.uid]: hostParticipant },
    status: "active",
    createdAt: now,
  });
  return roomRef.id;
}

export async function joinGroupCallRoom(
  roomId: string,
  user: AppUser,
  callType: CallType
): Promise<void> {
  const participant: GroupCallParticipant = {
    uid: user.uid,
    name: user.name,
    role: user.role,
    joinedAt: Date.now(),
    micMuted: false,
    camEnabled: callType === "video",
    screenSharing: false,
  };
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      groupCalls: db.groupCalls.map((r) =>
        r.id === roomId
          ? {
            ...r,
            activeUids: Array.from(new Set([...r.activeUids, user.uid])),
            participants: { ...r.participants, [user.uid]: participant },
          }
          : r
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "groupCalls", roomId), {
    activeUids: arrayUnion(user.uid),
    [`participants.${user.uid}`]: participant,
  });
}

export async function updateGroupParticipantMedia(
  roomId: string,
  uid: string,
  patch: Partial<Pick<GroupCallParticipant, "micMuted" | "camEnabled" | "screenSharing">>
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      groupCalls: db.groupCalls.map((r) =>
        r.id === roomId && r.participants[uid]
          ? {
            ...r,
            participants: {
              ...r.participants,
              [uid]: { ...r.participants[uid], ...patch },
            },
          }
          : r
      ),
    }));
    return;
  }

  const updates: Record<string, unknown> = {};
  if (patch.micMuted !== undefined) updates[`participants.${uid}.micMuted`] = patch.micMuted;
  if (patch.camEnabled !== undefined) updates[`participants.${uid}.camEnabled`] = patch.camEnabled;
  if (patch.screenSharing !== undefined) {
    updates[`participants.${uid}.screenSharing`] = patch.screenSharing;
  }
  if (Object.keys(updates).length > 0) {
    await updateDoc(doc(fb.db, "groupCalls", roomId), updates);
  }
}

export async function inviteToGroupCallRoom(
  roomId: string,
  uids: string[]
): Promise<void> {
  if (uids.length === 0) return;
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      groupCalls: db.groupCalls.map((r) =>
        r.id === roomId
          ? { ...r, invitedUids: Array.from(new Set([...r.invitedUids, ...uids])) }
          : r
      ),
    }));
    return;
  }
  await updateDoc(doc(fb.db, "groupCalls", roomId), {
    invitedUids: arrayUnion(...uids),
  });
}

export async function leaveGroupCallRoom(
  roomId: string,
  uid: string
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      groupCalls: db.groupCalls.map((r) => {
        if (r.id !== roomId) return r;
        const remaining = r.activeUids.filter((id) => id !== uid);
        return remaining.length === 0
          ? { ...r, activeUids: [], status: "ended", endedAt: Date.now() }
          : { ...r, activeUids: remaining };
      }),
    }));
    return;
  }

  const ref = doc(fb.db, "groupCalls", roomId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as GroupCallRoom;
  const remaining = (data.activeUids || []).filter((id) => id !== uid);
  if (remaining.length === 0) {
    await updateDoc(ref, {
      activeUids: [],
      status: "ended",
      endedAt: Date.now(),
    });
  } else {
    await updateDoc(ref, {
      activeUids: arrayRemove(uid),
    });
  }
}

export async function endGroupCallRoom(roomId: string): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      groupCalls: db.groupCalls.map((r) =>
        r.id === roomId
          ? { ...r, activeUids: [], status: "ended", endedAt: Date.now() }
          : r
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "groupCalls", roomId), {
    activeUids: [],
    status: "ended",
    endedAt: Date.now(),
  });
}

export async function sendGroupCallSignal(
  roomId: string,
  signal: Omit<GroupCallSignal, "id" | "createdAt">
): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    const id = `sig-${Math.random().toString(36).slice(2, 10)}`;
    const full: GroupCallSignal = { ...signal, id, createdAt: now };
    writeDemoDb((db) => ({
      ...db,
      groupSignals: {
        ...db.groupSignals,
        [roomId]: [...(db.groupSignals[roomId] || []), full],
      },
    }));
    return;
  }

  await addDoc(collection(fb.db, "groupCalls", roomId, "signals"), {
    ...signal,
    createdAt: now,
  });
}

export function subscribeGroupCallSignals(
  roomId: string | null,
  currentUid: string | null,
  onSignal: (signal: GroupCallSignal) => void
): Unsubscribe {
  if (!roomId || !currentUid) return () => { };

  const seen = new Set<string>();
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = readDemoDb().groupSignals[roomId] || [];
      for (const s of list) {
        if (s.toUid === currentUid && !seen.has(s.id)) {
          seen.add(s.id);
          onSignal(s);
        }
      }
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(fb.db, "groupCalls", roomId, "signals"),
    where("toUid", "==", currentUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === "added" && !seen.has(change.doc.id)) {
          seen.add(change.doc.id);
          onSignal({
            ...(change.doc.data() as GroupCallSignal),
            id: change.doc.id,
          });
        }
      });
    },
    (err) => logWebRtcSnapError("group call signals listener", err)
  );
}

export function subscribeProjectGroupCalls(
  projectId: string | null,
  user: AppUser | null,
  cb: (rooms: GroupCallRoom[]) => void
): Unsubscribe {
  if (!projectId || !user) {
    cb([]);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = readDemoDb()
        .groupCalls.filter(
          (r) =>
            r.projectId === projectId &&
            (user.role === "admin" || r.invitedUids.includes(user.uid))
        )
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q =
    user.role === "admin"
      ? query(collection(fb.db, "groupCalls"), where("projectId", "==", projectId))
      : query(
        collection(fb.db, "groupCalls"),
        where("invitedUids", "array-contains", user.uid)
      );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as GroupCallRoom), id: d.id }))
        .filter((r) => r.projectId === projectId)
        .sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    },
    (err) => logWebRtcSnapError("project group calls listener", err)
  );
}

export async function sendInCallMessage(
  scope: "calls" | "groupCalls",
  sessionId: string,
  sender: AppUser,
  text: string
): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    const id = `cmsg-${Math.random().toString(36).slice(2, 10)}`;
    const msg: InCallChatMessage = {
      id,
      senderUid: sender.uid,
      senderName: sender.name,
      senderRole: sender.role,
      text: trimmed,
      createdAt: now,
    };
    writeDemoDb((db) => ({
      ...db,
      callChat: {
        ...db.callChat,
        [`${scope}:${sessionId}`]: [
          ...(db.callChat[`${scope}:${sessionId}`] || []),
          msg,
        ],
      },
    }));
    return;
  }

  await addDoc(collection(fb.db, scope, sessionId, "chatMessages"), {
    senderUid: sender.uid,
    senderName: sender.name,
    senderRole: sender.role,
    text: trimmed,
    createdAt: now,
  });
}

export function subscribeInCallMessages(
  scope: "calls" | "groupCalls",
  sessionId: string | null,
  cb: (msgs: InCallChatMessage[]) => void
): Unsubscribe {
  if (!sessionId) {
    cb([]);
    return () => { };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = readDemoDb().callChat[`${scope}:${sessionId}`] || [];
      cb([...list].sort((a, b) => a.createdAt - b.createdAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  return onSnapshot(
    collection(fb.db, scope, sessionId, "chatMessages"),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as InCallChatMessage), id: d.id }))
        .sort((a, b) => a.createdAt - b.createdAt);
      cb(list);
    },
    (err) => logWebRtcSnapError("in-call chat listener", err)
  );
}

