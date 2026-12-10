import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';

/// Login/Register/MFA screens का एक जैसा ढाँचा:
/// ऊपर बीच में Finoak logo, फिर मोटा heading + छोटी line, नीचे form।
/// [dark] = navy background (login screen जैसा)।
class AuthScaffold extends StatelessWidget {
  final String eyebrow;
  final String title;
  final String? subtitle;
  final List<Widget> children;
  final Widget? bottom;
  final bool dark;

  /// Logo की जगह बड़ा icon (जैसे Verify Email पर ढाल)।
  final IconData? heroIcon;

  const AuthScaffold({
    super.key,
    required this.eyebrow,
    required this.title,
    this.subtitle,
    required this.children,
    this.bottom,
    this.dark = false,
    this.heroIcon,
  });

  @override
  Widget build(BuildContext context) {
    Color titleColor = Lx.ink;
    Color subtitleColor = Lx.muted;
    Color background = Lx.paper;
    if (dark) {
      titleColor = Colors.white;
      subtitleColor = Colors.white.withValues(alpha: 0.7);
      background = Lx.ink;
    }

    Widget hero = BrandLockup(size: 28, color: titleColor);
    if (heroIcon != null) {
      hero = _HeroIcon(icon: heroIcon!);
    }

    final List<Widget> header = [
      hero,
      const SizedBox(height: 28),
      Text(
        title.replaceAll('\n', ' '),
        textAlign: TextAlign.center,
        style: Lx.display(32, color: titleColor),
      ),
    ];
    if (subtitle != null) {
      header.add(const SizedBox(height: 8));
      header.add(
        Text(
          subtitle!,
          textAlign: TextAlign.center,
          style: Lx.text(14.5, color: subtitleColor, height: 1.5),
        ),
      );
    }

    final List<Widget> body = [];
    for (int index = 0; index < children.length; index++) {
      body.add(
        children[index]
            .animate(delay: (100 + index * 50).ms)
            .fadeIn(duration: 350.ms)
            .slideY(begin: 0.1, curve: Lx.ease),
      );
    }

    SystemUiOverlayStyle overlay = SystemUiOverlayStyle.dark;
    if (dark) {
      overlay = SystemUiOverlayStyle.light;
    }

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: overlay.copyWith(statusBarColor: Colors.transparent),
      child: Scaffold(
        backgroundColor: background,
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          foregroundColor: titleColor,
          systemOverlayStyle: overlay,
        ),
        extendBodyBehindAppBar: true,
        body: Stack(
          children: [
            if (dark) const Positioned.fill(child: _DarkGlow()),
            SafeArea(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(24, 48, 24, 24),
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                children: [
                  Column(children: header)
                      .animate()
                      .fadeIn(duration: 400.ms)
                      .slideY(begin: 0.06, curve: Lx.ease),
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
      ),
    );
  }
}

/// गोल नीली चमक के बीच बड़ा icon।
class _HeroIcon extends StatelessWidget {
  final IconData icon;

  const _HeroIcon({required this.icon});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 104,
      height: 104,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: Lx.brandGradient,
        boxShadow: [
          BoxShadow(
            color: Lx.blue.withValues(alpha: 0.35),
            blurRadius: 32,
            offset: const Offset(0, 12),
          ),
        ],
      ),
      child: Icon(icon, size: 50, color: Colors.white),
    );
  }
}

/// Dark screens के कोनों में हल्की नीली रोशनी।
class _DarkGlow extends StatelessWidget {
  const _DarkGlow();

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: RadialGradient(
          center: const Alignment(0.9, -0.9),
          radius: 1.2,
          colors: [
            Lx.blue.withValues(alpha: 0.35),
            Lx.ink.withValues(alpha: 0),
          ],
        ),
      ),
    );
  }
}
