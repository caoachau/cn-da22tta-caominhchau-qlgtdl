import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/bookings.dart';
import 'package:tourism_ui/src/live/host_vouchers.dart';
import 'package:tourism_ui/src/live/app.dart';
import 'package:tourism_ui/src/live/common.dart';

import 'live_screens_test.dart' show Vault, ok;

final line = <String, dynamic>{
  'kind': 'ROOM',
  'roomId': '3',
  'checkInDate': '2035-12-01',
  'checkOutDate': '2035-12-02',
  'participants': 2,
};
final quote = <String, dynamic>{
  'token': 'a' * 64,
  'totalVnd': 400000,
  'items': [
    {
      'totalVnd': 400000,
      'startsAt': '2035-12-01T07:00:00Z',
      'endsAt': '2035-12-02T05:00:00Z',
      'snapshot': {
        'title': 'Phòng kiểm thử',
        'profile': {
          'terms': {
            'includedItems': ['Bữa sáng'],
            'excludedItems': [],
          },
        },
      },
    },
  ],
};
Json detail({String status = 'CONFIRMED', Json? review}) => {
  'booking': {
    'id': '7',
    'code': 'BK-TEST',
    'status': status,
    'token': 'b' * 64,
    'totalVnd': 400000,
    'firstStartsAt': '2035-12-01T07:00:00Z',
    'lastEndsAt': '2035-12-02T05:00:00Z',
    'holdExpiresAt': '2035-11-30T07:00:00Z',
    'contact': {'name': 'Khách kiểm thử', 'phone': '0901234567'},
    'summary': {
      'receivedVnd': 200000,
      'refundedVnd': 0,
      'netReceivedVnd': 200000,
      'balanceDueVnd': 200000,
      'refundDueVnd': 0,
    },
  },
  'items': [],
  'entries': [],
  'review': review,
  'history': [],
};
Future<TourismApi> apiWith(
  Future<http.Response> Function(http.Request) handler, {
  String role = 'CUSTOMER',
}) async {
  SharedPreferences.setMockInitialValues({});
  final api = TourismApi(
    baseUrl: 'http://127.0.0.1/api/v1',
    vault: Vault(),
    client: MockClient((r) async {
      if (r.url.path.endsWith('/auth/login')) {
        return ok({
          'user': {
            'id': '1',
            'role': role,
            'status': 'ACTIVE',
            'displayName': 'Khách kiểm thử',
            'email': 'guest@example.invalid',
            'phone': '0901234567',
          },
          'accessToken': 'access',
          'refreshToken': 'refresh',
        });
      }
      return handler(r);
    }),
  );
  await api.authenticate({
    'email': 'guest@example.invalid',
    'password': 'isolated password',
  });
  return api;
}

Future<void> tapText(WidgetTester tester, String text) async {
  final finder = find.text(text);
  await tester.ensureVisible(finder);
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void largeScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(430, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('narrow checkout keeps contact edits and blocks invalid submissions', (tester) async {
    tester.view.physicalSize = const Size(320, 600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    var submitted = 0;
    final api = await apiWith((request) async {
      if (request.url.path.endsWith('/bookings')) submitted++;
      return ok({
        'quote': {
          ...quote,
          'paymentMethod': 'AT_HOUSEHOLD',
          'paymentMethodOptions': ['AT_HOUSEHOLD'],
          'directConfirmation': true,
          'bankTransferAvailable': false,
        },
      });
    });
    addTearDown(api.dispose);
    api.addBookingItem('2', 'Phòng', line);
    await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
    await tester.pumpAndSettle();
    await tapText(tester, 'Xem lại và xác nhận');
    final contact = find.byKey(const ValueKey('checkout-contact'));
    await tester.ensureVisible(contact);
    await tester.tap(contact);
    await tester.pumpAndSettle();
    final phone = find.widgetWithText(TextFormField, 'Số điện thoại');
    await tester.ensureVisible(phone);
    await tester.enterText(phone, '12');
    await tester.pumpAndSettle();
    await tapText(tester, 'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.');
    final confirm = find.widgetWithText(FilledButton, 'Xác nhận đặt chỗ');
    expect(tester.widget<FilledButton>(confirm).onPressed, isNotNull);
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(find.text('Nhập số điện thoại hợp lệ'), findsOneWidget);
    expect(tester.getRect(phone).bottom, lessThan(tester.getRect(confirm).top));
    expect(submitted, 0);
    await tester.enterText(phone, '0900000001');
    await tapText(tester, 'Chỉnh sửa');
    await tapText(tester, 'Xem lại và xác nhận');
    expect(find.text('0900000001'), findsOneWidget);
    expect(tester.widget<FilledButton>(confirm).onPressed, isNull);
    expect(submitted, 0);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('customer accepts only the active adjustment inside the booking', (tester) async {
    largeScreen(tester);
    var accepted = false;
    final api = await apiWith((request) async {
      if (request.url.path.endsWith('/schedule-requests/42/proposals')) {
        return ok({'items': [
          {'id': '100', 'status': 'SUPERSEDED', 'totalVnd': 600000},
          {'id': '101', 'version': 2, 'status': 'SENT', 'baseSetId': '70',
            'items': [], 'totalVnd': 500000, 'differenceVnd': 100000,
            'previousTotalVnd': 400000, 'token': 'price-2',
            'expiresAt': '2035-12-01T00:00:00Z', 'terms': {'proposalTerms': 'Giữ nguyên phòng.'}},
        ]});
      }
      if (request.url.path.endsWith('/booking-proposals/101/accept')) {
        expect(request.method, 'POST');
        expect(jsonDecode(request.body)['expectedToken'], 'price-2');
        expect(accepted, isFalse);
        accepted = true;
        return ok({'bookingId': '7'});
      }
      return ok({...detail(), 'allowedActions': [],
        if (!accepted) 'activeProposal': {'id': '101', 'requestId': '42'}});
    });
    await tester.pumpWidget(MaterialApp(home: BookingDetailPage(api: api, id: '7')));
    await tester.pumpAndSettle();
    expect(find.textContaining('600.000'), findsNothing);
    expect(find.textContaining('100.000'), findsOneWidget);
    await tapText(tester, 'Đồng ý phương án');
    expect(find.textContaining('thanh toán đủ khoản chênh lệch'), findsOneWidget);
    await tapText(tester, 'Xác nhận');
    expect(accepted, isTrue);
    expect(find.byType(BookingDetailPage), findsOneWidget);
    expect(find.text('Đồng ý phương án'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
    api.dispose();
  });

  testWidgets('VietQR keeps its decoded image across payment refreshes', (
    tester,
  ) async {
    largeScreen(tester);
    const qr = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8'
        '/x8AAwMCAO+jP1sAAAAASUVORK5CYII=';
    final start = DateTime.utc(2035);
    Widget screen(DateTime now) => MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: CustomerTransferPayment(
            serverNow: now,
            onRefresh: () async {},
            payment: {
              'outstandingVnd': 2000,
              'instructions': {
                'mode': 'PRODUCTION',
                'bank': 'VietinBank',
                'holder': 'TEST FIXTURE',
                'accountNumber': '00000000001',
                'contentPrefix': 'SEVQR ',
              },
              'intents': [
                {
                  'id': '7',
                  'canApply': true,
                  'purpose': 'BOOKING_ADVANCE',
                  'requiredVnd': 2000,
                  'paidVnd': 0,
                  'expiresAt': '2035-01-01T00:02:00Z',
                  'referenceCode': 'NEP0123456789ABCDEF01234567',
                  'paymentQrPng': qr,
                },
              ],
            },
          ),
        ),
      ),
    );
    await tester.pumpWidget(screen(start));
    final image = find.byWidgetPredicate(
      (widget) => widget is Image && widget.semanticLabel == 'VietQR chuyển khoản',
    );
    final original = tester.widget<Image>(image).image;
    await tester.pumpWidget(screen(start.add(const Duration(seconds: 60))));
    expect(find.text('01:00'), findsOneWidget);
    expect(tester.widget<Image>(image).image, same(original));
    await tester.pumpWidget(screen(start.add(const Duration(seconds: 120))));
    expect(image, findsNothing);
    expect(find.text('Đã hết thời gian thanh toán'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'host payment shows customer countdown and received amount without transfer instructions',
    (tester) async {
      tester.view.physicalSize = const Size(360, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var received = 0;
      var checks = 0;
      Widget screen() => MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: CustomerTransferPayment(
              host: true,
              serverNow: DateTime.utc(2035, 1, 1),
              onRefresh: () async {
                checks++;
              },
              payment: {
                'mode': 'PLATFORM_VERIFIED',
                'appliedVnd': received,
                'outstandingVnd': 2000 - received,
                'sync': {'status': 'HEALTHY'},
                'instructions': {
                  'mode': 'PRODUCTION',
                  'bank': 'VietinBank',
                  'holder': 'TEST FIXTURE',
                },
                'intents': received == 0
                    ? [
                        {
                          'canApply': true,
                          'purpose': 'BOOKING_ADVANCE',
                          'mode': 'FULL',
                          'requiredVnd': 2000,
                          'paidVnd': 0,
                          'expiresAt': '2035-01-01T00:02:00Z',
                          'referenceCode': 'NEP0123456789ABCDEF01234567',
                        },
                      ]
                    : [],
              },
            ),
          ),
        ),
      );
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      expect(find.text('Khách cần thanh toán'), findsOneWidget);
      expect(find.text('02:00'), findsOneWidget);
      expect(find.text('2.000đ'), findsOneWidget);
      expect(find.byType(PaymentInstructions), findsNothing);
      await tapText(tester, 'Cập nhật thanh toán');
      expect(checks, 1);
      received = 2000;
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      expect(find.text('Đã nhận qua Nếp'), findsOneWidget);
      expect(
        find.text('Hệ thống đã ghi nhận đủ tiền thanh toán của đơn.'),
        findsOneWidget,
      );
      expect(find.text('Khách cần thanh toán'), findsNothing);
      expect(find.text('02:00'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'customer payment countdown expires and preserves manual transfer details',
    (tester) async {
      tester.view.physicalSize = const Size(360, 2000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var checks = 0;
      var serverTime = DateTime.utc(2035, 1, 1);
      Widget screen() => MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: CustomerTransferPayment(
              serverNow: serverTime,
              onRefresh: () async {
                checks++;
              },
              payment: {
                'mode': 'PLATFORM_VERIFIED',
                'appliedVnd': 0,
                'sync': {
                  'status': 'HEALTHY',
                  'lastSuccessAt': '2035-01-01T00:00:00Z',
                },
                'instructions': {
                  'mode': 'PRODUCTION',
                  'bank': 'VietinBank',
                  'holder': 'TEST FIXTURE',
                  'accountNumber': '00000000001',
                  'contentPrefix': 'SEVQR ',
                },
                'intents': [
                  {
                    'canApply': true,
                    'purpose': 'BOOKING_ADVANCE',
                    'mode': 'FULL',
                    'requiredVnd': 2000,
                    'paidVnd': 0,
                    'expiresAt': '2035-01-01T00:02:00Z',
                    'referenceCode': 'NEP0123456789ABCDEF01234567',
                  },
                ],
              },
            ),
          ),
        ),
      );
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      expect(find.text('02:00'), findsOneWidget);
      expect(find.text('2.000đ'), findsWidgets);
      expect(find.textContaining('Đồng bộ gần nhất'), findsNothing);
      expect(find.byTooltip('Sao chép số tài khoản'), findsOneWidget);
      expect(find.text('SEVQR NEP0123456789ABCDEF01234567'), findsOneWidget);
      await tapText(tester, 'Thử lại');
      expect(checks, 1);
      serverTime = DateTime.utc(2035, 1, 1, 0, 2, 1);
      await tester.pumpWidget(screen());
      await tester.pumpAndSettle();
      expect(find.text('Đã hết thời gian thanh toán'), findsOneWidget);
      expect(find.text('SEVQR NEP0123456789ABCDEF01234567'), findsNothing);
      await tapText(tester, 'Kiểm tra thanh toán');
      expect(checks, 2);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'VietinBank production payment displays prefixed transfer content',
    (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: PaymentInstructions(
              data: {
                'mode': 'PRODUCTION',
                'bank': 'VietinBank',
                'holder': 'TEST FIXTURE',
                'accountLast4': '0001',
                'accountNumber': '00000000001',
                'contentPrefix': 'SEVQR ',
              },
              reference: 'NEP0123456789ABCDEF01234567',
              amount: 150000,
            ),
          ),
        ),
      );
      expect(find.text('SEVQR NEP0123456789ABCDEF01234567'), findsOneWidget);
      expect(find.text('TEST FIXTURE · VietinBank'), findsOneWidget);
      expect(find.textContaining('Ngân hàng thử'), findsNothing);
    },
  );
  testWidgets(
    'household navigation reads incoming orders and requests instead of its customer history',
    (tester) async {
      largeScreen(tester);
      final paths = <String>[];
      final incoming = {
        'id': '7',
        'code': 'BK-INCOMING-CUSTOMER',
        'status': 'PENDING',
        'displayStatus': 'PENDING',
        'totalVnd': 450000,
        'firstStartsAt': '2035-12-01T07:00:00Z',
        'holdExpiresAt': '2035-11-30T07:00:00Z',
        'contact': {'name': 'Lan'},
      };
      final api = await apiWith((r) async {
        paths.add(r.url.path);
        if (r.url.path.endsWith('/households/me/bookings/7/confirm')) {
          expect(r.method, 'POST');
          expect(object(jsonDecode(r.body))['expectedToken'], 'b' * 64);
          return ok(detail());
        }
        if (r.url.path.endsWith('/households/me/bookings/7')) {
          return ok({
            ...detail(status: 'PENDING'),
            'allowedActions': ['confirm'],
          });
        }
        if (r.url.path.endsWith('/auth/me')) {
          return ok({
            'user': {
              'id': '1',
              'role': 'HOUSEHOLD',
              'status': 'ACTIVE',
              'displayName': 'Chủ hộ',
              'email': 'host@example.invalid',
            },
          });
        }
        if (r.url.path == '/api/v1/households/me') {
          return ok({
            'household': {'id': '2', 'approvalStatus': 'APPROVED'},
            'profile': {'title': 'Hộ An Bình', 'details': {}},
          });
        }
        final status = r.url.queryParameters['status'];
        final showIncoming =
            r.url.path.endsWith('/households/me/bookings') &&
            (status == null || status == 'PENDING');
        if (status == 'PENDING') {
          expect(r.url.queryParameters['sort'], 'HOLD_EXPIRY');
        }
        return ok({
          'items': showIncoming ? [incoming] : [],
          'total': showIncoming ? 1 : 0,
          'page': 1,
          'pageSize': 20,
        });
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: LiveShell(api: api, initialHost: true)),
      );
      await tester.pumpAndSettle();
      expect(find.textContaining('Trả lời trước'), findsOneWidget);
      final sessionEpoch = api.epoch;
      final readsBefore = paths.length;
      await tester.tap(find.byTooltip('Tải lại dữ liệu'));
      await tester.pumpAndSettle();
      expect(api.signedIn, isTrue);
      expect(api.epoch, sessionEpoch);
      expect(paths.length, greaterThan(readsBefore));
      expect(find.text('Khách xin hủy'), findsNothing);
      expect(find.text('Trao đổi cần trả lời'), findsNothing);
      await tapText(tester, 'Đơn mới');
      expect(find.text('Thêm'), findsNothing);
      await tapText(tester, 'Đồng ý nhận khách');
      expect(find.byType(TextField), findsNothing);
      await tapText(tester, 'Xác nhận');
      expect(find.text('Đã xác nhận'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đơn khách').last);
      await tester.pumpAndSettle();
      await tapText(tester, 'Khách hỏi riêng');
      expect(find.text('Chỉ hiện yêu cầu đang chờ'), findsOneWidget);
      expect(find.text('Trao đổi với hộ'), findsNothing);
      await tapText(tester, 'Danh sách đơn');
      expect(find.text('Lan'), findsOneWidget);
      expect(paths, contains('/api/v1/households/me/schedule-requests'));
      expect(paths, contains('/api/v1/households/me/bookings'));
      expect(paths, isNot(contains('/api/v1/schedule-requests')));
      expect(paths, isNot(contains('/api/v1/bookings')));
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'household stays in the household interface when launched from the customer app',
    (tester) async {
      largeScreen(tester);
      tester.view.physicalSize = const Size(360, 1400);
      final paths = <String>[];
      final api = await apiWith((r) async {
        paths.add(r.url.path);
        if (r.url.path.endsWith('/auth/me')) {
          return ok({
            'user': {
              'id': '1',
              'role': 'HOUSEHOLD',
              'status': 'ACTIVE',
              'displayName': 'Chủ hộ',
              'email': 'host@example.invalid',
            },
          });
        }
        if (r.url.path == '/api/v1/households/me') {
          return ok({
            'household': {'id': '2', 'approvalStatus': 'APPROVED'},
            'profile': {'title': 'Hộ An Bình', 'details': {}},
          });
        }
        return ok({'items': [], 'total': 0, 'page': 1, 'pageSize': 20});
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: LiveShell(api: api, initialHost: false)),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Sổ tiền');
      expect(find.text('Tổng tiền đã nhận'), findsOneWidget);
      await tapText(tester, 'Lịch sử giao dịch');
      expect(find.text('Thêm'), findsNothing);
      expect(
        find.text('Chưa có giao dịch phù hợp trên trang này.'),
        findsOneWidget,
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tapText(tester, 'Thêm');
      await tester.scrollUntilVisible(find.text('Cá nhân và đăng xuất'), 300);
      await tapText(tester, 'Cá nhân và đăng xuất');
      expect(find.text('Chuyển sang giao diện khách'), findsNothing);
      expect(find.text('Thêm'), findsNothing);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đơn khách').last);
      await tester.pumpAndSettle();
      expect(paths, contains('/api/v1/households/me/bookings'));
      expect(paths, isNot(contains('/api/v1/bookings')));
      expect(find.text('Khách hỏi riêng'), findsOneWidget);
      expect(api.isHousehold, isTrue);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'customer launched from the household app opens only customer navigation',
    (tester) async {
      largeScreen(tester);
      final paths = <String>[];
      final api = await apiWith((request) async {
        paths.add(request.url.path);
        if (request.url.path.endsWith('/auth/me')) {
          return ok({
            'user': {
              'id': '1',
              'role': 'CUSTOMER',
              'status': 'ACTIVE',
              'displayName': 'Khách kiểm thử',
              'email': 'guest@example.invalid',
            },
          });
        }
        return ok({'items': [], 'total': 0, 'page': 1, 'pageSize': 20});
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: LiveShell(api: api, initialHost: true)),
      );
      await tester.pumpAndSettle();
      expect(find.text('Khám phá'), findsWidgets);
      expect(find.text('Hôm nay'), findsNothing);
      expect(find.text('Đơn khách'), findsNothing);
      await tapText(tester, 'Cá nhân');
      expect(find.text('Đăng ký trở thành hộ dân'), findsOneWidget);
      final shell = tester.widget<Scaffold>(find.byType(Scaffold).first);
      await tester.tap(
        find.descendant(
          of: find.byWidget(shell.bottomNavigationBar!),
          matching: find.text('Chuyến đi'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Chuyến đi'), findsWidgets);
      expect(find.text('Cần xử lý'), findsOneWidget);
      expect(paths, contains('/api/v1/bookings'));
      expect(
        paths.where((path) => path.startsWith('/api/v1/households/me')),
        isEmpty,
      );
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'new customer orders appear automatically in the household order list',
    (tester) async {
      largeScreen(tester);
      var sent = false;
      final api = await apiWith(
        (r) async => ok({
          'items': sent
              ? [
                  {
                    'id': '7',
                    'code': 'BK-ARRIVED-WITHOUT-RELOAD',
                    'status': 'PENDING',
                    'totalVnd': 450000,
                    'firstStartsAt': '2035-12-01T07:00:00Z',
                  },
                ]
              : [],
          'total': sent ? 1 : 0,
          'page': 1,
          'pageSize': 20,
        }),
        role: 'HOUSEHOLD',
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: BookingListPage(api: api, host: true)),
      );
      await tester.pumpAndSettle();
      expect(find.text('BK-ARRIVED-WITHOUT-RELOAD'), findsNothing);
      sent = true;
      await tester.pump(const Duration(seconds: 11));
      await tester.pumpAndSettle();
      expect(find.text('BK-ARRIVED-WITHOUT-RELOAD'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'customer cancellation retries the same command and shows a pending request instead of cancelled',
    (tester) async {
      largeScreen(tester);
      final bodies = <Json>[];
      var state = detail();
      final api = await apiWith((r) async {
        if (r.method == 'POST') {
          expect(r.url.path, '/api/v1/bookings/7/cancellation-requests');
          bodies.add(object(jsonDecode(r.body)));
          if (bodies.length == 1) {
            throw http.ClientException('connection lost after sending');
          }
          state = detail();
          (state['booking'] as Json)['displayStatus'] = 'CANCEL_REQUESTED';
          (state['booking'] as Json)['pendingCancellation'] = {
            'id': '9',
            'status': 'OPEN',
            'reason': 'Thay đổi kế hoạch',
            'createdAt': '2035-01-01T00:00:00Z',
          };
          state['allowedActions'] = ['withdrawCancellation'];
        }
        return ok(state);
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: BookingDetailPage(api: api, id: '7'),
        ),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Yêu cầu hủy đơn');
      await tester.enterText(find.byType(TextField), 'Thay đổi kế hoạch');
      await tapText(tester, 'Xác nhận');
      expect(bodies.length, 1);
      await tapText(tester, 'Thử lại thao tác hủy');
      expect(bodies.length, 2);
      expect(bodies[1], bodies[0]);
      expect(find.text('Chờ xử lý hủy'), findsOneWidget);
      expect(find.text('Rút yêu cầu hủy'), findsOneWidget);
      expect(find.text('Đã hủy'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'host sees cancellation acknowledgment and cannot confirm or complete the underlying booking',
    (tester) async {
      largeScreen(tester);
      final state = detail(status: 'PENDING');
      (state['booking'] as Json)['displayStatus'] = 'CANCEL_REQUESTED';
      (state['booking'] as Json)['pendingCancellation'] = {
        'id': '9',
        'status': 'OPEN',
        'reason': 'Khách đổi lịch',
        'createdAt': '2035-01-01T00:00:00Z',
      };
      state['allowedActions'] = ['confirmCancellation'];
      final api = await apiWith((_) async => ok(state), role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: BookingDetailPage(api: api, id: '7', host: true),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Xác nhận hủy theo yêu cầu khách'), findsOneWidget);
      expect(find.text('Xác nhận'), findsNothing);
      expect(find.text('Từ chối'), findsNothing);
      expect(find.text('Hoàn thành phục vụ'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'quote that lacks the minimum response time cannot be submitted',
    (tester) async {
      largeScreen(tester);
      var holds = 0;
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/bookings')) holds++;
        return ok({
          'quote': {
            ...quote,
            'canHold': false,
            'holdExpiresAt': '2035-11-30T00:00:00Z',
          },
        });
      });
      addTearDown(api.dispose);
      api.addBookingItem('2', 'Phòng', line);
      await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
      await tester.pumpAndSettle();
      await tapText(tester, 'Cập nhật giá');
      final button = tester.widget<FilledButton>(
        find.widgetWithText(FilledButton, 'Xem lại và xác nhận'),
      );
      expect(button.onPressed, isNull);
      expect(holds, 0);
    },
  );
  testWidgets('ongoing services show contact instead of add to cart', (tester) async {
    largeScreen(tester);
    final now = DateTime.now().toUtc();
    final start = now.subtract(const Duration(minutes: 2));
    final end = now.add(const Duration(minutes: 30));
    final api = await apiWith((request) async => ok({
      'items': [{
        'id': '12',
        'startsAt': start.toIso8601String(),
        'endsAt': end.toIso8601String(),
        'offers': [{
          'offerId': '7',
          'available': false,
          'unitPriceVnd': 4000,
          'remainingCapacity': 2,
        }],
      }],
      'total': 1,
      'bankTransferAvailable': true,
    }));
    addTearDown(api.dispose);
    await tester.pumpWidget(MaterialApp(home: Builder(builder: (context) =>
      TextButton(onPressed: () => selectBookingItem(context, api, 'services', {
        'id': '5', 'householdId': '2', 'title': 'Bữa cơm',
        'offers': [{'id': '7', 'name': 'Theo người', 'pricingType': 'PER_PERSON'}],
      }), child: const Text('Mở lịch thử')),
    )));
    await tapText(tester, 'Mở lịch thử');
    expect(find.textContaining('Buổi phục vụ đang diễn ra'), findsOneWidget);
    expect(find.text('Liên hệ hộ'), findsOneWidget);
    expect(find.text('Thêm vào giỏ'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });
  testWidgets('household payment confirms without showing a hold deadline', (tester) async {
    largeScreen(tester);
    Json? submitted;
    final api = await apiWith((request) async {
      if (request.url.path.endsWith('/bookings/quote')) {
        return ok({'quote': {
          ...quote,
          'paymentMethod': 'AT_HOUSEHOLD',
          'paymentMethodOptions': ['BANK_TRANSFER', 'AT_HOUSEHOLD'],
          'directConfirmation': true,
          'bankTransferAvailable': false,
          'holdExpiresAt': null,
        }});
      }
      if (request.method == 'POST' && request.url.path.endsWith('/bookings')) {
        submitted = object(jsonDecode(request.body));
      }
      return ok(detail());
    });
    addTearDown(api.dispose);
    api.addBookingItem('2', 'Phòng', line);
    await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
    await tester.pumpAndSettle();
    await tapText(tester, 'Xem lại và xác nhận');
    expect(find.text('Điều kiện giữ chỗ'), findsNothing);
    expect(find.textContaining('Hạn dự kiến'), findsNothing);
    await tapText(tester, 'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.');
    final confirm = find.widgetWithText(FilledButton, 'Xác nhận đặt chỗ');
    await tester.ensureVisible(confirm);
    await tester.tap(confirm);
    await tester.pumpAndSettle();
    expect(submitted?['paymentMethod'], 'AT_HOUSEHOLD');
    expect(submitted?.containsKey('paymentMode'), isFalse);
    await tester.pumpWidget(const SizedBox());
  });
  testWidgets(
    'notifications navigate to the booking audience and disappear on session change',
    (tester) async {
      largeScreen(tester);
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/notifications')) {
          return ok({
            'items': [
              {
                'id': '1',
                'title': 'Khách đề nghị hủy booking',
                'body': 'Đơn vẫn giữ chỗ',
                'createdAt': '2035-01-01T00:00:00Z',
                'readAt': null,
                'navigation': {
                  'screen': 'booking',
                  'bookingId': '7',
                  'audience': 'host',
                },
              },
            ],
            'total': 1,
            'unreadCount': 1,
          });
        }
        if (r.url.path.endsWith('/read')) return ok({});
        expect(r.url.path, '/api/v1/households/me/bookings/7');
        return ok(detail());
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: BookingNotificationsPage(api: api)),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Khách đề nghị hủy booking');
      expect(find.text('Mã đơn BK-TEST'), findsOneWidget);
      await api.clearSession();
      await tester.pumpAndSettle();
      expect(find.text('Mã đơn BK-TEST'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
  test(
    'one cart groups separate households and replaces a room selection',
    () async {
      final api = await apiWith((_) async => ok({}));
      addTearDown(api.dispose);
      api.addBookingItem('2', 'Phòng', line);
      api.addBookingItem('2', 'Phòng', {...line, 'participants': 3});
      assert(api.bookingCart.length == 1);
      expect(object(api.bookingCart.first['payload'])['participants'], 3);
      api.addBookingItem('4', 'Phòng hộ khác', {...line, 'roomId': '5'});
      expect(api.bookingGroups.keys, ['2', '4']);
      api.finishBookingGroup('2');
      expect(api.bookingGroups.keys, ['4']);
      await api.clearSession();
      expect(api.bookingCart, isEmpty);
      expect(api.pendingBookings, isEmpty);
    },
  );
  testWidgets('household voucher entry only shows an unavailable dialog', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: HostVouchersEntry())));
    await tapText(tester, 'Mã ưu đãi của hộ');
    expect(find.text('Chức năng chưa khả dụng'), findsOneWidget);
    await tapText(tester, 'Đóng');
    expect(find.text('Mã ưu đãi của hộ'), findsOneWidget);
  });

  testWidgets(
    'checkout retries the same request after network failure and after leaving the screen',
    (tester) async {
      largeScreen(tester);
      final bodies = <Json>[];
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/bookings/quote')) {
          expect(object(jsonDecode(r.body)).containsKey('voucherCode'), isFalse);
          return ok({'quote': {...quote, 'voucherEligible': true}});
        }
        if (r.method == 'POST' && r.url.path.endsWith('/bookings')) {
          bodies.add(object(jsonDecode(r.body)));
          if (bodies.length == 1) {
            throw http.ClientException('network interrupted');
          }
          return ok(detail());
        }
        return ok(detail());
      });
      addTearDown(api.dispose);
      api.addBookingItem('2', 'Phòng kiểm thử', line);
      await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
      await tester.pumpAndSettle();
      await tapText(tester, 'Cập nhật giá');
      await tapText(tester, 'Xem lại và xác nhận');
      await tapText(tester, 'Mã giảm giá (không bắt buộc)');
      await tapText(tester, 'Áp dụng');
      expect(find.text('Nhập mã ưu đãi hợp lệ'), findsNothing);
      await tapText(tester, 'Điểm hẹn và điều kiện');
      expect(find.textContaining('Bữa sáng'), findsOneWidget);
      await tapText(
        tester,
        'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.',
      );
      await tapText(tester, 'Gửi yêu cầu giữ chỗ');
      expect(bodies.length, 1);
      expect(bodies.single.containsKey('voucherCode'), isFalse);
      expect(api.pendingBookings['2'], isNotNull);
      expect(
        () => api.addBookingItem('2', 'Phòng', line),
        throwsA(isA<ApiFailure>()),
      );
      await tester.pumpWidget(const SizedBox());
      await tester.pumpAndSettle();
      await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
      await tester.pumpAndSettle();
      await tapText(tester, 'Thử lại giữ chỗ');
      expect(bodies.length, 2);
      expect(bodies[1], bodies[0]);
      expect(api.bookingCart, isEmpty);
      expect(api.pendingBookings, isEmpty);
      expect(find.text('Đã xác nhận'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'open cart detects a filled slot without holding and still lets the other household book',
    (tester) async {
      largeScreen(tester);
      final holds = <Json>[];
      int? remaining;
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/bookings/quote')) {
          final input = object(jsonDecode(r.body));
          if (input['householdId'] == '2' && remaining != null) {
            return http.Response(
              jsonEncode({
                'success': false,
                'error': {
                  'code': 'AVAILABILITY_CONFLICT',
                  'availability': {
                    'itemIndex': 0,
                    'remainingCapacity': remaining,
                  },
                },
              }),
              409,
            );
          }
          return ok({'quote': quote});
        }
        if (r.method == 'POST' && r.url.path.endsWith('/bookings')) {
          holds.add(object(jsonDecode(r.body)));
        }
        return ok(detail(status: 'PENDING'));
      });
      addTearDown(api.dispose);
      api.addBookingItem('2', 'Trải nghiệm hộ A', {
        'kind': 'SERVICE',
        'slotId': '3',
        'offerId': '1',
        'participants': 4,
        'units': 1,
        'addons': [],
      }, householdName: 'Hộ A');
      api.addBookingItem('4', 'Phòng hộ B', line, householdName: 'Hộ B');
      await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
      await tester.pumpAndSettle();
      expect(holds, isEmpty);
      await tapText(tester, 'Cập nhật giá');
      await tapText(tester, 'Xem lại và xác nhận');
      await tapText(
        tester,
        'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.',
      );
      remaining = 2;
      await tester.pump(const Duration(seconds: 25));
      await tester.pumpAndSettle();
      expect(find.text('Chỉ còn 2 chỗ cho hạng mục này.'), findsOneWidget);
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Gửi yêu cầu giữ chỗ'),
            )
            .onPressed,
        isNull,
      );
      remaining = 0;
      await tester.pump(const Duration(seconds: 25));
      await tester.pumpAndSettle();
      expect(find.text('Khung giờ đã hết chỗ.'), findsOneWidget);
      expect(holds, isEmpty);
      await tapText(tester, 'Tiếp tục đặt với Hộ B');
      await tapText(tester, 'Xem lại và xác nhận');
      await tapText(
        tester,
        'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.',
      );
      await tapText(tester, 'Gửi yêu cầu giữ chỗ');
      expect(holds.single['householdId'], '4');
      expect(holds.single['items'], [line]);
      expect(api.bookingGroups.keys, ['2']);
      expect(find.text('Mã đơn BK-TEST'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'price change remains visible until the customer confirms the new quote',
    (tester) async {
      largeScreen(tester);
      var total = 400000;
      var holds = 0;
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/bookings/quote')) {
          return ok({
            'quote': {...quote, 'totalVnd': total, 'token': 'quote-$total'},
          });
        }
        if (r.method == 'POST' && r.url.path.endsWith('/bookings')) holds++;
        return ok(detail());
      });
      addTearDown(api.dispose);
      api.addBookingItem('2', 'Phòng kiểm thử', line);
      await tester.pumpWidget(MaterialApp(home: BookingCheckoutPage(api: api)));
      await tester.pumpAndSettle();
      await tapText(tester, 'Xem lại và xác nhận');
      await tapText(
        tester,
        'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.',
      );
      total = 470000;
      final signedInEpoch = api.epoch;
      final signedInUser = api.user!['id'];
      await tester.pump(const Duration(seconds: 25));
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Giá cũ 400.000đ · Giá mới 470.000đ'),
        findsOneWidget,
      );
      await tapText(tester, 'Cập nhật giá');
      await tapText(tester, 'Cập nhật giá');
      expect(api.signedIn, isTrue);
      expect(api.epoch, signedInEpoch);
      expect(api.user!['id'], signedInUser);
      final contact = find.byKey(const ValueKey('checkout-contact'));
      await tester.ensureVisible(contact);
      await tester.tap(contact);
      await tester.pumpAndSettle();
      final contactFields = tester.widgetList<TextFormField>(
        find.byType(TextFormField),
      );
      expect(
        contactFields.map((field) => field.controller?.text),
        containsAll(['Khách kiểm thử', '0901234567']),
      );
      expect(
        find.textContaining('Giá cũ 400.000đ · Giá mới 470.000đ'),
        findsOneWidget,
      );
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Gửi yêu cầu giữ chỗ'),
            )
            .onPressed,
        isNull,
      );
      await tapText(
        tester,
        'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.',
      );
      expect(
        find.textContaining('Giá cũ 400.000đ · Giá mới 470.000đ'),
        findsNothing,
      );
      expect(
        tester
            .widget<FilledButton>(
              find.widgetWithText(FilledButton, 'Gửi yêu cầu giữ chỗ'),
            )
            .onPressed,
        isNotNull,
      );
      expect(holds, 0);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'booking detail hides private data immediately after account changes',
    (tester) async {
      final api = await apiWith((_) async => ok(detail()));
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: BookingDetailPage(api: api, id: '7'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Mã đơn BK-TEST'), findsOneWidget);
      await api.clearSession();
      await tester.pumpAndSettle();
      expect(find.text('Mã đơn BK-TEST'), findsNothing);
      expect(find.textContaining('Phiên đã thay đổi'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'host records a refund agreement without cash method or receipt purpose',
    (tester) async {
      largeScreen(tester);
      Json? posted;
      final api = await apiWith((r) async {
        if (r.method == 'POST') {
          posted = object(jsonDecode(r.body));
          return ok(detail());
        }
        return ok(detail());
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: BookingDetailPage(api: api, id: '7', host: true),
        ),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Lịch sử và chứng từ');
      await tapText(tester, 'Thỏa thuận hoàn');
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Số tiền (VND) *'),
        '100000',
      );
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Lý do *'),
        'Hoàn theo thỏa thuận với khách',
      );
      await tapText(tester, 'Ghi nhận');
      expect(posted?['type'], 'REFUND_AGREEMENT');
      expect(posted?.containsKey('paymentMethod'), false);
      expect(posted?.containsKey('receiptPurpose'), false);
      expect(posted?['amountVnd'], 100000);
      expect((posted?['idempotencyKey'] as String).length, 48);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'completed customer visit can submit one review through the shared API',
    (tester) async {
      largeScreen(tester);
      Json? posted;
      final api = await apiWith((r) async {
        if (r.method == 'POST') {
          posted = object(jsonDecode(r.body));
          return ok({
            'review': {'rating': 5, 'comment': 'Trải nghiệm rất tốt'},
          });
        }
        return ok(detail(status: 'COMPLETED', review: posted));
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: BookingDetailPage(api: api, id: '7'),
        ),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Viết đánh giá');
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Cảm nhận của bạn *'),
        'Trải nghiệm rất tốt',
      );
      await tapText(tester, 'Gửi đánh giá');
      expect(posted, {'rating': 5, 'comment': 'Trải nghiệm rất tốt'});
      expect(find.text('Viết đánh giá'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'household submits a review reply and sees its pending moderation state',
    (tester) async {
      largeScreen(tester);
      Json? posted;
      Json current = {
        'id': '4',
        'rating': 5,
        'comment': 'Khách rất hài lòng',
        'moderationStatus': 'APPROVED',
        'token': 'c' * 64,
        'reply': null,
      };
      final api = await apiWith((request) async {
        if (request.method == 'PUT') {
          expect(request.url.path, '/api/v1/households/me/reviews/4/reply');
          posted = object(jsonDecode(request.body));
          current = {
            ...current,
            'reply': {'comment': posted!['comment'], 'status': 'PENDING'},
          };
          return ok({'review': current});
        }
        expect(request.url.path, '/api/v1/households/me/reviews');
        return ok({
          'items': [current],
          'total': 1,
        });
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: HouseholdReviewsPage(api: api)),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Trả lời đánh giá');
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Nội dung trả lời *'),
        'Cảm ơn quý khách!',
      );
      await tapText(tester, 'Gửi xét duyệt');
      expect(posted, {
        'expectedToken': 'c' * 64,
        'comment': 'Cảm ơn quý khách!',
      });
      expect(find.text('Hộ trả lời: Cảm ơn quý khách!'), findsOneWidget);
      expect(find.text('Chờ xét duyệt'), findsWidgets);
      expect(tester.takeException(), isNull);
      await api.clearSession();
      await tester.pumpAndSettle();
      expect(find.text('Hộ trả lời: Cảm ơn quý khách!'), findsNothing);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets(
    'public reviews display fractional average and approved household replies',
    (tester) async {
      final api = await apiWith(
        (_) async => ok({
          'averageRating': 4.5,
          'total': 2,
          'items': [
            {
              'id': '4',
              'rating': 5,
              'comment': 'Hài lòng',
              'createdAt': '2035-12-02T05:00:00Z',
              'reply': {
                'comment': 'Hẹn gặp lại!',
                'createdAt': '2035-12-03T05:00:00Z',
              },
            },
          ],
        }),
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: PublicReviewsPanel(api: api, householdId: '2'),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('4.5/5 · 2 đánh giá của hộ'), findsOneWidget);
      expect(find.textContaining('Hộ trả lời: Hẹn gặp lại!'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets('refund adjustments accept signed integer input', (tester) async {
    Json? posted;
    final api = await apiWith((_) async => ok({}));
    addTearDown(api.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: DataForm(
          api: api,
          title: 'Điều chỉnh',
          action: 'Lưu',
          fields: const [
            FieldSpec(
              'amountVnd',
              'Số tiền',
              kind: InputKind.integer,
              required: true,
              min: -999999999999999,
            ),
          ],
          save: (input) async {
            posted = input;
            return {};
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField), '-40000');
    await tapText(tester, 'Lưu');
    expect(posted?['amountVnd'], -40000);
  });
  test(
    'customer terminal booking label takes priority over stale fulfillment',
    () {
      expect(
        bookingStatusLabel({
          'status': 'EXPIRED',
          'fulfillmentStage': 'CANCELLED',
        }),
        'Hết hạn giữ chỗ',
      );
      expect(
        bookingStatusLabel({
          'status': 'REJECTED',
          'fulfillmentStage': 'READY_FOR_ARRIVAL',
        }),
        'Hộ từ chối',
      );
      expect(
        bookingStatusLabel({
          'status': 'CANCELLED',
          'fulfillmentStage': 'IN_SERVICE',
        }),
        'Đã hủy',
      );
    },
  );
}
