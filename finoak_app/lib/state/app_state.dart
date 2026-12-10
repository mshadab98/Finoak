import 'package:flutter/widgets.dart';
import 'package:local_auth/local_auth.dart';

import '../config/env.dart';
import '../core/api/api_client.dart';
import '../core/api/api_error.dart';
import '../core/storage/token_store.dart';
import '../data/finoak_api.dart';
import '../data/models.dart';

/// App अभी किस हालत में है।
enum AuthPhase {
  /// शुरू में: पुराना login ढूँढ रहे हैं
  booting,

  /// Login नहीं है
  signedOut,

  /// Login है, पर biometric से unlock बाकी
  locked,

  /// सब तैयार
  signedIn,
}

/// पूरे app का login वाला state — एक ही जगह।
class AppState extends ChangeNotifier {
  final FinoakApi api;
  final TokenStore tokenStore;
  final LocalAuthentication _localAuth = LocalAuthentication();

  AuthPhase phase = AuthPhase.booting;
  AppUser? user;

  /// Login screen पर दिखाने के लिए (जैसे "Session expired")।
  String? signedOutReason;

  bool biometricLockEnabled = false;

  /// परिचय वाली screens देख लीं? हाँ तो splash के बाद सीधा login।
  bool onboardingSeen = false;
  DateTime? _wentToBackgroundAt;

  AppState({required this.api, required this.tokenStore}) {
    api.client.onSessionExpired = _handleSessionExpired;
  }

  ApiClient get client {
    return api.client;
  }

  // ---------------- शुरुआत ----------------

  /// App खुलते ही: पुराना refresh token हो तो चुपचाप login बहाल करो।
  Future<void> restore() async {
    biometricLockEnabled = await tokenStore.readBiometricLock();
    onboardingSeen = await tokenStore.readOnboardingSeen();
    final String? refreshToken = await client.readRefreshToken();
    if (refreshToken == null) {
      _setPhase(AuthPhase.signedOut);
      return;
    }

    final bool refreshed = await client.refreshTokens();
    if (!refreshed) {
      // Network नहीं था तो token बचा रहता है; फिर भी login screen दिखाओ
      _setPhase(AuthPhase.signedOut);
      return;
    }

    try {
      user = await api.me();
    } on ApiError {
      _setPhase(AuthPhase.signedOut);
      return;
    }

    if (biometricLockEnabled) {
      _setPhase(AuthPhase.locked);
    } else {
      _setPhase(AuthPhase.signedIn);
    }
  }

  // ---------------- Login / Logout ----------------

  /// Login करो। MFA चाहिए हो तो ApiError (isMfaRequired) फेंकता है।
  Future<void> signIn({
    required String email,
    required String password,
    String? mfaCode,
    String? recoveryCode,
  }) async {
    final TokenPair tokens = await api.login(
      email: email,
      password: password,
      mfaCode: mfaCode,
      recoveryCode: recoveryCode,
    );
    await client.saveTokens(tokens);
    user = await api.me();
    signedOutReason = null;
    _setPhase(AuthPhase.signedIn);
  }

  /// Logout: server पर refresh token बंद, फिर phone से भी मिटाओ।
  Future<void> signOut({String? reason}) async {
    final String? refreshToken = await client.readRefreshToken();
    if (refreshToken != null) {
      try {
        await api.logout(refreshToken);
      } on ApiError {
        // Server तक न पहुँचें तब भी phone से login हटाना ही है
      }
    }
    await client.clearTokens();
    user = null;
    signedOutReason = reason;
    _setPhase(AuthPhase.signedOut);
  }

  /// Server ने पहले ही सारे login बंद कर दिए (जैसे password बदला):
  /// बस phone से हटाओ।
  Future<void> forgetLocally({String? reason}) async {
    await client.clearTokens();
    user = null;
    signedOutReason = reason;
    _setPhase(AuthPhase.signedOut);
  }

  void _handleSessionExpired() {
    user = null;
    signedOutReason = 'Your session ended. Please sign in again.';
    _setPhase(AuthPhase.signedOut);
  }

  /// Profile बदलने के बाद नाम ताज़ा करो।
  void updateUserName(String fullName) {
    final AppUser? current = user;
    if (current != null) {
      user = current.copyWith(fullName: fullName);
      notifyListeners();
    }
  }

  // ---------------- Biometric lock ----------------

  /// क्या इस phone में fingerprint/face/PIN lock है?
  Future<bool> canUseDeviceLock() async {
    try {
      return await _localAuth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  /// Biometric/PIN माँगो। सफल हो तो true।
  Future<bool> authenticateDevice(String reason) async {
    try {
      return await _localAuth.authenticate(localizedReason: reason);
    } catch (_) {
      return false;
    }
  }

  Future<bool> setBiometricLock(bool enabled) async {
    if (enabled) {
      final bool ok = await authenticateDevice(
        'Confirm it\'s you to turn on app lock',
      );
      if (!ok) {
        return false;
      }
    }
    await tokenStore.saveBiometricLock(enabled);
    biometricLockEnabled = enabled;
    notifyListeners();
    return true;
  }

  Future<void> unlock() async {
    final bool ok = await authenticateDevice('Unlock Finoak');
    if (ok) {
      _setPhase(AuthPhase.signedIn);
    }
  }

  /// App background में गया / वापस आया।
  void onLifecycleChanged(AppLifecycleState lifecycle) {
    if (lifecycle == AppLifecycleState.paused) {
      _wentToBackgroundAt = DateTime.now();
      return;
    }
    if (lifecycle == AppLifecycleState.resumed) {
      final DateTime? leftAt = _wentToBackgroundAt;
      _wentToBackgroundAt = null;
      if (leftAt == null) {
        return;
      }
      final bool longAway = DateTime.now().difference(leftAt) > Env.lockAfter;
      if (longAway && biometricLockEnabled && phase == AuthPhase.signedIn) {
        _setPhase(AuthPhase.locked);
      }
    }
  }

  /// परिचय पूरा हुआ — याद रखो (अगली बार नहीं दिखेगा)।
  Future<void> markOnboardingSeen() async {
    if (onboardingSeen) {
      return;
    }
    onboardingSeen = true;
    await tokenStore.saveOnboardingSeen();
  }

  void _setPhase(AuthPhase next) {
    phase = next;
    notifyListeners();
  }
}

/// Widget tree में AppState पहुँचाने का आसान तरीका:
///   final app = AppScope.of(context);
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child})
    : super(notifier: state);

  static AppState of(BuildContext context) {
    final AppScope? scope = context
        .dependOnInheritedWidgetOfExactType<AppScope>();
    assert(scope != null, 'AppScope not found');
    return scope!.notifier!;
  }

  /// Rebuild के बिना पढ़ना (जैसे button दबाने पर)।
  static AppState read(BuildContext context) {
    final AppScope? scope = context.getInheritedWidgetOfExactType<AppScope>();
    return scope!.notifier!;
  }
}
