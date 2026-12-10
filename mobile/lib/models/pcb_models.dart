/// Domain models matching the Firestore schema shared with the Aronlabz web portal.
library;

const List<String> kPcbStages = [
  'Request Submitted',
  'Assigned',
  'Schematic & PCB Layout',
  'Fabrication & Assembly',
  'QC & Testing',
  'Completed',
];

int stageProgressPercent(String stage, [List<String>? customStages]) {
  final list = (customStages != null && customStages.isNotEmpty)
      ? customStages
      : kPcbStages;
  final idx = list.indexOf(stage);
  if (idx < 0) return 10;
  return (((idx + 1) / list.length) * 100).round();
}

class AppUser {
  final String uid;
  final String name;
  final String email;
  final String role; // 'client' | 'staff' | 'admin'
  final String? specialty;
  final String? phone;
  final String? dateOfBirth;
  final String availability; // 'available' | 'in_call' | 'busy'
  final bool mustChangePassword;
  final String avatarColor;
  final int createdAt;

  const AppUser({
    required this.uid,
    required this.name,
    required this.email,
    required this.role,
    this.specialty,
    this.phone,
    this.dateOfBirth,
    this.availability = 'available',
    this.mustChangePassword = false,
    this.avatarColor = '#059669',
    required this.createdAt,
  });

  factory AppUser.fromMap(Map<String, dynamic> map, String docId) {
    return AppUser(
      uid: (map['uid'] as String?) ?? docId,
      name: (map['name'] as String?) ?? 'User',
      email: (map['email'] as String?) ?? '',
      role: (map['role'] as String?) ?? 'client',
      specialty: map['specialty'] as String?,
      phone: map['phone'] as String?,
      dateOfBirth: map['dateOfBirth'] as String?,
      availability: (map['availability'] as String?) ?? 'available',
      mustChangePassword: (map['mustChangePassword'] as bool?) ?? false,
      avatarColor: (map['avatarColor'] as String?) ?? '#059669',
      createdAt: _asEpochMs(map['createdAt']),
    );
  }
}

class PcbSpecs {
  final String layers;
  final String dimensionsMm;
  final String thicknessMm;
  final String surfaceFinish;
  final String solderMask;
  final int quantity;
  final String urgency; // 'Standard' | 'Express'

  const PcbSpecs({
    required this.layers,
    required this.dimensionsMm,
    required this.thicknessMm,
    required this.surfaceFinish,
    required this.solderMask,
    required this.quantity,
    required this.urgency,
  });

  factory PcbSpecs.fromMap(Map<String, dynamic>? map) {
    final m = map ?? const {};
    return PcbSpecs(
      layers: (m['layers'] as String?) ?? '',
      dimensionsMm: (m['dimensionsMm'] as String?) ?? '',
      thicknessMm: (m['thicknessMm'] as String?) ?? '',
      surfaceFinish: (m['surfaceFinish'] as String?) ?? '',
      solderMask: (m['solderMask'] as String?) ?? '',
      quantity: (m['quantity'] as num?)?.toInt() ?? 0,
      urgency: (m['urgency'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toMap() => {
        'layers': layers,
        'dimensionsMm': dimensionsMm,
        'thicknessMm': thicknessMm,
        'surfaceFinish': surfaceFinish,
        'solderMask': solderMask,
        'quantity': quantity,
        'urgency': urgency,
      };
}

class StageHistoryEntry {
  final String stage;
  final String note;
  final String updatedBy;
  final int updatedAt;

  const StageHistoryEntry({
    required this.stage,
    required this.note,
    required this.updatedBy,
    required this.updatedAt,
  });

  factory StageHistoryEntry.fromMap(Map<String, dynamic> map) {
    return StageHistoryEntry(
      stage: (map['stage'] as String?) ?? 'Request Submitted',
      note: (map['note'] as String?) ?? '',
      updatedBy: (map['updatedBy'] as String?) ?? 'System',
      updatedAt: _asEpochMs(map['updatedAt']),
    );
  }

  Map<String, dynamic> toMap() => {
        'stage': stage,
        'note': note,
        'updatedBy': updatedBy,
        'updatedAt': updatedAt,
      };
}

class DfmChecklistItem {
  final String id;
  final String label;
  final bool checked;
  final String? checkedBy;
  final int? checkedAt;

  const DfmChecklistItem({
    required this.id,
    required this.label,
    required this.checked,
    this.checkedBy,
    this.checkedAt,
  });

  factory DfmChecklistItem.fromMap(Map<String, dynamic> map) {
    return DfmChecklistItem(
      id: (map['id'] as String?) ?? '',
      label: (map['label'] as String?) ?? '',
      checked: (map['checked'] as bool?) ?? false,
      checkedBy: map['checkedBy'] as String?,
      checkedAt:
          map['checkedAt'] != null ? _asEpochMs(map['checkedAt']) : null,
    );
  }

  Map<String, dynamic> toMap() {
    final map = <String, dynamic>{
      'id': id,
      'label': label,
      'checked': checked,
    };
    if (checkedBy != null) map['checkedBy'] = checkedBy;
    if (checkedAt != null) map['checkedAt'] = checkedAt;
    return map;
  }
}

const List<DfmChecklistItem> kDefaultDfmChecklist = [
  DfmChecklistItem(
    id: 'dfm-trace',
    label: 'Trace width & spacing (DRC) verified',
    checked: false,
  ),
  DfmChecklistItem(
    id: 'dfm-drill',
    label: 'Drill sizes & annular ring clearance checked',
    checked: false,
  ),
  DfmChecklistItem(
    id: 'dfm-mask',
    label: 'Solder mask & silkscreen legibility reviewed',
    checked: false,
  ),
  DfmChecklistItem(
    id: 'dfm-bom',
    label: 'BOM & component footprints matched',
    checked: false,
  ),
  DfmChecklistItem(
    id: 'dfm-gerber',
    label: 'Gerber X2 & Pick-and-Place files validated',
    checked: false,
  ),
];

class ShippingInfo {
  final String courier;
  final String trackingNumber;
  final String? trackingUrl;
  final String status; // 'preparing' | 'shipped' | 'delivered'
  final String updatedBy;
  final int updatedAt;

  const ShippingInfo({
    required this.courier,
    required this.trackingNumber,
    this.trackingUrl,
    required this.status,
    required this.updatedBy,
    required this.updatedAt,
  });

  factory ShippingInfo.fromMap(Map<String, dynamic> map) {
    return ShippingInfo(
      courier: (map['courier'] as String?) ?? '',
      trackingNumber: (map['trackingNumber'] as String?) ?? '',
      trackingUrl: map['trackingUrl'] as String?,
      status: (map['status'] as String?) ?? 'preparing',
      updatedBy: (map['updatedBy'] as String?) ?? '',
      updatedAt: _asEpochMs(map['updatedAt']),
    );
  }

  Map<String, dynamic> toMap() {
    final map = <String, dynamic>{
      'courier': courier,
      'trackingNumber': trackingNumber,
      'status': status,
      'updatedBy': updatedBy,
      'updatedAt': updatedAt,
    };
    if (trackingUrl != null && trackingUrl!.isNotEmpty) {
      map['trackingUrl'] = trackingUrl;
    }
    return map;
  }
}

class ProjectAttachment {
  final String name;
  final String url;

  const ProjectAttachment({required this.name, required this.url});

  factory ProjectAttachment.fromMap(Map<String, dynamic> map) {
    return ProjectAttachment(
      name: (map['name'] as String?) ?? 'file',
      url: (map['url'] as String?) ?? '#',
    );
  }
}

class PcbProject {
  final String id;
  final String title;
  final String description;
  final String clientId;
  final String clientName;
  final String clientEmail;
  final String? clientPhone;
  final PcbSpecs pcbSpecs;
  final List<Map<String, String>> customFields;
  final List<ProjectAttachment> attachments;
  final String stage;
  final List<String> customStages;
  final String? assignedStaffId;
  final String? assignedStaffName;
  final List<StageHistoryEntry> stageHistory;
  final double? quotedAmount;
  final String? currency;
  final int? estimatedDays;
  final String? quoteStatus;
  final List<DfmChecklistItem> dfmChecklist;
  final ShippingInfo? shippingInfo;
  final bool showDfmAndShipping;
  final bool isPriority;
  final int createdAt;
  final int updatedAt;

  const PcbProject({
    required this.id,
    required this.title,
    required this.description,
    required this.clientId,
    required this.clientName,
    required this.clientEmail,
    this.clientPhone,
    required this.pcbSpecs,
    this.customFields = const [],
    this.attachments = const [],
    required this.stage,
    this.customStages = const [],
    this.assignedStaffId,
    this.assignedStaffName,
    required this.stageHistory,
    this.quotedAmount,
    this.currency,
    this.estimatedDays,
    this.quoteStatus,
    this.dfmChecklist = const [],
    this.shippingInfo,
    this.showDfmAndShipping = false,
    this.isPriority = false,
    required this.createdAt,
    required this.updatedAt,
  });

  factory PcbProject.fromMap(Map<String, dynamic> map, String docId) {
    final rawHistory = (map['stageHistory'] as List<dynamic>?) ?? const [];
    final rawDfm = (map['dfmChecklist'] as List<dynamic>?) ?? const [];
    final rawShip = map['shippingInfo'] as Map<String, dynamic>?;
    return PcbProject(
      id: docId,
      title: (map['title'] as String?) ?? 'Untitled Project',
      description: (map['description'] as String?) ?? '',
      clientId: (map['clientId'] as String?) ?? '',
      clientName: (map['clientName'] as String?) ?? '',
      clientEmail: (map['clientEmail'] as String?) ?? '',
      clientPhone: map['clientPhone'] as String?,
      pcbSpecs: PcbSpecs.fromMap(map['pcbSpecs'] as Map<String, dynamic>?),
      customFields: ((map['customFields'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(
            (e) => {
              'label': (e['label'] as String?) ?? '',
              'value': (e['value'] as String?) ?? '',
            },
          )
          .where((e) => e['label']!.isNotEmpty)
          .toList(),
      attachments: ((map['attachments'] as List<dynamic>?) ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(ProjectAttachment.fromMap)
          .toList(),
      stage: (map['stage'] as String?) ?? 'Request Submitted',
      customStages:
          ((map['customStages'] as List<dynamic>?) ?? const []).cast<String>(),
      assignedStaffId: map['assignedStaffId'] as String?,
      assignedStaffName: map['assignedStaffName'] as String?,
      stageHistory: rawHistory
          .whereType<Map<String, dynamic>>()
          .map(StageHistoryEntry.fromMap)
          .toList(),
      quotedAmount: (map['quotedAmount'] as num?)?.toDouble(),
      currency: map['currency'] as String?,
      estimatedDays: (map['estimatedDays'] as num?)?.toInt(),
      quoteStatus: map['quoteStatus'] as String?,
      dfmChecklist: rawDfm
          .whereType<Map<String, dynamic>>()
          .map(DfmChecklistItem.fromMap)
          .toList(),
      shippingInfo: rawShip != null ? ShippingInfo.fromMap(rawShip) : null,
      showDfmAndShipping: (map['showDfmAndShipping'] as bool?) ?? false,
      isPriority: (map['isPriority'] as bool?) ?? false,
      createdAt: _asEpochMs(map['createdAt']),
      updatedAt: _asEpochMs(map['updatedAt']),
    );
  }
}

class ProjectImage {
  final String id;
  final String projectId;
  final String url;
  final String caption;
  final String stage;
  final String uploadedByUid;
  final String uploadedByName;
  final int createdAt;

  const ProjectImage({
    required this.id,
    required this.projectId,
    required this.url,
    required this.caption,
    required this.stage,
    required this.uploadedByUid,
    required this.uploadedByName,
    required this.createdAt,
  });

  factory ProjectImage.fromMap(Map<String, dynamic> map, String docId) {
    return ProjectImage(
      id: docId,
      projectId: (map['projectId'] as String?) ?? '',
      url: (map['url'] as String?) ?? '',
      caption: (map['caption'] as String?) ?? '',
      stage: (map['stage'] as String?) ?? 'Request Submitted',
      uploadedByUid: (map['uploadedByUid'] as String?) ?? '',
      uploadedByName: (map['uploadedByName'] as String?) ?? '',
      createdAt: _asEpochMs(map['createdAt']),
    );
  }
}

class ProjectMessage {
  final String id;
  final String projectId;
  final String senderUid;
  final String senderName;
  final String senderRole;
  final String channel;
  final String text;
  final String? imageUrl;
  final int createdAt;

  const ProjectMessage({
    required this.id,
    required this.projectId,
    required this.senderUid,
    required this.senderName,
    required this.senderRole,
    this.channel = 'group',
    required this.text,
    this.imageUrl,
    required this.createdAt,
  });

  factory ProjectMessage.fromMap(Map<String, dynamic> map, String docId) {
    return ProjectMessage(
      id: docId,
      projectId: (map['projectId'] as String?) ?? '',
      senderUid: (map['senderUid'] as String?) ?? '',
      senderName: (map['senderName'] as String?) ?? '',
      senderRole: (map['senderRole'] as String?) ?? 'client',
      channel: (map['channel'] as String?) ?? 'group',
      text: (map['text'] as String?) ?? '',
      imageUrl: map['imageUrl'] as String?,
      createdAt: _asEpochMs(map['createdAt']),
    );
  }
}

class ProjectMeeting {
  final String id;
  final String projectId;
  final String projectTitle;
  final String title;
  final String meetingType; // 'video' | 'audio'
  final int scheduledFor;
  final int durationMinutes;
  final String agenda;
  final String status; // 'scheduled' | 'completed' | 'cancelled'
  final String createdByName;

  const ProjectMeeting({
    required this.id,
    required this.projectId,
    required this.projectTitle,
    required this.title,
    required this.meetingType,
    required this.scheduledFor,
    required this.durationMinutes,
    required this.agenda,
    required this.status,
    required this.createdByName,
  });

  factory ProjectMeeting.fromMap(Map<String, dynamic> map, String docId) {
    return ProjectMeeting(
      id: docId,
      projectId: (map['projectId'] as String?) ?? '',
      projectTitle: (map['projectTitle'] as String?) ?? '',
      title: (map['title'] as String?) ?? 'Engineering Review',
      meetingType: (map['meetingType'] as String?) ?? 'video',
      scheduledFor: _asEpochMs(map['scheduledFor']),
      durationMinutes: (map['durationMinutes'] as num?)?.toInt() ?? 30,
      agenda: (map['agenda'] as String?) ?? '',
      status: (map['status'] as String?) ?? 'scheduled',
      createdByName: (map['createdByName'] as String?) ?? '',
    );
  }
}

class AppNotification {
  final String id;
  final String title;
  final String body;
  final String type;
  final String projectId;
  final bool read;
  final int createdAt;

  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.type,
    required this.projectId,
    required this.read,
    required this.createdAt,
  });

  factory AppNotification.fromMap(Map<String, dynamic> map, String docId) {
    return AppNotification(
      id: docId,
      title: (map['title'] as String?) ?? '',
      body: (map['body'] as String?) ?? '',
      type: (map['type'] as String?) ?? 'stage_update',
      projectId: (map['projectId'] as String?) ?? '',
      read: (map['read'] as bool?) ?? false,
      createdAt: _asEpochMs(map['createdAt']),
    );
  }
}

class CallSession {
  final String id;
  final String projectId;
  final String projectTitle;
  final String callerUid;
  final String callerName;
  final String callerRole;
  final String calleeUid;
  final String calleeName;
  final String callType; // 'video' | 'audio'
  final String status; // 'ringing' | 'active' | 'ended' | 'declined'
  final Map<String, dynamic>? offer;
  final Map<String, dynamic>? answer;
  final int? durationSec;
  final String? recordingUrl;
  final int? recordingDurationSec;
  final int createdAt;

  const CallSession({
    required this.id,
    required this.projectId,
    required this.projectTitle,
    required this.callerUid,
    required this.callerName,
    required this.callerRole,
    required this.calleeUid,
    required this.calleeName,
    required this.callType,
    required this.status,
    this.offer,
    this.answer,
    this.durationSec,
    this.recordingUrl,
    this.recordingDurationSec,
    required this.createdAt,
  });

  factory CallSession.fromMap(Map<String, dynamic> map, String docId) {
    return CallSession(
      id: docId,
      projectId: (map['projectId'] as String?) ?? '',
      projectTitle: (map['projectTitle'] as String?) ?? '',
      callerUid: (map['callerUid'] as String?) ?? '',
      callerName: (map['callerName'] as String?) ?? '',
      callerRole: (map['callerRole'] as String?) ?? 'client',
      calleeUid: (map['calleeUid'] as String?) ?? '',
      calleeName: (map['calleeName'] as String?) ?? '',
      callType: (map['callType'] as String?) ?? 'audio',
      status: (map['status'] as String?) ?? 'ended',
      offer: map['offer'] as Map<String, dynamic>?,
      answer: map['answer'] as Map<String, dynamic>?,
      durationSec: (map['durationSec'] as num?)?.toInt(),
      recordingUrl: map['recordingUrl'] as String?,
      recordingDurationSec: (map['recordingDurationSec'] as num?)?.toInt(),
      createdAt: _asEpochMs(map['createdAt']),
    );
  }
}

class GroupCallRoom {
  final String id;
  final String projectId;
  final String projectTitle;
  final String title;
  final String callType;
  final String hostUid;
  final String hostName;
  final String hostRole;
  final List<String> invitedUids;
  final List<String> activeUids;
  final Map<String, dynamic> participants;
  final String status; // 'active' | 'ended'
  final int createdAt;
  final int? endedAt;

  const GroupCallRoom({
    required this.id,
    required this.projectId,
    required this.projectTitle,
    required this.title,
    required this.callType,
    required this.hostUid,
    required this.hostName,
    required this.hostRole,
    required this.invitedUids,
    required this.activeUids,
    required this.participants,
    required this.status,
    required this.createdAt,
    this.endedAt,
  });

  factory GroupCallRoom.fromMap(Map<String, dynamic> map, String docId) {
    return GroupCallRoom(
      id: docId,
      projectId: (map['projectId'] as String?) ?? '',
      projectTitle: (map['projectTitle'] as String?) ?? '',
      title: (map['title'] as String?) ?? 'Group Call',
      callType: (map['callType'] as String?) ?? 'video',
      hostUid: (map['hostUid'] as String?) ?? '',
      hostName: (map['hostName'] as String?) ?? '',
      hostRole: (map['hostRole'] as String?) ?? 'staff',
      invitedUids:
          ((map['invitedUids'] as List<dynamic>?) ?? const []).cast<String>(),
      activeUids:
          ((map['activeUids'] as List<dynamic>?) ?? const []).cast<String>(),
      participants:
          (map['participants'] as Map<String, dynamic>?) ?? const {},
      status: (map['status'] as String?) ?? 'ended',
      createdAt: _asEpochMs(map['createdAt']),
      endedAt: map['endedAt'] != null ? _asEpochMs(map['endedAt']) : null,
    );
  }
}

class InCallChatMessage {
  final String id;
  final String senderUid;
  final String senderName;
  final String senderRole;
  final String text;
  final int createdAt;

  const InCallChatMessage({
    required this.id,
    required this.senderUid,
    required this.senderName,
    required this.senderRole,
    required this.text,
    required this.createdAt,
  });

  factory InCallChatMessage.fromMap(Map<String, dynamic> map, String docId) {
    return InCallChatMessage(
      id: docId,
      senderUid: (map['senderUid'] as String?) ?? '',
      senderName: (map['senderName'] as String?) ?? '',
      senderRole: (map['senderRole'] as String?) ?? 'client',
      text: (map['text'] as String?) ?? '',
      createdAt: _asEpochMs(map['createdAt']),
    );
  }
}

int _asEpochMs(dynamic val) {
  if (val is int) return val;
  if (val is double) return val.toInt();
  if (val != null && val.runtimeType.toString() == 'Timestamp') {
    try {
      return (val as dynamic).millisecondsSinceEpoch as int;
    } catch (_) {
      return DateTime.now().millisecondsSinceEpoch;
    }
  }
  return DateTime.now().millisecondsSinceEpoch;
}
