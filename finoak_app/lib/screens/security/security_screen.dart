import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import 'change_password_screen.dart';
import 'code_sheet.dart';
import 'mfa_disable_screen.dart';
import 'mfa_setup_screen.dart';
import 'recovery_codes_screen.dart';
import 'sessions_screen.dart';

/// Security tab: two-step, app lock, devices, password।
class SecurityScreen extends StatefulWidget {
  const SecurityScreen({super.key});

  @override
  State<SecurityScreen> createState() => _SecurityScreenState();
}

class _SecurityScreenState extends State<SecurityScreen> {
  MfaStatus? _mfa;
  String? _error;
  bool _deviceLockAvailable = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final AppState app = AppScope.read(context);
    setState(() => _error = null);
    try {
      final MfaStatus mfa = await app.api.mfaStatus();
      final bool available = await app.canUseDeviceLock();
      if (mounted) {
        setState(() {
          _mfa = mfa;
          _deviceLockAvailable = available;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  Future<void> _push(Widget screen) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    _load();
  }

  /// MFA चालू है: नए codes या बंद करना।
  Future<void> _manageMfa() async {
    final String? choice = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Lx.paper,
      showDragHandle: true,
      builder: (sheetContext) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.only(left: 4, bottom: 8),
                  child: Text('Two-step sign-in', style: Lx.display(28)),
                ),
                LxRow(
                  icon: Icons.refresh,
                  title: 'New recovery codes',
                  subtitle: 'Old codes stop working immediately',
                  onTap: () => Navigator.pop(sheetContext, 'codes'),
                ),
                LxRow(
                  icon: Icons.no_encryption_gmailerrorred_outlined,
                  iconColor: Lx.danger,
                  iconBackground: Lx.dangerSoft,
                  title: 'Turn off two-step',
                  subtitle: 'Needs your password and a code',
                  onTap: () => Navigator.pop(sheetContext, 'disable'),
                ),
              ],
            ),
          ),
        );
      },
    );
    if (!mounted || choice == null) {
      return;
    }
    if (choice == 'disable') {
      await _push(const MfaDisableScreen());
      return;
    }
    await _regenerateCodes();
  }

  Future<void> _regenerateCodes() async {
    final AppState app = AppScope.read(context);
    final List<String>? codes = await showCodeSheet(
      context,
      title: 'Confirm with a code',
      message: 'Enter the current code from your authenticator app.',
      action: (code) => app.api.mfaRegenerateCodes(code),
    );
    if (codes == null || !mounted) {
      return;
    }
    await _push(RecoveryCodesScreen(codes: codes));
  }

  Future<void> _toggleLock(bool enabled) async {
    final bool ok = await AppScope.read(context).setBiometricLock(enabled);
    if (!ok && mounted) {
      showToast(
        context,
        'Couldn\'t confirm it\'s you. App lock unchanged.',
        error: true,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    final List<Widget> children = [
      Text('SECURITY', style: Lx.eyebrow(color: Lx.blue)),
      const SizedBox(height: 8),
      Text('Security & Login', style: Lx.display(36)),
      const SizedBox(height: 24),
    ];

    if (_error != null) {
      children.add(ErrorRetry(message: _error!, onRetry: _load));
    } else if (_mfa == null) {
      children.add(const Shimmer(height: 150, radius: 18));
      children.add(const SizedBox(height: 14));
      children.add(const Shimmer(height: 150, radius: 18));
    } else {
      final MfaStatus mfa = _mfa!;

      // ---------- Two-step ----------
      children.add(const SectionLabel('Sign-in'));
      final List<Widget> signIn = [];
      if (mfa.enrolled) {
        signIn.add(
          LxRow(
            icon: Icons.verified_user_outlined,
            iconColor: Lx.green,
            iconBackground: Lx.greenSoft,
            title: 'Two-step sign-in',
            subtitle: 'On · authenticator app',
            trailing: _Pill(
              text: 'ON',
              color: Lx.green,
              background: Lx.greenSoft,
            ),
            onTap: _manageMfa,
          ),
        );
        String codesLine = '${mfa.remainingRecoveryCodes} unused';
        if (mfa.remainingRecoveryCodes <= 2) {
          codesLine = 'Only ${mfa.remainingRecoveryCodes} left — make new ones';
        }
        signIn.add(
          LxRow(
            icon: Icons.key_outlined,
            title: 'Recovery codes',
            subtitle: codesLine,
            onTap: _regenerateCodes,
          ),
        );
      } else {
        signIn.add(
          LxRow(
            icon: Icons.gpp_maybe_outlined,
            iconColor: Lx.brass,
            iconBackground: Lx.brassSoft,
            title: 'Two-step sign-in',
            subtitle: 'Off · add a code from an authenticator app',
            trailing: _Pill(
              text: 'SET UP',
              color: Lx.paper,
              background: Lx.ink,
            ),
            onTap: () => _push(const MfaSetupScreen()),
          ),
        );
      }
      signIn.add(
        LxRow(
          icon: Icons.password_outlined,
          title: 'Password',
          subtitle: 'Changing it signs out every device',
          onTap: () => _push(const ChangePasswordScreen()),
        ),
      );
      children.add(
        LxCard(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          child: Column(children: signIn),
        ),
      );

      // ---------- यह phone ----------
      children.add(const SizedBox(height: 22));
      children.add(const SectionLabel('This phone'));
      String lockSubtitle = 'Fingerprint, face or screen lock after 60s away';
      if (!_deviceLockAvailable) {
        lockSubtitle = 'Set a screen lock on this phone to use this';
      }
      children.add(
        LxCard(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          child: Column(
            children: [
              LxRow(
                icon: Icons.fingerprint,
                title: 'App lock',
                subtitle: lockSubtitle,
                trailing: Switch(
                  value: app.biometricLockEnabled,
                  onChanged: _deviceLockAvailable ? _toggleLock : null,
                ),
              ),
              LxRow(
                icon: Icons.devices_outlined,
                title: 'Signed-in devices',
                subtitle: 'See and sign out sessions',
                onTap: () => _push(const SessionsScreen()),
              ),
            ],
          ),
        ),
      );
    }

    final List<Widget> animated = [];
    for (int index = 0; index < children.length; index++) {
      animated.add(
        children[index]
            .animate(delay: (index * 35).ms)
            .fadeIn(duration: 350.ms),
      );
    }

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        color: Lx.ink,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 18, 22, 120),
          children: animated,
        ),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  final String text;
  final Color color;
  final Color background;

  const _Pill({
    required this.text,
    required this.color,
    required this.background,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(100),
      ),
      child: Text(text, style: Lx.eyebrow(color: color)),
    );
  }
}
