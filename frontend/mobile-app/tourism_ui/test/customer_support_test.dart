import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/customer_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));
  test('saved references survive restart and concurrent toggles without keeping prices or private data', () async {
    final first = SavedCatalog();
    await first.load();
    await Future.wait([
      first.toggle('rooms', '9007199254740993'),
      first.toggle('services', '12'),
    ]);
    final second = SavedCatalog();
    await second.load();
    expect(second.items.length, 2);
    expect(second.contains('rooms', '9007199254740993'), true);
    final raw = (await SharedPreferences.getInstance()).getString(
      'ctp_public_saved_v1',
    )!;
    expect(
      (jsonDecode(raw) as List).every(
        (r) => (r as Map).keys.toSet().difference({'type', 'id'}).isEmpty,
      ),
      true,
    );
    await second.toggle('rooms', '9007199254740993');
    expect(second.contains('rooms', '9007199254740993'), false);
    first.dispose();
    second.dispose();
  });
  test(
    'stored references reject private types, oversized IDs and duplicates',
    () async {
      SharedPreferences.setMockInitialValues({
        'ctp_public_saved_v1': jsonEncode([
          {'type': 'bookings', 'id': '1'},
          {'type': 'rooms', 'id': '18446744073709551616'},
          {'type': 'services', 'id': '2'},
          {'type': 'services', 'id': '2'},
        ]),
      });
      final saved = SavedCatalog();
      await saved.load();
      expect(saved.items, [
        {'type': 'services', 'id': '2'},
      ]);
      saved.dispose();
    },
  );
  test(
    'sharing creates public hash links with stable IDs and no account details',
    () {
      final uri = publicShareUri(
        'services',
        '42',
        configured: 'https://example.invalid/app/',
      );
      expect(
        uri.toString(),
        'https://example.invalid/app/#/kham-pha/dich-vu/42',
      );
      expect(parsePublicPath(uri!.fragment), {'type': 'services', 'id': '42'});
      expect(publicShareUri('rooms', '1', configured: ''), null);
      expect(
        publicShareUri('rooms', '1', configured: 'http://example.invalid'),
        null,
      );
      expect(
        publicShareUri(
          'rooms',
          '1',
          configured: 'https://secret@example.invalid',
        ),
        null,
      );
      expect(
        publicShareUri(
          'rooms',
          '1',
          configured: 'https://example.invalid?token=secret',
        ),
        null,
      );
      expect(
        publicShareUri(
          'rooms',
          '1',
          configured: '',
          browserBase: Uri.parse('http://localhost:5174/'),
        ),
        null,
      );
      expect(
        publicShareUri(
          'rooms',
          '1',
          configured: 'https://192.168.1.20/mobile/',
        ),
        null,
      );
      expect(
        publicShareUri('rooms', '1', configured: 'https://nep.local/mobile/'),
        null,
      );
      for (final path in [
        '/bookings/1',
        '/kham-pha/phong/0',
        'https://evil.invalid/kham-pha/phong/1',
        '/kham-pha/phong/1?token=secret',
      ]) {
        expect(parsePublicPath(path), null);
      }
    },
  );
  test('contact and directions only open supported destinations with validated values', () {
    expect(phoneUri('090 123 4567').toString(), 'tel:0901234567');
    expect(phoneUri('javascript:alert(1)'), null);
    expect(phoneUri('0000000000'), null);
    expect(zaloUri('0901234567').toString(), 'https://zalo.me/84901234567');
    expect(zaloUri('https://zalo.me.evil.invalid/123'), null);
    expect(zaloUri('https://zalo.me@evil.invalid/123'), null);
    expect(
      directionsUri({
        'coordinates': {'latitude': 10.2, 'longitude': 106.3},
      })!.queryParameters['destination'],
      '10.2,106.3',
    );
    expect(
      directionsUri({
        'coordinates': {'latitude': 100, 'longitude': 10},
      }),
      null,
    );
    expect(
      directionsUri({'address': 'An address is not an invented pin'}),
      null,
    );
  });
}
