import 'dart:convert';

import 'package:tourism_ui/src/live/common.dart' show at;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/calendar.dart';
import 'package:tourism_ui/src/live/host_business.dart';
import 'package:tourism_ui/src/live/definitions.dart';
import 'package:tourism_ui/src/live/host_daybook.dart';
import 'package:tourism_ui/src/live/management.dart' show HostCatalog;

import 'calendar_test.dart' show apiWith, ok;
import 'host_phase1_test.dart' show app, phone;

Json place(String id) => {
  'place': {
    'id': id,
    'publishedRevisionId': '7',
    'supplyStatus': 'AVAILABLE',
    'visibility': 'VISIBLE',
  },
  'profile': {'title': 'Nhà vườn $id'},
  'publishedProfile': {'status': 'APPROVED', 'title': 'Nhà vườn $id'},
};
const slot = {
  'id': '10',
  'serviceId': '20',
  'serviceName': 'Đi thuyền',
  'placeName': 'Nhà vườn 30',
  'placeId': '30',
  'startsAt': '2035-11-18T16:30:00.000Z',
  'endsAt': '2035-11-18T18:00:00.000Z',
  'salesStatus': 'OPEN',
  'personCapacity': 8,
  'visibility': 'PUBLIC',
  'readinessStatus': 'CONFIRMED',
  'token': 'v1',
  'offers': [
    {'offerId': '4', 'isEnabled': true, 'priceOverrideVnd': 170000},
  ],
  'assignments': [
    {
      'resourceId': '11',
      'quantity': 2,
      'preparationMinutes': 5,
      'cleanupMinutes': 10,
      'allocationMode': 'SESSION_SHARED',
      'note': null,
      'rules': [
        {
          'offerId': '4',
          'usageBasis': 'SHARED_ONCE',
          'unitsRequired': 2,
          'maxPeoplePerUnit': null,
        },
      ],
    },
  ],
};
http.Response rows(List<Json> items) =>
    ok({'items': items, 'total': items.length});

class Store {
  bool hasMeal = false, many = false, approved = true, conflict = false;
  int occupied = 0;
  final writes = <Json>[];
  final paths = <String>[];
  Future<http.Response> request(http.Request r) async {
    final p = r.url.path;
    if (r.method != 'GET') {
      writes.add(object(jsonDecode(r.body)));
      paths.add(p);
      if (p.endsWith('/slots')) return ok({'slot': slot});
      if (p.endsWith('/services') || p.endsWith('/products')) {
        throw http.ClientException('offline');
      }
    }
    if (p.endsWith('/households/me')) {
      return ok({
        'household': {'approvalStatus': 'APPROVED'},
      });
    }
    if (p.endsWith('/services') && hasMeal) {
      return rows([
        {
          'service': {'id': '20', 'categoryId': '6'},
          'profile': {'title': 'Bữa cơm', 'status': 'DRAFT', 'categoryId': '6'},
          'offers': [
            {
              'mealMode': 'HOST_CHOICE',
              'unitPriceVnd': 180000,
              'isActive': true,
              'pricingType': 'PER_PERSON',
            },
          ],
        },
      ]);
    }
    if (p.endsWith('/categories')) {
      return rows([
        {'id': '5', 'code': 'CUISINE', 'name': 'Ẩm thực'},
        {'id': '6', 'code': 'TOUR', 'name': 'Tham quan'},
      ]);
    }
    if (p.endsWith('/places')) {
      return rows([place('30'), if (many) place('31')]);
    }
    if (p.endsWith('/places/30')) return ok(place('30'));
    if (p.endsWith('/me/services/20')) {
      return ok({
        'offers': [
          {
            'id': '4',
            'name': 'Nhóm nhỏ',
            'pricingType': 'PER_GROUP',
            'unitPriceVnd': 180000,
            'token': 'v2',
          },
        ],
      });
    }
    if (p.endsWith('/public/services/20')) {
      return ok({
        'service': {
          'offers': [
            if (approved)
              {
                'id': '4',
                'name': 'Nhóm nhỏ',
                'pricingType': 'PER_GROUP',
                'unitPriceVnd': 180000,
              },
          ],
        },
      });
    }
    if (p.endsWith('/slots/10') || p.endsWith('/close')) {
      return ok({
        'slot': slot,
        'occupiedPeople': occupied,
        'offerNames': {'4': 'Nhóm nhỏ'},
      });
    }
    if (p.endsWith('/resources')) {
      return rows([
        {'id': '11', 'name': 'Áo phao', 'totalQuantity': 8},
      ]);
    }
    if (p.endsWith('/slots')) {
      return rows([
        if (conflict)
          {
            ...slot,
            'startsAt': '2035-11-20T16:30:00.000Z',
            'endsAt': '2035-11-20T18:00:00.000Z',
          },
      ]);
    }
    return rows([]);
  }
}

Future<void> tap(WidgetTester t, String text) async {
  final f = find.text(text).last;
  await t.ensureVisible(f);
  await t.pumpAndSettle();
  await t.tap(f);
  await t.pumpAndSettle();
}

Future<void> enter(WidgetTester t, String key, String value) async {
  final f = find.byKey(ValueKey('field-$key'));
  await t.ensureVisible(f);
  await t.enterText(f, value);
  await t.pumpAndSettle();
}

Future<void> start(
  WidgetTester t,
  Store store,
  Widget Function(TourismApi) page, {
  double width = 390,
}) async {
  phone(t, width, height: 2100);
  final api = await apiWith(store.request);
  addTearDown(api.dispose);
  await t.pumpWidget(app(page(api)));
  await t.pumpAndSettle();
}

Future<void> add(WidgetTester t, Store store, String kind) async {
  await start(t, store, (api) => Scaffold(body: HostCatalog(api: api)));
  await tap(t, 'Thêm mới');
  await tap(t, kind);
  await enter(t, 'title', 'Về quê cùng gia đình');
  await enter(t, 'body', 'Trải nghiệm cuộc sống miền Tây cùng người dân.');
  if (kind != 'Sản phẩm địa phương') {
    await enter(t, 'defaultDurationMinutes', '90');
  }
}

void main() {
  for (final entry in {
    1: 'Thêm dịch vụ ăn uống',
    2: 'Thêm trải nghiệm',
    3: 'Thêm phòng',
    4: 'Thêm sản phẩm',
  }.entries) {
    testWidgets('Direct create in group ${entry.key}', (t) async {
      final store = Store();
      await start(
        t,
        store,
        (api) => Scaffold(
          body: HostCatalog(api: api, initialGroup: entry.key),
        ),
        width: 320,
      );
      await tap(t, 'Thêm mới');
      expect(find.text(entry.value), findsOneWidget);
      expect(find.text('Nhà mình muốn phục vụ gì?'), findsNothing);
      if (entry.key < 3) {
        await tap(
          t,
          entry.key == 1
              ? 'Danh mục dịch vụ: Ẩm thực'
              : 'Danh mục dịch vụ: Tham quan',
        );
        expect(
          find.text(entry.key == 1 ? 'Tham quan' : 'Ẩm thực'),
          findsNothing,
        );
        expect(
          find.text(entry.key == 1 ? 'Ẩm thực' : 'Tham quan'),
          findsOneWidget,
        );
      }
    });
  }

  for (final width in [320.0, 360.0, 390.0, 430.0]) {
    testWidgets('Large type meal creation at $width', (t) async {
      final store = Store();
      phone(t, width, height: 844);
      final api = await apiWith(store.request);
      addTearDown(api.dispose);
      await t.pumpWidget(
        app(Scaffold(body: HostCatalog(api: api, initialGroup: 1)), scale: 1.5),
      );
      await t.pumpAndSettle();
      await tap(t, 'Thêm mới');
      await enter(t, 'title', 'Bữa cơm gia đình');
      await enter(t, 'body', 'Cá kho, canh chua và cơm trắng tại nhà vườn.');
      await enter(t, 'defaultDurationMinutes', '90');
      await tap(t, 'Tiếp tục thiết lập giá');
      await tap(t, 'Gọi món theo thực đơn');
      await tap(t, 'Thêm món');
      expect(find.text('Lưu món').hitTestable(), findsOneWidget);
      expect(t.takeException(), isNull);
    });
  }
  testWidgets(
    'Week strip selects the visible day without fetching the same week again',
    (t) async {
      phone(t, 360, height: 800);
      var reads = 0;
      final api = await apiWith((request) async {
        if (!request.url.path.endsWith('/agenda')) return rows([]);
        reads++;
        final from = DateTime.parse(request.url.queryParameters['from']!);
        return ok({
          'events': [
            for (var i = 0; i < 7; i++)
              {
                'id': '$i',
                'bookingId': '$i',
                'title': 'Buổi thứ $i',
                'kind': 'ACTIVITY',
                'status': 'CONFIRMED',
                'startsAt': from
                    .add(Duration(days: i, hours: 9))
                    .toIso8601String(),
                'endsAt': from
                    .add(Duration(days: i, hours: 10))
                    .toIso8601String(),
              },
          ],
        });
      });
      addTearDown(api.dispose);
      await t.pumpWidget(
        app(Scaffold(body: HostAgendaPage(api: api)), scale: 1.3),
      );
      await t.pumpAndSettle();
      final days = find.bySemanticsLabel(RegExp(r'^Ngày [0-9]+ tháng [0-9]+'));
      expect(days, findsNWidgets(7));
      await t.tap(days.first);
      await t.pumpAndSettle();
      expect(find.textContaining('Buổi thứ 0'), findsOneWidget);
      expect(find.textContaining('Buổi thứ 6'), findsNothing);
      await t.tap(days.last);
      await t.pumpAndSettle();
      expect(find.textContaining('Buổi thứ 0'), findsNothing);
      expect(find.textContaining('Buổi thứ 6'), findsOneWidget);
      expect(reads, 1);
      expect(t.takeException(), isNull);
    },
  );

  testWidgets(
    'Preset duration hides minutes and recalculates end time before saving a draft',
    (t) async {
      final store = Store();
      await start(
        t,
        store,
        (api) => CalendarPage(
          api: api,
          serviceId: '20',
          serviceTitle: 'Đi thuyền',
          initialPlaceId: '30',
          initialPlaceTitle: 'Nhà vườn 30',
          startCreatingSlot: true,
          initialCalendarDay: DateTime.utc(2035, 11, 20),
        ),
        width: 360,
      );
      expect(find.byKey(const ValueKey('field-durationMinutes')), findsNothing);
      expect(find.text('Kết thúc lúc 11:00'), findsOneWidget);
      await tap(t, '1 giờ');
      expect(find.text('Kết thúc lúc 10:00'), findsOneWidget);
      await tap(t, 'Tùy chỉnh');
      await enter(t, 'durationMinutes', '75');
      expect(find.text('Kết thúc lúc 10:15'), findsOneWidget);
      await enter(t, 'personCapacity', '10');
      await tap(t, 'Lưu lịch để mở sau');
      expect(store.writes, isEmpty);
      await t.tap(find.widgetWithText(FilledButton, 'Lưu lịch để mở sau'));
      await t.pumpAndSettle();
      expect(store.writes.single['salesStatus'], 'DRAFT');
      expect(store.writes.single['endsAt'], '2035-11-20T03:15:00.000Z');
    },
  );

  test('Each price option preserves its billing basis', () {
    for (final (choice, pricing, mode, unit) in [
      ('MENU', 'PER_PERSON', 'SHARED', 'Tính tiền theo món'),
      ('HOST_CHOICE', 'PER_PERSON', 'SHARED', '/ người'),
      ('PER_PERSON', 'PER_PERSON', 'SHARED', '/ người'),
      ('PER_GROUP', 'PER_GROUP', 'SHARED', '/ nhóm'),
      ('TOUR_GROUP', 'FIXED_PACKAGE', 'SHARED', '/ gói'),
    ]) {
      final o = initialServiceOffer({
        'quickOffer': {'pricingType': choice, 'unitPriceVnd': 85000},
      })!;
      expect(o['pricingType'], pricing);
      expect(o['participationMode'], mode);
      expect(householdPrice(o), contains(unit));
    }
  });
  test('Only explicit private serving makes a service offer exclusive', () {
    for (final (pricing, mode) in [
      ('PER_PERSON', 'EXCLUSIVE'),
      ('PER_UNIT', 'SHARED'),
    ]) {
      final offer = initialServiceOffer({
        'quickOffer': {
          'pricingType': pricing,
          'unitPriceVnd': 85000,
          'exclusive': true,
        },
      })!;
      expect(offer['participationMode'], mode);
    }
  });
  testWidgets(
    'Dining, back to introduction, menu, one venue and lost response',
    (t) async {
      final store = Store();
      await add(t, store, 'Ăn uống');
      await tap(t, 'Tiếp tục thiết lập giá');
      expect(find.text('Bữa ăn gia đình'), findsOneWidget);
      expect(find.text('Theo cả nhóm'), findsNothing);
      expect(
        find.byKey(const ValueKey('field-quickOffer.minParticipants')),
        findsNothing,
      );
      await tap(t, 'Gọi món theo thực đơn');
      expect(
        find.byKey(const ValueKey('field-quickOffer.unitPriceVnd')),
        findsNothing,
      );
      await tap(t, 'Thêm món');
      await enter(t, 'name', 'Cá kho');
      await enter(t, 'unitPriceVnd', '60000');
      expect(find.byKey(const ValueKey('field-unit')), findsNothing);
      expect(find.text('Đĩa'), findsNothing);
      expect(find.text('Đơn vị bán'), findsNothing);
      await tap(t, 'Lưu món');
      await enter(t, 'quickOffer.maxParticipants', '12');
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(find.text('Về quê cùng gia đình'), findsOneWidget);
      await tap(t, 'Tiếp tục thiết lập giá');
      await tap(t, 'Lưu và xem lại');
      final sent = store.writes.single;
      expect(sent['defaultPlaceId'], '30');
      expect(sent['categoryId'], '5');
      final offer = object(sent['initialOffer']);
      expect(offer['mealMode'], 'MENU');
      expect(offer['minParticipants'], 1);
      expect(at(sent, 'details.sessionCapacity'), 12);
      expect(records(offer['addons']).single.containsKey('maxQuantity'), false);
      expect(records(offer['addons']).single['unit'], 'phần');
      expect(offer['unitPriceVnd'], 0);
      expect(records(offer['addons']).single['unitPriceVnd'], 60000);
      expect(find.text('12'), findsOneWidget);
      await tap(t, 'Lưu và xem lại');
      await tap(t, 'Kiểm tra bản đã lưu');
      expect(store.writes.length, 2);
      expect(store.writes.last, sent);
    },
  );
  testWidgets(
    'Experience draft uses no made-up venue or price with two places',
    (t) async {
      final store = Store()..many = true;
      await add(t, store, 'Trải nghiệm');
      await tap(t, 'Lưu nháp, thêm giá sau');
      final sent = store.writes.single;
      expect(sent['categoryId'], '6');
      expect(sent['defaultDurationMinutes'], 90);
      expect(sent['defaultPlaceId'], isNull);
      expect(sent.containsKey('initialOffer'), isFalse);
    },
  );
  testWidgets('Local products have no calendar, capacity or compulsory price', (
    t,
  ) async {
    final store = Store();
    await add(t, store, 'Sản phẩm địa phương');
    await tap(t, 'Lưu sản phẩm');
    final sent = store.writes.single;
    expect(store.paths.single, endsWith('/products'));
    expect(object(sent['details']).containsKey('categoryId'), isFalse);
    expect(sent.containsKey('defaultDurationMinutes'), isFalse);
    expect(at(sent, 'details.availability'), 'ASK');
    expect(at(sent, 'details.referencePriceVnd'), isNull);
    expect(sent.containsKey('priceMode'), false);
    expect(at(sent, 'details.pricingMode'), 'CONTACT');
    expect(sent.containsKey('inventory'), false);
  });
  testWidgets(
    'A copy crossing midnight reviews overlap, date, price and equipment before POST',
    (t) async {
      final store = Store()..conflict = true;
      await start(
        t,
        store,
        (api) => CalendarPage(
          api: api,
          serviceId: '20',
          serviceTitle: 'Đi thuyền',
          defaultDurationMinutes: 120,
          initialCalendarDay: DateTime.utc(2035, 11, 20),
          initialPlaceId: '30',
          initialPlaceTitle: 'Nhà vườn 30',
          startCreatingSlot: true,
          templateSlot: slot,
        ),
      );
      await tap(t, 'Xem lại lịch');
      expect(store.writes, isEmpty);
      expect(
        find.textContaining('Đã có buổi cùng giờ'),
        findsOneWidget,
        reason: t
            .widgetList<Text>(find.byType(Text))
            .map((w) => w.data)
            .join('\n'),
      );
      expect(find.textContaining('170.000'), findsOneWidget);
      expect(find.textContaining('21/11'), findsOneWidget);
      await tap(t, 'Lưu lịch để mở sau');
      final sent = store.writes.single;
      expect(sent['salesStatus'], 'DRAFT');
      expect(sent['placeId'], '30');
      expect(sent['personCapacity'], 8);
      expect(sent['offers'], slot['offers']);
      expect(sent['assignments'], slot['assignments']);
      expect(sent['startsAt'], '2035-11-20T16:30:00.000Z');
      expect(sent['endsAt'], '2035-11-20T18:00:00.000Z');
    },
  );
  testWidgets('An unavailable service cannot be opened', (t) async {
    final store = Store()..approved = false;
    await start(
      t,
      store,
      (api) => CalendarPage(
        api: api,
        serviceId: '20',
        serviceTitle: 'Đi thuyền',
        initialCalendarDay: DateTime.utc(2035, 11, 20),
        initialPlaceId: '30',
        initialPlaceTitle: 'Nhà vườn 30',
        startCreatingSlot: true,
      ),
    );
    await enter(t, 'personCapacity', '10');
    await tap(t, 'Xem lại lịch');
    expect(
      t
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Mở nhận đặt chỗ'),
          )
          .onPressed,
      isNull,
    );
    expect(store.writes, isEmpty);
  });
  testWidgets(
    'Commitments prevent cancellation but permit stopping new bookings',
    (t) async {
      final store = Store()..occupied = 2;
      await start(t, store, (api) => CalendarSlotPage(api: api, id: '10'));
      expect(
        t
            .widget<OutlinedButton>(
              find.widgetWithText(OutlinedButton, 'Hủy buổi phục vụ'),
            )
            .onPressed,
        isNull,
      );
      await tap(t, 'Ngừng nhận thêm khách');
      await tap(t, 'Nhà có việc');
      await t.tap(
        find
            .descendant(
              of: find.byType(AlertDialog),
              matching: find.byType(FilledButton),
            )
            .last,
      );
      await t.pumpAndSettle();
      expect(store.paths.single, endsWith('/close'));
      expect(store.writes.single['reason'], 'Nhà có việc');
      expect(store.writes.single['expectedToken'], 'v1');
    },
  );
  testWidgets(
    'Retry failed availability, report sold out even if only two have booked',
    (t) async {
      var count = 0;
      final api = await apiWith((r) async {
        if (r.url.path.endsWith('/slots/10')) {
          return ok({'slot': slot, 'occupiedPeople': 2});
        }
        if (count++ == 0) throw http.ClientException('offline');
        return rows([
          {'id': '10', 'remainingCapacity': 0},
        ]);
      });
      addTearDown(api.dispose);
      await t.pumpWidget(
        app(
          Scaffold(
            body: SlotCapacity(api: api, id: '10'),
          ),
        ),
      );
      await t.pumpAndSettle();
      await tap(t, 'Kiểm tra lại chỗ trống');
      expect(
        find.textContaining('Hết chỗ theo lịch công khai'),
        findsOneWidget,
      );
      expect(find.textContaining('2 khách'), findsOneWidget);
      expect(t.takeException(), isNull);
    },
  );

  testWidgets(
    'Slot capacity uses the API count and labels exclusive bookings',
    (t) async {
      for (final (state, remaining, label) in [
        ('AVAILABLE', 7, 'Còn 7 chỗ.'),
        ('EXCLUSIVE_BOOKED', 0, 'Đã được đặt riêng.'),
      ]) {
        var calls = 0;
        final api = await apiWith((r) async {
          if (!r.url.path.endsWith('/slots/10')) return rows([]);
          calls++;
          return ok({
            'slot': {
              ...slot,
              'personCapacity': 8,
              'bookability': state,
              'remaining': remaining,
            },
            'occupiedPeople': 1,
          });
        });
        addTearDown(api.dispose);
        await t.pumpWidget(
          app(
            Scaffold(
              body: SlotCapacity(key: ValueKey(state), api: api, id: '10'),
            ),
          ),
        );
        await t.pumpAndSettle();
        expect(find.textContaining(label), findsOneWidget);
        expect(find.textContaining('Hết chỗ'), findsNothing);
        expect(calls, 1);
      }
    },
  );

  testWidgets(
    'Existing dining offers in a general category remain accessible under food',
    (t) async {
      final store = Store()..hasMeal = true;
      await start(
        t,
        store,
        (api) => Scaffold(body: HostCatalog(api: api)),
        width: 320,
      );
      await tap(t, 'Ăn uống');
      expect(find.text('Bữa cơm'), findsOneWidget);
      await tap(t, 'Trải nghiệm');
      expect(find.text('Bữa cơm'), findsNothing);
    },
  );
  testWidgets(
    'Reassign equipment with the selected count and preserve offer prices',
    (t) async {
      final store = Store();
      await start(t, store, (api) => CalendarSlotPage(api: api, id: '10'));
      await tap(t, 'Xếp đồ dùng cho buổi');
      await t.tap(find.byKey(const ValueKey('field-resourceId')));
      await t.pumpAndSettle();
      await tap(t, 'Áo phao');
      await enter(t, 'quantity', '4');
      await enter(t, 'reason', 'Điều chỉnh số áo phao');
      await tap(t, 'Lưu thay đổi');
      final sent = store.writes.single;
      expect(sent['offers'], slot['offers']);
      final assignment = records(sent['assignments']).single;
      expect(assignment['quantity'], 4);
      expect(records(assignment['rules']).single['unitsRequired'], 4);
      expect(assignment['resourceId'], '11');
    },
  );

  testWidgets('A price override affects only this session, not the service', (
    t,
  ) async {
    final store = Store();
    await start(t, store, (api) => CalendarSlotPage(api: api, id: '10'));
    await tap(t, 'Giá và cách khách đặt');
    await tap(t, 'Nhóm nhỏ');
    expect(find.textContaining('180.000'), findsOneWidget);
    await tap(t, 'Đổi giá buổi này');
    await enter(t, 'priceOverrideVnd', '160000');
    await enter(t, 'reason', 'Điều chỉnh giá cho buổi này');
    await tap(t, 'Lưu thay đổi');
    expect(store.paths.single, endsWith('/slots/10'));
    final sent = store.writes.single;
    expect(records(sent['offers']).single['priceOverrideVnd'], 160000);
    expect(sent['assignments'], slot['assignments']);
  });
  testWidgets(
    'Leaving a draft prompts, continuing retains the title and writes nothing',
    (t) async {
      final store = Store();
      await add(t, store, 'Ăn uống');
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      await tap(t, 'Tiếp tục nhập');
      expect(find.text('Về quê cùng gia đình'), findsOneWidget);
      expect(store.writes, isEmpty);
    },
  );

  testWidgets(
    'Reporting a day off confirms the room, date and reason before saving',
    (t) async {
      final store = Store();
      await start(
        t,
        store,
        (api) => CalendarPage(
          api: api,
          initialTab: 2,
          onlyTab: true,
          startCreatingSlot: true,
          initialCalendarDay: DateTime.utc(2035, 11, 20),
          blockTarget: ('roomId', {'id': '17', 'title': 'Phòng tre'}),
        ),
      );
      await enter(t, 'reason', 'Bảo trì phòng');
      await tap(t, 'Lưu lịch tạm ngưng');
      expect(store.writes, isEmpty);
      expect(
        find.descendant(
          of: find.byType(AlertDialog),
          matching: find.textContaining('Phòng tre'),
        ),
        findsOneWidget,
      );
      await tap(t, 'Xác nhận ngày nghỉ');
      expect(store.paths.single, endsWith('/blocks'));
      final sent = store.writes.single;
      expect(sent['roomId'], '17');
      expect(sent['resourceId'], isNull);
      expect(sent['startsAt'], '2035-11-20T02:00:00.000Z');
      expect(sent['reason'], 'Bảo trì phòng');
    },
  );
}
