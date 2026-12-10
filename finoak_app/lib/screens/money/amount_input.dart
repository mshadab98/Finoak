import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../ui/theme.dart';

/// बड़ा amount field (₹ के साथ) + नीचे जल्दी वाली रकमें (₹100, ₹500...)।
/// सिर्फ अंक और एक दशमलव (2 अंक तक) लिखे जा सकते हैं।
class AmountInput extends StatelessWidget {
  final TextEditingController controller;
  final String? error;
  final List<int> quickRupees;
  final ValueChanged<String>? onChanged;

  const AmountInput({
    super.key,
    required this.controller,
    this.error,
    this.quickRupees = const [100, 500, 1000],
    this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final List<Widget> chips = [];
    for (final int rupees in quickRupees) {
      chips.add(
        Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: Lx.ink,
                side: const BorderSide(color: Lx.line),
                backgroundColor: Lx.card,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                padding: const EdgeInsets.symmetric(vertical: 12),
              ),
              onPressed: () {
                HapticFeedback.selectionClick();
                controller.text = '$rupees';
                if (onChanged != null) {
                  onChanged!(controller.text);
                }
              },
              child: Text(
                '₹${_group(rupees)}',
                style: Lx.text(14, weight: FontWeight.w700),
              ),
            ),
          ),
        ),
      );
    }

    Color border = Lx.line;
    if (error != null) {
      border = Lx.danger;
    }

    final List<Widget> children = [
      Text('Amount', style: Lx.text(13.5, weight: FontWeight.w600)),
      const SizedBox(height: 8),
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        decoration: BoxDecoration(
          color: Lx.card,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: border, width: 1.2),
        ),
        child: Row(
          children: [
            Text('₹', style: Lx.mono(30, weight: FontWeight.w800)),
            const SizedBox(width: 6),
            Expanded(
              child: TextField(
                controller: controller,
                onChanged: onChanged,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                inputFormatters: [
                  FilteringTextInputFormatter.allow(
                    RegExp(r'^\d{0,9}(\.\d{0,2})?'),
                  ),
                ],
                style: Lx.mono(30, weight: FontWeight.w800),
                cursorColor: Lx.blue,
                decoration: InputDecoration(
                  border: InputBorder.none,
                  hintText: '0.00',
                  hintStyle: Lx.mono(
                    30,
                    weight: FontWeight.w800,
                    color: Lx.line,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    ];
    if (error != null) {
      children.add(const SizedBox(height: 8));
      children.add(Text(error!, style: Lx.text(13, color: Lx.danger)));
    }
    children.add(const SizedBox(height: 12));
    children.add(Row(children: chips));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: children,
    );
  }
}

/// 1000 → "1,000"
String _group(int rupees) {
  final String digits = '$rupees';
  if (digits.length <= 3) {
    return digits;
  }
  final String lastThree = digits.substring(digits.length - 3);
  String rest = digits.substring(0, digits.length - 3);
  final List<String> groups = [];
  while (rest.length > 2) {
    groups.insert(0, rest.substring(rest.length - 2));
    rest = rest.substring(0, rest.length - 2);
  }
  if (rest.isNotEmpty) {
    groups.insert(0, rest);
  }
  return '${groups.join(',')},$lastThree';
}
