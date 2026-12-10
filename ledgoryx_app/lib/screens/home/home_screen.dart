import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/ledger_lines.dart';
import '../../ui/widgets/stamp.dart';
import '../kyc/kyc_screen.dart';
import 'security_ring.dart';

const List<String> _weekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

/// Home: नमस्ते, बही-card, KYC की हालत और security की सेहत।
class HomeScreen extends StatefulWidget {
  final VoidCallback onOpenSecurity;

  const HomeScreen({super.key, required this.onOpenSecurity});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  KycOverview? _kyc;
  MfaStatus? _mfa;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// KYC और MFA की हालत एक साथ लाओ।
  Future<void> _load() async {
    final AppState app = AppScope.read(context);
    setState(() {
      _error = null;
    });
    try {
      final List<Object> results = await Future.wait<Object>([
        app.api.kyc(),
        app.api.mfaStatus(),
      ]);
      if (!mounted) {
        return;
      }
      setState(() {
        _kyc = results[0] as KycOverview;
        _mfa = results[1] as MfaStatus;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _error = messageOf(error);
        _loading = false;
      });
    }
  }

  String _greeting() {
    final int hour = DateTime.now().hour;
    if (hour < 12) {
      return 'Good morning';
    }
    if (hour < 17) {
      return 'Good afternoon';
    }
    return 'Good evening';
  }

  Future<void> _openKyc() async {
    await Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => const KycScreen()));
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    final AppUser? user = app.user;
    if (user == null) {
      return const SizedBox.shrink();
    }
    final DateTime now = DateTime.now();
    final String dateLine = '${_weekdays[now.weekday - 1]}, ${shortDate(now)}';

    final List<Widget> sections = [];

    // ---------- नमस्ते ----------
    sections.add(
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(dateLine.toUpperCase(), style: Lx.eyebrow()),
                const SizedBox(height: 8),
                Text(
                  '${_greeting()},\n${user.firstName}.',
                  style: Lx.display(40),
                ),
              ],
            ),
          ),
          _Avatar(initials: user.initials),
        ],
      ),
    );
    sections.add(const SizedBox(height: 24));

    // ---------- बही card ----------
    sections.add(_LedgerCard(user: user, kyc: _kyc));
    sections.add(const SizedBox(height: 26));

    // ---------- KYC + security ----------
    if (_loading) {
      sections.add(const SectionLabel('Your file'));
      sections.add(const Shimmer(height: 120, radius: 18));
      sections.add(const SizedBox(height: 14));
      sections.add(const Shimmer(height: 96, radius: 18));
    } else if (_error != null) {
      sections.add(ErrorRetry(message: _error!, onRetry: _load));
    } else {
      sections.add(const SectionLabel('Your file'));
      sections.add(_KycCard(kyc: _kyc!, onTap: _openKyc));
      sections.add(const SizedBox(height: 14));
      sections.add(
        _SecurityHealth(
          mfaOn: _mfa!.enrolled,
          lockOn: app.biometricLockEnabled,
          verified: _kyc!.approvedLevel != KycLevel.none,
          onTap: widget.onOpenSecurity,
        ),
      );
    }

    final List<Widget> animated = [];
    for (int index = 0; index < sections.length; index++) {
      animated.add(
        sections[index]
            .animate(delay: (index * 45).ms)
            .fadeIn(duration: 380.ms)
            .slideY(begin: 0.06, curve: Lx.ease),
      );
    }

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        color: Lx.ink,
        backgroundColor: Lx.card,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 18, 22, 120),
          children: animated,
        ),
      ),
    );
  }
}

class _Avatar extends StatelessWidget {
  final String initials;

  const _Avatar({required this.initials});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 46,
      height: 46,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: Lx.brassSoft,
        shape: BoxShape.circle,
        border: Border.all(color: Lx.brass.withValues(alpha: 0.4)),
      ),
      child: Text(initials, style: Lx.display(20, color: Lx.ink)),
    );
  }
}

/// गहरा बही-card: असली पैसे का दिखावा नहीं — account KYC के बाद खुलेगा।
class _LedgerCard extends StatelessWidget {
  final AppUser user;
  final KycOverview? kyc;

  const _LedgerCard({required this.user, required this.kyc});

  @override
  Widget build(BuildContext context) {
    String status = 'Checking your file…';
    if (kyc != null) {
      if (kyc!.approvedLevel == KycLevel.none) {
        status = 'Your first account opens once your identity is verified.';
      } else {
        status = 'Identity verified. Accounts are being prepared for you.';
      }
    }
    String since = '';
    if (user.createdAt != null) {
      since = 'SINCE ${shortDate(user.createdAt!).toUpperCase()}';
    }

    return ClipRRect(
      borderRadius: BorderRadius.circular(24),
      child: Container(
        height: 210,
        color: Lx.ink,
        child: Stack(
          children: [
            Positioned.fill(
              child: LedgerLines(
                lineColor: Lx.paper.withValues(alpha: 0.05),
                marginColor: Lx.brass.withValues(alpha: 0.35),
                spacing: 26,
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(60, 20, 20, 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        'VIRTUAL BALANCE',
                        style: Lx.eyebrow(
                          color: Lx.paper.withValues(alpha: 0.55),
                        ),
                      ),
                      const Spacer(),
                      const SandboxBadge(onDark: true, compact: true),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(
                        '₹',
                        style: Lx.display(
                          30,
                          color: Lx.paper.withValues(alpha: 0.5),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text('—', style: Lx.display(46, color: Lx.paper)),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    status,
                    style: Lx.text(13, color: Lx.paper.withValues(alpha: 0.65)),
                  ),
                  const Spacer(),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          user.fullName.toUpperCase(),
                          overflow: TextOverflow.ellipsis,
                          style: Lx.mono(
                            12,
                            color: Lx.paper.withValues(alpha: 0.8),
                            spacing: 1.2,
                          ),
                        ),
                      ),
                      Text(
                        since,
                        style: Lx.mono(
                          11,
                          color: Lx.paper.withValues(alpha: 0.45),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// KYC की हालत, ठप्पे के साथ।
class _KycCard extends StatelessWidget {
  final KycOverview kyc;
  final VoidCallback onTap;

  const _KycCard({required this.kyc, required this.onTap});

  @override
  Widget build(BuildContext context) {
    String title = 'Verify your identity';
    String body =
        'Upload a dummy ID to unlock your first account. Takes two minutes.';
    Widget badge = const Icon(Icons.arrow_forward, color: Lx.ink);

    final KycRequestInfo? latest = kyc.latestRequest;
    if (kyc.approvedLevel == KycLevel.full) {
      title = 'Fully verified';
      body = 'Your identity file is complete.';
      badge = const Stamp(text: 'Verified', color: Lx.green, size: 12);
    } else if (latest != null && latest.status == KycRequestStatus.pending) {
      title = 'Under review';
      body = 'A reviewer is looking at your document. We\'ll stamp it soon.';
      badge = const Stamp(text: 'Pending', color: Lx.brass, size: 12);
    } else if (kyc.approvedLevel == KycLevel.min) {
      title = 'Basic KYC approved';
      body = 'Complete full KYC to raise your limits.';
      badge = const Stamp(text: 'Basic', color: Lx.green, size: 12);
    } else if (latest != null && latest.status == KycRequestStatus.rejected) {
      title = 'Needs another look';
      body = 'Your last document was returned. Tap to see why and resubmit.';
      badge = const Stamp(text: 'Returned', color: Lx.danger, size: 12);
    }

    return LxCard(
      onTap: onTap,
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('IDENTITY', style: Lx.eyebrow(color: Lx.green)),
                const SizedBox(height: 8),
                Text(title, style: Lx.display(26)),
                const SizedBox(height: 6),
                Text(body, style: Lx.text(13.5, color: Lx.muted, height: 1.45)),
              ],
            ),
          ),
          const SizedBox(width: 12),
          badge,
        ],
      ),
    );
  }
}

/// Security की सेहत: 3 जाँच, घूमता हुआ ring।
class _SecurityHealth extends StatelessWidget {
  final bool mfaOn;
  final bool lockOn;
  final bool verified;
  final VoidCallback onTap;

  const _SecurityHealth({
    required this.mfaOn,
    required this.lockOn,
    required this.verified,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    int done = 0;
    if (mfaOn) {
      done = done + 1;
    }
    if (lockOn) {
      done = done + 1;
    }
    if (verified) {
      done = done + 1;
    }

    return LxCard(
      onTap: onTap,
      child: Row(
        children: [
          SecurityRing(progress: done / 3, label: '$done/3'),
          const SizedBox(width: 18),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Account protection',
                  style: Lx.text(16, weight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                _Check(label: 'Two-step sign-in', done: mfaOn),
                _Check(label: 'App lock', done: lockOn),
                _Check(label: 'Identity verified', done: verified),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Check extends StatelessWidget {
  final String label;
  final bool done;

  const _Check({required this.label, required this.done});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 3),
      child: Row(
        children: [
          Icon(
            done ? Icons.check_circle : Icons.radio_button_unchecked,
            size: 15,
            color: done ? Lx.green : Lx.muted,
          ),
          const SizedBox(width: 8),
          Text(label, style: Lx.text(13, color: done ? Lx.ink : Lx.muted)),
        ],
      ),
    );
  }
}
