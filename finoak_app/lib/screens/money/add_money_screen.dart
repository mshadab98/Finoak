import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../core/money.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../accounts/accounts_screen.dart';
import 'amount_input.dart';
import 'transfer_success_screen.dart';

/// Add Money: अपने account में sandbox का virtual पैसा डालो।
class AddMoneyScreen extends StatefulWidget {
  final BankAccount account;

  const AddMoneyScreen({super.key, required this.account});

  @override
  State<AddMoneyScreen> createState() => _AddMoneyScreenState();
}

class _AddMoneyScreenState extends State<AddMoneyScreen> {
  final TextEditingController _amount = TextEditingController();
  String? _error;
  bool _loading = false;

  /// एक कोशिश = एक key। Network टूटे और दोबारा दबाएँ तो वही key (पैसा दो बार नहीं)।
  String _idempotencyKey = Money.newIdempotencyKey();
  int? _keyAmount;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    final int? paise = Money.parseRupees(_amount.text);
    if (paise == null || paise < 100) {
      setState(() => _error = 'Enter at least ₹1');
      return;
    }
    if (paise > 5000000) {
      setState(() => _error = 'You can add up to ₹50,000 at a time');
      return;
    }
    // रकम बदली तो नई कोशिश = नई key
    if (_keyAmount != paise) {
      _idempotencyKey = Money.newIdempotencyKey();
      _keyAmount = paise;
    }

    setState(() {
      _error = null;
      _loading = true;
    });
    try {
      final TxReceipt receipt = await AppScope.read(context).api.addMoney(
        accountId: widget.account.id,
        amountMinor: paise,
        idempotencyKey: _idempotencyKey,
      );
      if (!mounted) {
        return;
      }
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => TransferSuccessScreen(receipt: receipt),
        ),
      );
    } on ApiError catch (error) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = error.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Add Money')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          LxCard(
            child: Row(
              children: [
                AccountIcon(type: widget.account.type),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        accountTypeName(widget.account.type),
                        style: Lx.text(15, weight: FontWeight.w700),
                      ),
                      Text(
                        'Balance ${formatMinor(widget.account.balanceMinor, currency: widget.account.currency)}',
                        style: Lx.text(13, color: Lx.muted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          AmountInput(
            controller: _amount,
            error: _error,
            quickRupees: const [500, 1000, 5000],
            onChanged: (_) {
              if (_error != null) {
                setState(() => _error = null);
              }
            },
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              const SandboxBadge(compact: true),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Virtual money only · up to ₹1,00,000 per day',
                  style: Lx.text(12.5, color: Lx.muted),
                ),
              ),
            ],
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
          child: LxButton(
            label: 'Add Money',
            loading: _loading,
            onPressed: _submit,
          ),
        ),
      ),
    );
  }
}
