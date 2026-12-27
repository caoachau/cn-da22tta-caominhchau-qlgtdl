import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/app.dart';
import 'package:tourism_ui/src/live/common.dart';

import 'live_screens_test.dart' show Vault, credentials, empty, ok;

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  for (final role in ['CUSTOMER', 'HOUSEHOLD']) {
    for (final width in [360.0, 1024.0]) {
      testWidgets('$role keeps navigation on forms at width $width', (
        tester,
      ) async {
        tester.view.physicalSize = Size(width, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        addTearDown(tester.view.resetViewInsets);
        final api = TourismApi(
          vault: Vault(),
          client: MockClient((request) async {
            if (request.url.path.endsWith('/auth/login')) {
              return ok(credentials(role));
            }
            return ok(empty());
          }),
        );
        addTearDown(api.dispose);
        await api.authenticate({
          'email': 'person@example.invalid',
          'password': 'test-only-password',
        });
        await tester.pumpWidget(ConnectedTourismApp(api: api));
        await tester.pumpAndSettle();
        if (role == 'CUSTOMER') {
          await tester.tap(find.text('Cá nhân').last);
          await tester.pumpAndSettle();
          await tester.tap(find.byTooltip('Mở giỏ đặt chỗ'));
          await tester.pumpAndSettle();
          expect(find.text('Giỏ đặt chỗ'), findsOneWidget);
          await tester.tap(find.text('Đã lưu').last);
          await tester.pumpAndSettle();
          expect(find.textContaining('Chạm vào trái tim'), findsOneWidget);
        } else {
          await tester.tap(find.text('Dịch vụ').last);
          await tester.pumpAndSettle();
          expect(find.text('Nội dung hộ cung cấp'), findsOneWidget);
        }
        final navigator = tester.state<NavigatorState>(
          find.byType(Navigator).last,
        );
        final saving = Completer<Json>();
        unawaited(
          navigator.push<void>(
            MaterialPageRoute<void>(
              builder: (_) => DataForm(
                api: api,
                title: 'Biểu mẫu đang nhập',
                fields: const [FieldSpec('name', 'Tên')],
                save: (_) => saving.future,
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final header = find.byTooltip(
          role == 'HOUSEHOLD' ? 'Tin nhắn' : 'Mở giỏ đặt chỗ',
        );
        final footer = find
            .text(role == 'HOUSEHOLD' ? 'Dịch vụ' : 'Đã lưu')
            .last;
        expect(header, findsOneWidget);
        expect(footer, findsOneWidget);
        expect(tester.getTopLeft(header).dy, lessThan(60));
        expect(tester.getBottomLeft(footer).dy, greaterThan(750));

        await tester.enterText(
          find.byKey(const ValueKey('field-name')),
          'Thông tin vẫn được giữ',
        );
        tester.view.viewInsets = const FakeViewPadding(bottom: 280);
        await tester.pumpAndSettle();
        expect(tester.getBottomLeft(footer).dy, lessThanOrEqualTo(844 - 280));
        expect(
          tester.getRect(footer).overlaps(tester.getRect(header)),
          isFalse,
        );
        expect(tester.takeException(), isNull);
        tester.view.resetViewInsets();
        await tester.pumpAndSettle();
        await tester.tap(find.widgetWithText(FilledButton, 'Lưu nháp'));
        await tester.pump();
        await tester.tap(footer);
        await tester.pump();
        expect(find.text('Biểu mẫu đang nhập'), findsOneWidget);
        expect(
          find.text('Vui lòng chờ thao tác hiện tại hoàn tất.'),
          findsOneWidget,
        );
        expect(
          tester
              .widget<TextFormField>(find.byKey(const ValueKey('field-name')))
              .controller!
              .text,
          'Thông tin vẫn được giữ',
        );
        saving.complete({});
        await tester.pumpAndSettle();
        await tester.tap(footer);
        await tester.pumpAndSettle();
        expect(find.text('Biểu mẫu đang nhập'), findsNothing);
        expect(
          role == 'HOUSEHOLD'
              ? find.text('Nội dung hộ cung cấp')
              : find.textContaining('Chạm vào trái tim'),
          findsOneWidget,
        );
        expect(header, findsOneWidget);
        expect(footer, findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox.shrink());
      });
    }
  }
}
