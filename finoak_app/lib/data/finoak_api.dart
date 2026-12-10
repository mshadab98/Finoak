import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../core/api/api_client.dart';
import 'models.dart';

/// Backend की हर API — एक जगह, साफ़ नामों के साथ।
/// URLs backend के controllers से बिल्कुल मेल खाते हैं (/api/v1/...)।
class FinoakApi {
  final ApiClient client;

  FinoakApi(this.client);

  // ================= Auth =================

  /// POST /auth/register
  Future<void> register({
    required String email,
    required String password,
    required String fullName,
  }) async {
    await client.post(
      '/auth/register',
      body: {'email': email, 'password': password, 'fullName': fullName},
    );
  }

  /// POST /auth/login — MFA चालू हो तो mfaCode या recoveryCode भी।
  /// MFA चाहिए पर नहीं भेजा → ApiError.isMfaRequired।
  Future<TokenPair> login({
    required String email,
    required String password,
    String? mfaCode,
    String? recoveryCode,
  }) async {
    final Map<String, dynamic> body = {'email': email, 'password': password};
    if (mfaCode != null) {
      body['mfaCode'] = mfaCode;
    }
    if (recoveryCode != null) {
      body['recoveryCode'] = recoveryCode;
    }
    final dynamic data = await client.post('/auth/login', body: body);
    return TokenPair.fromJson(data as Map<String, dynamic>);
  }

  /// POST /auth/logout — इस device का refresh token बंद।
  Future<void> logout(String refreshToken) async {
    await client.post('/auth/logout', body: {'refreshToken': refreshToken});
  }

  /// GET /auth/me — user + roles।
  Future<AppUser> me() async {
    final dynamic data = await client.get('/auth/me');
    return AppUser.fromJson(data as Map<String, dynamic>);
  }

  // ================= Profile =================

  /// PATCH /users/me
  Future<void> updateProfile(String fullName) async {
    await client.patch('/users/me', body: {'fullName': fullName});
  }

  /// POST /users/me/password — इसके बाद हर device से logout।
  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    await client.post(
      '/users/me/password',
      body: {'currentPassword': currentPassword, 'newPassword': newPassword},
    );
  }

  // ================= MFA =================

  /// GET /users/me/mfa
  Future<MfaStatus> mfaStatus() async {
    final dynamic data = await client.get('/users/me/mfa');
    return MfaStatus.fromJson(data as Map<String, dynamic>);
  }

  /// POST /users/me/mfa/enroll — otpauth:// link (QR के लिए)।
  Future<String> mfaEnroll() async {
    final dynamic data = await client.post('/users/me/mfa/enroll');
    final Map<String, dynamic> map = data as Map<String, dynamic>;
    return map['otpauthUri'] as String;
  }

  /// POST /users/me/mfa/confirm — recovery codes (सिर्फ एक बार)।
  Future<List<String>> mfaConfirm(String code) async {
    final dynamic data = await client.post(
      '/users/me/mfa/confirm',
      body: {'code': code},
    );
    return _codes(data);
  }

  /// POST /users/me/mfa/disable
  Future<void> mfaDisable({
    required String currentPassword,
    required String code,
  }) async {
    await client.post(
      '/users/me/mfa/disable',
      body: {'currentPassword': currentPassword, 'code': code},
    );
  }

  /// POST /users/me/mfa/recovery-codes — नए codes, पुराने बेकार।
  Future<List<String>> mfaRegenerateCodes(String code) async {
    final dynamic data = await client.post(
      '/users/me/mfa/recovery-codes',
      body: {'code': code},
    );
    return _codes(data);
  }

  List<String> _codes(dynamic data) {
    final Map<String, dynamic> map = data as Map<String, dynamic>;
    final List<String> codes = [];
    for (final code in map['recoveryCodes'] as List) {
      codes.add(code.toString());
    }
    return codes;
  }

  // ================= Sessions =================

  /// GET /users/me/sessions
  Future<List<ActiveSession>> sessions() async {
    final dynamic data = await client.get('/users/me/sessions');
    final List<ActiveSession> sessions = [];
    for (final item in data as List) {
      sessions.add(ActiveSession.fromJson(item as Map<String, dynamic>));
    }
    return sessions;
  }

  /// DELETE /users/me/sessions/:id
  Future<void> revokeSession(String sessionId) async {
    await client.delete('/users/me/sessions/${Uri.encodeComponent(sessionId)}');
  }

  /// POST /users/me/sessions/revoke-all
  Future<void> revokeAllSessions() async {
    await client.post('/users/me/sessions/revoke-all');
  }

  // ================= KYC =================

  /// GET /users/me/kyc
  Future<KycOverview> kyc() async {
    final dynamic data = await client.get('/users/me/kyc');
    return KycOverview.fromJson(data as Map<String, dynamic>);
  }

  /// POST /users/me/kyc (multipart) — progress 0..1।
  Future<KycRequestInfo> submitKyc({
    required String level,
    required String documentType,
    required String documentNumber,
    required Uint8List fileBytes,
    required String fileName,
    void Function(double progress)? onProgress,
  }) async {
    final FormData form = FormData.fromMap({
      'level': level,
      'documentType': documentType,
      'documentNumber': documentNumber,
      'file': MultipartFile.fromBytes(fileBytes, filename: fileName),
    });
    final dynamic data = await client.upload(
      '/users/me/kyc',
      form,
      onProgress: onProgress,
    );
    return KycRequestInfo.fromJson(data as Map<String, dynamic>);
  }

  // ================= Accounts =================

  /// GET /users/me/accounts — number masked।
  Future<List<BankAccount>> accounts() async {
    final dynamic data = await client.get('/users/me/accounts');
    final List<BankAccount> accounts = [];
    for (final dynamic item in data as List<dynamic>) {
      accounts.add(BankAccount.fromJson(item as Map<String, dynamic>));
    }
    return accounts;
  }

  /// GET /users/me/accounts/:id — पूरा number भी।
  Future<BankAccount> account(String id) async {
    final dynamic data = await client.get('/users/me/accounts/$id');
    return BankAccount.fromJson(data as Map<String, dynamic>);
  }

  /// POST /users/me/accounts — SAVINGS या WALLET खोलो।
  Future<BankAccount> openAccount(String type) async {
    final dynamic data = await client.post(
      '/users/me/accounts',
      body: {'type': type},
    );
    return BankAccount.fromJson(data as Map<String, dynamic>);
  }

  // ================= Money =================

  /// POST /users/me/accounts/:id/deposits — sandbox virtual पैसा।
  /// [idempotencyKey] एक कोशिश के लिए एक ही रखें (retry पर वही)।
  Future<TxReceipt> addMoney({
    required String accountId,
    required int amountMinor,
    required String idempotencyKey,
  }) async {
    final dynamic data = await client.post(
      '/users/me/accounts/$accountId/deposits',
      body: {'amountMinor': amountMinor},
      headers: {'Idempotency-Key': idempotencyKey},
    );
    return TxReceipt.fromJson(data as Map<String, dynamic>);
  }

  /// POST /users/me/transfers — beneficiary या अपने दूसरे account को।
  Future<TxReceipt> transfer({
    required String fromAccountId,
    String? toAccountId,
    String? beneficiaryId,
    required int amountMinor,
    String? note,
    required String idempotencyKey,
  }) async {
    final Map<String, dynamic> body = {
      'fromAccountId': fromAccountId,
      'amountMinor': amountMinor,
    };
    if (toAccountId != null) {
      body['toAccountId'] = toAccountId;
    }
    if (beneficiaryId != null) {
      body['beneficiaryId'] = beneficiaryId;
    }
    if (note != null && note.trim().isNotEmpty) {
      body['note'] = note.trim();
    }
    final dynamic data = await client.post(
      '/users/me/transfers',
      body: body,
      headers: {'Idempotency-Key': idempotencyKey},
    );
    return TxReceipt.fromJson(data as Map<String, dynamic>);
  }

  /// GET /users/me/transactions/:id
  Future<TxReceipt> receipt(String transactionId) async {
    final dynamic data = await client.get(
      '/users/me/transactions/$transactionId',
    );
    return TxReceipt.fromJson(data as Map<String, dynamic>);
  }

  /// GET /users/me/beneficiaries
  Future<List<Beneficiary>> beneficiaries() async {
    final dynamic data = await client.get('/users/me/beneficiaries');
    final List<Beneficiary> result = [];
    for (final dynamic item in data as List<dynamic>) {
      result.add(Beneficiary.fromJson(item as Map<String, dynamic>));
    }
    return result;
  }

  /// POST /users/me/beneficiaries
  Future<Beneficiary> addBeneficiary({
    required String accountNumber,
    required String nickname,
  }) async {
    final dynamic data = await client.post(
      '/users/me/beneficiaries',
      body: {'accountNumber': accountNumber, 'nickname': nickname},
    );
    return Beneficiary.fromJson(data as Map<String, dynamic>);
  }

  /// DELETE /users/me/beneficiaries/:id
  Future<void> removeBeneficiary(String id) async {
    await client.delete('/users/me/beneficiaries/$id');
  }

  /// GET /users/me/accounts/:id/statement
  Future<StatementPage> statement(String accountId, {String? cursor}) async {
    final Map<String, dynamic> query = {'limit': 30};
    if (cursor != null) {
      query['cursor'] = cursor;
    }
    final dynamic data = await client.get(
      '/users/me/accounts/$accountId/statement',
      query: query,
    );
    return StatementPage.fromJson(data as Map<String, dynamic>);
  }

  /// मेरी transaction history (सब accounts), नई पहले।
  Future<MyTransactionPage> myTransactions({
    String? cursor,
    int limit = 20,
  }) async {
    final Map<String, dynamic> query = {'limit': limit};
    if (cursor != null) {
      query['cursor'] = cursor;
    }
    final dynamic data = await client.get(
      '/users/me/transactions',
      query: query,
    );
    return MyTransactionPage.fromJson(data as Map<String, dynamic>);
  }

  /// मेरा merchant (न हो तो 404 ApiError)।
  Future<MyMerchant> myMerchant() async {
    final dynamic data = await client.get('/users/me/merchant');
    return MyMerchant.fromJson(data as Map<String, dynamic>);
  }

  /// मेरे merchant के settlements, नए पहले।
  Future<SettlementPage> mySettlements({String? cursor}) async {
    final Map<String, dynamic> query = {'limit': 20};
    if (cursor != null) {
      query['cursor'] = cursor;
    }
    final dynamic data = await client.get(
      '/users/me/merchant/settlements',
      query: query,
    );
    return SettlementPage.fromJson(data as Map<String, dynamic>);
  }
}
