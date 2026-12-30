import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/requests.dart';
import 'package:tourism_ui/src/live/proposals.dart';

import 'bookings_test.dart' show apiWith, tapText;
import 'live_screens_test.dart' show ok;

final request = <String, dynamic>{
  'id': '8',
  'kind': 'PRIVATE_SCHEDULE',
  'status': 'OPEN',
  'householdId': '2',
  'message': 'Lịch riêng cho gia đình',
  'token': 'a' * 64,
  'preferences': {},
  'contact': {'name': 'Khách', 'phone': '0901234567'},
};
final item = <String, dynamic>{
  'snapshot': {'title': 'Phòng vườn'},
  'startsAt': '2035-12-01T07:00:00Z',
  'endsAt': '2035-12-02T05:00:00Z',
  'participants': 2,
  'quantity': 1,
  'pricingType': 'PER_NIGHT',
  'totalVnd': 400000,
  'addons': [],
};
final proposal = <String, dynamic>{
  'id': '9',
  'version': 2,
  'status': 'SENT',
  'token': 'b' * 64,
  'expiresAt': '2035-11-30T07:00:00Z',
  'totalVnd': 400000,
  'items': [item],
  'baseItems': [item],
  'previousTotalVnd': 400000,
  'differenceVnd': 0,
  'baseSetId': '6',
  'terms': {'proposalTerms': 'Bao gồm bữa sáng, giữ nguyên số người.'},
};

void main() {
  testWidgets('private schedule uses a calendar without a text entry mode', (
    tester,
  ) async {
    final api = await apiWith((_) async => ok({}));
    addTearDown(api.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => TextButton(
              onPressed: () =>
                  sendCustomerQuestion(context, api, householdId: '2'),
              child: const Text('Mở hỏi lịch'),
            ),
          ),
        ),
      ),
    );
    await tapText(tester, 'Mở hỏi lịch');
    final field = find.byKey(const ValueKey('field-preferences.preferredFrom'));
    await tester.ensureVisible(field);
    expect(
      tester
          .widget<EditableText>(
            find.descendant(of: field, matching: find.byType(EditableText)),
          )
          .readOnly,
      isTrue,
    );
    await tester.tap(field);
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<DatePickerDialog>(find.byType(DatePickerDialog))
          .initialEntryMode,
      DatePickerEntryMode.calendarOnly,
    );
  });

  testWidgets(
    'the complaint subject from a place cannot be edited and is sent as given',
    (tester) async {
      Json? sent;
      final api = await apiWith((r) async {
        if (r.method == 'POST') sent = object(jsonDecode(r.body));
        return ok({
          'complaint': {
            'id': '8',
            'subject': 'Thông tin: Diem 1',
            'status': 'OPEN',
          },
        });
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => sendCustomerComplaint(
                  context,
                  api,
                  householdId: '2',
                  subject: 'Thông tin: Diem 1',
                  lockSubject: true,
                ),
                child: const Text('Mở phản ánh'),
              ),
            ),
          ),
        ),
      );
      await tapText(tester, 'Mở phản ánh');
      final subject = find.byKey(const ValueKey('field-subject'));
      expect(
        tester
            .widget<EditableText>(
              find.descendant(of: subject, matching: find.byType(EditableText)),
            )
            .readOnly,
        isTrue,
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-description')),
        'Cần cập nhật lại địa chỉ',
      );
      await tapText(tester, 'Gửi quản trị viên');
      expect(sent?['subject'], 'Thông tin: Diem 1');
    },
  );

  testWidgets(
    'private slot choices disappear after the household session changes',
    (tester) async {
      final api = await apiWith(
        (r) async => ok({
          'items': [
            {
              'id': '31',
              'startsAt': '2035-12-01T07:00:00Z',
              'endsAt': '2035-12-01T08:00:00Z',
              'readinessStatus': 'CONFIRMED',
              'visibility': 'PRIVATE',
              'salesStatus': 'CLOSED',
              'offers': [],
            },
          ],
          'total': 1,
        }),
        role: 'HOUSEHOLD',
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: ProposalSlotPicker(
            api: api,
            service: {'id': '1', 'offers': []},
            initialDate: '2035-12-01',
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Lịch phát sinh'), findsOneWidget);
      await api.logout();
      await tester.pumpAndSettle();
      expect(find.text('Lịch phát sinh'), findsNothing);
      expect(find.textContaining('Phiên đã thay đổi'), findsOneWidget);
    },
  );
  testWidgets(
    'host propose action opens the builder without withdrawing the request',
    (tester) async {
      final posts = <String>[];
      final api = await apiWith((r) async {
        if (r.method == 'POST') posts.add(r.url.path);
        return ok({
          'request': request,
          'allowedActions': ['propose'],
        });
      }, role: 'HOUSEHOLD');
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerRequestDetail(api: api, id: '8', host: true),
        ),
      );
      await tester.pumpAndSettle();
      await tapText(tester, 'Lập phương án');
      expect(find.byType(ProposalBuilderPage), findsOneWidget);
      expect(find.text('Thêm phòng'), findsOneWidget);
      expect(posts, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'proposal rejection retries the exact same decision after a lost response',
    (tester) async {
      final bodies = <Json>[];
      var rejected = false;
      final api = await apiWith((r) async {
        if (r.method == 'POST') {
          expect(r.url.path.endsWith('/booking-proposals/9/reject'), isTrue);
          bodies.add(object(jsonDecode(r.body)));
          if (bodies.length == 1) throw http.ClientException('lost response');
          rejected = true;
          return ok({
            'proposal': {...proposal, 'status': 'REJECTED'},
            'bookingId': null,
          });
        }
        return ok({
          'items': [
            {...proposal, 'status': rejected ? 'REJECTED' : 'SENT'},
          ],
        });
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerProposalsPage(api: api, requestId: '8'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Hạng mục đã cam kết'), findsOneWidget);
      expect(find.textContaining('Giá đang cam kết'), findsOneWidget);
      expect(find.text('Giá giữ nguyên'), findsOneWidget);
      await tapText(tester, 'Từ chối phương án');
      await tapText(tester, 'Xác nhận');
      await tapText(tester, 'Thử lại đúng quyết định vừa gửi');
      expect(bodies.length, 2);
      expect(bodies[1], bodies[0]);
      expect(find.textContaining('Đã từ chối'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('private proposal data disappears after the session changes', (
    tester,
  ) async {
    final api = await apiWith(
      (r) async => ok({
        'items': [proposal],
      }),
    );
    addTearDown(api.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: CustomerProposalsPage(api: api, requestId: '8'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Phòng vườn'), findsWidgets);
    await api.logout();
    await tester.pumpAndSettle();
    expect(find.text('Phòng vườn'), findsNothing);
    expect(find.textContaining('Phiên đã thay đổi'), findsOneWidget);
  });
}
