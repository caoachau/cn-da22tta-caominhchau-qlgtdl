import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:flutter_khach/main.dart';
import 'package:tourism_ui/tourism_ui.dart';

class GuestApi extends TourismApi {
  GuestApi() : super(liveUpdates: false);

  @override
  Future<void> restore() async {
    restoring = false;
    notifyListeners();
  }

  @override
  Future<Json> request(
    String method,
    String path, {
    Json? body,
    Map<String, dynamic>? query,
    bool authenticated = true,
    Uint8List? bytes,
    bool binary = false,
    Future<void>? abort,
  }) async => {'items': [], 'total': 0, 'page': 1, 'pageSize': 20};
}

void main() {
  testWidgets('Customer signup rejects invalid contact details locally', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(430, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = GuestApi();
    addTearDown(api.dispose);
    await tester.pumpWidget(MyApp(api: api));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cá nhân').last);
    await tester.pumpAndSettle();
    final signIn = find.text('Đăng nhập').first;
    await tester.ensureVisible(signIn);
    await tester.tap(signIn);
    await tester.pumpAndSettle();
    final register = find.widgetWithText(TextButton, 'Tạo tài khoản').last;
    await tester.ensureVisible(register);
    await tester.tap(register);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('field-displayName')),
      'Khách kiểm thử',
    );
    await tester.enterText(
      find.byKey(const ValueKey('field-email')),
      'missing-domain',
    );
    await tester.enterText(
      find.byKey(const ValueKey('field-password')),
      'short',
    );
    await tester.enterText(find.byKey(const ValueKey('field-phone')), 'abc');
    final submit = find.widgetWithText(FilledButton, 'Tạo tài khoản');
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(find.text('Email chưa hợp lệ.'), findsOneWidget);
    expect(find.text('Mật khẩu cần ít nhất 15 ký tự.'), findsOneWidget);
    expect(find.text('Số điện thoại chưa hợp lệ.'), findsOneWidget);
    expect(api.signedIn, isFalse);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'Customer app opens the live public catalog without requiring login',
    (tester) async {
      final api = GuestApi();
      addTearDown(api.dispose);
      await tester.pumpWidget(MyApp(api: api));
      await tester.pumpAndSettle();
      expect(find.text('Khám phá'), findsOneWidget);
      expect(find.text('Đã lưu'), findsOneWidget);
      expect(find.text('Tin nhắn'), findsOneWidget);
      expect(find.text('Một chuyến đi,\nngàn thương mến.'), findsOneWidget);
      final scroll = tester
          .state<ScrollableState>(find.byType(Scrollable).first)
          .position;
      for (
        var step = 0;
        step < 8 &&
            find
                .textContaining('Chưa có nội dung công khai phù hợp')
                .evaluate()
                .isEmpty;
        step++
      ) {
        scroll.jumpTo((scroll.pixels + 200).clamp(0, scroll.maxScrollExtent));
        await tester.pumpAndSettle();
      }
      expect(
        find.textContaining('Chưa có nội dung công khai phù hợp'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );
}
