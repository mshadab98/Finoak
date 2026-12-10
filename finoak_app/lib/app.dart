import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import 'screens/auth/lock_screen.dart';
import 'screens/auth/login_screen.dart';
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

/// Phase देखकर सही screen: welcome, lock या home।
/// ऐप खुलते समय ऊपर Finoak splash रहता है — कम से कम [_splashTime] तक,
/// फिर बड़ा होते हुए (zoom) धुंधला होकर हटता है और नीचे वाली screen
/// हल्का सा अंदर से बाहर आती है।
class _RootGate extends StatefulWidget {
  const _RootGate();

  @override
  State<_RootGate> createState() => _RootGateState();
}

class _RootGateState extends State<_RootGate> {
  static const Duration _splashTime = Duration(milliseconds: 2200);

  bool _minTimePassed = false;
  bool _splashGone = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer(_splashTime, () {
      if (mounted) {
        setState(() => _minTimePassed = true);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    Widget screen;
    if (app.phase == AuthPhase.booting) {
      // अभी पता नहीं login है या नहीं — splash के नीचे खाली navy
      screen = const ColoredBox(color: Lx.ink);
    } else if (app.phase == AuthPhase.signedOut) {
      // परिचय सिर्फ पहली बार; उसके बाद सीधा login
      if (app.onboardingSeen) {
        screen = const LoginScreen();
      } else {
        screen = const WelcomeScreen();
      }
    } else if (app.phase == AuthPhase.locked) {
      screen = const LockScreen();
    } else {
      screen = const HomeShell();
    }

    final Widget pages = AnimatedSwitcher(
      duration: Lx.calm,
      switchInCurve: Lx.ease,
      child: KeyedSubtree(key: ValueKey(app.phase), child: screen),
    );

    if (_splashGone) {
      return pages;
    }

    // Splash तभी हटे जब समय पूरा हो और ऐप तैयार हो
    final bool leaving = _minTimePassed && app.phase != AuthPhase.booting;

    return Stack(
      children: [
        // नीचे वाली screen: थोड़ी छोटी से पूरी (zoom-in) होती है
        AnimatedScale(
          scale: leaving ? 1 : 0.92,
          duration: const Duration(milliseconds: 700),
          curve: Curves.easeOutCubic,
          child: pages,
        ),
        IgnorePointer(
          ignoring: leaving,
          child: AnimatedOpacity(
            opacity: leaving ? 0 : 1,
            duration: const Duration(milliseconds: 600),
            curve: Curves.easeIn,
            onEnd: () {
              if (leaving) {
                setState(() => _splashGone = true);
              }
            },
            child: AnimatedScale(
              scale: leaving ? 1.35 : 1,
              duration: const Duration(milliseconds: 650),
              curve: Curves.easeInCubic,
              child: const _Splash(),
            ),
          ),
        ),
      ],
    );
  }
}

/// Navy splash: logo धीरे से बड़ा होकर आता है, फिर नाम और tagline।
class _Splash extends StatelessWidget {
  const _Splash();

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(gradient: Lx.navyGradient),
      alignment: Alignment.center,
      child: Stack(
        alignment: Alignment.center,
        children: [
          // पीछे नीली रोशनी, धीरे-धीरे साँस लेती हुई
          Container(
                width: 320,
                height: 320,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      Lx.blue.withValues(alpha: 0.35),
                      Lx.blue.withValues(alpha: 0),
                    ],
                  ),
                ),
              )
              .animate(onPlay: (controller) => controller.repeat(reverse: true))
              .scale(
                begin: const Offset(0.85, 0.85),
                end: const Offset(1.1, 1.1),
                duration: 1400.ms,
                curve: Curves.easeInOut,
              ),
          Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const BrandMark(size: 88)
                  .animate()
                  .fadeIn(duration: 500.ms)
                  .scale(
                    begin: const Offset(0.5, 0.5),
                    duration: 700.ms,
                    curve: Curves.easeOutBack,
                  ),
              const SizedBox(height: 18),
              Text('Finoak', style: Lx.display(52, color: Colors.white))
                  .animate(delay: 350.ms)
                  .fadeIn(duration: 500.ms)
                  .slideY(begin: 0.3, curve: Lx.ease),
              const SizedBox(height: 10),
              Text(
                'Digital Banking &\nPayment Platform',
                textAlign: TextAlign.center,
                style: Lx.text(
                  16,
                  color: Colors.white.withValues(alpha: 0.8),
                  height: 1.45,
                ),
              ).animate(delay: 650.ms).fadeIn(duration: 500.ms),
            ],
          ),
          // नीचे छोटी loading पट्टी
          Positioned(
            bottom: 70,
            child: SizedBox(
              width: 120,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(4),
                child: LinearProgressIndicator(
                  minHeight: 4,
                  color: Lx.blueBright,
                  backgroundColor: Colors.white.withValues(alpha: 0.12),
                ),
              ),
            ),
          ).animate(delay: 900.ms).fadeIn(duration: 400.ms),
        ],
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
