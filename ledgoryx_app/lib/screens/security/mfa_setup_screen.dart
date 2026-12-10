import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api/api_error.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/code_input.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import 'recovery_codes_screen.dart';

/// Two-step चालू करना:
///  1. QR scan करो (या secret copy करो / सीधे app खोलो)
///  2. App का पहला code डालो → चालू, और recovery codes मिलते हैं
class MfaSetupScreen extends StatefulWidget {
  const MfaSetupScreen({super.key});

  @override
  State<MfaSetupScreen> createState() => _MfaSetupScreenState();
}

class _MfaSetupScreenState extends State<MfaSetupScreen> {
  String? _uri;
  String? _error;
  bool _verifying = false;
  bool _showSecret = false;
  final CodeInputController _code = CodeInputController();

  @override
  void initState() {
    super.initState();
    _enroll();
  }

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _enroll() async {
    setState(() => _error = null);
    try {
      final String uri = await AppScope.read(context).api.mfaEnroll();
      if (mounted) {
        setState(() => _uri = uri);
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      if (error.statusCode == 409) {
        setState(() => _error = 'Two-step is already on for this account.');
      } else {
        setState(() => _error = error.message);
      }
    }
  }

  /// otpauth link में से secret निकालो (हाथ से डालने के लिए)।
  String _secret() {
    final Uri parsed = Uri.parse(_uri!);
    final String? secret = parsed.queryParameters['secret'];
    if (secret == null) {
      return '';
    }
    return secret;
  }

  /// "ABCD EFGH IJKL …" — पढ़ने में आसान।
  String _grouped(String secret) {
    final StringBuffer buffer = StringBuffer();
    for (int index = 0; index < secret.length; index++) {
      if (index > 0 && index % 4 == 0) {
        buffer.write(' ');
      }
      buffer.write(secret[index]);
    }
    return buffer.toString();
  }

  Future<void> _openAuthenticator() async {
    final bool opened = await launchUrl(
      Uri.parse(_uri!),
      mode: LaunchMode.externalApplication,
    );
    if (!opened && mounted) {
      showToast(
        context,
        'No authenticator app found. Scan the code or copy the key instead.',
        error: true,
      );
    }
  }

  Future<void> _confirm(String code) async {
    setState(() => _verifying = true);
    try {
      final List<String> codes = await AppScope.read(context).api
          .mfaConfirm(code);
      if (!mounted) {
        return;
      }
      HapticFeedback.heavyImpact();
      await Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => RecoveryCodesScreen(codes: codes, firstTime: true),
        ),
      );
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _verifying = false);
      _code.shake();
      if (error.statusCode != 401) {
        showToast(context, error.message, error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_error != null) {
      body = Center(
        child: ErrorRetry(message: _error!, onRetry: _enroll),
      );
    } else if (_uri == null) {
      body = const Center(
        child: CircularProgressIndicator(color: Lx.ink, strokeWidth: 2),
      );
    } else {
      body = _content();
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Two-step sign-in')),
      body: body,
    );
  }

  Widget _content() {
    final String secret = _secret();
    return ListView(
      padding: const EdgeInsets.fromLTRB(22, 8, 22, 40),
      children: [
        Text('STEP 1 OF 2', style: Lx.eyebrow(color: Lx.green)),
        const SizedBox(height: 8),
        Text('Add Ledgoryx to\nyour authenticator', style: Lx.display(32)),
        const SizedBox(height: 8),
        Text(
          'Google Authenticator, Microsoft Authenticator, 1Password, Aegis — any TOTP app works.',
          style: Lx.text(14.5, color: Lx.muted, height: 1.5),
        ),
        const SizedBox(height: 22),
        Center(
          child:
              Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: Lx.line),
                    ),
                    child: QrImageView(
                      data: _uri!,
                      size: 196,
                      eyeStyle: const QrEyeStyle(
                        eyeShape: QrEyeShape.square,
                        color: Lx.ink,
                      ),
                      dataModuleStyle: const QrDataModuleStyle(
                        dataModuleShape: QrDataModuleShape.circle,
                        color: Lx.ink,
                      ),
                    ),
                  )
                  .animate()
                  .fadeIn(duration: 500.ms)
                  .scaleXY(begin: 0.92, curve: Lx.ease),
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: LxButton(
                label: 'Open app',
                style: LxButtonStyle.outline,
                icon: Icons.open_in_new,
                onPressed: _openAuthenticator,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: LxButton(
                label: _showSecret ? 'Hide key' : 'Show key',
                style: LxButtonStyle.outline,
                icon: Icons.keyboard_outlined,
                onPressed: () => setState(() => _showSecret = !_showSecret),
              ),
            ),
          ],
        ),
        AnimatedSize(
          duration: Lx.calm,
          curve: Lx.ease,
          child: _showSecret
              ? Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: LxCard(
                    onTap: () {
                      Clipboard.setData(ClipboardData(text: secret));
                      showToast(context, 'Setup key copied');
                    },
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            _grouped(secret),
                            style: Lx.mono(
                              15,
                              weight: FontWeight.w600,
                              spacing: 1,
                            ),
                          ),
                        ),
                        const Icon(
                          Icons.copy_rounded,
                          size: 18,
                          color: Lx.muted,
                        ),
                      ],
                    ),
                  ),
                )
              : const SizedBox(width: double.infinity),
        ),
        const SizedBox(height: 30),
        const Divider(),
        const SizedBox(height: 26),
        Text('STEP 2 OF 2', style: Lx.eyebrow(color: Lx.green)),
        const SizedBox(height: 8),
        Text('Enter the code it shows', style: Lx.display(28)),
        const SizedBox(height: 18),
        CodeInput(
          controller: _code,
          enabled: !_verifying,
          autofocus: false,
          onCompleted: _confirm,
        ),
        const SizedBox(height: 14),
        AnimatedOpacity(
          opacity: _verifying ? 1 : 0,
          duration: Lx.quick,
          child: const LinearProgressIndicator(
            minHeight: 2,
            color: Lx.green,
            backgroundColor: Lx.line,
          ),
        ),
      ],
    );
  }
}
