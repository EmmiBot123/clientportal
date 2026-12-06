import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';

import 'firebase_options.dart';
import 'screens/auth_screen.dart';
import 'screens/home_shell.dart';
import 'services/auth_service.dart';
import 'services/local_notification_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );
  FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);
  runApp(const AronlabzMobileApp());
}

class AronlabzMobileApp extends StatefulWidget {
  const AronlabzMobileApp({super.key});

  @override
  State<AronlabzMobileApp> createState() => _AronlabzMobileAppState();
}

class _AronlabzMobileAppState extends State<AronlabzMobileApp> {
  final AuthService _auth = AuthService();

  @override
  void dispose() {
    _auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: const Color(0xFFFAFAFA),
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xFF059669),
        brightness: Brightness.light,
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
          side: const BorderSide(color: Color(0xFFE4E4E7)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: const BorderSide(color: Color(0xFFE4E4E7)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: const BorderSide(color: Color(0xFFE4E4E7)),
        ),
      ),
    );

    return MaterialApp(
      title: 'TraceSync',
      debugShowCheckedModeBanner: false,
      theme: theme,
      home: AnimatedBuilder(
        animation: _auth,
        builder: (_, _) {
          if (_auth.loading) {
            return const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            );
          }
          final user = _auth.user;
          if (user == null) {
            return AuthScreen(auth: _auth);
          }
          final needsDob =
              user.role == 'staff' &&
              (user.dateOfBirth == null || user.dateOfBirth!.trim().isEmpty);
          if (user.mustChangePassword || needsDob) {
            return _ForcePasswordScreen(
              auth: _auth,
              needsPasswordChange: user.mustChangePassword,
              needsDob: needsDob,
            );
          }
          return HomeShell(auth: _auth, user: user);
        },
      ),
    );
  }
}

class _ForcePasswordScreen extends StatefulWidget {
  final AuthService auth;
  final bool needsPasswordChange;
  final bool needsDob;

  const _ForcePasswordScreen({
    required this.auth,
    required this.needsPasswordChange,
    required this.needsDob,
  });

  @override
  State<_ForcePasswordScreen> createState() => _ForcePasswordScreenState();
}

class _ForcePasswordScreenState extends State<_ForcePasswordScreen> {
  final _pwdCtrl = TextEditingController();
  DateTime? _selectedDob;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _pwdCtrl.dispose();
    super.dispose();
  }

  String _formatDob(DateTime d) {
    final m = d.month.toString().padLeft(2, '0');
    final day = d.day.toString().padLeft(2, '0');
    return '${d.year}-$m-$day';
  }

  Future<void> _pickDob() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDob ?? DateTime(now.year - 25, 1, 1),
      firstDate: DateTime(1900),
      lastDate: now,
    );
    if (picked != null && mounted) {
      setState(() => _selectedDob = picked);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 400),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        widget.needsDob
                            ? 'Complete Staff Onboarding'
                            : 'Set New Password',
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        widget.needsDob && widget.needsPasswordChange
                            ? 'Please replace your temporary password and enter your date of birth before continuing.'
                            : widget.needsDob
                                ? 'Please enter your date of birth before continuing.'
                                : 'Please replace your temporary password before continuing.',
                        style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xFF52525B),
                        ),
                      ),
                      const SizedBox(height: 14),
                      if (_error != null) ...[
                        Text(
                          _error!,
                          style: const TextStyle(color: Colors.red, fontSize: 12),
                        ),
                        const SizedBox(height: 8),
                      ],
                      if (widget.needsPasswordChange) ...[
                        TextField(
                          controller: _pwdCtrl,
                          obscureText: true,
                          decoration: const InputDecoration(
                            labelText: 'New Password (8+ chars)',
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      if (widget.needsDob) ...[
                        OutlinedButton.icon(
                          onPressed: _pickDob,
                          icon: const Icon(Icons.calendar_today, size: 16),
                          label: Text(
                            _selectedDob == null
                                ? 'Select Date of Birth'
                                : 'DOB: ${_formatDob(_selectedDob!)}',
                          ),
                        ),
                        const SizedBox(height: 14),
                      ],
                      FilledButton(
                        onPressed: _saving
                            ? null
                            : () async {
                                if (widget.needsPasswordChange &&
                                    _pwdCtrl.text.length < 8) {
                                  setState(() =>
                                      _error = 'Use at least 8 characters.');
                                  return;
                                }
                                if (widget.needsDob && _selectedDob == null) {
                                  setState(() => _error =
                                      'Please select your date of birth.');
                                  return;
                                }
                                setState(() {
                                  _saving = true;
                                  _error = null;
                                });
                                try {
                                  await widget.auth
                                      .completeFirstLoginPasswordChange(
                                    widget.needsPasswordChange
                                        ? _pwdCtrl.text
                                        : null,
                                    dateOfBirth: _selectedDob != null
                                        ? _formatDob(_selectedDob!)
                                        : null,
                                  );
                                } catch (e) {
                                  if (mounted) {
                                    setState(() => _error = e.toString());
                                  }
                                } finally {
                                  if (mounted) setState(() => _saving = false);
                                }
                              },
                        child: Text(_saving ? 'Saving...' : 'Save & Continue'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
