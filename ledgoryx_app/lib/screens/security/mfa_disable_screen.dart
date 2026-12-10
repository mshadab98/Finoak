import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/code_input.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';

/// Two-step बंद करना: password + अभी का code — दोनों ज़रूरी।
class MfaDisableScreen extends StatefulWidget {
  const MfaDisableScreen({super.key});

  @override
  State<MfaDisableScreen> createState() => _MfaDisableScreenState();
}

class _MfaDisableScreenState extends State<MfaDisableScreen> {
  final TextEditingController _password = TextEditingController();
  final CodeInputController _code = CodeInputController();
  String? _error;
  bool _loading = false;

  @override
  void dispose() {
    _password.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_password.text.isEmpty || _code.value.length != 6) {
      setState(() => _error = 'Enter your password and the 6-digit code');
      return;
    }
    final bool sure = await confirmSheet(
      context,
      title: 'Turn off two-step?',
      message: 'Anyone with your password could then sign in. We recommend keeping it on.',
      confirmLabel: 'Turn off',
      danger: true,
    );
    if (!sure || !mounted) {
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await AppScope.read(context).api
          .mfaDisable(currentPassword: _password.text, code: _code.value);
      if (mounted) {
        showToast(context, 'Two-step sign-in is off');
        Navigator.of(context).pop();
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        if (error.statusCode == 401) {
          _error = 'Password or code is incorrect';
        } else {
          _error = error.message;
        }
      });
      _code.shake();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Turn off two-step')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(22, 8, 22, 24),
        children: [
          Text('Prove it\'s you', style: Lx.display(34)),
          const SizedBox(height: 8),
          Text(
            'Both your password and a fresh code are required.',
            style: Lx.text(14.5, color: Lx.muted),
          ),
          const SizedBox(height: 24),
          LxField(
            label: 'Current password',
            controller: _password,
            obscure: true,
            action: TextInputAction.done,
          ),
          const SizedBox(height: 22),
          Text('AUTHENTICATOR CODE', style: Lx.eyebrow()),
          const SizedBox(height: 8),
          CodeInput(
            controller: _code,
            autofocus: false,
            enabled: !_loading,
            onCompleted: (_) {},
          ),
          if (_error != null) ...[
            const SizedBox(height: 14),
            Text(_error!, style: Lx.text(13.5, color: Lx.danger)),
          ],
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 4, 22, 12),
          child: LxButton(
            label: 'Turn off',
            style: LxButtonStyle.danger,
            loading: _loading,
            onPressed: _submit,
          ),
        ),
      ),
    );
  }
}
