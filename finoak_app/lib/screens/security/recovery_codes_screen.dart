import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/stamp.dart';

/// Recovery codes — सिर्फ एक बार दिखते हैं।
/// "मैंने रख लिए" पर tick किए बिना आगे नहीं बढ़ सकते।
class RecoveryCodesScreen extends StatefulWidget {
  final List<String> codes;
  final bool firstTime;

  const RecoveryCodesScreen({
    super.key,
    required this.codes,
    this.firstTime = false,
  });

  @override
  State<RecoveryCodesScreen> createState() => _RecoveryCodesScreenState();
}

class _RecoveryCodesScreenState extends State<RecoveryCodesScreen> {
  bool _saved = false;

  void _copyAll() {
    Clipboard.setData(ClipboardData(text: widget.codes.join('\n')));
    HapticFeedback.selectionClick();
    showToast(context, 'Codes copied — paste them into your password manager');
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> grid = [];
    for (int index = 0; index < widget.codes.length; index++) {
      grid.add(
        Container(
              alignment: Alignment.centerLeft,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              decoration: BoxDecoration(
                color: Lx.paper,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Row(
                children: [
                  Text(
                    '${(index + 1).toString().padLeft(2, '0')} ',
                    style: Lx.mono(11, color: Lx.muted),
                  ),
                  Expanded(
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      alignment: Alignment.centerLeft,
                      child: Text(
                        widget.codes[index],
                        style: Lx.mono(14, weight: FontWeight.w600),
                      ),
                    ),
                  ),
                ],
              ),
            )
            .animate(delay: (200 + index * 40).ms)
            .fadeIn()
            .slideY(begin: 0.3, curve: Lx.ease),
      );
    }

    return PopScope(
      canPop: _saved,
      child: Scaffold(
        appBar: AppBar(
          automaticallyImplyLeading: false,
          title: const Text('Recovery codes'),
        ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(22, 8, 22, 24),
          children: [
            if (widget.firstTime)
              const Align(
                alignment: Alignment.centerLeft,
                child: Stamp(text: 'Two-step on', color: Lx.green, size: 14),
              ),
            if (widget.firstTime) const SizedBox(height: 22),
            Text('Keep these\nsomewhere safe', style: Lx.display(34)),
            const SizedBox(height: 8),
            Text(
              'If you lose your phone, each code lets you sign in once. This is the only time we\'ll show them.',
              style: Lx.text(14.5, color: Lx.muted, height: 1.5),
            ),
            const SizedBox(height: 20),
            LxCard(
              padding: const EdgeInsets.all(12),
              child: GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                childAspectRatio: 3.4,
                children: grid,
              ),
            ),
            const SizedBox(height: 12),
            LxButton(
              label: 'Copy all',
              style: LxButtonStyle.outline,
              icon: Icons.copy_rounded,
              onPressed: _copyAll,
            ),
            const SizedBox(height: 18),
            InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () => setState(() => _saved = !_saved),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  children: [
                    Checkbox(
                      value: _saved,
                      activeColor: Lx.ink,
                      onChanged: (value) =>
                          setState(() => _saved = value == true),
                    ),
                    Expanded(
                      child: Text(
                        'I\'ve stored these codes safely',
                        style: Lx.text(14.5, weight: FontWeight.w600),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(22, 4, 22, 12),
            child: LxButton(
              label: 'Done',
              onPressed: _saved ? () => Navigator.of(context).pop() : null,
            ),
          ),
        ),
      ),
    );
  }
}
