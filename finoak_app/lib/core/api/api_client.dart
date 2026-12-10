import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../storage/token_store.dart';
import 'api_error.dart';

/// Login के बाद मिलने वाले tokens।
class TokenPair {
  final String accessToken;
  final String refreshToken;

  TokenPair({required this.accessToken, required this.refreshToken});

  factory TokenPair.fromJson(Map<String, dynamic> json) {
    return TokenPair(
      accessToken: json['accessToken'] as String,
      refreshToken: json['refreshToken'] as String,
    );
  }
}

/// Backend से बात करने का एक ही रास्ता।
///
/// काम:
///  1. हर request पर access token लगाना
///  2. Response के { success, data } में से data निकालना
///  3. Error को ApiError में बदलना
///  4. Access token expire हो (401) तो चुपचाप refresh करके request दोबारा भेजना
///     — एक समय में सिर्फ एक refresh, क्योंकि backend पुराना refresh token
///       दोबारा देखते ही (चोरी समझकर) पूरा login बंद कर देता है
class ApiClient {
  final Dio _dio;
  final Dio _refreshDio;
  final TokenStore _tokenStore;

  /// Access token सिर्फ memory में।
  String? _accessToken;

  /// चल रहा refresh (ताकि दो refresh एक साथ न चलें)।
  Future<bool>? _refreshInProgress;

  /// Session खत्म हो जाए (refresh भी fail) तो app को बताओ।
  void Function()? onSessionExpired;

  ApiClient({required String baseUrl, required TokenStore tokenStore})
    : _tokenStore = tokenStore, // ignore: prefer_initializing_formals
      _dio = Dio(_options(baseUrl)),
      _refreshDio = Dio(_options(baseUrl)) {
    _dio.interceptors.add(
      InterceptorsWrapper(onRequest: _attachToken, onError: _handleError),
    );
  }

  static BaseOptions _options(String baseUrl) {
    return BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 20),
      // Status हम खुद जाँचते हैं
      validateStatus: (int? status) {
        return status != null && status < 400;
      },
      headers: {'Accept': 'application/json'},
    );
  }

  /// सिर्फ tests के लिए: नकली server लगाओ।
  @visibleForTesting
  void debugSetAdapter(HttpClientAdapter adapter) {
    _dio.httpClientAdapter = adapter;
    _refreshDio.httpClientAdapter = adapter;
  }

  bool get hasAccessToken {
    return _accessToken != null;
  }

  /// Login/refresh के बाद नए tokens रखो।
  Future<void> saveTokens(TokenPair tokens) async {
    _accessToken = tokens.accessToken;
    await _tokenStore.saveRefreshToken(tokens.refreshToken);
  }

  /// Logout: memory और तिजोरी दोनों साफ़।
  Future<void> clearTokens() async {
    _accessToken = null;
    await _tokenStore.clear();
  }

  Future<String?> readRefreshToken() {
    return _tokenStore.readRefreshToken();
  }

  // ---------------- Requests ----------------

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) {
    return _send(() => _dio.get(path, queryParameters: query));
  }

  Future<dynamic> post(
    String path, {
    Object? body,
    Map<String, String>? headers,
  }) {
    return _send(
      () => _dio.post(
        path,
        data: body,
        options: Options(headers: headers),
      ),
    );
  }

  Future<dynamic> patch(String path, {Object? body}) {
    return _send(() => _dio.patch(path, data: body));
  }

  Future<dynamic> delete(String path) {
    return _send(() => _dio.delete(path));
  }

  /// File के साथ form भेजो; progress 0.0 से 1.0।
  Future<dynamic> upload(
    String path,
    FormData form, {
    void Function(double progress)? onProgress,
  }) {
    return _send(() {
      return _dio.post(
        path,
        data: form,
        onSendProgress: (int sent, int total) {
          if (onProgress != null && total > 0) {
            onProgress(sent / total);
          }
        },
      );
    });
  }

  /// Request भेजो और data निकालो; हर गड़बड़ी ApiError बनकर निकलती है।
  Future<dynamic> _send(Future<Response<dynamic>> Function() request) async {
    try {
      final Response<dynamic> response = await request();
      return unwrap(response.data);
    } on DioException catch (error) {
      throw toApiError(error);
    }
  }

  /// { success, data } में से data; 204 पर null।
  static dynamic unwrap(Object? body) {
    if (body is Map && body.containsKey('data')) {
      return body['data'];
    }
    return null;
  }

  static ApiError toApiError(DioException error) {
    final Object? inner = error.error;
    if (inner is ApiError) {
      return inner;
    }
    final Response<dynamic>? response = error.response;
    if (response == null) {
      return ApiError.network();
    }
    int statusCode = 0;
    if (response.statusCode != null) {
      statusCode = response.statusCode!;
    }
    return ApiError.fromBody(statusCode, response.data);
  }

  // ---------------- Interceptor ----------------

  void _attachToken(RequestOptions options, RequestInterceptorHandler handler) {
    if (_accessToken != null) {
      options.headers['Authorization'] = 'Bearer $_accessToken';
    }
    handler.next(options);
  }

  Future<void> _handleError(
    DioException error,
    ErrorInterceptorHandler handler,
  ) async {
    final RequestOptions request = error.requestOptions;
    final int? status = error.response?.statusCode;

    // सिर्फ 401, सिर्फ token वाली request, और एक ही बार दोबारा कोशिश
    final bool isAuthCall = request.path.startsWith('/auth/');
    final bool alreadyRetried = request.extra['retried'] == true;
    if (status != 401 || isAuthCall || alreadyRetried) {
      handler.next(error);
      return;
    }

    final String? tokenUsed = _tokenFrom(request);
    bool refreshed = true;
    // किसी दूसरी request ने पहले ही नया token ले लिया हो तो refresh मत करो
    if (tokenUsed == _accessToken) {
      refreshed = await refreshTokens();
    }
    if (!refreshed) {
      handler.next(error);
      return;
    }

    // नए token के साथ वही request दोबारा
    request.extra['retried'] = true;
    request.headers['Authorization'] = 'Bearer $_accessToken';
    try {
      final Response<dynamic> retry = await _dio.fetch(request);
      handler.resolve(retry);
    } on DioException catch (retryError) {
      handler.next(retryError);
    }
  }

  String? _tokenFrom(RequestOptions request) {
    final Object? header = request.headers['Authorization'];
    if (header is String && header.startsWith('Bearer ')) {
      return header.substring(7);
    }
    return null;
  }

  /// Refresh token से नए tokens लो। एक समय में एक ही refresh चलता है।
  Future<bool> refreshTokens() {
    final Future<bool>? running = _refreshInProgress;
    if (running != null) {
      return running;
    }
    final Future<bool> next = _doRefresh();
    _refreshInProgress = next;
    next.whenComplete(() {
      _refreshInProgress = null;
    });
    return next;
  }

  Future<bool> _doRefresh() async {
    final String? refreshToken = await _tokenStore.readRefreshToken();
    if (refreshToken == null) {
      return false;
    }
    try {
      final Response<dynamic> response = await _refreshDio.post(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );
      final Map<String, dynamic> data =
          unwrap(response.data) as Map<String, dynamic>;
      await saveTokens(TokenPair.fromJson(data));
      return true;
    } on DioException catch (error) {
      // Network की दिक्कत पर login मत मिटाओ — बाद में फिर कोशिश होगी
      if (error.response == null) {
        return false;
      }
      await clearTokens();
      final void Function()? callback = onSessionExpired;
      if (callback != null) {
        callback();
      }
      return false;
    }
  }
}
