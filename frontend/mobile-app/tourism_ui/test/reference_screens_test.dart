import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/app.dart';
import 'package:tourism_ui/src/live/nep_brand.dart';

import 'live_screens_test.dart' show Vault, ok, empty;

const room = <String, dynamic>{
  'id': '31',
  'title': 'Phòng hướng vườn',
  'householdName': 'Hộ An Bình',
  'householdId': '1',
  'body': 'Phòng nghỉ trong khu vườn của hộ dân, cung cấp lưu trú theo đêm.',
  'nightlyPriceVnd': 400000,
  'maxGuests': 4,
  'checkInTime': '14:00',
  'checkOutTime': '12:00',
  'details': {
    'amenities': ['Wi-Fi'],
    'houseRules': [],
  },
  'place': {
    'title': 'Vườn An Bình',
    'details': {'locality': 'Vĩnh Long', 'contactPhone': '0901234567'},
  },
};
void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));
  testWidgets(
    'the five customer tabs and sign-in prompts work on a narrow phone',
    (tester) async {
      tester.view.physicalSize = const Size(360, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((_) async => ok(empty())),
      );
      addTearDown(api.dispose);
      await api.restore();
      await tester.pumpWidget(ConnectedTourismApp(api: api));
      await tester.pumpAndSettle();
      expect(find.text('Một chuyến đi,\nngàn thương mến.'), findsOneWidget);
      expect(find.byTooltip('Mở giỏ đặt chỗ'), findsOneWidget);
      await tester.tap(find.text('Đã lưu'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Chạm vào trái tim'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      for (final name in ['Tin nhắn', 'Chuyến đi']) {
        await tester.tap(find.text(name));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Đăng nhập'));
        await tester.pumpAndSettle();
        expect(find.widgetWithText(TextFormField, 'Email *'), findsOneWidget);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('welcome shortcuts open the correct public filters', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final requests = <String>[];
    final api = TourismApi(
      vault: Vault(),
      client: MockClient((request) async {
        requests.add(request.url.path);
        return ok(empty());
      }),
    );
    addTearDown(api.dispose);
    await api.restore();
    const shortcuts = {
      'Lưu trú': 'rooms',
      'Trải nghiệm': 'services',
      'Đặc sản': 'products',
    };
    await tester.pumpWidget(ConnectedTourismApp(api: api));
    await tester.pumpAndSettle();
    for (final entry in shortcuts.entries) {
      await tester.ensureVisible(find.text(entry.key).first);
      await tester.tap(find.text(entry.key).first);
      await tester.pumpAndSettle();
      expect(
        requests.any((path) => path.endsWith('/public/${entry.value}')),
        isTrue,
      );
      requests.clear();
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
    }
    expect(tester.takeException(), isNull);
  });
  testWidgets('navigation stays usable on a small phone with larger text', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 680);
    tester.binding.platformDispatcher.textScaleFactorTestValue = 1.6;
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(
      tester.binding.platformDispatcher.clearTextScaleFactorTestValue,
    );
    final api = TourismApi(
      vault: Vault(),
      client: MockClient((_) async => ok(empty())),
    );
    addTearDown(api.dispose);
    await api.restore();
    await tester.pumpWidget(ConnectedTourismApp(api: api));
    await tester.pumpAndSettle();
    expect(find.text('Khám phá').hitTestable(), findsOneWidget);
    await tester.tap(find.text('Cá nhân'));
    await tester.pumpAndSettle();
    expect(find.text('Chào bạn trở lại'), findsOneWidget);
    expect(find.text('Cá nhân'), findsNothing);
    expect(find.byType(NepBrand), findsOneWidget);
    expect(find.byType(AppBar), findsNothing);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.text('Cá nhân').hitTestable(), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets(
    'customer expands on iPad and keeps the selected tab on rotation',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(768, 1024);
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((_) async => ok(empty())),
      );
      addTearDown(api.dispose);
      await api.restore();
      await tester.pumpWidget(ConnectedTourismApp(api: api));
      await tester.pumpAndSettle();
      final home = find.byType(PublicCatalog);
      expect(tester.getSize(home).width, 768);
      await tester.tap(find.text('Đã lưu'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Lưu trú'));
      await tester.pumpAndSettle();
      tester.view.physicalSize = const Size(1180, 820);
      await tester.pumpAndSettle();
      expect(
        find.text('Bạn chưa lưu nội dung thuộc nhóm này.').hitTestable(),
        findsNothing,
      );
      expect(
        find.widgetWithText(ChoiceChip, 'Lưu trú').evaluate().single.widget,
        isA<ChoiceChip>().having((chip) => chip.selected, 'selected', true),
      );
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(tester.getSize(home).width, 1180);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'visitor keeps a room selection through sign-in and adds without a hold',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final requests = <String>[];
      final quotes = <Json>[];
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((r) async {
          requests.add('${r.method} ${r.url.path}');
          if (r.url.path.endsWith('/images')) return ok({'images': []});
          if (r.url.path.endsWith('/availability')) {
            expect(r.headers['Authorization'], isNull);
            return ok({'available': true});
          }
          if (r.url.path.endsWith('/auth/login')) {
            return ok({
              'user': {
                'id': '2',
                'role': 'CUSTOMER',
                'displayName': 'Khách thử',
              },
              'accessToken': 'access',
              'refreshToken': 'refresh',
            });
          }
          if (r.url.path.endsWith('/bookings/quote')) {
            quotes.add(object(jsonDecode(r.body)));
            return ok({
              'quote': {
                'token': 'quote',
                'totalVnd': 400000,
                'items': [],
                'canHold': true,
              },
            });
          }
          return ok({'room': room});
        }),
      );
      addTearDown(api.dispose);
      await api.restore();
      await tester.pumpWidget(
        MaterialApp(
          theme: referenceTheme(),
          home: PublicDetail(api: api, kind: PublicKind.room, id: '31'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đặt ngay'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Phòng còn trống'), findsOneWidget);
      expect(find.widgetWithText(TextFormField, 'Email *'), findsNothing);
      await tester.tap(find.byTooltip('Tăng số khách ở phòng'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Thêm vào giỏ'));
      await tester.pumpAndSettle();
      expect(find.text('Đăng nhập để thêm vào giỏ'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.textContaining('Phòng còn trống'), findsOneWidget);
      expect(api.bookingCart, isEmpty);
      await tester.tap(find.text('Thêm vào giỏ'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đăng nhập'));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextFormField, 'Email *'), findsOneWidget);
      await tester.enterText(
        find.byKey(const ValueKey('field-email')),
        'guest@example.invalid',
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-password')),
        'isolated test password',
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
      await tester.pumpAndSettle();
      expect(find.text('Giỏ đặt chỗ'), findsOneWidget);
      expect(quotes, isNotEmpty);
      expect(records(quotes.first['items']).single['participants'], 2);
      expect(records(quotes.first['items']).single['roomId'], '31');
      expect(api.bookingCart, hasLength(1));
      expect(requests.first, 'GET /api/v1/public/rooms/31');
      expect(requests, contains('GET /api/v1/public/rooms/31/availability'));
      expect(requests, isNot(contains('POST /api/v1/bookings')));
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'checkout never sends payment or booking and rejects gateway and vouchers',
    (tester) async {
      tester.view.physicalSize = const Size(390, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final requests = <String>[];
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((r) async {
          requests.add(r.method);
          return ok(empty());
        }),
      );
      addTearDown(api.dispose);
      await api.restore();
      await tester.pumpWidget(
        MaterialApp(
          theme: referenceTheme(),
          home: ReferenceCheckout(
            api: api,
            kind: PublicKind.room,
            data: room,
            start: DateTime(2026, 11, 10),
            end: DateTime(2026, 11, 12),
            guests: 2,
          ),
        ),
      );
      await tester.pumpAndSettle();
      final gateway = find.text('Ví điện tử (MoMo, ZaloPay)');
      await tester.ensureVisible(gateway);
      await tester.tap(gateway);
      await tester.pumpAndSettle();
      expect(find.textContaining('nằm ngoài MVP'), findsOneWidget);
      await tester.tap(find.text('Đã hiểu'));
      await tester.pumpAndSettle();
      final voucher = find.text('Áp dụng');
      await tester.ensureVisible(voucher);
      await tester.tap(voucher);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('không có mã nào được áp dụng'),
        findsOneWidget,
      );
      await tester.tap(find.text('Đã hiểu'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Thanh toán'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Màn xem thử này không tạo giao dịch'),
        findsOneWidget,
      );
      expect(requests, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );
}
