import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/lx_button.dart';
import 'login_screen.dart';
import 'register_screen.dart';

/// पहली बार खुलने पर: 2 पन्नों का परिचय (onboarding)।
///  1. "Banking for the Digital World" + card वाली तस्वीर
///  2. तीन खूबियाँ + Get Started
class WelcomeScreen extends StatefulWidget {
  const WelcomeScreen({super.key});

  @override
  State<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends State<WelcomeScreen> {
  final PageController _pages = PageController();
  int _page = 0;
  static const int _pageCount = 2;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _next() {
    if (_page < _pageCount - 1) {
      _pages.nextPage(duration: Lx.calm, curve: Lx.ease);
    } else {
      _go(const RegisterScreen());
    }
  }

  /// आगे बढ़ते ही परिचय को "देखा हुआ" मान लो।
  void _go(Widget screen) {
    AppScope.read(context).markOnboardingSeen();
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
  }

  @override
  Widget build(BuildContext context) {
    final bool last = _page == _pageCount - 1;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(
        statusBarColor: Colors.transparent,
      ),
      child: Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: Column(
            children: [
              // ---------- ऊपर: logo + Skip ----------
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 12, 12, 0),
                child: Row(
                  children: [
                    const BrandLockup(size: 24),
                    const Spacer(),
                    TextButton(
                      onPressed: () => _go(const LoginScreen()),
                      child: Text(
                        'Sign In',
                        style: Lx.text(
                          14,
                          weight: FontWeight.w700,
                          color: Lx.blue,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // ---------- पन्ने ----------
              Expanded(
                child: PageView(
                  controller: _pages,
                  onPageChanged: (index) {
                    HapticFeedback.selectionClick();
                    setState(() => _page = index);
                  },
                  children: const [_IntroPage(), _FeaturesPage()],
                ),
              ),

              // ---------- नीचे: dots + button ----------
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 0, 24, 20),
                child: Column(
                  children: [
                    _Dots(count: _pageCount, active: _page),
                    const SizedBox(height: 22),
                    LxButton(
                      label: last ? 'Get Started' : 'Next',
                      icon: last ? null : Icons.arrow_forward,
                      onPressed: _next,
                    ),
                    const SizedBox(height: 6),
                    TextButton(
                      onPressed: () => _go(const LoginScreen()),
                      child: Text.rich(
                        TextSpan(
                          text: 'Already have an account?  ',
                          style: Lx.text(14, color: Lx.muted),
                          children: [
                            TextSpan(
                              text: 'Sign In',
                              style: Lx.text(
                                14,
                                weight: FontWeight.w700,
                                color: Lx.blue,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// पन्ना 1: तैरता हुआ virtual card + headline।
class _IntroPage extends StatelessWidget {
  const _IntroPage();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Expanded(child: Center(child: _CardIllustration())),
          Text('Banking for\nthe Digital World', style: Lx.display(38))
              .animate()
              .fadeIn(duration: 500.ms)
              .slideY(begin: 0.15, curve: Lx.ease),
          const SizedBox(height: 12),
          Text(
            'Open virtual banking accounts, transfer funds, make payments and manage your money securely.',
            style: Lx.text(15, color: Lx.muted, height: 1.5),
          ).animate(delay: 150.ms).fadeIn(duration: 500.ms),
          const SizedBox(height: 12),
          const SandboxBadge(),
          const SizedBox(height: 18),
        ],
      ),
    );
  }
}

/// नीली चमक के ऊपर तिरछा Finoak virtual card।
class _CardIllustration extends StatelessWidget {
  const _CardIllustration();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
          width: 280,
          height: 260,
          child: Stack(
            alignment: Alignment.center,
            children: [
              // पीछे की नीली रोशनी
              Container(
                width: 240,
                height: 240,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      Lx.blueBright.withValues(alpha: 0.35),
                      Lx.blue.withValues(alpha: 0),
                    ],
                  ),
                ),
              ),
              Transform.rotate(
                angle: -0.22,
                child: Container(
                  width: 250,
                  height: 156,
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: Lx.navyGradient,
                    borderRadius: BorderRadius.circular(22),
                    boxShadow: [
                      BoxShadow(
                        color: Lx.blueDeep.withValues(alpha: 0.4),
                        blurRadius: 36,
                        offset: const Offset(0, 18),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const BrandLockup(size: 17, color: Colors.white),
                          const Spacer(),
                          Icon(
                            Icons.contactless_outlined,
                            color: Colors.white.withValues(alpha: 0.85),
                          ),
                        ],
                      ),
                      const Spacer(),
                      Container(
                        width: 38,
                        height: 28,
                        decoration: BoxDecoration(
                          color: const Color(0xFFCFE0FF),
                          borderRadius: BorderRadius.circular(6),
                        ),
                      ),
                      const SizedBox(height: 14),
                      Text(
                        '••••  ••••  ••••  4821',
                        style: Lx.mono(15, color: Colors.white, spacing: 1),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        )
        .animate(onPlay: (controller) => controller.repeat(reverse: true))
        .moveY(begin: -6, end: 6, duration: 2600.ms, curve: Curves.easeInOut);
  }
}

/// पन्ना 2: तीन खूबियाँ।
class _FeaturesPage extends StatelessWidget {
  const _FeaturesPage();

  @override
  Widget build(BuildContext context) {
    final List<Widget> rows = [
      const _Feature(
        icon: Icons.verified_user_outlined,
        color: Lx.blue,
        title: 'Secure & Private',
        text: 'Bank-grade security with two-factor (MFA) protection.',
      ),
      const _Feature(
        icon: Icons.bolt_rounded,
        color: Lx.blueBright,
        title: 'Instant Payments',
        text: 'Transfer funds in real time, every rupee balanced.',
      ),
      const _Feature(
        icon: Icons.bar_chart_rounded,
        color: Lx.green,
        title: 'Virtual Accounts',
        text: 'Wallet and savings accounts with virtual money.',
      ),
    ];

    final List<Widget> animated = [];
    for (int index = 0; index < rows.length; index++) {
      animated.add(
        rows[index]
            .animate(delay: (index * 90).ms)
            .fadeIn(duration: 400.ms)
            .slideX(begin: 0.1, curve: Lx.ease),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(24, 32, 24, 0),
      children: [
        Text('Everything in\none secure app', style: Lx.display(34)),
        const SizedBox(height: 24),
        ...animated,
      ],
    );
  }
}

class _Feature extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String text;

  const _Feature({
    required this.icon,
    required this.color,
    required this.title,
    required this.text,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Lx.line),
        boxShadow: Lx.softShadow(),
      ),
      child: Row(
        children: [
          Container(
            width: 54,
            height: 54,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Icon(icon, color: color, size: 28),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Lx.text(16, weight: FontWeight.w800)),
                const SizedBox(height: 4),
                Text(text, style: Lx.text(13.5, color: Lx.muted, height: 1.4)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// पन्ने के dots: चालू वाला लंबा नीला।
class _Dots extends StatelessWidget {
  final int count;
  final int active;

  const _Dots({required this.count, required this.active});

  @override
  Widget build(BuildContext context) {
    final List<Widget> dots = [];
    for (int index = 0; index < count; index++) {
      final bool on = index == active;
      dots.add(
        AnimatedContainer(
          duration: Lx.quick,
          margin: const EdgeInsets.symmetric(horizontal: 4),
          width: on ? 22 : 8,
          height: 8,
          decoration: BoxDecoration(
            color: on ? Lx.blue : Lx.line,
            borderRadius: BorderRadius.circular(8),
          ),
        ),
      );
    }
    return Row(mainAxisAlignment: MainAxisAlignment.center, children: dots);
  }
}
