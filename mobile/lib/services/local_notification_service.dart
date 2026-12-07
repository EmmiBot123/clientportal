import 'dart:convert';
import 'dart:io' show HttpClient, Platform;

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await Firebase.initializeApp();
}

/// Delivers native Android & iOS system notifications (foreground, background,
/// and killed-app via FCM) and dispatches push requests to /api/push.
class LocalNotificationService {
  LocalNotificationService._();
  static final LocalNotificationService instance = LocalNotificationService._();

  static const String _pushEndpoint = 'https://tracesync.netlify.app/api/push';

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  bool _initialized = false;
  String? _registeredUid;

  static const AndroidNotificationChannel _updatesChannel =
      AndroidNotificationChannel(
        'tracesync_updates',
        'Project Updates & Messages',
        description: 'PCB stage updates, chat messages, and uploaded files.',
        importance: Importance.high,
      );

  static const AndroidNotificationChannel _callsChannel =
      AndroidNotificationChannel(
        'tracesync_calls',
        'Incoming Calls',
        description: 'Live voice and video call alerts.',
        importance: Importance.max,
      );

  Future<void> init() async {
    if (_initialized || kIsWeb) return;

    const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
    const darwinInit = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
      defaultPresentAlert: true,
      defaultPresentBanner: true,
      defaultPresentList: true,
      defaultPresentSound: true,
    );

    await _plugin.initialize(
      const InitializationSettings(android: androidInit, iOS: darwinInit),
    );

    if (Platform.isAndroid) {
      final androidImpl = _plugin
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >();
      await androidImpl?.createNotificationChannel(_updatesChannel);
      await androidImpl?.createNotificationChannel(_callsChannel);
      await androidImpl?.requestNotificationsPermission();
    }

    FirebaseMessaging.onMessage.listen((message) {
      final notif = message.notification;
      if (notif == null) return;
      final isCall = message.data['type'] == 'incoming_call';
      show(
        key: message.messageId ?? '${notif.title}_${notif.body}',
        title: notif.title ?? 'TraceSync',
        body: notif.body ?? '',
        isCall: isCall,
      );
    });

    _initialized = true;
  }

  Future<void> registerPushToken(String uid) async {
    if (kIsWeb || _registeredUid == uid) return;
    _registeredUid = uid;
    try {
      await FirebaseMessaging.instance.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null && token.isNotEmpty) {
        await _saveToken(uid, token);
      }
      FirebaseMessaging.instance.onTokenRefresh.listen((newToken) {
        if (newToken.isNotEmpty) {
          _saveToken(uid, newToken);
        }
      });
    } catch (_) {
      // Best-effort token registration
    }
  }

  Future<void> _saveToken(String uid, String token) async {
    try {
      await FirebaseFirestore.instance.collection('users').doc(uid).update({
        'fcmTokens': FieldValue.arrayUnion([token]),
        'updatedAt': DateTime.now().millisecondsSinceEpoch,
      });
    } catch (_) {}
  }

  Future<void> dispatchRemotePush({
    String? recipientUid,
    String? recipientRole,
    required String title,
    required String body,
    String? projectId,
    String? type,
  }) async {
    try {
      final idToken = await FirebaseAuth.instance.currentUser?.getIdToken();
      if (idToken == null || idToken.isEmpty) return;

      final client = HttpClient();
      final req = await client.postUrl(Uri.parse(_pushEndpoint));
      req.headers.set('Content-Type', 'application/json');
      req.headers.set('Authorization', 'Bearer $idToken');
      req.add(
        utf8.encode(
          jsonEncode({
            if (recipientUid != null) 'recipientUid': recipientUid,
            if (recipientRole != null) 'recipientRole': recipientRole,
            'title': title,
            'body': body,
            if (projectId != null) 'projectId': projectId,
            if (type != null) 'type': type,
          }),
        ),
      );
      final res = await req.close();
      await res.drain<void>();
      client.close();
    } catch (_) {
      // Best-effort push dispatch
    }
  }

  Future<void> show({
    required String key,
    required String title,
    required String body,
    bool isCall = false,
  }) async {
    if (!_initialized) {
      await init();
    }
    if (!_initialized) return;

    final channel = isCall ? _callsChannel : _updatesChannel;
    final details = NotificationDetails(
      android: AndroidNotificationDetails(
        channel.id,
        channel.name,
        channelDescription: channel.description,
        importance: isCall ? Importance.max : Importance.high,
        priority: isCall ? Priority.max : Priority.high,
        icon: '@mipmap/ic_launcher',
      ),
      iOS: const DarwinNotificationDetails(
        presentAlert: true,
        presentBanner: true,
        presentList: true,
        presentBadge: true,
        presentSound: true,
      ),
    );

    await _plugin.show(key.hashCode & 0x7fffffff, title, body, details);
  }
}
