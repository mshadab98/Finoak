import 'package:flutter/material.dart';

import '../theme.dart';

/// Finoak का निशान: तिरछा "F" — दो नीली पट्टियाँ (gradient) और एक खड़ी डंडी।
/// [background] दिया हो तो निशान गोल-कोने वाले डिब्बे में बैठता है।
class BrandMark extends StatelessWidget {
  final double size;
  final Color? background;

  /// पुराने code के लिए (अब इस्तेमाल नहीं होता)।
  final Color? color;

  const BrandMark({super.key, this.size = 44, this.background, this.color});

  @override
  Widget build(BuildContext context) {
    final Widget mark = SizedBox(
      width: size,
      height: size,
      child: CustomPaint(painter: _MarkPainter()),
    );
    if (background == null) {
      return mark;
    }
    return Container(
      padding: EdgeInsets.all(size * 0.18),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(size * 0.3),
      ),
      child: mark,
    );
  }
}

class _MarkPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final Rect bounds = Offset.zero & size;
    final Paint paint = Paint()..shader = Lx.brandGradient.createShader(bounds);

    // ऊपर की लंबी पट्टी (तिरछी, गोल सिरे)
    final Path top = Path()
      ..moveTo(w * 0.30, w * 0.16)
      ..lineTo(w * 0.96, w * 0.16)
      ..quadraticBezierTo(w * 0.99, w * 0.16, w * 0.97, w * 0.20)
      ..lineTo(w * 0.86, w * 0.38)
      ..lineTo(w * 0.20, w * 0.38)
      ..close();
    canvas.drawPath(top, paint);

    // बीच की छोटी पट्टी
    final Path middle = Path()
      ..moveTo(w * 0.17, w * 0.46)
      ..lineTo(w * 0.70, w * 0.46)
      ..lineTo(w * 0.60, w * 0.64)
      ..lineTo(w * 0.07, w * 0.64)
      ..close();
    canvas.drawPath(middle, paint);

    // नीचे जाती डंडी
    final Path stem = Path()
      ..moveTo(w * 0.20, w * 0.38)
      ..lineTo(w * 0.36, w * 0.38)
      ..lineTo(w * 0.14, w * 0.86)
      ..quadraticBezierTo(w * 0.11, w * 0.90, w * 0.06, w * 0.88)
      ..lineTo(w * 0.04, w * 0.86)
      ..close();
    canvas.drawPath(stem, paint);
  }

  @override
  bool shouldRepaint(_MarkPainter old) {
    return false;
  }
}

/// निशान + "Finoak" नाम।
class BrandLockup extends StatelessWidget {
  final Color color;
  final double size;

  const BrandLockup({super.key, this.color = Lx.ink, this.size = 26});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        BrandMark(size: size * 1.15),
        SizedBox(width: size * 0.3),
        Text(
          'Finoak',
          style: Lx.text(
            size,
            weight: FontWeight.w800,
            color: color,
            spacing: -0.5,
          ),
        ),
      ],
    );
  }
}

/// "VIRTUAL BANKING SANDBOX" — हमेशा ईमानदारी से बताओ कि ये असली पैसा नहीं (Rule 16)।
class SandboxBadge extends StatelessWidget {
  final bool onDark;

  /// छोटी जगह (card) के लिए सिर्फ "SANDBOX"।
  final bool compact;

  const SandboxBadge({super.key, this.onDark = false, this.compact = false});

  @override
  Widget build(BuildContext context) {
    Color color = Lx.blue;
    Color background = Lx.blueSoft;
    if (onDark) {
      background = Colors.white.withValues(alpha: 0.12);
      color = const Color(0xFF9CC4FF);
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(100),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: color, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            compact ? 'SANDBOX' : 'VIRTUAL BANKING SANDBOX',
            style: Lx.eyebrow(color: color),
          ),
        ],
      ),
    );
  }
}
