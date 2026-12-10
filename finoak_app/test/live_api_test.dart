// असली local backend के साथ हर API binding की जाँच।
// चलाने के लिए (backend port 4000 पर चलता हो):
//   LIVE_API=1 flutter test test/live_api_test.dart
// Test users "@test.finoak.local" पर बनते हैं (dummy data only)।
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finoak_app/core/api/api_client.dart';
import 'package:finoak_app/core/api/api_error.dart';
import 'package:finoak_app/core/storage/token_store.dart';
import 'package:finoak_app/data/finoak_api.dart';
import 'package:finoak_app/data/models.dart';

const String baseUrl = 'http://localhost:4000/api/v1';
const String password = 'Correct-horse-42';

/// Base32 → bytes (otpauth secret)।
List<int> base32Decode(String input) {
  const String alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  final StringBuffer bits = StringBuffer();
  for (final char in input.toUpperCase().split('')) {
    final int index = alphabet.indexOf(char);
    if (index >= 0) {
      bits.write(index.toRadixString(2).padLeft(5, '0'));
    }
  }
  final String all = bits.toString();
  final List<int> bytes = [];
  for (int i = 0; i + 8 <= all.length; i += 8) {
    bytes.add(int.parse(all.substring(i, i + 8), radix: 2));
  }
  return bytes;
}

/// RFC 6238 TOTP, authenticator app जैसा।
String totp(String secret, int stepOffset) {
  final int step = DateTime.now().millisecondsSinceEpoch ~/ 30000 + stepOffset;
  final ByteData counter = ByteData(8)..setInt64(0, step);
  final List<int> hash = Hmac(
    sha1,
    base32Decode(secret),
  ).convert(counter.buffer.asUint8List()).bytes;
  final int offset = hash[hash.length - 1] & 0x0f;
  final int value =
      ((hash[offset] & 0x7f) << 24) |
      (hash[offset + 1] << 16) |
      (hash[offset + 2] << 8) |
      hash[offset + 3];
  return (value % 1000000).toString().padLeft(6, '0');
}

Future<void> awayFromStepEdge() async {
  final int into = DateTime.now().millisecondsSinceEpoch % 30000;
  if (into > 22000) {
    await Future<void>.delayed(Duration(milliseconds: 30500 - into));
  }
}

void main() {
  final bool enabled = Platform.environment['LIVE_API'] == '1';
  final String run = Random().nextInt(1 << 32).toRadixString(16);
  final String email = 'app-$run@test.finoak.local';

  test(
    'every app API binds to the real backend',
    () async {
      final MemoryTokenStore store = MemoryTokenStore();
      final ApiClient client = ApiClient(baseUrl: baseUrl, tokenStore: store);
      final FinoakApi api = FinoakApi(client);

      // ---- Register + login + me ----
      await api.register(
        email: email,
        password: password,
        fullName: 'App Tester',
      );
      await client.saveTokens(
        await api.login(email: email, password: password),
      );
      AppUser me = await api.me();
      expect(me.email, email);
      expect(me.roles, contains('CUSTOMER'));

      // ---- Profile ----
      await api.updateProfile('App Tester Two');
      me = await api.me();
      expect(me.fullName, 'App Tester Two');

      // ---- Token refresh (app के interceptor वाला रास्ता) ----
      expect(await client.refreshTokens(), isTrue);
      expect((await api.me()).id, me.id);

      // ---- KYC: गैर-dummy number backend भी रोकता है ----
      final Uint8List pdf = Uint8List.fromList('%PDF-1.4\n% dummy\n'.codeUnits);
      await expectLater(
        api.submitKyc(
          level: 'MIN',
          documentType: 'PAN',
          documentNumber: 'ABCDE1234F',
          fileBytes: pdf,
          fileName: 'x.pdf',
        ),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 400)),
      );
      double lastProgress = 0;
      final KycRequestInfo filed = await api.submitKyc(
        level: 'MIN',
        documentType: 'PAN',
        documentNumber: 'DUMMY-APP12345',
        fileBytes: pdf,
        fileName: 'pan.pdf',
        onProgress: (value) => lastProgress = value,
      );
      expect(filed.status, 'PENDING');
      expect(lastProgress, greaterThan(0));
      final KycOverview kyc = await api.kyc();
      expect(kyc.isPending, isTrue);
      expect(kyc.levelsAvailable, isEmpty);

      // ---- Accounts: KYC (अभी pending) के बिना खोल नहीं सकते ----
      expect(await api.accounts(), isEmpty);
      await expectLater(
        api.openAccount('WALLET'),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 403)),
      );
      await expectLater(
        api.openAccount('MERCHANT'),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 400)),
      );
      await expectLater(
        api.account('00000000-0000-4000-8000-000000000000'),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 404)),
      );

      // ---- Money: बिना KYC/account के सही errors ----
      expect(await api.beneficiaries(), isEmpty);
      await expectLater(
        api.addBeneficiary(accountNumber: '79999999999999', nickname: 'Nobody'),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 404)),
      );
      await expectLater(
        api.transfer(
          fromAccountId: '00000000-0000-4000-8000-000000000000',
          toAccountId: '00000000-0000-4000-8000-000000000001',
          amountMinor: 100,
          idempotencyKey: 'live-test-key-0001',
        ),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 404)),
      );
      await expectLater(
        api.addMoney(
          accountId: '00000000-0000-4000-8000-000000000000',
          amountMinor: 100,
          idempotencyKey: 'live-test-key-0002',
        ),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 404)),
      );
      await expectLater(
        api.statement('00000000-0000-4000-8000-000000000000'),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 404)),
      );
      // नया user: history खाली, पर endpoint जुड़ा हुआ है
      final MyTransactionPage history = await api.myTransactions();
      expect(history.items, isEmpty);
      expect(history.nextCursor, isNull);

      // ---- MFA ----
      await awayFromStepEdge();
      expect((await api.mfaStatus()).enrolled, isFalse);
      final String uri = await api.mfaEnroll();
      final String secret = Uri.parse(uri).queryParameters['secret']!;
      final List<String> codes = await api.mfaConfirm(totp(secret, -1));
      expect(codes, isNotEmpty);
      expect((await api.mfaStatus()).remainingRecoveryCodes, codes.length);

      // Login अब code माँगता है
      await expectLater(
        api.login(email: email, password: password),
        throwsA(
          isA<ApiError>().having(
            (e) => e.isMfaRequired,
            'mfa_required',
            isTrue,
          ),
        ),
      );
      await client.saveTokens(
        await api.login(
          email: email,
          password: password,
          mfaCode: totp(secret, 0),
        ),
      );

      final List<String> fresh = await api.mfaRegenerateCodes(totp(secret, 1));
      expect(fresh.length, codes.length);

      // ---- Sessions ----
      final List<ActiveSession> sessions = await api.sessions();
      expect(sessions.length, greaterThanOrEqualTo(2));
      await api.revokeSession(sessions.last.id);
      expect((await api.sessions()).length, sessions.length - 1);
      await expectLater(
        api.revokeSession('not-a-real-session'),
        throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 404)),
      );

      // ---- Password change → server हर login बंद करता है ----
      await api.changePassword(
        currentPassword: password,
        newPassword: 'Brand-new-pass-77',
      );
      await expectLater(client.refreshTokens(), completion(isFalse));

      // ---- Logout endpoint (अनजान token पर भी 204) ----
      await api.logout('unknown-token');
    },
    skip: enabled ? false : 'set LIVE_API=1 with the backend running',
    timeout: const Timeout(Duration(minutes: 2)),
  );
}
