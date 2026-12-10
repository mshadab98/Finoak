import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app.dart';
import 'config/env.dart';
import 'core/api/api_client.dart';
import 'core/storage/token_store.dart';
import 'data/ledgoryx_api.dart';
import 'state/app_state.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Fonts app के साथ नहीं हैं तो internet से एक बार आते हैं और cache होते हैं
  GoogleFonts.config.allowRuntimeFetching = true;

  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: Colors.transparent,
    ),
  );

  final TokenStore tokenStore = SecureTokenStore();
  final ApiClient client = ApiClient(
    baseUrl: Env.apiBaseUrl,
    tokenStore: tokenStore,
  );
  final AppState state = AppState(
    api: LedgoryxApi(client),
    tokenStore: tokenStore,
  );

  runApp(LedgoryxApp(state: state));
}
