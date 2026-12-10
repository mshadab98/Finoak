import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/code_input.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import 'auth_scaffold.dart';
import 'login_screen.dart';

/// Login का दूसरा कदम: authenticator app का 6 अंकों का code,
/// या फ़ोन पास न हो तो एक recovery code।
class MfaChallengeScreen extends StatefulWidget {
  final String email;
  final String password;

  const MfaChallengeScreen({
    super.key,
    required this.email,
    required this.password,
  });

  @override
  State<MfaChallengeScreen> createState() => _MfaChallengeScreenState();
}

class _MfaChallengeScreenState extends State<MfaChallengeScreen> {
  final CodeInputController _code = CodeInputController();
  final TextEditingController _recovery = TextEditingController();
  bool _useRecovery = false;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    _recovery.dispose();
    super.dispose();
  }

  Future<void> _verify({String? code, String? recoveryCode}) async {
    if (_loading) {
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await AppScope.read(context).signIn(
        email: widget.email,
        password: widget.password,
        mfaCode: code,
        recoveryCode: recoveryCode,
      );
      if (mounted) {
        Navigator.of(context).popUntil((route) => route.isFirst);
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        if (error.statusCode == 401) {
          _error = 'That code didn\'t work. Codes change every 30 seconds — each can be used once.';
        } else {
          _error = error.message;
        }
      });
      _code.shake();
    }
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [];

    if (_useRecovery) {
      children.add(
        LxField(
          label: 'Recovery code',
          controller: _recovery,
          mono: true,
          autofocus: true,
          action: TextInputAction.done,
          onSubmitted: () => _verify(recoveryCode: _recovery.text.trim()),
        ),
      );
      children.add(const SizedBox(height: 24));
      children.add(
        LxButton(
          label: 'Verify recovery code',
          loading: _loading,
          onPressed: () {
            final String value = _recovery.text.trim();
            if (value.isNotEmpty) {
              _verify(recoveryCode: value);
            }
          },
        ),
      );
    } else {
      children.add(
        CodeInput(
          controller: _code,
          enabled: !_loading,
          onCompleted: (value) => _verify(code: value),
        ),
      );
      children.add(const SizedBox(height: 18));
      children.add(
        AnimatedOpacity(
          opacity: _loading ? 1 : 0,
          duration: Lx.quick,
          child: const LinearProgressIndicator(
            minHeight: 2,
            color: Lx.green,
            backgroundColor: Lx.line,
          ),
        ),
      );
    }

    if (_error != null) {
      children.add(const SizedBox(height: 18));
      children.add(noticeBox(_error!, danger: true));
    }

    children.add(const SizedBox(height: 22));
    children.add(
      Center(
        child: TextButton(
          onPressed: () => setState(() {
            _useRecovery = !_useRecovery;
            _error = null;
          }),
          child: Text(
            _useRecovery
                ? 'Use authenticator app instead'
                : 'Lost your phone? Use a recovery code',
            style: Lx.text(14, weight: FontWeight.w600, color: Lx.blue),
          ),
        ),
      ),
    );

    return AuthScaffold(
      eyebrow: 'Two-step check',
      title: 'Verify It\'s You',
      heroIcon: Icons.shield_outlined,
      subtitle: _useRecovery
          ? 'Each recovery code works exactly once. You saved them when you turned on two-step.'
          : 'Open your authenticator app and enter the 6-digit code for Finoak.',
      children: children,
    );
  }
}
