import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../core/validators.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import 'auth_scaffold.dart';
import 'mfa_challenge_screen.dart';
import 'register_screen.dart';

/// Login: email + password. MFA चालू हो तो अगली screen पर code।
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  String? _emailError;
  String? _passwordError;
  String? _formError;
  bool _loading = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _emailError = Validators.email(_email.text);
      _passwordError = Validators.loginPassword(_password.text);
      _formError = null;
    });
    if (_emailError != null || _passwordError != null) {
      return;
    }

    setState(() => _loading = true);
    final String email = _email.text.trim().toLowerCase();
    try {
      await AppScope.read(context)
          .signIn(email: email, password: _password.text);
      // Login हो गया: root अपने आप home दिखाएगा; ये screens हटा दो
      if (mounted) {
        Navigator.of(context).popUntil((route) => route.isFirst);
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      if (error.isMfaRequired) {
        setState(() => _loading = false);
        Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) =>
                MfaChallengeScreen(email: email, password: _password.text),
          ),
        );
        return;
      }
      setState(() {
        _loading = false;
        // सुरक्षा: कभी मत बताओ कि email गलत है या password — एक ही message
        if (error.statusCode == 401) {
          _formError = 'Email or password is incorrect. After 5 wrong tries the account pauses for 15 minutes.';
        } else {
          _formError = error.message;
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final String? reason = AppScope.of(context).signedOutReason;

    final List<Widget> children = [];
    if (reason != null) {
      children.add(_Notice(text: reason));
      children.add(const SizedBox(height: 20));
    }
    children.addAll([
      LxField(
        label: 'Email Address',
        controller: _email,
        icon: Icons.mail_outline,
        keyboard: TextInputType.emailAddress,
        autofill: const [AutofillHints.email],
        error: _emailError,
      ),
      const SizedBox(height: 14),
      LxField(
        label: 'Password',
        icon: Icons.lock_outline,
        controller: _password,
        obscure: true,
        action: TextInputAction.done,
        autofill: const [AutofillHints.password],
        error: _passwordError,
        onSubmitted: _submit,
      ),
    ]);
    if (_formError != null) {
      children.add(const SizedBox(height: 16));
      children.add(_Notice(text: _formError!, danger: true));
    }
    children.add(const SizedBox(height: 28));
    children.add(
      LxButton(label: 'Sign In', loading: _loading, onPressed: _submit),
    );

    return AutofillGroup(
      child: AuthScaffold(
        eyebrow: 'Welcome back',
        title: 'Welcome Back 👋',
        subtitle: 'Sign in to your account',
        dark: true,
        bottom: TextButton(
          onPressed: () {
            final NavigatorState navigator = Navigator.of(context);
            final MaterialPageRoute<void> route = MaterialPageRoute(
              builder: (_) => const RegisterScreen(),
            );
            // Login सबसे नीचे (root) हो तो उसे हटाना नहीं — ऊपर खोलो
            if (navigator.canPop()) {
              navigator.pushReplacement(route);
            } else {
              navigator.push(route);
            }
          },
          child: Text.rich(
            TextSpan(
              text: "Don't have an account?  ",
              style: Lx.text(14, color: Colors.white.withValues(alpha: 0.7)),
              children: [
                TextSpan(
                  text: 'Sign Up',
                  style: Lx.text(
                    14,
                    weight: FontWeight.w700,
                    color: const Color(0xFF6FB2FF),
                  ),
                ),
              ],
            ),
          ),
        ),
        children: children,
      ),
    );
  }
}

/// छोटी सूचना-पट्टी।
class _Notice extends StatelessWidget {
  final String text;
  final bool danger;

  const _Notice({required this.text, this.danger = false});

  @override
  Widget build(BuildContext context) {
    Color color = Lx.brass;
    Color background = Lx.brassSoft;
    IconData icon = Icons.info_outline;
    if (danger) {
      color = Lx.danger;
      background = Lx.dangerSoft;
      icon = Icons.error_outline;
    }
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: Lx.text(13.5, color: Lx.ink, height: 1.45),
            ),
          ),
        ],
      ),
    );
  }
}

/// दूसरी screens भी इस्तेमाल करें।
Widget noticeBox(String text, {bool danger = false}) {
  return _Notice(text: text, danger: danger);
}
