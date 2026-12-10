import 'package:flutter/material.dart';

import '../theme.dart';

/// Status की गोली (chip): "Verified", "Pending", "Frozen"...
/// हल्का रंगीन background, उसी रंग का text और छोटा icon।
class Stamp extends StatelessWidget {
  final String text;
  final Color color;
  final double size;

  /// पुराने code के लिए — अब कोई animation/तिरछापन नहीं।
  final bool animate;
  final double angle;

  const Stamp({
    super.key,
    required this.text,
    required this.color,
    this.size = 13,
    this.animate = false,
    this.angle = 0,
  });

  @override
  Widget build(BuildContext context) {
    IconData icon = Icons.circle;
    double iconSize = 7;
    if (color == Lx.green) {
      icon = Icons.check_circle;
      iconSize = size + 1;
    }
    final double fontSize = size.clamp(11, 14).toDouble();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(100),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: iconSize, color: color),
          const SizedBox(width: 5),
          Text(
            text,
            style: Lx.text(fontSize, weight: FontWeight.w700, color: color),
          ),
        ],
      ),
    );
  }
}
