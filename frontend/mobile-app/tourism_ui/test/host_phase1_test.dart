import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:tourism_ui/src/live/app.dart';
import 'package:tourism_ui/src/live/common.dart' show ErrorPanel;
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/bookings.dart';
import 'package:tourism_ui/src/live/host_daybook.dart';
import 'package:tourism_ui/src/live/offline_booking.dart';

import 'bookings_test.dart' show apiWith, detail, quote, tapText;
import 'live_screens_test.dart' show ok, empty;

Json example(
  String id,
  DateTime time, {
  String status = 'CONFIRMED',
  String? stage,
}) => {
  ...object(detail(status: status)['booking']),
  'id': id,
  'referenceCode': 'DC-${id.padLeft(6, '0')}',
  'contact': {'name': 'Khách $id', 'phone': '0900000000'},
  'firstStartsAt': time.toIso8601String(),
  'lastEndsAt': time.add(const Duration(hours: 2)).toIso8601String(),
  'fulfillmentStage': ?stage,
};
Json view(
  Json b, {
  List<String> actions = const [],
  List<String> allowed = const [],
}) => {
  ...detail(),
  'booking': b,
  'allowedActions': allowed,
  'terms': {'customerRequest': 'Chuẩn bị ghế trẻ em'},
  'items': [
    {
      'id': '9',
      'snapshot': {
        'title': 'Bữa trưa',
        'meal': {'mode': 'MENU', 'dietaryNotes': 'Một người dị ứng đậu phộng'},
      },
      'addons': [
        {'key':'fish','name': 'Cá kho','unit_price_vnd':200000, 'amount_vnd': 400000, 'quantity': 2},
      ],
      'participants': 3,
      'totalVnd': 400000,
      'outcome': actions.contains('confirm') ? 'SERVED' : 'UNRESOLVED',
      'startsAt': b['firstStartsAt'],
      'endsAt': b['lastEndsAt'],
    },
  ],
  if (b['fulfillmentStage'] != null)
    'fulfillment': {
      'stage': b['fulfillmentStage'],
      'actions': actions,
      'itemCount': 1,
      'handledItems': actions.contains('confirm') ? 1 : 0,
      if (actions.contains('outcomes')) 'arrivalAt': b['firstStartsAt'],
    },
};
void phone(WidgetTester tester, double width, {double height = 844}) {
  tester.view.physicalSize = Size(width, height);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Widget app(Widget screen, {double scale = 1}) => MaterialApp(
  theme: hostTheme(ThemeData()),
  home: screen,
  builder: (context, child) => MediaQuery(
    data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(scale)),
    child: child!,
  ),
);
void main() {
  test('order count never adds guests across multiple booking items', () {
    expect(
      hostGuestCount([
        {'participants': 3},
        {'participants': 3},
      ]),
      '3 khách',
    );
    expect(
      hostGuestCount([
        {'participants': 3},
        {'participants': 2},
      ]),
      'Xem số khách từng mục',
    );
    expect(hostGuestCount([]), isNull);
  });

  test(
    'Vietnam midnight, host labels, cancellation, payment and terminal status',
    () {
      final time = DateTime.utc(2026, 12, 21, 16, 59);
      expect(hostDate(time, now: time), 'Hôm nay · 23:59');
      expect(
        hostDate(time.add(const Duration(minutes: 1)), now: time),
        'Ngày mai · 00:00',
      );
      expect(hostDate(time, full: true, time: false), '21/12/2026');
      expect(
        hostGroup({'status': 'PENDING', 'paymentStage': 'AWAITING_ADVANCE'}),
        HostGroup.action,
      );
      expect(
        hostGroup({'status': 'CONFIRMED', 'displayStatus': 'CANCEL_REQUESTED'}),
        HostGroup.action,
      );
      for (final s in [
        'EXPIRED',
        'COMPLETED',
        'CANCELLED',
        'REJECTED',
        'NO_SHOW',
        'INTERRUPTED',
      ]) {
        expect(hostGroup({'status': s}), HostGroup.history);
        expect(hostStatus({'status': s}), isNot(contains(s)));
      }
    },
  );
  for (final width in [320.0, 360.0, 390.0, 430.0]) {
    for (final scale in [1.0, 1.3, 1.5]) {
      testWidgets(
        'household $width at scale $scale home, draft, keyboard and back',
        (t) async {
          phone(t, width);
          final api = await apiWith((r) async {
            if (r.url.path.endsWith('/auth/me')) {
              return ok({
                'user': {
                  'id': '1',
                  'role': 'HOUSEHOLD',
                  'status': 'ACTIVE',
                  'displayName': 'Hộ đang dùng',
                },
              });
            }
            if (r.url.path.endsWith('/schedule-requests/unread-count')) {
              return ok({'unreadCount': 2});
            }
            if (r.url.path.endsWith('/households/me')) {
              return ok({
                'household': {'id': '2', 'approvalStatus': 'APPROVED'},
              });
            }
            if (r.url.path.endsWith('/public/rooms')) {
              return ok({
                'items': [
                  {'id': '3', 'title': 'Phòng kiểm thử'},
                ],
                'total': 1,
              });
            }
            if (r.url.path.endsWith('/public/rooms/3')) {
              return ok({
                'room': {'id': '3', 'title': 'Phòng kiểm thử', 'maxGuests': 4},
              });
            }
            if (r.url.path.endsWith('/public/rooms/3/availability')) {
              return ok({'available': true});
            }
            if (r.url.path.endsWith('/bookings/offline/quote')) {
              return ok({'quote': quote});
            }
            return ok(empty());
          }, role: 'HOUSEHOLD');
          addTearDown(api.dispose);
          await t.pumpWidget(
            app(LiveShell(api: api, initialHost: true), scale: scale),
          );
          await t.pumpAndSettle();
          expect(find.textContaining('Xin chào'), findsOneWidget);
          expect(t.takeException(), isNull);
          await t.tap(find.text('Đơn khách').last);
          await t.pumpAndSettle();
          expect(find.text('Cần xử lý'), findsOneWidget);
          expect(find.byTooltip('2 trao đổi chưa đọc'), findsOneWidget);
          await tapText(t, 'Ghi đơn khách');
          expect(find.byType(TextFormField), findsNWidgets(3));
          await tapText(t, 'Phòng nghỉ');
          await tapText(t, 'Phòng kiểm thử');
          await tapText(t, 'Thêm phòng');
          expect(find.text('Kiểm tra lịch và giá'),findsNothing);
          await t.enterText(find.byType(TextFormField).first, 'Thanh');
          api.reloadData();
          await t.pumpAndSettle();
          expect(find.text('Sổ tiền'), findsNothing);
          expect(find.byTooltip('Tin nhắn'), findsNothing);
          t.view.viewInsets = const FakeViewPadding(bottom: 250);
          await t.pumpAndSettle();
          expect(
            t.getBottomLeft(find.text('Tiếp tục')).dy,
            lessThanOrEqualTo(594),
          );
          t.view.resetViewInsets();
          await t.pumpAndSettle();
          expect(find.text('Thanh'), findsOneWidget);
          await t.enterText(find.byType(TextFormField).at(1),'0901234567');
          await tapText(t,'Tiếp tục');
          expect(find.text('Bước 2/2 · Xác nhận ghi đơn'),findsOneWidget);
          await t.pageBack();await t.pumpAndSettle();
          expect(find.text('Thanh'),findsOneWidget);
          await t.pageBack();await t.pumpAndSettle();
          await tapText(t, 'Bỏ đơn');
          expect(find.byType(OfflineBookingPage), findsNothing);
          expect(t.takeException(), isNull);
          await t.pumpWidget(const SizedBox());
        },
      );
    }
  }
  testWidgets('arrivals and jobs use all pages and detail rights once', (
    t,
  ) async {
    phone(t, 390, height: 2300);
    final start = vietnamDay(DateTime.now());
    final first = example(
      '1',
      start.add(const Duration(hours: 22)),
      stage: 'READY_FOR_ARRIVAL',
    );
    final second = example(
      '2',
      start.add(const Duration(hours: 35)),
      stage: 'READY_FOR_ARRIVAL',
    );
    final api = await apiWith((r) async {
      final q = r.url.queryParameters;
      if (r.url.path.endsWith('/bookings') && q['status'] == 'CONFIRMED') {
        return ok({
          'items': [q['page'] == '1' ? first : second],
          'pageSize': 1,
          'total': 2,
        });
      }
      if (r.url.path.endsWith('/bookings/1')) {
        return ok(view(first, actions: ['check-in']));
      }
      if (r.url.path.endsWith('/bookings/2')) return ok(view(second));
      return ok(empty());
    }, role: 'HOUSEHOLD');
    addTearDown(api.dispose);
    var count = -1;
    await t.pumpWidget(
      app(
        HouseholdDashboard(
          api: api,
          onActionCount: (n) => count = n,
          onOrders: (_) {},
          onCalendar: () {},
          onBusiness: () {},
          onNotifications: () {},
        ),
      ),
    );
    await t.pumpAndSettle();
    expect(count, 1);
    expect(find.text('Xác thực khách đến'), findsOneWidget);
    expect(find.textContaining('Khách 1 · '), findsOneWidget);
    expect(find.text('Hôm nay'), findsOneWidget);
    expect(find.text('Ngày mai'), findsOneWidget);
    expect(find.text('Khách 2'), findsOneWidget);
    expect(find.textContaining('3 khách'), findsNWidgets(2));
    expect(find.textContaining('Một người dị ứng đậu phộng'), findsNWidgets(2));
    await t.pumpWidget(const SizedBox());
  });
  testWidgets(
    'orders search scans beyond the first API page and retains text',
    (t) async {
      phone(t, 360, height: 1400);
      final now = DateTime.now().toUtc();
      final first = example('1', now, status: 'EXPIRED');
      final second = example('2', now, stage: 'IN_SERVICE');
      final paths = <Uri>[];
      final api = await apiWith((r) async {
        paths.add(r.url);
        final q = r.url.queryParameters;
        if (r.url.path.endsWith('/bookings/2')) return ok(view(second));
        if (r.url.path.endsWith('/bookings/1')) return ok(view(first));
        if (q['status'] == 'CONFIRMED') {
          return ok({
            'items': [
              q['page'] == '1'
                  ? example('3', now.add(const Duration(days: 1)))
                  : second,
            ],
            'pageSize': 1,
            'total': 2,
          });
        }
        if (q['q'] == 'DC-000001') {
          return ok({
            'items': [first],
            'total': 1,
          });
        }
        return ok(empty());
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await t.pumpWidget(app(BookingListPage(api: api, host: true)));
      await t.pumpAndSettle();
      expect(find.text('Khách 1'), findsNothing);
      await tapText(t, 'Đang đón');
      expect(find.text('Khách 2'), findsOneWidget);
      await t.enterText(find.byType(TextField), 'DC-000001');
      await t.tap(find.byTooltip('Tìm đơn'));
      await t.pumpAndSettle();
      expect(find.text('Đã hết hạn'), findsOneWidget);
      expect(
        paths.any((uri) => uri.queryParameters['q'] == 'DC-000001'),
        isTrue,
      );
      expect(find.byType(TextField), findsOneWidget);
      await t.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'accept reads current state after lost reply and never posts twice',
    (t) async {
      phone(t, 360, height: 1200);
      final now = DateTime.now().toUtc().add(const Duration(days: 1));
      final pending = example('8', now, status: 'PENDING', stage: 'PENDING');
      var reads = 0;
      final writes = <Json>[];
      final api = await apiWith((r) async {
        if (r.method == 'POST') {
          expect(r.url.path, endsWith('/bookings/8/confirm'));
          writes.add(object(jsonDecode(r.body)));
          return http.Response('Temporary failure', 502);
        }
        if (r.url.path.endsWith('/bookings/8')) {
          reads++;
          return ok(
            writes.isEmpty
                ? view(pending, allowed: ['confirm', 'reject'])
                : view(example('8', now, stage: 'READY_FOR_ARRIVAL')),
          );
        }
        return ok(empty());
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await t.pumpWidget(app(BookingDetailPage(api: api, id: '8', host: true)));
      await t.pumpAndSettle();
      await tapText(t, 'Đồng ý nhận khách');
      expect(writes, isEmpty);
      await tapText(t, 'Xác nhận');
      expect(writes.single['expectedToken'], pending['token']);
      expect(reads, 2);
      expect(find.byType(ErrorPanel), findsNothing);
      expect(find.text('Đồng ý nhận khách'), findsNothing);
      expect(find.text('Chuẩn bị đón khách'), findsWidgets);
      expect(t.takeException(), isNull);
      await t.pumpWidget(const SizedBox());
    },
  );
  for (final action in [
    'check-in',
    'no-show',
    'outcomes',
    'confirm',
    'cancel',
    'payment',
  ]) {
    testWidgets('detail $action respects server actions and shows items', (
      t,
    ) async {
      phone(t, 320, height: 1800);
      final writes = <Json>[];
      final b = example(
        '8',
        DateTime.now().toUtc(),
        stage: switch (action) {
          'outcomes' => 'IN_SERVICE',
          'confirm' => 'OUTCOMES_RECORDED',
          'payment' => 'WAITING_PAYMENT',
          _ => 'READY_FOR_ARRIVAL',
        },
      );
      if (action == 'cancel') {
        b['displayStatus'] = 'CANCEL_REQUESTED';
        b['pendingCancellation'] = {
          'id': '1',
          'createdAt': b['firstStartsAt'],
          'reason': 'Bận việc gia đình',
        };
      }
      final api = await apiWith((r) async {
        if (r.method == 'POST') {
          writes.add(object(jsonDecode(r.body)));
          expect(r.url.path, endsWith('/fulfillment/$action'));
          return ok({});
        }
        return ok(
          view(
            b,
            actions: action == 'confirm' ? ['outcomes', 'confirm'] : [action],
            allowed: action == 'cancel' ? ['confirmCancellation'] : [],
          ),
        );
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await t.pumpWidget(
        app(BookingDetailPage(api: api, id: '8', host: true), scale: 1.3),
      );
      await t.pumpAndSettle();
      expect(find.text('Cá kho'),findsOneWidget);
      expect(find.text('2 × 200.000đ'),findsOneWidget);
      final dishRow = find.ancestor(of:find.text('Cá kho'),matching:find.byType(Row)).first;
      expect(find.descendant(of:dishRow,matching:find.text('400.000đ')),findsOneWidget);
      expect(find.text('Lưu ý dị ứng'), findsOneWidget);
      expect(find.text('Một người dị ứng đậu phộng'), findsOneWidget);
      expect(
        find.text('Xác nhận hoàn thành'),
        action == 'confirm' ? findsOneWidget : findsNothing,
      );
      if (action == 'check-in') {
        await tapText(t, 'Nhập mã khách cung cấp');
        await t.enterText(find.byType(TextFormField), '01234567');
        await tapText(t, 'Gửi');
        expect(writes.single['code'], '01234567');
      } else if (action == 'no-show') {
        expect(find.text('Nhập mã khách cung cấp'), findsNothing);
        await tapText(t, 'Báo khách chưa đến');
        expect(writes, isEmpty);
        await t.enterText(
          find.byType(TextFormField),
          'Chưa gặp khách tại điểm hẹn',
        );
        await tapText(t, 'Gửi');
        expect(writes.single['note'], 'Chưa gặp khách tại điểm hẹn');
        expect(writes.single['idempotencyKey'], isNotEmpty);
      } else if (action == 'outcomes') {
        for (
          var i = 0;
          i < 8 &&
              find.text('Phục vụ một phần').hitTestable().evaluate().isEmpty;
          i++
        ) {
          await t.drag(find.byType(ListView).first, const Offset(0, -450));
          await t.pumpAndSettle();
        }
        await t.tap(find.text('Phục vụ một phần').hitTestable());
        await t.pumpAndSettle();
        for (var i = 0; i < 3; i++) {
          await t.enterText(
            find.byType(TextFormField).at(i),
            'Thông tin phần $i',
          );
        }
        await tapText(t, 'Gửi');
        expect(
          records(writes.single['items']).single['outcome'],
          'PARTIALLY_SERVED',
        );
      } else if (action == 'confirm') {
        await tapText(t, 'Xác nhận hoàn thành');
        expect(find.text('Xác nhận kết quả phục vụ'), findsOneWidget);
        expect(writes, isEmpty);
        await tapText(t, 'Xác nhận');
        expect(writes, hasLength(1));
      } else if (action == 'cancel') {
        expect(find.text('Xác nhận hủy theo yêu cầu khách'), findsOneWidget);
        expect(writes, isEmpty);
      } else {
        expect(find.text('Chờ khách thanh toán'), findsWidgets);
        expect(find.text('Đồng ý nhận khách'), findsNothing);
      }
      expect(t.takeException(), isNull);
      await t.pumpWidget(const SizedBox());
    });
  }
}
