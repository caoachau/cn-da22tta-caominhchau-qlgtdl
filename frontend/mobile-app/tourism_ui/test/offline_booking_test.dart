import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/offline_booking.dart';

import 'bookings_test.dart' show apiWith, detail, quote, tapText;
import 'live_screens_test.dart' show ok;

void main() {
  testWidgets(
    'hộ kiểm tra đơn trực tiếp trước khi ghi và thử lại cùng yêu cầu',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(430, 850));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      const base = '/api/v1';
      const offline = '$base/households/me/bookings/offline';
      final writes = <Json>[];
      final api = await apiWith((request) async {
        final path = request.url.path;
        if (path == '$base/households/me') {
          return ok({
            'household': {'id': '2', 'approvalStatus': 'APPROVED'},
          });
        }
        if (path == '$base/public/rooms') {
          expect(request.url.queryParameters['householdId'], '2');
          return ok({
            'items': [
              {'id': '3', 'title': 'Phòng kiểm thử'},
            ],
            'total': 1,
          });
        }
        if (path == '$base/public/rooms/3') {
          return ok({
            'room': {'id': '3', 'title': 'Phòng kiểm thử', 'maxGuests': 4},
          });
        }
        if (path == '$base/public/rooms/3/availability') {
          return ok({'available': true});
        }
        if (path == '$offline/quote') {
          expect(
            (jsonDecode(request.body)['items'] as List).single['roomId'],
            '3',
          );
          return ok({'quote': quote});
        }
        if (path == offline) {
          writes.add(object(jsonDecode(request.body)));
          if (writes.length == 1) throw http.ClientException('Mất kết nối');
          return ok({
            'booking': {'id': '7', 'status': 'CONFIRMED'},
          });
        }
        if (path == '$base/households/me/bookings/7') return ok(detail());
        throw StateError('Unexpected request ${request.method} $path');
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);

      await tester.pumpWidget(MaterialApp(home: OfflineBookingPage(api: api)));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byType(TextFormField).at(0),
        'Khách trực tiếp',
      );
      await tester.enterText(find.byType(TextFormField).at(1), '0901234567');
      await tester.enterText(
        find.byType(TextFormField).at(2),
        'Khách đồng ý ngày đến và mức giá.',
      );
      await tapText(tester, 'Thêm phòng');
      await tapText(tester, 'Phòng kiểm thử');
      await tapText(tester, 'Thêm phòng');
      expect(writes, isEmpty);
      expect(api.bookingCart, isEmpty);

      await tapText(tester, 'Kiểm tra lịch và giá');
      expect(find.text('2/2 · Kiểm tra và xác nhận'), findsOneWidget);
      expect(writes, isEmpty);
      await tapText(tester, 'Xác nhận ghi đơn');
      expect(find.text('Thử lại'), findsOneWidget);
      expect(writes, hasLength(1));
      await tapText(tester, 'Thử lại');
      expect(writes, hasLength(2));
      expect(writes.last, writes.first);
      expect(writes.first['channel'], 'PHONE');
      expect(writes.first['expectedQuoteToken'], quote['token']);
      expect(find.text('Đã ghi đơn'), findsOneWidget);
      await tapText(tester, 'Xem đơn đặt');
      expect(find.text('Mã đơn BK-TEST'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}
