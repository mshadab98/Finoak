import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';

/// सफलता की screen (navy): हरा tick, रकम, किसे गई, Transaction ID, समय, Done।
class TransferSuccessScreen extends StatelessWidget {
  final TxReceipt receipt;

  const TransferSuccessScreen({super.key, required this.receipt});

  @override
  Widget build(BuildContext context) {
    final bool isDeposit = receipt.type == 'DEPOSIT';
    final String amount = formatMinor(
      receipt.amountMinor,
      currency: receipt.currency,
    );

    String title = 'Transfer Successful!';
    String line =
        '$amount has been sent to ${receipt.to.holderName} (${receipt.to.lastFour})';
    if (isDeposit) {
      title = 'Money Added!';
      line = '$amount (virtual) added to your account ${receipt.to.lastFour}';
    } else if (receipt.type == 'REVERSAL') {
      title = 'Transfer Reversed';
      line =
          '$amount was returned to ${receipt.to.holderName} (${receipt.to.lastFour})';
    } else if (receipt.direction == 'RECEIVED' && receipt.from != null) {
      title = 'Money Received';
      line =
          '$amount received from ${receipt.from!.holderName} (${receipt.from!.lastFour})';
    }

    String when = '';
    if (receipt.createdAt != null) {
      final DateTime local = receipt.createdAt!.toLocal();
      final String minute = local.minute.toString().padLeft(2, '0');
      int hour = local.hour % 12;
      if (hour == 0) {
        hour = 12;
      }
      String suffix = 'AM';
      if (local.hour >= 12) {
        suffix = 'PM';
      }
      when = '${shortDate(local)}, $hour:$minute $suffix';
    }

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Lx.ink,
        body: Container(
          decoration: const BoxDecoration(gradient: Lx.navyGradient),
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(24, 24, 24, 16),
              child: Column(
                children: [
                  const Spacer(),
                  Container(
                        width: 96,
                        height: 96,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: Lx.green,
                          boxShadow: [
                            BoxShadow(
                              color: Lx.green.withValues(alpha: 0.45),
                              blurRadius: 36,
                            ),
                          ],
                        ),
                        child: const Icon(
                          Icons.check_rounded,
                          size: 58,
                          color: Colors.white,
                        ),
                      )
                      .animate()
                      .scale(
                        begin: const Offset(0.3, 0.3),
                        duration: 600.ms,
                        curve: Curves.easeOutBack,
                      )
                      .fadeIn(),
                  const SizedBox(height: 24),
                  Text(
                    title,
                    style: Lx.display(30, color: Colors.white),
                  ).animate(delay: 200.ms).fadeIn().slideY(begin: 0.3),
                  const SizedBox(height: 10),
                  Text(
                    line,
                    textAlign: TextAlign.center,
                    style: Lx.text(
                      15,
                      color: Colors.white.withValues(alpha: 0.8),
                      height: 1.5,
                    ),
                  ).animate(delay: 300.ms).fadeIn(),
                  const SizedBox(height: 28),
                  _DetailsCard(
                    receipt: receipt,
                    when: when,
                  ).animate(delay: 400.ms).fadeIn().slideY(begin: 0.1),
                  const Spacer(),
                  LxButton(
                    label: 'Done',
                    onPressed: () =>
                        Navigator.of(context)
                            .popUntil((route) => route.isFirst),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _DetailsCard extends StatelessWidget {
  final TxReceipt receipt;
  final String when;

  const _DetailsCard({required this.receipt, required this.when});

  @override
  Widget build(BuildContext context) {
    final Color soft = Colors.white.withValues(alpha: 0.6);
    final List<Widget> rows = [
      Text('Transaction ID', style: Lx.text(12.5, color: soft)),
      const SizedBox(height: 4),
      Row(
        children: [
          Expanded(
            child: Text(
              receipt.shortId,
              style: Lx.mono(16, color: Colors.white),
            ),
          ),
          IconButton(
            tooltip: 'Copy',
            icon: Icon(Icons.copy_rounded, size: 18, color: soft),
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: receipt.id));
              if (context.mounted) {
                showToast(context, 'Transaction ID copied');
              }
            },
          ),
        ],
      ),
    ];
    if (when.isNotEmpty) {
      rows.add(const SizedBox(height: 8));
      rows.add(Text('Date & Time', style: Lx.text(12.5, color: soft)));
      rows.add(const SizedBox(height: 4));
      rows.add(
        Text(
          when,
          style: Lx.text(15, weight: FontWeight.w700, color: Colors.white),
        ),
      );
    }
    rows.add(const SizedBox(height: 12));
    rows.add(Text('Balance after', style: Lx.text(12.5, color: soft)));
    rows.add(const SizedBox(height: 4));
    rows.add(
      Text(
        formatMinor(receipt.balanceAfterMinor, currency: receipt.currency),
        style: Lx.mono(16, color: Colors.white),
      ),
    );

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.07),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: rows,
      ),
    );
  }
}
