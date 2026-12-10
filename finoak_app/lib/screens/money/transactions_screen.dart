import 'package:flutter/material.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import 'transfer_success_screen.dart';

/// Receipt को नीचे से खुलने वाली sheet में दिखाओ।
Future<void> openReceiptSheet(
  BuildContext context,
  String transactionId,
) async {
  try {
    final TxReceipt receipt = await AppScope.read(context).api
        .receipt(transactionId);
    if (!context.mounted) {
      return;
    }
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => FractionallySizedBox(
        heightFactor: 0.92,
        child: ClipRRect(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          child: TransferSuccessScreen(receipt: receipt),
        ),
      ),
    );
  } catch (error) {
    if (context.mounted) {
      showToast(context, messageOf(error), error: true);
    }
  }
}

/// सारी transactions (सब accounts), नई पहले; नीचे scroll करो तो और।
class TransactionsScreen extends StatefulWidget {
  const TransactionsScreen({super.key});

  @override
  State<TransactionsScreen> createState() => _TransactionsScreenState();
}

class _TransactionsScreenState extends State<TransactionsScreen> {
  final List<MyTransaction> _items = [];
  String? _cursor;
  bool _hasMore = true;
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadMore();
  }

  Future<void> _refresh() async {
    setState(() {
      _items.clear();
      _cursor = null;
      _hasMore = true;
    });
    await _loadMore();
  }

  Future<void> _loadMore() async {
    if (_loading || !_hasMore) {
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final MyTransactionPage page = await AppScope.read(context).api
          .myTransactions(cursor: _cursor);
      if (!mounted) {
        return;
      }
      setState(() {
        _items.addAll(page.items);
        _cursor = page.nextCursor;
        _hasMore = page.nextCursor != null;
        _loading = false;
      });
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = messageOf(error);
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [];

    if (_items.isEmpty && !_loading && _error == null) {
      children.add(
        LxCard(
          child: Text(
            'No transactions yet. Add money or send money to get started.',
            textAlign: TextAlign.center,
            style: Lx.text(14, color: Lx.muted),
          ),
        ),
      );
    }

    if (_items.isNotEmpty) {
      children.add(TransactionList(items: _items));
    }

    if (_loading) {
      children.add(
        const Padding(
          padding: EdgeInsets.all(20),
          child: Center(child: CircularProgressIndicator()),
        ),
      );
    } else if (_error != null) {
      children.add(ErrorRetry(message: _error!, onRetry: _loadMore));
    } else if (_hasMore && _items.isNotEmpty) {
      children.add(
        TextButton(onPressed: _loadMore, child: const Text('Load more')),
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Transactions')),
      body: NotificationListener<ScrollNotification>(
        onNotification: (notification) {
          if (notification.metrics.extentAfter < 200) {
            _loadMore();
          }
          return false;
        },
        child: RefreshIndicator(
          color: Lx.blue,
          onRefresh: _refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
            children: children,
          ),
        ),
      ),
    );
  }
}

/// Transactions का card (home और history दोनों में)।
class TransactionList extends StatelessWidget {
  final List<MyTransaction> items;

  const TransactionList({super.key, required this.items});

  @override
  Widget build(BuildContext context) {
    final List<Widget> rows = [];
    for (final MyTransaction item in items) {
      if (rows.isNotEmpty) {
        rows.add(const Divider(height: 1));
      }
      rows.add(
        TransactionTile(
          item: item,
          onTap: () => openReceiptSheet(context, item.id),
        ),
      );
    }
    return LxCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      child: Column(children: rows),
    );
  }
}

/// एक row: icon, नाम, किससे/किसको, तारीख; दाईं तरफ़ +₹ हरा या −₹।
class TransactionTile extends StatelessWidget {
  final MyTransaction item;
  final VoidCallback onTap;

  const TransactionTile({super.key, required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    IconData icon = Icons.arrow_outward_rounded;
    Color tint = Lx.blue;
    Color amountColor = Lx.ink;
    String sign = '−';
    if (item.isIncoming) {
      icon = Icons.south_west_rounded;
      tint = Lx.green;
      amountColor = Lx.green;
      sign = '+';
    }
    if (item.direction == 'SELF') {
      icon = Icons.swap_horiz_rounded;
      sign = '';
    }
    if (item.type == 'DEPOSIT') {
      icon = Icons.add_rounded;
    }
    if (item.type == 'REVERSAL') {
      icon = Icons.undo_rounded;
    }

    String subtitle = '';
    if (item.createdAt != null) {
      subtitle = shortDate(item.createdAt!.toLocal());
    }
    if (item.counterparty != null) {
      subtitle = '${item.counterparty!}\n$subtitle';
    }
    String title = item.title;
    if (item.note != null && item.type == 'TRANSFER') {
      title = '$title · ${item.note!}';
    }

    Widget? statusChip;
    if (item.status == 'REVERSED') {
      statusChip = Container(
        margin: const EdgeInsets.only(top: 4),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(
          color: Lx.brass.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(20),
        ),
        child: Text(
          'Reversed',
          style: Lx.text(10.5, weight: FontWeight.w700, color: Lx.brass),
        ),
      );
    }

    final List<Widget> right = [
      Text(
        '$sign${formatMinor(item.amountMinor, currency: item.currency)}',
        style: Lx.mono(14.5, weight: FontWeight.w800, color: amountColor),
      ),
    ];
    if (statusChip != null) {
      right.add(statusChip);
    }

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: tint.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: tint, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Lx.text(14.5, weight: FontWeight.w700),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: Lx.text(12, color: Lx.muted, height: 1.4),
                  ),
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
