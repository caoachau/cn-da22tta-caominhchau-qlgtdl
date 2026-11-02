import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/app.dart';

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
    'welcome, saved references and protected requests remain usable on a narrow phone',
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
      expect(find.text('Khám phá\nViệt Nam thật khác'), findsOneWidget);
      await tester.tap(find.text('Khám phá ngay'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đã lưu'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Chưa có mục đã lưu'), findsOneWidget);
      for (final name in ['Yêu cầu', 'Chuyến đi']) {
        await tester.tap(find.text(name));
        await tester.pumpAndSettle();
        expect(find.widgetWithText(TextFormField, 'Email *'), findsOneWidget);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'detail requires authentication before selecting a real booking',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final requests = <String>[];
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((r) async {
          requests.add('${r.method} ${r.url.path}');
          if (r.url.path.endsWith('/images')) return ok({'images': []});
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
      await tester.tap(find.text('Chọn lịch'));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextFormField, 'Email *'), findsOneWidget);
      expect(find.text('Thêm phòng vào giỏ'), findsNothing);
      expect(requests.first, 'GET /api/v1/public/rooms/31');
      expect(
        requests.skip(1),
        everyElement(
          anyOf(
            'GET /api/v1/public/rooms/31/images',
            'GET /api/v1/public/information/ROOM/31',
          ),
        ),
      );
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
