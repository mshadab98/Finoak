import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/lx_button.dart';

/// App lock: biometric/PIN से खोलो।
class LockScreen extends StatefulWidget {
  const LockScreen({super.key});

  @override
  State<LockScreen> createState() => _LockScreenState();
}

class _LockScreenState extends State<LockScreen> {
  @override
  void initState() {
    super.initState();
    // Screen आते ही एक बार अपने आप माँगो
    WidgetsBinding.instance.addPostFrameCallback((_) {
      AppScope.read(context).unlock();
    });
  }

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    String name = '';
    if (app.user != null) {
      name = app.user!.firstName;
    }

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Lx.ink,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              children: [
                const Spacer(),
                const BrandMark(size: 72, color: Lx.ink, background: Lx.paper)
                    .animate(onPlay: (c) => c.repeat(reverse: true))
                    .scaleXY(
                      begin: 1,
                      end: 1.04,
                      duration: 1400.ms,
                      curve: Curves.easeInOut,
                    ),
                const SizedBox(height: 28),
                Text(
                  'Welcome back, $name',
                  style: Lx.display(34, color: Lx.paper),
                ),
                const SizedBox(height: 8),
                Text(
                  'Your ledger is locked',
                  style: Lx.text(15, color: Lx.paper.withValues(alpha: 0.6)),
                ),
                const Spacer(),
                _UnlockButton(onTap: app.unlock),
                const SizedBox(height: 10),
                LxButton(
                  label: 'Sign out',
                  style: LxButtonStyle.ghostOnDark,
                  onPressed: () => app.signOut(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _UnlockButton extends StatelessWidget {
  final VoidCallback onTap;

  const _UnlockButton({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Lx.paper,
      borderRadius: BorderRadius.circular(Lx.radius),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(Lx.radius),
        child: SizedBox(
          height: 56,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.fingerprint, color: Lx.ink),
              const SizedBox(width: 10),
              Text('Unlock', style: Lx.text(16, weight: FontWeight.w700)),
            ],
          ),
        ),
      ),
    );
  }
}
