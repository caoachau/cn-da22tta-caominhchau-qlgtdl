import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tourism_ui/src/live/api.dart';
import 'package:tourism_ui/src/live/app.dart';
import 'package:tourism_ui/src/live/common.dart';
import 'package:tourism_ui/src/live/definitions.dart';
import 'package:tourism_ui/src/live/management.dart';
import 'package:tourism_ui/src/theme.dart';

class Vault implements RefreshVault {
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String? token) async {
    value = token;
  }
}

http.Response ok(Json data) => http.Response(
  jsonEncode({
    'success': true,
    'data': data,
    'meta': {'requestId': 'test-reference'},
  }),
  200,
  headers: {'content-type': 'application/json; charset=utf-8'},
);
http.Response missing() => http.Response(
  jsonEncode({
    'success': false,
    'error': {'code': 'NOT_FOUND'},
    'meta': {'requestId': 'test-reference'},
  }),
  404,
);
const user = {
  'id': '9007199254740993',
  'displayName': 'Người dùng thật từ API',
  'email': 'person@example.invalid',
  'role': 'CUSTOMER',
  'status': 'ACTIVE',
};
Json credentials(String role) => {
  'accessToken': 'test-access',
  'refreshToken': 'test-refresh',
  'user': {...user, 'role': role},
};
Json empty() => {'items': [], 'total': 0, 'page': 1, 'pageSize': 20};
Future<void> phone(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets(
    'customer reaches the deep link and notification badge clears on read',
    (tester) async {
      await phone(tester);
      SharedPreferences.setMockInitialValues({});
      tester.binding.platformDispatcher.defaultRouteNameTestValue =
          '/kham-pha/diem/7';
      addTearDown(
        tester.binding.platformDispatcher.clearDefaultRouteNameTestValue,
      );
      var unread = true;
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/auth/login')) return ok(credentials('CUSTOMER'));
          if (path.endsWith('/notifications/2/read')) {
            unread = false;
            return ok({});
          }
          if (path.endsWith('/notifications')) {
            return ok({
              ...empty(),
              'unreadCount': unread ? 1 : 0,
              'items': [
                {
                  'id': '2',
                  'title': 'Thông tin cho chuyến đi',
                  'body': 'Hộ đã cập nhật giờ đón.',
                  'createdAt': '2026-11-27T08:00:00.000Z',
                  'readAt': unread ? null : '2026-11-27T08:01:00.000Z',
                },
              ],
              'total': 1,
            });
          }
          if (path.endsWith('/places/7')) {
            return ok({
              'place': {
                'id': '7',
                'title': 'Nhà vườn liên kết',
                'body': 'Điểm phục vụ công khai.',
              },
            });
          }
          return ok(empty());
        }),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': user['email'],
        'password': 'test-only-password',
      });
      await tester.pumpWidget(ConnectedTourismApp(api: api));
      await tester.pumpAndSettle();
      expect(find.text('Nhà vườn liên kết'), findsWidgets);
      expect(find.byTooltip('Mở giỏ đặt chỗ'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byTooltip('Mở giỏ đặt chỗ'), findsOneWidget);
      await tester.tap(find.text('Đã lưu'));
      await tester.pumpAndSettle();
      expect(find.text('Đã lưu'), findsWidgets);
      expect(find.byTooltip('Mở giỏ đặt chỗ'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Một chuyến đi,\nngàn thương mến.'), findsOneWidget);
      await tester.tap(find.byTooltip('Mở thông báo, 1 chưa đọc'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Thông tin cho chuyến đi'));
      await tester.pumpAndSettle();
      expect(unread, isFalse);
      await tester.tap(find.text('Đóng'));
      await tester.pumpAndSettle();
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byTooltip('Mở thông báo'), findsOneWidget);
      expect(find.byTooltip('Mở thông báo, 1 chưa đọc'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets('household signs in from the entry form and sees its work tabs', (
    tester,
  ) async {
    await phone(tester);
    SharedPreferences.setMockInitialValues({});
    Json? login;
    final api = TourismApi(
      vault: Vault(),
      client: MockClient((request) async {
        if (request.url.path.endsWith('/auth/login')) {
          login = object(jsonDecode(request.body));
          return ok(credentials('HOUSEHOLD'));
        }
        return ok(empty());
      }),
    );
    addTearDown(api.dispose);
    await api.restore();
    await tester.pumpWidget(ConnectedTourismApp(api: api, initialHost: true));
    await tester.pumpAndSettle();

    expect(find.text('Đăng nhập hộ dân'), findsOneWidget);
    expect(find.text('Việc cần làm'), findsNothing);
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await tester.pumpAndSettle();
    expect(find.text('Vui lòng nhập email.'), findsOneWidget);
    expect(login, isNull);

    await tester.enterText(
      find.byKey(const ValueKey('field-email')),
      'person@example.invalid',
    );
    await tester.enterText(
      find.byKey(const ValueKey('field-password')),
      'test-only-password',
    );
    await tester.tap(find.byTooltip('Hiện mật khẩu'));
    await tester.pump();
    expect(find.byTooltip('Ẩn mật khẩu'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
    await tester.pumpAndSettle();
    expect(login, {
      'email': 'person@example.invalid',
      'password': 'test-only-password',
    });
    expect(api.isHousehold, isTrue);
    expect(find.text('Việc cần làm'), findsWidgets);
    expect(find.text('Đăng nhập hộ dân'), findsNothing);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets(
    'household opens all five tabs and keeps calendar view and chat header',
    (tester) async {
      await phone(tester);
      final agenda = <Uri>[];
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/login')) {
            return ok(credentials('HOUSEHOLD'));
          }
          if (request.url.path.endsWith('/workspace/agenda')) {
            agenda.add(request.url);
          }
          return ok(empty());
        }),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': user['email'],
        'password': 'test-only-password',
      });
      await tester.pumpWidget(MaterialApp(home: LiveShell(api: api)));
      await tester.pumpAndSettle();

      Future<void> tab(String title) async {
        await tester.tap(find.text(title).last);
        await tester.pumpAndSettle();
        expect(find.byTooltip('Tin nhắn'), findsOneWidget);
        expect(find.byTooltip('Mở giỏ đặt chỗ'), findsNothing);
      }

      await tab('Lịch khách');
      await tester.tap(find.byTooltip('Tùy chọn lịch'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Tháng'));
      await tester.pumpAndSettle();
      final month = agenda.last.queryParameters;
      await tab('Đơn khách');
      expect(find.text('Ghi đơn khách'), findsOneWidget);
      await tab('Sổ tiền');
      expect(find.textContaining('Khách trả trực tiếp'), findsOneWidget);
      await tab('Thêm');
      await tester.tap(find.text('Xem tất cả dịch vụ'));
      await tester.pumpAndSettle();
      expect(find.text('Phòng ở'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('Kinh doanh'), 250);
      expect(find.text('Kinh doanh'), findsOneWidget);
      await tab('Hôm nay');
      await tab('Lịch khách');
      expect(find.textContaining('Tháng '), findsOneWidget);
      expect(agenda.last.queryParameters, month);
      await tester.tap(find.byTooltip('Tin nhắn'));
      await tester.pumpAndSettle();
      expect(find.text('Tin nhắn'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('household tasks show one API error and recover on retry', (
    tester,
  ) async {
    await phone(tester);
    var available = false;
    final api = TourismApi(
      vault: Vault(),
      client: MockClient((request) async {
        if (request.url.path.endsWith('/auth/login')) {
          return ok(credentials('HOUSEHOLD'));
        }
        if (!available) {
          return http.Response(
            jsonEncode({
              'success': false,
              'error': {'code': 'VALIDATION_ERROR'},
            }),
            400,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }
        final query = request.url.queryParameters;
        if (request.url.path.endsWith('/schedule-requests')) {
          expect(query['needsReply'], 'true');
          return ok({
            ...empty(),
            'items': [
              {
                'id': '7',
                'kind': 'PRIVATE_SCHEDULE',
                'message': 'Cho tôi hỏi lịch.',
              },
            ],
            'total': 1,
          });
        }
        if (request.url.path.endsWith('/bookings')) {
          expect(query['sort'], isNotNull);
        }
        return ok(empty());
      }),
    );
    addTearDown(api.dispose);
    await api.authenticate({
      'email': 'person@example.invalid',
      'password': 'test-only-password',
    });
    await tester.pumpWidget(
      MaterialApp(
        home: HouseholdDashboard(
          api: api,
          onActionCount: (_) {},
          onOrders: (_) {},
          onCalendar: () {},
          onBusiness: () {},
          onNotifications: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.text('Chưa tải được việc của hộ. Hãy thử lại.'),
      findsOneWidget,
    );
    expect(find.text('Đơn cần xác nhận'), findsNothing);
    expect(find.text('Chưa có đơn hoặc yêu cầu cần xử lý.'), findsNothing);

    available = true;
    await tester.ensureVisible(find.text('Thử lại'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Thử lại'));
    await tester.pumpAndSettle();
    expect(find.text('Thử lại'), findsNothing);
    expect(find.text('1 việc cần xử lý'), findsOneWidget);
    expect(find.text('Cho tôi hỏi lịch.'), findsOneWidget);
  });

  testWidgets(
    'blank optional paragraphs are omitted and validation errors preserve each field',
    (tester) async {
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((_) async => ok(credentials('HOUSEHOLD'))),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': 'person@example.invalid',
        'password': 'test-only-password',
      });
      Json? sent;
      await tester.pumpWidget(
        MaterialApp(
          home: DataForm(
            api: api,
            title: 'Tạo điểm',
            initial: {
              'title': 'Điểm A',
              'body': 'Mô tả điểm A',
              'details': {'address': 'Địa chỉ A'},
            },
            fields: const [
              FieldSpec('title', 'Tên'),
              FieldSpec('body', 'Mô tả', kind: InputKind.paragraph),
              FieldSpec('details.address', 'Địa chỉ'),
              FieldSpec(
                'details.directions',
                'Chỉ dẫn',
                kind: InputKind.paragraph,
              ),
            ],
            save: (data) async {
              sent = data;
              throw const ApiFailure(
                'VALIDATION_ERROR',
                issues: [
                  {
                    'path': ['title'],
                  },
                ],
              );
            },
          ),
        ),
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Lưu nháp'));
      await tester.pumpAndSettle();
      expect(object(sent!['details']).containsKey('directions'), false);
      for (final entry in {
        'title': 'Điểm A',
        'body': 'Mô tả điểm A',
        'details.address': 'Địa chỉ A',
      }.entries) {
        expect(
          tester
              .widget<TextFormField>(find.byKey(ValueKey('field-${entry.key}')))
              .controller!
              .text,
          entry.value,
        );
      }
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'private history hides the previous account data after a new login',
    (tester) async {
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/login')) {
            return ok(credentials('HOUSEHOLD'));
          }
          return ok({
            ...empty(),
            'total': 1,
            'items': [
              {
                'version': 1,
                'status': 'DRAFT',
                'title': 'Nội dung riêng của hộ trước',
                'body': 'Nội dung riêng',
              },
            ],
          });
        }),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': 'first@example.invalid',
        'password': 'test-only-password',
      });
      await tester.pumpWidget(
        MaterialApp(
          home: RevisionHistory(
            api: api,
            path: '/households/me/revisions',
            kind: 'HOUSEHOLD',
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Phiên bản 1 · Bản nháp'), findsOneWidget);
      await api.authenticate({
        'email': 'second@example.invalid',
        'password': 'test-only-password',
      });
      await tester.pumpAndSettle();
      expect(find.text('Phiên bản 1 · Bản nháp'), findsNothing);
      expect(
        find.textContaining('Phiên đăng nhập đã thay đổi'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'public catalog renders API records and room filters rather than demo offers',
    (tester) async {
      await phone(tester);
      final queries = <Uri>[];
      final api = TourismApi(
        baseUrl: 'http://127.0.0.1/api/v1',
        vault: Vault(),
        client: MockClient((request) async {
          queries.add(request.url);
          if (request.url.path.endsWith('/public/services')) {
            return ok({
              ...empty(),
              'total': 1,
              'items': [
                {
                  'id': '9007199254740999',
                  'title': 'Dịch vụ được công khai từ API',
                  'householdName': 'Hộ từ API',
                  'category': {'name': 'Nông nghiệp'},
                  'defaultDurationMinutes': 120,
                  'offers': [],
                },
              ],
            });
          }
          return ok(empty());
        }),
      );
      addTearDown(api.dispose);
      await api.restore();
      await tester.pumpWidget(ConnectedTourismApp(api: api));
      await tester.pumpAndSettle();
      final scroll = find
          .descendant(
            of: find.byType(PublicCatalog),
            matching: find.byType(Scrollable),
          )
          .first;
      final position = tester.state<ScrollableState>(scroll).position;
      for (
        var step = 0;
        step < 8 &&
            find.text('Dịch vụ được công khai từ API').evaluate().isEmpty;
        step++
      ) {
        position.jumpTo(
          (position.pixels + 180).clamp(0, position.maxScrollExtent),
        );
        await tester.pumpAndSettle();
      }
      expect(find.text('Dịch vụ được công khai từ API'), findsOneWidget);
      expect(find.text('Homestay Nhà của Pao'), findsNothing);
      position.jumpTo(0);
      await tester.pumpAndSettle();
      final rooms = find.widgetWithText(TextButton, 'Lưu trú');
      await tester.ensureVisible(rooms);
      await tester.tap(rooms);
      await tester.pumpAndSettle();
      expect(queries.any((uri) => uri.path.endsWith('/public/rooms')), true);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'member login calls the backend and shows its current user without elevating roles',
    (tester) async {
      await phone(tester);
      Json? login;
      final api = TourismApi(
        baseUrl: 'http://127.0.0.1/api/v1',
        vault: Vault(),
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/login')) {
            login = object(jsonDecode(request.body));
            return ok(credentials('CUSTOMER'));
          }
          if (request.url.path.endsWith('/auth/me')) return ok({'user': user});
          if (request.url.path.endsWith('/households/me')) return missing();
          return ok(empty());
        }),
      );
      addTearDown(api.dispose);
      await api.restore();
      await tester.pumpWidget(ConnectedTourismApp(api: api));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cá nhân').last);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đăng nhập'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('field-email')),
        'person@example.invalid',
      );
      await tester.enterText(
        find.byKey(const ValueKey('field-password')),
        'test-only-password',
      );
      await tester.tap(find.widgetWithText(FilledButton, 'Đăng nhập'));
      await tester.pumpAndSettle();
      expect(login, {
        'email': 'person@example.invalid',
        'password': 'test-only-password',
      });
      expect(api.isHousehold, false);
      expect(find.text('Người dùng thật từ API'), findsOneWidget);
      expect(find.text('Địa điểm yêu thích'), findsWidgets);
      await tester.tap(find.byTooltip('Cài đặt tài khoản'));
      await tester.pumpAndSettle();
      expect(find.text('Khách thành viên'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'room publication sends the exact revision and price token and leaves the room editable',
    (tester) async {
      await phone(tester);
      Json? submitted;
      Json? edit;
      var published = false;
      Json view() => {
        'room': {
          'id': '9007199254740994',
          'householdId': '1',
          'code': 'RM-TEST',
          'nightlyPriceVnd': 0,
          'pricingToken': 'a' * 64,
          'supplyStatus': 'AVAILABLE',
          'visibility': 'VISIBLE',
          'archivedAt': null,
          if (published) 'publishedRevisionId': '9007199254740996',
        },
        'profile': {
          'revisionId': edit == null ? '9007199254740995' : '9007199254740996',
          'version': edit == null ? 3 : 4,
          'title': edit?['title'] ?? 'Phòng từ API',
          'body': 'Phòng lưu trú có cấu hình theo phiên bản đầy đủ.',
          'placeId': '1',
          'maxGuests': 4,
          'checkInTime': '14:00',
          'checkOutTime': '12:00',
          'details': {
            'amenities': ['Wi-Fi'],
            'houseRules': [],
          },
          'terms': {'includedItems': [], 'excludedItems': []},
          'status': published ? 'APPROVED' : 'DRAFT',
        },
        'publishedProfile': published
            ? {'revisionId': '9007199254740996', 'status': 'APPROVED'}
            : null,
      };
      final api = TourismApi(
        baseUrl: 'http://127.0.0.1/api/v1',
        vault: Vault(),
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/login')) {
            return ok(credentials('HOUSEHOLD'));
          }
          if (request.url.path.endsWith('/auth/me')) {
            return ok({
              'user': {...user, 'role': 'HOUSEHOLD'},
            });
          }
          if (request.url.path.endsWith('/households/me')) {
            return ok({
              'household': {'approvalStatus': 'APPROVED', 'archivedAt': null},
            });
          }
          if (request.url.path.endsWith('/submissions')) {
            submitted = object(jsonDecode(request.body));
            published = true;
            return ok({...view(), 'changed': true});
          }
          if (request.method == 'PUT' &&
              request.url.path.endsWith('/profile')) {
            edit = object(jsonDecode(request.body));
            return ok(view());
          }
          if (request.url.path.endsWith('/households/me/places/1')) {
            return ok({
              'place': {
                'id': '1',
                'publishedRevisionId': '2',
                'supplyStatus': 'AVAILABLE',
                'visibility': 'VISIBLE',
              },
              'publishedProfile': {'status': 'APPROVED'},
            });
          }
          return ok(view());
        }),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': 'person@example.invalid',
        'password': 'test-only-password',
      });
      await tester.pumpWidget(
        MaterialApp(
          theme: tourismTheme(),
          home: ResourceDetail(
            api: api,
            kind: ResourceKind.room,
            id: '9007199254740994',
          ),
        ),
      );
      await tester.pumpAndSettle();
      final submit = find.text('Xem lại để công khai');
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(submitted, isNull);
      expect(find.text('Xác nhận công khai'), findsOneWidget);
      final editButton = find.text('Sửa thông tin');
      await tester.ensureVisible(editButton);
      await tester.tap(editButton);
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('field-title')),
        'Phòng hướng vườn đã sửa',
      );
      await tester.tap(find.text('Tiếp tục xác nhận'));
      await tester.pumpAndSettle();
      expect(edit?['revisionId'], '9007199254740995');
      expect(submitted, isNull);
      expect(find.text('Phòng hướng vườn đã sửa'), findsOneWidget);
      final confirm = find.widgetWithText(FilledButton, 'Công khai');
      await tester.ensureVisible(confirm);
      await tester.tap(confirm);
      await tester.pumpAndSettle();
      expect(submitted, {
        'revisionId': '9007199254740996',
        'version': 4,
        'pricingToken': 'a' * 64,
      });
      await tester.scrollUntilVisible(
        find.text('Xem trang đang công khai'),
        180,
      );
      expect(find.text('Xem trang đang công khai'), findsOneWidget);
      expect(find.text('Sửa thông tin'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'new service saves price together with the draft, retries the same request and waits for place approval',
    (tester) async {
      await phone(tester);
      var writes = 0;
      Json? initialRequest;
      const pendingPlace = {
        'place': {
          'id': '1',
          'archivedAt': null,
          'supplyStatus': 'AVAILABLE',
          'visibility': 'VISIBLE',
        },
        'profile': {'title': 'Vườn đang duyệt', 'status': 'PENDING'},
        'publishedProfile': null,
      };
      Json draft() {
        final saved = {...initialRequest!};
        final offer = object(saved.remove('initialOffer'));
        saved.remove('idempotencyKey');
        return {
          'service': {'id': '2'},
          'profile': {
            ...saved,
            'revisionId': '3',
            'version': 1,
            'status': 'DRAFT',
          },
          'offers': [
            {'id': '4', ...offer},
          ],
        };
      }

      final api = TourismApi(
        baseUrl: 'http://127.0.0.1/api/v1',
        vault: Vault(),
        client: MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/auth/login')) return ok(credentials('HOUSEHOLD'));
          if (path.endsWith('/auth/me')) {
            return ok({
              'user': {...user, 'role': 'HOUSEHOLD'},
            });
          }
          if (path.endsWith('/households/me')) {
            return ok({
              'household': {'approvalStatus': 'APPROVED'},
            });
          }
          if (path.endsWith('/public/categories')) {
            return ok({
              ...empty(),
              'items': [
                {'id': '5', 'name': 'Tham quan'},
              ],
              'total': 1,
            });
          }
          if (path.endsWith('/households/me/places')) {
            return ok({
              ...empty(),
              'items': [pendingPlace],
              'total': 1,
            });
          }
          if (path.endsWith('/households/me/places/1')) return ok(pendingPlace);
          if (path.endsWith('/households/me/services/2')) return ok(draft());
          if (path.endsWith('/households/me/services')) {
            if (request.method != 'POST') return ok(empty());
            final sent = object(jsonDecode(request.body));
            if (writes++ == 0) {
              initialRequest = sent;
              return http.Response('Proxy temporary failure', 502);
            }
            expect(sent, initialRequest);
            return ok(draft());
          }
          throw StateError('Unexpected ${request.method} $path');
        }),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': 'person@example.invalid',
        'password': 'test-only-password',
      });
      await tester.pumpWidget(
        MaterialApp(
          home: ResourceList(api: api, kind: ResourceKind.service),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Thêm dịch vụ / trải nghiệm'));
      await tester.pumpAndSettle();
      expect(find.text('Điểm tổ chức: Vườn đang duyệt'), findsOneWidget);
      Future<void> fill(String key, String value) async {
        final field = find.byKey(ValueKey('field-$key'));
        await tester.ensureVisible(field);
        await tester.enterText(field, value);
      }

      await fill('title', 'Tham quan vườn');
      await fill('body', 'Tham quan và tìm hiểu các hoạt động tại vườn.');
      final category = find.byKey(const ValueKey('field-categoryId'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(category);
      await tester.pumpAndSettle();
      await tester.tap(category);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Tham quan'));
      await tester.pumpAndSettle();
      await fill('defaultDurationMinutes', '120');
      await tester.tap(find.text('Tiếp tục thiết lập giá'));
      await tester.pumpAndSettle();
      await fill('quickOffer.maxParticipants', '10');
      await fill('quickOffer.unitPriceVnd', '150000');
      expect(
        find.byKey(const ValueKey('field-quickOffer.scopeDescription')),
        findsNothing,
      );
      final submit = find.text('Lưu và xem lại');
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(writes, 1);
      await fill('quickOffer.unitPriceVnd', '160000');
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(writes, 1);
      await tester.tap(find.text('Kiểm tra bản đã lưu'));
      await tester.pumpAndSettle();
      expect(writes, 2);
      expect(initialRequest?['idempotencyKey'], hasLength(48));
      expect(initialRequest?['defaultPlaceId'], '1');
      expect(initialRequest, isNot(contains('quickOffer')));
      expect(object(initialRequest?['initialOffer'])['unitPriceVnd'], 150000);
      final offer = find.textContaining('Tham gia theo người');
      expect(
        offer,
        findsOneWidget,
        reason: tester
            .widgetList<Text>(find.byType(Text))
            .map((w) => w.data)
            .join('\n'),
      );
      final send = find.widgetWithText(FilledButton, 'Công khai');
      await tester.ensureVisible(send);
      expect(tester.widget<FilledButton>(send).onPressed, isNull);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'room form preserves exact zero VND and validates maximum money and local times',
    (tester) async {
      await phone(tester);
      Json? saved;
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((request) async => ok(credentials('HOUSEHOLD'))),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': 'person@example.invalid',
        'password': 'test-only-password',
      });
      await tester.pumpWidget(
        MaterialApp(
          theme: tourismTheme(),
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => DataForm(
                      api: api,
                      title: 'Thêm phòng',
                      fields: resourceFields(ResourceKind.room, create: true),
                      initial: {
                        ...profileDefaults(ResourceKind.room),
                        'title': 'Phòng thử nghiệm',
                        'body': 'Phòng nghỉ dành cho khách trải nghiệm tại nhà vườn.',
                      },
                      save: (data) async {
                        saved = data;
                        return data;
                      },
                    ),
                  ),
                ),
                child: const Text('Mở form'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Mở form'));
      await tester.pumpAndSettle();
      final price = find.byKey(const ValueKey('field-nightlyPriceVnd'));
      await tester.ensureVisible(price);
      expect(tester.widget<TextFormField>(price).controller?.text, isEmpty);
      final guests = find.byKey(const ValueKey('field-maxGuests'));
      expect(tester.widget<TextFormField>(guests).controller?.text, isEmpty);
      await tester.enterText(guests, '2');
      await tester.enterText(price, '0');
      FocusManager.instance.primaryFocus?.unfocus();
      await tester.pumpAndSettle();
      final save = find.widgetWithText(FilledButton, 'Lưu nháp');
      await tester.ensureVisible(save);
      await tester.tap(save);
      await tester.pumpAndSettle();
      expect(
        saved,
        isNotNull,
        reason: tester
            .widgetList<Text>(find.byType(Text))
            .map((w) => w.data)
            .join('\n'),
      );
      expect(saved!['nightlyPriceVnd'], 0);
      expect(saved!['checkInTime'], '14:00');
      expect(saved!['maxGuests'], 2);
      expect(saved!.containsKey('householdId'), false);
      expect(tester.takeException(), isNull);
    },
  );
  testWidgets(
    'per-group offer form excludes per-unit limits and keeps billing separate from participant bounds',
    (tester) async {
      await phone(tester);
      Json? saved;
      final api = TourismApi(
        vault: Vault(),
        client: MockClient((request) async => ok(credentials('HOUSEHOLD'))),
      );
      addTearDown(api.dispose);
      await api.authenticate({
        'email': 'person@example.invalid',
        'password': 'test-only-password',
      });
      await tester.pumpWidget(
        MaterialApp(
          theme: tourismTheme(),
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => DataForm(
                      api: api,
                      title: 'Phương thức bán',
                      fields: offerFields,
                      initial: {
                        'name': 'Một nhóm hướng dẫn',
                        'participationMode': 'EXCLUSIVE',
                        'pricingType': 'PER_GROUP',
                        'minParticipants': 1,
                        'maxParticipants': 5,
                        'unitPriceVnd': 500000,
                        'isActive': true,
                      },
                      validatePayload: validateOffer,
                      save: (data) async {
                        saved = data;
                        return data;
                      },
                    ),
                  ),
                ),
                child: const Text('Mở form'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Mở form'));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('field-maxUnits')), findsNothing);
      await tester.tap(find.widgetWithText(FilledButton, 'Lưu nháp'));
      await tester.pumpAndSettle();
      expect(saved!['maxParticipants'], 5);
      expect(saved!['pricingType'], 'PER_GROUP');
      expect(saved!.containsKey('maxUnits'), false);
      expect(saved!.containsKey('quantity'), false);
      expect(saved!['addons'], []);
      expect(tester.takeException(), isNull);
    },
  );
}
