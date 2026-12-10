import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

/// Finoak का रंग-रूप: गहरा navy, चमकदार नीला gradient, सफ़ेद cards।
/// पुराने नाम (ink, paper...) वही रखे हैं ताकि हर screen अपने आप नए रंग ले ले।
class Lx {
  // ---------- मुख्य रंग ----------
  /// गहरा navy: headings का text और dark screens का background।
  static const Color ink = Color(0xFF0B1736);
  static const Color ink2 = Color(0xFF13234D);
  static const Color ink3 = Color(0xFF1E3163);

  /// App का background (हल्का नीला-सफ़ेद) और dark पर text।
  static const Color paper = Color(0xFFF4F7FC);
  static const Color card = Color(0xFFFFFFFF);
  static const Color line = Color(0xFFE3E9F3);
  static const Color rule = Color(0xFFE9EEF7);
  static const Color margin = Color(0xFFBFD3FF);
  static const Color muted = Color(0xFF6B7891);

  /// Brand नीला।
  static const Color blue = Color(0xFF1A5CFF);
  static const Color blueDeep = Color(0xFF0B3FD9);
  static const Color blueBright = Color(0xFF2FA8FF);
  static const Color blueSoft = Color(0xFFE6EEFF);

  /// Success (verified, approved)।
  static const Color green = Color(0xFF16A34A);
  static const Color greenSoft = Color(0xFFDCF5E5);

  /// Warning (pending, frozen)।
  static const Color brass = Color(0xFFE08A00);
  static const Color brassSoft = Color(0xFFFFF1D9);

  static const Color danger = Color(0xFFDC3545);
  static const Color dangerSoft = Color(0xFFFDE4E6);

  /// Buttons और logo का gradient (आसमानी → गहरा नीला)।
  static const LinearGradient brandGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [blueBright, blue, blueDeep],
  );

  /// Balance card / dark screens का gradient।
  static const LinearGradient navyGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF102A6B), ink2, ink],
  );

  // ---------- दूरी और गोलाई ----------
  static const double gap = 16;
  static const double radius = 14;
  static const Duration quick = Duration(milliseconds: 180);
  static const Duration calm = Duration(milliseconds: 420);
  static const Curve ease = Cubic(0.2, 0.8, 0.2, 1);

  // ---------- Fonts ----------
  /// बड़े headings: मोटा, साफ़ sans।
  static TextStyle display(double size, {Color color = ink}) {
    return GoogleFonts.plusJakartaSans(
      fontSize: size * 0.82,
      height: 1.15,
      fontWeight: FontWeight.w800,
      color: color,
      letterSpacing: -0.4,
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
    return GoogleFonts.plusJakartaSans(
      fontSize: size,
      fontWeight: weight,
      color: color,
      height: height,
      letterSpacing: spacing,
    );
  }

  /// Codes और numbers: बराबर चौड़ाई वाले अंक।
  static TextStyle mono(
    double size, {
    FontWeight weight = FontWeight.w600,
    Color color = ink,
    double spacing = 0,
  }) {
    return GoogleFonts.plusJakartaSans(
      fontSize: size,
      fontWeight: weight,
      color: color,
      letterSpacing: spacing,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  /// छोटे labels ("ACCOUNT", "SECURITY")।
  static TextStyle eyebrow({Color color = muted}) {
    return text(11, weight: FontWeight.w700, color: color, spacing: 1.1);
  }

  /// Cards की हल्की छाया।
  static List<BoxShadow> softShadow() {
    return [
      BoxShadow(
        color: const Color(0xFF1A3A7A).withValues(alpha: 0.07),
        blurRadius: 24,
        offset: const Offset(0, 8),
      ),
    ];
  }

  static ThemeData theme() {
    final ColorScheme scheme =
        ColorScheme.fromSeed(
          seedColor: blue,
          brightness: Brightness.light,
        ).copyWith(
          primary: blue,
          onPrimary: Colors.white,
          secondary: blueDeep,
          surface: paper,
          onSurface: ink,
          error: danger,
        );

    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: paper,
      splashFactory: InkSparkle.splashFactory,
      fontFamily: GoogleFonts.plusJakartaSans().fontFamily,
      appBarTheme: AppBarTheme(
        backgroundColor: paper,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        titleTextStyle: text(18, weight: FontWeight.w800),
        // हल्के background पर status bar के icons गहरे
        systemOverlayStyle: SystemUiOverlayStyle.dark.copyWith(
          statusBarColor: Colors.transparent,
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: ink,
        contentTextStyle: text(14, color: paper),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      dividerTheme: const DividerThemeData(color: line, thickness: 1, space: 1),
      checkboxTheme: CheckboxThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.all(Colors.white),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return green;
          }
          return line;
        }),
        trackOutlineColor: WidgetStateProperty.all(Colors.transparent),
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: blue),
      pageTransitionsTheme: const PageTransitionsTheme(
        builders: {
          TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
          TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        },
      ),
    );
  }
}
