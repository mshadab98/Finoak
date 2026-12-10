/// Backend से आई error, app के समझने लायक रूप में।
///
/// Backend हर error ऐसे भेजता है:
///   { success: false, statusCode, error, message, path, timestamp }
class ApiError implements Exception {
  final int statusCode;

  /// छोटा code, जैसे 'mfa_required' या 'Conflict'।
  final String code;

  /// User को दिखाने लायक message।
  final String message;

  /// Validation की सारी गलतियाँ (अगर हों)।
  final List<String> details;

  ApiError({
    required this.statusCode,
    required this.code,
    required this.message,
    this.details = const [],
  });

  /// Internet नहीं है या server बंद है।
  factory ApiError.network() {
    return ApiError(
      statusCode: 0,
      code: 'network',
      message: 'Can\'t reach Ledgoryx right now. Check your connection.',
    );
  }

  bool get isMfaRequired {
    return code == 'mfa_required';
  }

  bool get isUnauthorized {
    return statusCode == 401;
  }

  /// Backend के error body से ApiError बनाओ।
  factory ApiError.fromBody(int statusCode, Object? body) {
    String code = 'error';
    String message = 'Something went wrong. Please try again.';
    List<String> details = [];

    if (body is Map) {
      final Object? error = body['error'];
      if (error is String) {
        code = error;
      }
      final Object? rawMessage = body['message'];
      if (rawMessage is String) {
        message = rawMessage;
      } else if (rawMessage is List) {
        for (final item in rawMessage) {
          details.add(item.toString());
        }
        if (details.isNotEmpty) {
          message = details.first;
        }
      }
    }

    // Server की अंदरूनी गड़बड़ी: user को technical बात नहीं दिखानी
    if (statusCode >= 500) {
      message = 'Our servers had a hiccup. Please try again in a moment.';
    }

    return ApiError(
      statusCode: statusCode,
      code: code,
      message: _friendly(message),
      details: details,
    );
  }

  @override
  String toString() {
    return 'ApiError($statusCode, $code)';
  }
}

/// Validation वाले technical messages को थोड़ा इंसानी बनाओ।
String _friendly(String message) {
  if (message.isEmpty) {
    return message;
  }
  final String first = message.substring(0, 1).toUpperCase();
  return first + message.substring(1);
}
