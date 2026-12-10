/// Backend से आने वाले data के रूप।
library;

/// String date को DateTime में (null हो तो null)।
DateTime? parseDate(Object? value) {
  if (value is String) {
    return DateTime.tryParse(value);
  }
  return null;
}

/// Login किया हुआ user।
class AppUser {
  final String id;
  final String email;
  final String fullName;
  final String status;
  final DateTime? createdAt;
  final List<String> roles;

  AppUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.status,
    required this.createdAt,
    required this.roles,
  });

  factory AppUser.fromJson(Map<String, dynamic> json) {
    final List<String> roles = [];
    final Object? rawRoles = json['roles'];
    if (rawRoles is List) {
      for (final role in rawRoles) {
        roles.add(role.toString());
      }
    }
    return AppUser(
      id: json['id'] as String,
      email: json['email'] as String,
      fullName: json['fullName'] as String,
      status: json['status'] as String,
      createdAt: parseDate(json['createdAt']),
      roles: roles,
    );
  }

  /// नाम का पहला शब्द ("Asha Verma" → "Asha")।
  String get firstName {
    final List<String> parts = fullName.trim().split(' ');
    return parts.first;
  }

  /// Avatar के लिए initials ("Asha Verma" → "AV")।
  String get initials {
    final List<String> parts = fullName.trim().split(' ');
    String result = '';
    for (final part in parts) {
      if (part.isNotEmpty && result.length < 2) {
        result = result + part.substring(0, 1).toUpperCase();
      }
    }
    return result;
  }

  AppUser copyWith({String? fullName}) {
    String newName = this.fullName;
    if (fullName != null) {
      newName = fullName;
    }
    return AppUser(
      id: id,
      email: email,
      fullName: newName,
      status: status,
      createdAt: createdAt,
      roles: roles,
    );
  }
}

/// MFA की हालत।
class MfaStatus {
  final bool enrolled;
  final int remainingRecoveryCodes;

  MfaStatus({required this.enrolled, required this.remainingRecoveryCodes});

  factory MfaStatus.fromJson(Map<String, dynamic> json) {
    return MfaStatus(
      enrolled: json['enrolled'] as bool,
      remainingRecoveryCodes: json['remainingRecoveryCodes'] as int,
    );
  }
}

/// एक चालू login (device)।
class ActiveSession {
  final String id;
  final DateTime signedInAt;
  final DateTime lastActiveAt;
  final DateTime expiresAt;

  ActiveSession({
    required this.id,
    required this.signedInAt,
    required this.lastActiveAt,
    required this.expiresAt,
  });

  factory ActiveSession.fromJson(Map<String, dynamic> json) {
    return ActiveSession(
      id: json['id'] as String,
      signedInAt: DateTime.parse(json['signedInAt'] as String),
      lastActiveAt: DateTime.parse(json['lastActiveAt'] as String),
      expiresAt: DateTime.parse(json['expiresAt'] as String),
    );
  }
}

/// KYC levels और documents — backend के नामों से मेल खाते हुए।
class KycLevel {
  static const String none = 'NONE';
  static const String min = 'MIN';
  static const String full = 'FULL';
}

class KycRequestStatus {
  static const String pending = 'PENDING';
  static const String approved = 'APPROVED';
  static const String rejected = 'REJECTED';
}

class KycDocumentType {
  final String code;
  final String label;
  final String hint;

  const KycDocumentType(this.code, this.label, this.hint);

  static const List<KycDocumentType> all = [
    KycDocumentType('PAN', 'PAN card', 'Tax identity'),
    KycDocumentType('AADHAAR', 'Aadhaar', 'National ID'),
    KycDocumentType('PASSPORT', 'Passport', 'Travel document'),
    KycDocumentType('DRIVING_LICENCE', 'Driving licence', 'Transport ID'),
  ];

  static String labelFor(String code) {
    for (final type in all) {
      if (type.code == code) {
        return type.label;
      }
    }
    return code;
  }
}

/// User की आख़िरी KYC request।
class KycRequestInfo {
  final String id;
  final String level;
  final String status;
  final String? rejectionReason;
  final DateTime? submittedAt;
  final DateTime? reviewedAt;

  KycRequestInfo({
    required this.id,
    required this.level,
    required this.status,
    required this.rejectionReason,
    required this.submittedAt,
    required this.reviewedAt,
  });

  factory KycRequestInfo.fromJson(Map<String, dynamic> json) {
    return KycRequestInfo(
      id: json['id'] as String,
      level: json['level'] as String,
      status: json['status'] as String,
      rejectionReason: json['rejectionReason'] as String?,
      submittedAt: parseDate(json['submittedAt']),
      reviewedAt: parseDate(json['reviewedAt']),
    );
  }
}

/// User की KYC हालत।
class KycOverview {
  final String approvedLevel;
  final KycRequestInfo? latestRequest;

  KycOverview({required this.approvedLevel, required this.latestRequest});

  factory KycOverview.fromJson(Map<String, dynamic> json) {
    KycRequestInfo? latest;
    final Object? rawLatest = json['latestRequest'];
    if (rawLatest is Map<String, dynamic>) {
      latest = KycRequestInfo.fromJson(rawLatest);
    }
    return KycOverview(
      approvedLevel: json['approvedLevel'] as String,
      latestRequest: latest,
    );
  }

  bool get isPending {
    return latestRequest != null &&
        latestRequest!.status == KycRequestStatus.pending;
  }

  bool get isFullyVerified {
    return approvedLevel == KycLevel.full;
  }

  /// अभी कौन सा level भेज सकते हैं? कुछ नहीं बचा तो खाली list।
  List<String> get levelsAvailable {
    if (isPending || approvedLevel == KycLevel.full) {
      return [];
    }
    if (approvedLevel == KycLevel.min) {
      return [KycLevel.full];
    }
    return [KycLevel.min, KycLevel.full];
  }
}

/// Account के प्रकार (backend से मेल खाते)।
class AccountType {
  static const String savings = 'SAVINGS';
  static const String wallet = 'WALLET';
  static const String merchant = 'MERCHANT';
}

/// Account की हालत।
class AccountStatus {
  static const String active = 'ACTIVE';
  static const String frozen = 'FROZEN';
  static const String closed = 'CLOSED';
}

/// एक bank account। Balance paise में, String में (कभी double नहीं — Rule 03)।
class BankAccount {
  final String id;
  final String type;
  final String accountNumberMasked;

  /// पूरा number सिर्फ detail वाली call में आता है, list में null।
  final String? accountNumber;
  final String currency;
  final String balanceMinor;
  final String status;
  final String? statusReason;
  final DateTime? openedAt;
  final DateTime? closedAt;

  BankAccount({
    required this.id,
    required this.type,
    required this.accountNumberMasked,
    required this.accountNumber,
    required this.currency,
    required this.balanceMinor,
    required this.status,
    required this.statusReason,
    required this.openedAt,
    required this.closedAt,
  });

  factory BankAccount.fromJson(Map<String, dynamic> json) {
    return BankAccount(
      id: json['id'] as String,
      type: json['type'] as String,
      accountNumberMasked: json['accountNumberMasked'] as String,
      accountNumber: json['accountNumber'] as String?,
      currency: json['currency'] as String,
      balanceMinor: json['balanceMinor'] as String,
      status: json['status'] as String,
      statusReason: json['statusReason'] as String?,
      openedAt: parseDate(json['openedAt']),
      closedAt: parseDate(json['closedAt']),
    );
  }

  bool get isOpen {
    return status != AccountStatus.closed;
  }
}

/// Paise (string) → "₹1,23,456.78"। सिर्फ string/integer से, double कभी नहीं।
String formatMinor(String minor, {String currency = 'INR'}) {
  String digits = minor.trim();
  bool negative = false;
  if (digits.startsWith('-')) {
    negative = true;
    digits = digits.substring(1);
  }
  // कम से कम 3 अंक ताकि "5" → "0.05" बने
  while (digits.length < 3) {
    digits = '0$digits';
  }
  final String rupees = digits.substring(0, digits.length - 2);
  final String paise = digits.substring(digits.length - 2);

  // भारतीय तरीका: आख़िरी 3 अंक, फिर 2-2 के समूह
  String grouped = rupees;
  if (rupees.length > 3) {
    final String lastThree = rupees.substring(rupees.length - 3);
    String rest = rupees.substring(0, rupees.length - 3);
    final List<String> groups = [];
    while (rest.length > 2) {
      groups.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) {
      groups.insert(0, rest);
    }
    grouped = '${groups.join(',')},$lastThree';
  }

  String symbol = '$currency ';
  if (currency == 'INR') {
    symbol = '₹';
  }
  String sign = '';
  if (negative) {
    sign = '-';
  }
  return '$sign$symbol$grouped.$paise';
}

/// Receipt में एक तरफ़।
class ReceiptParty {
  final String accountNumberMasked;
  final String holderName;
  final String accountType;

  ReceiptParty({
    required this.accountNumberMasked,
    required this.holderName,
    required this.accountType,
  });

  factory ReceiptParty.fromJson(Map<String, dynamic> json) {
    return ReceiptParty(
      accountNumberMasked: json['accountNumberMasked'] as String,
      holderName: json['holderName'] as String,
      accountType: json['accountType'] as String,
    );
  }

  /// "•••• 1234"
  String get lastFour {
    return '•••• ${accountNumberMasked.substring(accountNumberMasked.length - 4)}';
  }
}

/// पैसे की movement की receipt (Add Money या Transfer)।
class TxReceipt {
  final String id;
  final String type;
  final String status;
  final String amountMinor;
  final String currency;
  final ReceiptParty? from;
  final ReceiptParty to;
  final String? note;
  final DateTime? createdAt;
  final String balanceAfterMinor;

  /// DEPOSIT / SENT / RECEIVED / SELF
  final String direction;

  TxReceipt({
    required this.id,
    required this.type,
    required this.status,
    required this.amountMinor,
    required this.currency,
    required this.from,
    required this.to,
    required this.note,
    required this.createdAt,
    required this.balanceAfterMinor,
    required this.direction,
  });

  factory TxReceipt.fromJson(Map<String, dynamic> json) {
    ReceiptParty? from;
    final Object? rawFrom = json['from'];
    if (rawFrom is Map<String, dynamic>) {
      from = ReceiptParty.fromJson(rawFrom);
    }
    return TxReceipt(
      id: json['id'] as String,
      type: json['type'] as String,
      status: json['status'] as String,
      amountMinor: json['amountMinor'] as String,
      currency: json['currency'] as String,
      from: from,
      to: ReceiptParty.fromJson(json['to'] as Map<String, dynamic>),
      note: json['note'] as String?,
      createdAt: parseDate(json['createdAt']),
      balanceAfterMinor: json['balanceAfterMinor'] as String,
      direction: json['direction'] as String,
    );
  }

  /// दिखाने के लिए छोटा id: "TXN-9F3D2A7E"
  String get shortId {
    return 'TXN-${id.replaceAll('-', '').substring(0, 8).toUpperCase()}';
  }
}

/// Saved beneficiary।
class Beneficiary {
  final String id;
  final String nickname;
  final String holderName;
  final String accountType;
  final String accountNumberMasked;
  final DateTime? activatedAt;
  final bool canTransferNow;

  Beneficiary({
    required this.id,
    required this.nickname,
    required this.holderName,
    required this.accountType,
    required this.accountNumberMasked,
    required this.activatedAt,
    required this.canTransferNow,
  });

  factory Beneficiary.fromJson(Map<String, dynamic> json) {
    return Beneficiary(
      id: json['id'] as String,
      nickname: json['nickname'] as String,
      holderName: json['holderName'] as String,
      accountType: json['accountType'] as String,
      accountNumberMasked: json['accountNumberMasked'] as String,
      activatedAt: parseDate(json['activatedAt']),
      canTransferNow: json['canTransferNow'] as bool,
    );
  }

  String get lastFour {
    return '•••• ${accountNumberMasked.substring(accountNumberMasked.length - 4)}';
  }

  /// "OR" — नाम के पहले अक्षर।
  String get initials {
    final List<String> parts = nickname.trim().split(RegExp(r'\s+'));
    String result = '';
    for (final String part in parts) {
      if (part.isNotEmpty && result.length < 2) {
        result = result + part[0].toUpperCase();
      }
    }
    if (result.isEmpty) {
      return '?';
    }
    return result;
  }
}

/// Statement की एक line।
class StatementLine {
  final String entryId;
  final String transactionId;
  final DateTime? postedAt;
  final String type;

  /// CREDIT = पैसा आया, DEBIT = गया
  final String direction;
  final String amountMinor;
  final String balanceAfterMinor;
  final String description;
  final String? counterparty;
  final String? note;

  StatementLine({
    required this.entryId,
    required this.transactionId,
    required this.postedAt,
    required this.type,
    required this.direction,
    required this.amountMinor,
    required this.balanceAfterMinor,
    required this.description,
    required this.counterparty,
    required this.note,
  });

  factory StatementLine.fromJson(Map<String, dynamic> json) {
    return StatementLine(
      entryId: json['entryId'] as String,
      transactionId: json['transactionId'] as String,
      postedAt: parseDate(json['postedAt']),
      type: json['type'] as String,
      direction: json['direction'] as String,
      amountMinor: json['amountMinor'] as String,
      balanceAfterMinor: json['balanceAfterMinor'] as String,
      description: json['description'] as String,
      counterparty: json['counterparty'] as String?,
      note: json['note'] as String?,
    );
  }

  bool get isCredit {
    return direction == 'CREDIT';
  }
}

/// Statement का एक पन्ना।
class StatementPage {
  final String accountNumberMasked;
  final String currency;
  final String currentBalanceMinor;
  final List<StatementLine> lines;
  final String? nextCursor;

  StatementPage({
    required this.accountNumberMasked,
    required this.currency,
    required this.currentBalanceMinor,
    required this.lines,
    required this.nextCursor,
  });

  factory StatementPage.fromJson(Map<String, dynamic> json) {
    final List<StatementLine> lines = [];
    for (final dynamic item in json['lines'] as List<dynamic>) {
      lines.add(StatementLine.fromJson(item as Map<String, dynamic>));
    }
    return StatementPage(
      accountNumberMasked: json['accountNumberMasked'] as String,
      currency: json['currency'] as String,
      currentBalanceMinor: json['currentBalanceMinor'] as String,
      lines: lines,
      nextCursor: json['nextCursor'] as String?,
    );
  }
}

/// मेरी history की एक line (सब accounts मिलाकर)।
class MyTransaction {
  final String id;
  final String type;
  final String status;

  /// DEPOSIT / SENT / RECEIVED / SELF
  final String direction;
  final String amountMinor;
  final String currency;
  final String? counterparty;
  final String? note;
  final DateTime? createdAt;

  MyTransaction({
    required this.id,
    required this.type,
    required this.status,
    required this.direction,
    required this.amountMinor,
    required this.currency,
    required this.counterparty,
    required this.note,
    required this.createdAt,
  });

  factory MyTransaction.fromJson(Map<String, dynamic> json) {
    return MyTransaction(
      id: json['id'] as String,
      type: json['type'] as String,
      status: json['status'] as String,
      direction: json['direction'] as String,
      amountMinor: json['amountMinor'] as String,
      currency: json['currency'] as String,
      counterparty: json['counterparty'] as String?,
      note: json['note'] as String?,
      createdAt: parseDate(json['createdAt']),
    );
  }

  /// पैसा आया? (Add Money या किसी से मिला)
  bool get isIncoming {
    return direction == 'DEPOSIT' || direction == 'RECEIVED';
  }

  /// List में दिखने वाला नाम।
  String get title {
    if (type == 'DEPOSIT') {
      return 'Added money (virtual)';
    }
    if (type == 'REVERSAL') {
      if (direction == 'RECEIVED') {
        return 'Reversal · refund received';
      }
      return 'Reversal · money returned';
    }
    if (direction == 'SELF') {
      return 'Between my accounts';
    }
    if (direction == 'SENT') {
      return 'Sent';
    }
    return 'Received';
  }
}

/// History का एक पन्ना।
class MyTransactionPage {
  final List<MyTransaction> items;
  final String? nextCursor;

  MyTransactionPage({required this.items, required this.nextCursor});

  factory MyTransactionPage.fromJson(Map<String, dynamic> json) {
    final List<MyTransaction> items = [];
    for (final dynamic item in json['items'] as List<dynamic>) {
      items.add(MyTransaction.fromJson(item as Map<String, dynamic>));
    }
    return MyTransactionPage(
      items: items,
      nextCursor: json['nextCursor'] as String?,
    );
  }
}

/// मेरा merchant (settlement वाला हिस्सा)। Paise string में।
class MyMerchant {
  final String id;
  final String legalName;
  final String displayName;
  final String status;

  /// Basis points (200 = 2%) — integer, float नहीं।
  final int feeBps;
  final String settlementAccountNumberMasked;
  final String pendingBalanceMinor;
  final String availableBalanceMinor;

  MyMerchant({
    required this.id,
    required this.legalName,
    required this.displayName,
    required this.status,
    required this.feeBps,
    required this.settlementAccountNumberMasked,
    required this.pendingBalanceMinor,
    required this.availableBalanceMinor,
  });

  factory MyMerchant.fromJson(Map<String, dynamic> json) {
    return MyMerchant(
      id: json['id'] as String,
      legalName: json['legalName'] as String,
      displayName: json['displayName'] as String,
      status: json['status'] as String,
      feeBps: json['feeBps'] as int,
      settlementAccountNumberMasked:
          json['settlementAccountNumberMasked'] as String,
      pendingBalanceMinor: json['pendingBalanceMinor'] as String,
      availableBalanceMinor: json['availableBalanceMinor'] as String,
    );
  }

  /// 250 → "2.50%" (सिर्फ integer से)।
  String get feeText {
    final int whole = feeBps ~/ 100;
    final String fraction = (feeBps % 100).toString().padLeft(2, '0');
    return '$whole.$fraction%';
  }
}

/// एक settlement: gross − refunds − fees = net।
class SettlementItem {
  final String id;
  final DateTime? periodEnd;
  final String currency;
  final String grossMinor;
  final String feesMinor;
  final String refundsMinor;
  final String netMinor;
  final int itemCount;
  final String trigger;
  final DateTime? createdAt;

  SettlementItem({
    required this.id,
    required this.periodEnd,
    required this.currency,
    required this.grossMinor,
    required this.feesMinor,
    required this.refundsMinor,
    required this.netMinor,
    required this.itemCount,
    required this.trigger,
    required this.createdAt,
  });

  factory SettlementItem.fromJson(Map<String, dynamic> json) {
    return SettlementItem(
      id: json['id'] as String,
      periodEnd: parseDate(json['periodEnd']),
      currency: json['currency'] as String,
      grossMinor: json['grossMinor'] as String,
      feesMinor: json['feesMinor'] as String,
      refundsMinor: json['refundsMinor'] as String,
      netMinor: json['netMinor'] as String,
      itemCount: json['itemCount'] as int,
      trigger: json['trigger'] as String,
      createdAt: parseDate(json['createdAt']),
    );
  }
}

class SettlementPage {
  final List<SettlementItem> items;
  final String? nextCursor;

  SettlementPage({required this.items, required this.nextCursor});

  factory SettlementPage.fromJson(Map<String, dynamic> json) {
    final List<SettlementItem> items = [];
    for (final dynamic item in json['items'] as List<dynamic>) {
      items.add(SettlementItem.fromJson(item as Map<String, dynamic>));
    }
    return SettlementPage(
      items: items,
      nextCursor: json['nextCursor'] as String?,
    );
  }
}
