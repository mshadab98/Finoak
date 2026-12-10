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
  /// सीधे "F" के कोने (0..1 में), घड़ी की दिशा में।
  static const List<List<double>> _points = [
    [0.26, 0.16],
    [0.86, 0.16],
    [0.86, 0.29],
    [0.39, 0.29],
    [0.39, 0.45],
    [0.72, 0.45],
    [0.72, 0.57],
    [0.39, 0.57],
    [0.39, 0.84],
    [0.26, 0.84],
  ];

  /// कितना तिरछा (italic) — ऊपर वाला हिस्सा दाईं ओर खिसकता है।
  static const double _slant = 0.24;

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final Path letter = Path();
    for (int index = 0; index < _points.length; index++) {
      final double x = _points[index][0];
      final double y = _points[index][1];
      // तिरछा करो: ऊपर (y छोटा) ज़्यादा दाईं ओर, बीच में कोई बदलाव नहीं
      final double slantedX = x + _slant * (0.5 - y) - 0.02;
      final Offset point = Offset(slantedX * w, y * w);
      if (index == 0) {
        letter.moveTo(point.dx, point.dy);
      } else {
        letter.lineTo(point.dx, point.dy);
      }
    }
    letter.close();

    final Rect bounds = Offset.zero & size;
    final Shader shader = Lx.brandGradient.createShader(bounds);
    final Paint fill = Paint()..shader = shader;
    // उसी रंग की पतली गोल लकीर — कोने हल्के गोल दिखते हैं
    final Paint soften = Paint()
      ..shader = shader
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.025
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(letter, fill);
    canvas.drawPath(letter, soften);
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
            weight: FontWeight.w700,
            color: color,
            spacing: -0.3,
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
