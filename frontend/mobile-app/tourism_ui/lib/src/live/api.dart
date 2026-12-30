import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import 'customer_support.dart';
import 'operation_journal.dart';

typedef Json = Map<String, dynamic>;
Json object(dynamic value) =>
    value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};
List<Json> records(dynamic value) =>
    value is List ? value.map(object).toList() : [];

const errorMessages = {
  'VOUCHER_UNAVAILABLE': 'Mã ưu đãi hết hạn, hết lượt hoặc đơn chưa đủ điều kiện. Bạn có thể bỏ mã để đặt tiếp.',
  'MEAL_SELECTION_INVALID': 'Chọn ít nhất một món trong thực đơn, hoặc chọn bữa do hộ lên món nếu có.',
  'DATABASE_BUSY':
      'Hệ thống đang xử lý nhiều yêu cầu. Chờ giây lát rồi thử tải lại.',
  'DATABASE_UNAVAILABLE':
      'Tạm thời chưa kết nối được dữ liệu. Hãy thử lại sau.',
  'INTERNAL_ERROR': 'Máy chủ gặp lỗi khi xử lý dữ liệu. Hãy thử lại sau.',
  'LINK_AUTH_FAILED': 'Mật khẩu chưa đúng. Hãy nhập lại mật khẩu tài khoản Nếp.',
  'LINK_UNAVAILABLE': 'Mã không đúng, đã hết hạn hoặc đã được dùng. Sau 5 lần sai, hãy xin hộ cấp mã mới.',
  'INVALID_CREDENTIALS':
      'Email hoặc mật khẩu chưa đúng, hoặc tài khoản không còn hoạt động.',
  'EMAIL_ALREADY_EXISTS': 'Email này đã có tài khoản.',
  'ACCOUNT_BLOCKED': 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  'UNAUTHENTICATED': 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.',
  'FORBIDDEN': 'Bạn không có quyền thao tác dữ liệu này.',
  'HOUSEHOLD_NOT_APPROVED': 'Hộ chưa được phê duyệt để cung cấp dịch vụ mới.',
  'HOUSEHOLD_ALREADY_EXISTS':
      'Bạn đã có hồ sơ hộ dân. Hãy tải lại hồ sơ hiện tại.',
  'HOUSEHOLD_PROFILE_INCOMPLETE': 'Để gửi duyệt: tên ít nhất 3 ký tự, mô tả 20 ký tự, địa chỉ 5 ký tự, địa phương 2 ký tự và số liên hệ hợp lệ.',
  'PLACE_PROFILE_INCOMPLETE': 'Để gửi duyệt: tên ít nhất 3 ký tự, mô tả 20 ký tự, địa chỉ 5 ký tự và địa phương 2 ký tự.',
  'SERVICE_PROFILE_INCOMPLETE':
      'Để gửi duyệt dịch vụ: tên ít nhất 3 ký tự và mô tả ít nhất 20 ký tự.',
  'ROOM_PROFILE_INCOMPLETE': 'Để gửi duyệt phòng: tên ít nhất 3 ký tự, mô tả ít nhất 20 ký tự và cấu hình lưu trú hợp lệ.',
  'SERVICE_PLACE_NOT_READY':
      'Chọn điểm phục vụ của hộ đã duyệt, đang cung cấp và hiển thị.',
  'ROOM_PLACE_NOT_READY':
      'Chọn điểm lưu trú của hộ đã duyệt, đang cung cấp và hiển thị.',
  'INVALID_SERVICE_CATEGORY': 'Chọn danh mục dịch vụ đang hoạt động.',
  'SERVICE_OFFER_INVALID':
      'Cần ít nhất một phương thức bán đang bật, có phạm vi phục vụ rõ ràng.',
  'SERVICE_OFFER_LIMIT': 'Một dịch vụ có tối đa 32 phương thức bán đang bật.',
  'OFFER_CONFIGURATION_LOCKED': 'Cách tính tiền hoặc cách tham gia đang gắn lịch, hoặc phương thức đang xét duyệt lần đầu. Bạn có thể tạo phương thức thay thế, hoặc cập nhật giá và nội dung phục vụ.',
  'CONTENT_MODERATED': 'Nội dung đang bị Admin tạm ẩn. Bạn có thể chỉnh sửa và liên hệ quản trị viên để gỡ hạn chế.',
  'ROOM_CONFIGURATION_LOCKED': 'Phòng còn cam kết phục vụ. Chưa thể đổi điểm, sức chứa hoặc giờ nhận/trả.',
  'STALE_VERSION': 'Dữ liệu đã thay đổi trên thiết bị khác. Hãy tải lại, đối chiếu rồi thao tác lại.',
  'INVALID_STATE':
      'Trạng thái hiện tại không cho phép thao tác này. Hãy tải lại dữ liệu.',
  'VALIDATION_ERROR':
      'Thông tin chưa hợp lệ. Kiểm tra các trường được đánh dấu.',
  'RATE_LIMITED': 'Có quá nhiều yêu cầu. Vui lòng thử lại sau.',
  'NOT_FOUND': 'Nội dung không tồn tại hoặc không còn được công khai.',
  'INVALID_REQUEST':
      'Thông tin chưa hợp lệ. Kiểm tra lại thời gian và dữ liệu đã nhập.',
  'PRIVATE_RESOURCES_REQUIRED':'Dịch vụ này có dùng thiết bị. Hãy chọn buổi đã xếp thiết bị để tránh trùng lịch.',
  'SLOT_NOT_READY': 'Khung giờ cần dịch vụ, điểm và phương thức bán đã duyệt, cùng xác nhận sẵn sàng phục vụ.',
  'SLOT_START_IN_PAST':
      'Giờ bắt đầu đã qua. Chọn thời điểm sau giờ hiện tại theo giờ Việt Nam.',
  'AVAILABILITY_CONFLICT': 'Khoảng thời gian này đã hết sức chứa hoặc trùng với lịch chặn/phân bổ khác.',
  'CONTENT_DELETE_UNAVAILABLE': 'Chỉ xóa được bản nháp chưa gửi duyệt và chưa được sử dụng. Hãy tạm ngưng nhận đơn hoặc lưu trữ để giữ lịch sử.',
  'CALENDAR_COMMITMENT_CONFLICT': 'Thay đổi này ảnh hưởng đến cam kết đặt chỗ hoặc tài nguyên đang được sử dụng.',
  'RESOURCE_CODE_EXISTS': 'Hộ đã có tài nguyên với mã này.',
  'HOLD_EXPIRED': 'Yêu cầu đã hết hạn giữ chỗ. Vui lòng kiểm tra và đặt lại.',
  'HOLD_WINDOW_TOO_SHORT': 'Lịch này đã qua hạn nhận đặt. Chọn lịch khác hoặc dùng chuyển khoản để đặt ngay nếu còn trước giờ bắt đầu.',
  'BOOKING_PAYMENT_UNAVAILABLE': 'VietQR chưa khả dụng. Bạn có thể chọn thanh toán với hộ.',
  'CANCELLATION_REQUEST_REQUIRED':
      'Vui lòng dùng chức năng yêu cầu hủy và chờ hộ xác nhận.',
  'CANCELLATION_PENDING':
      'Đơn đang chờ xử lý yêu cầu hủy. Vui lòng tải lại để xử lý đúng yêu cầu.',
  'SERVICE_ALREADY_STARTED': 'Đơn đã có phục vụ hoặc giao tài sản. Cần đối chiếu kết quả thực tế trước khi đóng đơn.',
  'HOLD_LIMIT': 'Bạn có tối đa 5 yêu cầu đang giữ chỗ. Hủy yêu cầu không cần thiết hoặc chờ hết hạn.',
  'PRODUCT_NOT_FOR_SALE': 'Hộ hiện chưa nhận đặt mua sản phẩm này. Bạn có thể liên hệ hộ.',
  'PRODUCT_STOCK_LIMIT': 'Số lượng còn lại không đủ. Hãy kiểm tra lại và giảm số lượng.',
  'PRODUCT_STOCK_COMMITTED': 'Số lượng này thấp hơn phần đã dành cho các đơn đang giữ hoặc đã xác nhận.',
  'QUOTE_CHANGED':
      'Giá hoặc điều kiện đã thay đổi. Bấm Cập nhật giá rồi kiểm tra và xác nhận lại.',
  'COOPERATION_INACTIVE': 'Hộ dân đang tạm dừng nhận đơn trực tuyến mới.',
  'BOOKING_DISPUTED': 'Đơn đang có phản ánh cần Admin xác minh.',
  'CHECK_IN_CODE_INVALID': 'Mã khách cung cấp chưa đúng. Kiểm tra và thử lại.',
  'CHECK_IN_CODE_EXPIRED': 'Mã đã hết hạn hoặc đã dùng. Kiểm tra tiến trình đơn hoặc lấy mã mới.',
  'FINANCIAL_CONFLICT':
      'Khoản tiền vượt số được thu/hoàn hoặc mâu thuẫn với chứng từ trước.',
  'REVIEW_ALREADY_EXISTS': 'Booking này đã được đánh giá.',
  'IDEMPOTENCY_CONFLICT':
      'Yêu cầu thử lại có nội dung khác lần trước. Hãy tải lại dữ liệu.',
  'CART_LIMIT': 'Mỗi giỏ có tối đa 20 phòng và khung giờ dịch vụ.',
  'BOOKING_REQUEST_PENDING': 'Có yêu cầu chưa xác định kết quả. Mở giỏ và thử lại yêu cầu trước khi chỉnh sửa.',
  'INVALID_IMAGE': 'Chọn ảnh JPEG, PNG hoặc WebP hợp lệ, tối đa 25 megapixel.',
  'IMAGE_LIMIT': 'Mỗi hồ sơ có tối đa 12 ảnh.',
  'PAYLOAD_TOO_LARGE': 'Ảnh quá lớn. Vui lòng chọn ảnh không quá 8 MB.',
  'MEDIA_STORAGE_UNAVAILABLE':
      'Chưa thể lưu hoặc tải ảnh. Vui lòng thử lại sau.',
};

class ApiFailure implements Exception {
  const ApiFailure(
    this.code, {
    this.requestId,
    this.issues = const [],
    this.availability = const {},
  });
  final String code;
  final String? requestId;
  final List<Json> issues;
  final Json availability;
  String get message =>
      errorMessages[code] ??
      switch (code) {
        'NETWORK_ERROR' =>
          'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.',
        'TIMEOUT' => 'Máy chủ phản hồi chậm. Vui lòng thử lại.',
        'CONFIGURATION' =>
          'Cần cấu hình địa chỉ API hợp lệ. Bản phát hành sử dụng HTTPS.',
        'SESSION_CHANGED' =>
          'Phiên làm việc đã thay đổi. Vui lòng mở lại màn hình.',
        _ => 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.',
      };
  String get display => message;
  @override
  String toString() => message;
}

abstract interface class RefreshVault {
  Future<String?> read();
  Future<void> write(String? token);
}

class DeviceRefreshVault implements RefreshVault {
  final _storage = const FlutterSecureStorage();
  // Browser sessions stay in memory. Never put JWT/refresh tokens in localStorage.
  String? _browserToken;
  @override
  Future<String?> read() async =>
      kIsWeb ? _browserToken : _storage.read(key: 'ctp_refresh');
  @override
  Future<void> write(String? token) async {
    if (kIsWeb) {
      _browserToken = token;
      return;
    }
    if (token == null) {
      await _storage.delete(key: 'ctp_refresh');
    } else {
      await _storage.write(key: 'ctp_refresh', value: token);
    }
  }
}

class TourismApi extends ChangeNotifier {
  final operations = OperationJournal();
  TourismApi({
    http.Client? client,
    RefreshVault? vault,
    String? baseUrl,
    SavedCatalog? saved,
    bool? liveUpdates,
  }) : liveUpdates = liveUpdates ?? client == null,
       _client = client ?? http.Client(),
       saved = saved ?? SavedCatalog(),
       _vault = vault ?? DeviceRefreshVault(),
       baseUrl = baseUrl ?? configuredBaseUrl();
  final http.Client _client;
  final RefreshVault _vault;
  final String baseUrl;
  final SavedCatalog saved;
  final bool liveUpdates;
  Json? user;
  String? _accessToken, _refreshToken;
  Future<void>? _refreshing;
  int? _refreshEpoch;
  Future<void> _vaultQueue = Future<void>.value();
  bool restoring = true, _disposed = false;
  int _epoch = 0;
  final _changes = StreamController<Set<String>>.broadcast();
  Stream<Set<String>> get changes => _changes.stream;
  void reloadData() {
    if (!_disposed) _changes.add({'*'});
  }
  Completer<void>? _stopChanges;
  String? sessionNotice;
  bool get signedIn => user != null;
  bool get isHousehold => user?['role'] == 'HOUSEHOLD';
  int _unreadExchanges = 0, _unreadVersion = 0, _unreadEpoch = -1;
  int get unreadExchanges =>
      isHousehold && epoch == _unreadEpoch ? _unreadExchanges : 0;
  int _unreadNotifications = 0,
      _notificationEpoch = -1,
      _notificationVersion = 0;
  int get unreadNotifications =>
      signedIn && epoch == _notificationEpoch ? _unreadNotifications : 0;
  int _chatCount = 0, _chatEpoch = -1, _chatVersion = 0;
  int _badgeEpoch = -1;
  bool _chatBadge = true, _notificationBadge = true;
  int get unreadChat => signedIn && epoch == _chatEpoch ? _chatCount : 0;
  bool get showChatBadge => _badgeEpoch != epoch || _chatBadge;
  bool get showNotificationBadge => _badgeEpoch != epoch || _notificationBadge;
  int get epoch => _epoch;
  final List<Json> _bookingCart = [];
  int bookingCartRevision = 0;
  final pendingBookings = <String, ({Json request, Json quote})>{};
  List<Json> get bookingCart => List.unmodifiable(_bookingCart);
  Map<String, List<Json>> get bookingGroups {
    final groups = <String, List<Json>>{};
    for (final row in _bookingCart) {
      (groups[row['householdId'] as String] ??= []).add(row);
    }
    return groups;
  }

  void addBookingItem(
    String householdId,
    String title,
    Json payload, {
    String? householdName,
    Json? service,
    Json? replaceRow,
  }) {
    if (!signedIn) throw const ApiFailure('UNAUTHENTICATED');
    if (pendingBookings.containsKey(householdId)) {
      throw const ApiFailure('BOOKING_REQUEST_PENDING');
    }
    final replaceIndex = replaceRow == null
        ? -1
        : _bookingCart.indexOf(replaceRow);
    if (replaceRow != null &&
        (replaceIndex < 0 || replaceRow['householdId'] != householdId)) {
      throw const ApiFailure('STALE_VERSION');
    }
    final identifier = payload['kind'] == 'ROOM'
        ? payload['roomId']
        : payload['slotId'];
    final index = _bookingCart.indexWhere((row) {
      final item = object(row['payload']);
      return row['householdId'] == householdId &&
          item['kind'] == payload['kind'] &&
          (item['roomId'] ?? item['slotId']) == identifier;
    });
    if (index < 0 && replaceIndex < 0 && _bookingCart.length >= 20) {
      throw const ApiFailure('CART_LIMIT');
    }
    final row = <String, dynamic>{
      'householdId': householdId,
      'householdName': householdName,
      'title': title,
      'payload': payload,
      'service': service,
    };
    if (index >= 0) {
      _bookingCart[index] = row;
      if (replaceIndex >= 0 && replaceIndex != index) {
        _bookingCart.removeAt(replaceIndex);
      }
    } else if (replaceIndex >= 0) {
      _bookingCart[replaceIndex] = row;
    } else {
      _bookingCart.add(row);
    }
    bookingCartRevision++;
    _notify();
  }

  void removeBookingItem(int index) {
    if (pendingBookings.containsKey(_bookingCart[index]['householdId'])) {
      throw const ApiFailure('BOOKING_REQUEST_PENDING');
    }
    _bookingCart.removeAt(index);
    bookingCartRevision++;
    _notify();
  }

  void finishBookingGroup(String householdId) {
    pendingBookings.remove(householdId);
    _bookingCart.removeWhere((row) => row['householdId'] == householdId);
    bookingCartRevision++;
    _notify();
  }

  void clearBookingCart() {
    pendingBookings.clear();
    _bookingCart.clear();
    bookingCartRevision++;
    _notify();
  }

  static String configuredBaseUrl() {
    const value = String.fromEnvironment('API_BASE_URL');
    if (kIsWeb && value.startsWith('/') && !value.startsWith('//')) {
      return Uri.base.resolve(value).toString().replaceFirst(RegExp(r'/+$'), '');
    }
    if (value.isNotEmpty) return value.replaceFirst(RegExp(r'/+$'), '');
    return kIsWeb
        ? 'http://localhost:5000/api/v1'
        : 'http://10.0.2.2:5000/api/v1';
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  Uri _uri(String path, Map<String, dynamic>? query) {
    final root = Uri.tryParse(baseUrl);
    final local =
        root != null &&
        ['localhost', '127.0.0.1', '10.0.2.2', '::1'].contains(root.host);
    if (root == null ||
        !root.hasAuthority ||
        root.userInfo.isNotEmpty ||
        root.query.isNotEmpty ||
        root.fragment.isNotEmpty ||
        (root.scheme != 'https' &&
            !(root.scheme == 'http' && (kDebugMode || local)))) {
      throw const ApiFailure('CONFIGURATION');
    }
    return Uri.parse('${baseUrl.replaceFirst(RegExp(r'/+$'), '')}$path')
        .replace(
          queryParameters: {
            for (final entry in (query ?? {}).entries)
              if (entry.value != null && entry.value.toString().isNotEmpty)
                entry.key: entry.value.toString(),
          },
        );
  }

  Future<Json> _send(
    String method,
    String path, {
    Json? body,
    Map<String, dynamic>? query,
    String? token,
    Uint8List? bytes,
    bool binary = false,
    Future<void>? abort,
  }) async {
    try {
      final request = http.AbortableRequest(
        method,
        _uri(path, query),
        abortTrigger: abort,
      );
      request.headers['Accept'] = binary ? 'image/webp' : 'application/json';
      if (token != null) request.headers['Authorization'] = 'Bearer $token';
      if (body != null) {
        request.headers['Content-Type'] = 'application/json';
        request.body = jsonEncode(body);
      }
      if (bytes != null) {
        request.headers['Content-Type'] = 'application/octet-stream';
        request.bodyBytes = bytes;
      }
      final response = await _client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(const Duration(seconds: 25));
      if (binary &&
          response.statusCode == 200 &&
          response.headers['content-type']?.startsWith('image/webp') == true) {
        return {'bytes': response.bodyBytes};
      }
      Json payload;
      try {
        payload = object(jsonDecode(utf8.decode(response.bodyBytes)));
      } catch (_) {
        throw const ApiFailure('INVALID_RESPONSE');
      }
      if (response.statusCode < 200 ||
          response.statusCode >= 300 ||
          payload['success'] != true) {
        final error = object(payload['error']);
        throw ApiFailure(
          error['code'] as String? ?? 'INVALID_RESPONSE',
          requestId: object(payload['meta'])['requestId'] as String?,
          issues: records(error['details']),
          availability: object(error['availability']),
        );
      }
      return object(payload['data']);
    } on ApiFailure {
      rethrow;
    } on http.RequestAbortedException {
      throw const ApiFailure('REQUEST_ABORTED');
    } on TimeoutException {
      throw const ApiFailure('TIMEOUT');
    } catch (_) {
      throw const ApiFailure('NETWORK_ERROR');
    }
  }

  Future<void> _accept(Json session, int expectedEpoch) async {
    if (_epoch != expectedEpoch || _disposed) {
      throw const ApiFailure('SESSION_CHANGED');
    }
    final token = session['refreshToken'] as String?,
        access = session['accessToken'] as String?;
    if (token == null || access == null || object(session['user']).isEmpty) {
      throw const ApiFailure('INVALID_RESPONSE');
    }
    await _storeRefresh(token, expectedEpoch);
    if (_epoch != expectedEpoch || _disposed) {
      throw const ApiFailure('SESSION_CHANGED');
    }
    _refreshToken = token;
    _accessToken = access;
    user = object(session['user']);
    sessionNotice = null;
    _notify();
  }

  Future<void> restore() async {
    final generation = _epoch;
    try {
      final stored = await _vault.read();
      if (generation != _epoch || _disposed) return;
      _refreshToken = stored;
      if (_refreshToken != null) await _refresh();
    } on ApiFailure catch (error) {
      if (!['UNAUTHENTICATED', 'ACCOUNT_BLOCKED'].contains(error.code)) {
        sessionNotice = error.message;
      }
    } catch (_) {
      sessionNotice = 'Không thể khôi phục phiên. Bạn có thể đăng nhập lại.';
    } finally {
      restoring = false;
      _notify();
    }
  }

  Future<void> _refresh() async {
    if (_refreshing != null && _refreshEpoch == _epoch) return _refreshing!;
    final generation = _epoch, token = _refreshToken;
    if (token == null) throw const ApiFailure('UNAUTHENTICATED');
    final future = () async {
      try {
        await _accept(
          await _send('POST', '/auth/refresh', body: {'refreshToken': token}),
          generation,
        );
      } on ApiFailure catch (error) {
        if (['UNAUTHENTICATED', 'ACCOUNT_BLOCKED'].contains(error.code) &&
            generation == _epoch) {
          await clearSession(notice: error.message);
        }
        rethrow;
      }
    }();
    _refreshing = future;
    _refreshEpoch = generation;
    try {
      await future;
    } finally {
      if (identical(_refreshing, future)) {
        _refreshing = null;
        _refreshEpoch = null;
      }
    }
  }

  Future<Json> request(
    String method,
    String path, {
    Json? body,
    Map<String, dynamic>? query,
    bool authenticated = true,
    Uint8List? bytes,
    bool binary = false,
    Future<void>? abort,
  }) async {
    final generation = _epoch, usedToken = _accessToken;
    if (authenticated && _accessToken == null) {
      throw const ApiFailure('UNAUTHENTICATED');
    }
    final actorId = user?['id']?.toString();
    final operation =
        authenticated && method == 'POST' && body?['idempotencyKey'] is String
        ? OperationJournal.reference(path, body!['idempotencyKey'] as String)
        : null;
    if (operation != null && actorId != null) {
      await operations.update(baseUrl, actorId, operation);
      if (generation != _epoch || _disposed) {
        throw const ApiFailure('SESSION_CHANGED');
      }
    }
    try {
      Json data;
      try {
        data = await _send(
          method,
          path,
          body: body,
          query: query,
          token: authenticated ? _accessToken : null,
          bytes: bytes,
          binary: binary,
          abort: abort,
        );
      } on ApiFailure catch (error) {
        if (abort != null && error.code == 'REQUEST_ABORTED') rethrow;
        if (!authenticated || error.code != 'UNAUTHENTICATED') rethrow;
        if (generation != _epoch) throw const ApiFailure('SESSION_CHANGED');
        if (usedToken == _accessToken) await _refresh();
        data = await _send(
          method,
          path,
          body: body,
          query: query,
          token: _accessToken,
          bytes: bytes,
          binary: binary,
          abort: abort,
        );
      }
      if (authenticated && generation != _epoch) {
        throw const ApiFailure('SESSION_CHANGED');
      }
      if (operation != null && actorId != null) {
        await operations.update(baseUrl, actorId, operation, remove: true);
      }
      return data;
    } on ApiFailure catch (error) {
      if (operation != null &&
          actorId != null &&
          const [
            'INVALID_REQUEST',
            'VALIDATION_ERROR',
            'QUOTE_CHANGED',
            'AVAILABILITY_CONFLICT',
            'HOLD_EXPIRED',
            'HOLD_LIMIT',
            'HOLD_WINDOW_TOO_SHORT',
            'STALE_VERSION',
            'INVALID_STATE',
            'FORBIDDEN',
            'NOT_FOUND',
            'RATE_LIMITED',
            'FINANCIAL_CONFLICT',
            'CANCELLATION_PENDING',
            'SERVICE_ALREADY_STARTED',
          ].contains(error.code)) {
        await operations.update(baseUrl, actorId, operation, remove: true);
      }
      if (authenticated &&
          generation == _epoch &&
          ['UNAUTHENTICATED', 'ACCOUNT_BLOCKED'].contains(error.code)) {
        await clearSession(notice: error.message);
      }
      rethrow;
    }
  }

  Future<Uint8List> imageBytes(String path, {bool authenticated = true}) async {
    if (!RegExp(r'^/media/[a-f0-9-]{36}\.webp$').hasMatch(path)) {
      throw const ApiFailure('INVALID_RESPONSE');
    }
    final data = await request(
      'GET',
      path,
      binary: true,
      authenticated: authenticated,
    );
    return data['bytes'] as Uint8List;
  }

  Future<void> authenticate(Json input, {bool register = false}) async {
    final generation = ++_epoch;
    clearBookingCart();
    await _accept(
      await _send(
        'POST',
        register ? '/auth/register' : '/auth/login',
        body: input,
      ),
      generation,
    );
    restoring = false;
  }

  Future<void> currentUser() async {
    if (!signedIn) return;
    final data = await request('GET', '/auth/me');
    user = object(data['user']);
    _notify();
  }

  void startChanges() {
    if (!liveUpdates || _disposed || _stopChanges != null) return;
    final stop = _stopChanges = Completer<void>();
    unawaited(_followChanges(stop));
  }

  void stopChanges() {
    _stopChanges?.complete();
    _stopChanges = null;
  }

  Future<void> _followChanges(Completer<void> stop) async {
    String? cursor, generation;
    Json versions = {};
    var failures = 0;
    while (!stop.isCompleted && !_disposed) {
      final session = epoch;
      try {
        final data = await request(
          'GET',
          '/changes',
          query: {'cursor': cursor},
          authenticated: signedIn,
          abort: stop.future,
        );
        if (stop.isCompleted || _disposed || session != epoch) break;
        final next = object(data['versions']);
        final nextCursor = data['cursor'], nextGeneration = data['generation'];
        if (nextCursor is! String || nextGeneration is! String) {
          throw const ApiFailure('INVALID_RESPONSE');
        }
        if (generation != null && generation != nextGeneration ||
            failures > 0) {
          _changes.add({'*'});
        } else if (cursor != null) {
          final changed = {
            ...versions.keys,
            ...next.keys,
          }.where((key) => versions[key] != next[key]).toSet();
          if (changed.isNotEmpty) _changes.add(changed);
        } else if (next.isNotEmpty) {
          _changes.add(next.keys.toSet());
        }
        cursor = nextCursor;
        generation = nextGeneration;
        versions = next;
        failures = 0;
      } catch (_) {
        if (stop.isCompleted || _disposed || session != epoch) break;
        failures++;
        final wait = failures < 4 ? failures : 4;
        await Future.any<void>([
          stop.future,
          Future<void>.delayed(Duration(seconds: wait)),
        ]);
      }
    }
  }

  Future<Json> updateProfile(String name, String? phone) async {
    final data = await request(
      'PATCH',
      '/auth/me',
      body: {'displayName': name, 'phone': phone},
    );
    user = object(data['user']);
    _notify();
    return data;
  }

  Future<void> refreshUnreadExchanges() async {
    if (!isHousehold) return;
    final generation = epoch, version = ++_unreadVersion;
    try {
      final data = await request(
        'GET',
        '/households/me/schedule-requests/unread-count',
      );
      if (!isHousehold || epoch != generation || _unreadVersion != version) {
        return;
      }
      final count = (data['unreadCount'] as num?)?.toInt() ?? 0;
      if (count == unreadExchanges) return;
      _unreadEpoch = generation;
      _unreadExchanges = count;
      _notify();
    } on ApiFailure {
      // Preserve the last confirmed count during a temporary connection loss.
    }
  }

  Future<void> refreshUnreadNotifications() async {
    if (!signedIn) return;
    final generation = epoch, version = ++_notificationVersion;
    try {
      final data = await request(
        'GET',
        '/notifications',
        query: {'pageSize': 1, 'unreadOnly': 'true'},
      );
      if (epoch != generation || version != _notificationVersion) return;
      final count = data['unreadCount'];
      if (count is! int || count < 0 || count == unreadNotifications) return;
      _notificationEpoch = generation;
      _unreadNotifications = count;
      _notify();
    } on ApiFailure {
      // Keep the last server count until the next successful refresh.
    }
  }

  Future<void> refreshUnreadChat() async {
    if (!signedIn || user?['role'] == 'ADMIN') return;
    final generation = epoch, version = ++_chatVersion;
    try {
      final data = await request('GET', '/chat/unread-count');
      if (generation != epoch || version != _chatVersion) return;
      final count = data['unreadCount'];
      if (count is! int || count < 0 || count == unreadChat) return;
      _chatEpoch = generation;
      _chatCount = count;
      _notify();
    } on ApiFailure {
      // Keep the last confirmed value while the connection is unavailable.
    }
  }

  Future<void> loadBadgePreferences({Json? update}) async {
    if (!isHousehold) return;
    final generation = epoch;
    final data = await request(
      update == null ? 'GET' : 'PUT',
      '/households/me/workspace/preferences',
      body: update,
    );
    if (generation != epoch) return;
    _badgeEpoch = generation;
    _chatBadge = data['chatBadge'] != false;
    _notificationBadge = data['notificationBadge'] != false;
    _notify();
  }

  Future<void> markExchangeRead(String id, {required bool read}) async {
    await request(
      'PUT',
      '/households/me/schedule-requests/$id/read-state',
      body: {'read': read},
    );
    unawaited(refreshUnreadNotifications());
    await refreshUnreadExchanges();
  }

  Future<void> clearSession({String? notice}) async {
    _epoch++;
    pendingBookings.clear();
    _bookingCart.clear();
    bookingCartRevision++;
    user = null;
    _accessToken = null;
    _refreshToken = null;
    sessionNotice = notice;
    try {
      await _storeRefresh(null, _epoch);
    } finally {
      _notify();
    }
  }

  Future<void> logout() async {
    try {
      await request('POST', '/auth/logout', body: {});
    } finally {
      await clearSession();
    }
  }

  Future<void> _storeRefresh(String? token, int generation) {
    final work = _vaultQueue.then((_) async {
      if (generation == _epoch && !_disposed) await _vault.write(token);
    });
    _vaultQueue = work.catchError((Object _) {});
    return work;
  }

  @override
  void dispose() {
    stopChanges();
    unawaited(_changes.close());
    saved.dispose();
    _disposed = true;
    _epoch++;
    _client.close();
    super.dispose();
  }
}
