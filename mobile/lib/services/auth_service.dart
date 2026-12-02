import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

import '../models/pcb_models.dart';

/// Manages Firebase Auth session and live Firestore `users/{uid}` profile.
class AuthService extends ChangeNotifier {
  final FirebaseAuth _auth = FirebaseAuth.instance;
  final FirebaseFirestore _db = FirebaseFirestore.instance;

  AppUser? _user;
  bool _loading = true;
  bool _isSigningUp = false;
  StreamSubscription<User?>? _authSub;
  StreamSubscription<DocumentSnapshot<Map<String, dynamic>>>? _profileSub;

  AppUser? get user => _user;
  bool get loading => _loading;

  AuthService() {
    _authSub = _auth.authStateChanges().listen(_onAuthChanged);
  }

  Future<void> _onAuthChanged(User? fbUser) async {
    await _profileSub?.cancel();
    _profileSub = null;

    if (fbUser == null) {
      _user = null;
      _loading = false;
      notifyListeners();
      return;
    }

    final userRef = _db.collection('users').doc(fbUser.uid);
    if (!_isSigningUp) {
      final snap = await userRef.get();
      if (!snap.exists) {
        final now = DateTime.now().millisecondsSinceEpoch;
        await userRef.set({
          'uid': fbUser.uid,
          'name': fbUser.displayName ??
              fbUser.email?.split('@').first ??
              'Client User',
          'email': fbUser.email ?? '',
          'role': 'client',
          'avatarColor': '#059669',
          'createdAt': now,
        });
      }
    }

    _profileSub = userRef.snapshots().listen(
      (snap) {
        if (snap.exists && snap.data() != null) {
          _user = AppUser.fromMap(snap.data()!, snap.id);
        }
        _loading = false;
        notifyListeners();
      },
      onError: (_) {
        _loading = false;
        notifyListeners();
      },
    );
  }

  Future<void> signInWithEmail(String email, String password) async {
    try {
      await _auth.signInWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
    } on FirebaseAuthException catch (e) {
      if (e.code == 'invalid-credential' ||
          e.code == 'wrong-password' ||
          e.code == 'user-not-found') {
        throw Exception(
          'Invalid email or password. Use "Forgot password?" to reset or set a password.',
        );
      }
      throw Exception(e.message ?? 'Sign-in failed.');
    }
  }

  Future<void> signUpWithEmail({
    required String name,
    required String email,
    required String password,
    String? phone,
  }) async {
    _isSigningUp = true;
    try {
      final cred = await _auth.createUserWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
      await cred.user?.updateDisplayName(name.trim());
      final uid = cred.user!.uid;
      final now = DateTime.now().millisecondsSinceEpoch;
      final profile = <String, dynamic>{
        'uid': uid,
        'name': name.trim(),
        'email': email.trim(),
        'role': 'client',
        'avatarColor': '#059669',
        'createdAt': now,
      };
      if (phone != null && phone.trim().isNotEmpty) {
        profile['phone'] = phone.trim();
      }
      await _db.collection('users').doc(uid).set(profile);
    } finally {
      _isSigningUp = false;
    }
  }

  Future<void> sendPasswordReset(String email) async {
    await _auth.sendPasswordResetEmail(email: email.trim());
  }

  Future<void> completeFirstLoginPasswordChange(String newPassword) async {
    final current = _auth.currentUser;
    if (current == null) {
      throw Exception('Please sign in again before updating your password.');
    }
    await current.updatePassword(newPassword);
    await _db.collection('users').doc(current.uid).update({
      'mustChangePassword': false,
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    });
  }

  Future<void> signOut() async {
    _user = null;
    notifyListeners();
    await _profileSub?.cancel();
    _profileSub = null;
    await _auth.signOut();
  }

  @override
  void dispose() {
    _authSub?.cancel();
    _profileSub?.cancel();
    super.dispose();
  }
}
