import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:finoak_app/core/api/api_client.dart';
import 'package:finoak_app/core/api/api_error.dart';
import 'package:finoak_app/core/storage/token_store.dart';

/// नकली backend: access token `A{n}` वैध है जब n == current।
class FakeBackend implements HttpClientAdapter {
  int current = 1;
  int refreshCalls = 0;
  bool refreshFails = false;
  bool networkDown = false;
  final List<String> seenTokens = [];

  ResponseBody _json(int status, Object body) {
    return ResponseBody.fromString(
      jsonEncode(body),
      status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (networkDown) {
      throw DioException.connectionError(
        requestOptions: options,
        reason: 'down',
      );
    }
    await Future<void>.delayed(const Duration(milliseconds: 5));
    if (options.path == '/auth/refresh') {
      refreshCalls = refreshCalls + 1;
      if (refreshFails) {
        return _json(401, {
          'success': false,
          'error': 'invalid',
          'message': 'Invalid refresh token',
        });
      }
      current = current + 1;
      return _json(200, {
        'success': true,
        'data': {
          'accessToken': 'A$current',
          'refreshToken': 'R$current',
          'tokenType': 'Bearer',
          'expiresIn': 900,
        },
      });
    }
    final Object? header = options.headers['Authorization'];
    seenTokens.add(header.toString());
    if (header != 'Bearer A$current') {
      return _json(401, {
        'success': false,
        'error': 'Unauthorized',
        'message': 'Invalid token',
      });
    }
    return _json(200, {
      'success': true,
      'data': {'ok': true},
    });
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  late FakeBackend backend;
  late MemoryTokenStore store;
  late ApiClient client;
  late int expiredCalls;

  setUp(() async {
    backend = FakeBackend();
    store = MemoryTokenStore();
    client = ApiClient(baseUrl: 'http://fake', tokenStore: store);
    expiredCalls = 0;
    client.onSessionExpired = () => expiredCalls = expiredCalls + 1;
    // दोनों Dio पर नकली adapter
    _adapters(client, backend);
    await client.saveTokens(TokenPair(accessToken: 'A1', refreshToken: 'R1'));
  });

  test('unwraps { success, data }', () async {
    final dynamic data = await client.get('/users/me');
    expect(data, {'ok': true});
  });

  test('expired access token: refreshes once and retries', () async {
    backend.current = 2; // A1 अब बेकार
    final dynamic data = await client.get('/users/me');
    expect(data, {'ok': true});
    expect(backend.refreshCalls, 1);
    expect(await store.readRefreshToken(), 'R3');
  });

  test('many parallel 401s share ONE refresh (rotation-safe)', () async {
    backend.current = 2;
    final List<dynamic> results = await Future.wait([
      client.get('/a'),
      client.get('/b'),
      client.get('/c'),
      client.get('/d'),
    ]);
    expect(results.length, 4);
    expect(backend.refreshCalls, 1);
  });

  test('refresh rejected: tokens cleared and session-expired fired', () async {
    backend.current = 2;
    backend.refreshFails = true;
    await expectLater(
      client.get('/users/me'),
      throwsA(isA<ApiError>().having((e) => e.statusCode, 'status', 401)),
    );
    expect(await store.readRefreshToken(), isNull);
    expect(client.hasAccessToken, isFalse);
    expect(expiredCalls, 1);
  });

  test('network down: ApiError.network, login kept', () async {
    backend.networkDown = true;
    await expectLater(
      client.get('/users/me'),
      throwsA(isA<ApiError>().having((e) => e.code, 'code', 'network')),
    );
    expect(await store.readRefreshToken(), 'R1');
  });

  test('auth endpoints never trigger a refresh loop', () async {
    backend.current = 2;
    await expectLater(
      client.post('/auth/login', body: {}),
      throwsA(isA<ApiError>()),
    );
    expect(backend.refreshCalls, 0);
  });
}

void _adapters(ApiClient client, FakeBackend backend) {
  client.debugSetAdapter(backend);
}
