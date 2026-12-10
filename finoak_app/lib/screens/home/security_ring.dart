import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../ui/theme.dart';

/// गोल ring जो 0 से progress तक भरता है।
class SecurityRing extends StatelessWidget {
  final double progress;
  final String label;
  final double size;

  const SecurityRing({
    super.key,
    required this.progress,
    required this.label,
    this.size = 64,
  });

  @override
  Widget build(BuildContext context) {
    Color color = Lx.brass;
    if (progress >= 1) {
      color = Lx.green;
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: progress),
      duration: const Duration(milliseconds: 1100),
      curve: Lx.ease,
      builder: (context, value, _) {
        return SizedBox(
          width: size,
          height: size,
          child: CustomPaint(
            painter: _RingPainter(value, color),
            child: Center(
              child: Text(label, style: Lx.mono(14, weight: FontWeight.w700)),
            ),
          ),
        );
      },
    );
  }
}

class _RingPainter extends CustomPainter {
  final double value;
  final Color color;

  _RingPainter(this.value, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    final Rect rect = Offset.zero & size;
    final Paint track = Paint()
      ..color = Lx.line
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6;
    final Paint arc = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 6;
    final Rect inner = rect.deflate(4);
    canvas.drawArc(inner, 0, math.pi * 2, false, track);
    canvas.drawArc(inner, -math.pi / 2, math.pi * 2 * value, false, arc);
  }

  @override
  bool shouldRepaint(_RingPainter old) {
    return old.value != value || old.color != color;
  }
}
