import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:finoak_app/app.dart';
import 'package:finoak_app/core/api/api_client.dart';
import 'package:finoak_app/core/storage/token_store.dart';
import 'package:finoak_app/data/finoak_api.dart';
import 'package:finoak_app/screens/auth/login_screen.dart';
import 'package:finoak_app/screens/auth/welcome_screen.dart';
import 'package:finoak_app/state/app_state.dart';

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets(
    'splash कम से कम 2 सेकंड रुकता है, फिर zoom होकर welcome दिखता है',
    (tester) async {
      final MemoryTokenStore store = MemoryTokenStore();
      final ApiClient client = ApiClient(
        baseUrl: 'http://fake',
        tokenStore: store,
      );
      final AppState state = AppState(
        api: FinoakApi(client),
        tokenStore: store,
      );

      await tester.pumpWidget(FinoakApp(state: state));
      await tester.pump(const Duration(milliseconds: 100));

      // शुरू में splash: नाम और tagline
      expect(find.text('Finoak'), findsWidgets);
      expect(find.text('Digital Banking &\nPayment Platform'), findsOneWidget);

      // Token नहीं है, इसलिए ऐप तुरंत तैयार है — फिर भी 2 सेकंड से पहले splash नहीं हटता
      await tester.pump(const Duration(milliseconds: 1500));
      expect(find.text('Digital Banking &\nPayment Platform'), findsOneWidget);

      // समय पूरा + zoom-out animation के बाद splash चला गया, welcome दिख रहा है
      await tester.pump(const Duration(milliseconds: 800));
      await tester.pump(const Duration(milliseconds: 800));
      expect(find.text('Digital Banking &\nPayment Platform'), findsNothing);
      expect(find.byType(WelcomeScreen), findsOneWidget);

      // बाकी चलती animations ख़त्म करो
      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(seconds: 5));
    },
  );

  testWidgets('दूसरी बार: splash फिर से, पर परिचय नहीं — सीधा login', (
    tester,
  ) async {
    final MemoryTokenStore store = MemoryTokenStore();
    store.onboardingSeen = true;
    final ApiClient client = ApiClient(
      baseUrl: 'http://fake',
      tokenStore: store,
    );
    final AppState state = AppState(api: FinoakApi(client), tokenStore: store);

    await tester.pumpWidget(FinoakApp(state: state));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Digital Banking &\nPayment Platform'), findsOneWidget);

    await tester.pump(const Duration(milliseconds: 2200));
    await tester.pump(const Duration(milliseconds: 800));
    await tester.pump(const Duration(milliseconds: 800));
    expect(find.byType(WelcomeScreen), findsNothing);
    expect(find.byType(LoginScreen), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('परिचय से आगे बढ़ते ही वो याद रहता है', (tester) async {
    final MemoryTokenStore store = MemoryTokenStore();
    final ApiClient client = ApiClient(
      baseUrl: 'http://fake',
      tokenStore: store,
    );
    final AppState state = AppState(api: FinoakApi(client), tokenStore: store);

    await tester.pumpWidget(FinoakApp(state: state));
    await tester.pump(const Duration(milliseconds: 2300));
    await tester.pump(const Duration(milliseconds: 800));
    await tester.pump(const Duration(milliseconds: 800));
    expect(store.onboardingSeen, isFalse);

    await tester.tap(find.text('Sign In').first);
    await tester.pump(const Duration(seconds: 1));
    expect(store.onboardingSeen, isTrue);

    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 5));
  });
}
