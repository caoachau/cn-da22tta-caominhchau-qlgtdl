import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/host_chat.dart';

import 'live_screens_test.dart' show Vault, credentials, ok, phone;

void main() {
  testWidgets('chat sends a key that matches the backend contract', (
    tester,
  ) async {
    await phone(tester);
    Json? sent;
    final api = TourismApi(
      vault: Vault(),
      client: MockClient((request) async {
        if (request.url.path.endsWith('/auth/login')) {
          return ok(credentials('HOUSEHOLD'));
        }
        if (request.url.path.endsWith('/messages')) {
          sent = object(jsonDecode(request.body));
          expect(sent!['key'], matches(RegExp(r'^[a-f0-9]{32}$')));
          return ok({
            'message': {
              'id': '2',
              'senderId': '9007199254740993',
              'text': sent!['text'],
              'hasImage': false,
              'createdAt': '2026-12-11T01:00:00Z',
            },
            'replayed': false,
          });
        }
        return ok({
          'thread': {
            'id': '1',
            'counterpart': 'Khách',
            'perspective': 'HOUSEHOLD',
          },
          'messages': [],
          'hasOlder': false,
        });
      }),
    );
    addTearDown(api.dispose);
    await api.authenticate({
      'email': 'ho@example.invalid',
      'password': 'fixture-password',
    });
    await tester.pumpWidget(
      MaterialApp(
        home: ChatThreadPage(api: api, id: '1'),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byType(TextField),
      'Gia đình đón khách từ 8 giờ.',
    );
    await tester.pump();
    await tester.tap(find.byTooltip('Gửi tin nhắn'));
    await tester.pumpAndSettle();
    expect(sent?['text'], 'Gia đình đón khách từ 8 giờ.');
    expect(find.text('Gia đình đón khách từ 8 giờ.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
