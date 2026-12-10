import 'package:flutter/material.dart';

import '../theme.dart';

/// सफ़ेद card, हल्की छाया के साथ। ऊपर का हिस्सा (top) और नीचे का (bottom)
/// एक पतली लकीर से अलग दिखते हैं।
class TicketCard extends StatelessWidget {
  final Widget top;
  final Widget? bottom;
  final Color color;
  final EdgeInsets padding;

  /// पुराने code के लिए (अब इस्तेमाल नहीं होता)।
  final Color? notchColor;

  const TicketCard({
    super.key,
    required this.top,
    this.bottom,
    this.color = Lx.card,
    this.notchColor,
    this.padding = const EdgeInsets.all(20),
  });

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [Padding(padding: padding, child: top)];
    if (bottom != null) {
      children.add(const Divider(height: 1, indent: 20, endIndent: 20));
      children.add(Padding(padding: padding, child: bottom));
    }

    return Container(
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(20),
        boxShadow: Lx.softShadow(),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}
