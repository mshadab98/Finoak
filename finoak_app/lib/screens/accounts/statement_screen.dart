import 'package:flutter/material.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../money/transfer_success_screen.dart';

/// Bank statement: ऊपर balance, नीचे lines (नई पहले)। नीचे तक scroll करो तो और आती हैं।
class StatementScreen extends StatefulWidget {
  final BankAccount account;

  const StatementScreen({super.key, required this.account});

  @override
  State<StatementScreen> createState() => _StatementScreenState();
}

class _StatementScreenState extends State<StatementScreen> {
  final List<StatementLine> _lines = [];
  String? _balance;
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
      _lines.clear();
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
      final StatementPage page = await AppScope.read(context).api
          .statement(widget.account.id, cursor: _cursor);
      if (!mounted) {
        return;
      }
      setState(() {
        _balance = page.currentBalanceMinor;
        _lines.addAll(page.lines);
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

  Future<void> _openReceipt(StatementLine line) async {
    try {
      final TxReceipt receipt = await AppScope.read(context).api
          .receipt(line.transactionId);
      if (!mounted) {
        return;
      }
      showModalBottomSheet<void>(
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
      if (mounted) {
        showToast(context, messageOf(error), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [];

    // ---------- Balance ----------
    String balance = '—';
    if (_balance != null) {
      balance = formatMinor(_balance!, currency: widget.account.currency);
    }
    children.add(
      Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          gradient: Lx.navyGradient,
          borderRadius: BorderRadius.circular(20),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Current balance',
              style: Lx.text(13, color: Colors.white.withValues(alpha: 0.75)),
            ),
            const SizedBox(height: 6),
            Text(
              balance,
              style: Lx.mono(30, weight: FontWeight.w800, color: Colors.white),
            ),
            const SizedBox(height: 6),
            Text(
              '•••• ${widget.account.accountNumberMasked.substring(10)} · ${widget.account.currency}',
              style: Lx.text(13, color: const Color(0xFF7DD3FC)),
            ),
          ],
        ),
      ),
    );
    children.add(const SizedBox(height: 20));
    children.add(
      Text('Transactions', style: Lx.text(17, weight: FontWeight.w800)),
    );
    children.add(const SizedBox(height: 10));

    if (_lines.isEmpty && !_loading && _error == null) {
      children.add(
        LxCard(
          child: Text(
            'No transactions yet. Add money to get started.',
            textAlign: TextAlign.center,
            style: Lx.text(14, color: Lx.muted),
          ),
        ),
      );
    }

    if (_lines.isNotEmpty) {
      final List<Widget> rows = [];
      for (final StatementLine line in _lines) {
        if (rows.isNotEmpty) {
          rows.add(const Divider(height: 1));
        }
        rows.add(
          _LineTile(
            line: line,
            currency: widget.account.currency,
            onTap: () => _openReceipt(line),
          ),
        );
      }
      children.add(
        LxCard(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          child: Column(children: rows),
        ),
      );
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
    } else if (_hasMore && _lines.isNotEmpty) {
      children.add(
        TextButton(onPressed: _loadMore, child: const Text('Load more')),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: Text('${accountTypeLabel(widget.account.type)} Statement'),
      ),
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

/// "SAVINGS" → "Savings"
String accountTypeLabel(String type) {
  if (type.isEmpty) {
    return type;
  }
  return type[0] + type.substring(1).toLowerCase();
}

/// Statement की एक row: icon, विवरण, तारीख; दाईं तरफ़ +₹ हरा या −₹।
class _LineTile extends StatelessWidget {
  final StatementLine line;
  final String currency;
  final VoidCallback onTap;

  const _LineTile({
    required this.line,
    required this.currency,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    IconData icon = Icons.arrow_outward_rounded;
    Color color = Lx.ink;
    String sign = '−';
    if (line.isCredit) {
      icon = Icons.south_west_rounded;
      color = Lx.green;
      sign = '+';
    }
    if (line.type == 'DEPOSIT') {
      icon = Icons.add_rounded;
    }

    String subtitle = '';
    if (line.postedAt != null) {
      subtitle = shortDate(line.postedAt!);
    }
    if (line.counterparty != null) {
      subtitle = '${line.counterparty!}\n$subtitle';
    }
    String title = line.description;
    if (line.note != null && line.type != 'DEPOSIT') {
      title = '$title · ${line.note!}';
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
                color: (line.isCredit ? Lx.green : Lx.blue).withValues(
                  alpha: 0.1,
                ),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(
                icon,
                color: line.isCredit ? Lx.green : Lx.blue,
                size: 20,
              ),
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
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(
                  '$sign${formatMinor(line.amountMinor, currency: currency)}',
                  style: Lx.mono(14.5, weight: FontWeight.w800, color: color),
                ),
                const SizedBox(height: 2),
                Text(
                  formatMinor(line.balanceAfterMinor, currency: currency),
                  style: Lx.text(11.5, color: Lx.muted),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
