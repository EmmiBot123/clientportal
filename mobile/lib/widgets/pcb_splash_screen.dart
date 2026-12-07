import 'dart:ui' show PathMetric;

import 'package:flutter/material.dart';

/// Minimal, CRED-inspired geometric PCB emblem for TraceSync.
class TraceSyncLogo extends StatelessWidget {
  final double size;
  final double traceProgress;

  const TraceSyncLogo({
    super.key,
    this.size = 44,
    this.traceProgress = 1.0,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: const Color(0xFF0F172A),
        borderRadius: BorderRadius.circular(size * 0.28),
        border: Border.all(
          color: const Color(0xFF334155),
          width: size > 50 ? 1.5 : 1.0,
        ),
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF0F172A).withValues(alpha: 0.22),
            blurRadius: size * 0.35,
            offset: Offset(0, size * 0.14),
          ),
        ],
      ),
      child: CustomPaint(
        painter: _TraceSyncLogoPainter(progress: traceProgress),
      ),
    );
  }
}

class _TraceSyncLogoPainter extends CustomPainter {
  final double progress;

  _TraceSyncLogoPainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final strokeW = (w * 0.075).clamp(1.8, 5.5);

    final whiteTrace = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeW
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final emeraldTrace = Paint()
      ..color = const Color(0xFF10B981)
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeW
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    // Top-to-right 45° routed copper trace (forming the geometric T/Z crest)
    final mainPath = Path()
      ..moveTo(w * 0.24, h * 0.30)
      ..lineTo(w * 0.56, h * 0.30)
      ..lineTo(w * 0.72, h * 0.46)
      ..lineTo(w * 0.72, h * 0.70);

    // Lower-left 45° routed emerald trace
    final accentPath = Path()
      ..moveTo(w * 0.28, h * 0.70)
      ..lineTo(w * 0.28, h * 0.52)
      ..lineTo(w * 0.46, h * 0.52)
      ..lineTo(w * 0.56, h * 0.62);

    _drawAnimatedPath(canvas, mainPath, whiteTrace, progress);
    _drawAnimatedPath(canvas, accentPath, emeraldTrace, progress);

    // Solder pads / vias appear smoothly as traces finish drawing
    final padAlpha = ((progress - 0.55) / 0.45).clamp(0.0, 1.0);
    if (padAlpha > 0) {
      final padR = (w * 0.068) * padAlpha;
      final emeraldPad = Paint()
        ..color = const Color(0xFF10B981).withValues(alpha: padAlpha)
        ..style = PaintingStyle.fill;
      final whitePad = Paint()
        ..color = Colors.white.withValues(alpha: padAlpha)
        ..style = PaintingStyle.fill;
      final viaHole = Paint()
        ..color = const Color(0xFF0F172A)
        ..style = PaintingStyle.fill;

      canvas.drawCircle(Offset(w * 0.24, h * 0.30), padR, whitePad);
      canvas.drawCircle(Offset(w * 0.72, h * 0.70), padR, whitePad);
      canvas.drawCircle(Offset(w * 0.28, h * 0.70), padR * 1.15, emeraldPad);
      canvas.drawCircle(Offset(w * 0.56, h * 0.62), padR * 1.15, emeraldPad);
      canvas.drawCircle(Offset(w * 0.56, h * 0.62), padR * 0.45, viaHole);
    }
  }

  void _drawAnimatedPath(
    Canvas canvas,
    Path path,
    Paint paint,
    double progress,
  ) {
    if (progress <= 0) return;
    if (progress >= 1) {
      canvas.drawPath(path, paint);
      return;
    }
    for (final PathMetric metric in path.computeMetrics()) {
      final extract = metric.extractPath(0, metric.length * progress);
      canvas.drawPath(extract, paint);
    }
  }

  @override
  bool shouldRepaint(_TraceSyncLogoPainter oldDelegate) =>
      oldDelegate.progress != progress;
}

/// Animated PCB trace launch screen shown briefly on cold start.
class PcbSplashScreen extends StatefulWidget {
  final VoidCallback onFinished;

  const PcbSplashScreen({super.key, required this.onFinished});

  @override
  State<PcbSplashScreen> createState() => _PcbSplashScreenState();
}

class _PcbSplashScreenState extends State<PcbSplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  late final Animation<double> _logoScale;
  late final Animation<double> _traceDraw;
  late final Animation<double> _textFade;
  late final Animation<double> _bgPulse;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1650),
    );

    _logoScale = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.0, 0.42, curve: Curves.easeOutBack),
    );
    _traceDraw = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.18, 0.75, curve: Curves.easeOutCubic),
    );
    _textFade = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.45, 0.85, curve: Curves.easeOut),
    );
    _bgPulse = CurvedAnimation(
      parent: _ctrl,
      curve: const Interval(0.0, 1.0, curve: Curves.easeInOut),
    );

    _ctrl.forward().whenComplete(() async {
      await Future<void>.delayed(const Duration(milliseconds: 220));
      if (mounted) widget.onFinished();
    });
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF2F4F7),
      body: AnimatedBuilder(
        animation: _ctrl,
        builder: (_, _) => Stack(
          fit: StackFit.expand,
          children: [
            CustomPaint(
              painter: _BackdropTracePainter(progress: _bgPulse.value),
            ),
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ScaleTransition(
                    scale: Tween<double>(begin: 0.72, end: 1.0).animate(
                      _logoScale,
                    ),
                    child: TraceSyncLogo(
                      size: 82,
                      traceProgress: _traceDraw.value,
                    ),
                  ),
                  const SizedBox(height: 22),
                  FadeTransition(
                    opacity: _textFade,
                    child: SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0, 0.18),
                        end: Offset.zero,
                      ).animate(_textFade),
                      child: const Column(
                        children: [
                          Text(
                            'TraceSync',
                            style: TextStyle(
                              fontSize: 28,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.9,
                              color: Color(0xFF0F172A),
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            'PCB ENGINEERING',
                            style: TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 3.2,
                              color: Color(0xFF64748B),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _BackdropTracePainter extends CustomPainter {
  final double progress;

  _BackdropTracePainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final cx = w * 0.5;
    final cy = h * 0.48;

    final basePaint = Paint()
      ..color = const Color(0xFFE2E8F0)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final pulsePaint = Paint()
      ..color = const Color(0xFF10B981).withValues(alpha: 0.45)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final traces = <Path>[
      Path()
        ..moveTo(0, cy - 150)
        ..lineTo(cx - 110, cy - 150)
        ..lineTo(cx - 55, cy - 95)
        ..lineTo(cx - 55, cy),
      Path()
        ..moveTo(w, cy - 110)
        ..lineTo(cx + 120, cy - 110)
        ..lineTo(cx + 65, cy - 55)
        ..lineTo(cx + 65, cy),
      Path()
        ..moveTo(0, cy + 120)
        ..lineTo(cx - 125, cy + 120)
        ..lineTo(cx - 70, cy + 65)
        ..lineTo(cx - 70, cy),
      Path()
        ..moveTo(w, cy + 150)
        ..lineTo(cx + 110, cy + 150)
        ..lineTo(cx + 55, cy + 95)
        ..lineTo(cx + 55, cy),
    ];

    for (final path in traces) {
      canvas.drawPath(path, basePaint);
      for (final metric in path.computeMetrics()) {
        final len = metric.length;
        final segLen = len * 0.28;
        final start = (len + segLen) * progress - segLen;
        final s = start.clamp(0.0, len);
        final e = (start + segLen).clamp(0.0, len);
        if (e > s) {
          canvas.drawPath(metric.extractPath(s, e), pulsePaint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(_BackdropTracePainter oldDelegate) =>
      oldDelegate.progress != progress;
}

class PcbWorkingOverlay extends StatefulWidget {
  final VoidCallback onFinished;

  const PcbWorkingOverlay({super.key, required this.onFinished});

  @override
  State<PcbWorkingOverlay> createState() => _PcbWorkingOverlayState();
}

class _PcbWorkingOverlayState extends State<PcbWorkingOverlay>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;
  bool _fadingOut = false;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1350),
    )..forward();

    Future.delayed(const Duration(milliseconds: 1150), () {
      if (mounted) setState(() => _fadingOut = true);
    });
    Future.delayed(const Duration(milliseconds: 1450), () {
      if (mounted) widget.onFinished();
    });
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedOpacity(
      opacity: _fadingOut ? 0.0 : 1.0,
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOut,
      child: Container(
        color: const Color(0xFFF2F4F7).withValues(alpha: 0.96),
        alignment: Alignment.center,
        child: Container(
          width: 310,
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: const Color(0xFFE2E8F0)),
            boxShadow: const [
              BoxShadow(
                color: Color(0x180F172A),
                blurRadius: 28,
                offset: Offset(0, 14),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                height: 156,
                width: double.infinity,
                decoration: BoxDecoration(
                  color: const Color(0xFFF8FAFC),
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFE2E8F0)),
                ),
                child: AnimatedBuilder(
                  animation: _ctrl,
                  builder: (_, _) => CustomPaint(
                    painter: _PcbWorkingPainter(progress: _ctrl.value),
                  ),
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'TRACESYNC BOOTING',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 2.0,
                  color: Color(0xFF059669),
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Energizing your workspace',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.3,
                  color: Color(0xFF0F172A),
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Syncing boards, stages & live channels...',
                style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
              ),
              const SizedBox(height: 16),
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: AnimatedBuilder(
                  animation: _ctrl,
                  builder: (_, _) => LinearProgressIndicator(
                    value: Curves.easeOutCubic.transform(_ctrl.value),
                    minHeight: 5,
                    backgroundColor: const Color(0xFFE2E8F0),
                    valueColor: const AlwaysStoppedAnimation(Color(0xFF059669)),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PcbWorkingPainter extends CustomPainter {
  final double progress;

  _PcbWorkingPainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width * 0.5;
    final cy = size.height * 0.5;

    final dotPaint = Paint()..color = const Color(0xFFCBD5E1).withValues(alpha: 0.55);
    for (double x = 14; x < size.width; x += 18) {
      for (double y = 14; y < size.height; y += 18) {
        canvas.drawCircle(Offset(x, y), 1.1, dotPaint);
      }
    }

    final baseTrace = Paint()
      ..color = const Color(0xFFCBD5E1)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final activeTrace = Paint()
      ..color = const Color(0xFF10B981)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.8
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    final paths = <Path>[
      Path()
        ..moveTo(cx, cy)
        ..lineTo(cx - 54, cy)
        ..lineTo(cx - 78, cy - 26)
        ..lineTo(26, cy - 26),
      Path()
        ..moveTo(cx, cy)
        ..lineTo(cx - 54, cy)
        ..lineTo(cx - 78, cy + 26)
        ..lineTo(26, cy + 26),
      Path()
        ..moveTo(cx, cy)
        ..lineTo(cx + 54, cy)
        ..lineTo(cx + 78, cy - 26)
        ..lineTo(size.width - 26, cy - 26),
      Path()
        ..moveTo(cx, cy)
        ..lineTo(cx + 54, cy)
        ..lineTo(cx + 78, cy + 26)
        ..lineTo(size.width - 26, cy + 26),
      Path()
        ..moveTo(cx, cy)
        ..lineTo(cx, cy - 42)
        ..lineTo(cx - 18, 18),
      Path()
        ..moveTo(cx, cy)
        ..lineTo(cx, cy + 42)
        ..lineTo(cx + 18, size.height - 18),
    ];

    final padPoints = <Offset>[
      Offset(26, cy - 26),
      Offset(26, cy + 26),
      Offset(size.width - 26, cy - 26),
      Offset(size.width - 26, cy + 26),
      Offset(cx - 18, 18),
      Offset(cx + 18, size.height - 18),
    ];

    for (int i = 0; i < paths.length; i++) {
      final path = paths[i];
      canvas.drawPath(path, baseTrace);
      final staggered = ((progress * 1.45) - (i * 0.06)).clamp(0.0, 1.0);
      for (final metric in path.computeMetrics()) {
        final len = metric.length;
        final drawn = len * Curves.easeOutCubic.transform(staggered);
        if (drawn > 0) {
          canvas.drawPath(metric.extractPath(0, drawn), activeTrace);
          final tangent = metric.getTangentForOffset(drawn);
          if (tangent != null) {
            canvas.drawCircle(
              tangent.position,
              4.2,
              Paint()..color = const Color(0xFF10B981).withValues(alpha: 0.3),
            );
            canvas.drawCircle(
              tangent.position,
              2.4,
              Paint()..color = const Color(0xFF059669),
            );
          }
        }
      }
    }

    for (int i = 0; i < padPoints.length; i++) {
      final pt = padPoints[i];
      final lit = progress > (0.48 + i * 0.06);
      canvas.drawCircle(pt, 5.5, Paint()..color = const Color(0xFF0F172A));
      canvas.drawCircle(
        pt,
        3.0,
        Paint()
          ..color = lit
              ? (i == 3 ? const Color(0xFFF59E0B) : const Color(0xFF10B981))
              : const Color(0xFF475569),
      );
    }

    // IC pins
    final pinPaint = Paint()..color = const Color(0xFF94A3B8);
    for (int i = -1; i <= 1; i++) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: Offset(cx - 26, cy + i * 10.0), width: 6, height: 4),
          const Radius.circular(1),
        ),
        pinPaint,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: Offset(cx + 26, cy + i * 10.0), width: 6, height: 4),
          const Radius.circular(1),
        ),
        pinPaint,
      );
    }

    // Central MCU package
    final chipRect = RRect.fromRectAndRadius(
      Rect.fromCenter(center: Offset(cx, cy), width: 46, height: 46),
      const Radius.circular(11),
    );
    canvas.drawRRect(chipRect, Paint()..color = const Color(0xFF0F172A));

    // Inner TraceSync emblem
    final whiteStroke = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final greenStroke = Paint()
      ..color = const Color(0xFF10B981)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    canvas.drawPath(
      Path()
        ..moveTo(cx - 11, cy - 9)
        ..lineTo(cx + 2, cy - 9)
        ..lineTo(cx + 9, cy - 2)
        ..lineTo(cx + 9, cy + 10),
      whiteStroke,
    );
    canvas.drawPath(
      Path()
        ..moveTo(cx - 9, cy + 10)
        ..lineTo(cx - 9, cy + 1)
        ..lineTo(cx - 1, cy + 1)
        ..lineTo(cx + 3, cy + 5),
      greenStroke,
    );
    canvas.drawCircle(Offset(cx - 11, cy - 9), 2, Paint()..color = Colors.white);
    canvas.drawCircle(Offset(cx + 9, cy + 10), 2, Paint()..color = Colors.white);
    canvas.drawCircle(Offset(cx - 9, cy + 10), 2.1, Paint()..color = const Color(0xFF10B981));
    canvas.drawCircle(Offset(cx + 3, cy + 5), 2.1, Paint()..color = const Color(0xFF10B981));
  }

  @override
  bool shouldRepaint(_PcbWorkingPainter oldDelegate) =>
      oldDelegate.progress != progress;
}
