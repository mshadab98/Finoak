import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api/api_error.dart';
import '../../core/money.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/lx_button.dart';
import 'beneficiaries_screen.dart';
import 'transfer_success_screen.dart';

/// Transfer की तैयारी — Send Money screen से Confirm screen तक।
class TransferDraft {
  final BankAccount from;
  final String? beneficiaryId;
  final String? toAccountId;
  final String recipientName;
  final String recipientLastFour;
  final String recipientInitials;
  final int amountMinor;
  final String note;

  TransferDraft({
    required this.from,
    required this.beneficiaryId,
    required this.toAccountId,
    required this.recipientName,
    required this.recipientLastFour,
    required this.recipientInitials,
    required this.amountMinor,
    required this.note,
  });
}

/// Confirm Transfer (navy): किसे, कितना, fee, note — फिर "Send Money"।
class ConfirmTransferScreen extends StatefulWidget {
  final TransferDraft draft;

  const ConfirmTransferScreen({super.key, required this.draft});

  @override
  State<ConfirmTransferScreen> createState() => _ConfirmTransferScreenState();
}

class _ConfirmTransferScreenState extends State<ConfirmTransferScreen> {
  /// इस screen की एक ही key — बार-बार दबाओ या network टूटे, पैसा एक ही बार जाएगा।
  final String _idempotencyKey = Money.newIdempotencyKey();
  bool _loading = false;
  String? _error;

  Future<void> _send() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final TxReceipt receipt = await AppScope.read(context).api.transfer(
        fromAccountId: widget.draft.from.id,
        beneficiaryId: widget.draft.beneficiaryId,
        toAccountId: widget.draft.toAccountId,
        amountMinor: widget.draft.amountMinor,
        note: widget.draft.note,
        idempotencyKey: _idempotencyKey,
      );
      if (!mounted) {
        return;
      }
      HapticFeedback.heavyImpact();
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
    final TransferDraft draft = widget.draft;
    final String amount = formatMinor(
      '${draft.amountMinor}',
      currency: draft.from.currency,
    );
    final Color soft = Colors.white.withValues(alpha: 0.65);

    final List<Widget> rows = [
      _row('Amount', amount, soft),
      _row('Fee', formatMinor('0', currency: draft.from.currency), soft),
      _row("You'll Send", amount, soft),
    ];
    if (draft.note.isNotEmpty) {
      rows.add(_row('Note', draft.note, soft));
    }

    final List<Widget> children = [
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.07),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
        ),
        child: Column(
          children: [
            Row(
              children: [
                InitialsAvatar(initials: draft.recipientInitials, size: 48),
                const SizedBox(width: 14),
                const Icon(Icons.arrow_forward, color: Colors.white),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        draft.recipientName,
                        style: Lx.text(
                          16,
                          weight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      Text(
                        draft.recipientLastFour,
                        style: Lx.text(13, color: soft),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            Divider(color: Colors.white.withValues(alpha: 0.12)),
            const SizedBox(height: 6),
            ...rows,
          ],
        ),
      ),
      const SizedBox(height: 14),
      Text(
        'From ${draft.from.accountNumberMasked.substring(10).padLeft(8, '•')} · virtual money',
        textAlign: TextAlign.center,
        style: Lx.text(12.5, color: soft),
      ),
    ];
    if (_error != null) {
      children.add(const SizedBox(height: 14));
      children.add(
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Lx.dangerSoft,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(_error!, style: Lx.text(13.5, color: Lx.danger)),
        ),
      );
    }

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Lx.ink,
        appBar: AppBar(
          backgroundColor: Lx.ink,
          foregroundColor: Colors.white,
          title: Text(
            'Confirm Transfer',
            style: Lx.text(18, weight: FontWeight.w800, color: Colors.white),
          ),
          systemOverlayStyle: SystemUiOverlayStyle.light,
        ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: children,
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: LxButton(
              label: 'Send Money',
              icon: Icons.send_rounded,
              loading: _loading,
              onPressed: _send,
            ),
          ),
        ),
      ),
    );
  }

  Widget _row(String label, String value, Color soft) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Text(label, style: Lx.text(14, color: soft)),
          const Spacer(),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: Lx.mono(15, weight: FontWeight.w700, color: Colors.white),
            ),
          ),
        ],
      ),
    );
  }
}
