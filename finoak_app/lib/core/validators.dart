/// Form की जाँच — backend के नियमों से बिल्कुल मेल खाती हुई।
/// (Backend फिर भी खुद जाँचता है; ये सिर्फ user को जल्दी बताने के लिए।)
class Validators {
  static final RegExp _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

  /// Rule 16: सिर्फ dummy KYC numbers।
  static final RegExp dummyNumber = RegExp(r'^DUMMY-[A-Z0-9]{4,30}$');

  static String? email(String value) {
    final String trimmed = value.trim();
    if (trimmed.isEmpty) {
      return 'Enter your email';
    }
    if (trimmed.length > 254 || !_email.hasMatch(trimmed)) {
      return 'That email doesn\'t look right';
    }
    return null;
  }

  static String? fullName(String value) {
    final String trimmed = value.trim();
    if (trimmed.length < 2) {
      return 'Enter your full name';
    }
    if (trimmed.length > 100) {
      return 'Name is too long';
    }
    return null;
  }

  /// Login पर सिर्फ "खाली न हो" — strength सिर्फ sign-up पर।
  static String? loginPassword(String value) {
    if (value.isEmpty) {
      return 'Enter your password';
    }
    return null;
  }

  /// Backend का StrongPassword: 10–128 अक्षर, छोटा, बड़ा अक्षर और अंक।
  static List<PasswordRule> passwordRules(String value) {
    return [
      PasswordRule(
        'At least 10 characters',
        value.length >= 10 && value.length <= 128,
      ),
      PasswordRule('A lowercase letter', RegExp(r'[a-z]').hasMatch(value)),
      PasswordRule('An uppercase letter', RegExp(r'[A-Z]').hasMatch(value)),
      PasswordRule('A number', RegExp(r'\d').hasMatch(value)),
    ];
  }

  static bool isStrongPassword(String value) {
    for (final rule in passwordRules(value)) {
      if (!rule.passed) {
        return false;
      }
    }
    return true;
  }

  static String? dummyDocumentNumber(String value) {
    final String upper = value.trim().toUpperCase();
    if (upper.isEmpty) {
      return 'Enter the dummy document number';
    }
    if (!dummyNumber.hasMatch(upper)) {
      return 'Use a dummy number like DUMMY-ABCD1234 — real IDs are never accepted';
    }
    return null;
  }
}

class PasswordRule {
  final String label;
  final bool passed;

  PasswordRule(this.label, this.passed);
}
