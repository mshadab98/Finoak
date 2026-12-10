import 'package:flutter_test/flutter_test.dart';
import 'package:finoak_app/core/api/api_error.dart';
import 'package:finoak_app/core/validators.dart';
import 'package:finoak_app/data/models.dart';

void main() {
  group('ApiError.fromBody', () {
    test('reads backend error envelope', () {
      final ApiError error = ApiError.fromBody(401, {
        'success': false,
        'statusCode': 401,
        'error': 'mfa_required',
        'message': 'Second factor required',
      });
      expect(error.isMfaRequired, isTrue);
      expect(error.isUnauthorized, isTrue);
      expect(error.message, 'Second factor required');
    });

    test('validation list: first message shown, all kept', () {
      final ApiError error = ApiError.fromBody(400, {
        'error': 'Bad Request',
        'message': ['email must be an email', 'password too short'],
      });
      expect(error.message, 'Email must be an email');
      expect(error.details, hasLength(2));
    });

    test('server errors never leak internals', () {
      final ApiError error = ApiError.fromBody(500, {
        'message': 'relation "users" does not exist',
      });
      expect(error.message, isNot(contains('relation')));
    });

    test('non-JSON body is handled', () {
      final ApiError error = ApiError.fromBody(502, '<html>bad gateway</html>');
      expect(error.statusCode, 502);
    });
  });

  group('Validators', () {
    test('password rules mirror the backend StrongPassword', () {
      expect(Validators.isStrongPassword('Correct-horse-42'), isTrue);
      expect(Validators.isStrongPassword('short1A'), isFalse);
      expect(Validators.isStrongPassword('alllowercase123'), isFalse);
      expect(Validators.isStrongPassword('ALLUPPERCASE123'), isFalse);
      expect(Validators.isStrongPassword('NoDigitsHereAtAll'), isFalse);
      expect(Validators.isStrongPassword('Aa1${'x' * 130}'), isFalse);
    });

    test('only dummy KYC numbers are accepted (Rule 16)', () {
      expect(Validators.dummyDocumentNumber('DUMMY-ABCD1234'), isNull);
      expect(Validators.dummyDocumentNumber('dummy-abcd1234'), isNull);
      expect(Validators.dummyDocumentNumber('ABCDE1234F'), isNotNull);
      expect(Validators.dummyDocumentNumber('1234 5678 9012'), isNotNull);
      expect(Validators.dummyDocumentNumber('DUMMY-AB'), isNotNull);
    });

    test('email and name', () {
      expect(Validators.email(' asha@example.com '), isNull);
      expect(Validators.email('asha@'), isNotNull);
      expect(Validators.fullName('A'), isNotNull);
      expect(Validators.fullName('Asha Verma'), isNull);
    });
  });

  group('KycOverview', () {
    test('what can be filed next', () {
      KycOverview overview = KycOverview.fromJson({
        'approvedLevel': 'NONE',
        'latestRequest': null,
      });
      expect(overview.levelsAvailable, ['MIN', 'FULL']);

      overview = KycOverview.fromJson({
        'approvedLevel': 'NONE',
        'latestRequest': {
          'id': 'abc',
          'level': 'MIN',
          'status': 'PENDING',
          'rejectionReason': null,
          'submittedAt': '2026-12-10T10:00:00.000Z',
          'reviewedAt': null,
        },
      });
      expect(overview.isPending, isTrue);
      expect(overview.levelsAvailable, isEmpty);

      overview = KycOverview.fromJson({
        'approvedLevel': 'MIN',
        'latestRequest': null,
      });
      expect(overview.levelsAvailable, ['FULL']);

      overview = KycOverview.fromJson({
        'approvedLevel': 'FULL',
        'latestRequest': null,
      });
      expect(overview.levelsAvailable, isEmpty);
    });
  });

  test('AppUser initials and first name', () {
    final AppUser user = AppUser.fromJson({
      'id': 'u1',
      'email': 'a@b.co',
      'fullName': 'Asha  Kumari Verma',
      'status': 'ACTIVE',
      'createdAt': '2026-12-01T00:00:00.000Z',
      'roles': ['CUSTOMER'],
    });
    expect(user.firstName, 'Asha');
    expect(user.initials, 'AK');
    expect(user.roles, ['CUSTOMER']);
  });
}
