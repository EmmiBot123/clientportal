import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';

import '../models/pcb_models.dart';
import 'local_notification_service.dart';

/// WebRTC signaling helpers for 1-on-1 calls, multi-party mesh group calls,
/// and in-call text chat (100% compatible with the Next.js web client).
class WebRtcSignalingService {
  final FirebaseFirestore _db = FirebaseFirestore.instance;

  static const Map<String, dynamic> rtcConfig = {
    'iceServers': [
      {'urls': 'stun:stun.l.google.com:19302'},
      {'urls': 'stun:stun1.l.google.com:19302'},
      {'urls': 'stun:stun2.l.google.com:19302'},
    ],
  };

  Stream<List<CallSession>> streamIncomingCalls(String uid) {
    return _db
        .collection('calls')
        .where('calleeUid', isEqualTo: uid)
        .snapshots()
        .map((snap) {
          final now = DateTime.now().millisecondsSinceEpoch;
          return snap.docs
              .map((d) => CallSession.fromMap(d.data(), d.id))
              .where((c) => c.status == 'ringing' && now - c.createdAt < 120000)
              .toList();
        });
  }

  Stream<CallSession?> streamCallSession(String callId) {
    return _db.collection('calls').doc(callId).snapshots().map(
          (snap) => snap.exists && snap.data() != null
              ? CallSession.fromMap(snap.data()!, snap.id)
              : null,
        );
  }

  Stream<List<CallSession>> streamProjectCalls(String projectId) {
    return _db
        .collection('calls')
        .where('projectId', isEqualTo: projectId)
        .snapshots()
        .map((snap) {
          final list = snap.docs
              .map((d) => CallSession.fromMap(d.data(), d.id))
              .toList();
          list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
          return list;
        });
  }

  Future<String> createCallSession({
    required String projectId,
    required String projectTitle,
    required AppUser caller,
    required String calleeUid,
    required String calleeName,
    required String callType,
    required Map<String, dynamic> offer,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final ref = _db.collection('calls').doc();
    await ref.set({
      'projectId': projectId,
      'projectTitle': projectTitle,
      'callerUid': caller.uid,
      'callerName': caller.name,
      'callerRole': caller.role,
      'calleeUid': calleeUid,
      'calleeName': calleeName,
      'callType': callType,
      'status': 'ringing',
      'offer': offer,
      'screenSharingBy': null,
      'createdAt': now,
    });
    unawaited(
      LocalNotificationService.instance.dispatchRemotePush(
        recipientUid: calleeUid,
        recipientRole: caller.role == 'client' ? 'staff' : 'client',
        projectId: projectId,
        title: 'Incoming ${callType == 'video' ? 'Video' : 'Voice'} Call',
        body: '${caller.name} is calling about "$projectTitle".',
        type: 'incoming_call',
      ),
    );
    return ref.id;
  }

  Future<void> answerCallSession(
    String callId,
    Map<String, dynamic> answer,
  ) async {
    await _db.collection('calls').doc(callId).update({
      'status': 'active',
      'answer': answer,
    });
  }

  Future<void> endCallSession(
    String callId, {
    String status = 'ended',
    int? durationSec,
  }) async {
    await _db.collection('calls').doc(callId).update({
      'status': status,
      'endedAt': DateTime.now().millisecondsSinceEpoch,
      if (durationSec != null) 'durationSec': durationSec,
    });
  }

  Future<void> addIceCandidate(
    String callId,
    String side, // 'caller' | 'callee'
    Map<String, dynamic> candidate,
  ) async {
    final sub = side == 'caller' ? 'callerCandidates' : 'calleeCandidates';
    await _db.collection('calls').doc(callId).collection(sub).add(candidate);
  }

  Stream<List<Map<String, dynamic>>> streamIceCandidates(
    String callId,
    String side,
  ) {
    final sub = side == 'caller' ? 'callerCandidates' : 'calleeCandidates';
    return _db
        .collection('calls')
        .doc(callId)
        .collection(sub)
        .snapshots()
        .map((snap) => snap.docs.map((d) => d.data()).toList());
  }

  // ---------- Group Calls ----------

  Stream<List<GroupCallRoom>> streamActiveGroupCalls(String uid) {
    return _db
        .collection('groupCalls')
        .where('invitedUids', arrayContains: uid)
        .snapshots()
        .map((snap) {
          final list = snap.docs
              .map((d) => GroupCallRoom.fromMap(d.data(), d.id))
              .where((r) => r.status == 'active')
              .toList();
          list.sort((a, b) => b.createdAt.compareTo(a.createdAt));
          return list;
        });
  }

  Stream<GroupCallRoom?> streamGroupCallRoom(String roomId) {
    return _db.collection('groupCalls').doc(roomId).snapshots().map(
          (snap) => snap.exists && snap.data() != null
              ? GroupCallRoom.fromMap(snap.data()!, snap.id)
              : null,
        );
  }

  Future<String> createGroupCallRoom({
    required String projectId,
    required String projectTitle,
    required String title,
    required String callType,
    required AppUser host,
    required List<String> invitedUids,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    final invited = {...invitedUids, host.uid}.toList();
    final ref = _db.collection('groupCalls').doc();
    await ref.set({
      'projectId': projectId,
      'projectTitle': projectTitle,
      'title': title.trim().isNotEmpty ? title.trim() : projectTitle,
      'callType': callType,
      'hostUid': host.uid,
      'hostName': host.name,
      'hostRole': host.role,
      'invitedUids': invited,
      'activeUids': [host.uid],
      'participants': {
        host.uid: {
          'uid': host.uid,
          'name': host.name,
          'role': host.role,
          'joinedAt': now,
          'micMuted': false,
          'camEnabled': callType == 'video',
          'screenSharing': false,
        },
      },
      'status': 'active',
      'createdAt': now,
    });
    unawaited(
      LocalNotificationService.instance.dispatchRemotePush(
        recipientUid: calleeUid,
        recipientRole: caller.role == 'client' ? 'staff' : 'client',
        projectId: projectId,
        title: 'Incoming ${callType == 'video' ? 'Video' : 'Voice'} Call',
        body: '${caller.name} is calling about "$projectTitle".',
        type: 'incoming_call',
      ),
    );
    return ref.id;
  }

  Future<void> joinGroupCallRoom(
    String roomId,
    AppUser user,
    String callType,
  ) async {
    await _db.collection('groupCalls').doc(roomId).update({
      'activeUids': FieldValue.arrayUnion([user.uid]),
      'participants.${user.uid}': {
        'uid': user.uid,
        'name': user.name,
        'role': user.role,
        'joinedAt': DateTime.now().millisecondsSinceEpoch,
        'micMuted': false,
        'camEnabled': callType == 'video',
        'screenSharing': false,
      },
    });
  }

  Future<void> leaveGroupCallRoom(String roomId, String uid) async {
    final ref = _db.collection('groupCalls').doc(roomId);
    final snap = await ref.get();
    if (!snap.exists || snap.data() == null) return;
    final active =
        ((snap.data()!['activeUids'] as List<dynamic>?) ?? const [])
            .cast<String>()
            .where((id) => id != uid)
            .toList();
    if (active.isEmpty) {
      await ref.update({
        'activeUids': <String>[],
        'status': 'ended',
        'endedAt': DateTime.now().millisecondsSinceEpoch,
      });
    } else {
      await ref.update({
        'activeUids': FieldValue.arrayRemove([uid]),
      });
    }
  }

  Future<void> sendGroupSignal(
    String roomId,
    Map<String, dynamic> signal,
  ) async {
    await _db.collection('groupCalls').doc(roomId).collection('signals').add({
      ...signal,
      'createdAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Stream<List<QueryDocumentSnapshot<Map<String, dynamic>>>> streamGroupSignals(
    String roomId,
    String uid,
  ) {
    return _db
        .collection('groupCalls')
        .doc(roomId)
        .collection('signals')
        .where('toUid', isEqualTo: uid)
        .snapshots()
        .map((snap) => snap.docs);
  }

  // ---------- In-Call Text Chat ----------

  Stream<List<InCallChatMessage>> streamInCallMessages(
    String scope, // 'calls' | 'groupCalls'
    String sessionId,
  ) {
    return _db
        .collection(scope)
        .doc(sessionId)
        .collection('chatMessages')
        .snapshots()
        .map((snap) {
          final list = snap.docs
              .map((d) => InCallChatMessage.fromMap(d.data(), d.id))
              .toList();
          list.sort((a, b) => a.createdAt.compareTo(b.createdAt));
          return list;
        });
  }

  Future<void> sendInCallMessage({
    required String scope,
    required String sessionId,
    required AppUser sender,
    required String text,
  }) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    await _db
        .collection(scope)
        .doc(sessionId)
        .collection('chatMessages')
        .add({
          'senderUid': sender.uid,
          'senderName': sender.name,
          'senderRole': sender.role,
          'text': trimmed,
          'createdAt': DateTime.now().millisecondsSinceEpoch,
        });
  }
}
