import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

/// Ledgoryx का रंग-रूप: "Ink & Paper" — पुराने बही-खाते से प्रेरित।
/// गहरी स्याही जैसा हरा-काला, गर्म काग़ज़ जैसा background, और पीतल (brass) का accent।
class Lx {
  // ---------- रंग ----------
  static const Color ink = Color(0xFF0F1A16);
  static const Color ink2 = Color(0xFF1C2B25);
  static const Color ink3 = Color(0xFF2B3D35);
  static const Color paper = Color(0xFFF3EFE6);
  static const Color card = Color(0xFFFBF9F4);
  static const Color line = Color(0xFFE2DBCC);
  static const Color rule = Color(0xFFD9E3EA); // बही की नीली लकीरें
  static const Color margin = Color(0xFFE3A9A0); // बही की लाल margin लकीर
  static const Color muted = Color(0xFF6E726A);
  static const Color green = Color(0xFF17624A);
  static const Color greenSoft = Color(0xFFDCEBE2);
  static const Color brass = Color(0xFFB8862B);
  static const Color brassSoft = Color(0xFFF3E6CC);
  static const Color danger = Color(0xFFA63D2B);
  static const Color dangerSoft = Color(0xFFF6DED8);

  // ---------- दूरी और गोलाई ----------
  static const double gap = 16;
  static const double radius = 14;
  static const Duration quick = Duration(milliseconds: 180);
  static const Duration calm = Duration(milliseconds: 420);
  static const Curve ease = Cubic(0.2, 0.8, 0.2, 1);

  // ---------- Fonts ----------
  /// बड़े headings: editorial serif।
  static TextStyle display(double size, {Color color = ink}) {
    return GoogleFonts.instrumentSerif(
      fontSize: size,
      height: 1.05,
      color: color,
      letterSpacing: -0.3,
    );
  }

  /// बाकी सब text।
  static TextStyle text(
    double size, {
    FontWeight weight = FontWeight.w500,
    Color color = ink,
    double height = 1.35,
    double spacing = 0,
  }) {
    return GoogleFonts.interTight(
      fontSize: size,
      fontWeight: weight,
      color: color,
      height: height,
      letterSpacing: spacing,
    );
  }

  /// Codes और numbers: monospace, बराबर चौड़ाई वाले अंक।
  static TextStyle mono(
    double size, {
    FontWeight weight = FontWeight.w500,
    Color color = ink,
    double spacing = 0,
  }) {
    return GoogleFonts.jetBrainsMono(
      fontSize: size,
      fontWeight: weight,
      color: color,
      letterSpacing: spacing,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  /// छोटे uppercase labels ("ACCOUNT", "SECURITY")।
  static TextStyle eyebrow({Color color = muted}) {
    return text(11, weight: FontWeight.w700, color: color, spacing: 1.6);
  }

  static ThemeData theme() {
    final ColorScheme scheme =
        ColorScheme.fromSeed(
          seedColor: green,
          brightness: Brightness.light,
        ).copyWith(
          primary: ink,
          onPrimary: paper,
          secondary: green,
          surface: paper,
          onSurface: ink,
          error: danger,
        );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: paper,
      splashFactory: InkSparkle.splashFactory,
      fontFamily: GoogleFonts.interTight().fontFamily,
      appBarTheme: AppBarTheme(
        backgroundColor: paper,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: text(17, weight: FontWeight.w600),
        // हल्के background पर status bar के icons गहरे
        systemOverlayStyle: SystemUiOverlayStyle.dark.copyWith(
          statusBarColor: Colors.transparent,
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: ink,
        contentTextStyle: text(14, color: paper),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      dividerTheme: const DividerThemeData(color: line, thickness: 1, space: 1),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return paper;
          }
          return card;
        }),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return green;
          }
          return line;
        }),
        trackOutlineColor: WidgetStateProperty.all(Colors.transparent),
      ),
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
          TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        },
      ),
    );
  }
}
