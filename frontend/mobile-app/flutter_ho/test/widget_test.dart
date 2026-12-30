import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_ho/main.dart';
import 'package:tourism_ui/tourism_ui.dart';

class GuestApi extends TourismApi {
  GuestApi() : super(liveUpdates: false);

  int signInRequests = 0;

  @override
  Future<void> authenticate(Json input, {bool register = false}) async {
    signInRequests++;
    throw const ApiFailure('ACCOUNT_BLOCKED');
  }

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
  testWidgets('A blocked household stays on sign-in and can edit its inputs', (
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
    final email = find.byKey(const ValueKey('field-email'));
    final submit = find.widgetWithText(FilledButton, 'Đăng nhập');
    await tester.enterText(email, 'blocked');
    await tester.enterText(
      find.byKey(const ValueKey('field-password')),
      'Isolated password',
    );
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(api.signInRequests, 0);
    expect(find.text('Email chưa hợp lệ.'), findsOneWidget);

    await tester.enterText(email, 'blocked@example.invalid');
    await tester.ensureVisible(submit);
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(api.signInRequests, 1);
    expect(find.textContaining('Tài khoản đã bị khóa'), findsOneWidget);
    expect(find.text('blocked@example.invalid'), findsOneWidget);
    expect(find.text('Đăng nhập hộ dân'), findsOneWidget);
    expect(find.text('Đơn khách'), findsNothing);
    expect(api.signedIn, isFalse);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Household app requires real sign-in before opening management', (
    tester,
  ) async {
    final api = GuestApi();
    addTearDown(api.dispose);
    await tester.pumpWidget(MyApp(api: api));
    await tester.pumpAndSettle();
    expect(find.text('Đăng nhập hộ dân'), findsOneWidget);
    expect(find.text('Đăng nhập'), findsOneWidget);
    expect(find.text('Hộ gia đình Nhà của Pao'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
