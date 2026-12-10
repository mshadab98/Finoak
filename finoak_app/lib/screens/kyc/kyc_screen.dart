import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';
import '../../ui/widgets/stamp.dart';
import '../../ui/widgets/ticket_card.dart';
import 'kyc_submit_screen.dart';

/// KYC की पूरी हालत: रसीद जैसा card, ठप्पा, और कदम-दर-कदम timeline।
class KycScreen extends StatefulWidget {
  const KycScreen({super.key});

  @override
  State<KycScreen> createState() => _KycScreenState();
}

class _KycScreenState extends State<KycScreen> {
  KycOverview? _kyc;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final KycOverview kyc = await AppScope.read(context).api.kyc();
      if (mounted) {
        setState(() => _kyc = kyc);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  Future<void> _start(String level) async {
    final bool? submitted = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => KycSubmitScreen(level: level)),
    );
    if (submitted == true) {
      setState(() => _kyc = null);
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_error != null) {
      body = Center(
        child: ErrorRetry(message: _error!, onRetry: _load),
      );
    } else if (_kyc == null) {
      body = const Padding(
        padding: EdgeInsets.all(22),
        child: Column(
          children: [
            Shimmer(height: 220, radius: 18),
            SizedBox(height: 16),
            Shimmer(height: 140, radius: 18),
          ],
        ),
      );
    } else {
      body = _content(_kyc!);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('KYC Verification')),
      body: RefreshIndicator(color: Lx.ink, onRefresh: _load, child: body),
    );
  }

  Widget _content(KycOverview kyc) {
    final KycRequestInfo? latest = kyc.latestRequest;
    final List<Widget> children = [];

    // ---------- रसीद card ----------
    Widget stamp = const Stamp(
      text: 'Not filed',
      color: Lx.muted,
      animate: false,
    );
    String headline = 'No document on file';
    if (latest != null) {
      if (latest.status == KycRequestStatus.approved) {
        stamp = const Stamp(text: 'Approved', color: Lx.green, size: 18);
        headline = 'Verified';
      } else if (latest.status == KycRequestStatus.pending) {
        stamp = const Stamp(text: 'In review', color: Lx.brass, size: 18);
        headline = 'With a reviewer';
      } else {
        stamp = const Stamp(text: 'Returned', color: Lx.danger, size: 18);
        headline = 'Returned to you';
      }
    }

    final List<Widget> details = [];
    details.add(
      _Line(label: 'Verified level', value: _levelName(kyc.approvedLevel)),
    );
    if (latest != null) {
      details.add(
        _Line(label: 'Last request', value: _levelName(latest.level)),
      );
      if (latest.submittedAt != null) {
        details.add(
          _Line(label: 'Filed', value: shortDate(latest.submittedAt!)),
        );
      }
      if (latest.reviewedAt != null) {
        details.add(
          _Line(label: 'Decided', value: shortDate(latest.reviewedAt!)),
        );
      }
      details.add(
        _Line(
          label: 'Reference',
          value: latest.id.substring(0, 8).toUpperCase(),
          mono: true,
        ),
      );
    }

    children.add(_Stepper(latest: latest, approvedLevel: kyc.approvedLevel));
    children.add(const SizedBox(height: 16));
    children.add(
      TicketCard(
        top: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('KYC STATUS', style: Lx.eyebrow(color: Lx.blue)),
                  const SizedBox(height: 8),
                  Text(headline, style: Lx.text(22, weight: FontWeight.w800)),
                ],
              ),
            ),
            stamp,
          ],
        ),
        bottom: Column(children: details),
      ),
    );

    // ---------- Reject का कारण ----------
    if (latest != null &&
        latest.status == KycRequestStatus.rejected &&
        latest.rejectionReason != null) {
      children.add(const SizedBox(height: 16));
      children.add(
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Lx.dangerSoft,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('REVIEWER\'S NOTE', style: Lx.eyebrow(color: Lx.danger)),
              const SizedBox(height: 6),
              Text('“${latest.rejectionReason!}”', style: Lx.display(20)),
            ],
          ),
        ),
      );
    }

    // ---------- Timeline ----------
    children.add(const SizedBox(height: 26));
    children.add(const SectionLabel('How it works'));
    children.add(_Timeline(latest: latest));

    // ---------- आगे क्या ----------
    final List<String> levels = kyc.levelsAvailable;
    children.add(const SizedBox(height: 26));
    if (levels.isEmpty && kyc.isPending) {
      children.add(
        Text(
          'You can file again once this review is decided.',
          textAlign: TextAlign.center,
          style: Lx.text(13.5, color: Lx.muted),
        ),
      );
    } else if (levels.isNotEmpty) {
      for (final level in levels) {
        final bool primary = level == levels.first;
        children.add(
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: LxButton(
              label: level == KycLevel.min
                  ? 'Start basic KYC'
                  : 'Start full KYC',
              style: primary ? LxButtonStyle.ink : LxButtonStyle.outline,
              icon: Icons.upload_file_outlined,
              onPressed: () => _start(level),
            ),
          ),
        );
      }
    }

    final List<Widget> animated = [];
    for (int index = 0; index < children.length; index++) {
      animated.add(
        children[index]
            .animate(delay: (index * 40).ms)
            .fadeIn(duration: 350.ms),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(22, 8, 22, 40),
      children: animated,
    );
  }
}

String _levelName(String level) {
  if (level == KycLevel.full) {
    return 'Full';
  }
  if (level == KycLevel.min) {
    return 'Basic';
  }
  return 'None yet';
}

class _Line extends StatelessWidget {
  final String label;
  final String value;
  final bool mono;

  const _Line({required this.label, required this.value, this.mono = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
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

/// तीन कदम: भेजा → जाँच → फ़ैसला।
class _Timeline extends StatelessWidget {
  final KycRequestInfo? latest;

  const _Timeline({required this.latest});

  @override
  Widget build(BuildContext context) {
    int reached = 0;
    if (latest != null) {
      reached = 2;
      if (latest!.status != KycRequestStatus.pending) {
        reached = 3;
      }
    }

    final List<List<String>> steps = [
      [
        'File a dummy document',
        'PAN, Aadhaar, passport or licence — sample files only.',
      ],
      [
        'A reviewer checks it',
        'A human on our team compares the details. Nobody reviews their own file.',
      ],
      [
        'Stamped',
        'Approved, or returned with a note so you can fix and refile.',
      ],
    ];

    final List<Widget> rows = [];
    for (int index = 0; index < steps.length; index++) {
      final bool done = index < reached;
      final bool last = index == steps.length - 1;
      rows.add(
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Column(
                children: [
                  AnimatedContainer(
                    duration: Lx.calm,
                    width: 26,
                    height: 26,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: done ? Lx.ink : Lx.card,
                      border: Border.all(
                        color: done ? Lx.ink : Lx.line,
                        width: 1.4,
                      ),
                    ),
                    child: done
                        ? const Icon(Icons.check, size: 14, color: Lx.paper)
                        : Text(
                            '${index + 1}',
                            style: Lx.mono(12, color: Lx.muted),
                          ),
                  ),
                  if (!last)
                    Expanded(
                      child: Container(
                        width: 1.4,
                        margin: const EdgeInsets.symmetric(vertical: 4),
                        color: index + 1 < reached ? Lx.ink : Lx.line,
                      ),
                    ),
                ],
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Padding(
                  padding: EdgeInsets.only(bottom: last ? 0 : 18, top: 2),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        steps[index][0],
                        style: Lx.text(15, weight: FontWeight.w600),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        steps[index][1],
                        style: Lx.text(13, color: Lx.muted, height: 1.45),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    }
    return LxCard(child: Column(children: rows));
  }
}

/// ऊपर के 3 कदम: Personal → Documents → Review।
/// पूरा हुआ कदम हरा tick, चालू कदम नीला, बाकी धूसर।
class _Stepper extends StatelessWidget {
  final KycRequestInfo? latest;
  final String approvedLevel;

  const _Stepper({required this.latest, required this.approvedLevel});

  @override
  Widget build(BuildContext context) {
    // कितने कदम पूरे: account बना = 1, document भेजा = 2, approved = 3
    int done = 1;
    if (latest != null && latest!.status != KycRequestStatus.rejected) {
      done = 2;
    }
    if (approvedLevel == KycLevel.full) {
      done = 3;
    }

    final List<String> names = ['Personal', 'Documents', 'Review'];
    final List<Widget> row = [];
    for (int index = 0; index < names.length; index++) {
      if (index > 0) {
        row.add(
          Expanded(
            child: Container(
              height: 3,
              margin: const EdgeInsets.only(bottom: 22),
              decoration: BoxDecoration(
                color: index <= done ? Lx.green : Lx.line,
                borderRadius: BorderRadius.circular(3),
              ),
            ),
          ),
        );
      }
      row.add(
        _Step(
          number: index + 1,
          label: names[index],
          done: index < done,
          current: index == done,
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 12),
      decoration: BoxDecoration(
        color: Lx.card,
        borderRadius: BorderRadius.circular(20),
        boxShadow: Lx.softShadow(),
      ),
      child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: row),
    );
  }
}

class _Step extends StatelessWidget {
  final int number;
  final String label;
  final bool done;
  final bool current;

  const _Step({
    required this.number,
    required this.label,
    required this.done,
    required this.current,
  });

  @override
  Widget build(BuildContext context) {
    Color background = Lx.line;
    Widget inner = Text(
      '$number',
      style: Lx.text(13, weight: FontWeight.w800, color: Lx.muted),
    );
    if (done) {
      background = Lx.green;
      inner = const Icon(Icons.check, size: 16, color: Colors.white);
    } else if (current) {
      background = Lx.blue;
      inner = Text(
        '$number',
        style: Lx.text(13, weight: FontWeight.w800, color: Colors.white),
      );
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 30,
          height: 30,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: background,
            shape: BoxShape.circle,
            boxShadow: current
                ? [
                    BoxShadow(
                      color: Lx.blue.withValues(alpha: 0.35),
                      blurRadius: 10,
                    ),
                  ]
                : null,
          ),
          child: inner,
        ),
        const SizedBox(height: 6),
        Text(
          label,
          style: Lx.text(
            11.5,
            weight: FontWeight.w600,
            color: current ? Lx.ink : Lx.muted,
          ),
        ),
      ],
    );
  }
}
