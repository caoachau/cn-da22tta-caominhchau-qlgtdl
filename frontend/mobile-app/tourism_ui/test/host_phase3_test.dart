import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/app.dart';
import 'package:tourism_ui/src/live/host_business.dart';
import 'package:tourism_ui/src/live/bookings.dart';

import 'calendar_test.dart' show apiWith, ok;
import 'host_phase1_test.dart' show app, phone;

const outbound = {
  'source': 'PLATFORM_VERIFIED',
  'asOf': '2026-12-27T02:00:00.000Z',
  'pendingServiceVnd': '2000',
  'payoutDueVnd': '0',
  'disputedVnd': '0',
  'payoutSentVnd': '388000',
};

Future<void> tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'Actual receipts and outstanding balances load independently of the period',
    (t) async {
      phone(t, 320, height: 2400);
      var platformReads = 0;
      final reports = <Uri>[];
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/outbound')) {
          platformReads++;
          return ok({...outbound, 'payoutDueVnd': '280000'});
        }
        if (r.url.path.endsWith('/receivables')) return ok({'total':2,'balanceDueVnd':350000});
        reports.add(r.url);
        if (reports.length == 1) throw http.ClientException('offline');
        return ok({
          'direct': {'receivedVnd': 1350000, 'refundedVnd': 100000},
          'platform': {'source': 'PLATFORM_VERIFIED', 'payoutReceivedVnd': 388000},
        });
      });
      addTearDown(api.dispose);
      await t.pumpWidget(
        app(Scaffold(body: HostMoneyPage(api: api)), scale: 1.35),
      );
      await t.pumpAndSettle();
      expect(find.text('Tổng tiền đã nhận'), findsNothing);
      expect(find.text('280.000đ'), findsOneWidget);
      expect(find.text('2 đơn · 350.000đ'), findsOneWidget);
      await tap(t, find.text('Tháng này'));
      expect(reports.length, 2);
      expect(reports.last.queryParameters['mode'], 'COMBINED');
      expect(platformReads, 1);
      expect(find.text('1.738.000đ'), findsOneWidget);
      expect(t.takeException(), isNull);
    },
  );

  testWidgets(
    'Outstanding completed orders remain accessible without household expense actions',
    (t) async {
      phone(t, 390, height: 1700);
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/receivables')) {
          return ok({
            'total':1,'balanceDueVnd':50000,
            'items':[{'bookingId':'15','bookingCode':'DC-000015','customerName':'Minh Anh',
              'title':'Bữa trưa','startsAt':'2026-12-27T05:00:00Z','status':'COMPLETED','balanceDueVnd':50000}],
          });
        }
        return ok(
          r.url.path.endsWith('/outbound')
              ? {...outbound, 'source': 'DEMO'}
              : {'direct':{},'platform':{'source':'DEMO'}},
        );
      });
      addTearDown(api.dispose);
      await t.pumpWidget(app(Scaffold(body: HostMoneyPage(api: api))));
      await t.pumpAndSettle();
      expect(find.text('Có thể nhận · Mô phỏng'), findsOneWidget);
      expect(find.text('Ghi khoản chi'), findsNothing);
      await tap(t, find.text('Khách chưa trả đủ'));
      expect(find.text('Minh Anh'), findsOneWidget);
      expect(find.text('Còn thiếu 50.000đ'), findsOneWidget);
      expect(find.text('Ghi khoản đã thu'), findsOneWidget);
      final refresh = t.widget<RefreshIndicator>(find.byType(RefreshIndicator));
      await refresh.onRefresh();
      await t.pumpAndSettle();
      expect(t.takeException(), isNull);
      expect(find.text('Còn thiếu 50.000đ'), findsOneWidget);
    },
  );

  testWidgets('Refund promises and corrections have no cash-out sign', (
    t,
  ) async {
    phone(t, 390, height: 1700);
    final api = await apiWith(
      (r) async => ok({
        'items': [
          {
            'id': '1',
            'bookingId': '15',
            'type': 'REFUND_AGREEMENT',
            'amountVnd': 100000,
            'occurredAt': '2026-12-27T01:00:00Z',
          },
          {
            'id': '2',
            'bookingId': '16',
            'type': 'REFUND',
            'amountVnd': 65000,
            'occurredAt': '2026-12-27T02:00:00Z',
          },
          {
            'id': '3',
            'bookingId': '17',
            'type': 'REFUND',
            'amountVnd': 25000,
            'occurredAt': '2026-12-27T03:00:00Z',
          },
          {
            'id': '4',
            'bookingId': '17',
            'type': 'REFUND',
            'amountVnd': 25000,
            'reversesEntryId': '3',
            'occurredAt': '2026-12-27T03:05:00Z',
          },
        ],
        'total': 4,
      }),
    );
    addTearDown(api.dispose);
    await t.pumpWidget(app(BookingLedgerPage(api: api)));
    await t.pumpAndSettle();
    expect(find.text('Hẹn hoàn tiền'), findsOneWidget);
    expect(find.text('100.000đ'), findsOneWidget);
    expect(find.text('−65.000đ'), findsOneWidget);
    expect(find.text('−25.000đ'), findsNothing);
    expect(find.text('Sửa khoản ghi nhầm'), findsOneWidget);
  });

  testWidgets('The More tab and profile checklist use recorded review status', (
    t,
  ) async {
    phone(t, 390, height: 1800);
    final api = await apiWith((r) async {
      if (r.url.path.endsWith('/households/me')) {
        return ok({
          'household': {'id': '1', 'approvalStatus': 'PENDING'},
          'profile': {'title': 'Nhà vườn', 'status': 'PENDING'},
        });
      }
      if (r.url.path.endsWith('/calendar/slots')) {
        for (final field in ['from', 'to']) {
          final time = DateTime.parse(r.url.queryParameters[field]!);
          expect(time.millisecond, 0);
          expect(time.microsecond, 0);
        }
      }
      return ok({'items': [], 'total': 0, 'events': []});
    });
    addTearDown(api.dispose);
    await t.pumpWidget(MaterialApp(home: LiveShell(api: api)));
    await t.pumpAndSettle();
    await tap(t, find.text('Thêm').last);
    expect(find.text('Nhà mình'), findsOneWidget);
    await tap(t, find.text('Bắt đầu đón khách'));
    expect(find.text('Đang chờ duyệt'), findsOneWidget);
    expect(find.text('Đã hoàn thành 0/5 bước'), findsOneWidget);
    expect(t.takeException(), isNull);
  });

  testWidgets(
    'Household notifications group review decisions and open the selected service',
    (t) async {
      phone(t, 390, height: 1400);
      final actions = <String>[];
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/notifications')) {
          return ok({
            'unreadCount': 1,
            'total': 2,
            'items': [
              {
                'id': '1',
                'title': 'Dịch vụ đã duyệt',
                'body': 'Xem kết quả',
                'createdAt': '2026-12-27T01:00:00Z',
                'type': 'REVIEW',
                'navigation': {'screen': 'serviceProfile', 'serviceId': '20'},
              },
              {
                'id': '2',
                'title': 'Tin mới',
                'body': 'Cập nhật ứng dụng',
                'readAt': '2026-12-27T01:00:00Z',
                'createdAt': '2026-12-27T01:00:00Z',
              },
            ],
          });
        }
        actions.add(r.url.path);
        return ok({});
      });
      addTearDown(api.dispose);
      await t.pumpWidget(app(BookingNotificationsPage(api: api)));
      await t.pumpAndSettle();
      expect(find.text('Cần chú ý'), findsOneWidget);
      expect(find.text('Thông báo khác'), findsOneWidget);
      await tap(t, find.text('Xem dịch vụ'));
      expect(actions, contains('/api/v1/notifications/1/read'));
      expect(actions, contains('/api/v1/households/me/services/20'));
      expect(t.takeException(), isNull);
    },
  );
}
