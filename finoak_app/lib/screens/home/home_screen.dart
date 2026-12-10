import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/stamp.dart';
import '../accounts/accounts_screen.dart';
import '../kyc/kyc_screen.dart';
import '../money/add_money_screen.dart';
import '../money/beneficiaries_screen.dart';
import '../money/send_money_screen.dart';
import '../money/transactions_screen.dart';
import 'security_ring.dart';

/// Home: नमस्ते, कुल balance वाला navy card, जल्दी वाले buttons,
/// मेरे accounts, KYC और security की हालत।
class HomeScreen extends StatefulWidget {
  final VoidCallback onOpenSecurity;
  final VoidCallback onOpenAccounts;

  const HomeScreen({
    super.key,
    required this.onOpenSecurity,
    required this.onOpenAccounts,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  KycOverview? _kyc;
  MfaStatus? _mfa;
  List<BankAccount> _accounts = [];
  List<MyTransaction> _recent = [];
  String? _error;
  bool _loading = true;
  bool _hideBalance = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// KYC, MFA और accounts एक साथ लाओ।
  Future<void> _load() async {
    final AppState app = AppScope.read(context);
    setState(() {
      _error = null;
    });
    try {
      final List<Object> results = await Future.wait<Object>([
        app.api.kyc(),
        app.api.mfaStatus(),
        app.api.accounts(),
        app.api.myTransactions(limit: 5),
      ]);
      if (!mounted) {
        return;
      }
      setState(() {
        _kyc = results[0] as KycOverview;
        _mfa = results[1] as MfaStatus;
        _accounts = results[2] as List<BankAccount>;
        _recent = (results[3] as MyTransactionPage).items;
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

  Future<void> _openKyc() async {
    await Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => const KycScreen()));
    _load();
  }

  /// किसी screen पर जाओ; लौटने पर home ताज़ा करो।
  Future<void> _push(Widget screen) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    _load();
  }

  /// Add Money: एक account हो तो सीधा, ज़्यादा हों तो चुनो।
  Future<void> _addMoney() async {
    final List<BankAccount> active = [];
    for (final BankAccount account in _accounts) {
      if (account.status == AccountStatus.active) {
        active.add(account);
      }
    }
    if (active.isEmpty) {
      showToast(context, 'Open an account first', error: true);
      widget.onOpenAccounts();
      return;
    }
    BankAccount? chosen = active.first;
    if (active.length > 1) {
      chosen = await showModalBottomSheet<BankAccount>(
        context: context,
        backgroundColor: Lx.card,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        builder: (sheetContext) {
          final List<Widget> rows = [];
          for (final BankAccount account in active) {
            rows.add(
              AccountTile(
                account: account,
                onTap: () => Navigator.of(sheetContext).pop(account),
              ),
            );
          }
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Add money to',
                    style: Lx.text(18, weight: FontWeight.w800),
                  ),
                  const SizedBox(height: 8),
                  ...rows,
                ],
              ),
            ),
          );
        },
      );
    }
    if (chosen != null && mounted) {
      await _push(AddMoneyScreen(account: chosen));
    }
  }

  /// खुले accounts का कुल balance (paise) — BigInt से, double नहीं।
  String _totalMinor() {
    BigInt total = BigInt.zero;
    for (final BankAccount account in _accounts) {
      if (account.isOpen) {
        total = total + BigInt.parse(account.balanceMinor);
      }
    }
    return total.toString();
  }

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    final AppUser? user = app.user;
    if (user == null) {
      return const SizedBox.shrink();
    }

    bool verified = false;
    if (_kyc != null && _kyc!.approvedLevel != KycLevel.none) {
      verified = true;
    }

    // ---------- ऊपर का navy हिस्सा ----------
    final Widget header = _Header(
      user: user,
      verified: verified,
      loading: _loading,
      totalMinor: _totalMinor(),
      accountCount: _openCount(),
      hidden: _hideBalance,
      onToggleHidden: () {
        HapticFeedback.selectionClick();
        setState(() => _hideBalance = !_hideBalance);
      },
    );

    final List<Widget> sections = [];

    // ---------- जल्दी वाले buttons ----------
    sections.add(
      _QuickActions(
        actions: [
          _QuickAction(
            icon: Icons.send_rounded,
            label: 'Send Money',
            color: Lx.blue,
            onTap: () => _push(const SendMoneyScreen()),
          ),
          _QuickAction(
            icon: Icons.add_circle_outline,
            label: 'Add Money',
            color: Lx.green,
            onTap: _addMoney,
          ),
          _QuickAction(
            icon: Icons.people_outline,
            label: 'Payees',
            color: Lx.brass,
            onTap: () => _push(const BeneficiariesScreen()),
          ),
          _QuickAction(
            icon: Icons.badge_outlined,
            label: 'KYC',
            color: Lx.blueDeep,
            onTap: _openKyc,
          ),
        ],
      ),
    );
    sections.add(const SizedBox(height: 24));

    if (_loading) {
      sections.add(const Shimmer(height: 150, radius: 18));
      sections.add(const SizedBox(height: 14));
      sections.add(const Shimmer(height: 110, radius: 18));
    } else if (_error != null) {
      sections.add(ErrorRetry(message: _error!, onRetry: _load));
    } else {
      // ---------- मेरे accounts ----------
      sections.add(
        _SectionHeader(
          title: 'My Accounts',
          action: 'View All',
          onAction: widget.onOpenAccounts,
        ),
      );
      sections.add(_accountsCard());
      sections.add(const SizedBox(height: 24));

      // ---------- हाल की transactions ----------
      if (_recent.isNotEmpty) {
        sections.add(
          _SectionHeader(
            title: 'Recent Activity',
            action: 'See All',
            onAction: () => _push(const TransactionsScreen()),
          ),
        );
        sections.add(TransactionList(items: _recent));
        sections.add(const SizedBox(height: 24));
      }

      // ---------- KYC + security ----------
      sections.add(const _SectionHeader(title: 'Your Profile'));
      sections.add(_KycCard(kyc: _kyc!, onTap: _openKyc));
      sections.add(const SizedBox(height: 14));
      sections.add(
        _SecurityHealth(
          mfaOn: _mfa!.enrolled,
          lockOn: app.biometricLockEnabled,
          verified: verified,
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

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
      ),
      child: RefreshIndicator(
        color: Lx.blue,
        backgroundColor: Lx.card,
        onRefresh: _load,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            header,
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 120),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: animated,
              ),
            ),
          ],
        ),
      ),
    );
  }

  int _openCount() {
    int count = 0;
    for (final BankAccount account in _accounts) {
      if (account.isOpen) {
        count = count + 1;
      }
    }
    return count;
  }

  /// पहले 3 accounts, या "अभी कोई account नहीं"।
  Widget _accountsCard() {
    if (_accounts.isEmpty) {
      return LxCard(
        onTap: widget.onOpenAccounts,
        child: Row(
          children: [
            const AccountIcon(type: AccountType.wallet),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Open your first account',
                    style: Lx.text(15, weight: FontWeight.w700),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Wallet or savings, with virtual money',
                    style: Lx.text(13, color: Lx.muted),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right, color: Lx.muted),
          ],
        ),
      );
    }

    final List<Widget> rows = [];
    int shown = 0;
    for (final BankAccount account in _accounts) {
      if (shown == 3) {
        break;
      }
      if (shown > 0) {
        rows.add(const Divider(height: 1));
      }
      rows.add(AccountTile(account: account, onTap: widget.onOpenAccounts));
      shown = shown + 1;
    }
    return LxCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Column(children: rows),
    );
  }
}

/// Navy हिस्सा: logo, नमस्ते, verified chip, कुल balance card।
class _Header extends StatelessWidget {
  final AppUser user;
  final bool verified;
  final bool loading;
  final String totalMinor;
  final int accountCount;
  final bool hidden;
  final VoidCallback onToggleHidden;

  const _Header({
    required this.user,
    required this.verified,
    required this.loading,
    required this.totalMinor,
    required this.accountCount,
    required this.hidden,
    required this.onToggleHidden,
  });

  @override
  Widget build(BuildContext context) {
    final double topInset = MediaQuery.of(context).padding.top;

    Widget status = Text(
      'Not verified',
      style: Lx.text(
        12.5,
        weight: FontWeight.w700,
        color: const Color(0xFFFFC266),
      ),
    );
    if (verified) {
      status = Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'Verified',
            style: Lx.text(
              12.5,
              weight: FontWeight.w700,
              color: const Color(0xFF4ADE80),
            ),
          ),
          const SizedBox(width: 4),
          const Icon(Icons.check_circle, size: 14, color: Color(0xFF4ADE80)),
        ],
      );
    }

    String amount = formatMinor(totalMinor);
    if (hidden) {
      amount = '₹ ••••••';
    }
    if (loading) {
      amount = '—';
    }

    String accountsLine = 'No accounts yet';
    if (accountCount == 1) {
      accountsLine = 'Across 1 account';
    } else if (accountCount > 1) {
      accountsLine = 'Across $accountCount accounts';
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 20),
      padding: EdgeInsets.fromLTRB(20, topInset + 12, 20, 22),
      decoration: const BoxDecoration(
        gradient: Lx.navyGradient,
        borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Center(child: BrandLockup(size: 22, color: Colors.white)),
          const SizedBox(height: 20),
          Row(
            children: [
              CircleAvatar(
                radius: 22,
                backgroundColor: Colors.white,
                child: Text(
                  user.initials,
                  style: Lx.text(15, weight: FontWeight.w800, color: Lx.ink),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Hello, ${user.firstName} 👋',
                      style: Lx.text(
                        18,
                        weight: FontWeight.w800,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        Text(
                          'Account: ',
                          style: Lx.text(
                            12.5,
                            color: Colors.white.withValues(alpha: 0.7),
                          ),
                        ),
                        status,
                      ],
                    ),
                  ],
                ),
              ),
              const SandboxBadge(onDark: true, compact: true),
            ],
          ),
          const SizedBox(height: 20),

          // ---------- कुल balance ----------
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(18, 16, 10, 18),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(
                      'Total Balance',
                      style: Lx.text(
                        13,
                        color: Colors.white.withValues(alpha: 0.75),
                      ),
                    ),
                    const Spacer(),
                    IconButton(
                      tooltip: hidden ? 'Show balance' : 'Hide balance',
                      visualDensity: VisualDensity.compact,
                      onPressed: onToggleHidden,
                      icon: Icon(
                        hidden
                            ? Icons.visibility_off_outlined
                            : Icons.visibility_outlined,
                        size: 20,
                        color: Colors.white.withValues(alpha: 0.85),
                      ),
                    ),
                  ],
                ),
                AnimatedSwitcher(
                  duration: Lx.quick,
                  child: Text(
                    amount,
                    key: ValueKey(amount),
                    style: Lx.mono(
                      32,
                      weight: FontWeight.w800,
                      color: Colors.white,
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  accountsLine,
                  style: Lx.text(12.5, color: const Color(0xFF7DD3FC)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// चार गोल-कोने वाले buttons वाली सफ़ेद पट्टी।
class _QuickActions extends StatelessWidget {
  final List<_QuickAction> actions;

  const _QuickActions({required this.actions});

  @override
  Widget build(BuildContext context) {
    final List<Widget> items = [];
    for (final _QuickAction action in actions) {
      items.add(Expanded(child: action));
    }
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
      decoration: BoxDecoration(
        color: Lx.card,
        borderRadius: BorderRadius.circular(20),
        boxShadow: Lx.softShadow(),
      ),
      child: Row(children: items),
    );
  }
}

class _QuickAction extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _QuickAction({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Column(
          children: [
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: color, size: 23),
            ),
            const SizedBox(height: 8),
            Text(label, style: Lx.text(12.5, weight: FontWeight.w700)),
          ],
        ),
      ),
    );
  }
}

/// Section का heading, दाईं तरफ़ "View All" जैसा link।
class _SectionHeader extends StatelessWidget {
  final String title;
  final String? action;
  final VoidCallback? onAction;

  const _SectionHeader({required this.title, this.action, this.onAction});

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [
      Expanded(
        child: Text(title, style: Lx.text(17, weight: FontWeight.w800)),
      ),
    ];
    if (action != null) {
      children.add(
        TextButton(
          onPressed: onAction,
          child: Text(
            action!,
            style: Lx.text(13.5, weight: FontWeight.w700, color: Lx.blue),
          ),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 6),
      child: SizedBox(height: 40, child: Row(children: children)),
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
      body = 'A reviewer is looking at your document. We\'ll update you soon.';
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
                Text('IDENTITY', style: Lx.eyebrow(color: Lx.blue)),
                const SizedBox(height: 8),
                Text(title, style: Lx.text(17, weight: FontWeight.w800)),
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
