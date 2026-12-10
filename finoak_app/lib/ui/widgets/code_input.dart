import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';

/// 6 अंकों वाला code डालने का box (authenticator app का code)।
///  - एक छुपा TextField, ऊपर 6 सुंदर boxes
///  - SMS/OTP autofill चलता है
///  - गलत code पर box हिलते हैं (shake) — controller.shake() से
///  - 6 अंक पूरे होते ही onCompleted
class CodeInput extends StatefulWidget {
  final CodeInputController controller;
  final ValueChanged<String> onCompleted;
  final bool enabled;
  final bool autofocus;

  const CodeInput({
    super.key,
    required this.controller,
    required this.onCompleted,
    this.enabled = true,
    this.autofocus = true,
  });

  @override
  State<CodeInput> createState() => _CodeInputState();
}

/// बाहर से code input को चलाने के लिए: clear, shake।
class CodeInputController extends ChangeNotifier {
  final TextEditingController text = TextEditingController();
  int _shakeCount = 0;

  String get value {
    return text.text;
  }

  void clear() {
    text.clear();
    notifyListeners();
  }

  /// गलत code: हिलाओ और साफ़ करो।
  void shake() {
    _shakeCount = _shakeCount + 1;
    HapticFeedback.heavyImpact();
    text.clear();
    notifyListeners();
  }

  @override
  void dispose() {
    text.dispose();
    super.dispose();
  }
}

class _CodeInputState extends State<CodeInput>
    with SingleTickerProviderStateMixin {
  static const int length = 6;
  final FocusNode _focus = FocusNode();
  late final AnimationController _shake;
  int _lastShakeCount = 0;

  @override
  void initState() {
    super.initState();
    _shake = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 420),
    );
    widget.controller.addListener(_onControllerChanged);
    widget.controller.text.addListener(_onTextChanged);
  }

  void _onControllerChanged() {
    if (widget.controller._shakeCount != _lastShakeCount) {
      _lastShakeCount = widget.controller._shakeCount;
      _shake.forward(from: 0);
    }
    setState(() {});
  }

  void _onTextChanged() {
    setState(() {});
    final String value = widget.controller.text.text;
    if (value.length == length) {
      HapticFeedback.selectionClick();
      widget.onCompleted(value);
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onControllerChanged);
    widget.controller.text.removeListener(_onTextChanged);
    _shake.dispose();
    _focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final String value = widget.controller.text.text;

    final List<Widget> boxes = [];
    for (int index = 0; index < length; index++) {
      if (index == 3) {
        // बीच में छोटा सा gap — "123 456" जैसे पढ़ने में आसान
        boxes.add(const SizedBox(width: 14));
      }
      String digit = '';
      if (index < value.length) {
        digit = value.substring(index, index + 1);
      }
      final bool isCurrent = index == value.length && _focus.hasFocus;
      boxes.add(
        Expanded(
          child: _DigitBox(digit: digit, active: isCurrent),
        ),
      );
      if (index != length - 1 && index != 2) {
        boxes.add(const SizedBox(width: 8));
      }
    }

    return AnimatedBuilder(
      animation: _shake,
      builder: (context, child) {
        // कम होती हुई sine wave = असली जैसा "ना" वाला हिलना
        final double t = _shake.value;
        final double offset = math.sin(t * math.pi * 6) * 10 * (1 - t);
        return Transform.translate(offset: Offset(offset, 0), child: child);
      },
      child: GestureDetector(
        onTap: () => _focus.requestFocus(),
        child: Stack(
          children: [
            Row(children: boxes),
            // असली input — दिखता नहीं, पर keyboard और autofill इसी से
            Positioned.fill(
              child: Opacity(
                opacity: 0,
                child: TextField(
                  controller: widget.controller.text,
                  focusNode: _focus,
                  enabled: widget.enabled,
                  autofocus: widget.autofocus,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  maxLength: length,
                  showCursor: false,
                  enableInteractiveSelection: false,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  onTap: () => setState(() {}),
                  decoration: const InputDecoration(
                    counterText: '',
                    border: InputBorder.none,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DigitBox extends StatelessWidget {
  final String digit;
  final bool active;

  const _DigitBox({required this.digit, required this.active});

  @override
  Widget build(BuildContext context) {
    Color border = Lx.line;
    if (active) {
      border = Lx.ink;
    } else if (digit.isNotEmpty) {
      border = Lx.ink3;
    }

    return AnimatedContainer(
      duration: Lx.quick,
      height: 60,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: Lx.card,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: border, width: active ? 1.6 : 1),
      ),
      child: AnimatedSwitcher(
        duration: Lx.quick,
        transitionBuilder: (child, animation) {
          return ScaleTransition(
            scale: Tween<double>(begin: 0.6, end: 1).animate(animation),
            child: FadeTransition(opacity: animation, child: child),
          );
        },
        child: Text(
          digit,
          key: ValueKey(digit),
          style: Lx.mono(24, weight: FontWeight.w600),
        ),
      ),
    );
  }
}
