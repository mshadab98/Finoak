import 'package:flutter/material.dart';

import '../theme.dart';

/// Finoak का निशान: एक "F" — ऊपर की बाँह स्याही से, और बीच की बाँह
/// बही की तीन brass लकीरों से बनी है (हिसाब-किताब वाली पहचान)।
class BrandMark extends StatelessWidget {
  final double size;
  final Color color;
  final Color background;

  const BrandMark({
    super.key,
    this.size = 44,
    this.color = Lx.paper,
    this.background = Lx.ink,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(size * 0.28),
      ),
      child: CustomPaint(painter: _MarkPainter(color)),
    );
  }
}

class _MarkPainter extends CustomPainter {
  final Color color;

  _MarkPainter(this.color);

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    final Paint stroke = Paint()
      ..color = color
      ..strokeWidth = w * 0.085
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    // F का खड़ा हिस्सा और ऊपर की बाँह
    final Path letter = Path()
      ..moveTo(w * 0.34, w * 0.76)
      ..lineTo(w * 0.34, w * 0.25)
      ..lineTo(w * 0.70, w * 0.25);
    canvas.drawPath(letter, stroke);

    // बीच की बाँह = बही की तीन लकीरें (brass रंग), छोटी होती हुई
    final Paint rule = Paint()
      ..color = Lx.brass
      ..strokeWidth = w * 0.05
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(
      Offset(w * 0.48, w * 0.42),
      Offset(w * 0.66, w * 0.42),
      rule,
    );
    canvas.drawLine(
      Offset(w * 0.48, w * 0.53),
      Offset(w * 0.60, w * 0.53),
      rule,
    );
    canvas.drawLine(
      Offset(w * 0.48, w * 0.64),
      Offset(w * 0.54, w * 0.64),
      rule,
    );
  }

  @override
  bool shouldRepaint(_MarkPainter old) {
    return old.color != color;
  }
}

/// निशान + "Finoak" नाम।
class BrandLockup extends StatelessWidget {
  final Color color;

  const BrandLockup({super.key, this.color = Lx.ink});

  @override
  Widget build(BuildContext context) {
    Color markBackground = Lx.ink;
    Color markColor = Lx.paper;
    if (color == Lx.paper) {
      markBackground = Lx.paper;
      markColor = Lx.ink;
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        BrandMark(size: 30, color: markColor, background: markBackground),
        const SizedBox(width: 10),
        Text('Finoak', style: Lx.display(26, color: color)),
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
    Color color = Lx.brass;
    Color background = Lx.brassSoft;
    if (onDark) {
      background = Lx.brass.withValues(alpha: 0.16);
      color = const Color(0xFFE2B865);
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
