import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/code_input.dart';

/// नीचे से sheet: 6 अंकों का code लो और action चलाओ।
/// गलत code पर sheet बंद नहीं होती — box हिलते हैं, फिर कोशिश करो।
/// सफल हो तो action का नतीजा लौटाता है; बंद कर दिया तो null।
Future<T?> showCodeSheet<T>(
  BuildContext context, {
  required String title,
  required String message,
  required Future<T> Function(String code) action,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Lx.paper,
    showDragHandle: true,
    builder: (sheetContext) {
      return _CodeSheet<T>(title: title, message: message, action: action);
    },
  );
}

class _CodeSheet<T> extends StatefulWidget {
  final String title;
  final String message;
  final Future<T> Function(String code) action;

  const _CodeSheet({
    required this.title,
    required this.message,
    required this.action,
  });

  @override
  State<_CodeSheet<T>> createState() => _CodeSheetState<T>();
}

class _CodeSheetState<T> extends State<_CodeSheet<T>> {
  final CodeInputController _code = CodeInputController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _run(String code) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final T result = await widget.action(code);
      if (mounted) {
        Navigator.of(context).pop(result);
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _busy = false;
        if (error.statusCode == 401) {
          _error =
              'That code didn\'t match. Wait for a fresh one and try again.';
        } else {
          _error = error.message;
        }
      });
      _code.shake();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        24,
        0,
        24,
        24 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.title, style: Lx.display(30)),
          const SizedBox(height: 8),
          Text(widget.message, style: Lx.text(14.5, color: Lx.muted)),
          const SizedBox(height: 22),
          CodeInput(controller: _code, enabled: !_busy, onCompleted: _run),
          const SizedBox(height: 14),
          SizedBox(
            height: 20,
            child: _busy
                ? const LinearProgressIndicator(
                    minHeight: 2,
                    color: Lx.green,
                    backgroundColor: Lx.line,
                  )
                : (_error == null
                      ? null
                      : Text(_error!, style: Lx.text(13, color: Lx.danger))),
          ),
        ],
      ),
    );
  }
}
