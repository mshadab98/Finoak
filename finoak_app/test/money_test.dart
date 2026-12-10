import 'package:flutter_test/flutter_test.dart';
import 'package:finoak_app/core/money.dart';
import 'package:finoak_app/data/models.dart';

void main() {
  group('Money.parseRupees (बिना double)', () {
    test('सही रकमें', () {
      expect(Money.parseRupees('1'), 100);
      expect(Money.parseRupees('1250'), 125000);
      expect(Money.parseRupees('1,250.5'), 125050);
      expect(Money.parseRupees('₹ 0.05'), 5);
      expect(Money.parseRupees('99.99'), 9999);
      expect(Money.parseRupees('100000.'), 10000000);
    });

    test('गलत रकमें = null', () {
      expect(Money.parseRupees(''), isNull);
      expect(Money.parseRupees('abc'), isNull);
      expect(Money.parseRupees('1.234'), isNull);
      expect(Money.parseRupees('-5'), isNull);
      expect(Money.parseRupees('1e5'), isNull);
      expect(Money.parseRupees('1234567890'), isNull);
    });

    test('0.1 + 0.2 वाली float गड़बड़ नहीं', () {
      // double में 0.29 * 100 = 28.999999999999996 होता है
      expect(Money.parseRupees('0.29'), 29);
      expect(Money.parseRupees('1.15'), 115);
    });
  });

  test('हर बार नई, सही format वाली Idempotency-Key', () {
    final Set<String> keys = {};
    for (int index = 0; index < 200; index++) {
      final String key = Money.newIdempotencyKey();
      expect(RegExp(r'^app-[0-9a-f]{32}$').hasMatch(key), isTrue);
      keys.add(key);
    }
    expect(keys.length, 200);
  });

  test('TxReceipt, Beneficiary, StatementPage JSON से', () {
    final TxReceipt receipt = TxReceipt.fromJson({
      'id': '9f3d2a7e-b84c-4abc-8def-0123456789ab',
      'type': 'TRANSFER',
      'status': 'COMPLETED',
      'amountMinor': '125000',
      'currency': 'INR',
      'from': {
        'accountNumberMasked': 'XXXXXXXXXX1234',
        'holderName': 'Mohd S.',
        'accountType': 'WALLET',
      },
      'to': {
        'accountNumberMasked': 'XXXXXXXXXX2345',
        'holderName': 'Oliver R.',
        'accountType': 'WALLET',
      },
      'note': 'Rent Payment',
      'createdAt': '2026-12-10T10:57:00.000Z',
      'balanceAfterMinor': '875000',
      'direction': 'SENT',
    });
    expect(receipt.shortId, 'TXN-9F3D2A7E');
    expect(receipt.to.lastFour, '•••• 2345');
    expect(formatMinor(receipt.amountMinor), '₹1,250.00');

    final Beneficiary beneficiary = Beneficiary.fromJson({
      'id': 'b1',
      'nickname': 'Oliver Reed',
      'holderName': 'Oliver R.',
      'accountType': 'WALLET',
      'accountNumberMasked': 'XXXXXXXXXX2345',
      'activatedAt': '2026-12-10T11:30:00.000Z',
      'canTransferNow': false,
      'addedAt': '2026-12-10T11:00:00.000Z',
    });
    expect(beneficiary.initials, 'OR');
    expect(beneficiary.canTransferNow, isFalse);

    final StatementPage page = StatementPage.fromJson({
      'accountId': 'a1',
      'accountNumberMasked': 'XXXXXXXXXX1234',
      'currency': 'INR',
      'currentBalanceMinor': '875000',
      'nextCursor': null,
      'lines': [
        {
          'entryId': 'e1',
          'transactionId': 't1',
          'postedAt': '2026-12-10T10:57:00.000Z',
          'type': 'TRANSFER',
          'direction': 'DEBIT',
          'amountMinor': '125000',
          'balanceAfterMinor': '875000',
          'description': 'Sent',
          'counterparty': 'Oliver R. · XXXXXXXXXX2345',
          'note': 'Rent Payment',
        },
      ],
    });
    expect(page.lines.single.isCredit, isFalse);
    expect(page.nextCursor, isNull);
  });

  test('MyTransaction: दिशा, नाम और पन्ना', () {
    final MyTransactionPage page = MyTransactionPage.fromJson({
      'nextCursor': 'abcdefghijkl',
      'items': [
        {
          'id': 't1',
          'type': 'REVERSAL',
          'status': 'COMPLETED',
          'direction': 'RECEIVED',
          'amountMinor': '12345',
          'currency': 'INR',
          'counterparty': 'Ravi T. · XXXXXXXXXX1234',
          'note': 'Wrong recipient',
          'createdAt': '2026-12-10T10:00:00.000Z',
        },
        {
          'id': 't2',
          'type': 'TRANSFER',
          'status': 'REVERSED',
          'direction': 'SENT',
          'amountMinor': '12345',
          'currency': 'INR',
          'counterparty': null,
          'note': null,
          'createdAt': null,
        },
        {
          'id': 't3',
          'type': 'DEPOSIT',
          'status': 'COMPLETED',
          'direction': 'DEPOSIT',
          'amountMinor': '100000',
          'currency': 'INR',
          'counterparty': null,
          'note': 'Add money (virtual)',
          'createdAt': '2026-12-09T10:00:00.000Z',
        },
      ],
    });
    expect(page.nextCursor, 'abcdefghijkl');
    expect(page.items[0].isIncoming, isTrue);
    expect(page.items[0].title, 'Reversal · refund received');
    expect(page.items[1].isIncoming, isFalse);
    expect(page.items[1].title, 'Sent');
    expect(page.items[1].status, 'REVERSED');
    expect(page.items[2].isIncoming, isTrue);
    expect(page.items[2].title, 'Added money (virtual)');
    // पैसा string ही रहता है (कभी double नहीं)
    expect(page.items[2].amountMinor, '100000');
  });
}
