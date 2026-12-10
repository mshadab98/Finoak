import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/money.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import '../accounts/accounts_screen.dart';
import 'amount_input.dart';
import 'beneficiaries_screen.dart';
import 'confirm_transfer_screen.dart';

/// Send Money: कहाँ से, किसे (beneficiary या अपना दूसरा account), कितना, note।
class SendMoneyScreen extends StatefulWidget {
  const SendMoneyScreen({super.key});

  @override
  State<SendMoneyScreen> createState() => _SendMoneyScreenState();
}

class _SendMoneyScreenState extends State<SendMoneyScreen> {
  final TextEditingController _amount = TextEditingController();
  final TextEditingController _note = TextEditingController();

  List<BankAccount>? _accounts;
  List<Beneficiary> _beneficiaries = [];
  String? _loadError;

  /// true = beneficiary को, false = अपने दूसरे account को
  bool _toBeneficiary = true;
  BankAccount? _from;
  Beneficiary? _beneficiary;
  BankAccount? _ownTarget;
  String? _amountError;
  String? _targetError;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _amount.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loadError = null);
    try {
      final api = AppScope.read(context).api;
      final List<BankAccount> all = await api.accounts();
      final List<Beneficiary> beneficiaries = await api.beneficiaries();
      final List<BankAccount> active = [];
      for (final BankAccount account in all) {
        if (account.status == AccountStatus.active) {
          active.add(account);
        }
      }
      if (!mounted) {
        return;
      }
      setState(() {
        _accounts = active;
        _beneficiaries = beneficiaries;
        if (_from == null && active.isNotEmpty) {
          _from = active.first;
        }
      });
    } catch (error) {
      if (mounted) {
        setState(() => _loadError = messageOf(error));
      }
    }
  }

  Future<void> _addBeneficiary() async {
    final bool? added = await showAddBeneficiarySheet(context);
    if (added == true) {
      _load();
    }
  }

  void _continue() {
    FocusScope.of(context).unfocus();
    final int? paise = Money.parseRupees(_amount.text);
    setState(() {
      _amountError = null;
      _targetError = null;
      if (paise == null || paise < 100) {
        _amountError = 'Enter at least ₹1';
      } else if (paise > 10000000) {
        _amountError = 'You can send up to ₹1,00,000 at a time';
      } else if (_from != null &&
          BigInt.from(paise) > BigInt.parse(_from!.balanceMinor)) {
        _amountError = 'Not enough balance in this account';
      }
      if (_toBeneficiary && _beneficiary == null) {
        _targetError = 'Choose who to send to';
      }
      if (!_toBeneficiary && _ownTarget == null) {
        _targetError = 'Choose the account to move money to';
      }
    });
    if (_amountError != null ||
        _targetError != null ||
        _from == null ||
        paise == null) {
      return;
    }

    String name = '';
    String lastFour = '';
    String initials = '';
    if (_toBeneficiary) {
      name = _beneficiary!.nickname;
      lastFour = _beneficiary!.lastFour;
      initials = _beneficiary!.initials;
    } else {
      name = 'My ${accountTypeName(_ownTarget!.type)}';
      lastFour = '•••• ${_ownTarget!.accountNumberMasked.substring(10)}';
      initials = accountTypeName(_ownTarget!.type)
          .substring(0, 2)
          .toUpperCase();
    }

    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ConfirmTransferScreen(
          draft: TransferDraft(
            from: _from!,
            beneficiaryId: _toBeneficiary ? _beneficiary!.id : null,
            toAccountId: _toBeneficiary ? null : _ownTarget!.id,
            recipientName: name,
            recipientLastFour: lastFour,
            recipientInitials: initials,
            amountMinor: paise,
            note: _note.text.trim(),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_loadError != null) {
      body = Center(
        child: ErrorRetry(message: _loadError!, onRetry: _load),
      );
    } else if (_accounts == null) {
      body = const Padding(
        padding: EdgeInsets.all(20),
        child: Shimmer(height: 300, radius: 18),
      );
    } else if (_accounts!.isEmpty) {
      body = Padding(
        padding: const EdgeInsets.all(20),
        child: Text(
          'Open an account first to send money.',
          style: Lx.text(15, color: Lx.muted),
        ),
      );
    } else {
      body = _form();
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Send Money')),
      body: body,
      bottomNavigationBar: _accounts == null || _accounts!.isEmpty
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                child: LxButton(label: 'Continue', onPressed: _continue),
              ),
            ),
    );
  }

  Widget _form() {
    final List<Widget> children = [];

    // ---------- Beneficiary / Own account ----------
    children.add(
      _Toggle(
        left: 'To Beneficiary',
        right: 'Own Account',
        leftOn: _toBeneficiary,
        onChanged: (left) {
          HapticFeedback.selectionClick();
          setState(() {
            _toBeneficiary = left;
            _targetError = null;
          });
        },
      ),
    );
    children.add(const SizedBox(height: 18));

    // ---------- From ----------
    children.add(Text('From', style: Lx.text(13.5, weight: FontWeight.w600)));
    children.add(const SizedBox(height: 8));
    children.add(
      LxCard(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        onTap: _accounts!.length > 1 ? _pickFrom : null,
        child: AccountTile(
          account: _from!,
          onTap: _accounts!.length > 1 ? _pickFrom : null,
        ),
      ),
    );
    children.add(const SizedBox(height: 18));

    // ---------- To ----------
    children.add(Text('To', style: Lx.text(13.5, weight: FontWeight.w600)));
    children.add(const SizedBox(height: 8));
    if (_toBeneficiary) {
      children.add(_beneficiaryPicker());
    } else {
      children.add(_ownPicker());
    }
    if (_targetError != null) {
      children.add(const SizedBox(height: 8));
      children.add(Text(_targetError!, style: Lx.text(13, color: Lx.danger)));
    }
    children.add(const SizedBox(height: 18));

    // ---------- Amount + note ----------
    children.add(
      AmountInput(
        controller: _amount,
        error: _amountError,
        onChanged: (_) {
          if (_amountError != null) {
            setState(() => _amountError = null);
          }
        },
      ),
    );
    children.add(const SizedBox(height: 18));
    children.add(
      LxField(
        label: 'Note (Optional)',
        controller: _note,
        hint: 'Rent Payment',
        action: TextInputAction.done,
        formatters: [LengthLimitingTextInputFormatter(140)],
      ),
    );

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: children,
    );
  }

  Widget _beneficiaryPicker() {
    final List<Widget> rows = [];
    for (final Beneficiary item in _beneficiaries) {
      if (rows.isNotEmpty) {
        rows.add(const Divider(height: 1));
      }
      rows.add(
        BeneficiaryTile(
          beneficiary: item,
          selected: _beneficiary != null && _beneficiary!.id == item.id,
          onTap: item.canTransferNow
              ? () => setState(() {
                  _beneficiary = item;
                  _targetError = null;
                })
              : null,
        ),
      );
    }
    rows.add(const Divider(height: 1));
    rows.add(
      TextButton.icon(
        onPressed: _addBeneficiary,
        icon: const Icon(Icons.person_add_alt_1_outlined, color: Lx.blue),
        label: Text(
          'Add Beneficiary',
          style: Lx.text(14, weight: FontWeight.w700, color: Lx.blue),
        ),
      ),
    );
    return LxCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: rows,
      ),
    );
  }

  Widget _ownPicker() {
    final List<Widget> rows = [];
    for (final BankAccount account in _accounts!) {
      if (_from != null && account.id == _from!.id) {
        continue;
      }
      if (rows.isNotEmpty) {
        rows.add(const Divider(height: 1));
      }
      final bool on = _ownTarget != null && _ownTarget!.id == account.id;
      rows.add(
        Row(
          children: [
            Expanded(
              child: AccountTile(
                account: account,
                onTap: () => setState(() {
                  _ownTarget = account;
                  _targetError = null;
                }),
              ),
            ),
            if (on)
              const Padding(
                padding: EdgeInsets.only(left: 8),
                child: Icon(Icons.check_circle, color: Lx.blue),
              ),
          ],
        ),
      );
    }
    if (rows.isEmpty) {
      return LxCard(
        child: Text(
          'Open another account (wallet or savings) to move money between them.',
          style: Lx.text(13.5, color: Lx.muted),
        ),
      );
    }
    return LxCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Column(children: rows),
    );
  }

  Future<void> _pickFrom() async {
    final BankAccount? chosen = await showModalBottomSheet<BankAccount>(
      context: context,
      backgroundColor: Lx.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetContext) {
        final List<Widget> rows = [];
        for (final BankAccount account in _accounts!) {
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
                Text('Send from', style: Lx.text(18, weight: FontWeight.w800)),
                const SizedBox(height: 8),
                ...rows,
              ],
            ),
          ),
        );
      },
    );
    if (chosen != null) {
      setState(() {
        _from = chosen;
        if (_ownTarget != null && _ownTarget!.id == chosen.id) {
          _ownTarget = null;
        }
      });
    }
  }
}

/// दो हिस्सों वाला switch ("To Beneficiary" | "Own Account")।
class _Toggle extends StatelessWidget {
  final String left;
  final String right;
  final bool leftOn;
  final ValueChanged<bool> onChanged;

  const _Toggle({
    required this.left,
    required this.right,
    required this.leftOn,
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
          _half(left, leftOn, () => onChanged(true)),
          _half(right, !leftOn, () => onChanged(false)),
        ],
      ),
    );
  }

  Widget _half(String label, bool on, VoidCallback onTap) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: Lx.quick,
          height: 40,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            gradient: on ? Lx.brandGradient : null,
            borderRadius: BorderRadius.circular(100),
          ),
          child: Text(
            label,
            style: Lx.text(
              13.5,
              weight: FontWeight.w700,
              color: on ? Colors.white : Lx.muted,
            ),
          ),
        ),
      ),
    );
  }
}
