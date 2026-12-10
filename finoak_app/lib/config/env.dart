import 'dart:io';

/// App की settings।
///
/// Backend का पता build के समय बदला जा सकता है:
///   flutter run --dart-define=API_BASE_URL=https://api.example.com/api/v1
///
/// कुछ न दिया हो तो local backend (port 4000):
///   - Android emulator में computer का "localhost" = 10.0.2.2
///   - iOS simulator में सीधा localhost
class Env {
  static const String _fromBuild = String.fromEnvironment('API_BASE_URL');

  static String get apiBaseUrl {
    if (_fromBuild.isNotEmpty) {
      return _fromBuild;
    }
    if (Platform.isAndroid) {
      return 'http://10.0.2.2:4000/api/v1';
    }
    return 'http://localhost:4000/api/v1';
  }

  /// App कितनी देर background में रहे तो दोबारा unlock माँगे।
  static const Duration lockAfter = Duration(seconds: 60);
}
