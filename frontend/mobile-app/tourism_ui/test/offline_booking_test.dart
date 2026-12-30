import 'dart:convert';

import 'package:tourism_ui/src/live/host_daybook.dart'
    show hostOrderSource, hostCustomerNote;

import 'package:tourism_ui/src/live/bookings.dart' show directEndTime;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/offline_booking.dart';

import 'bookings_test.dart' show apiWith, detail, quote, tapText;
import 'live_screens_test.dart' show ok;

void main() {
  test('Hai nguồn đơn độc lập với lịch, kênh cũ và cách thanh toán', () {
    for (final visibility in ['PRIVATE', 'PUBLIC']) {
      for (final channel in ['PHONE', 'WALK_IN', 'OTHER']) {
        final row = {
          'source': 'OFFLINE',
          'offlineChannel': channel,
          'viaZalo': true,
          'visibility': visibility,
          'paymentMethod': 'BANK_TRANSFER',
        };
        expect(hostOrderSource(row), 'Hộ tự ghi');
        expect(
          hostCustomerNote(row, 'Kênh đặt: Zalo\nKhông ăn tôm.'),
          'Không ăn tôm.',
        );
        for (final source in ['CUSTOM_PROPOSAL', 'ONLINE']) {
          expect(hostOrderSource({...row, 'source': source}), 'Qua Nếp');
        }
      }
    }
  });
  test('Vietnam overnight duration', () {
    expect(
      directEndTime(DateTime.utc(2026, 12, 28, 16, 30), 90),
      '01:00 ngày hôm sau',
    );
  });
  testWidgets('Hẹn buổi riêng và tính giờ kết thúc, chưa tạo lịch', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    const service = {
      'id': '8',
      'title': 'Đi vườn',
      'defaultDurationMinutes': 90,
      'offers': [
        {
          'id': '4',
          'name': 'Theo người',
          'pricingType': 'PER_PERSON',
          'unitPriceVnd': 50000,
          'unitLabel': 'người',
          'minParticipants': 1,
          'maxParticipants': 10,
        },
      ],
    };
    final checks = <Json>[];
    final api = await apiWith((request) async {
      switch (request.url.path) {
        case '/api/v1/households/me':
          return ok({
            'household': {'id': '2', 'approvalStatus': 'APPROVED'},
          });
        case '/api/v1/public/services':
          return ok({
            'items': [service],
            'total': 1,
          });
        case '/api/v1/public/services/8':
          return ok({'service': service});
        case '/api/v1/public/services/8/slots':
          return ok({'items': [], 'total': 0});
        case '/api/v1/households/me/bookings/offline/quote':
          checks.add(records(object(jsonDecode(request.body))['items']).single);
          return ok({'quote': quote});
        default:
          throw StateError(request.url.path);
      }
    }, role: 'HOUSEHOLD');
    addTearDown(api.dispose);
    await tester.pumpWidget(MaterialApp(home: OfflineBookingPage(api: api)));
    await tester.pumpAndSettle();
    await tapText(tester, 'Trải nghiệm');
    await tapText(tester, 'Đi vườn');
    await tapText(tester, 'Hẹn giờ riêng cho khách');
    await tapText(
      tester,
      tester
          .widgetList<Text>(find.byType(Text))
          .firstWhere((t) => t.data?.startsWith('Ngày đón khách ·') == true)
          .data!,
    );
    final picker = tester.widget<DatePickerDialog>(
      find.byType(DatePickerDialog),
    );
    Navigator.of(tester.element(find.byType(DatePickerDialog)))
        .pop(picker.firstDate.add(const Duration(days: 1)));
    await tester.pumpAndSettle();
    await tapText(
      tester,
      tester
          .widgetList<Text>(find.byType(Text))
          .firstWhere((t) => t.data?.startsWith('Giờ bắt đầu ·') == true)
          .data!,
    );
    Navigator.of(tester.element(find.byType(TimePickerDialog)))
        .pop(const TimeOfDay(hour: 9, minute: 0));
    await tester.pumpAndSettle();
    expect(find.text('Kết thúc lúc 10:30'), findsOneWidget);
    await tapText(tester, '2 giờ');
    expect(find.text('Kết thúc lúc 11:00'), findsOneWidget);
    await tapText(tester, '90 phút');
    expect(checks, isEmpty);
    expect(find.text('Chọn'), findsNothing);
    await tapText(tester, 'Thêm vào đơn');
    expect(checks, hasLength(2));
    expect(checks.first, checks.last);
    expect(checks.last['serviceId'], '8');
    expect(checks.last.containsKey('slotId'), false);
    expect(DateTime.parse(checks.last['startsAt']).hour, 2);
    expect(find.byType(TextFormField), findsNWidgets(3));
  });

  for (final variant in ['empty', 'note', 'bank', 'cash']) {
    testWidgets(
      'hộ kiểm tra đơn trực tiếp trước khi ghi và thử lại cùng yêu cầu ($variant)',
      (tester) async {
        await tester.binding.setSurfaceSize(const Size(430, 850));
        addTearDown(() => tester.binding.setSurfaceSize(null));
        const base = '/api/v1';
        const offline = '$base/households/me/bookings/offline';
        final writes = <Json>[];
        var checks = 0;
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
            final body = object(jsonDecode(request.body));
            expect(body.keys, ['items']);
            expect((body['items'] as List).single['roomId'], '3');
            checks++;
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

        await tester.pumpWidget(
          MaterialApp(home: OfflineBookingPage(api: api)),
        );
        await tester.pumpAndSettle();
        expect(find.byType(TextFormField), findsNWidgets(3));
        await tapText(tester, 'Phòng nghỉ');
        await tapText(tester, 'Phòng kiểm thử');
        await tapText(tester, 'Thêm phòng');
        expect(find.byType(TextFormField), findsNWidgets(3));
        expect(find.text('Kiểm tra lịch và giá'), findsNothing);
        expect(checks, 2);
        await tester.enterText(
          find.byType(TextFormField).at(0),
          'Khách trực tiếp',
        );
        await tester.enterText(find.byType(TextFormField).at(1), '0901234567');
        expect(find.text('Khách liên hệ qua đâu?'), findsNothing);
        expect(find.text('Zalo'), findsNothing);
        if (variant != 'empty')
          await tester.enterText(
            find.byType(TextFormField).at(2),
            'Không ăn tôm.',
          );
        expect(writes, isEmpty);
        expect(api.bookingCart, isEmpty);

        await tapText(tester, 'Tiếp tục');
        expect(checks, 2);
        expect(find.text('Bước 2/2 · Xác nhận ghi đơn'), findsOneWidget);
        expect(writes, isEmpty);
        if (variant == 'bank' || variant == 'cash') {
          if (variant == 'bank') await tapText(tester, 'Chuyển khoản');
          await tester.enterText(find.byType(TextField).first, '255000');
          await tester.pumpAndSettle();
          expect(
            tester
                .widget<FilledButton>(
                  find.widgetWithText(FilledButton, 'Xác nhận ghi đơn'),
                )
                .onPressed,
            isNull,
          );
          if (variant == 'bank')
            await tester.enterText(find.byType(TextField).last, 'ref-123');
          await tapText(
            tester,
            variant == 'bank'
                ? 'Đã kiểm tra tiền vào tài khoản của hộ'
                : 'Đã nhận tiền mặt từ khách',
          );
        }
        await tapText(tester, 'Xác nhận ghi đơn');
        expect(find.text('Thử lại'), findsOneWidget);
        expect(writes, hasLength(1));
        await tapText(tester, 'Thử lại');
        expect(writes, hasLength(2));
        expect(writes.last, writes.first);
        expect(writes.first.containsKey('channel'), isFalse);
        expect(
          writes.first['agreementNote'],
          variant == 'empty' ? null : 'Không ăn tôm.',
        );
        expect(writes.first['expectedQuoteToken'], quote['token']);
        expect(
          writes.first['paymentMethod'],
          variant == 'bank' ? 'BANK_TRANSFER' : 'CASH',
        );
        if (variant == 'bank' || variant == 'cash') {
          expect(writes.first['initialReceipt'], {
            'amountVnd': 255000,
            'confirmed': true,
            if (variant == 'bank') 'externalReference': 'ref-123',
          });
        } else {
          expect(writes.first.containsKey('initialReceipt'), isFalse);
        }
        expect(find.text('Mã đơn BK-TEST'), findsOneWidget);
        await tester.pumpWidget(const SizedBox.shrink());
      },
    );
  }
}
