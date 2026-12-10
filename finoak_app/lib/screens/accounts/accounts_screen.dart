import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/stamp.dart';
import '../../ui/widgets/ticket_card.dart';
import '../kyc/kyc_screen.dart';

/// मेरे bank accounts: हर account एक रसीद जैसा card, और नया खोलने के buttons।
class AccountsScreen extends StatefulWidget {
  const AccountsScreen({super.key});

  @override
  State<AccountsScreen> createState() => _AccountsScreenState();
}

class _AccountsScreenState extends State<AccountsScreen> {
  List<BankAccount>? _accounts;
  String _kycLevel = 'NONE';
  String? _error;
  String? _opening;

  @override
  void initState() {
    super.initState();
    _load();
  }

  /// Accounts और KYC level एक साथ लाओ।
  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final api = AppScope.read(context).api;
      final List<BankAccount> accounts = await api.accounts();
      final KycOverview kyc = await api.kyc();
      if (mounted) {
        setState(() {
          _accounts = accounts;
          _kycLevel = kyc.approvedLevel;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  /// नया account खोलो।
  Future<void> _open(String type) async {
    setState(() => _opening = type);
    try {
      await AppScope.read(context).api.openAccount(type);
      if (!mounted) {
        return;
      }
      HapticFeedback.mediumImpact();
      showToast(context, '${_typeName(type)} opened');
      await _load();
    } catch (error) {
      if (mounted) {
        showToast(context, messageOf(error), error: true);
      }
    } finally {
      if (mounted) {
        setState(() => _opening = null);
      }
    }
  }

  Future<void> _openKyc() async {
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => const KycScreen()));
    _load();
  }

  void _showDetail(BankAccount account) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Lx.paper,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _AccountDetailSheet(accountId: account.id),
    );
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_error != null) {
      body = Center(
        child: ErrorRetry(message: _error!, onRetry: _load),
      );
    } else if (_accounts == null) {
      body = const Padding(
        padding: EdgeInsets.all(22),
        child: Column(
          children: [
            Shimmer(height: 180, radius: 18),
            SizedBox(height: 16),
            Shimmer(height: 180, radius: 18),
          ],
        ),
      );
    } else {
      body = _content(_accounts!);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Accounts')),
      body: RefreshIndicator(color: Lx.ink, onRefresh: _load, child: body),
    );
  }

  Widget _content(List<BankAccount> accounts) {
    final List<Widget> children = [];

    if (accounts.isEmpty) {
      children.add(
        LxCard(
          child: Column(
            children: [
              const Icon(
                Icons.account_balance_outlined,
                size: 34,
                color: Lx.muted,
              ),
              const SizedBox(height: 10),
              Text('No accounts yet', style: Lx.display(24)),
              const SizedBox(height: 6),
              Text(
                'Open a wallet or a savings account with virtual money.',
                textAlign: TextAlign.center,
                style: Lx.text(14, color: Lx.muted),
              ),
            ],
          ),
        ),
      );
    }

    for (final BankAccount account in accounts) {
      children.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: GestureDetector(
            onTap: () => _showDetail(account),
            child: _AccountCard(account: account),
          ),
        ),
      );
    }

    // ---------- नया account ----------
    final List<String> canOpen = [];
    for (final String type in [AccountType.wallet, AccountType.savings]) {
      if (!_hasOpen(accounts, type)) {
        canOpen.add(type);
      }
    }
    if (canOpen.isNotEmpty) {
      children.add(const SizedBox(height: 10));
      children.add(const SectionLabel('Open an account'));
    }
    for (final String type in canOpen) {
      final bool allowed = kycAllowsAccount(type, _kycLevel);
      String needs = 'Needs basic KYC';
      if (type == AccountType.savings) {
        needs = 'Needs full KYC';
      }
      children.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: LxButton(
            label: allowed
                ? 'Open ${_typeName(type)}'
                : '${_typeName(type)} · $needs',
            icon: allowed ? Icons.add : Icons.lock_outline,
            style: allowed ? LxButtonStyle.ink : LxButtonStyle.outline,
            loading: _opening == type,
            onPressed: allowed
                ? (_opening == null ? () => _open(type) : null)
                : _openKyc,
          ),
        ),
      );
    }

    final List<Widget> animated = [];
    for (int index = 0; index < children.length; index++) {
      animated.add(
        children[index]
            .animate(delay: (index * 40).ms)
            .fadeIn(duration: 350.ms),
      );
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(22, 12, 22, 120),
      children: animated,
    );
  }
}

/// क्या इस प्रकार का कोई खुला account पहले से है?
bool _hasOpen(List<BankAccount> accounts, String type) {
  for (final BankAccount account in accounts) {
    if (account.type == type && account.isOpen) {
      return true;
    }
  }
  return false;
}

/// Backend जैसा नियम: wallet के लिए MIN, savings के लिए FULL KYC।
bool kycAllowsAccount(String type, String approvedLevel) {
  if (approvedLevel == KycLevel.full) {
    return true;
  }
  if (type == AccountType.wallet && approvedLevel == KycLevel.min) {
    return true;
  }
  return false;
}

String _typeName(String type) {
  if (type == AccountType.savings) {
    return 'Savings account';
  }
  if (type == AccountType.wallet) {
    return 'Wallet';
  }
  return 'Merchant account';
}

/// Status का ठप्पा।
Widget _statusStamp(String status) {
  if (status == AccountStatus.frozen) {
    return const Stamp(
      text: 'Frozen',
      color: Lx.brass,
      size: 16,
      animate: false,
    );
  }
  if (status == AccountStatus.closed) {
    return const Stamp(
      text: 'Closed',
      color: Lx.muted,
      size: 16,
      animate: false,
    );
  }
  return const Stamp(text: 'Active', color: Lx.green, size: 16, animate: false);
}

/// एक account का card: प्रकार, balance, masked number।
class _AccountCard extends StatelessWidget {
  final BankAccount account;

  const _AccountCard({required this.account});

  @override
  Widget build(BuildContext context) {
    final List<Widget> bottom = [
      Row(
        children: [
          Expanded(
            child: Text(account.accountNumberMasked, style: Lx.mono(15)),
          ),
          Text(account.currency, style: Lx.eyebrow()),
        ],
      ),
    ];
    if (account.statusReason != null) {
      bottom.add(const SizedBox(height: 8));
      bottom.add(
        Text(account.statusReason!, style: Lx.text(13, color: Lx.muted)),
      );
    }

    return TicketCard(
      top: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _typeName(account.type).toUpperCase(),
                  style: Lx.eyebrow(color: Lx.green),
                ),
                const SizedBox(height: 8),
                Text(
                  formatMinor(account.balanceMinor, currency: account.currency),
                  style: Lx.display(30),
                ),
              ],
            ),
          ),
          _statusStamp(account.status),
        ],
      ),
      bottom: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: bottom,
      ),
    );
  }
}

/// नीचे से खुलने वाली detail: पूरा account number (copy के साथ)।
class _AccountDetailSheet extends StatefulWidget {
  final String accountId;

  const _AccountDetailSheet({required this.accountId});

  @override
  State<_AccountDetailSheet> createState() => _AccountDetailSheetState();
}

class _AccountDetailSheetState extends State<_AccountDetailSheet> {
  BankAccount? _account;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final BankAccount account = await AppScope.read(context).api
          .account(widget.accountId);
      if (mounted) {
        setState(() => _account = account);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  Future<void> _copy(String number) async {
    await Clipboard.setData(ClipboardData(text: number));
    if (mounted) {
      showToast(context, 'Account number copied');
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget content;
    if (_error != null) {
      content = Text(_error!, style: Lx.text(14, color: Lx.danger));
    } else if (_account == null) {
      content = const Shimmer(height: 120, radius: 14);
    } else {
      final BankAccount account = _account!;
      final String number =
          account.accountNumber ?? account.accountNumberMasked;
      final List<Widget> lines = [
        Text(
          _typeName(account.type).toUpperCase(),
          style: Lx.eyebrow(color: Lx.green),
        ),
        const SizedBox(height: 8),
        Text(
          formatMinor(account.balanceMinor, currency: account.currency),
          style: Lx.display(32),
        ),
        const SizedBox(height: 18),
        Text('ACCOUNT NUMBER', style: Lx.eyebrow()),
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(child: SelectableText(number, style: Lx.mono(18))),
            IconButton(
              tooltip: 'Copy',
              icon: const Icon(Icons.copy_rounded, size: 20),
              onPressed: () => _copy(number),
            ),
          ],
        ),
      ];
      if (account.openedAt != null) {
        lines.add(const SizedBox(height: 8));
        lines.add(
          Text(
            'Opened ${shortDate(account.openedAt!)}',
            style: Lx.text(13, color: Lx.muted),
          ),
        );
      }
      content = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: lines,
      );
    }

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(24, 24, 24, 16),
        child: content,
      ),
    );
  }
}
