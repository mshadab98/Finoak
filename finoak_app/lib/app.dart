import 'dart:ui';

import 'package:flutter/material.dart';

import 'screens/auth/lock_screen.dart';
import 'screens/auth/welcome_screen.dart';
import 'screens/home/home_shell.dart';
import 'state/app_state.dart';
import 'ui/theme.dart';
import 'ui/widgets/brand.dart';

/// पूरा app।
class FinoakApp extends StatefulWidget {
  final AppState state;

  const FinoakApp({super.key, required this.state});

  @override
  State<FinoakApp> createState() => _FinoakAppState();
}

class _FinoakAppState extends State<FinoakApp> with WidgetsBindingObserver {
  final GlobalKey<NavigatorState> _navigator = GlobalKey<NavigatorState>();
  AuthPhase _lastPhase = AuthPhase.booting;

  /// App switcher में screen छुपाओ (balance/codes किसी को न दिखें)।
  bool _obscured = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.state.addListener(_onStateChanged);
    widget.state.restore();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    widget.state.removeListener(_onStateChanged);
    super.dispose();
  }

  /// Login खत्म / lock हुआ: ऊपर खुली हर screen बंद करो,
  /// ताकि पुरानी screens (जैसे recovery codes) पीछे न दिखें।
  void _onStateChanged() {
    final AuthPhase phase = widget.state.phase;
    if (phase != _lastPhase) {
      _lastPhase = phase;
      final NavigatorState? navigator = _navigator.currentState;
      if (navigator != null) {
        navigator.popUntil((route) => route.isFirst);
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState lifecycle) {
    widget.state.onLifecycleChanged(lifecycle);
    setState(() {
      _obscured = lifecycle != AppLifecycleState.resumed;
    });
  }

  @override
  Widget build(BuildContext context) {
    return AppScope(
      state: widget.state,
      child: MaterialApp(
        title: 'Finoak',
        debugShowCheckedModeBanner: false,
        theme: Lx.theme(),
        navigatorKey: _navigator,
        home: const _RootGate(),
        builder: (context, child) {
          return Stack(
            children: [
              ?child,
              IgnorePointer(
                ignoring: !_obscured,
                child: AnimatedOpacity(
                  opacity: _obscured ? 1 : 0,
                  duration: Lx.quick,
                  child: const _PrivacyShield(),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Phase देखकर सही screen: splash, welcome, lock या home।
class _RootGate extends StatelessWidget {
  const _RootGate();

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    Widget screen;
    if (app.phase == AuthPhase.booting) {
      screen = const _Splash();
    } else if (app.phase == AuthPhase.signedOut) {
      screen = const WelcomeScreen();
    } else if (app.phase == AuthPhase.locked) {
      screen = const LockScreen();
    } else {
      screen = const HomeShell();
    }
    return AnimatedSwitcher(
      duration: Lx.calm,
      switchInCurve: Lx.ease,
      child: KeyedSubtree(key: ValueKey(app.phase), child: screen),
    );
  }
}

class _Splash extends StatelessWidget {
  const _Splash();

  @override
  Widget build(BuildContext context) {
    // Navy splash: logo, नाम और tagline
    return Scaffold(
      backgroundColor: Lx.ink,
      body: Container(
        decoration: const BoxDecoration(gradient: Lx.navyGradient),
        alignment: Alignment.center,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const BrandMark(size: 84),
            const SizedBox(height: 18),
            Text('Finoak', style: Lx.display(52, color: Colors.white)),
            const SizedBox(height: 10),
            Text(
              'Digital Banking &\nPayment Platform',
              textAlign: TextAlign.center,
              style: Lx.text(
                16,
                color: Colors.white.withValues(alpha: 0.8),
                height: 1.45,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// धुंधला पर्दा + निशान।
class _PrivacyShield extends StatelessWidget {
  const _PrivacyShield();

  @override
  Widget build(BuildContext context) {
    return BackdropFilter(
      filter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
      child: Container(
        color: Lx.ink.withValues(alpha: 0.85),
        alignment: Alignment.center,
        child: const BrandMark(size: 64, background: Colors.white),
      ),
    );
  }
}
