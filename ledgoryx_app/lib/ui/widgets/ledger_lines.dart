import 'package:flutter/material.dart';

import '../theme.dart';

/// बही-खाते जैसी लकीरें: हल्की नीली horizontal lines + बाईं तरफ़ लाल margin।
/// Background में बहुत हल्के से — पहचान बनती है, ध्यान नहीं भटकता।
class LedgerLines extends StatelessWidget {
  final Color lineColor;
  final Color marginColor;
  final double spacing;
  final bool showMargin;

  const LedgerLines({
    super.key,
    this.lineColor = Lx.rule,
    this.marginColor = Lx.margin,
    this.spacing = 28,
    this.showMargin = true,
  });

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: CustomPaint(
        size: Size.infinite,
        painter: _LedgerPainter(lineColor, marginColor, spacing, showMargin),
      ),
    );
  }
}

class _LedgerPainter extends CustomPainter {
  final Color lineColor;
  final Color marginColor;
  final double spacing;
  final bool showMargin;

  _LedgerPainter(
    this.lineColor,
    this.marginColor,
    this.spacing,
    this.showMargin,
  );

  @override
  void paint(Canvas canvas, Size size) {
    final Paint linePaint = Paint()
      ..color = lineColor
      ..strokeWidth = 1;
    double y = spacing;
    while (y < size.height) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), linePaint);
      y = y + spacing;
    }

    if (showMargin) {
      final Paint marginPaint = Paint()
        ..color = marginColor
        ..strokeWidth = 1.2;
      const double x = 40;
      canvas.drawLine(const Offset(x, 0), Offset(x, size.height), marginPaint);
      canvas.drawLine(
        const Offset(x + 4, 0),
        Offset(x + 4, size.height),
        marginPaint,
      );
    }
  }

  @override
  bool shouldRepaint(_LedgerPainter old) {
    return old.lineColor != lineColor || old.spacing != spacing;
  }
}
