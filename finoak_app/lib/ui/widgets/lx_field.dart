import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';

/// Text field: ऊपर छोटा label, नीचे error, focus पर स्याही वाला border।
class LxField extends StatefulWidget {
  final String label;
  final TextEditingController controller;
  final String? hint;
  final String? error;
  final bool obscure;
  final TextInputType keyboard;
  final TextInputAction action;
  final List<String>? autofill;
  final List<TextInputFormatter>? formatters;
  final TextCapitalization capitalization;
  final ValueChanged<String>? onChanged;
  final VoidCallback? onSubmitted;
  final Widget? suffix;
  final bool mono;
  final bool autofocus;

  /// बाईं तरफ़ icon। दिया हो तो ऊपर label नहीं — label अंदर hint बनता है (mockup जैसा)।
  final IconData? icon;

  const LxField({
    super.key,
    required this.label,
    required this.controller,
    this.hint,
    this.error,
    this.obscure = false,
    this.keyboard = TextInputType.text,
    this.action = TextInputAction.next,
    this.autofill,
    this.formatters,
    this.capitalization = TextCapitalization.none,
    this.onChanged,
    this.onSubmitted,
    this.suffix,
    this.mono = false,
    this.autofocus = false,
    this.icon,
  });

  @override
  State<LxField> createState() => _LxFieldState();
}

class _LxFieldState extends State<LxField> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) {
    final bool hasError = widget.error != null;

    Widget? suffix = widget.suffix;
    if (widget.obscure) {
      suffix = IconButton(
        tooltip: _hidden ? 'Show password' : 'Hide password',
        onPressed: () => setState(() => _hidden = !_hidden),
        icon: Icon(
          _hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined,
          size: 20,
          color: Lx.muted,
        ),
      );
    }

    TextStyle inputStyle = Lx.text(16, weight: FontWeight.w500);
    if (widget.mono) {
      inputStyle = Lx.mono(16, spacing: 0.5);
    }

    Widget? prefix;
    String? hint = widget.hint;
    if (widget.icon != null) {
      prefix = Icon(widget.icon, size: 20, color: Lx.muted);
      hint ??= widget.label;
    }

    Color borderColor = Lx.line;
    if (hasError) {
      borderColor = Lx.danger;
    }

    final List<Widget> top = [];
    if (widget.icon == null) {
      top.add(
        Text(widget.label, style: Lx.text(13.5, weight: FontWeight.w600)),
      );
      top.add(const SizedBox(height: 8));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ...top,
        TextField(
          controller: widget.controller,
          obscureText: widget.obscure && _hidden,
          keyboardType: widget.keyboard,
          textInputAction: widget.action,
          autofillHints: widget.autofill,
          inputFormatters: widget.formatters,
          textCapitalization: widget.capitalization,
          autocorrect: false,
          enableSuggestions: !widget.obscure,
          autofocus: widget.autofocus,
          onChanged: widget.onChanged,
          onSubmitted: (_) {
            if (widget.onSubmitted != null) {
              widget.onSubmitted!();
            }
          },
          style: inputStyle,
          cursorColor: Lx.blue,
          decoration: InputDecoration(
            hintText: hint,
            prefixIcon: prefix,
            hintStyle: Lx.text(15, color: Lx.muted),
            filled: true,
            fillColor: Lx.card,
            suffixIcon: suffix,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 16,
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(Lx.radius),
              borderSide: BorderSide(color: borderColor),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(Lx.radius),
              borderSide: BorderSide(
                color: hasError ? Lx.danger : Lx.blue,
                width: 1.5,
              ),
            ),
          ),
        ),
        AnimatedSize(
          duration: Lx.quick,
          curve: Lx.ease,
          child: hasError
              ? Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.error_outline,
                        size: 15,
                        color: Lx.danger,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          widget.error!,
                          style: Lx.text(13, color: Lx.danger),
                        ),
                      ),
                    ],
                  ),
                )
              : const SizedBox(width: double.infinity),
        ),
      ],
    );
  }
}
