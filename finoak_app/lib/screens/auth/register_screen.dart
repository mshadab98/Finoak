import 'package:flutter/material.dart';

import '../../core/api/api_error.dart';
import '../../core/validators.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import 'auth_scaffold.dart';
import 'login_screen.dart';

/// नया account: नाम, email, password। बनते ही अपने आप login।
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  String? _nameError;
  String? _emailError;
  String? _passwordError;
  String? _formError;
  bool _loading = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _nameError = Validators.fullName(_name.text);
      _emailError = Validators.email(_email.text);
      _passwordError = null;
      if (!Validators.isStrongPassword(_password.text)) {
        _passwordError = 'Your password needs every item below';
      }
      _formError = null;
    });
    if (_nameError != null || _emailError != null || _passwordError != null) {
      return;
    }

    setState(() => _loading = true);
    final AppState app = AppScope.read(context);
    final String email = _email.text.trim().toLowerCase();
    try {
      await app.api.register(
        email: email,
        password: _password.text,
        fullName: _name.text.trim(),
      );
      await app.signIn(email: email, password: _password.text);
      if (mounted) {
        Navigator.of(context).popUntil((route) => route.isFirst);
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() {
        _loading = false;
        if (error.statusCode == 409) {
          _emailError = 'An account with this email already exists';
        } else {
          _formError = error.message;
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> children = [
      LxField(
        label: 'Full Name',
        controller: _name,
        icon: Icons.person_outline,
        capitalization: TextCapitalization.words,
        autofill: const [AutofillHints.name],
        error: _nameError,
      ),
      const SizedBox(height: 14),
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
        label: 'Create Password',
        icon: Icons.lock_outline,
        controller: _password,
        obscure: true,
        action: TextInputAction.done,
        autofill: const [AutofillHints.newPassword],
        error: _passwordError,
        onChanged: (_) => setState(() {}),
        onSubmitted: _submit,
      ),
      const SizedBox(height: 14),
      PasswordChecklist(password: _password.text),
    ];

    if (_formError != null) {
      children.add(const SizedBox(height: 16));
      children.add(noticeBox(_formError!, danger: true));
    }
    children.add(const SizedBox(height: 28));
    children.add(
      LxButton(label: 'Create Account', loading: _loading, onPressed: _submit),
    );
    children.add(const SizedBox(height: 14));
    children.add(
      Text(
        'Finoak is a sandbox: balances are virtual and KYC accepts dummy documents only.',
        textAlign: TextAlign.center,
        style: Lx.text(12.5, color: Lx.muted, height: 1.5),
      ),
    );

    return AutofillGroup(
      child: AuthScaffold(
        eyebrow: 'New account',
        title: 'Create Your Account',
        subtitle: 'Open your Finoak digital banking account in a few steps.',
        bottom: TextButton(
          onPressed: () {
            Navigator.of(context).pushReplacement(
              MaterialPageRoute(builder: (_) => const LoginScreen()),
            );
          },
          child: Text.rich(
            TextSpan(
              text: 'Already have an account?  ',
              style: Lx.text(14, color: Lx.muted),
              children: [
                TextSpan(
                  text: 'Sign In',
                  style: Lx.text(14, weight: FontWeight.w700, color: Lx.blue),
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

/// Password के नियम: पूरा होते ही हरा tick "भर" जाता है।
class PasswordChecklist extends StatelessWidget {
  final String password;

  const PasswordChecklist({super.key, required this.password});

  @override
  Widget build(BuildContext context) {
    final List<Widget> rows = [];
    for (final rule in Validators.passwordRules(password)) {
      rows.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            children: [
              AnimatedContainer(
                duration: Lx.quick,
                curve: Lx.ease,
                width: 16,
                height: 16,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: rule.passed ? Lx.green : Colors.transparent,
                  border: Border.all(
                    color: rule.passed ? Lx.green : Lx.line,
                    width: 1.4,
                  ),
                ),
                child: AnimatedScale(
                  scale: rule.passed ? 1 : 0,
                  duration: Lx.quick,
                  curve: Curves.easeOutBack,
                  child: const Icon(Icons.check, size: 11, color: Colors.white),
                ),
              ),
              const SizedBox(width: 10),
              AnimatedDefaultTextStyle(
                duration: Lx.quick,
                style: Lx.text(13, color: rule.passed ? Lx.ink : Lx.muted),
                child: Text(rule.label),
              ),
            ],
          ),
        ),
      );
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: rows);
  }
}
