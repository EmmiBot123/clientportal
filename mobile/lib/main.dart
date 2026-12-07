import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';

import 'firebase_options.dart';
import 'screens/auth_screen.dart';
import 'screens/home_shell.dart';
import 'services/auth_service.dart';
import 'services/local_notification_service.dart';
import 'widgets/pcb_splash_screen.dart';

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
  bool _splashDone = false;
  bool _wasSignedOut = false;
  bool _showPostSignInPcb = false;

  @override
  void initState() {
    super.initState();
    _auth.addListener(_handleAuthTransition);
  }

  void _handleAuthTransition() {
    if (_auth.loading) return;
    if (_auth.user == null) {
      _wasSignedOut = true;
    } else if (_wasSignedOut) {
      _wasSignedOut = false;
      if (mounted) {
        setState(() => _showPostSignInPcb = true);
      }
    }
  }

  @override
  void dispose() {
    _auth.removeListener(_handleAuthTransition);
    _auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: const Color(0xFFF2F4F7),
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xFF059669),
        primary: const Color(0xFF0F172A),
        secondary: const Color(0xFF059669),
        surface: Colors.white,
        brightness: Brightness.light,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: Color(0xFF0F172A),
        elevation: 0,
        scrolledUnderElevation: 1,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: TextStyle(
          color: Color(0xFF0F172A),
          fontSize: 18,
          fontWeight: FontWeight.w800,
          letterSpacing: -0.4,
        ),
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 2,
        shadowColor: const Color(0x140F172A),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: Color(0xFFE2E8F0)),
        ),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 6,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xFFE2E8F0)),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: const Color(0xFF0F172A),
          foregroundColor: Colors.white,
          minimumSize: const Size(0, 46),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
          textStyle: const TextStyle(
            fontWeight: FontWeight.w700,
            letterSpacing: -0.2,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: const Color(0xFF0F172A),
          backgroundColor: Colors.white,
          minimumSize: const Size(0, 44),
          side: const BorderSide(color: Color(0xFFCBD5E1)),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: const Color(0xFF0F172A),
        unselectedLabelColor: const Color(0xFF64748B),
        labelStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
        unselectedLabelStyle: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
        indicator: BoxDecoration(
          color: const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: const Color(0xFFCBD5E1)),
        ),
        indicatorSize: TabBarIndicatorSize.tab,
        dividerColor: const Color(0xFFE2E8F0),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFFE2E8F0)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFF059669), width: 1.5),
        ),
      ),
    );

    return MaterialApp(
      title: 'TraceSync',
      debugShowCheckedModeBanner: false,
      theme: theme,
      home: AnimatedSwitcher(
        duration: const Duration(milliseconds: 360),
        child: !_splashDone
            ? PcbSplashScreen(
                key: const ValueKey('pcb_splash'),
                onFinished: () {
                  if (mounted) setState(() => _splashDone = true);
                },
              )
            : AnimatedBuilder(
                key: const ValueKey('app_root'),
                animation: _auth,
                builder: (_, _) {
                  Widget screen;
                  if (_auth.loading) {
                    screen = const Scaffold(
                      key: ValueKey('auth_loading'),
                      body: Center(child: CircularProgressIndicator()),
                    );
                  } else {
                    final user = _auth.user;
                    if (user == null) {
                      screen = AuthScreen(
                        key: const ValueKey('auth_screen'),
                        auth: _auth,
                      );
                    } else {
                      final needsDob =
                          user.role == 'staff' &&
                          (user.dateOfBirth == null ||
                              user.dateOfBirth!.trim().isEmpty);
                      if (user.mustChangePassword || needsDob) {
                        screen = _ForcePasswordScreen(
                          key: const ValueKey('force_pwd_screen'),
                          auth: _auth,
                          needsPasswordChange: user.mustChangePassword,
                          needsDob: needsDob,
                        );
                      } else {
                        screen = HomeShell(
                          key: ValueKey('home_${user.uid}'),
                          auth: _auth,
                          user: user,
                        );
                      }
                    }
                  }

                  return Stack(
                    children: [
                      AnimatedSwitcher(
                        duration: const Duration(milliseconds: 420),
                        switchInCurve: Curves.easeOutCubic,
                        switchOutCurve: Curves.easeInCubic,
                        transitionBuilder: (child, animation) {
                          return FadeTransition(
                            opacity: animation,
                            child: SlideTransition(
                              position: Tween<Offset>(
                                begin: const Offset(0, 0.04),
                                end: Offset.zero,
                              ).animate(animation),
                              child: ScaleTransition(
                                scale: Tween<double>(
                                  begin: 0.97,
                                  end: 1.0,
                                ).animate(animation),
                                child: child,
                              ),
                            ),
                          );
                        },
                        child: screen,
                      ),
                      if (_showPostSignInPcb)
                        PcbWorkingOverlay(
                          onFinished: () {
                            if (mounted) {
                              setState(() => _showPostSignInPcb = false);
                            }
                          },
                        ),
                    ],
                  );
                },
              ),
      ),
    );
  }
}

class _ForcePasswordScreen extends StatefulWidget {
  final AuthService auth;
  final bool needsPasswordChange;
  final bool needsDob;

  const _ForcePasswordScreen({
    super.key,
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
    DateTime tempDate = _selectedDob ?? DateTime(now.year - 25, 1, 1);

    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 38,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 14),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE2E8F0),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Date of Birth',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                      color: Color(0xFF0F172A),
                    ),
                  ),
                  IconButton(
                    visualDensity: VisualDensity.compact,
                    onPressed: () => Navigator.pop(ctx),
                    icon: const Icon(Icons.close_rounded, size: 20),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: 200,
                child: CupertinoDatePicker(
                  mode: CupertinoDatePickerMode.date,
                  initialDateTime: tempDate,
                  minimumDate: DateTime(1920),
                  maximumDate: now,
                  onDateTimeChanged: (d) => tempDate = d,
                ),
              ),
              const SizedBox(height: 12),
              FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF0F172A),
                  foregroundColor: Colors.white,
                  minimumSize: const Size.fromHeight(48),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                onPressed: () {
                  setState(() => _selectedDob = tempDate);
                  Navigator.pop(ctx);
                },
                child: const Text(
                  'Confirm Date',
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                ),
              ),
            ],
          ),
        ),
      ),
    );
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
