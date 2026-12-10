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
      HomeScreen(
        onOpenSecurity: () => _select(2),
        onOpenAccounts: () => _select(1),
      ),
      const AccountsScreen(),
      const SecurityScreen(),
      const ProfileScreen(),
    ];

    return Scaffold(
      extendBody: true,
      body: IndexedStack(index: _tab, children: pages),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: Lx.card,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          boxShadow: [
            BoxShadow(
              color: const Color(0xFF1A3A7A).withValues(alpha: 0.10),
              blurRadius: 24,
              offset: const Offset(0, -4),
            ),
          ],
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 66,
            child: Row(
              children: [
                _NavItem(
                  icon: Icons.home_outlined,
                  selectedIcon: Icons.home_rounded,
                  label: 'Home',
                  selected: _tab == 0,
                  onTap: () => _select(0),
                ),
                _NavItem(
                  icon: Icons.account_balance_wallet_outlined,
                  selectedIcon: Icons.account_balance_wallet_rounded,
                  label: 'Accounts',
                  selected: _tab == 1,
                  onTap: () => _select(1),
                ),
                _NavItem(
                  icon: Icons.shield_outlined,
                  selectedIcon: Icons.shield_rounded,
                  label: 'Security',
                  selected: _tab == 2,
                  onTap: () => _select(2),
                ),
                _NavItem(
                  icon: Icons.person_outline,
                  selectedIcon: Icons.person_rounded,
                  label: 'Profile',
                  selected: _tab == 3,
                  onTap: () => _select(3),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// एक tab: icon के नीचे नाम; चुना हुआ नीला, ऊपर छोटी नीली पट्टी।
class _NavItem extends StatelessWidget {
  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _NavItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    Color color = Lx.muted;
    IconData shownIcon = icon;
    if (selected) {
      color = Lx.blue;
      shownIcon = selectedIcon;
    }
    return Expanded(
      child: Semantics(
        selected: selected,
        button: true,
        label: label,
        child: InkWell(
          onTap: onTap,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedContainer(
                duration: Lx.quick,
                width: selected ? 22 : 0,
                height: 3,
                margin: const EdgeInsets.only(bottom: 6),
                decoration: BoxDecoration(
                  color: Lx.blue,
                  borderRadius: BorderRadius.circular(3),
                ),
              ),
              Icon(shownIcon, size: 24, color: color),
              const SizedBox(height: 3),
              Text(
                label,
                style: Lx.text(11.5, weight: FontWeight.w700, color: color),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
