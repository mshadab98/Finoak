import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api/api_error.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import '../../ui/widgets/stamp.dart';

/// Beneficiaries: जिन्हें पैसा भेजना है — जोड़ो, देखो, हटाओ।
class BeneficiariesScreen extends StatefulWidget {
  const BeneficiariesScreen({super.key});

  @override
  State<BeneficiariesScreen> createState() => _BeneficiariesScreenState();
}

class _BeneficiariesScreenState extends State<BeneficiariesScreen> {
  List<Beneficiary>? _items;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final List<Beneficiary> items = await AppScope.read(context).api
          .beneficiaries();
      if (mounted) {
        setState(() => _items = items);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  Future<void> _add() async {
    final bool? added = await showAddBeneficiarySheet(context);
    if (added == true) {
      _load();
    }
  }

  Future<void> _remove(Beneficiary beneficiary) async {
    final bool? sure = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(
          'Remove ${beneficiary.nickname}?',
          style: Lx.text(18, weight: FontWeight.w800),
        ),
        content: Text(
          'You can add them again later.',
          style: Lx.text(14, color: Lx.muted),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(
              'Remove',
              style: Lx.text(14, weight: FontWeight.w700, color: Lx.danger),
            ),
          ),
        ],
      ),
    );
    if (sure != true || !mounted) {
      return;
    }
    try {
      await AppScope.read(context).api.removeBeneficiary(beneficiary.id);
      if (mounted) {
        showToast(context, '${beneficiary.nickname} removed');
        _load();
      }
    } catch (error) {
      if (mounted) {
        showToast(context, messageOf(error), error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_error != null) {
      body = Center(
        child: ErrorRetry(message: _error!, onRetry: _load),
      );
    } else if (_items == null) {
      body = const Padding(
        padding: EdgeInsets.all(20),
        child: Shimmer(height: 200, radius: 18),
      );
    } else if (_items!.isEmpty) {
      body = ListView(
        padding: const EdgeInsets.all(20),
        children: [
          LxCard(
            child: Column(
              children: [
                const Icon(Icons.people_outline, size: 36, color: Lx.blue),
                const SizedBox(height: 10),
                Text(
                  'No beneficiaries yet',
                  style: Lx.text(17, weight: FontWeight.w800),
                ),
                const SizedBox(height: 6),
                Text(
                  'Add a Finoak account number to send money.',
                  textAlign: TextAlign.center,
                  style: Lx.text(13.5, color: Lx.muted),
                ),
              ],
            ),
          ),
        ],
      );
    } else {
      final List<Widget> rows = [];
      for (final Beneficiary item in _items!) {
        if (rows.isNotEmpty) {
          rows.add(const Divider(height: 1));
        }
        rows.add(
          BeneficiaryTile(beneficiary: item, onRemove: () => _remove(item)),
        );
      }
      body = ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          LxCard(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Column(children: rows),
          ),
        ],
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Beneficiaries')),
      body: RefreshIndicator(color: Lx.blue, onRefresh: _load, child: body),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
          child: LxButton(
            label: 'Add Beneficiary',
            icon: Icons.person_add_alt_1_outlined,
            onPressed: _add,
          ),
        ),
      ),
    );
  }
}

/// गोल initials वाला avatar ("OR")।
class InitialsAvatar extends StatelessWidget {
  final String initials;
  final double size;

  const InitialsAvatar({super.key, required this.initials, this.size = 44});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        color: Color(0xFFEDE4FF),
        shape: BoxShape.circle,
      ),
      child: Text(
        initials,
        style: Lx.text(
          size * 0.34,
          weight: FontWeight.w800,
          color: const Color(0xFF6D3FD6),
        ),
      ),
    );
  }
}

/// एक beneficiary की row।
class BeneficiaryTile extends StatelessWidget {
  final Beneficiary beneficiary;
  final VoidCallback? onTap;
  final VoidCallback? onRemove;
  final bool selected;

  const BeneficiaryTile({
    super.key,
    required this.beneficiary,
    this.onTap,
    this.onRemove,
    this.selected = false,
  });

  @override
  Widget build(BuildContext context) {
    Widget trailing = const SizedBox.shrink();
    if (!beneficiary.canTransferNow) {
      trailing = const Stamp(text: 'Activating', color: Lx.brass);
    } else if (selected) {
      trailing = const Icon(Icons.check_circle, color: Lx.blue);
    } else if (onTap != null) {
      trailing = const Icon(Icons.chevron_right, color: Lx.muted);
    }
    final List<Widget> end = [trailing];
    if (onRemove != null) {
      end.add(
        IconButton(
          tooltip: 'Remove',
          icon: const Icon(Icons.delete_outline, color: Lx.muted, size: 20),
          onPressed: onRemove,
        ),
      );
    }

    String subtitle = '${beneficiary.holderName} · ${beneficiary.lastFour}';
    if (!beneficiary.canTransferNow && beneficiary.activatedAt != null) {
      final DateTime at = beneficiary.activatedAt!.toLocal();
      subtitle =
          '$subtitle\nReady at ${at.hour.toString().padLeft(2, '0')}:${at.minute.toString().padLeft(2, '0')} (safety cooling period)';
    }

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            InitialsAvatar(initials: beneficiary.initials),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    beneficiary.nickname,
                    style: Lx.text(15, weight: FontWeight.w700),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: Lx.text(12.5, color: Lx.muted, height: 1.4),
                  ),
                ],
              ),
            ),
            ...end,
          ],
        ),
      ),
    );
  }
}

/// नीचे से खुलने वाला "Add Beneficiary" form। जुड़ गया तो true।
Future<bool?> showAddBeneficiarySheet(BuildContext context) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Lx.card,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (_) => const _AddBeneficiarySheet(),
  );
}

class _AddBeneficiarySheet extends StatefulWidget {
  const _AddBeneficiarySheet();

  @override
  State<_AddBeneficiarySheet> createState() => _AddBeneficiarySheetState();
}

class _AddBeneficiarySheetState extends State<_AddBeneficiarySheet> {
  final TextEditingController _number = TextEditingController();
  final TextEditingController _nickname = TextEditingController();
  String? _numberError;
  String? _nicknameError;
  bool _loading = false;

  @override
  void dispose() {
    _number.dispose();
    _nickname.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final String number = _number.text.replaceAll(' ', '');
    final String nickname = _nickname.text.trim();
    setState(() {
      _numberError = null;
      _nicknameError = null;
      if (!RegExp(r'^\d{14}$').hasMatch(number)) {
        _numberError = 'Enter the 14-digit Finoak account number';
      }
      if (nickname.length < 2 || nickname.length > 40) {
        _nicknameError = 'Give a name of 2–40 characters';
      }
    });
    if (_numberError != null || _nicknameError != null) {
      return;
    }
    setState(() => _loading = true);
    try {
      final Beneficiary added = await AppScope.read(context).api
          .addBeneficiary(accountNumber: number, nickname: nickname);
      if (!mounted) {
        return;
      }
      HapticFeedback.mediumImpact();
      showToast(context, '${added.nickname} added · ready in 30 minutes');
      Navigator.of(context).pop(true);
    } on ApiError catch (error) {
      if (mounted) {
        setState(() {
          _loading = false;
          _numberError = error.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        16 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Add Beneficiary', style: Lx.text(19, weight: FontWeight.w800)),
          const SizedBox(height: 4),
          Text(
            'For your safety, new beneficiaries can receive money after 30 minutes.',
            style: Lx.text(13.5, color: Lx.muted),
          ),
          const SizedBox(height: 18),
          LxField(
            label: 'Finoak account number',
            controller: _number,
            icon: Icons.account_balance_outlined,
            keyboard: TextInputType.number,
            formatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(14),
            ],
            error: _numberError,
            mono: true,
          ),
          const SizedBox(height: 12),
          LxField(
            label: 'Nickname (e.g. Rent - Oliver)',
            controller: _nickname,
            icon: Icons.badge_outlined,
            capitalization: TextCapitalization.words,
            action: TextInputAction.done,
            error: _nicknameError,
            onSubmitted: _save,
          ),
          const SizedBox(height: 18),
          LxButton(
            label: 'Save Beneficiary',
            loading: _loading,
            onPressed: _save,
          ),
        ],
      ),
    );
  }
}
