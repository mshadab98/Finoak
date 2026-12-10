import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../ui/theme.dart';
import '../accounts/accounts_screen.dart';
import '../profile/profile_screen.dart';
import '../security/security_screen.dart';
import 'home_screen.dart';

/// Login के बाद का ढाँचा: नीचे तैरती हुई स्याही-रंग की navigation पट्टी।
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tab = 0;

  void _select(int index) {
    if (index == _tab) {
      return;
    }
    HapticFeedback.selectionClick();
    setState(() => _tab = index);
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> pages = [
      HomeScreen(onOpenSecurity: () => _select(2)),
      const AccountsScreen(),
      const SecurityScreen(),
      const ProfileScreen(),
    ];

    // हल्के background पर status bar के icons गहरे
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark.copyWith(
        statusBarColor: Colors.transparent,
      ),
      child: Scaffold(
        extendBody: true,
        body: IndexedStack(index: _tab, children: pages),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: Container(
              height: 64,
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: Lx.ink,
                borderRadius: BorderRadius.circular(22),
                boxShadow: [
                  BoxShadow(
                    color: Lx.ink.withValues(alpha: 0.25),
                    blurRadius: 24,
                    offset: const Offset(0, 10),
                  ),
                ],
              ),
              child: Row(
                children: [
                  _NavItem(
                    icon: Icons.menu_book_outlined,
                    label: 'Ledger',
                    selected: _tab == 0,
                    onTap: () => _select(0),
                  ),
                  _NavItem(
                    icon: Icons.account_balance_wallet_outlined,
                    label: 'Accounts',
                    selected: _tab == 1,
                    onTap: () => _select(1),
                  ),
                  _NavItem(
                    icon: Icons.shield_outlined,
                    label: 'Security',
                    selected: _tab == 2,
                    onTap: () => _select(2),
                  ),
                  _NavItem(
                    icon: Icons.person_outline,
                    label: 'Profile',
                    selected: _tab == 3,
                    onTap: () => _select(3),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// एक tab: चुना हुआ हो तो paper रंग की गोली फैलती है और नाम दिखता है।
class _NavItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _NavItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    Color color = Lx.paper.withValues(alpha: 0.55);
    if (selected) {
      color = Lx.ink;
    }
    return Expanded(
      flex: selected ? 5 : 3,
      child: Semantics(
        selected: selected,
        button: true,
        label: label,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: AnimatedContainer(
            duration: Lx.calm,
            curve: Lx.ease,
            decoration: BoxDecoration(
              color: selected ? Lx.paper : Colors.transparent,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, size: 21, color: color),
                AnimatedSize(
                  duration: Lx.calm,
                  curve: Lx.ease,
                  child: selected
                      ? Padding(
                          padding: const EdgeInsets.only(left: 8),
                          child: Text(
                            label,
                            style: Lx.text(14, weight: FontWeight.w700),
                          ),
                        )
                      : const SizedBox.shrink(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
