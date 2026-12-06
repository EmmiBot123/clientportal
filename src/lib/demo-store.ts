import type {
  AppNotification,
  AppUser,
  CallSession,
  GroupCallRoom,
  GroupCallSignal,
  IceCandidatePayload,
  InCallChatMessage,
  PcbProject,
  PcbStage,
  ProjectImage,
  ProjectMeeting,
  ProjectMessage,
  StandupMessage,
  UserRole,
} from "@/types/pcb";

interface DemoDatabase {
  users: AppUser[];
  projects: PcbProject[];
  images: ProjectImage[];
  messages: ProjectMessage[];
  meetings: ProjectMeeting[];
  notifications: AppNotification[];
  calls: CallSession[];
  candidates: Record<string, { caller: IceCandidatePayload[]; callee: IceCandidatePayload[] }>;
  groupCalls: GroupCallRoom[];
  groupSignals: Record<string, GroupCallSignal[]>;
  callChat: Record<string, InCallChatMessage[]>;
  standupMessages: StandupMessage[];
}

const STORAGE_KEY = "aronlabz_pcb_demo_db_v1";
const CURRENT_USER_KEY = "aronlabz_pcb_demo_user_uid";
const CHANNEL_NAME = "aronlabz-pcb-realtime-sync";

const INITIAL_NOW = 1795590000000;

function createSeedDatabase(): DemoDatabase {
  const users: AppUser[] = [
    {
      uid: "demo-client-1",
      name: "Aarav Mehta",
      email: "aarav@robotics-client.io",
      role: "client",
      phone: "+91 98201 44120",
      avatarColor: "#0f766e",
      createdAt: INITIAL_NOW - 86400000 * 5,
    },
    {
      uid: "demo-staff-1",
      name: "Rohan Verma",
      email: "rohan@aronlabz.com",
      role: "staff",
      specialty: "High-Speed 6-Layer PCB & KiCad Layout",
      avatarColor: "#2563eb",
      createdAt: INITIAL_NOW - 86400000 * 20,
    },
    {
      uid: "demo-staff-2",
      name: "Sneha Nair",
      email: "sneha@aronlabz.com",
      role: "staff",
      specialty: "RF, Power Electronics & SMT QC",
      avatarColor: "#7c3aed",
      createdAt: INITIAL_NOW - 86400000 * 18,
    },
    {
      uid: "demo-admin-1",
      name: "Abhay (Aronlabz Admin)",
      email: "admin@aronlabz.com",
      role: "admin",
      specialty: "Operations & Engineering Lead",
      avatarColor: "#d97706",
      createdAt: INITIAL_NOW - 86400000 * 30,
    },
  ];

  const projects: PcbProject[] = [
    {
      id: "proj-aron-101",
      title: "BLDC Motor Controller v2.4 (4-Layer)",
      description:
        "48V 30A FOC brushless motor driver with CAN-FD transceiver, STM32G474 MCU, isolated gate drivers, and current shunt sensing.",
      clientId: "demo-client-1",
      clientName: "Aarav Mehta",
      clientEmail: "aarav@robotics-client.io",
      clientPhone: "+91 98201 44120",
      pcbSpecs: {
        layers: "4 Layers (2oz Copper)",
        dimensionsMm: "95 × 68 mm",
        thicknessMm: "1.6 mm",
        surfaceFinish: "ENIG (Gold)",
        solderMask: "Matte Black",
        quantity: 25,
        urgency: "Express",
      },
      attachments: [
        { name: "BLDC_v24_BOM_RevB.csv", url: "#" },
        { name: "Schematic_Notes.pdf", url: "#" },
      ],
      stage: "Schematic & PCB Layout",
      assignedStaffId: "demo-staff-1",
      assignedStaffName: "Rohan Verma",
      stageHistory: [
        {
          stage: "Request Submitted",
          note: "Client submitted PCB specifications and BOM.",
          updatedBy: "Aarav Mehta",
          updatedAt: INITIAL_NOW - 3600000 * 18,
        },
        {
          stage: "Assigned",
          note: "Assigned to Rohan Verma for high-current 4-layer routing.",
          updatedBy: "Abhay (Aronlabz Admin)",
          updatedAt: INITIAL_NOW - 3600000 * 14,
        },
        {
          stage: "Schematic & PCB Layout",
          note: "Power stage polygon pours and Kelvin current-sense traces routed. Uploaded 3D layout render.",
          updatedBy: "Rohan Verma",
          updatedAt: INITIAL_NOW - 3600000 * 2,
        },
      ],
      createdAt: INITIAL_NOW - 3600000 * 18,
      updatedAt: INITIAL_NOW - 3600000 * 2,
    },
    {
      id: "proj-aron-102",
      title: "ESP32-S3 LoRaWAN Environmental Sensor Node",
      description:
        "Ultra-low-power solar-harvesting IoT sensor board with SX1262 LoRa module, BME688 air quality sensor, and USB-C charging.",
      clientId: "demo-client-1",
      clientName: "Aarav Mehta",
      clientEmail: "aarav@robotics-client.io",
      pcbSpecs: {
        layers: "2 Layers",
        dimensionsMm: "52 × 38 mm",
        thicknessMm: "1.6 mm",
        surfaceFinish: "Lead-Free HASL",
        solderMask: "Aron Emerald Green",
        quantity: 10,
        urgency: "Standard",
      },
      attachments: [],
      stage: "Request Submitted",
      assignedStaffId: null,
      assignedStaffName: null,
      stageHistory: [
        {
          stage: "Request Submitted",
          note: "Awaiting Admin review and engineer assignment.",
          updatedBy: "Aarav Mehta",
          updatedAt: INITIAL_NOW - 1800000,
        },
      ],
      createdAt: INITIAL_NOW - 1800000,
      updatedAt: INITIAL_NOW - 1800000,
    },
  ];

  const images: ProjectImage[] = [
    {
      id: "img-seed-1",
      projectId: "proj-aron-101",
      url: "/demo/pcb-layout-preview.svg",
      caption: "4-Layer Copper Routing & Differential CAN-FD Pair Check",
      stage: "Schematic & PCB Layout",
      uploadedByUid: "demo-staff-1",
      uploadedByName: "Rohan Verma",
      createdAt: INITIAL_NOW - 3600000 * 3,
    },
    {
      id: "img-seed-2",
      projectId: "proj-aron-101",
      url: "/demo/pcb-thermal-check.svg",
      caption: "MOSFET Bridge Thermal Via Array & Gate Driver Placement",
      stage: "Schematic & PCB Layout",
      uploadedByUid: "demo-staff-1",
      uploadedByName: "Rohan Verma",
      createdAt: INITIAL_NOW - 3600000 * 2,
    },
  ];

  const messages: ProjectMessage[] = [
    {
      id: "msg-seed-1",
      projectId: "proj-aron-101",
      senderUid: "demo-staff-1",
      senderName: "Rohan Verma",
      senderRole: "staff",
      text: "Hi Aarav! I have routed the 48V MOSFET bridge with 2oz copper pours and uploaded two layout previews. Let me know if you want a quick screen-share call to review the connector placement.",
      createdAt: INITIAL_NOW - 3600000 * 2,
    },
    {
      id: "msg-seed-2",
      projectId: "proj-aron-101",
      senderUid: "demo-client-1",
      senderName: "Aarav Mehta",
      senderRole: "client",
      text: "Looks super clean! Can we hop on a quick video call so you can show me the CAN termination jumper on screen?",
      createdAt: INITIAL_NOW - 3600000,
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: "notif-seed-admin-1",
      recipientRole: "admin",
      recipientUid: null,
      projectId: "proj-aron-102",
      projectTitle: "ESP32-S3 LoRaWAN Environmental Sensor Node",
      title: "New PCB Request Submitted",
      body: "Aarav Mehta submitted a 2-Layer PCB request (52 × 38 mm, qty 10).",
      type: "new_request",
      read: false,
      createdAt: INITIAL_NOW - 1800000,
    },
    {
      id: "notif-seed-client-1",
      recipientRole: "client",
      recipientUid: "demo-client-1",
      projectId: "proj-aron-101",
      projectTitle: "BLDC Motor Controller v2.4 (4-Layer)",
      title: "New PCB Progress Images Uploaded",
      body: "Rohan Verma uploaded 2 layout previews in Schematic & PCB Layout.",
      type: "new_image",
      read: false,
      createdAt: INITIAL_NOW - 3600000 * 2,
    },
    {
      id: "notif-seed-staff-1",
      recipientRole: "staff",
      recipientUid: "demo-staff-1",
      projectId: "proj-aron-101",
      projectTitle: "BLDC Motor Controller v2.4 (4-Layer)",
      title: "Project Assigned to You",
      body: "Admin assigned BLDC Motor Controller v2.4 (4-Layer) to you.",
      type: "assigned",
      read: true,
      createdAt: INITIAL_NOW - 3600000 * 14,
    },
  ];

  return {
    users,
    projects,
    images,
    messages,
    meetings: [],
    notifications,
    calls: [],
    candidates: {},
    groupCalls: [],
    groupSignals: {},
    callChat: {},
    standupMessages: [],
  };
}

const listeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.addEventListener("message", () => {
      listeners.forEach((cb) => cb());
    });
  }
  return channel;
}

export function readDemoDb(): DemoDatabase {
  if (typeof window === "undefined") {
    return createSeedDatabase();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<DemoDatabase>;
    return {
      ...createSeedDatabase(),
      ...parsed,
      groupCalls: parsed.groupCalls ?? [],
      groupSignals: parsed.groupSignals ?? {},
      callChat: parsed.callChat ?? {},
    };
  } catch {
    return createSeedDatabase();
  }
}

export function writeDemoDb(updater: (db: DemoDatabase) => DemoDatabase): DemoDatabase {
  const current = readDemoDb();
  const next = updater(current);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    getChannel()?.postMessage({ type: "db-updated", ts: Date.now() });
  }
  listeners.forEach((cb) => cb());
  return next;
}

export function subscribeDemoDb(callback: () => void): () => void {
  listeners.add(callback);
  getChannel();
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function getDemoCurrentUid(): string {
  if (typeof window === "undefined") return "demo-client-1";
  try {
    return window.localStorage.getItem(CURRENT_USER_KEY) || "demo-client-1";
  } catch {
    return "demo-client-1";
  }
}

export function setDemoCurrentUid(uid: string): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CURRENT_USER_KEY, uid);
    } catch {
      // Ignore storage quota / private mode restrictions
    }
    listeners.forEach((cb) => cb());
  }
}

export function switchDemoRole(role: UserRole): AppUser {
  const db = readDemoDb();
  const match = db.users.find((u) => u.role === role) || db.users[0];
  setDemoCurrentUid(match.uid);
  return match;
}

export function resetDemoDb(): void {
  if (typeof window !== "undefined") {
    const seed = createSeedDatabase();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    getChannel()?.postMessage({ type: "db-reset", ts: Date.now() });
    listeners.forEach((cb) => cb());
  }
}

export function demoNextStage(current: PcbStage): PcbStage | null {
  const order: PcbStage[] = [
    "Request Submitted",
    "Assigned",
    "Schematic & PCB Layout",
    "Fabrication & Assembly",
    "QC & Testing",
    "Completed",
  ];
  const idx = order.indexOf(current);
  if (idx === -1 || idx >= order.length - 1) return null;
  return order[idx + 1];
}

