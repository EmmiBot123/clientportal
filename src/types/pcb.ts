export type UserRole = "client" | "staff" | "admin";

export const PCB_STAGES = [
  "Request Submitted",
  "Assigned",
  "Schematic & PCB Layout",
  "Fabrication & Assembly",
  "QC & Testing",
  "Completed",
] as const;

export type PcbStage = string;

export type UserAvailability = "available" | "in_call" | "busy";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  username?: string;
  role: UserRole;
  specialty?: string;
  phone?: string;
  dateOfBirth?: string;
  availability?: UserAvailability;
  mustChangePassword?: boolean;
  avatarColor: string;
  createdAt: number;
}

export interface PcbSpecs {
  layers: string;
  dimensionsMm: string;
  thicknessMm: string;
  surfaceFinish: string;
  solderMask: string;
  quantity: number;
  urgency: "Standard" | "Express";
}

export interface StageHistoryEntry {
  stage: PcbStage;
  note: string;
  updatedBy: string;
  updatedAt: number;
}

export interface ProjectAttachment {
  name: string;
  url: string;
}

export type QuoteStatus = "pending" | "accepted" | "revision_requested";

export interface DfmChecklistItem {
  id: string;
  label: string;
  checked: boolean;
  checkedBy?: string;
  checkedAt?: number;
}

export interface ShippingInfo {
  courier: string;
  trackingNumber: string;
  trackingUrl?: string;
  status: "preparing" | "shipped" | "delivered";
  updatedBy: string;
  updatedAt: number;
}

export interface ProjectCustomField {
  label: string;
  value: string;
}

export interface PcbProject {
  id: string;
  title: string;
  description: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  pcbSpecs: PcbSpecs;
  customFields?: ProjectCustomField[];
  attachments: ProjectAttachment[];
  stage: PcbStage;
  customStages?: string[];
  assignedStaffId: string | null;
  assignedStaffName: string | null;
  stageHistory: StageHistoryEntry[];
  quotedAmount?: number;
  currency?: string;
  estimatedDays?: number;
  quoteStatus?: QuoteStatus;
  quoteNote?: string;
  dfmChecklist?: DfmChecklistItem[];
  shippingInfo?: ShippingInfo;
  showDfmAndShipping?: boolean;
  isPriority?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ImageAnnotation {
  id: string;
  xPct: number;
  yPct: number;
  note: string;
  authorName: string;
  authorRole: UserRole;
  createdAt: number;
}

export interface ProjectImage {
  id: string;
  projectId: string;
  url: string;
  caption: string;
  stage: PcbStage;
  uploadedByUid: string;
  uploadedByName: string;
  annotations?: ImageAnnotation[];
  createdAt: number;
}

export interface ReplyPreview {
  id: string;
  senderName: string;
  text: string;
}

export type ChatChannel =
  | "staff_client"
  | "client_admin"
  | "staff_admin"
  | "group";

export interface ProjectMessage {
  id: string;
  projectId: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  channel?: ChatChannel;
  text: string;
  imageUrl?: string;
  replyTo?: ReplyPreview;
  createdAt: number;
}

export type NotificationType =
  | "new_request"
  | "assigned"
  | "stage_update"
  | "new_image"
  | "incoming_call"
  | "new_message"
  | "new_meeting";

export type MeetingStatus = "scheduled" | "completed" | "cancelled";

export interface ProjectMeeting {
  id: string;
  projectId: string;
  projectTitle: string;
  title: string;
  meetingType: CallType;
  scheduledFor: number;
  durationMinutes: number;
  agenda: string;
  status: MeetingStatus;
  createdByUid: string;
  createdByName: string;
  createdByRole: UserRole;
  createdAt: number;
}

export interface AppNotification {
  id: string;
  recipientRole: UserRole;
  recipientUid: string | null;
  projectId: string;
  projectTitle: string;
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  createdAt: number;
}

export type CallType = "video" | "audio";
export type CallStatus = "ringing" | "active" | "ended" | "declined";

export interface SessionDescriptionPayload {
  type: "offer" | "answer";
  sdp: string;
}

export interface CallSession {
  id: string;
  projectId: string;
  projectTitle: string;
  callerUid: string;
  callerName: string;
  callerRole: UserRole;
  calleeUid: string;
  calleeName: string;
  callType: CallType;
  status: CallStatus;
  offer?: SessionDescriptionPayload;
  answer?: SessionDescriptionPayload;
  screenSharingBy?: string | null;
  durationSec?: number;
  recordingUrl?: string;
  recordingDurationSec?: number;
  createdAt: number;
  endedAt?: number;
}

export interface IceCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

export interface GroupCallParticipant {
  uid: string;
  name: string;
  role: UserRole;
  joinedAt: number;
  micMuted?: boolean;
  camEnabled?: boolean;
  screenSharing?: boolean;
}

export interface GroupCallRoom {
  id: string;
  projectId: string;
  projectTitle: string;
  title: string;
  callType: CallType;
  hostUid: string;
  hostName: string;
  hostRole: UserRole;
  invitedUids: string[];
  activeUids: string[];
  participants: Record<string, GroupCallParticipant>;
  status: "active" | "ended";
  recordingUrl?: string;
  recordingDurationSec?: number;
  createdAt: number;
  endedAt?: number;
}

export interface GroupCallSignal {
  id: string;
  fromUid: string;
  fromName: string;
  fromRole: UserRole;
  toUid: string;
  kind: "offer" | "answer" | "ice";
  sdp?: SessionDescriptionPayload;
  candidate?: IceCandidatePayload;
  createdAt: number;
}

export interface InCallChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: number;
}

export type StandupCategory = "completed" | "in_progress" | "blocker" | "general";

export interface StandupMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole: "staff" | "admin";
  category: StandupCategory;
  projectTitle?: string;
  text: string;
  createdAt: number;
}

