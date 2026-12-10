import 'dart:math';

/// पैसे के helpers — कोई double नहीं (Rule 03)। सब paise (int) या String में।
class Money {
  static final RegExp _rupees = RegExp(r'^[0-9]{1,9}(\.[0-9]{0,2})?$');

  /// "1,250.5" → 125050 paise। गलत हो तो null।
  static int? parseRupees(String input) {
    final String cleaned = input.replaceAll(',', '').replaceAll('₹', '').trim();
    if (cleaned.isEmpty || !_rupees.hasMatch(cleaned)) {
      return null;
    }
    final List<String> parts = cleaned.split('.');
    final int rupees = int.parse(parts[0]);
    int paise = 0;
    if (parts.length == 2 && parts[1].isNotEmpty) {
      String fraction = parts[1];
      if (fraction.length == 1) {
        fraction = '${fraction}0';
      }
      paise = int.parse(fraction);
    }
    return rupees * 100 + paise;
  }

  /// हर भुगतान की कोशिश के लिए नई Idempotency-Key (32 random hex अक्षर)।
  /// Network टूटे तो वही key दोबारा भेजते हैं — पैसा दो बार नहीं जाता।
  static String newIdempotencyKey() {
    final Random random = Random.secure();
    final StringBuffer buffer = StringBuffer('app-');
    for (int index = 0; index < 32; index++) {
      buffer.write(random.nextInt(16).toRadixString(16));
    }
    return buffer.toString();
  }
}
