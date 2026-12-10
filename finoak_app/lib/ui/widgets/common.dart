import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api/api_error.dart';
import '../theme.dart';

/// नीचे से छोटा सा message।
void showToast(BuildContext context, String message, {bool error = false}) {
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  messenger.hideCurrentSnackBar();
  Color background = Lx.ink;
  IconData icon = Icons.check_circle_outline;
  if (error) {
    background = Lx.danger;
    icon = Icons.error_outline;
    HapticFeedback.mediumImpact();
  }
  messenger.showSnackBar(
    SnackBar(
      backgroundColor: background,
      content: Row(
        children: [
          Icon(icon, color: Lx.paper, size: 18),
          const SizedBox(width: 10),
          Expanded(
            child: Text(message, style: Lx.text(14, color: Lx.paper)),
          ),
        ],
      ),
    ),
  );
}

/// किसी भी error से user को दिखाने लायक message।
String messageOf(Object error) {
  if (error is ApiError) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

/// Card: हल्की छाया वाला सफ़ेद-सा डिब्बा।
class LxCard extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color color;

  const LxCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(18),
    this.onTap,
    this.color = Lx.card,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        boxShadow: Lx.softShadow(),
      ),
      child: Material(
        color: color,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onTap,
          child: Container(
            padding: padding,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: Lx.line.withValues(alpha: 0.6)),
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

/// Section का छोटा heading ("SECURITY")।
class SectionLabel extends StatelessWidget {
  final String text;

  const SectionLabel(this.text, {super.key});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 10, top: 6),
      child: Text(text.toUpperCase(), style: Lx.eyebrow()),
    );
  }
}

/// List की एक row: icon, title, subtitle, दाईं तरफ़ कुछ भी।
class LxRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;
  final Color iconColor;
  final Color iconBackground;

  const LxRow({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
    this.trailing,
    this.onTap,
    this.iconColor = Lx.blue,
    this.iconBackground = Lx.blueSoft,
  });

  @override
  Widget build(BuildContext context) {
    final List<Widget> texts = [
      Text(title, style: Lx.text(15, weight: FontWeight.w600)),
    ];
    if (subtitle != null) {
      texts.add(const SizedBox(height: 2));
      texts.add(Text(subtitle!, style: Lx.text(13, color: Lx.muted)));
    }

    Widget? end = trailing;
    if (end == null && onTap != null) {
      end = const Icon(Icons.chevron_right, color: Lx.muted);
    }

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: iconBackground,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, size: 20, color: iconColor),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: texts,
              ),
            ),
            ?end,
          ],
        ),
      ),
    );
  }
}

/// Loading के समय चमकती हुई जगह (skeleton)।
class Shimmer extends StatefulWidget {
  final double height;
  final double width;
  final double radius;

  const Shimmer({
    super.key,
    this.height = 16,
    this.width = double.infinity,
    this.radius = 8,
  });

  @override
  State<Shimmer> createState() => _ShimmerState();
}

class _ShimmerState extends State<Shimmer> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1300),
  )..repeat();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final double x = _controller.value * 3 - 1;
        return Container(
          height: widget.height,
          width: widget.width,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(widget.radius),
            gradient: LinearGradient(
              begin: Alignment(x - 1, 0),
              end: Alignment(x + 1, 0),
              colors: const [Lx.line, Color(0xFFEDE7DA), Lx.line],
            ),
          ),
        );
      },
    );
  }
}

/// गड़बड़ी होने पर: message + "फिर कोशिश करें"।
class ErrorRetry extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const ErrorRetry({super.key, required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off_outlined, color: Lx.muted, size: 32),
          const SizedBox(height: 12),
          Text(
            message,
            textAlign: TextAlign.center,
            style: Lx.text(14, color: Lx.muted),
          ),
          const SizedBox(height: 16),
          TextButton(
            onPressed: onRetry,
            child: Text(
              'Try again',
              style: Lx.text(14, weight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }
}

/// ऊपर से नीचे आने वाली sheet में पुष्टि ("क्या आप पक्का…?")।
Future<bool> confirmSheet(
  BuildContext context, {
  required String title,
  required String message,
  required String confirmLabel,
  bool danger = false,
}) async {
  final bool? result = await showModalBottomSheet<bool>(
    context: context,
    backgroundColor: Lx.paper,
    showDragHandle: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (sheetContext) {
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: Lx.display(28)),
              const SizedBox(height: 10),
              Text(message, style: Lx.text(15, color: Lx.muted)),
              const SizedBox(height: 24),
              Row(
                children: [
                  Expanded(
                    child: TextButton(
                      onPressed: () => Navigator.pop(sheetContext, false),
                      child: Text(
                        'Cancel',
                        style: Lx.text(15, weight: FontWeight.w600),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: danger ? Lx.danger : Lx.ink,
                        minimumSize: const Size.fromHeight(50),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(Lx.radius),
                        ),
                      ),
                      onPressed: () => Navigator.pop(sheetContext, true),
                      child: Text(
                        confirmLabel,
                        style: Lx.text(
                          15,
                          weight: FontWeight.w600,
                          color: Lx.paper,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    },
  );
  return result == true;
}

/// "2 min ago" जैसा समय।
String timeAgo(DateTime time) {
  final Duration diff = DateTime.now().difference(time.toLocal());
  if (diff.inSeconds < 60) {
    return 'just now';
  }
  if (diff.inMinutes < 60) {
    return '${diff.inMinutes} min ago';
  }
  if (diff.inHours < 24) {
    return '${diff.inHours} h ago';
  }
  if (diff.inDays < 30) {
    return '${diff.inDays} d ago';
  }
  return shortDate(time);
}

const List<String> _months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/// "10 Dec 2026"
String shortDate(DateTime time) {
  final DateTime local = time.toLocal();
  return '${local.day} ${_months[local.month - 1]} ${local.year}';
}
