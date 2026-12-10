import 'package:flutter/material.dart';

import '../theme.dart';

/// रसीद जैसा card: दोनों तरफ़ आधे-गोल कटाव और बीच में बिंदुओं वाली लकीर।
/// ऊपर का हिस्सा (top) और नीचे का (bottom) अलग दिखते हैं।
class TicketCard extends StatelessWidget {
  final Widget top;
  final Widget? bottom;
  final Color color;
  final Color notchColor;
  final EdgeInsets padding;

  const TicketCard({
    super.key,
    required this.top,
    this.bottom,
    this.color = Lx.card,
    this.notchColor = Lx.paper,
    this.padding = const EdgeInsets.all(20),
  });

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [Padding(padding: padding, child: top)];
    if (bottom != null) {
      children.add(_Perforation(color: color, notchColor: notchColor));
      children.add(Padding(padding: padding, child: bottom));
    }

    return Container(
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: Lx.ink.withValues(alpha: 0.06),
            blurRadius: 24,
            offset: const Offset(0, 10),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}

class _Perforation extends StatelessWidget {
  final Color color;
  final Color notchColor;

  const _Perforation({required this.color, required this.notchColor});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 20,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned.fill(child: CustomPaint(painter: _DashPainter())),
          Positioned(left: -10, top: 0, child: _Notch(color: notchColor)),
          Positioned(right: -10, top: 0, child: _Notch(color: notchColor)),
        ],
      ),
    );
  }
}

class _Notch extends StatelessWidget {
  final Color color;

  const _Notch({required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 20,
      height: 20,
      decoration: BoxDecoration(color: color, shape: BoxShape.circle),
    );
  }
}

class _DashPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final Paint paint = Paint()
      ..color = Lx.line
      ..strokeWidth = 1.4
      ..strokeCap = StrokeCap.round;
    const double dash = 5;
    const double gap = 5;
    double x = 18;
    final double y = size.height / 2;
    while (x < size.width - 18) {
      canvas.drawLine(Offset(x, y), Offset(x + dash, y), paint);
      x = x + dash + gap;
    }
  }

  @override
  bool shouldRepaint(_DashPainter old) {
    return false;
  }
}
