import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../core/api/api_error.dart';
import '../../core/validators.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/lx_field.dart';
import '../../ui/widgets/stamp.dart';

/// Backend की सीमा से मेल: 2 MB।
const int maxFileBytes = 2 * 1024 * 1024;

/// KYC भेजने के 3 कदम: document चुनो → number → file और भेजो।
class KycSubmitScreen extends StatefulWidget {
  final String level;

  const KycSubmitScreen({super.key, required this.level});

  @override
  State<KycSubmitScreen> createState() => _KycSubmitScreenState();
}

class _KycSubmitScreenState extends State<KycSubmitScreen> {
  int _step = 0;
  KycDocumentType? _type;
  final TextEditingController _number = TextEditingController(text: 'DUMMY-');
  String? _numberError;
  Uint8List? _fileBytes;
  String? _fileName;
  String? _fileError;
  double? _progress;
  bool _done = false;

  @override
  void dispose() {
    _number.dispose();
    super.dispose();
  }

  void _next() {
    if (_step == 0 && _type == null) {
      return;
    }
    if (_step == 1) {
      final String? error = Validators.dummyDocumentNumber(_number.text);
      setState(() => _numberError = error);
      if (error != null) {
        return;
      }
      FocusScope.of(context).unfocus();
    }
    setState(() => _step = _step + 1);
  }

  void _back() {
    if (_step == 0 || _progress != null) {
      Navigator.of(context).pop();
      return;
    }
    setState(() => _step = _step - 1);
  }

  Future<void> _pickFile() async {
    final PlatformFile? picked = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: const ['pdf', 'png', 'jpg', 'jpeg'],
    );
    if (picked == null) {
      return;
    }
    final Uint8List bytes = await picked.readAsBytes();
    if (!mounted) {
      return;
    }
    if (bytes.length > maxFileBytes) {
      setState(() {
        _fileError = 'That file is over 2 MB. Try a smaller scan.';
        _fileBytes = null;
        _fileName = null;
      });
      return;
    }
    HapticFeedback.selectionClick();
    setState(() {
      _fileBytes = bytes;
      _fileName = picked.name;
      _fileError = null;
    });
  }

  Future<void> _submit() async {
    if (_fileBytes == null) {
      setState(() => _fileError = 'Attach the dummy document first');
      return;
    }
    setState(() => _progress = 0);
    try {
      await AppScope.read(context).api.submitKyc(
        level: widget.level,
        documentType: _type!.code,
        documentNumber: _number.text.trim().toUpperCase(),
        fileBytes: _fileBytes!,
        fileName: _fileName!,
        onProgress: (value) {
          if (mounted) {
            setState(() => _progress = value);
          }
        },
      );
      if (mounted) {
        setState(() => _done = true);
      }
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _progress = null);
      showToast(context, error.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_done) {
      return _Received(onClose: () => Navigator.of(context).pop(true));
    }

    String levelName = 'Basic KYC';
    if (widget.level == KycLevel.full) {
      levelName = 'Full KYC';
    }

    Widget stepBody;
    if (_step == 0) {
      stepBody = _chooseType();
    } else if (_step == 1) {
      stepBody = _enterNumber();
    } else {
      stepBody = _attachFile();
    }

    Widget action;
    if (_step < 2) {
      action = LxButton(
        label: 'Continue',
        onPressed: (_step == 0 && _type == null) ? null : _next,
      );
    } else {
      action = LxButton(
        label: 'File for review',
        icon: Icons.verified_outlined,
        loading: _progress != null,
        onPressed: _submit,
      );
    }

    return PopScope(
      canPop: _step == 0 && _progress == null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _back();
        }
      },
      child: Scaffold(
        appBar: AppBar(
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: _back,
          ),
          title: Text(levelName),
        ),
        body: Column(
          children: [
            _StepBar(step: _step),
            Expanded(
              child: AnimatedSwitcher(
                duration: Lx.calm,
                switchInCurve: Lx.ease,
                transitionBuilder: (child, animation) {
                  return FadeTransition(
                    opacity: animation,
                    child: SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0.06, 0),
                        end: Offset.zero,
                      ).animate(animation),
                      child: child,
                    ),
                  );
                },
                child: KeyedSubtree(key: ValueKey(_step), child: stepBody),
              ),
            ),
          ],
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(22, 8, 22, 12),
            child: action,
          ),
        ),
      ),
    );
  }

  // ---------- कदम 1 ----------
  Widget _chooseType() {
    final List<Widget> tiles = [];
    for (final type in KycDocumentType.all) {
      final bool selected = _type == type;
      tiles.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: GestureDetector(
            onTap: () {
              HapticFeedback.selectionClick();
              setState(() => _type = type);
            },
            child: AnimatedContainer(
              duration: Lx.quick,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: selected ? Lx.ink : Lx.card,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: selected ? Lx.ink : Lx.line),
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.badge_outlined,
                    color: selected ? Lx.paper : Lx.ink,
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          type.label,
                          style: Lx.text(
                            16,
                            weight: FontWeight.w600,
                            color: selected ? Lx.paper : Lx.ink,
                          ),
                        ),
                        Text(
                          type.hint,
                          style: Lx.text(
                            13,
                            color: selected
                                ? Lx.paper.withValues(alpha: 0.6)
                                : Lx.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  AnimatedScale(
                    scale: selected ? 1 : 0,
                    duration: Lx.quick,
                    curve: Curves.easeOutBack,
                    child: const Icon(Icons.check_circle, color: Lx.paper),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    return ListView(
      padding: const EdgeInsets.fromLTRB(22, 18, 22, 22),
      children: [
        Text('Which document?', style: Lx.display(32)),
        const SizedBox(height: 8),
        Text(
          'Pick any — it\'s a practice file.',
          style: Lx.text(14.5, color: Lx.muted),
        ),
        const SizedBox(height: 22),
        ...tiles,
      ],
    );
  }

  // ---------- कदम 2 ----------
  Widget _enterNumber() {
    return ListView(
      padding: const EdgeInsets.fromLTRB(22, 18, 22, 22),
      children: [
        Text('Its number', style: Lx.display(32)),
        const SizedBox(height: 8),
        Text(
          'Ledgoryx only accepts sample numbers that begin with DUMMY-. Never type a real ID here.',
          style: Lx.text(14.5, color: Lx.muted, height: 1.5),
        ),
        const SizedBox(height: 22),
        LxField(
          label: '${_type!.label} number',
          controller: _number,
          mono: true,
          autofocus: true,
          capitalization: TextCapitalization.characters,
          formatters: [
            FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9-]')),
            LengthLimitingTextInputFormatter(36),
          ],
          error: _numberError,
          action: TextInputAction.done,
          onSubmitted: _next,
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            const Icon(Icons.lock_outline, size: 15, color: Lx.green),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Encrypted before it\'s stored. Reviewers only ever see the last four characters.',
                style: Lx.text(12.5, color: Lx.muted),
              ),
            ),
          ],
        ),
      ],
    );
  }

  // ---------- कदम 3 ----------
  Widget _attachFile() {
    Widget drop;
    if (_fileBytes == null) {
      drop = Column(
        children: [
          const Icon(Icons.note_add_outlined, size: 34, color: Lx.muted),
          const SizedBox(height: 10),
          Text('Attach a scan', style: Lx.text(16, weight: FontWeight.w600)),
          const SizedBox(height: 4),
          Text(
            'PDF, PNG or JPEG · up to 2 MB',
            style: Lx.text(13, color: Lx.muted),
          ),
        ],
      );
    } else {
      final double kb = _fileBytes!.length / 1024;
      drop = Row(
        children: [
          Container(
            width: 46,
            height: 56,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: Lx.paper,
              borderRadius: BorderRadius.circular(6),
              border: Border.all(color: Lx.line),
            ),
            child: Text(
              _extension(_fileName!),
              style: Lx.mono(11, weight: FontWeight.w700, color: Lx.green),
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _fileName!,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: Lx.text(15, weight: FontWeight.w600),
                ),
                Text(
                  '${kb.toStringAsFixed(0)} KB · tap to replace',
                  style: Lx.text(13, color: Lx.muted),
                ),
              ],
            ),
          ),
          const Icon(Icons.check_circle, color: Lx.green),
        ],
      ).animate().fadeIn().scaleXY(begin: 0.96, curve: Curves.easeOutBack);
    }

    final List<Widget> children = [
      Text('Attach & file', style: Lx.display(32)),
      const SizedBox(height: 8),
      Text(
        'A photo or PDF of your sample document.',
        style: Lx.text(14.5, color: Lx.muted),
      ),
      const SizedBox(height: 22),
      GestureDetector(
        onTap: _progress == null ? _pickFile : null,
        child: AnimatedContainer(
          duration: Lx.quick,
          padding: const EdgeInsets.all(22),
          decoration: BoxDecoration(
            color: Lx.card,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: _fileError != null ? Lx.danger : Lx.line,
              width: 1.4,
            ),
          ),
          child: drop,
        ),
      ),
    ];
    if (_fileError != null) {
      children.add(const SizedBox(height: 8));
      children.add(Text(_fileError!, style: Lx.text(13, color: Lx.danger)));
    }

    children.add(const SizedBox(height: 22));
    children.add(const SectionLabel('Summary'));
    children.add(
      LxCard(
        child: Column(
          children: [
            _summary('Document', _type!.label),
            _summary('Number', _number.text.trim().toUpperCase(), mono: true),
          ],
        ),
      ),
    );

    if (_progress != null) {
      children.add(const SizedBox(height: 20));
      children.add(
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Uploading ${(_progress! * 100).toStringAsFixed(0)}%',
              style: Lx.mono(12.5, color: Lx.muted),
            ),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: _progress,
                minHeight: 6,
                color: Lx.green,
                backgroundColor: Lx.line,
              ),
            ),
          ],
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(22, 18, 22, 22),
      children: children,
    );
  }

  Widget _summary(String label, String value, {bool mono = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Text(label, style: Lx.text(13.5, color: Lx.muted)),
          const Spacer(),
          Text(
            value,
            style: mono
                ? Lx.mono(13.5, weight: FontWeight.w600)
                : Lx.text(13.5, weight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

String _extension(String name) {
  final int dot = name.lastIndexOf('.');
  if (dot < 0) {
    return 'FILE';
  }
  return name.substring(dot + 1).toUpperCase();
}

/// ऊपर 3 हिस्सों वाली progress पट्टी।
class _StepBar extends StatelessWidget {
  final int step;

  const _StepBar({required this.step});

  @override
  Widget build(BuildContext context) {
    final List<Widget> parts = [];
    for (int index = 0; index < 3; index++) {
      parts.add(
        Expanded(
          child: AnimatedContainer(
            duration: Lx.calm,
            curve: Lx.ease,
            height: 4,
            margin: const EdgeInsets.symmetric(horizontal: 3),
            decoration: BoxDecoration(
              color: index <= step ? Lx.ink : Lx.line,
              borderRadius: BorderRadius.circular(4),
            ),
          ),
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(19, 4, 19, 0),
      child: Row(children: parts),
    );
  }
}

/// भेज दिया: "RECEIVED" का ठप्पा।
class _Received extends StatelessWidget {
  final VoidCallback onClose;

  const _Received({required this.onClose});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            children: [
              const Spacer(),
              const Stamp(
                text: 'Received',
                color: Lx.green,
                size: 26,
                angle: -0.18,
              ),
              const SizedBox(height: 40),
              Text('Filed for review', style: Lx.display(38))
                  .animate(delay: 700.ms)
                  .fadeIn()
                  .slideY(begin: 0.2, curve: Lx.ease),
              const SizedBox(height: 10),
              Text(
                'A reviewer will stamp your file. Pull to refresh on the Identity screen to see the decision.',
                textAlign: TextAlign.center,
                style: Lx.text(15, color: Lx.muted, height: 1.5),
              ).animate(delay: 850.ms).fadeIn(),
              const Spacer(),
              LxButton(
                label: 'Done',
                onPressed: onClose,
              ).animate(delay: 1000.ms).fadeIn(),
            ],
          ),
        ),
      ),
    );
  }
}
