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
