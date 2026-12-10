import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../core/validators.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import '../auth/register_screen.dart';

/// Password बदलो। Backend इसके बाद हर device से logout कर देता है।
class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final TextEditingController _current = TextEditingController();
  final TextEditingController _next = TextEditingController();
  String? _currentError;
  String? _nextError;
  bool _loading = false;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _currentError = Validators.loginPassword(_current.text);
      _nextError = null;
      if (!Validators.isStrongPassword(_next.text)) {
        _nextError = 'Your new password needs every item below';
      } else if (_next.text == _current.text) {
        _nextError = 'Choose a password you haven\'t used here';
      }
    });
    if (_currentError != null || _nextError != null) {
      return;
    }
    setState(() => _loading = true);
    final AppState app = AppScope.read(context);
    try {
      await app.api.changePassword(
        currentPassword: _current.text,
        newPassword: _next.text,
      );
      await app.forgetLocally(
        reason: 'Password changed. Sign in with your new password.',
      );
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        if (error.statusCode == 400 &&
            error.message.toLowerCase().contains('current')) {
          _currentError = 'That isn\'t your current password';
        } else {
          _nextError = error.message;
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Change password')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(22, 8, 22, 24),
        children: [
          Text('Change Password', style: Lx.display(34)),
          const SizedBox(height: 8),
          Text(
            'For safety, every device — including this one — signs out afterwards.',
            style: Lx.text(14.5, color: Lx.muted, height: 1.5),
          ),
          const SizedBox(height: 24),
          LxField(
            label: 'Current password',
            controller: _current,
            obscure: true,
            autofill: const [AutofillHints.password],
            error: _currentError,
          ),
          const SizedBox(height: 18),
          LxField(
            label: 'New password',
            controller: _next,
            obscure: true,
            autofill: const [AutofillHints.newPassword],
            action: TextInputAction.done,
            error: _nextError,
            onChanged: (_) => setState(() {}),
            onSubmitted: _submit,
          ),
          const SizedBox(height: 14),
          PasswordChecklist(password: _next.text),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 4, 22, 12),
          child: LxButton(
            label: 'Change password',
            loading: _loading,
            onPressed: _submit,
          ),
        ),
      ),
    );
  }
}
