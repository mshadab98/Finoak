import 'package:flutter/material.dart';
import 'package:flutter_animate/flutter_animate.dart';

import '../../core/api/api_error.dart';
import '../../data/models.dart';
import '../../state/app_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/lx_button.dart';

/// चालू logins: हर एक अलग से बंद करो, या सब एक साथ।
class SessionsScreen extends StatefulWidget {
  const SessionsScreen({super.key});

  @override
  State<SessionsScreen> createState() => _SessionsScreenState();
}

class _SessionsScreenState extends State<SessionsScreen> {
  List<ActiveSession>? _sessions;
  String? _error;
  final Set<String> _revoking = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final List<ActiveSession> sessions = await AppScope.read(context).api
          .sessions();
      if (mounted) {
        setState(() => _sessions = sessions);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = messageOf(error));
      }
    }
  }

  Future<void> _revoke(ActiveSession session) async {
    final bool sure = await confirmSheet(
      context,
      title: 'Sign out this session?',
      message: 'That device will need to sign in again. If it\'s this phone, you\'ll be signed out within 15 minutes.',
      confirmLabel: 'Sign out',
      danger: true,
    );
    if (!sure || !mounted) {
      return;
    }
    setState(() => _revoking.add(session.id));
    try {
      await AppScope.read(context).api.revokeSession(session.id);
      if (!mounted) {
        return;
      }
      setState(() {
        _revoking.remove(session.id);
        _sessions!.removeWhere((item) => item.id == session.id);
      });
      showToast(context, 'Session signed out');
    } on ApiError catch (error) {
      if (!mounted) {
        return;
      }
      setState(() => _revoking.remove(session.id));
      showToast(context, error.message, error: true);
    }
  }

  Future<void> _revokeAll() async {
    final bool sure = await confirmSheet(
      context,
      title: 'Sign out everywhere?',
      message: 'Every device, including this one, will be signed out.',
      confirmLabel: 'Sign out all',
      danger: true,
    );
    if (!sure || !mounted) {
      return;
    }
    final AppState app = AppScope.read(context);
    try {
      await app.api.revokeAllSessions();
      await app.forgetLocally(reason: 'You signed out of every device.');
    } on ApiError catch (error) {
      if (mounted) {
        showToast(context, error.message, error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget body;
    if (_error != null) {
      body = Center(
        child: ErrorRetry(message: _error!, onRetry: _load),
      );
    } else if (_sessions == null) {
      body = const Padding(
        padding: EdgeInsets.all(22),
        child: Column(
          children: [
            Shimmer(height: 80, radius: 16),
            SizedBox(height: 10),
            Shimmer(height: 80, radius: 16),
          ],
        ),
      );
    } else {
      final List<Widget> tiles = [
        Text('${_sessions!.length} active', style: Lx.display(34)),
        const SizedBox(height: 6),
        Text(
          'Each sign-in on a phone or browser appears here until it expires or you sign it out.',
          style: Lx.text(14, color: Lx.muted, height: 1.5),
        ),
        const SizedBox(height: 20),
      ];
      for (int index = 0; index < _sessions!.length; index++) {
        final ActiveSession session = _sessions![index];
        final bool busy = _revoking.contains(session.id);
        tiles.add(
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child:
                LxCard(
                      padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
                      child: Row(
                        children: [
                          Container(
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: Lx.paper,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Icon(
                              Icons.smartphone_outlined,
                              size: 20,
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Active ${timeAgo(session.lastActiveAt)}',
                                  style: Lx.text(15, weight: FontWeight.w600),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  'Signed in ${shortDate(session.signedInAt)} · ends ${shortDate(session.expiresAt)}',
                                  style: Lx.text(12.5, color: Lx.muted),
                                ),
                              ],
                            ),
                          ),
                          busy
                              ? const Padding(
                                  padding: EdgeInsets.all(12),
                                  child: SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Lx.danger,
                                    ),
                                  ),
                                )
                              : IconButton(
                                  tooltip: 'Sign out',
                                  icon: const Icon(
                                    Icons.logout,
                                    color: Lx.danger,
                                    size: 20,
                                  ),
                                  onPressed: () => _revoke(session),
                                ),
                        ],
                      ),
                    )
                    .animate(delay: (index * 50).ms)
                    .fadeIn()
                    .slideX(begin: 0.05, curve: Lx.ease),
          ),
        );
      }
      body = RefreshIndicator(
        color: Lx.ink,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(22, 8, 22, 24),
          children: tiles,
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Signed-in devices')),
      body: body,
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 4, 22, 12),
          child: LxButton(
            label: 'Sign out everywhere',
            style: LxButtonStyle.danger,
            onPressed: _revokeAll,
          ),
        ),
      ),
    );
  }
}
