import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/stamp.dart';
import '../kyc/kyc_screen.dart';
import '../money/add_money_screen.dart';
import '../merchant/merchant_screen.dart';
import 'statement_screen.dart';

/// My Accounts: ऊपर filter (All / Wallet / Savings), accounts की list,
/// और नीचे "Open New Account"।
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

  /// null = सब; वरना AccountType.wallet / savings।
  String? _filter;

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
      showToast(context, '${accountTypeName(type)} opened');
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
      backgroundColor: Lx.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _AccountDetailSheet(accountId: account.id),
    ).then((_) => _load());
  }

  /// "Open New Account" sheet: कौन सा account खोलना है।
  void _showOpenSheet() {
    final List<BankAccount> accounts = _accounts ?? [];
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Lx.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) {
        final List<Widget> options = [];
        for (final String type in [AccountType.wallet, AccountType.savings]) {
          options.add(
            _OpenOption(
              type: type,
              alreadyOpen: _hasOpen(accounts, type),
              allowed: kycAllowsAccount(type, _kycLevel),
              onOpen: () {
                Navigator.of(sheetContext).pop();
                _open(type);
              },
              onKyc: () {
                Navigator.of(sheetContext).pop();
                _openKyc();
              },
            ),
          );
        }
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Open New Account',
                  style: Lx.text(19, weight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                Text(
                  'Virtual money only. One account of each type.',
                  style: Lx.text(13.5, color: Lx.muted),
                ),
                const SizedBox(height: 16),
                ...options,
              ],
            ),
          ),
        );
      },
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
        padding: EdgeInsets.all(20),
        child: Column(
          children: [
            Shimmer(height: 44, radius: 22),
            SizedBox(height: 16),
            Shimmer(height: 220, radius: 18),
          ],
        ),
      );
    } else {
      body = _content(_accounts!);
    }

    Widget? bottom;
    if (_accounts != null) {
      bottom = SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 84),
          child: LxButton(
            label: 'Open New Account',
            icon: Icons.add,
            style: LxButtonStyle.outline,
            loading: _opening != null,
            onPressed: _opening == null ? _showOpenSheet : null,
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('My Accounts')),
      body: RefreshIndicator(color: Lx.blue, onRefresh: _load, child: body),
      bottomNavigationBar: bottom,
    );
  }

  Widget _content(List<BankAccount> accounts) {
    // ---------- Filter ----------
    int walletCount = 0;
    int savingsCount = 0;
    for (final BankAccount account in accounts) {
      if (account.type == AccountType.wallet) {
        walletCount = walletCount + 1;
      } else if (account.type == AccountType.savings) {
        savingsCount = savingsCount + 1;
      }
    }
    final Widget filters = _FilterBar(
      selected: _filter,
      allCount: accounts.length,
      walletCount: walletCount,
      savingsCount: savingsCount,
      onChanged: (value) {
        HapticFeedback.selectionClick();
        setState(() => _filter = value);
      },
    );

    final List<BankAccount> shown = [];
    for (final BankAccount account in accounts) {
      if (_filter == null || account.type == _filter) {
        shown.add(account);
      }
    }

    final List<Widget> children = [filters, const SizedBox(height: 16)];

    if (shown.isEmpty) {
      children.add(
        LxCard(
          child: Column(
            children: [
              const Icon(
                Icons.account_balance_outlined,
                size: 36,
                color: Lx.blue,
              ),
              const SizedBox(height: 10),
              Text(
                'No accounts yet',
                style: Lx.text(17, weight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              Text(
                'Open a wallet or a savings account with virtual money.',
                textAlign: TextAlign.center,
                style: Lx.text(13.5, color: Lx.muted),
              ),
            ],
          ),
        ),
      );
    } else {
      final List<Widget> rows = [];
      for (final BankAccount account in shown) {
        if (rows.isNotEmpty) {
          rows.add(const Divider(height: 1));
        }
        rows.add(
          AccountTile(account: account, onTap: () => _showDetail(account)),
        );
      }
      children.add(
        LxCard(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Column(children: rows),
        ),
      );
    }

    final List<Widget> animated = [];
    for (int index = 0; index < children.length; index++) {
      animated.add(
        children[index]
            .animate(delay: (index * 40).ms)
            .fadeIn(duration: 300.ms),
      );
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 40),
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

/// Account का दिखने वाला नाम।
String accountTypeName(String type) {
  if (type == AccountType.savings) {
    return 'Savings';
  }
  if (type == AccountType.wallet) {
    return 'Wallet';
  }
  return 'Merchant';
}

/// Status की गोली।
Widget accountStatusChip(String status) {
  if (status == AccountStatus.frozen) {
    return const Stamp(text: 'Frozen', color: Lx.brass);
  }
  if (status == AccountStatus.closed) {
    return const Stamp(text: 'Closed', color: Lx.muted);
  }
  return const Stamp(text: 'Active', color: Lx.green);
}

/// Account के प्रकार का icon (हल्के रंग के डिब्बे में)।
class AccountIcon extends StatelessWidget {
  final String type;

  const AccountIcon({super.key, required this.type});

  @override
  Widget build(BuildContext context) {
    IconData icon = Icons.account_balance_wallet_outlined;
    Color color = Lx.blue;
    if (type == AccountType.savings) {
      icon = Icons.account_balance_outlined;
      color = Lx.green;
    } else if (type == AccountType.merchant) {
      icon = Icons.storefront_outlined;
      color = Lx.brass;
    }
    return Container(
      width: 44,
      height: 44,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Icon(icon, color: color, size: 22),
    );
  }
}

/// List की एक row: icon, नाम + masked number, दाईं तरफ़ balance।
class AccountTile extends StatelessWidget {
  final BankAccount account;
  final VoidCallback? onTap;

  const AccountTile({super.key, required this.account, this.onTap});

  @override
  Widget build(BuildContext context) {
    final String lastFour = account.accountNumberMasked.substring(
      account.accountNumberMasked.length - 4,
    );

    final List<Widget> right = [
      Text(
        formatMinor(account.balanceMinor, currency: account.currency),
        style: Lx.mono(15, weight: FontWeight.w800),
      ),
    ];
    if (account.status != AccountStatus.active) {
      right.add(const SizedBox(height: 4));
      right.add(accountStatusChip(account.status));
    }

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            AccountIcon(type: account.type),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    accountTypeName(account.type),
                    style: Lx.text(15, weight: FontWeight.w700),
                  ),
                  const SizedBox(height: 2),
                  Text('•••• $lastFour', style: Lx.text(13, color: Lx.muted)),
                ],
              ),
            ),
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: right),
          ],
        ),
      ),
    );
  }
}

/// All / Wallet / Savings की गोलियाँ।
class _FilterBar extends StatelessWidget {
  final String? selected;
  final int allCount;
  final int walletCount;
  final int savingsCount;
  final ValueChanged<String?> onChanged;

  const _FilterBar({
    required this.selected,
    required this.allCount,
    required this.walletCount,
    required this.savingsCount,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Lx.card,
        borderRadius: BorderRadius.circular(100),
        border: Border.all(color: Lx.line),
      ),
      child: Row(
        children: [
          _chip('All ($allCount)', null),
          _chip('Wallet ($walletCount)', AccountType.wallet),
          _chip('Savings ($savingsCount)', AccountType.savings),
        ],
      ),
    );
  }

  Widget _chip(String label, String? value) {
    final bool on = selected == value;
    return Expanded(
      child: GestureDetector(
        onTap: () => onChanged(value),
        child: AnimatedContainer(
          duration: Lx.quick,
          height: 38,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            gradient: on ? Lx.brandGradient : null,
            borderRadius: BorderRadius.circular(100),
          ),
          child: Text(
            label,
            style: Lx.text(
              13,
              weight: FontWeight.w700,
              color: on ? Colors.white : Lx.muted,
            ),
          ),
        ),
      ),
    );
  }
}

/// Open sheet का एक विकल्प।
class _OpenOption extends StatelessWidget {
  final String type;
  final bool alreadyOpen;
  final bool allowed;
  final VoidCallback onOpen;
  final VoidCallback onKyc;

  const _OpenOption({
    required this.type,
    required this.alreadyOpen,
    required this.allowed,
    required this.onOpen,
    required this.onKyc,
  });

  @override
  Widget build(BuildContext context) {
    String subtitle = 'Everyday spending · needs basic KYC';
    if (type == AccountType.savings) {
      subtitle = 'Save and grow · needs full KYC';
    }
    Widget trailing = const Icon(Icons.chevron_right, color: Lx.muted);
    VoidCallback? onTap = onOpen;
    if (alreadyOpen) {
      trailing = const Stamp(text: 'Opened', color: Lx.green);
      onTap = null;
    } else if (!allowed) {
      trailing = const Stamp(text: 'Complete KYC', color: Lx.brass);
      onTap = onKyc;
    }

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: LxCard(
        onTap: onTap,
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            AccountIcon(type: type),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    accountTypeName(type),
                    style: Lx.text(15, weight: FontWeight.w700),
                  ),
                  const SizedBox(height: 2),
                  Text(subtitle, style: Lx.text(12.5, color: Lx.muted)),
                ],
              ),
            ),
            trailing,
          ],
        ),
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
        Row(
          children: [
            AccountIcon(type: account.type),
            const SizedBox(width: 12),
            Text(
              accountTypeName(account.type),
              style: Lx.text(17, weight: FontWeight.w800),
            ),
            const Spacer(),
            accountStatusChip(account.status),
          ],
        ),
        const SizedBox(height: 16),
        Text(
          formatMinor(account.balanceMinor, currency: account.currency),
          style: Lx.mono(30, weight: FontWeight.w800),
        ),
        const SizedBox(height: 18),
        Text('Account number', style: Lx.text(13, color: Lx.muted)),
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
      // ---------- Add Money / Statement ----------
      lines.add(const SizedBox(height: 18));
      final List<Widget> actions = [];
      if (account.status == AccountStatus.active) {
        actions.add(
          Expanded(
            child: LxButton(
              label: 'Add Money',
              icon: Icons.add,
              onPressed: () {
                Navigator.of(context).pop();
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => AddMoneyScreen(account: account),
                  ),
                );
              },
            ),
          ),
        );
        actions.add(const SizedBox(width: 10));
      }
      actions.add(
        Expanded(
          child: LxButton(
            label: 'Statement',
            icon: Icons.receipt_long_outlined,
            style: LxButtonStyle.outline,
            onPressed: () {
              Navigator.of(context).pop();
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => StatementScreen(account: account),
                ),
              );
            },
          ),
        ),
      );
      lines.add(Row(children: actions));
      // Merchant account: settlements (payments का पैसा कब और कितना आया)
      if (account.type == AccountType.merchant) {
        lines.add(const SizedBox(height: 10));
        lines.add(
          LxButton(
            label: 'Settlements',
            icon: Icons.storefront_outlined,
            style: LxButtonStyle.outline,
            onPressed: () {
              Navigator.of(context).pop();
              Navigator.of(
                context,
              ).push(MaterialPageRoute(builder: (_) => const MerchantScreen()));
            },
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
