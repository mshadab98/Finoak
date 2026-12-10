import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:finoak_app/core/validators.dart';
import 'package:finoak_app/screens/auth/register_screen.dart';
import 'package:finoak_app/ui/theme.dart';
import 'package:finoak_app/ui/widgets/code_input.dart';
import 'package:finoak_app/ui/widgets/stamp.dart';

Widget wrap(Widget child) {
  return MaterialApp(
    theme: Lx.theme(),
    home: Scaffold(body: Center(child: child)),
  );
}

void main() {
  setUpAll(() {
    // Tests में internet से font नहीं — fallback font से render
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets('code input fires once all 6 digits are typed', (tester) async {
    final CodeInputController controller = CodeInputController();
    String? completed;
    await tester.pumpWidget(
      wrap(
        SizedBox(
          width: 360,
          child: CodeInput(
            controller: controller,
            onCompleted: (value) => completed = value,
          ),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField), '12345');
    await tester.pump();
    expect(completed, isNull);
    await tester.enterText(find.byType(TextField), '123456');
    await tester.pump();
    expect(completed, '123456');
    await tester.pumpAndSettle();
  });

  testWidgets('code input ignores letters', (tester) async {
    final CodeInputController controller = CodeInputController();
    await tester.pumpWidget(
      wrap(
        SizedBox(
          width: 360,
          child: CodeInput(controller: controller, onCompleted: (_) {}),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField), '12ab34');
    await tester.pump();
    expect(controller.value, '1234');
    await tester.pumpAndSettle();
  });

  testWidgets('password checklist ticks rules live', (tester) async {
    int passedTicks(WidgetTester tester) {
      int count = 0;
      for (final scale in tester.widgetList<AnimatedScale>(
        find.byType(AnimatedScale),
      )) {
        if (scale.scale == 1) {
          count = count + 1;
        }
      }
      return count;
    }

    await tester.pumpWidget(wrap(const PasswordChecklist(password: 'abc')));
    await tester.pumpAndSettle();
    expect(passedTicks(tester), 1); // सिर्फ lowercase

    await tester.pumpWidget(
      wrap(const PasswordChecklist(password: 'Correct-horse-42')),
    );
    await tester.pumpAndSettle();
    expect(passedTicks(tester), Validators.passwordRules('x').length);
  });

  testWidgets('status chip shows its text, green one gets a tick', (
    tester,
  ) async {
    await tester.pumpWidget(
      wrap(const Stamp(text: 'Approved', color: Lx.green)),
    );
    expect(find.text('Approved'), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsOneWidget);

    await tester.pumpWidget(wrap(const Stamp(text: 'Frozen', color: Lx.brass)));
    expect(find.text('Frozen'), findsOneWidget);
    expect(find.byIcon(Icons.check_circle), findsNothing);
  });
}
