import 'package:flutter_test/flutter_test.dart';
import 'package:finoak_app/data/models.dart';
import 'package:finoak_app/screens/accounts/accounts_screen.dart';

void main() {
  group('formatMinor (paise → ₹, बिना double)', () {
    test('छोटी रकम', () {
      expect(formatMinor('0'), '₹0.00');
      expect(formatMinor('5'), '₹0.05');
      expect(formatMinor('99'), '₹0.99');
      expect(formatMinor('100'), '₹1.00');
    });

    test('भारतीय comma: लाख और करोड़', () {
      expect(formatMinor('12345678'), '₹1,23,456.78');
      expect(formatMinor('100000000'), '₹10,00,000.00');
      expect(formatMinor('1234567890123'), '₹12,34,56,78,901.23');
    });

    test('double से बड़ी रकम भी सही (precision नहीं खोती)', () {
      expect(formatMinor('900719925474099399'), '₹9,00,71,99,25,47,40,993.99');
    });

    test('minus और दूसरी currency', () {
      expect(formatMinor('-250'), '-₹2.50');
      expect(formatMinor('250', currency: 'USD'), 'USD 2.50');
    });
  });

  test('BankAccount.fromJson: list (masked) और detail (पूरा number)', () {
    final BankAccount listed = BankAccount.fromJson({
      'id': 'a1',
      'type': 'WALLET',
      'accountNumberMasked': 'XXXXXXXXXX0123',
      'currency': 'INR',
      'balanceMinor': '0',
      'status': 'ACTIVE',
      'statusReason': null,
      'openedAt': '2026-12-10T10:00:00.000Z',
      'closedAt': null,
    });
    expect(listed.accountNumber, isNull);
    expect(listed.isOpen, isTrue);

    final BankAccount closed = BankAccount.fromJson({
      'id': 'a2',
      'type': 'SAVINGS',
      'accountNumberMasked': 'XXXXXXXXXX0123',
      'accountNumber': '71234567890123',
      'currency': 'INR',
      'balanceMinor': '0',
      'status': 'CLOSED',
      'statusReason': 'Customer request',
      'openedAt': '2026-12-10T10:00:00.000Z',
      'closedAt': '2026-12-11T10:00:00.000Z',
    });
    expect(closed.accountNumber, '71234567890123');
    expect(closed.isOpen, isFalse);
    expect(closed.closedAt, isNotNull);
  });

  test('KYC नियम backend जैसा', () {
    expect(kycAllowsAccount(AccountType.wallet, 'NONE'), isFalse);
    expect(kycAllowsAccount(AccountType.wallet, KycLevel.min), isTrue);
    expect(kycAllowsAccount(AccountType.savings, KycLevel.min), isFalse);
    expect(kycAllowsAccount(AccountType.savings, KycLevel.full), isTrue);
  });
}
