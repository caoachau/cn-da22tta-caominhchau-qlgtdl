import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/operation_journal.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));
  test('reconciliation keys survive a restart and remain isolated by actor and API', () async {
    final journal = OperationJournal(),
        record = OperationJournal.reference(
          '/bookings',
          'key_1234567890123456',
        )!;
    await journal.update('https://api.example.invalid', '1', record);
    final restored = OperationJournal();
    expect(await restored.read('https://api.example.invalid', '1'), [record]);
    expect(await restored.read('https://api.example.invalid', '2'), isEmpty);
    expect(await restored.read('https://other.example.invalid', '1'), isEmpty);
    final preferences = await SharedPreferences.getInstance();
    final persisted = jsonDecode(
      preferences.getString(preferences.getKeys().single)!,
    );
    expect((persisted as List).single.keys.toSet(), {'key', 'operation'});
    await restored.update(
      'https://api.example.invalid',
      '1',
      record,
      remove: true,
    );
    expect(
      await OperationJournal().read('https://api.example.invalid', '1'),
      isEmpty,
    );
  });
  test('only customer mutations are journaled and concurrent references are retained', () async {
    expect(
      OperationJournal.reference('/auth/login', 'key_1234567890123456'),
      isNull,
    );
    expect(
      OperationJournal.reference(
        '/households/me/bookings/1/confirm',
        'key_1234567890123456',
      ),
      isNull,
    );
    final journal = OperationJournal();
    await Future.wait([
      for (var i = 1; i <= 5; i++)
        journal.update(
          'scope',
          '1',
          OperationJournal.reference(
            '/booking-proposals/$i/accept',
            'key_123456789012345$i',
          )!,
        ),
    ]);
    final stored = await OperationJournal().read('scope', '1');
    expect(stored.length, 5);
    expect(stored.every((r) => r['operation'] == 'ACCEPT'), isTrue);
  });
}
