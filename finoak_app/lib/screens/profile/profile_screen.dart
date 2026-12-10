import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../core/api/api_error.dart';
import '../../core/validators.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';

/// Profile: नाम बदलो, details देखो, sign out।
class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  Future<void> _editName(BuildContext context, AppUser user) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Lx.paper,
      showDragHandle: true,
      builder: (_) => _EditNameSheet(initial: user.fullName),
    );
  }

  Future<void> _signOut(BuildContext context) async {
    final bool sure = await confirmSheet(
      context,
      title: 'Sign out?',
      message: 'You\'ll need your password (and code, if two-step is on) to come back.',
      confirmLabel: 'Sign out',
    );
    if (sure && context.mounted) {
      await AppScope.read(context).signOut();
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppState app = AppScope.of(context);
    final AppUser? user = app.user;
    if (user == null) {
      return const SizedBox.shrink();
    }

    String since = '—';
    if (user.createdAt != null) {
      since = shortDate(user.createdAt!);
    }

    final List<Widget> children = [
      Center(
        child: Container(
          width: 96,
          height: 96,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            gradient: Lx.brandGradient,
            shape: BoxShape.circle,
            border: Border.all(color: Colors.white, width: 4),
            boxShadow: Lx.softShadow(),
          ),
          child: Text(
            user.initials,
            style: Lx.display(40, color: Colors.white),
          ),
        ),
      ),
      const SizedBox(height: 16),
      Center(
        child: Text(
          user.fullName,
          textAlign: TextAlign.center,
          style: Lx.text(22, weight: FontWeight.w800),
        ),
      ),
      const SizedBox(height: 4),
      Center(
        child: Text(user.email, style: Lx.text(14.5, color: Lx.muted)),
      ),
      const SizedBox(height: 14),
      const Center(child: SandboxBadge()),
      const SizedBox(height: 28),
      const SectionLabel('Account'),
      LxCard(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        child: Column(
          children: [
            LxRow(
              icon: Icons.edit_outlined,
              title: 'Full name',
              subtitle: user.fullName,
              onTap: () => _editName(context, user),
            ),
            LxRow(
              icon: Icons.mail_outline,
              title: 'Email',
              subtitle: user.email,
            ),
            LxRow(
              icon: Icons.event_outlined,
              title: 'Member since',
              subtitle: since,
            ),
            LxRow(
              icon: Icons.badge_outlined,
              title: 'Account ID',
              subtitle: user.id.substring(0, 8).toUpperCase(),
            ),
          ],
        ),
      ),
      const SizedBox(height: 22),
      LxButton(
        label: 'Sign out',
        style: LxButtonStyle.outline,
        icon: Icons.logout,
        onPressed: () => _signOut(context),
      ),
      const SizedBox(height: 18),
      Center(
        child: Text(
          'Finoak · virtual money only · no real funds or personal data',
          textAlign: TextAlign.center,
          style: Lx.text(12, color: Lx.muted),
        ),
      ),
    ];

    final List<Widget> animated = [];
    for (int index = 0; index < children.length; index++) {
      animated.add(
        children[index]
            .animate(delay: (index * 30).ms)
            .fadeIn(duration: 350.ms),
      );
    }

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(22, 28, 22, 120),
        children: animated,
      ),
    );
  }
}

class _EditNameSheet extends StatefulWidget {
  final String initial;

  const _EditNameSheet({required this.initial});

  @override
  State<_EditNameSheet> createState() => _EditNameSheetState();
}

class _EditNameSheetState extends State<_EditNameSheet> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial,
  );
  String? _error;
  bool _loading = false;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final String? error = Validators.fullName(_name.text);
    setState(() => _error = error);
    if (error != null) {
      return;
    }
    setState(() => _loading = true);
    final AppState app = AppScope.read(context);
    final String name = _name.text.trim();
    try {
      await app.api.updateProfile(name);
      app.updateUserName(name);
      if (mounted) {
        Navigator.of(context).pop();
        showToast(context, 'Name updated');
      }
    } on ApiError catch (error) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = error.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        24,
        0,
        24,
        20 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Your name', style: Lx.text(20, weight: FontWeight.w800)),
          const SizedBox(height: 18),
          LxField(
            label: 'Full name',
            controller: _name,
            autofocus: true,
            capitalization: TextCapitalization.words,
            action: TextInputAction.done,
            error: _error,
            onSubmitted: _save,
          ),
          const SizedBox(height: 20),
          LxButton(label: 'Save', loading: _loading, onPressed: _save),
        ],
      ),
    );
  }
}
