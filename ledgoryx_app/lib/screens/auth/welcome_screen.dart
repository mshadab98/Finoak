import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/lx_button.dart';
import 'login_screen.dart';
import 'register_screen.dart';

/// पहली screen: गहरी स्याही वाला पन्ना, जिस पर बही की लकीरें एक-एक करके खिंचती हैं।
class WelcomeScreen extends StatefulWidget {
  const WelcomeScreen({super.key});

  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _lines = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1600),
  )..forward();

  @override
  void dispose() {
    _lines.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Lx.ink,
        body: Stack(
          children: [
            Positioned.fill(
              child: AnimatedBuilder(
                animation: _lines,
                builder: (context, _) {
                  return CustomPaint(painter: _DrawnLedger(_lines.value));
                },
              ),
            ),
            SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(28, 20, 28, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const BrandLockup(color: Lx.paper)
                        .animate()
                        .fadeIn(duration: 500.ms)
                        .slideX(begin: -0.08, curve: Lx.ease),
                    const Spacer(),
                    const SandboxBadge(onDark: true)
                        .animate(delay: 500.ms)
                        .fadeIn(),
                    const SizedBox(height: 18),
                    Text(
                          'Every rupee,\naccounted for.',
                          style: Lx.display(50, color: Lx.paper),
                        )
                        .animate(delay: 650.ms)
                        .fadeIn(duration: 700.ms)
                        .slideY(begin: 0.15, curve: Lx.ease),
                    const SizedBox(height: 14),
                    Text(
                      'A double-entry bank in your pocket. Practise with virtual money — every movement is balanced, signed and recorded.',
                      style: Lx.text(
                        15.5,
                        color: Lx.paper.withValues(alpha: 0.68),
                        height: 1.5,
                      ),
                    ).animate(delay: 850.ms).fadeIn(duration: 700.ms),
                    const SizedBox(height: 36),
                    _PaperButton(
                          label: 'Open an account',
                          onTap: () => _go(const RegisterScreen()),
                        )
                        .animate(delay: 1050.ms)
                        .fadeIn()
                        .slideY(begin: 0.3, curve: Lx.ease),
                    const SizedBox(height: 12),
                    LxButton(
                      label: 'I already have one',
                      style: LxButtonStyle.ghostOnDark,
                      onPressed: () => _go(const LoginScreen()),
                    ).animate(delay: 1150.ms).fadeIn(),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _go(Widget screen) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
  }
}

/// Paper रंग का बड़ा button (गहरे background पर)।
class _PaperButton extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const _PaperButton({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Lx.paper,
      borderRadius: BorderRadius.circular(Lx.radius),
      child: InkWell(
        borderRadius: BorderRadius.circular(Lx.radius),
        onTap: onTap,
        child: SizedBox(
          height: 56,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(label, style: Lx.text(16, weight: FontWeight.w700)),
              const SizedBox(width: 8),
              const Icon(Icons.arrow_forward, size: 18, color: Lx.ink),
            ],
          ),
        ),
      ),
    );
  }
}

/// लकीरें ऊपर से नीचे, बाएँ से दाएँ खिंचती हुई — जैसे कोई पेन से बही बना रहा हो।
class _DrawnLedger extends CustomPainter {
  final double progress;

  _DrawnLedger(this.progress);

  @override
  void paint(Canvas canvas, Size size) {
    final Paint line = Paint()
      ..color = Lx.paper.withValues(alpha: 0.06)
      ..strokeWidth = 1;
    const double spacing = 30;
    final int count = (size.height / spacing).ceil();

    for (int index = 0; index < count; index++) {
      // हर लकीर थोड़ी देर बाद शुरू होती है
      final double start = index / count * 0.6;
      double local = (progress - start) / 0.4;
      if (local < 0) {
        local = 0;
      }
      if (local > 1) {
        local = 1;
      }
      final double eased = Curves.easeOutCubic.transform(local);
      final double y = spacing * (index + 1);
      canvas.drawLine(Offset(0, y), Offset(size.width * eased, y), line);
    }

    // brass रंग की margin लकीर
    final Paint margin = Paint()
      ..color = Lx.brass.withValues(alpha: 0.35)
      ..strokeWidth = 1.2;
    final double height =
        size.height * Curves.easeInOutCubic.transform(progress);
    canvas.drawLine(const Offset(18, 0), Offset(18, height), margin);
  }

  @override
  bool shouldRepaint(_DrawnLedger old) {
    return old.progress != progress;
  }
}
