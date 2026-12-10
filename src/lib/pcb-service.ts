import { deleteApp, initializeApp } from "firebase/app";
import { resolveAuthIdentifier } from "@/lib/auth-identifier";
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth";
import JSZip from "jszip";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import {
  readDemoDb,
  subscribeDemoDb,
  writeDemoDb,
} from "@/lib/demo-store";
import {
  getFirebaseConfigObject,
  getFirebaseServices,
  isFirebaseConfigured,
} from "@/lib/firebase";
import { dispatchPushNotification } from "@/lib/push-dispatch";
import {
  PCB_STAGES,
  type AppNotification,
  type AppUser,
  type CallType,
  type ChatChannel,
  type DfmChecklistItem,
  type ImageAnnotation,
  type MeetingStatus,
  type NotificationType,
  type PcbProject,
  type PcbSpecs,
  type PcbStage,
  type ProjectAttachment,
  type ProjectCustomField,
  type ProjectImage,
  type ProjectMeeting,
  type ProjectMessage,
  type QuoteStatus,
  type ReplyPreview,
  type ShippingInfo,
  type StageHistoryEntry,
  type StandupCategory,
  type StandupMessage,
  type UserAvailability,
  type UserRole,
} from "@/types/pcb";

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

async function triggerEmailNotification(payload: {
  event: string;
  projectTitle: string;
  recipientEmail?: string;
  actorName: string;
  details: string;
}): Promise<void> {
  try {
    await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Email notification is best-effort; never block UI mutations.
  }
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(
  file: File,
  maxLength = 650000
): Promise<string> {
  if (
    file.size <= 350000 &&
    ["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"].includes(
      file.type
    )
  ) {
    return fileToDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Unsupported image format"));
      el.src = objectUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context unavailable");
    }
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of [0.82, 0.68, 0.52, 0.38]) {
      const jpegUrl = canvas.toDataURL("image/jpeg", quality);
      if (jpegUrl.length <= maxLength) {
        return jpegUrl;
      }
    }

    throw new Error(
      "Image is too large even after compression. Please use a smaller image."
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const useFirebaseStorage =
  process.env.NEXT_PUBLIC_ENABLE_FIREBASE_STORAGE === "true";

const ATTACHMENT_CHUNK_SIZE = 350_000;
const MAX_CHUNKED_BASE64_LEN = 5_000_000;
const INLINE_ATTACHMENT_MAX_BASE64 = 120_000;

function parseDataUrlParts(dataUrl: string): { mime: string; base64: string } {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    return { mime: "application/octet-stream", base64: dataUrl };
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+)/);
  return {
    mime: mimeMatch?.[1] || "application/octet-stream",
    base64,
  };
}

async function prepareAttachmentPayload(
  projectId: string,
  file: File,
  now: number,
  uploaderUid?: string,
  existingAttachments?: ProjectAttachment[]
): Promise<ProjectAttachment> {
  const fb = getFirebaseServices();
  if (fb && useFirebaseStorage) {
    try {
      const storageRef = ref(
        fb.storage,
        `projects/${projectId}/attachments/${now}-${file.name}`
      );
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      return { name: file.name, url };
    } catch {
      // Fall back to Firestore storage when Firebase Storage is unavailable
    }
  }

  let candidateFile: Blob = file;
  let candidateName = file.name;
  const isZip = file.name.toLowerCase().endsWith(".zip");
  // Always compress non-zip CAD/Gerber files (ASCII Gerbers compress 5x-15x),
  // and re-compress larger zips to maximize fit on Spark plan.
  if (!isZip || candidateFile.size > 150 * 1024) {
    try {
      const zip = new JSZip();
      if (isZip) {
        const loaded = await JSZip.loadAsync(await file.arrayBuffer());
        for (const [entryName, entry] of Object.entries(loaded.files)) {
          if (!entry.dir) {
            zip.file(entryName, await entry.async("uint8array"));
          }
        }
      } else {
        zip.file(file.name, await file.arrayBuffer());
        candidateName = `${file.name}.zip`;
      }
      const compressed = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 9 },
      });
      if (compressed.size < candidateFile.size) {
        candidateFile = compressed;
      } else if (!isZip) {
        candidateName = file.name;
      }
    } catch {
      candidateName = file.name;
    }
  }

  const dataUrl = await fileToDataUrl(candidateFile);
  if (!fb) {
    if (candidateFile.size <= 2 * 1024 * 1024) {
      return { name: candidateName.slice(0, 280), url: dataUrl };
    }
    throw new Error("File is too large for demo mode (>2 MB compressed).");
  }

  const { mime, base64 } = parseDataUrlParts(dataUrl);
  const existingInlineBytes = (existingAttachments || []).reduce(
    (sum, a) => sum + (a.url.startsWith("data:") ? a.url.length : 0),
    0
  );

  // Small files fit inline in the project doc; larger files are chunked into a subcollection
  // so they never hit Firestore's 1 MiB document size limit on the free Spark plan.
  if (
    base64.length <= INLINE_ATTACHMENT_MAX_BASE64 &&
    existingInlineBytes + base64.length < 300_000
  ) {
    const safeMime = mime || "application/octet-stream";
    return {
      name: candidateName.slice(0, 280),
      url: `data:${safeMime};base64,${base64}`,
    };
  }

  if (base64.length > MAX_CHUNKED_BASE64_LEN) {
    throw new Error(
      "File exceeds 3.7 MB even after ZIP compression. Please split into smaller Gerber layers."
    );
  }

  const uid = uploaderUid || fb.auth.currentUser?.uid;
  if (!uid) {
    throw new Error("You must be signed in to upload project files.");
  }

  const fileId = makeId("att").replace(/[^a-zA-Z0-9_-]/g, "");
  const totalChunks = Math.ceil(base64.length / ATTACHMENT_CHUNK_SIZE);
  const chunksCol = collection(fb.db, "projects", projectId, "attachmentChunks");

  for (let i = 0; i < totalChunks; i++) {
    const slice = base64.slice(
      i * ATTACHMENT_CHUNK_SIZE,
      (i + 1) * ATTACHMENT_CHUNK_SIZE
    );
    await setDoc(doc(chunksCol, `${fileId}_${i}`), {
      projectId,
      fileId,
      chunkIndex: i,
      totalChunks,
      data: slice,
      uploadedByUid: uid,
      createdAt: now,
    });
  }

  const safeMime = mime || "application/octet-stream";
  return {
    name: candidateName.slice(0, 280),
    url: `firestore-chunk://${fileId}?chunks=${totalChunks}&mime=${encodeURIComponent(safeMime)}`,
  };
}

export async function resolveAttachmentBlobUrl(
  projectId: string | undefined,
  url: string
): Promise<{ url: string; revoke: boolean }> {
  if (!url.startsWith("firestore-chunk://")) {
    return { url, revoke: false };
  }
  const fb = getFirebaseServices();
  if (!fb || !projectId) {
    throw new Error("Cannot load chunked attachment without project context.");
  }

  const withoutScheme = url.slice("firestore-chunk://".length);
  const [fileId, queryStr = ""] = withoutScheme.split("?");
  const params = new URLSearchParams(queryStr);
  const mime = params.get("mime") || "application/octet-stream";

  const snap = await getDocs(
    query(
      collection(fb.db, "projects", projectId, "attachmentChunks"),
      where("fileId", "==", fileId)
    )
  );
  if (snap.empty) {
    throw new Error("Attachment data chunks not found.");
  }

  const parts = snap.docs
    .map((d) => d.data() as { chunkIndex: number; data: string })
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((d) => d.data);
  const base64 = parts.join("");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  return { url: URL.createObjectURL(blob), revoke: true };
}

export async function uploadProjectAttachment(input: {
  project: PcbProject;
  file: File;
  uploader: AppUser;
}): Promise<ProjectAttachment> {
  const now = Date.now();
  const fb = getFirebaseServices();
  const attachment = await prepareAttachmentPayload(
    input.project.id,
    input.file,
    now,
    input.uploader.uid,
    input.project.attachments
  );
  const nextAttachments = [...(input.project.attachments || []), attachment].slice(0, 20);

  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? { ...p, attachments: nextAttachments, updatedAt: now }
          : p
      ),
    }));
    return attachment;
  }

  await updateDoc(doc(fb.db, "projects", input.project.id), {
    attachments: nextAttachments,
    updatedAt: now,
  });

  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: input.uploader.role === "client" ? "staff" : "client",
    recipientUid:
      input.uploader.role === "client"
        ? input.project.assignedStaffId
        : input.project.clientId,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: "New Gerber / Project File",
    body: `${input.uploader.name} uploaded ${attachment.name}.`,
    type: "new_image" as NotificationType,
    read: false,
    createdAt: now,
  });

  void dispatchPushNotification({
    recipientRole: input.uploader.role === "client" ? "staff" : "client",
    recipientUid:
      input.uploader.role === "client"
        ? input.project.assignedStaffId
        : input.project.clientId,
    projectId: input.project.id,
    title: "New Gerber / Project File",
    body: `${input.uploader.name} uploaded ${attachment.name}.`,
    type: "new_image",
  });

  return attachment;
}

function logSnapshotError(scope: string, err: unknown) {
  if (!getFirebaseServices()?.auth.currentUser) return;
  console.warn(`[Aronlabz Firestore] ${scope} listener:`, err);
}

export function subscribeStaffUsers(cb: (staff: AppUser[]) => void): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const db = readDemoDb();
      cb(db.users.filter((u) => u.role === "staff"));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(collection(fb.db, "users"), where("role", "==", "staff"));
  return onSnapshot(
    q,
    (snap) => {
      const list: AppUser[] = snap.docs.map((d) => d.data() as AppUser);
      cb(list);
    },
    (err) => logSnapshotError("staff", err)
  );
}

export function subscribeAllUsers(cb: (users: AppUser[]) => void): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => cb(readDemoDb().users);
    emit();
    return subscribeDemoDb(emit);
  }

  return onSnapshot(
    collection(fb.db, "users"),
    (snap) => {
      console.info("[TraceSync] users snap:", snap.docs.length, "fromCache:", snap.metadata.fromCache, "projectId:", fb.app.options.projectId);
      const list: AppUser[] = snap.docs.map((d) => d.data() as AppUser);
      cb(list);
    },
    (err) => logSnapshotError("users", err)
  );
}

export function subscribeProjectsForUser(
  user: AppUser | null,
  cb: (projects: PcbProject[]) => void
): Unsubscribe {
  if (!user) {
    cb([]);
    return () => {};
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const all = readDemoDb().projects;
      const filtered =
        user.role === "admin"
          ? all
          : user.role === "staff"
          ? all.filter((p) => p.assignedStaffId === user.uid)
          : all.filter((p) => p.clientId === user.uid);
      cb([...filtered].sort((a, b) => b.updatedAt - a.updatedAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const col = collection(fb.db, "projects");
  const q =
    user.role === "admin"
      ? query(col)
      : user.role === "staff"
      ? query(col, where("assignedStaffId", "==", user.uid))
      : query(col, where("clientId", "==", user.uid));

  return onSnapshot(
    q,
    (snap) => {
      console.info("[TraceSync] projects snap:", snap.docs.length, "role:", user.role, "uid:", user.uid, "fromCache:", snap.metadata.fromCache);
      const list = snap.docs.map((d) => ({ ...(d.data() as PcbProject), id: d.id }));
      list.sort((a, b) => {
        const pa = a.isPriority ? 1 : 0;
        const pb = b.isPriority ? 1 : 0;
        if (pa !== pb) return pb - pa;
        return (
          Number(b.updatedAt || b.createdAt || 0) -
          Number(a.updatedAt || a.createdAt || 0)
        );
      });
      cb(list);
    },
    (err) => logSnapshotError("projects", err)
  );
}

export function subscribeProjectImages(
  projectId: string | null,
  cb: (images: ProjectImage[]) => void
): Unsubscribe {
  if (!projectId) {
    cb([]);
    return () => {};
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const imgs = readDemoDb().images.filter((i) => i.projectId === projectId);
      cb([...imgs].sort((a, b) => b.createdAt - a.createdAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(fb.db, "projects", projectId, "images"),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ ...(d.data() as ProjectImage), id: d.id })));
    },
    (err) => logSnapshotError("images", err)
  );
}

export function subscribeProjectMessages(
  projectId: string | null,
  cb: (messages: ProjectMessage[]) => void,
  channel?: ChatChannel
): Unsubscribe {
  if (!projectId) {
    cb([]);
    return () => {};
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const msgs = readDemoDb().messages.filter((m) => {
        if (m.projectId !== projectId) return false;
        if (!channel) return true;
        return (m.channel || "group") === channel;
      });
      cb([...msgs].sort((a, b) => a.createdAt - b.createdAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  if (channel === "group") {
    let activeUnsub: Unsubscribe = () => {};
    let disposed = false;

    const startFiltered = () => {
      if (disposed) return;
      const fq = query(
        collection(fb.db, "projects", projectId, "messages"),
        where("channel", "==", "group")
      );
      activeUnsub = onSnapshot(
        fq,
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as ProjectMessage),
            id: d.id,
          }));
          list.sort((a, b) => a.createdAt - b.createdAt);
          cb(list);
        },
        (err) => logSnapshotError("messages-group", err)
      );
    };

    const allQ = query(
      collection(fb.db, "projects", projectId, "messages"),
      orderBy("createdAt", "asc")
    );
    activeUnsub = onSnapshot(
      allQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            ...(d.data() as ProjectMessage),
            id: d.id,
          }))
          .filter((m) => (m.channel || "group") === "group");
        list.sort((a, b) => a.createdAt - b.createdAt);
        cb(list);
      },
      () => {
        activeUnsub();
        startFiltered();
      }
    );

    return () => {
      disposed = true;
      activeUnsub();
    };
  }

  const q = channel
    ? query(
        collection(fb.db, "projects", projectId, "messages"),
        where("channel", "==", channel)
      )
    : query(
        collection(fb.db, "projects", projectId, "messages"),
        orderBy("createdAt", "asc")
      );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as ProjectMessage),
        id: d.id,
      }));
      list.sort((a, b) => a.createdAt - b.createdAt);
      cb(list);
    },
    (err) => logSnapshotError("messages", err)
  );
}

export async function backfillLegacyMessageChannels(
  projectId: string,
  messages: ProjectMessage[]
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) return;
  const legacy = messages.filter((m) => !m.channel);
  for (const m of legacy) {
    try {
      await updateDoc(doc(fb.db, "projects", projectId, "messages", m.id), {
        channel: "group",
      });
    } catch {
      // Ignore if already updated or rules not yet deployed
    }
  }
}

export function subscribeNotifications(
  user: AppUser | null,
  cb: (notifications: AppNotification[]) => void
): Unsubscribe {
  if (!user) {
    cb([]);
    return () => {};
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const items = readDemoDb().notifications.filter(
        (n) =>
          n.recipientUid === user.uid ||
          (user.role === "admin" && n.recipientRole === "admin")
      );
      cb([...items].sort((a, b) => b.createdAt - a.createdAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const col = collection(fb.db, "notifications");
  const q =
    user.role === "admin"
      ? query(col, where("recipientRole", "==", "admin"), limit(80))
      : query(col, where("recipientUid", "==", user.uid), limit(80));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        ...(d.data() as AppNotification),
        id: d.id,
      }));
      items.sort((a, b) => b.createdAt - a.createdAt);
      cb(items);
    },
    (err) => logSnapshotError("notifications", err)
  );
}

export async function createPcbRequest(input: {
  client: AppUser;
  title: string;
  description: string;
  pcbSpecs: PcbSpecs;
  attachmentFiles?: File[];
}): Promise<string> {
  const now = Date.now();
  const fb = getFirebaseServices();
  const attachments: ProjectAttachment[] = [];

  if (!fb) {
    if (input.attachmentFiles?.length) {
      for (const file of input.attachmentFiles) {
        const url =
          file.size <= 2 * 1024 * 1024 ? await fileToDataUrl(file) : "#";
        attachments.push({ name: file.name, url });
      }
    }
    const projectId = makeId("proj");
    const newProject: PcbProject = {
      id: projectId,
      title: input.title,
      description: input.description,
      clientId: input.client.uid,
      clientName: input.client.name,
      clientEmail: input.client.email,
      clientPhone: input.client.phone,
      pcbSpecs: input.pcbSpecs,
      attachments,
      stage: "Request Submitted",
      assignedStaffId: null,
      assignedStaffName: null,
      stageHistory: [
        {
          stage: "Request Submitted",
          note: "PCB work request submitted by client.",
          updatedBy: input.client.name,
          updatedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    const notif: AppNotification = {
      id: makeId("notif"),
      recipientRole: "admin",
      recipientUid: null,
      projectId,
      projectTitle: input.title,
      title: "New PCB Request Submitted",
      body: `${input.client.name} requested ${input.pcbSpecs.layers} (${input.pcbSpecs.dimensionsMm}, qty ${input.pcbSpecs.quantity}).`,
      type: "new_request",
      read: false,
      createdAt: now,
    };

    writeDemoDb((db) => ({
      ...db,
      projects: [newProject, ...db.projects],
      notifications: [notif, ...db.notifications],
    }));

    void triggerEmailNotification({
      event: "new_request",
      projectTitle: input.title,
      actorName: input.client.name,
      details: `${input.pcbSpecs.layers}, ${input.pcbSpecs.dimensionsMm}, qty ${input.pcbSpecs.quantity}`,
    });

    return projectId;
  }

  const projectRef = doc(collection(fb.db, "projects"));
  const projectData: Omit<PcbProject, "id"> = {
    title: input.title,
    description: input.description,
    clientId: input.client.uid,
    clientName: input.client.name,
    clientEmail: input.client.email,
    clientPhone: input.client.phone || "",
    pcbSpecs: input.pcbSpecs,
    attachments: [],
    stage: "Request Submitted",
    assignedStaffId: null,
    assignedStaffName: null,
    stageHistory: [
      {
        stage: "Request Submitted",
        note: "PCB work request submitted by client.",
        updatedBy: input.client.name,
        updatedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  // Create the project doc first so attachmentChunks security rules can verify projectExists()
  await setDoc(projectRef, projectData);

  if (input.attachmentFiles?.length) {
    for (const file of input.attachmentFiles) {
      attachments.push(
        await prepareAttachmentPayload(
          projectRef.id,
          file,
          now,
          input.client.uid,
          attachments
        )
      );
    }
    if (attachments.length > 0) {
      await updateDoc(projectRef, { attachments, updatedAt: Date.now() });
    }
  }
  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: "admin",
    recipientUid: null,
    projectId: projectRef.id,
    projectTitle: input.title,
    title: "New PCB Request Submitted",
    body: `${input.client.name} requested ${input.pcbSpecs.layers} (${input.pcbSpecs.dimensionsMm}, qty ${input.pcbSpecs.quantity}).`,
    type: "new_request" as NotificationType,
    read: false,
    createdAt: now,
  });

  void triggerEmailNotification({
    event: "new_request",
    projectTitle: input.title,
    actorName: input.client.name,
    details: `${input.pcbSpecs.layers}, ${input.pcbSpecs.dimensionsMm}, qty ${input.pcbSpecs.quantity}`,
  });

  return projectRef.id;
}

export async function assignStaffToProject(input: {
  project: PcbProject;
  staff: AppUser;
  adminName: string;
  note?: string;
}): Promise<void> {
  const now = Date.now();
  const nextStage: PcbStage =
    input.project.stage === "Request Submitted" ? "Assigned" : input.project.stage;
  const historyEntry = {
    stage: nextStage,
    note: input.note?.trim() || `Assigned to engineer ${input.staff.name}.`,
    updatedBy: input.adminName,
    updatedAt: now,
  };

  const fb = getFirebaseServices();
  if (!fb) {
    const staffNotif: AppNotification = {
      id: makeId("notif"),
      recipientRole: "staff",
      recipientUid: input.staff.uid,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: "New PCB Project Assigned",
      body: `${input.adminName} assigned "${input.project.title}" to you.`,
      type: "assigned",
      read: false,
      createdAt: now,
    };
    const clientNotif: AppNotification = {
      id: makeId("notif"),
      recipientRole: "client",
      recipientUid: input.project.clientId,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: "Engineer Assigned to Your PCB",
      body: `${input.staff.name} has been assigned to "${input.project.title}".`,
      type: "assigned",
      read: false,
      createdAt: now,
    };

    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? {
              ...p,
              assignedStaffId: input.staff.uid,
              assignedStaffName: input.staff.name,
              stage: nextStage,
              stageHistory: [...p.stageHistory, historyEntry],
              updatedAt: now,
            }
          : p
      ),
      notifications: [staffNotif, clientNotif, ...db.notifications],
    }));

    void triggerEmailNotification({
      event: "assigned",
      projectTitle: input.project.title,
      recipientEmail: input.project.clientEmail,
      actorName: input.staff.name,
      details: historyEntry.note,
    });
    return;
  }

  const batch = writeBatch(fb.db);
  const projRef = doc(fb.db, "projects", input.project.id);
  batch.update(projRef, {
    assignedStaffId: input.staff.uid,
    assignedStaffName: input.staff.name,
    stage: nextStage,
    stageHistory: [...input.project.stageHistory, historyEntry],
    updatedAt: now,
  });

  batch.set(doc(collection(fb.db, "notifications")), {
    recipientRole: "staff",
    recipientUid: input.staff.uid,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: "New PCB Project Assigned",
    body: `${input.adminName} assigned "${input.project.title}" to you.`,
    type: "assigned",
    read: false,
    createdAt: now,
  });

  batch.set(doc(collection(fb.db, "notifications")), {
    recipientRole: "client",
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: "Engineer Assigned to Your PCB",
    body: `${input.staff.name} has been assigned to "${input.project.title}".`,
    type: "assigned",
    read: false,
    createdAt: now,
  });

  await batch.commit();

  void dispatchPushNotification({
    recipientRole: "staff",
    recipientUid: input.staff.uid,
    projectId: input.project.id,
    title: "New PCB Project Assigned",
    body: `${input.adminName} assigned "${input.project.title}" to you.`,
    type: "assigned",
  });
  void dispatchPushNotification({
    recipientRole: "client",
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    title: "Engineer Assigned to Your PCB",
    body: `${input.staff.name} has been assigned to "${input.project.title}".`,
    type: "assigned",
  });

  void triggerEmailNotification({
    event: "assigned",
    projectTitle: input.project.title,
    recipientEmail: input.project.clientEmail,
    actorName: input.staff.name,
    details: historyEntry.note,
  });
}

export async function updateProjectStage(input: {
  project: PcbProject;
  stage: PcbStage;
  note: string;
  actor: AppUser;
}): Promise<void> {
  const now = Date.now();
  const entry = {
    stage: input.stage,
    note: input.note.trim() || `Moved project to ${input.stage}.`,
    updatedBy: input.actor.name,
    updatedAt: now,
  };

  const fb = getFirebaseServices();
  if (!fb) {
    const clientNotif: AppNotification = {
      id: makeId("notif"),
      recipientRole: "client",
      recipientUid: input.project.clientId,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: `Stage Updated: ${input.stage}`,
      body: `${input.actor.name}: ${entry.note}`,
      type: "stage_update",
      read: false,
      createdAt: now,
    };
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? {
              ...p,
              stage: input.stage,
              stageHistory: [...p.stageHistory, entry],
              updatedAt: now,
            }
          : p
      ),
      notifications: [clientNotif, ...db.notifications],
    }));
    void triggerEmailNotification({
      event: "stage_update",
      projectTitle: input.project.title,
      recipientEmail: input.project.clientEmail,
      actorName: input.actor.name,
      details: `${input.stage} — ${entry.note}`,
    });
    return;
  }

  const batch = writeBatch(fb.db);
  batch.update(doc(fb.db, "projects", input.project.id), {
    stage: input.stage,
    stageHistory: [...input.project.stageHistory, entry],
    updatedAt: now,
  });
  batch.set(doc(collection(fb.db, "notifications")), {
    recipientRole: "client",
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: `Stage Updated: ${input.stage}`,
    body: `${input.actor.name}: ${entry.note}`,
    type: "stage_update",
    read: false,
    createdAt: now,
  });
  await batch.commit();

  void dispatchPushNotification({
    recipientRole: "client",
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    title: `Stage Updated: ${input.stage}`,
    body: `${input.actor.name}: ${entry.note}`,
    type: "stage_update",
  });

  void triggerEmailNotification({
    event: "stage_update",
    projectTitle: input.project.title,
    recipientEmail: input.project.clientEmail,
    actorName: input.actor.name,
    details: `${input.stage} — ${entry.note}`,
  });
}

export async function uploadProjectImage(input: {
  project: PcbProject;
  file: File;
  caption: string;
  stage: PcbStage;
  uploader: AppUser;
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();

  if (!fb) {
    const dataUrl = await fileToDataUrl(input.file);
    const img: ProjectImage = {
      id: makeId("img"),
      projectId: input.project.id,
      url: dataUrl,
      caption: input.caption.trim() || input.file.name,
      stage: input.stage,
      uploadedByUid: input.uploader.uid,
      uploadedByName: input.uploader.name,
      createdAt: now,
    };
    const clientNotif: AppNotification = {
      id: makeId("notif"),
      recipientRole: "client",
      recipientUid: input.project.clientId,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: "New PCB Progress Image",
      body: `${input.uploader.name} uploaded "${img.caption}" (${input.stage}).`,
      type: "new_image",
      read: false,
      createdAt: now,
    };

    writeDemoDb((db) => ({
      ...db,
      images: [img, ...db.images],
      projects: db.projects.map((p) =>
        p.id === input.project.id ? { ...p, updatedAt: now } : p
      ),
      notifications: [clientNotif, ...db.notifications],
    }));
    return;
  }

  let url: string | null = null;
  if (useFirebaseStorage) {
    try {
      const storageRef = ref(
        fb.storage,
        `projects/${input.project.id}/images/${now}-${input.file.name}`
      );
      await uploadBytes(storageRef, input.file);
      url = await getDownloadURL(storageRef);
    } catch {
      url = null;
    }
  }
  if (!url) {
    url = await compressImageToDataUrl(input.file);
  }

  const imgData: Omit<ProjectImage, "id"> = {
    projectId: input.project.id,
    url,
    caption: input.caption.trim() || input.file.name,
    stage: input.stage,
    uploadedByUid: input.uploader.uid,
    uploadedByName: input.uploader.name,
    createdAt: now,
  };

  await addDoc(collection(fb.db, "projects", input.project.id, "images"), imgData);
  await updateDoc(doc(fb.db, "projects", input.project.id), { updatedAt: now });
  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: "client",
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: "New PCB Progress Image",
    body: `${input.uploader.name} uploaded "${imgData.caption}" (${input.stage}).`,
    type: "new_image",
    read: false,
    createdAt: now,
  });

  void dispatchPushNotification({
    recipientRole: "client",
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    title: "New PCB Progress Image",
    body: `${input.uploader.name} uploaded "${imgData.caption}" (${input.stage}).`,
    type: "new_image",
  });
}

export async function sendProjectMessage(input: {
  project: PcbProject;
  sender: AppUser;
  text: string;
  channel?: ChatChannel;
  imageFile?: File | null;
  replyTo?: ReplyPreview | null;
}): Promise<void> {
  const text = input.text.trim();
  if (!text && !input.imageFile) return;
  const now = Date.now();
  const channel: ChatChannel = input.channel || "group";
  const fb = getFirebaseServices();

  let imageUrl: string | undefined;
  if (input.imageFile) {
    if (fb && useFirebaseStorage) {
      try {
        const storageRef = ref(
          fb.storage,
          `projects/${input.project.id}/chat/${now}-${input.imageFile.name}`
        );
        await uploadBytes(storageRef, input.imageFile);
        imageUrl = await getDownloadURL(storageRef);
      } catch {
        imageUrl = undefined;
      }
    }
    if (!imageUrl) {
      imageUrl = await compressImageToDataUrl(input.imageFile);
    }
  }

  const previewBody = text || "📷 Shared an image";
  const targets: Array<{ role: UserRole; uid: string | null }> = [];
  if (channel === "staff_client") {
    if (input.sender.role === "client" && input.project.assignedStaffId) {
      targets.push({ role: "staff", uid: input.project.assignedStaffId });
    } else if (input.sender.role === "staff") {
      targets.push({ role: "client", uid: input.project.clientId });
    }
  } else if (channel === "client_admin") {
    if (input.sender.role === "client") {
      targets.push({ role: "admin", uid: null });
    } else if (input.sender.role === "admin") {
      targets.push({ role: "client", uid: input.project.clientId });
    }
  } else if (channel === "staff_admin") {
    if (input.sender.role === "staff") {
      targets.push({ role: "admin", uid: null });
    } else if (input.sender.role === "admin" && input.project.assignedStaffId) {
      targets.push({ role: "staff", uid: input.project.assignedStaffId });
    }
  } else {
    if (input.sender.role !== "client") {
      targets.push({ role: "client", uid: input.project.clientId });
    }
    if (input.sender.role !== "staff" && input.project.assignedStaffId) {
      targets.push({ role: "staff", uid: input.project.assignedStaffId });
    }
    if (input.sender.role !== "admin") {
      targets.push({ role: "admin", uid: null });
    }
  }

  if (!fb) {
    const msg: ProjectMessage = {
      id: makeId("msg"),
      projectId: input.project.id,
      senderUid: input.sender.uid,
      senderName: input.sender.name,
      senderRole: input.sender.role,
      channel,
      text,
      ...(imageUrl ? { imageUrl } : {}),
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      createdAt: now,
    };

    const notifs: AppNotification[] = targets.map((t) => ({
      id: makeId("notif"),
      recipientRole: t.role,
      recipientUid: t.uid,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: `Message from ${input.sender.name}`,
      body: previewBody.slice(0, 110),
      type: "new_message",
      read: false,
      createdAt: now,
    }));

    writeDemoDb((db) => ({
      ...db,
      messages: [...db.messages, msg],
      notifications: [...notifs, ...db.notifications],
    }));
    return;
  }

  await addDoc(collection(fb.db, "projects", input.project.id, "messages"), {
    projectId: input.project.id,
    senderUid: input.sender.uid,
    senderName: input.sender.name,
    senderRole: input.sender.role,
    channel,
    text,
    ...(imageUrl ? { imageUrl } : {}),
    ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    createdAt: now,
    serverTs: serverTimestamp(),
  });

  for (const t of targets) {
    await addDoc(collection(fb.db, "notifications"), {
      recipientRole: t.role,
      recipientUid: t.uid,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: `Message from ${input.sender.name}`,
      body: previewBody.slice(0, 110),
      type: "new_message" as NotificationType,
      read: false,
      createdAt: now,
    });
    void dispatchPushNotification({
      recipientRole: t.role,
      recipientUid: t.uid,
      projectId: input.project.id,
      title: `Message from ${input.sender.name}`,
      body: previewBody.slice(0, 110),
      type: "new_message",
    });
  }
}

export async function updateImageAnnotations(input: {
  projectId: string;
  imageId: string;
  annotations: ImageAnnotation[];
}): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      images: db.images.map((img) =>
        img.id === input.imageId
          ? { ...img, annotations: input.annotations }
          : img
      ),
    }));
    return;
  }

  await updateDoc(
    doc(fb.db, "projects", input.projectId, "images", input.imageId),
    { annotations: input.annotations }
  );
}

export async function updateProjectQuote(input: {
  project: PcbProject;
  quotedAmount: number;
  currency: string;
  estimatedDays: number;
  adminName: string;
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  const note = `Quote set: ${input.currency} ${input.quotedAmount.toLocaleString()} • ETA ${input.estimatedDays} day(s)`;
  const nextHistory = [
    ...input.project.stageHistory,
    {
      stage: input.project.stage,
      note,
      updatedBy: input.adminName,
      updatedAt: now,
    },
  ];

  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? {
              ...p,
              quotedAmount: input.quotedAmount,
              currency: input.currency,
              estimatedDays: input.estimatedDays,
              stageHistory: nextHistory,
              updatedAt: now,
            }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.project.id), {
    quotedAmount: input.quotedAmount,
    currency: input.currency,
    estimatedDays: input.estimatedDays,
    stageHistory: nextHistory,
    updatedAt: now,
  });
}

export async function deleteProjectImage(input: {
  projectId: string;
  imageId: string;
}): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      images: db.images.filter((i) => i.id !== input.imageId),
    }));
    return;
  }

  await deleteDoc(doc(fb.db, "projects", input.projectId, "images", input.imageId));
}

export function addDemoStaffMember(input: {
  name: string;
  email: string;
  specialty: string;
}): AppUser {
  const newStaff: AppUser = {
    uid: makeId("demo-staff"),
    name: input.name.trim(),
    email: input.email.trim(),
    role: "staff",
    specialty: input.specialty.trim() || "PCB Design & Assembly",
    mustChangePassword: true,
    avatarColor: "#0284c7",
    createdAt: Date.now(),
  };
  writeDemoDb((db) => ({
    ...db,
    users: [...db.users, newStaff],
  }));
  return newStaff;
}

export async function createUserAccountByAdmin(input: {
  name: string;
  email: string;
  role: "client" | "staff";
  specialty?: string;
  phone?: string;
  tempPassword: string;
  sendSetupEmail: boolean;
}): Promise<{
  uid: string;
  email: string;
  role: "client" | "staff";
  tempPassword: string;
  setupEmailSent: boolean;
}> {
  const cleanName = input.name.trim();
  const { authEmail, username, isRealEmail } = resolveAuthIdentifier(input.email);
  const cleanSpecialty =
    input.role === "staff"
      ? input.specialty?.trim() || "PCB Design & Assembly"
      : undefined;

  const fb = getFirebaseServices();
  if (!fb) {
    const uid = `demo-${input.role}-${Date.now().toString(36)}`;
    const newUser: AppUser = {
      uid,
      name: cleanName,
      email: authEmail,
      ...(username ? { username } : {}),
      role: input.role,
      ...(cleanSpecialty ? { specialty: cleanSpecialty } : {}),
      ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
      avatarColor: input.role === "staff" ? "#2563eb" : "#059669",
      createdAt: Date.now(),
    };
    writeDemoDb((db) => ({
      ...db,
      users: [...db.users, newUser],
    }));
    return {
      uid,
      email: username || authEmail,
      role: input.role,
      tempPassword: input.tempPassword,
      setupEmailSent: false,
    };
  }

  // Secondary Firebase app lets Admin create a new Auth account without signing out
  const secondaryApp = initializeApp(
    getFirebaseConfigObject(),
    `user-creator-${Date.now()}`
  );
  const secondaryAuth = getAuth(secondaryApp);
  let setupEmailSent = false;

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      authEmail,
      input.tempPassword
    );
    await updateProfile(cred.user, { displayName: cleanName });

    if (input.sendSetupEmail && isRealEmail) {
      try {
        await sendPasswordResetEmail(secondaryAuth, authEmail);
        setupEmailSent = true;
      } catch {
        setupEmailSent = false;
      }
    }

    const profile: AppUser = {
      uid: cred.user.uid,
      name: cleanName,
      email: authEmail,
      ...(username ? { username } : {}),
      role: input.role,
      ...(cleanSpecialty ? { specialty: cleanSpecialty } : {}),
      ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
      mustChangePassword: true,
      avatarColor: input.role === "staff" ? "#2563eb" : "#059669",
      createdAt: Date.now(),
    };

    await setDoc(doc(fb.db, "users", cred.user.uid), profile);

    await firebaseSignOut(secondaryAuth);
    return {
      uid: cred.user.uid,
      email: username || authEmail,
      role: input.role,
      tempPassword: input.tempPassword,
      setupEmailSent,
    };
  } finally {
    await deleteApp(secondaryApp);
  }
}

export async function createStaffAccountByAdmin(input: {
  name: string;
  email: string;
  specialty: string;
  tempPassword: string;
  sendSetupEmail: boolean;
}) {
  return createUserAccountByAdmin({ ...input, role: "staff" });
}

export async function createProjectByAdmin(input: {
  client: AppUser;
  staff?: AppUser | null;
  adminName: string;
  title: string;
  description: string;
  pcbSpecs: PcbSpecs;
  customFields?: ProjectCustomField[];
  customStages?: string[];
}): Promise<string> {
  const now = Date.now();
  const stagesList =
    input.customStages && input.customStages.length > 0
      ? input.customStages
      : [...PCB_STAGES];
  const initialStage =
    input.staff && stagesList.length > 1 && stagesList[0] === "Request Submitted"
      ? stagesList[1]
      : stagesList[0];

  const history: StageHistoryEntry[] = [
    {
      stage: initialStage,
      note: input.staff
        ? `Project created by ${input.adminName} and assigned to ${input.staff.name}.`
        : `Project created by ${input.adminName}.`,
      updatedBy: input.adminName,
      updatedAt: now,
    },
  ];

  const safeCustomFields = (input.customFields || [])
    .map((f) => ({
      label: f.label.trim().slice(0, 80),
      value: f.value.trim().slice(0, 500),
    }))
    .filter((f) => f.label.length > 0)
    .slice(0, 20);

  const fb = getFirebaseServices();
  if (!fb) {
    const id = makeId("pcb");
    const created: PcbProject = {
      id,
      title: input.title.trim(),
      description: input.description.trim(),
      clientId: input.client.uid,
      clientName: input.client.name,
      clientEmail: input.client.email,
      ...(input.client.phone ? { clientPhone: input.client.phone } : {}),
      pcbSpecs: input.pcbSpecs,
      ...(safeCustomFields.length > 0 ? { customFields: safeCustomFields } : {}),
      attachments: [],
      stage: initialStage,
      customStages: stagesList,
      assignedStaffId: input.staff?.uid || null,
      assignedStaffName: input.staff?.name || null,
      stageHistory: history,
      createdAt: now,
      updatedAt: now,
    };
    writeDemoDb((db) => ({
      ...db,
      projects: [created, ...db.projects],
    }));
    return id;
  }

  const ref = doc(collection(fb.db, "projects"));
  const safeTitle = input.title.trim().slice(0, 150) || "Untitled Project";
  const safeDescription =
    input.description.trim().slice(0, 5000) ||
    "Project scope and specifications.";
  const safeSpecs: PcbSpecs = {
    ...input.pcbSpecs,
    layers: input.pcbSpecs.layers.trim().slice(0, 40) || "4 Layers",
    dimensionsMm: input.pcbSpecs.dimensionsMm.trim().slice(0, 60) || "100x80",
  };
  const projectData: Omit<PcbProject, "id"> = {
    title: safeTitle,
    description: safeDescription,
    clientId: input.client.uid,
    clientName: input.client.name,
    clientEmail: input.client.email,
    ...(input.client.phone ? { clientPhone: input.client.phone } : {}),
    pcbSpecs: safeSpecs,
    ...(safeCustomFields.length > 0 ? { customFields: safeCustomFields } : {}),
    attachments: [],
    stage: initialStage,
    customStages: stagesList,
    assignedStaffId: input.staff?.uid || null,
    assignedStaffName: input.staff?.name || null,
    stageHistory: history,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(ref, projectData);

  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: "client" as UserRole,
    recipientUid: input.client.uid,
    projectId: ref.id,
    projectTitle: projectData.title,
    title: `New Project Created: ${projectData.title}`,
    body: input.staff
      ? `${input.adminName} created "${projectData.title}" and assigned ${input.staff.name}.`
      : `${input.adminName} created "${projectData.title}" for your account.`,
    type: "assigned" as NotificationType,
    read: false,
    createdAt: now,
  });

  if (input.staff) {
    await addDoc(collection(fb.db, "notifications"), {
      recipientRole: "staff" as UserRole,
      recipientUid: input.staff.uid,
      projectId: ref.id,
      projectTitle: projectData.title,
      title: `Project Assigned: ${projectData.title}`,
      body: `${input.adminName} assigned "${projectData.title}" to you.`,
      type: "assigned" as NotificationType,
      read: false,
      createdAt: now,
    });
  }

  return ref.id;
}

export async function updateProjectStagesList(input: {
  project: PcbProject;
  stages: string[];
}): Promise<void> {
  const cleaned = input.stages.map((s) => s.trim()).filter(Boolean);
  if (cleaned.length === 0) return;
  const now = Date.now();
  const nextStage = cleaned.includes(input.project.stage)
    ? input.project.stage
    : cleaned[0];

  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? { ...p, customStages: cleaned, stage: nextStage, updatedAt: now }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.project.id), {
    customStages: cleaned,
    stage: nextStage,
    updatedAt: now,
  });
}

export async function sendStaffPasswordSetupEmail(email: string): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    throw new Error("Password setup email links require live Firebase Auth.");
  }
  await sendPasswordResetEmail(fb.auth, email.trim());
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      notifications: db.notifications.map((n) =>
        n.id === notifId ? { ...n, read: true } : n
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "notifications", notifId), { read: true });
}

export async function markAllNotificationsRead(
  notifications: AppNotification[]
): Promise<void> {
  const unread = notifications.filter((n) => !n.read);
  if (unread.length === 0) return;

  const fb = getFirebaseServices();
  if (!fb) {
    const unreadIds = new Set(unread.map((n) => n.id));
    writeDemoDb((db) => ({
      ...db,
      notifications: db.notifications.map((n) =>
        unreadIds.has(n.id) ? { ...n, read: true } : n
      ),
    }));
    return;
  }

  const batch = writeBatch(fb.db);
  for (const item of unread) {
    batch.update(doc(fb.db, "notifications", item.id), { read: true });
  }
  await batch.commit();
}

export async function markProjectNotificationsRead(
  notifications: AppNotification[],
  projectId: string,
  type?: NotificationType
): Promise<void> {
  const matching = notifications.filter(
    (n) => !n.read && n.projectId === projectId && (!type || n.type === type)
  );
  if (matching.length === 0) return;
  await markAllNotificationsRead(matching);
}

export async function updateUserRole(input: {
  uid: string;
  role: UserRole;
  specialty?: string;
}): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      users: db.users.map((u) =>
        u.uid === input.uid
          ? { ...u, role: input.role, specialty: input.specialty ?? u.specialty }
          : u
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "users", input.uid), {
    role: input.role,
    ...(input.specialty !== undefined ? { specialty: input.specialty } : {}),
  });
}

export function subscribeProjectMeetings(
  projectId: string | null,
  cb: (meetings: ProjectMeeting[]) => void
): Unsubscribe {
  if (!projectId) {
    cb([]);
    return () => {};
  }

  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = (readDemoDb().meetings || []).filter(
        (m) => m.projectId === projectId
      );
      cb([...list].sort((a, b) => a.scheduledFor - b.scheduledFor));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(fb.db, "projects", projectId, "meetings"),
    orderBy("scheduledFor", "asc")
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ ...(d.data() as ProjectMeeting), id: d.id })));
    },
    (err) => logSnapshotError("meetings", err)
  );
}

export async function scheduleProjectMeeting(input: {
  project: PcbProject;
  creator: AppUser;
  title: string;
  meetingType: CallType;
  scheduledFor: number;
  durationMinutes: number;
  agenda: string;
}): Promise<string> {
  const now = Date.now();
  const fb = getFirebaseServices();

  const recipientUid =
    input.creator.role === "client"
      ? input.project.assignedStaffId
      : input.project.clientId;
  const recipientRole: UserRole =
    input.creator.role === "client" ? "staff" : "client";

  if (!fb) {
    const id = makeId("meet");
    const meeting: ProjectMeeting = {
      id,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: input.title,
      meetingType: input.meetingType,
      scheduledFor: input.scheduledFor,
      durationMinutes: input.durationMinutes,
      agenda: input.agenda,
      status: "scheduled",
      createdByUid: input.creator.uid,
      createdByName: input.creator.name,
      createdByRole: input.creator.role,
      createdAt: now,
    };

    const notif: AppNotification | null = recipientUid
      ? {
          id: makeId("notif"),
          recipientRole,
          recipientUid,
          projectId: input.project.id,
          projectTitle: input.project.title,
          title: `Meeting Scheduled: ${input.title}`,
          body: `${input.creator.name} scheduled a ${
            input.meetingType === "video" ? "video" : "voice"
          } call for ${new Date(input.scheduledFor).toLocaleString()}.`,
          type: "new_meeting",
          read: false,
          createdAt: now,
        }
      : null;

    writeDemoDb((db) => ({
      ...db,
      meetings: [...(db.meetings || []), meeting],
      notifications: notif ? [notif, ...db.notifications] : db.notifications,
    }));

    void triggerEmailNotification({
      event: "new_meeting",
      projectTitle: input.project.title,
      recipientEmail:
        input.creator.role === "client" ? undefined : input.project.clientEmail,
      actorName: input.creator.name,
      details: `${input.title} on ${new Date(input.scheduledFor).toLocaleString()} (${input.durationMinutes} min)`,
    });
    return id;
  }

  const meetingRef = await addDoc(
    collection(fb.db, "projects", input.project.id, "meetings"),
    {
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: input.title,
      meetingType: input.meetingType,
      scheduledFor: input.scheduledFor,
      durationMinutes: input.durationMinutes,
      agenda: input.agenda,
      status: "scheduled" as MeetingStatus,
      createdByUid: input.creator.uid,
      createdByName: input.creator.name,
      createdByRole: input.creator.role,
      createdAt: now,
    }
  );

  if (recipientUid) {
    await addDoc(collection(fb.db, "notifications"), {
      recipientRole,
      recipientUid,
      projectId: input.project.id,
      projectTitle: input.project.title,
      title: `Meeting Scheduled: ${input.title}`,
      body: `${input.creator.name} scheduled a ${
        input.meetingType === "video" ? "video" : "voice"
      } call for ${new Date(input.scheduledFor).toLocaleString()}.`,
      type: "new_meeting" as NotificationType,
      read: false,
      createdAt: now,
    });
  }

  void triggerEmailNotification({
    event: "new_meeting",
    projectTitle: input.project.title,
    recipientEmail:
      input.creator.role === "client" ? undefined : input.project.clientEmail,
    actorName: input.creator.name,
    details: `${input.title} on ${new Date(input.scheduledFor).toLocaleString()} (${input.durationMinutes} min)`,
  });

  return meetingRef.id;
}

export async function updateMeetingStatus(input: {
  projectId: string;
  meetingId: string;
  status: MeetingStatus;
}): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      meetings: (db.meetings || []).map((m) =>
        m.id === input.meetingId ? { ...m, status: input.status } : m
      ),
    }));
    return;
  }

  await updateDoc(
    doc(fb.db, "projects", input.projectId, "meetings", input.meetingId),
    { status: input.status }
  );
}

export async function updateUserAvailability(
  uid: string,
  availability: UserAvailability
): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      users: db.users.map((u) =>
        u.uid === uid ? { ...u, availability } : u
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "users", uid), {
    availability,
    updatedAt: Date.now(),
  });
}

export const DEFAULT_DFM_CHECKLIST: DfmChecklistItem[] = [
  { id: "dfm-trace", label: "Trace width & spacing (DRC) verified", checked: false },
  { id: "dfm-drill", label: "Drill sizes & annular ring clearance checked", checked: false },
  { id: "dfm-mask", label: "Solder mask & silkscreen legibility reviewed", checked: false },
  { id: "dfm-bom", label: "BOM & component footprints matched", checked: false },
  { id: "dfm-gerber", label: "Gerber X2 & Pick-and-Place files validated", checked: false },
];

export async function updateQuoteStatus(input: {
  project: PcbProject;
  quoteStatus: QuoteStatus;
  quoteNote?: string;
  actorName: string;
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? {
              ...p,
              quoteStatus: input.quoteStatus,
              quoteNote: input.quoteNote ?? p.quoteNote,
              updatedAt: now,
            }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.project.id), {
    quoteStatus: input.quoteStatus,
    ...(input.quoteNote !== undefined ? { quoteNote: input.quoteNote } : {}),
    updatedAt: now,
  });

  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: "admin" as UserRole,
    recipientUid: null,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title:
      input.quoteStatus === "accepted"
        ? `Quote Accepted: ${input.project.title}`
        : `Quote Revision Requested: ${input.project.title}`,
    body: `${input.actorName} marked the quote as ${input.quoteStatus.replace("_", " ")}.`,
    type: "stage_update" as NotificationType,
    read: false,
    createdAt: now,
  });
}

export async function toggleDfmAndShipping(input: {
  projectId: string;
  show: boolean;
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.projectId
          ? { ...p, showDfmAndShipping: input.show, updatedAt: now }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.projectId), {
    showDfmAndShipping: input.show,
    updatedAt: now,
  });
}

export async function toggleProjectPriority(input: {
  projectId: string;
  isPriority: boolean;
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.projectId
          ? { ...p, isPriority: input.isPriority, updatedAt: now }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.projectId), {
    isPriority: input.isPriority,
    updatedAt: now,
  });
}

export async function updateDfmChecklist(input: {
  projectId: string;
  checklist: DfmChecklistItem[];
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.projectId
          ? { ...p, dfmChecklist: input.checklist, updatedAt: now }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.projectId), {
    dfmChecklist: input.checklist,
    updatedAt: now,
  });
}

export async function updateShippingInfo(input: {
  project: PcbProject;
  shippingInfo: ShippingInfo;
}): Promise<void> {
  const now = Date.now();
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.map((p) =>
        p.id === input.project.id
          ? { ...p, shippingInfo: input.shippingInfo, updatedAt: now }
          : p
      ),
    }));
    return;
  }

  await updateDoc(doc(fb.db, "projects", input.project.id), {
    shippingInfo: input.shippingInfo,
    updatedAt: now,
  });

  await addDoc(collection(fb.db, "notifications"), {
    recipientRole: "client" as UserRole,
    recipientUid: input.project.clientId,
    projectId: input.project.id,
    projectTitle: input.project.title,
    title: `Shipment Updated: ${input.project.title}`,
    body: `${input.shippingInfo.courier} (${input.shippingInfo.trackingNumber}) — ${input.shippingInfo.status}.`,
    type: "stage_update" as NotificationType,
    read: false,
    createdAt: now,
  });
}

export async function deleteUserAccountByAdmin(uid: string): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      users: db.users.filter((u) => u.uid !== uid),
    }));
    return;
  }

  await deleteDoc(doc(fb.db, "users", uid));
}

export async function deleteProjectByAdmin(projectId: string): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      projects: db.projects.filter((p) => p.id !== projectId),
    }));
    return;
  }

  await deleteDoc(doc(fb.db, "projects", projectId));
}

export function isLiveFirebaseMode(): boolean {
  return isFirebaseConfigured();
}

export function subscribeStandupMessages(
  cb: (messages: StandupMessage[]) => void
): Unsubscribe {
  const fb = getFirebaseServices();
  if (!fb) {
    const emit = () => {
      const list = readDemoDb().standupMessages || [];
      cb([...list].sort((a, b) => a.createdAt - b.createdAt));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(fb.db, "standupMessages"),
    orderBy("createdAt", "asc")
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(
        snap.docs.map((d) => ({ ...(d.data() as StandupMessage), id: d.id }))
      );
    },
    (err) => logSnapshotError("standup messages listener", err)
  );
}

export async function sendStandupMessage(input: {
  sender: AppUser;
  category: StandupCategory;
  projectTitle?: string;
  text: string;
}): Promise<void> {
  if (input.sender.role !== "staff" && input.sender.role !== "admin") {
    throw new Error("Only staff and admin members can post standup updates.");
  }
  const text = input.text.trim();
  if (!text) return;
  const now = Date.now();
  const projectTitle = input.projectTitle?.trim() || undefined;
  const fb = getFirebaseServices();

  if (!fb) {
    const msg: StandupMessage = {
      id: makeId("standup"),
      senderUid: input.sender.uid,
      senderName: input.sender.name,
      senderRole: input.sender.role,
      category: input.category,
      ...(projectTitle ? { projectTitle } : {}),
      text,
      createdAt: now,
    };
    writeDemoDb((db) => ({
      ...db,
      standupMessages: [...(db.standupMessages || []), msg],
    }));
    return;
  }

  await addDoc(collection(fb.db, "standupMessages"), {
    senderUid: input.sender.uid,
    senderName: input.sender.name,
    senderRole: input.sender.role,
    category: input.category,
    ...(projectTitle ? { projectTitle: projectTitle.slice(0, 150) } : {}),
    text: text.slice(0, 2000),
    createdAt: now,
  });

  if (input.sender.role === "staff") {
    void dispatchPushNotification({
      recipientRole: "admin",
      title: `Standup Update — ${input.sender.name}`,
      body: projectTitle ? `[${projectTitle}] ${text.slice(0, 100)}` : text.slice(0, 120),
      type: "standup",
    });
  }
}

export async function deleteStandupMessage(messageId: string): Promise<void> {
  const fb = getFirebaseServices();
  if (!fb) {
    writeDemoDb((db) => ({
      ...db,
      standupMessages: (db.standupMessages || []).filter((m) => m.id !== messageId),
    }));
    return;
  }

  await deleteDoc(doc(fb.db, "standupMessages", messageId));
}

