import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';

/// Merchant: pending (अभी settle नहीं) और available पैसा, और settlements की list।
/// सिर्फ अपना merchant — backend owner से जाँचता है (Rule 10)।
class MerchantScreen extends StatefulWidget {
  const MerchantScreen({super.key});

  @override
  State<MerchantScreen> createState() => _MerchantScreenState();
}

class _MerchantScreenState extends State<MerchantScreen> {
  MyMerchant? _merchant;
  final List<SettlementItem> _items = [];
  String? _cursor;
  bool _hasMore = true;
  bool _loading = false;
  bool _notMerchant = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    setState(() {
      _items.clear();
      _cursor = null;
      _hasMore = true;
      _error = null;
      _notMerchant = false;
    });
    try {
      final MyMerchant merchant = await AppScope.read(context).api.myMerchant();
      if (!mounted) {
        return;
      }
      setState(() => _merchant = merchant);
      await _loadMore();
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        if (error.statusCode == 404) {
          _notMerchant = true;
        } else {
          _error = messageOf(error);
        }
      });
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  Future<void> _loadMore() async {
    if (_loading || !_hasMore) {
      return;
    }
    setState(() => _loading = true);
    try {
      final SettlementPage page = await AppScope.read(context).api
          .mySettlements(cursor: _cursor);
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

    if (_notMerchant) {
      children.add(
        LxCard(
          child: Text(
            'This account is not linked to a merchant yet.',
            textAlign: TextAlign.center,
            style: Lx.text(14, color: Lx.muted),
          ),
        ),
      );
    }

    final MyMerchant? merchant = _merchant;
    if (merchant != null) {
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
                merchant.displayName,
                style: Lx.text(
                  18,
                  weight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
              Text(
                '${merchant.legalName} · fee ${merchant.feeText}',
                style: Lx.text(12.5, color: const Color(0xFF7DD3FC)),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: _Amount(
                      label: 'Available',
                      minor: merchant.availableBalanceMinor,
                    ),
                  ),
                  Expanded(
                    child: _Amount(
                      label: 'Pending',
                      minor: merchant.pendingBalanceMinor,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                'Payments settle daily (T+1) into •••• ${merchant.settlementAccountNumberMasked.substring(merchant.settlementAccountNumberMasked.length - 4)}',
                style: Lx.text(12, color: Colors.white.withValues(alpha: 0.7)),
              ),
            ],
          ),
        ),
      );
      children.add(const SizedBox(height: 20));
      children.add(
        Text('Settlements', style: Lx.text(17, weight: FontWeight.w800)),
      );
      children.add(const SizedBox(height: 10));
      if (_items.isEmpty && !_loading && _error == null) {
        children.add(
          LxCard(
            child: Text(
              'No settlements yet.',
              textAlign: TextAlign.center,
              style: Lx.text(14, color: Lx.muted),
            ),
          ),
        );
      }
      for (final SettlementItem item in _items) {
        children.add(_SettlementTile(item: item));
        children.add(const SizedBox(height: 10));
      }
    }

    if (_loading) {
      children.add(
        const Padding(
          padding: EdgeInsets.all(20),
          child: Center(child: CircularProgressIndicator()),
        ),
      );
    } else if (_error != null) {
      children.add(ErrorRetry(message: _error!, onRetry: _refresh));
    } else if (_hasMore && _items.isNotEmpty) {
      children.add(
        TextButton(onPressed: _loadMore, child: const Text('Load more')),
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Merchant')),
      body: RefreshIndicator(
        color: Lx.blue,
        onRefresh: _refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
          children: children,
        ),
      ),
    );
  }
}

class _Amount extends StatelessWidget {
  final String label;
  final String minor;

  const _Amount({required this.label, required this.minor});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: Lx.text(12, color: Colors.white.withValues(alpha: 0.7)),
        ),
        const SizedBox(height: 4),
        Text(
          formatMinor(minor),
          style: Lx.mono(20, weight: FontWeight.w800, color: Colors.white),
        ),
      ],
    );
  }
}

/// एक settlement: net बड़ा, नीचे gross − refunds − fee।
class _SettlementTile extends StatelessWidget {
  final SettlementItem item;

  const _SettlementTile({required this.item});

  @override
  Widget build(BuildContext context) {
    String when = '';
    if (item.createdAt != null) {
      when = shortDate(item.createdAt!.toLocal());
    }
    return LxCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Settled $when',
                  style: Lx.text(14.5, weight: FontWeight.w700),
                ),
              ),
              Text(
                '+${formatMinor(item.netMinor, currency: item.currency)}',
                style: Lx.mono(15, weight: FontWeight.w800, color: Lx.green),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            'Payments ${formatMinor(item.grossMinor, currency: item.currency)}'
            ' − refunds ${formatMinor(item.refundsMinor, currency: item.currency)}'
            ' − fee ${formatMinor(item.feesMinor, currency: item.currency)}',
            style: Lx.text(12, color: Lx.muted, height: 1.4),
          ),
          Text(
            '${item.itemCount} item(s)',
            style: Lx.text(12, color: Lx.muted),
          ),
        ],
      ),
    );
  }
}
