import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';

import '../firebase_options.dart';
import '../models/pcb_models.dart';
import 'local_notification_service.dart';

/// Firestore data service sharing the exact schema and rules of the Aronlabz web app.
class PcbService {
  final FirebaseFirestore _db = FirebaseFirestore.instance;

  Stream<List<PcbProject>> streamProjectsForUser(AppUser user) {
    final col = _db.collection('projects');
    final Query<Map<String, dynamic>> q;
    if (user.role == 'admin') {
      q = col;
    } else if (user.role == 'staff') {
      q = col.where('assignedStaffId', isEqualTo: user.uid);
    } else {
      q = col.where('clientId', isEqualTo: user.uid);
    }

    return q.snapshots().map((snap) {
      final list = snap.docs
          .map((d) => PcbProject.fromMap(d.data(), d.id))
          .toList();
      list.sort((a, b) {
        if (a.isPriority != b.isPriority) {
          return a.isPriority ? -1 : 1;
        }
        return b.updatedAt.compareTo(a.updatedAt);
      });
      return list;
    });
  }

  Stream<List<AppUser>> streamAllUsers() {
    return _db.collection('users').snapshots().map((snap) {
      final list = snap.docs
          .map((d) => AppUser.fromMap(d.data(), d.id))
          .toList();
      list.sort((a, b) => a.name.compareTo(b.name));
      return list;
    });
  }

  Stream<List<ProjectImage>> streamProjectImages(String projectId) {
    return _db
        .collection('projects')
        .doc(projectId)
        .collection('images')
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => ProjectImage.fromMap(d.data(), d.id))
              .toList(),
        );
  }

  Stream<List<ProjectMessage>> streamProjectMessages(
    String projectId, {
    String? channel,
  }) {
    final col = _db.collection('projects').doc(projectId).collection('messages');
    if (channel == 'group') {
      late final StreamController<List<ProjectMessage>> controller;
      StreamSubscription<QuerySnapshot<Map<String, dynamic>>>? sub;
      controller = StreamController<List<ProjectMessage>>.broadcast(
        onListen: () {
          void listenFiltered() {
            sub?.cancel();
            sub = col.where('channel', isEqualTo: 'group').snapshots().listen(
              (snap) {
                final list = snap.docs
                    .map((d) => ProjectMessage.fromMap(d.data(), d.id))
                    .toList()
                  ..sort((a, b) => a.createdAt.compareTo(b.createdAt));
                if (!controller.isClosed) controller.add(list);
              },
              onError: (_) {},
            );
          }

          sub = col.orderBy('createdAt', descending: false).snapshots().listen(
            (snap) {
              final list = snap.docs
                  .map((d) => ProjectMessage.fromMap(d.data(), d.id))
                  .where((m) => m.channel == 'group')
                  .toList()
                ..sort((a, b) => a.createdAt.compareTo(b.createdAt));
              if (!controller.isClosed) controller.add(list);
            },
            onError: (_) => listenFiltered(),
          );
        },
        onCancel: () {
          sub?.cancel();
          controller.close();
        },
      );
      return controller.stream;
    }

    final query = channel != null
        ? col.where('channel', isEqualTo: channel)
        : col.orderBy('createdAt', descending: false);
    return query.snapshots().map((snap) {
      final list = snap.docs
          .map((d) => ProjectMessage.fromMap(d.data(), d.id))
          .toList();
      list.sort((a, b) => a.createdAt.compareTo(b.createdAt));
      return list;
    });
  }

  Stream<List<ProjectMeeting>> streamProjectMeetings(String projectId) {
    return _db
        .collection('projects')
        .doc(projectId)
        .collection('meetings')
        .orderBy('scheduledFor', descending: false)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => ProjectMeeting.fromMap(d.data(), d.id))
              .toList(),
        );
  }

  Stream<List<AppNotification>> streamNotifications(AppUser user) {
    final col = _db.collection('notifications');
    final q = user.role == 'admin'
        ? col.where('recipientRole', isEqualTo: 'admin')
        : col.where('recipientUid', isEqualTo: user.uid);

    return q.snapshots().map((snap) {
      final list = snap.docs
          .map((d) => AppNotification.fromMap(d.data(), d.id))
          .toList();
      list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
      return list;
    });
  }

  Future<String> createProjectByAdmin({
    required AppUser client,
    AppUser? staff,
    required String adminName,
    required String title,
    required String description,
    required PcbSpecs specs,
    List<Map<String, String>>? customFields,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final initialStage = staff != null ? 'Assigned' : 'Request Submitted';
    final safeDesc = description.trim().isNotEmpty
        ? description.trim()
        : 'Project scope and specifications.';
    final cleanCustomFields = (customFields ?? const [])
        .map(
          (f) => {
            'label': (f['label'] ?? '').trim(),
            'value': (f['value'] ?? '').trim(),
          },
        )
        .where((f) => f['label']!.isNotEmpty)
        .toList();
    final ref = _db.collection('projects').doc();
    await ref.set({
      'title': title.trim(),
      'description': safeDesc,
      'clientId': client.uid,
      'clientName': client.name,
      'clientEmail': client.email,
      if (client.phone != null && client.phone!.isNotEmpty)
        'clientPhone': client.phone,
      'pcbSpecs': specs.toMap(),
      if (cleanCustomFields.isNotEmpty) 'customFields': cleanCustomFields,
      'attachments': <Map<String, dynamic>>[],
      'stage': initialStage,
      'customStages': kPcbStages,
      'assignedStaffId': staff?.uid,
      'assignedStaffName': staff?.name,
      'stageHistory': [
        {
          'stage': initialStage,
          'note': staff != null
              ? 'Project created by $adminName and assigned to ${staff.name}.'
              : 'Project created by $adminName.',
          'updatedBy': adminName,
          'updatedAt': now,
        },
      ],
      'createdAt': now,
      'updatedAt': now,
    });

    await _db.collection('notifications').add({
      'recipientRole': 'client',
      'recipientUid': client.uid,
      'projectId': ref.id,
      'projectTitle': title.trim(),
      'title': 'New Project Created: ${title.trim()}',
      'body': staff != null
          ? '$adminName created "${title.trim()}" and assigned ${staff.name}.'
          : '$adminName created "${title.trim()}" for your account.',
      'type': 'assigned',
      'read': false,
      'createdAt': now,
    });

    return ref.id;
  }

  Future<String> createProjectByClient({
    required AppUser client,
    required String title,
    required String description,
    required PcbSpecs specs,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final safeDesc = description.trim().isNotEmpty
        ? description.trim()
        : 'Project scope and specifications.';
    final ref = _db.collection('projects').doc();
    await ref.set({
      'title': title.trim(),
      'description': safeDesc,
      'clientId': client.uid,
      'clientName': client.name,
      'clientEmail': client.email,
      'clientPhone': client.phone ?? '',
      'pcbSpecs': specs.toMap(),
      'attachments': <Map<String, dynamic>>[],
      'stage': 'Request Submitted',
      'assignedStaffId': null,
      'assignedStaffName': null,
      'stageHistory': [
        {
          'stage': 'Request Submitted',
          'note': 'PCB work request submitted by client.',
          'updatedBy': client.name,
          'updatedAt': now,
        },
      ],
      'createdAt': now,
      'updatedAt': now,
    });

    await _db.collection('notifications').add({
      'recipientRole': 'admin',
      'recipientUid': null,
      'projectId': ref.id,
      'projectTitle': title.trim(),
      'title': 'New PCB Request Submitted',
      'body': '${client.name} requested ${specs.layers} (${specs.dimensionsMm}).',
      'type': 'new_request',
      'read': false,
      'createdAt': now,
    });

    return ref.id;
  }

  Future<void> updateProjectStagesList({
    required PcbProject project,
    required List<String> stages,
  }) async {
    final cleaned = stages.map((s) => s.trim()).where((s) => s.isNotEmpty).toList();
    if (cleaned.isEmpty) return;
    final nextStage =
        cleaned.contains(project.stage) ? project.stage : cleaned.first;
    await _db.collection('projects').doc(project.id).update({
      'customStages': cleaned,
      'stage': nextStage,
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> assignStaffToProject({
    required PcbProject project,
    required AppUser staff,
    required String adminName,
    String? note,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final nextStage = project.stage == 'Request Submitted' ? 'Assigned' : project.stage;
    final history = [
      ...project.stageHistory.map((h) => h.toMap()),
      {
        'stage': nextStage,
        'note': (note != null && note.trim().isNotEmpty)
            ? note.trim()
            : 'Assigned to engineer ${staff.name}.',
        'updatedBy': adminName,
        'updatedAt': now,
      },
    ];

    await _db.collection('projects').doc(project.id).update({
      'assignedStaffId': staff.uid,
      'assignedStaffName': staff.name,
      'stage': nextStage,
      'stageHistory': history,
      'updatedAt': now,
    });

    await _db.collection('notifications').add({
      'recipientRole': 'staff',
      'recipientUid': staff.uid,
      'projectId': project.id,
      'projectTitle': project.title,
      'title': 'Project Assigned: ${project.title}',
      'body': '$adminName assigned ${project.title} to you.',
      'type': 'assigned',
      'read': false,
      'createdAt': now,
    });
  }

  Future<void> updateProjectStage({
    required PcbProject project,
    required String nextStage,
    required String note,
    required String staffName,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final history = [
      ...project.stageHistory.map((h) => h.toMap()),
      {
        'stage': nextStage,
        'note': note.trim().isNotEmpty ? note.trim() : 'Moved to $nextStage.',
        'updatedBy': staffName,
        'updatedAt': now,
      },
    ];

    await _db.collection('projects').doc(project.id).update({
      'stage': nextStage,
      'stageHistory': history,
      'updatedAt': now,
    });

    await _db.collection('notifications').add({
      'recipientRole': 'client',
      'recipientUid': project.clientId,
      'projectId': project.id,
      'projectTitle': project.title,
      'title': 'Stage Update: $nextStage',
      'body': '${project.title} moved to $nextStage by $staffName.',
      'type': 'stage_update',
      'read': false,
      'createdAt': now,
    });
  }

  Future<void> updateProjectQuote({
    required PcbProject project,
    required double amount,
    required String currency,
    required int estimatedDays,
  }) async {
    await _db.collection('projects').doc(project.id).update({
      'quotedAmount': amount,
      'currency': currency,
      'estimatedDays': estimatedDays,
      'quoteStatus': 'pending',
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> updateQuoteStatus({
    required PcbProject project,
    required String quoteStatus,
    required String actorName,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db.collection('projects').doc(project.id).update({
      'quoteStatus': quoteStatus,
      'updatedAt': now,
    });

    await _db.collection('notifications').add({
      'recipientRole': 'admin',
      'recipientUid': null,
      'projectId': project.id,
      'projectTitle': project.title,
      'title': quoteStatus == 'accepted'
          ? 'Quote Accepted: ${project.title}'
          : 'Quote Revision Requested: ${project.title}',
      'body': '$actorName marked the quote as ${quoteStatus.replaceAll('_', ' ')}.',
      'type': 'stage_update',
      'read': false,
      'createdAt': now,
    });
  }

  Future<void> toggleDfmAndShipping({
    required String projectId,
    required bool show,
  }) async {
    await _db.collection('projects').doc(projectId).update({
      'showDfmAndShipping': show,
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> toggleProjectPriority({
    required String projectId,
    required bool isPriority,
  }) async {
    await _db.collection('projects').doc(projectId).update({
      'isPriority': isPriority,
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<bool> uploadProjectAttachmentBytes({
    required PcbProject project,
    required String fileName,
    required List<int> bytes,
    required AppUser uploader,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final b64 = base64Encode(bytes);
    final ext = fileName.split('.').last.toLowerCase();
    final mime = switch (ext) {
      'png' => 'image/png',
      'jpg' || 'jpeg' => 'image/jpeg',
      'webp' => 'image/webp',
      'pdf' => 'application/pdf',
      'zip' => 'application/zip',
      _ => 'application/octet-stream',
    };
    final dataUrl = 'data:$mime;base64,$b64';
    if (dataUrl.length > 380000) {
      return false;
    }
    final nextAttachments = [
      ...project.attachments.map((a) => {'name': a.name, 'url': a.url}),
      {'name': fileName, 'url': dataUrl},
    ];
    await _db.collection('projects').doc(project.id).update({
      'attachments': nextAttachments,
      'updatedAt': now,
    });
    final targetRole = uploader.role == 'client'
        ? (project.assignedStaffId != null ? 'staff' : 'admin')
        : 'client';
    final targetUid = uploader.role == 'client'
        ? project.assignedStaffId
        : project.clientId;
    await _db.collection('notifications').add({
      'recipientRole': targetRole,
      'recipientUid': targetUid,
      'projectId': project.id,
      'projectTitle': project.title,
      'title': 'New PCB Layout / Gerber File',
      'body': '${uploader.name} uploaded $fileName on ${project.title}.',
      'type': 'new_image',
      'read': false,
      'createdAt': now,
    });
    return true;
  }

  Future<void> updateProjectSpecs({
    required String projectId,
    required PcbSpecs specs,
    List<Map<String, String>>? customFields,
  }) async {
    final payload = <String, dynamic>{
      'pcbSpecs': specs.toMap(),
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    };
    if (customFields != null) {
      payload['customFields'] = customFields;
    }
    await _db.collection('projects').doc(projectId).update(payload);
  }

  Future<void> updateDfmChecklist({
    required String projectId,
    required List<DfmChecklistItem> checklist,
  }) async {
    await _db.collection('projects').doc(projectId).update({
      'dfmChecklist': checklist.map((c) => c.toMap()).toList(),
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> updateShippingInfo({
    required PcbProject project,
    required ShippingInfo shippingInfo,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db.collection('projects').doc(project.id).update({
      'shippingInfo': shippingInfo.toMap(),
      'updatedAt': now,
    });

    await _db.collection('notifications').add({
      'recipientRole': 'client',
      'recipientUid': project.clientId,
      'projectId': project.id,
      'projectTitle': project.title,
      'title': 'Shipment Updated: ${project.title}',
      'body':
          '${shippingInfo.courier} (${shippingInfo.trackingNumber}) — ${shippingInfo.status}.',
      'type': 'stage_update',
      'read': false,
      'createdAt': now,
    });
  }

  Future<void> uploadProjectImageBytes({
    required PcbProject project,
    required Uint8List bytes,
    required String caption,
    required String stage,
    required AppUser uploader,
  }) async {
    final dataUrl = 'data:image/jpeg;base64,${base64Encode(bytes)}';
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db
        .collection('projects')
        .doc(project.id)
        .collection('images')
        .add({
          'projectId': project.id,
          'url': dataUrl,
          'caption': caption.trim(),
          'stage': stage,
          'uploadedByUid': uploader.uid,
          'uploadedByName': uploader.name,
          'createdAt': now,
        });

    await _db.collection('projects').doc(project.id).update({'updatedAt': now});
    await _db.collection('notifications').add({
      'recipientRole': 'client',
      'recipientUid': project.clientId,
      'projectId': project.id,
      'projectTitle': project.title,
      'title': 'New PCB Photo: ${project.title}',
      'body': '${uploader.name} uploaded a photo for $stage.',
      'type': 'new_image',
      'read': false,
      'createdAt': now,
    });
  }

  Future<void> sendProjectMessage({
    required PcbProject project,
    required AppUser sender,
    required String text,
    String channel = 'group',
    Uint8List? imageBytes,
  }) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty && imageBytes == null) return;
    final now = DateTime.now().millisecondsSinceEpoch;
    final data = <String, dynamic>{
      'projectId': project.id,
      'senderUid': sender.uid,
      'senderName': sender.name,
      'senderRole': sender.role,
      'channel': channel,
      'text': trimmed.isNotEmpty ? trimmed : 'Shared an image',
      'createdAt': now,
    };
    if (imageBytes != null) {
      data['imageUrl'] = 'data:image/jpeg;base64,${base64Encode(imageBytes)}';
    }
    await _db
        .collection('projects')
        .doc(project.id)
        .collection('messages')
        .add(data);

    final recipientUid = sender.role == 'client'
        ? project.assignedStaffId
        : project.clientId;
    if (recipientUid != null && recipientUid.isNotEmpty) {
      await _db.collection('notifications').add({
        'recipientRole': sender.role == 'client' ? 'staff' : 'client',
        'recipientUid': recipientUid,
        'projectId': project.id,
        'projectTitle': project.title,
        'title': 'Message from ${sender.name}',
        'body': trimmed.isNotEmpty ? trimmed : 'Sent a photo.',
        'type': 'new_message',
        'read': false,
        'createdAt': now,
      });
      unawaited(
        LocalNotificationService.instance.dispatchRemotePush(
          recipientRole: sender.role == 'client' ? 'staff' : 'client',
          recipientUid: recipientUid,
          projectId: project.id,
          title: 'Message from ${sender.name}',
          body: trimmed.isNotEmpty ? trimmed : 'Sent a photo.',
          type: 'new_message',
        ),
      );
    }
  }

  Future<void> scheduleProjectMeeting({
    required PcbProject project,
    required AppUser creator,
    required String title,
    required String meetingType,
    required int scheduledFor,
    required int durationMinutes,
    required String agenda,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db
        .collection('projects')
        .doc(project.id)
        .collection('meetings')
        .add({
          'projectId': project.id,
          'projectTitle': project.title,
          'title': title.trim(),
          'meetingType': meetingType,
          'scheduledFor': scheduledFor,
          'durationMinutes': durationMinutes,
          'agenda': agenda.trim(),
          'status': 'scheduled',
          'createdByUid': creator.uid,
          'createdByName': creator.name,
          'createdByRole': creator.role,
          'createdAt': now,
        });
  }

  Future<void> updateMeetingStatus({
    required String projectId,
    required String meetingId,
    required String status,
  }) async {
    await _db
        .collection('projects')
        .doc(projectId)
        .collection('meetings')
        .doc(meetingId)
        .update({'status': status});
  }

  Future<void> markNotificationRead(String notifId) async {
    await _db.collection('notifications').doc(notifId).update({'read': true});
  }

  Future<void> updateUserRole({
    required String uid,
    required String role,
  }) async {
    await _db.collection('users').doc(uid).update({
      'role': role,
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> updateUserAvailability(String uid, String availability) async {
    await _db.collection('users').doc(uid).update({
      'availability': availability,
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> deleteUserAccountByAdmin(String uid) async {
    await _db.collection('users').doc(uid).delete();
  }

  Future<void> deleteProjectByAdmin(String projectId) async {
    await _db.collection('projects').doc(projectId).delete();
  }

  /// Creates a Client or Staff Auth + Firestore user using a secondary FirebaseApp
  /// so the Admin stays signed in.
  Future<void> createUserAccountByAdmin({
    required String name,
    required String email,
    required String role, // 'client' | 'staff'
    required String tempPassword,
    String? specialty,
  }) async {
    final appName = 'user-creator-${DateTime.now().millisecondsSinceEpoch}';
    final secondaryApp = await Firebase.initializeApp(
      name: appName,
      options: DefaultFirebaseOptions.currentPlatform,
    );
    try {
      final secondaryAuth = FirebaseAuth.instanceFor(app: secondaryApp);
      final cred = await secondaryAuth.createUserWithEmailAndPassword(
        email: email.trim(),
        password: tempPassword,
      );
      await cred.user?.updateDisplayName(name.trim());
      final uid = cred.user!.uid;
      final now = DateTime.now().millisecondsSinceEpoch;
      await _db.collection('users').doc(uid).set({
        'uid': uid,
        'name': name.trim(),
        'email': email.trim(),
        'role': role,
        if (role == 'staff' && specialty != null && specialty.trim().isNotEmpty)
          'specialty': specialty.trim(),
        'mustChangePassword': true,
        'avatarColor': role == 'staff' ? '#2563eb' : '#059669',
        'createdAt': now,
      });
      await secondaryAuth.signOut();
    } finally {
      await secondaryApp.delete();
    }
  }

  Stream<List<Map<String, dynamic>>> streamStandupMessages() {
    return _db
        .collection('standupMessages')
        .orderBy('createdAt', descending: false)
        .snapshots()
        .map(
          (snap) => snap.docs
              .map((d) => {...d.data(), 'id': d.id})
              .toList(),
        );
  }

  Future<void> sendStandupMessage({
    required AppUser sender,
    required String category,
    String? projectTitle,
    required String text,
  }) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    final now = DateTime.now().millisecondsSinceEpoch;
    await _db.collection('standupMessages').add({
      'senderUid': sender.uid,
      'senderName': sender.name,
      'senderRole': sender.role,
      'category': category,
      if (projectTitle != null && projectTitle.trim().isNotEmpty)
        'projectTitle': projectTitle.trim(),
      'text': trimmed,
      'createdAt': now,
    });
    if (sender.role == 'staff') {
      unawaited(
        LocalNotificationService.instance.dispatchRemotePush(
          recipientRole: 'admin',
          title: 'Standup Update — ${sender.name}',
          body: trimmed.length > 120 ? trimmed.substring(0, 120) : trimmed,
          type: 'standup',
        ),
      );
    }
  }
}
