import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/bookings.dart';
import 'package:tourism_ui/src/live/calendar.dart';

class Vault implements RefreshVault {
  @override
  Future<String?> read() async => null;
  @override
  Future<void> write(String? value) async {}
}

http.Response ok(Json data) => http.Response(
  jsonEncode({'success': true, 'data': data}),
  200,
  headers: {'content-type': 'application/json; charset=utf-8'},
);
Future<TourismApi> apiWith(
  Future<http.Response> Function(http.Request) handler, {
  bool signed = true,
}) async {
  final api = TourismApi(
    baseUrl: 'http://127.0.0.1/api/v1',
    vault: Vault(),
    client: MockClient((request) async {
      if (request.url.path.endsWith('/auth/login')) {
        return ok({
          'user': {'id': '1', 'role': 'HOUSEHOLD', 'status': 'ACTIVE'},
          'accessToken': 'access',
          'refreshToken': 'refresh',
        });
      }
      return handler(request);
    }),
  );
  if (signed) {
    await api.authenticate({
      'email': 'test@example.invalid',
      'password': 'isolated test password',
    });
  }
  return api;
}

void main() {
  testWidgets(
    'calendar entry shows seven catalog items and routes a room directly',
    (tester) async {
      tester.view.physicalSize = const Size(360, 940);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final requests = <Uri>[];
      const catalogs = <String, List<Json>>{
        'services': [
          {
            'service': {'id': '11', 'categoryId': '9'},
            'profile': {'title': 'Cơm nhà'},
          },
          {
            'service': {'id': '12', 'categoryId': '9'},
            'profile': {'title': 'Thực đơn vườn'},
          },
          {
            'service': {'id': '13'},
            'profile': {'title': 'Dạo vườn'},
          },
        ],
        'rooms': [
          {
            'room': {'id': '21'},
            'profile': {'title': 'Phòng tre'},
          },
          {
            'room': {'id': '22'},
            'profile': {'title': 'Phòng gỗ'},
          },
        ],
        'products': [
          {
            'product': {'id': '31'},
            'profile': {'title': 'Trà lá sen'},
          },
          {
            'product': {'id': '32'},
            'profile': {'title': 'Mứt dừa'},
          },
        ],
        'categories': [
          {'id': '9', 'code': 'CUISINE'},
        ],
      };
      final api = await apiWith((request) async {
        requests.add(request.url);
        if (request.url.path.endsWith('/agenda')) {
          return ok({'events': [], 'warnings': []});
        }
        if (request.url.path.endsWith('/rooms/21/nights')) {
          return ok({'nightlyPriceVnd': 400000, 'maxGuests': 4, 'nights': []});
        }
        final rows = catalogs[request.url.pathSegments.last] ?? const <Json>[];
        return ok({'items': rows, 'total': rows.length});
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(home: HostCalendarItemsPage(api: api)),
      );
      await tester.pumpAndSettle();
      for (final title in [
        'Cơm nhà',
        'Thực đơn vườn',
        'Dạo vườn',
        'Phòng tre',
        'Phòng gỗ',
        'Trà lá sen',
        'Mứt dừa',
      ]) {
        await tester.scrollUntilVisible(find.text(title), 100);
        expect(find.text(title), findsOneWidget);
      }
      expect(find.textContaining('Không cần lịch'), findsOneWidget);
      expect(find.textContaining('Chưa có nội dung được duyệt'), findsWidgets);
      await tester.ensureVisible(find.text('Phòng tre'));
      await tester.tap(find.text('Phòng tre'));
      await tester.pumpAndSettle();
      expect(
        requests
            .lastWhere((url) => url.path.endsWith('/agenda'))
            .queryParameters['roomId'],
        '21',
      );
      expect(find.text('Phòng tre'), findsWidgets);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'calendar labels each record and discards old rows during tab changes',
    (tester) async {
      tester.view.physicalSize = const Size(360, 760);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final equipment = Completer<http.Response>();
      final blocks = Completer<http.Response>();
      const place = 'Nhà vườn An Bình';
      const service = 'Thăm vườn nhãn';
      const startsAt = '2035-11-20T02:00:00.000Z';
      final slotQueries = <Map<String, String>>[];
      http.Response list(List<Json> items) => ok({
        'items': items,
        'total': items.length,
        'page': 1,
        'pageSize': 20,
      });
      final api = await apiWith((request) async {
        final path = request.url.path;
        if (path.endsWith('/resources')) return equipment.future;
        if (path.endsWith('/blocks')) return blocks.future;
        if (path.endsWith('/places')) {
          return list([
            {
              'place': {'id': '30'},
              'profile': {'title': place, 'status': 'APPROVED'},
            },
          ]);
        }
        slotQueries.add(request.url.queryParameters);
        return list([
          {
            'id': '10',
            'serviceId': '20',
            'serviceName': service,
            'placeId': '30',
            'placeName': place,
            'startsAt': startsAt,
            'endsAt': '2035-11-20T04:00:00.000Z',
            'personCapacity': 8,
            'salesStatus': 'OPEN',
          },
        ]);
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(MaterialApp(home: CalendarPage(api: api)));
      await tester.pumpAndSettle();
      expect(find.text(service), findsOneWidget);
      expect(find.text('Tối đa 8 khách'), findsOneWidget);
      await tester.tap(find.text('Tất cả nơi đón khách'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(place));
      await tester.pumpAndSettle();
      expect(slotQueries.last['placeId'], '30');

      await tester.tap(find.text('Đồ dùng'));
      await tester.pump();
      expect(find.text(service), findsNothing);
      expect(find.text('Đang tải danh sách…'), findsOneWidget);
      expect(find.textContaining('null'), findsNothing);
      equipment.complete(
        list([
          {
            'id': '50',
            'name': 'Xe đạp',
            'totalQuantity': 4,
            'maxPeoplePerUnit': 1,
            'uses': [
              {
                'placeId': '30',
                'placeName': place,
                'serviceId': '20',
                'serviceName': service,
              },
            ],
          },
        ]),
      );
      await tester.pumpAndSettle();
      expect(find.text('Có lịch tại $place'), findsOneWidget);
      expect(find.text('4 món · Tối đa 1 người/món'), findsOneWidget);
      await tester.tap(find.text('Xe đạp'));
      await tester.pumpAndSettle();
      expect(find.text(service), findsOneWidget);
      expect(find.text('Sửa đồ dùng'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();

      await tester.tap(find.text('Ngày nghỉ'));
      await tester.pump();
      expect(find.text('Xe đạp'), findsNothing);
      expect(find.textContaining('null'), findsNothing);
      blocks.complete(
        list([
          {
            'id': '70',
            'roomId': '60',
            'targetName': 'Phòng hướng vườn',
            'placeName': place,
            'startsAt': startsAt,
            'quantity': 1,
            'reason': 'Dọn phòng',
          },
        ]),
      );
      await tester.pumpAndSettle();
      expect(find.text('Phòng hướng vườn'), findsOneWidget);
      expect(find.text(place), findsOneWidget);
      expect(find.textContaining('đến khi mở lại'), findsOneWidget);
      expect(find.text('Dọn phòng'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'changing accounts removes the previous household calendar from view',
    (tester) async {
      final api = await apiWith(
        (request) async => ok({
          'items': request.url.path.endsWith('/resources')
              ? [
                  {
                    'id': '1',
                    'name': 'Thiết bị riêng của hộ',
                    'code': 'PRIVATE',
                    'totalQuantity': 2,
                  },
                ]
              : [],
          'total': 1,
          'page': 1,
          'pageSize': 20,
        }),
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(MaterialApp(home: CalendarPage(api: api)));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đồ dùng'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Thiết bị riêng của hộ'), findsOneWidget);
      await api.clearSession();
      await tester.pumpAndSettle();
      expect(find.textContaining('Thiết bị riêng của hộ'), findsNothing);
      expect(find.textContaining('Phiên đã thay đổi'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  test('calendar input preserves Vietnam local time and rejects rolling invalid dates', () {
    expect(
      localInstant({'startDay': '2035-11-20', 'startTime': '14:30'}, 'start'),
      '2035-11-20T07:30:00.000Z',
    );
    expect(
      () => localInstant({
        'startDay': '2035-02-30',
        'startTime': '14:30',
      }, 'start'),
      throwsA(isA<ApiFailure>()),
    );
  });
  testWidgets(
    'contextual slot creation uses service duration, shows approved prices and waits for confirmation',
    (tester) async {
      Json? body;
      final api = await apiWith((request) async {
        if (request.url.path.endsWith('/households/me/services/20')) {
          return ok({
            'service': {'defaultPlaceId': '30'},
          });
        }
        if (request.url.path.endsWith('/households/me/places/30')) {
          return ok({
            'place': {
              'id': '30',
              'publishedRevisionId': '31',
              'visibility': 'VISIBLE',
              'supplyStatus': 'AVAILABLE',
            },
            'publishedProfile': {
              'title': 'Nhà vườn An Bình',
              'status': 'APPROVED',
            },
          });
        }
        if (request.url.path.endsWith('/public/services/20')) {
          return ok({
            'service': {
              'offers': [
                {
                  'id': '40',
                  'name': 'Vé trải nghiệm',
                  'unitPriceVnd': 150000,
                  'unitLabel': 'người',
                },
              ],
            },
          });
        }
        if (request.method == 'POST') {
          body = object(jsonDecode(request.body));
          return ok({
            'slot': {'id': '10'},
          });
        }
        if (request.url.path.endsWith('/slots/10')) {
          return ok({
            'slot': {'id': '10', ...body!},
            'occupiedPeople': 0,
          });
        }
        expect(request.url.queryParameters['serviceId'], '20');
        return ok({'items': [], 'total': 0, 'page': 1, 'pageSize': 20});
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CalendarPage(
            api: api,
            serviceId: '20',
            serviceTitle: 'Tham quan vườn',
            defaultDurationMinutes: 90,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Tạo buổi phục vụ'));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('field-serviceId')), findsNothing);
      expect(find.byTooltip('Chọn ngày'), findsOneWidget);
      await tester.enterText(
        find.byKey(const ValueKey('field-startDay')),
        '2035-11-20',
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-startTime')),
        '09:15',
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-personCapacity')),
        '10',
      );
      await tester.tap(find.text('Xem lại lịch'));
      await tester.pumpAndSettle();
      expect(body, isNull);
      expect(find.textContaining('20/11/2035 · 09:15 – 10:45'), findsOneWidget);
      expect(find.text('Vé trải nghiệm'), findsOneWidget);
      expect(find.text('Nhà vườn An Bình'), findsOneWidget);
      await tester.tap(find.widgetWithText(FilledButton, 'Mở nhận đặt chỗ'));
      await tester.pumpAndSettle();
      expect(body?['serviceId'], '20');
      expect(body?['placeId'], '30');
      expect(body?['startsAt'], '2035-11-20T02:15:00.000Z');
      expect(body?['endsAt'], '2035-11-20T03:45:00.000Z');
      expect(body?['readinessStatus'], 'CONFIRMED');
      expect(body?['salesStatus'], 'OPEN');
      expect(records(body?['offers']).single['offerId'], '40');
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'slot edits preserve offers, allocations and optimistic token while changing capacity',
    (tester) async {
      var slot = <String, dynamic>{
        'id': '10',
        'serviceId': '20',
        'placeId': '30',
        'startsAt': '2035-11-20T07:00:00.000Z',
        'endsAt': '2035-11-20T09:00:00.000Z',
        'personCapacity': 10,
        'visibility': 'PUBLIC',
        'salesStatus': 'DRAFT',
        'readinessStatus': 'AWAITING_CONFIRMATION',
        'readinessNote': null,
        'offers': [
          {'offerId': '40', 'isEnabled': true, 'priceOverrideVnd': null},
        ],
        'assignments': [],
        'token': 'old-token',
        'archivedAt': null,
      };
      Json? body;
      final api = await apiWith((request) async {
        if (request.method == 'PUT') {
          body = object(jsonDecode(request.body));
          slot = {...slot, ...body!};
        }
        return ok({
          'slot': slot,
          'occupiedPeople': 0,
          'hasExclusiveReservation': false,
        });
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CalendarSlotPage(api: api, id: '10'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Sửa buổi và số khách tối đa'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('field-personCapacity')),
        '7',
      );
      await tester.scrollUntilVisible(
        find.byKey(const ValueKey('field-reason')),
        400,
        scrollable: find
            .byWidgetPredicate(
              (widget) =>
                  widget is Scrollable &&
                  widget.axisDirection == AxisDirection.down,
            )
            .first,
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-reason')),
        'Giảm số khách phục vụ',
      );
      await tester.ensureVisible(
        find.widgetWithText(FilledButton, 'Lưu thay đổi'),
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Lưu thay đổi'));
      await tester.pumpAndSettle();
      expect(body!['expectedToken'], 'old-token');
      expect(body!['personCapacity'], 7);
      expect(body!['startsAt'], '2035-11-20T07:00:00.000Z');
      expect(records(body!['offers']).single['offerId'], '40');
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'calendar resources use a household scoped API with typed quantities',
    (tester) async {
      Json? body;
      final api = await apiWith((request) async {
        if (request.method == 'POST') {
          expect(request.url.path.endsWith('/calendar/resources'), true);
          body = object(jsonDecode(request.body));
          return ok({
            'resource': {'id': '1'},
          });
        }
        return ok({'items': [], 'total': 0, 'page': 1, 'pageSize': 20});
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(MaterialApp(home: CalendarPage(api: api)));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đồ dùng'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Thêm đồ dùng'));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('field-code')), findsNothing);
      await tester.enterText(
        find.byKey(const ValueKey('field-name')),
        'Xe đạp',
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-totalQuantity')),
        '4',
      );
      await tester.ensureVisible(
        find.widgetWithText(FilledButton, 'Lưu đồ dùng'),
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Lưu đồ dùng'));
      await tester.pumpAndSettle();
      expect(body!['totalQuantity'], 4);
      expect(body!['resourceType'], 'POOL');
      expect(body!['code'], startsWith('RES_'));
      expect(body!.containsKey('householdId'), false);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'customers choose menu dishes and send dietary notes with the guest count',
    (tester) async {
      tester.view.physicalSize = const Size(430, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      Json? requested;
      final api = await apiWith((request) async {
        if (request.url.path.endsWith('/slots')) {
          return ok({
            'items': [
              {
                'id': '21',
                'startsAt': '2035-11-20T02:00:00Z',
                'endsAt': '2035-11-20T04:00:00Z',
                'offers': [
                  {
                    'offerId': '41',
                    'available': true,
                    'remainingCapacity': 8,
                    'unitPriceVnd': 0,
                  },
                ],
              },
            ],
            'total': 1,
          });
        }
        requested = records(object(jsonDecode(request.body))['items']).single;
        return ok({
          'quote': {
            'totalVnd': 60000,
            'token': 'quote',
            'canHold': true,
            'items': [],
          },
        });
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: FilledButton(
                onPressed: () => selectBookingItem(context, api, 'services', {
                  'id': '1',
                  'householdId': '3',
                  'title': 'Bữa cơm nhà vườn',
                  'offers': [
                    {
                      'id': '41',
                      'name': 'Tự chọn món theo thực đơn',
                      'mealMode': 'MENU',
                      'pricingType': 'PER_PERSON',
                      'unitLabel': 'người',
                      'maxParticipants': 8,
                      'addons': [
                        {
                          'key': 'rice',
                          'name': 'Cơm sen',
                          'unitPriceVnd': 60000,
                          'maxQuantity': 6,
                        },
                      ],
                    },
                  ],
                }),
                child: const Text('Mở đặt món'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Mở đặt món'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Tăng số người tham gia'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Chọn'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Thêm vào giỏ'));
      await tester.pumpAndSettle();
      expect(requested, isNull);
      expect(find.textContaining('Chọn ít nhất một món'), findsOneWidget);
      await tester.tap(find.byTooltip('Tăng cơm sen · 60.000đ'));
      await tester.enterText(
        find.byType(TextField).last,
        'Một người dị ứng tôm',
      );
      await tester.tap(find.text('Thêm vào giỏ'));
      await tester.pumpAndSettle();
      expect(requested?['participants'], 2);
      expect(requested?['addons'], [
        {'key': 'rice', 'quantity': 1},
      ]);
      expect(requested?['dietaryNotes'], 'Một người dị ứng tôm');
    },
  );
  testWidgets(
    'service quantities are entered once and per-unit options remain selectable',
    (tester) async {
      Json? submitted;
      final api = await apiWith((request) async {
        if (request.url.path.endsWith('/slots')) {
          expect(request.headers['Authorization'], isNull);
          final participants = int.parse(
            request.url.queryParameters['participants']!,
          );
          return ok({
            'items': [
              {
                'id': '21',
                'startsAt': '2035-11-20T02:00:00Z',
                'endsAt': '2035-11-20T04:00:00Z',
                'offers': [
                  {
                    'offerId': '41',
                    'available':
                        participants <=
                        2 *
                            int.parse(
                              request.url.queryParameters['units'] ?? '1',
                            ),
                    'remainingCapacity': 6,
                    'unitPriceVnd': 100000,
                  },
                ],
              },
            ],
            'total': 1,
          });
        }
        expect(request.url.path.endsWith('/bookings/quote'), isTrue);
        submitted = records(object(jsonDecode(request.body))['items']).single;
        return ok({
          'quote': {
            'totalVnd': 200000,
            'token': 'quote',
            'canHold': true,
            'items': [],
          },
        });
      });
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: FilledButton(
                onPressed: () => selectBookingItem(context, api, 'services', {
                  'id': '1',
                  'householdId': '3',
                  'householdName': 'Hộ An Bình',
                  'title': 'Đi thuyền',
                  'offers': [
                    {
                      'id': '41',
                      'name': 'Thuê thuyền',
                      'unitLabel': 'thuyền',
                      'pricingType': 'PER_UNIT',
                      'participantsPerUnit': 2,
                      'maxUnits': 3,
                      'maxParticipants': 6,
                    },
                  ],
                }),
                child: const Text('Chọn lịch'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Chọn lịch'));
      await tester.pumpAndSettle();
      for (var count = 0; count < 2; count++) {
        await tester.tap(find.byTooltip('Tăng số người tham gia'));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text('Chọn'));
      await tester.pumpAndSettle();
      expect(find.text('Số người tham gia'), findsOneWidget);
      expect(find.text('Số thuyền muốn thuê'), findsOneWidget);
      await tester.tap(find.text('Thêm vào giỏ'));
      await tester.pumpAndSettle();
      expect(submitted?['participants'], 3);
      expect(submitted?['units'], 2);
      expect(api.bookingCart, hasLength(1));
      expect(find.text('Giỏ đặt chỗ'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
  testWidgets('service calendar continues past the first 100 records', (
    tester,
  ) async {
    final pages = <int>[];
    final api = await apiWith((request) async {
      if (request.url.path.endsWith('/slots')) {
        final page = int.parse(request.url.queryParameters['page']!);
        pages.add(page);
        final firstDay = DateTime.parse(request.url.queryParameters['from']!.substring(0, 10));
        final date = firstDay.add(const Duration(days: 1)).toIso8601String().substring(0, 10);
        return ok({
          // A page may include filtered records on the server. Total still controls pagination.
          'total': 101,
          'items': [
            {
              'id': '$page',
              'startsAt': '${date}T09:00:00+07:00',
              'endsAt': '${date}T11:00:00+07:00',
              'offers': [
                {
                  'offerId': '41',
                  'available': page == 2,
                  'unavailableReason': page == 2 ? null : 'FULL',
                  'remainingCapacity': page == 2 ? 8 : 0,
                  'unitPriceVnd': 100000,
                },
              ],
            },
          ],
        });
      }
      throw StateError('Unexpected booking request');
    });
    addTearDown(api.dispose);
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: FilledButton(
              onPressed: () => selectBookingItem(context, api, 'services', {
                'id': '1',
                'householdId': '3',
                'title': 'Lịch nhiều trang',
                'offers': [
                  {
                    'id': '41',
                    'name': 'Khách ghép',
                    'pricingType': 'PER_PERSON',
                    'unitLabel': 'người',
                    'minParticipants': 1,
                  },
                ],
              }),
              child: const Text('Mở lịch'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Mở lịch'));
    await tester.pumpAndSettle();
    expect(pages, [1, 2]);
    expect(find.text('Còn 8 chỗ'), findsOneWidget);
    expect(find.text('Hết chỗ. Buổi này đã hết chỗ. Vui lòng chọn khung giờ khác.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
