import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../ui/theme.dart';
import '../../ui/widgets/ledger_lines.dart';

/// Login/Register/MFA screens का एक जैसा ढाँचा:
/// बही वाला background, ऊपर serif heading, नीचे form।
class AuthScaffold extends StatelessWidget {
  final String eyebrow;
  final String title;
  final String? subtitle;
  final List<Widget> children;
  final Widget? bottom;

  const AuthScaffold({
    super.key,
    required this.eyebrow,
    required this.title,
    this.subtitle,
    required this.children,
    this.bottom,
  });

  @override
  Widget build(BuildContext context) {
    final List<Widget> header = [
      Text(eyebrow.toUpperCase(), style: Lx.eyebrow(color: Lx.green)),
      const SizedBox(height: 10),
      Text(title, style: Lx.display(40)),
    ];
    if (subtitle != null) {
      header.add(const SizedBox(height: 10));
      header.add(
        Text(subtitle!, style: Lx.text(15, color: Lx.muted, height: 1.5)),
      );
    }

    final List<Widget> body = [];
    for (int index = 0; index < children.length; index++) {
      body.add(
        children[index]
            .animate(delay: (120 + index * 60).ms)
            .fadeIn(duration: 380.ms)
            .slideY(begin: 0.12, curve: Lx.ease),
      );
    }

    return Scaffold(
      appBar: AppBar(backgroundColor: Colors.transparent),
      extendBodyBehindAppBar: true,
      body: Stack(
        children: [
          const Positioned.fill(
            child: Opacity(opacity: 0.55, child: LedgerLines()),
          ),
          SafeArea(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(60, 64, 24, 24),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              children: [
                Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: header,
                    )
                    .animate()
                    .fadeIn(duration: 420.ms)
                    .slideY(begin: 0.08, curve: Lx.ease),
                const SizedBox(height: 32),
                ...body,
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: bottom == null
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 0, 24, 12),
                child: bottom,
              ),
            ),
    );
  }
}
