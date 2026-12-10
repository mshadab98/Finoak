import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';

enum LxButtonStyle { ink, outline, ghost, ghostOnDark, danger }

/// App का button।
///  - दबाने पर हल्का सा अंदर धँसता है (scale) + haptic
///  - loading पर text की जगह छोटा spinner, चौड़ाई वही रहती है
class LxButton extends StatefulWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final LxButtonStyle style;
  final IconData? icon;
  final bool expand;

  const LxButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
    this.style = LxButtonStyle.ink,
    this.icon,
    this.expand = true,
  });

  @override
  State<LxButton> createState() => _LxButtonState();
}

class _LxButtonState extends State<LxButton> {
  bool _pressed = false;

  bool get _enabled {
    return widget.onPressed != null && !widget.loading;
  }

  @override
  Widget build(BuildContext context) {
    // ink = मुख्य नीला gradient वाला button
    Gradient? gradient = Lx.brandGradient;
    Color background = Lx.blue;
    Color foreground = Colors.white;
    BorderSide border = BorderSide.none;
    List<BoxShadow> shadow = [
      BoxShadow(
        color: Lx.blue.withValues(alpha: 0.28),
        blurRadius: 18,
        offset: const Offset(0, 8),
      ),
    ];

    if (widget.style != LxButtonStyle.ink) {
      gradient = null;
      shadow = [];
    }
    if (widget.style == LxButtonStyle.outline) {
      background = Lx.card;
      foreground = Lx.ink;
      border = const BorderSide(color: Lx.line, width: 1.2);
    } else if (widget.style == LxButtonStyle.ghost) {
      background = Colors.transparent;
      foreground = Lx.blue;
    } else if (widget.style == LxButtonStyle.ghostOnDark) {
      background = Colors.transparent;
      foreground = Colors.white;
    } else if (widget.style == LxButtonStyle.danger) {
      background = Lx.dangerSoft;
      foreground = Lx.danger;
    }

    if (widget.onPressed == null) {
      foreground = foreground.withValues(alpha: 0.5);
      if (widget.style == LxButtonStyle.ink) {
        gradient = null;
        shadow = [];
        background = Lx.blue.withValues(alpha: 0.35);
        foreground = Colors.white.withValues(alpha: 0.9);
      }
    }

    Widget content;
    if (widget.loading) {
      content = SizedBox(
        width: 18,
        height: 18,
        child: CircularProgressIndicator(strokeWidth: 2, color: foreground),
      );
    } else {
      final List<Widget> children = [];
      if (widget.icon != null) {
        children.add(Icon(widget.icon, size: 18, color: foreground));
        children.add(const SizedBox(width: 8));
      }
      children.add(
        Text(
          widget.label,
          style: Lx.text(16, weight: FontWeight.w700, color: foreground),
        ),
      );
      content = Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: children,
      );
    }

    double scale = 1;
    if (_pressed) {
      scale = 0.97;
    }

    return Semantics(
      button: true,
      enabled: _enabled,
      label: widget.label,
      child: GestureDetector(
        onTapDown: (_) {
          if (_enabled) {
            setState(() => _pressed = true);
          }
        },
        onTapCancel: () => setState(() => _pressed = false),
        onTapUp: (_) => setState(() => _pressed = false),
        onTap: () {
          if (_enabled) {
            HapticFeedback.lightImpact();
            widget.onPressed!();
          }
        },
        child: AnimatedScale(
          scale: scale,
          duration: Lx.quick,
          curve: Lx.ease,
          child: AnimatedContainer(
            duration: Lx.quick,
            height: 54,
            width: widget.expand ? double.infinity : null,
            padding: const EdgeInsets.symmetric(horizontal: 22),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: background,
              gradient: gradient,
              boxShadow: shadow,
              borderRadius: BorderRadius.circular(100),
              border: Border.fromBorderSide(border),
            ),
            child: AnimatedSwitcher(duration: Lx.quick, child: content),
          ),
        ),
      ),
    );
  }
}
