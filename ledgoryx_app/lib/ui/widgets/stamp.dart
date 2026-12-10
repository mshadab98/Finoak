import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart';

/// रबर-स्टैम्प: जैसे बैंक का क्लर्क काग़ज़ पर ठप्पा लगाता है।
/// ऊपर से बड़ा होकर "धप्प" से बैठता है, थोड़ा तिरछा, किनारे घिसे हुए।
class Stamp extends StatefulWidget {
  final String text;
  final Color color;
  final double angle;
  final bool animate;
  final double size;

  const Stamp({
    super.key,
    required this.text,
    required this.color,
    this.angle = -0.12,
    this.animate = true,
    this.size = 15,
  });

  @override
  State<Stamp> createState() => _StampState();
}

class _StampState extends State<Stamp> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 520),
    );
    if (widget.animate) {
      Future.delayed(const Duration(milliseconds: 250), () {
        if (mounted) {
          _controller.forward();
          Future.delayed(const Duration(milliseconds: 330), () {
            HapticFeedback.mediumImpact();
          });
        }
      });
    } else {
      _controller.value = 1;
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        final double t = Curves.easeInCubic.transform(_controller.value);
        // 2.2x से 1x तक गिरता है; आख़िर में हल्का सा दबाव (0.96 → 1)
        double scale = 2.2 - 1.2 * t;
        if (_controller.value > 0.85) {
          final double settle = (_controller.value - 0.85) / 0.15;
          scale = 0.96 + 0.04 * settle;
        }
        final double opacity = (_controller.value * 2.5).clamp(0.0, 1.0);
        return Opacity(
          opacity: opacity,
          child: Transform.rotate(
            angle: widget.angle,
            child: Transform.scale(scale: scale, child: child),
          ),
        );
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          border: Border.all(
            color: widget.color.withValues(alpha: 0.85),
            width: 2.2,
          ),
          borderRadius: BorderRadius.circular(6),
        ),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          decoration: BoxDecoration(
            border: Border.all(
              color: widget.color.withValues(alpha: 0.6),
              width: 1,
            ),
            borderRadius: BorderRadius.circular(3),
          ),
          child: Text(
            widget.text.toUpperCase(),
            style: Lx.mono(
              widget.size,
              weight: FontWeight.w800,
              color: widget.color.withValues(alpha: 0.88),
              spacing: 2.5,
            ),
          ),
        ),
      ),
    );
  }
}
