import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:url_launcher/url_launcher.dart';

import 'host_daybook.dart';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data.dart' show money;
import '../motion.dart' show motionTime;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'media.dart' show ApiPhoto, PublicCover, PublicGallery;
import 'booking_fulfillment.dart';
import 'booking_outbound.dart';
import 'customer_support.dart' show phoneUri;
import 'host_chat.dart' show openChat;
import 'host_content.dart' show HostArticlePage;
import 'host_cooperation.dart' show HostCooperationPage;
import 'realtime.dart';
import 'requests.dart';
import 'proposals.dart';
import 'recovery.dart';
import 'common.dart';
import 'calendar.dart';
import 'management.dart'
    show HouseholdHome, openAuthentication, ResourceDetail, ResourceList;
import 'definitions.dart' show ResourceKind, productQuantity, productUnitLabels;
import 'public_calendar.dart';

part 'host_orders.dart';
part 'customer_booking_widgets.dart';

const bookingStates = {
  'PENDING': 'Chờ hộ xác nhận',
  'CANCEL_REQUESTED': 'Chờ xử lý hủy',
  'CONFIRMED': 'Đã xác nhận',
  'REJECTED': 'Hộ từ chối',
  'EXPIRED': 'Hết hạn giữ chỗ',
  'CANCELLED': 'Đã hủy',
  'COMPLETED': 'Đã hoàn thành',
  'NO_SHOW': 'Khách vắng mặt',
  'INTERRUPTED': 'Dừng phục vụ',
};
String _hostBookingState(dynamic state) => switch (state) {
  'CANCEL_REQUESTED' => 'Khách xin hủy',
  _ => bookingStates[state] ?? state.toString(),
};
String bookingStatusLabel(Json booking, {bool host = false}) {
  if (booking['orderKind'] == 'PRODUCT') {
    return switch (booking['displayStatus'] ?? booking['status']) {
      'PENDING' => 'Chờ thanh toán',
      'CONFIRMED' => 'Chờ nhận',
      'COMPLETED' => 'Đã nhận',
      'EXPIRED' => 'Hết hạn thanh toán',
      'CANCEL_REQUESTED' => 'Chờ xử lý hủy',
      _ => 'Đã hủy',
    };
  }
  if (host) return hostStatus(booking);
  final state = booking['displayStatus'] ?? booking['status'];
  final fulfillment = booking['fulfillmentStage'];
  if (!host && ['EXPIRED', 'CANCELLED', 'REJECTED'].contains(state)) {
    return bookingStates[state]!;
  }
  if (state != 'CANCEL_REQUESTED' &&
      ![
        'PENDING',
        'WAITING_PAYMENT',
        'READY_FOR_ARRIVAL',
      ].contains(fulfillment) &&
      fulfillmentLabels.containsKey(fulfillment)) {
    return fulfillmentLabels[fulfillment]!;
  }
  if (state == 'PENDING' && booking['paymentStage'] == 'AWAITING_ADVANCE') {
    return booking['paymentFullOnly'] == true
        ? 'Chờ thanh toán đủ'
        : 'Chờ thanh toán trước';
  }
  if (state == 'CONFIRMED' && booking['paymentStage'] == 'AWAITING_BALANCE') {
    return 'Chờ thanh toán còn lại';
  }
  return host
      ? _hostBookingState(state)
      : bookingStates[state] ?? state.toString();
}

String bookingReference(Json booking) =>
    '${booking['referenceCode'] ?? booking['code']}';
String? _directMethod(Json entry) => switch (entry['paymentMethod']) {
  'CASH' => 'Tiền mặt',
  'BANK_TRANSFER' => 'Chuyển khoản trực tiếp',
  'OTHER' => 'Hình thức khác',
  _ => null,
};

const entryLabels = {
  'RECEIPT': 'Thu tiền',
  'REFUND_AGREEMENT': 'Thỏa thuận hoàn',
  'REFUND': 'Thực hoàn tiền',
  'REFUND_ADJUSTMENT': 'Điều chỉnh khoản hoàn',
};
String bookingKey({int bytes = 24}) {
  final random = Random.secure();
  return List.generate(
    bytes,
    (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0'),
  ).join();
}

String bookingNow() => DateTime.now().toUtc().toIso8601String().replaceFirst(
  RegExp(r'\.\d+Z$'),
  'Z',
);
String bookingItemKey(Json item) =>
    '${item['kind']}:${item['roomId'] ?? item['slotId'] ?? "${item['serviceId']}:${item['startsAt']}"}';

class _BookingAccess extends StatelessWidget {
  const _BookingAccess({
    required this.api,
    required this.epoch,
    required this.page,
    this.host = false,
  });
  final TourismApi api;
  final int epoch;
  final bool host;
  final Widget Function() page;
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: api,
    builder: (context, _) {
      if (!api.signedIn || api.epoch != epoch || (host && !api.isHousehold)) {
        return Scaffold(
          appBar: AppBar(title: const Text('Đặt chỗ')),
          body: const EmptyPanel(
            'Phiên đã thay đổi. Đăng nhập và mở lại màn hình để tiếp tục.',
          ),
        );
      }
      return page();
    },
  );
}

Future<void> selectBookingItem(
  BuildContext context,
  TourismApi api,
  String kind,
  Json data, {
  String? preferredOfferId,
}) async {
  final result = await Navigator.push<({Json item, int epoch})>(
    context,
    MaterialPageRoute(
      settings: const CustomerFocusRoute(),
      builder: (_) => kind == 'rooms'
          ? _RoomSelection(api: api, data: data)
          : _ServiceSelection(
              api: api,
              data: data,
              preferredOfferId: preferredOfferId,
            ),
    ),
  );
  if (result == null || !context.mounted || api.epoch != result.epoch) return;
  await Navigator.push<void>(
    context,
    MaterialPageRoute(
      settings: const CustomerFocusRoute(),
      builder: (_) => BookingCheckoutPage(
        api: api,
        focusItemKey: bookingItemKey(result.item),
      ),
    ),
  );
}

Future<Json?> pickPrivateTime(
  BuildContext context,
  Json service, {
  DateTime? initial,
}) async {
  final today = bookingToday();
  final last = today.add(const Duration(days: 730));
  final day = await showDatePicker(
    context: context,
    initialDate:
        initial != null && !initial.isBefore(today) && !initial.isAfter(last)
        ? initial
        : today,
    firstDate: today,
    lastDate: last,
    helpText: 'Ngày đón khách riêng',
  );
  if (!context.mounted || day == null) return null;
  final time = await showTimePicker(
    context: context,
    initialTime: const TimeOfDay(hour: 9, minute: 0),
    helpText: 'Giờ bắt đầu',
  );
  if (!context.mounted || time == null) return null;
  final start = DateTime.utc(
    day.year,
    day.month,
    day.day,
    time.hour - 7,
    time.minute,
  );
  if (!start.isAfter(DateTime.now())) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Giờ này đã qua. Hãy chọn giờ khác.')),
    );
    return null;
  }
  final minutes = await showModalBottomSheet<int>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _DirectDuration(
      start: start,
      initial: (service['defaultDurationMinutes'] as num?)?.toInt() ?? 60,
    ),
  );
  if (minutes == null) return null;
  final stop = start.add(Duration(minutes: minutes));
  return {
    'serviceId': service['id'],
    'startsAt': start.toIso8601String(),
    'endsAt': stop.toIso8601String(),
  };
}

String directEndTime(DateTime utc, int minutes) {
  final local = utc.toUtc().add(const Duration(hours: 7));
  final end = local.add(Duration(minutes: minutes));
  final days = DateTime.utc(
    end.year,
    end.month,
    end.day,
  ).difference(DateTime.utc(local.year, local.month, local.day)).inDays;
  return "${end.hour.toString().padLeft(2, '0')}:${end.minute.toString().padLeft(2, '0')}${days == 0
      ? ''
      : days == 1
      ? ' ngày hôm sau'
      : ' sau $days ngày'}";
}

class _DirectDuration extends StatefulWidget {
  const _DirectDuration({required this.start, required this.initial});
  final DateTime start;
  final int initial;
  @override
  State<_DirectDuration> createState() => _DirectDurationState();
}

class _DirectDurationState extends State<_DirectDuration> {
  static const presets = {
    30: '30 phút',
    60: '1 giờ',
    90: '90 phút',
    120: '2 giờ',
  };
  late int minutes = widget.initial;
  late bool custom = !presets.containsKey(minutes);
  @override
  Widget build(BuildContext context) {
    final valid = minutes > 0 && minutes <= 10080;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        16,
        16,
        16,
        16 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Thời lượng', style: hostHeading),
            Wrap(
              spacing: 8,
              children: [
                for (final item in presets.entries)
                  ChoiceChip(
                    label: Text(item.value),
                    selected: !custom && minutes == item.key,
                    onSelected: (_) => setState(() {
                      minutes = item.key;
                      custom = false;
                    }),
                  ),
                ChoiceChip(
                  label: const Text('Tùy chỉnh'),
                  selected: custom,
                  onSelected: (_) => setState(() => custom = true),
                ),
              ],
            ),
            if (custom)
              TextFormField(
                initialValue: minutes.toString(),
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Số phút'),
                onChanged: (v) =>
                    setState(() => minutes = int.tryParse(v) ?? 0),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Text(
                valid
                    ? 'Kết thúc lúc ${directEndTime(widget.start, minutes)}'
                    : 'Chọn từ 1 đến 10.080 phút.',
              ),
            ),
            FilledButton(
              onPressed: valid ? () => Navigator.pop(context, minutes) : null,
              child: const Text('Chọn thời lượng'),
            ),
          ],
        ),
      ),
    );
  }
}

Future<Json?> pickDirectBookingItem(
  BuildContext context,
  TourismApi api,
  String kind,
  Json data,
) async {
  if (!api.isHousehold) return null;
  final epoch = api.epoch;
  final result = await Navigator.push<({Json item, int epoch})>(
    context,
    MaterialPageRoute(
      builder: (_) => _BookingAccess(
        api: api,
        epoch: epoch,
        host: true,
        page: () => kind == 'rooms'
            ? _RoomSelection(api: api, data: data, direct: true)
            : _ServiceSelection(api: api, data: data, direct: true),
      ),
    ),
  );
  if (result == null || !context.mounted || api.epoch != epoch) return null;
  return result.item;
}

Future<int> _checkDirectBookingItem(
  TourismApi api,
  int? epoch,
  Json item,
) async {
  if (!api.isHousehold || epoch != api.epoch) {
    throw const ApiFailure('SESSION_CHANGED');
  }
  await api.request(
    'POST',
    '/households/me/bookings/offline/quote',
    body: {
      'items': [item],
    },
  );
  if (!api.isHousehold || epoch != api.epoch) {
    throw const ApiFailure('SESSION_CHANGED');
  }
  return api.epoch;
}

Future<bool> _signInToCart(BuildContext context, TourismApi api) async {
  if (api.signedIn) return true;
  final action = await showModalBottomSheet<String>(
    context: context,
    showDragHandle: true,
    builder: (context) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Đăng nhập để thêm vào giỏ',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            const Text(
              'Lịch và số khách bạn đã chọn sẽ được giữ trên màn hình này.',
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => Navigator.pop(context, 'login'),
              child: const Text('Đăng nhập'),
            ),
            OutlinedButton(
              onPressed: () => Navigator.pop(context, 'register'),
              child: const Text('Tạo tài khoản'),
            ),
          ],
        ),
      ),
    ),
  );
  if (action == null || !context.mounted) return false;
  await openAuthentication(context, api, register: action == 'register');
  return context.mounted && api.signedIn;
}

Future<int?> _addSelectedItem(
  BuildContext context,
  TourismApi api,
  int? ownerEpoch,
  Json listing,
  String title,
  Json item, {
  Json? service,
  Json? replaceRow,
}) async {
  if (ownerEpoch != null && ownerEpoch != api.epoch) {
    throw const ApiFailure('SESSION_CHANGED');
  }
  if (!await _signInToCart(context, api) || !context.mounted) return null;
  final epoch = api.epoch;
  final householdId = listing['householdId'].toString();
  final quote = await api.request(
    'POST',
    '/bookings/quote',
    body: {
      'householdId': householdId,
      'items': [item],
    },
  );
  if (!context.mounted) return null;
  if (epoch != api.epoch) throw const ApiFailure('SESSION_CHANGED');
  api.addBookingItem(
    householdId,
    title,
    item,
    householdName: listing['householdName'] as String?,
    service: service == null
        ? null
        : {
            ...service,
            'quotedItem': records(object(quote['quote'])['items']).firstOrNull,
          },
    replaceRow: replaceRow,
  );
  return epoch;
}

class _RoomSelection extends StatefulWidget {
  const _RoomSelection({
    required this.api,
    required this.data,
    this.replaceRow,
    this.direct = false,
  });

  final TourismApi api;
  final Json data;
  final Json? replaceRow;
  final bool direct;

  @override
  State<_RoomSelection> createState() => _RoomSelectionState();
}

class _RoomSelectionState extends State<_RoomSelection>
    with RefreshOnChanges<_RoomSelection> {
  late final today = bookingToday();
  late DateTimeRange dates;
  late final int? ownerEpoch;
  int participants = 1;
  bool pickingEnd = false;
  int calendarVersion = 0;
  bool saving = false, invalidRange = false;
  Object? error;
  late Future<Json> availability;
  late Json room = widget.data;
  late Future<List<Json>> choices;
  int get capacity => (room['maxGuests'] as num?)?.toInt() ?? 1000;

  Future<List<Json>> loadRooms() async {
    final initial = widget.data;
    final placeId = initial['placeId'] ?? object(initial['place'])['id'];
    final household = initial['householdId'];
    if (widget.direct || household == null) return [initial];
    final rooms = <String, Json>{initial['id'].toString(): initial};
    for (var page = 1; ; page++) {
      final pageData = await widget.api.request(
        'GET',
        '/public/rooms',
        authenticated: false,
        query: {
          'householdId': household,
          if (placeId != null) 'placeId': placeId,
          'page': page,
          'pageSize': 20,
        },
      );
      final results = records(pageData['items']);
      for (final row in results) {
        final place = row['placeId'] ?? object(row['place'])['id'];
        if (row['householdId'] == household && place == placeId) {
          rooms[row['id'].toString()] = row;
        }
      }
      if (results.isEmpty || page * 20 >= (pageData['total'] as num? ?? 0))
        break;
    }
    return rooms.values.toList();
  }

  void changeRoom(Json next) {
    if (saving || room['id'] == next['id']) return;
    setState(() {
      room = next;
      error = null;
      availability = checkRoom();
    });
  }

  Widget roomPicker() => FutureBuilder<List<Json>>(
    future: choices,
    builder: (context, result) {
      final rows = result.data ?? [room];
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text('Chọn loại phòng', style: _checkoutHeading),
              ),
              TextButton(
                onPressed: () => showModalBottomSheet<void>(
                  context: context,
                  showDragHandle: true,
                  isScrollControlled: true,
                  builder: (context) => SafeArea(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            room['title'].toString(),
                            style: _checkoutHeading,
                          ),
                          const SizedBox(height: 12),
                          PublicGallery(
                            api: widget.api,
                            endpoint: '/public/rooms/${room['id']}/images',
                          ),
                          const SizedBox(height: 12),
                          Text(room['body']?.toString() ?? ''),
                          if (room['checkInTime'] != null)
                            Text(
                              'Nhận phòng ${room['checkInTime']} · Trả phòng ${room['checkOutTime']}',
                            ),
                          for (final amenity in [
                            ...?object(room['details'])['amenities'] as List?,
                            ...?object(room['details'])['houseRules'] as List?,
                          ])
                            Text('• $amenity'),
                        ],
                      ),
                    ),
                  ),
                ),
                child: const Text('Xem chi tiết phòng ›'),
              ),
            ],
          ),
          if (result.connectionState == ConnectionState.waiting)
            const LinearProgressIndicator(),
          if (result.hasError)
            TextButton(
              onPressed: () => setState(() {
                choices = loadRooms();
              }),
              child: const Text('Tải lại danh sách phòng'),
            ),
          for (final choice in rows)
            Builder(
              builder: (context) {
                final active = choice['id'] == room['id'];
                final tooSmall =
                    participants > (choice['maxGuests'] as num? ?? 1000);
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Material(
                    color: active ? const Color(0xfff9fffc) : Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                      side: BorderSide(
                        color: active ? _bookingGreen : const Color(0xffdce5ef),
                        width: active ? 1.8 : 1,
                      ),
                    ),
                    child: Semantics(
                      selected: active,
                      button: true,
                      label: "Chọn ${choice['title']}",
                      child: InkWell(
                        borderRadius: BorderRadius.circular(16),
                        onTap: saving ? null : () => changeRoom(choice),
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Row(
                            children: [
                              _BookingThumb(widget.api, {
                                'roomId': choice['id'],
                              }, key: ValueKey(choice['id'])),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      choice['title'].toString(),
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    Text(
                                      'Tối đa ${choice['maxGuests']} khách',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: _bookingMuted,
                                      ),
                                    ),
                                    if (tooSmall)
                                      const Text(
                                        'Vượt sức chứa',
                                        style: TextStyle(
                                          color: Color(0xffa64229),
                                          fontSize: 12,
                                        ),
                                      ),
                                    if (choice['nightlyPriceVnd']
                                        case final int price)
                                      Text(
                                        '${money(price)}/đêm',
                                        style: const TextStyle(
                                          fontSize: 14,
                                          color: _bookingGreen,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                              Icon(
                                active
                                    ? Icons.radio_button_checked
                                    : Icons.radio_button_unchecked,
                                color: active ? _bookingGreen : _bookingMuted,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              },
            ),
        ],
      );
    },
  );

  @override
  void initState() {
    super.initState();
    ownerEpoch = widget.api.signedIn ? widget.api.epoch : null;
    final previous = object(widget.replaceRow?['payload']);
    final start = DateTime.tryParse('${previous['checkInDate']}');
    final end = DateTime.tryParse('${previous['checkOutDate']}');
    dates = start != null && end != null && !start.isBefore(today)
        ? DateTimeRange(start: start, end: end)
        : DateTimeRange(
            start: today.add(Duration(days: widget.direct ? 0 : 1)),
            end: today.add(Duration(days: widget.direct ? 1 : 2)),
          );
    participants = (previous['participants'] as num?)?.toInt() ?? 1;
    choices = loadRooms();
    availability = checkRoom();
    watchChanges(widget.api, {'availability'}, () async {
      setState(() {
        availability = checkRoom();
      });
      await availability;
    }, ready: () => !saving);
  }

  Future<Json> checkRoom() => participants > capacity
      ? Future.value({'available': false, 'reason': 'CAPACITY'})
      : widget.api.request(
          'GET',
          '/public/rooms/${room['id']}/availability',
          authenticated: false,
          query: {
            'checkInDate': calendarDay(dates.start),
            'checkOutDate': calendarDay(dates.end),
            'guests': participants,
          },
        );

  Future<void> changeDates() async {
    final range = await showDateRangePicker(
      context: context,
      firstDate: today,
      lastDate: today.add(const Duration(days: 730)),
      initialDateRange: dates,
      helpText: 'Chọn ngày nhận và trả phòng',
      fieldStartLabelText: 'Ngày nhận phòng',
      fieldEndLabelText: 'Ngày trả phòng',
      saveText: 'Xem phòng trống',
      selectableDayPredicate: (date, start, end) {
        if (start == null || end != null || date.isBefore(start)) return true;
        final nights = DateTime.utc(
          date.year,
          date.month,
          date.day,
        ).difference(DateTime.utc(start.year, start.month, start.day)).inDays;
        return nights > 0 && nights <= 365;
      },
    );
    if (range == null || !mounted) return;
    final nights = DateTime.utc(range.end.year, range.end.month, range.end.day)
        .difference(
          DateTime.utc(range.start.year, range.start.month, range.start.day),
        )
        .inDays;
    if (nights < 1 || nights > 365) {
      setState(() => invalidRange = true);
      return;
    }
    setState(() {
      dates = range;
      pickingEnd = false;
      calendarVersion++;
      invalidRange = false;
      error = null;
      availability = checkRoom();
    });
  }

  Future<void> add() async {
    setState(() {
      saving = true;
      error = null;
    });
    final item = <String, dynamic>{
      'kind': 'ROOM',
      'roomId': room['id'],
      'checkInDate': calendarDay(dates.start),
      'checkOutDate': calendarDay(dates.end),
      'participants': participants,
    };
    try {
      final epoch = widget.direct
          ? await _checkDirectBookingItem(widget.api, ownerEpoch, item)
          : await _addSelectedItem(
              context,
              widget.api,
              ownerEpoch,
              room,
              room['title'].toString(),
              item,
              replaceRow: widget.replaceRow,
            );
      if (epoch != null && mounted) {
        Navigator.pop(context, (item: item, epoch: epoch));
      }
    } catch (failure) {
      if (mounted) {
        setState(() {
          error = failure;
          if (failure is ApiFailure &&
              failure.code == 'AVAILABILITY_CONFLICT') {
            availability = checkRoom();
          }
        });
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final localizations = MaterialLocalizations.of(context);
    return FutureBuilder<Json>(
      future: availability,
      builder: (context, snapshot) {
        final checking = snapshot.connectionState != ConnectionState.done;
        final available = !checking && snapshot.data?['available'] == true;
        return Scaffold(
          appBar: AppBar(
            centerTitle: true,
            title: Text(widget.direct ? 'Chọn lịch ở' : 'Đặt phòng'),
          ),
          body: Center(
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: widget.direct ? double.infinity : 740,
              ),
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (!widget.direct) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Row(
                          children: [
                            _BookingThumb(widget.api, {
                              'roomId': room['id'],
                            }, key: ValueKey(room['id'])),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (room['householdName'] ?? room['title'])
                                        .toString(),
                                    style: _checkoutHeading,
                                  ),
                                  const SizedBox(height: 4),
                                  Row(
                                    children: [
                                      const Icon(
                                        Icons.location_on,
                                        size: 16,
                                        color: _bookingGreen,
                                      ),
                                      const SizedBox(width: 4),
                                      Expanded(
                                        child: Text(
                                          (object(
                                                    object(
                                                      room['place'],
                                                    )['details'],
                                                  )['locality'] ??
                                                  object(
                                                    room['place'],
                                                  )['title'] ??
                                                  room['title'])
                                              .toString(),
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: _bookingMuted,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              tooltip: 'Chọn khoảng ngày khác',
                              onPressed: saving ? null : changeDates,
                              icon: const Icon(
                                Icons.calendar_month_outlined,
                                color: _bookingGreen,
                                size: 22,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    _StayCalendar(
                      key: ValueKey(calendarVersion),
                      today: today,
                      range: dates,
                      enabled: !saving,
                      available: checking
                          ? null
                          : snapshot.data?['available'] as bool?,
                      onPending: (v) => setState(() => pickingEnd = v),
                      onSelect: (range) => setState(() {
                        dates = range;
                        error = null;
                        pickingEnd = false;
                        invalidRange = false;
                        availability = checkRoom();
                      }),
                    ),
                  ] else ...[
                    Text(
                      widget.data['title'].toString(),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (widget.direct || pickingEnd)
                    BookingDateButton(
                      label: pickingEnd
                          ? 'Chọn khoảng ngày khác'
                          : '${localizations.formatShortDate(dates.start)} → ${localizations.formatShortDate(dates.end)}',
                      onPressed: saving ? null : changeDates,
                    ),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 4,
                      ),
                      child: BookingCount(
                        animate: !widget.direct,
                        label: 'Số khách ở phòng',
                        value: participants,
                        max: min(1000, capacity),
                        onChanged: saving
                            ? null
                            : (value) => setState(() {
                                participants = value;
                                error = null;
                                availability = checkRoom();
                              }),
                      ),
                    ),
                  ),
                  if (!widget.direct && available && !pickingEnd)
                    const Text(
                      'Phòng còn trống theo lịch đã chọn.',
                      style: TextStyle(fontSize: 12, color: _bookingGreen),
                    ),
                  if (!widget.direct) roomPicker(),
                  if (!pickingEnd) ...[
                    const SizedBox(height: 12),
                    if (invalidRange)
                      const Notice(
                        'Chọn ít nhất một đêm và tối đa 365 đêm.',
                        error: true,
                      ),
                    if (checking) const LinearProgressIndicator(),
                    if (!checking && snapshot.hasError) ...[
                      ErrorPanel(snapshot.error!),
                      TextButton(
                        onPressed: () => setState(() {
                          availability = checkRoom();
                        }),
                        child: const Text('Kiểm tra lại'),
                      ),
                    ] else if (!checking && available && widget.direct)
                      const Notice('Phòng còn trống theo lịch đã chọn.')
                    else if (!checking && !available)
                      Notice(switch (snapshot.data?['reason']) {
                        'CAPACITY' => 'Số khách vượt sức chứa của phòng. Hãy giảm số khách hoặc chọn phòng khác.',
                        'PAST' => 'Giờ nhận phòng đã qua. Hãy chọn ngày khác.',
                        _ => 'Phòng không còn trống trong khoảng này. Hãy đổi ngày hoặc chọn phòng khác.',
                      }),
                    if (!widget.direct &&
                        available &&
                        room['nightlyPriceVnd'] is int)
                      Text(
                        '${_stayNights(dates.start, dates.end)} đêm · Tạm tính ${money(_stayNights(dates.start, dates.end) * (room['nightlyPriceVnd'] as int))}',
                        style: _checkoutHeading,
                      ),
                  ],
                  if (error != null) ErrorPanel(error!),
                ],
              ),
            ),
          ),
          bottomNavigationBar: SafeArea(
            minimum: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: FilledButton(
              onPressed: !pickingEnd && available && !invalidRange && !saving
                  ? add
                  : null,
              child: Text(
                saving
                    ? 'Đang kiểm tra…'
                    : widget.replaceRow == null
                    ? widget.direct
                          ? 'Thêm phòng'
                          : 'Thêm vào giỏ'
                    : 'Lưu lịch mới',
              ),
            ),
          ),
        );
      },
    );
  }
}

class _ServiceSelection extends StatefulWidget {
  const _ServiceSelection({
    required this.api,
    required this.data,
    this.replaceRow,
    this.direct = false,
    this.preferredOfferId,
  });
  final TourismApi api;
  final Json data;
  final Json? replaceRow;
  final bool direct;
  final String? preferredOfferId;

  @override
  State<_ServiceSelection> createState() => _ServiceSelectionState();
}

class _ServiceSelectionState extends State<_ServiceSelection>
    with RefreshOnChanges<_ServiceSelection> {
  late final today = bookingToday();
  late final int? ownerEpoch;
  late int participants;
  DateTime? selectedDay;
  late DateTime periodStart = today;
  bool monthView = false;
  String? preferredOfferId;
  DateTime get periodEnd => monthView
      ? DateTime(periodStart.year, periodStart.month + 1, 0)
      : periodStart.add(const Duration(days: 6));
  late Future<Json> slots;
  Json? selectedSlot, selectedOffer, privateTime;
  int units = 1;
  final quantities = <String, int>{};
  late final dietary = TextEditingController(
    text: object(widget.replaceRow?['payload'])['dietaryNotes']?.toString(),
  );
  bool saving = false;
  Object? error;

  Timer? _slotClock;
  bool _bankTransferReady = false;
  bool _refreshingSlots = false;
  int _slotClockTicks = 0;

  @override
  void initState() {
    super.initState();
    ownerEpoch = widget.api.signedIn ? widget.api.epoch : null;
    final item = object(widget.replaceRow?['payload']);
    preferredOfferId = widget.preferredOfferId ?? item['offerId']?.toString();
    final initialOffer = records(widget.data['offers'])
        .where((o) => o['id']?.toString() == preferredOfferId)
        .firstOrNull;
    participants =
        (item['participants'] as num?)?.toInt() ??
        (initialOffer?['minParticipants'] as num?)?.toInt() ??
        1;
    final oldStart = DateTime.tryParse(
      '${object(widget.data['selectedSlot'])['startsAt']}',
    );
    if (oldStart != null) {
      final local = oldStart.toUtc().add(const Duration(hours: 7));
      final day = DateTime(local.year, local.month, local.day);
      if (!day.isBefore(today)) {
        selectedDay = day;
        periodStart = day;
      }
    }
    loadSlots(previous: item);
    if (!widget.direct) {
      _slotClock = Timer.periodic(const Duration(seconds: 15), (_) {
        if (mounted &&
            !saving &&
            (ModalRoute.of(context)?.isCurrent ?? false)) {
          setState(() {});
          if (++_slotClockTicks % 2 == 0) unawaited(refreshPublicSlots());
        }
      });
    }
    watchChanges(widget.api, {'availability'}, () async {
      setState(() {
        final previous = selectedItem();
        clearSelection();
        loadSlots(previous: previous);
      });
      await slots;
    }, ready: () => !saving);
  }

  Future<Json> findSlots() async {
    final start = widget.direct ? selectedDay ?? today : periodStart;
    final end = widget.direct
        ? selectedDay ?? today.add(const Duration(days: 6))
        : periodEnd;
    final people = participants;
    final options = records(widget.data['offers']);
    final neededUnits = <int>{
      1,
      if (!widget.direct)
        for (final offer in options)
          if (offer['pricingType'] == 'PER_UNIT' &&
              (preferredOfferId == null ||
                  offer['id'].toString() == preferredOfferId))
            minimumUnits(offer),
    };
    final combined = <String, Json>{};
    var bankTransferAvailable = false;
    for (final unitCount in neededUnits) {
      var page = 1;
      while (true) {
        final result = await widget.api.request(
          'GET',
          '/public/services/${widget.data['id']}/slots',
          authenticated: false,
          query: {
            'from': '${calendarDay(start)}T00:00:00+07:00',
            'to': '${calendarDay(end)}T23:59:59+07:00',
            'participants': people,
            'units': unitCount,
            'pageSize': 100,
            'page': page,
          },
        );
        bankTransferAvailable = result['bankTransferAvailable'] == true;
        for (final slot in records(result['items'])) {
          if (widget.direct && hasStarted(slot)) continue;
          final key = slot['id'].toString();
          final entry = combined.putIfAbsent(
            key,
            () => {
              ...slot,
              'offers': <Json>[],
              'directPublicBooking': result['directPublicBooking'] == true,
            },
          );
          final own = entry['offers'] as List<Json>;
          for (final current in records(slot['offers'])) {
            final offer = options
                .where((o) => o['id'] == current['offerId'])
                .firstOrNull;
            if (offer == null) continue;
            final requiredUnits = widget.direct
                ? 1
                : offer['pricingType'] == 'PER_UNIT'
                ? (people +
                          max(
                            1,
                            (offer['participantsPerUnit'] as num?)?.toInt() ??
                                1,
                          ) -
                          1) ~/
                      max(
                        1,
                        (offer['participantsPerUnit'] as num?)?.toInt() ?? 1,
                      )
                : 1;
            if (requiredUnits == unitCount) own.add(current);
          }
        }
        if (page * 100 >= ((result['total'] as num?) ?? 0)) break;
        page++;
      }
    }
    final items = combined.values.toList()
      ..sort(
        (a, b) => a['startsAt'].toString().compareTo(b['startsAt'].toString()),
      );
    return {
      'items': items,
      'total': items.length,
      'bankTransferAvailable': bankTransferAvailable,
    };
  }

  @override
  void dispose() {
    _slotClock?.cancel();
    dietary.dispose();
    super.dispose();
  }

  Future<void> refreshPublicSlots() async {
    if (_refreshingSlots) return;
    final current = slots;
    _refreshingSlots = true;
    try {
      final result = await findSlots();
      if (!mounted || saving || !identical(current, slots)) return;
      final selectedId = selectedSlot?['id'];
      final offerId = selectedOffer?['id'];
      setState(() {
        _bankTransferReady = result['bankTransferAvailable'] == true;
        slots = Future.value(result);
        final replacement = records(result['items'])
            .where((row) => row['id'] == selectedId)
            .firstOrNull;
        if (selectedId != null) {
          if (replacement == null ||
              hasStarted(replacement) ||
              !records(replacement['offers']).any(
                (offer) =>
                    offer['offerId'] == offerId && offer['available'] == true,
              )) {
            clearSelection();
          } else {
            selectedSlot = replacement;
          }
        }
      });
    } catch (_) {
      // Keep viewing the last schedule. The quote still checks live availability.
    } finally {
      _refreshingSlots = false;
    }
  }

  void loadSlots({Json? previous}) {
    final request = slots = findSlots();
    if (previous?['slotId'] == null) return;
    unawaited(
      request.then((result) {
        if (!mounted || !identical(request, slots)) return;
        final slot = records(result['items'])
            .where((slot) => slot['id'] == previous!['slotId'])
            .firstOrNull;
        final offer = records(widget.data['offers'])
            .where((offer) => offer['id'] == previous!['offerId'])
            .firstOrNull;
        if (slot == null || offer == null) return;
        final current = records(slot['offers'])
            .where((option) => option['offerId'] == offer['id'])
            .firstOrNull;
        if (current != null && !hasStarted(slot) && canChoose(current, offer)) {
          choose(slot, offer, previous: previous);
        }
      }, onError: (Object _) {}),
    );
  }

  void clearSelection() {
    selectedSlot = null;
    selectedOffer = null;
    units = 1;
    quantities.clear();
    error = null;
  }

  void selectDay(DateTime? value) => setState(() {
    privateTime = null;
    selectedDay = value;
    clearSelection();
    if (widget.direct ||
        value == null ||
        value.isBefore(periodStart) ||
        value.isAfter(periodEnd)) {
      if (!widget.direct) {
        periodStart = value ?? today;
        if (monthView) {
          periodStart = DateTime(periodStart.year, periodStart.month);
        }
      }
      slots = findSlots();
    }
  });

  Future<void> changeDate() async {
    final day = await showDatePicker(
      context: context,
      initialDate: selectedDay ?? today,
      firstDate: today,
      lastDate: today.add(const Duration(days: 730)),
      helpText: 'Chọn ngày trải nghiệm',
      fieldLabelText: 'Ngày trải nghiệm',
    );
    if (day != null && mounted) selectDay(day);
  }

  int minimumUnits(Json offer) {
    if (offer['pricingType'] != 'PER_UNIT') return 1;
    final perUnit = max(
      1,
      (offer['participantsPerUnit'] as num?)?.toInt() ?? 1,
    );
    return (participants + perUnit - 1) ~/ perUnit;
  }

  int maximumUnits(Json offer) =>
      (offer['maxUnits'] as num?)?.toInt() ?? 100000;

  bool canChoose(Json current, Json offer) =>
      current['available'] == true ||
      (widget.direct &&
          offer['pricingType'] == 'PER_UNIT' &&
          minimumUnits(offer) > 1 &&
          minimumUnits(offer) <= maximumUnits(offer) &&
          participants >= ((offer['minParticipants'] as num?) ?? 1) &&
          participants <= ((current['remainingCapacity'] as num?) ?? 0));

  bool hasStarted(Json slot) =>
      DateTime.tryParse('${slot['startsAt']}')?.isAfter(DateTime.now()) ==
      false;

  bool hasEnded(Json slot) =>
      DateTime.tryParse('${slot['endsAt']}')?.isAfter(DateTime.now()) == false;

  bool canRequestHold(Json slot) {
    if (slot['directPublicBooking'] == true) return true;
    final cutoff = DateTime.tryParse('${slot['holdRequestUntil']}');
    return cutoff == null || !DateTime.now().isAfter(cutoff);
  }

  bool canTransfer(Json current, Json offer, bool bankTransferAvailable) =>
      bankTransferAvailable &&
      (((current['unitPriceVnd'] as num?) ?? 0) > 0 ||
          records(offer['addons'])
              .any((addon) => ((addon['unitPriceVnd'] as num?) ?? 0) > 0));

  bool get selectedCanBook {
    final slot = selectedSlot;
    final offer = selectedOffer;
    if (slot == null || offer == null) return false;
    if (widget.direct) return true;
    final current = records(slot['offers'])
        .where((option) => option['offerId'] == offer['id'])
        .firstOrNull;
    return current != null &&
        !hasStarted(slot) &&
        (canRequestHold(slot) ||
            canTransfer(current, offer, _bankTransferReady));
  }

  Future<void> requestPrivateTime() async {
    if (!widget.api.signedIn) await openAuthentication(context, widget.api);
    if (!mounted || !widget.api.signedIn) return;
    await sendCustomerQuestion(
      context,
      widget.api,
      householdId: widget.data['householdId'].toString(),
      serviceId: widget.data['id'].toString(),
      participants: participants,
    );
  }

  void changeParticipantCount(int value) => setState(() {
    final previous = selectedItem();
    participants = value;
    clearSelection();
    loadSlots(previous: previous);
  });

  Widget slotNotice(Json slot, List<Json> options, Map<dynamic, Json> offers) {
    if (hasStarted(slot)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Notice(
            'Buổi phục vụ đang diễn ra. Liên hệ hộ để hỏi khả năng tham gia.',
            error: true,
          ),
          TextButton.icon(
            onPressed: () => openChat(
              context,
              widget.api,
              'SERVICE',
              widget.data['id'].toString(),
            ),
            icon: const Icon(Icons.chat_bubble_outline),
            label: const Text('Liên hệ hộ'),
          ),
        ],
      );
    }
    final available = options
        .where((option) => canChoose(option, offers[option['offerId']]!))
        .toList();
    final remaining = options.fold<int>(
      0,
      (count, option) =>
          max(count, (option['remainingCapacity'] as num?)?.toInt() ?? 0),
    );
    if (available.isEmpty) {
      final reason = options
          .map((option) => option['unavailableReason'])
          .toSet();
      if (reason.contains('EXCLUSIVE_BOOKED')) {
        return const Notice(
          'Đã được đặt riêng. Vui lòng chọn buổi khác.',
          error: true,
        );
      }
      if (reason.length == 1 && reason.first == 'EXCLUSIVE_UNAVAILABLE') {
        return const Notice(
          'Buổi đã có khách đặt ghép nên không thể đặt riêng. Hãy chọn cách đặt khác hoặc chọn buổi khác.',
          error: true,
        );
      }
      if (reason.length == 1 && reason.first == 'RENTAL_UNAVAILABLE') {
        final unitsLeft = options.fold<int>(
          0,
          (count, option) =>
              max(count, (option['remainingUnits'] as num?)?.toInt() ?? 0),
        );
        final label =
            offers[options.first['offerId']]?['unitLabel'] ?? 'thiết bị';
        return Notice(
          unitsLeft == 0
              ? 'Đã hết $label cho thời gian này. Vui lòng chọn giờ khác.'
              : 'Chỉ còn $unitsLeft $label trong thời gian này.',
          error: true,
        );
      }
      if (reason.length == 1 && reason.first == 'EQUIPMENT_UNAVAILABLE') {
        return const Notice(
          'Không đủ dụng cụ cho lựa chọn này. Hãy chọn khung giờ khác hoặc liên hệ hộ.',
          error: true,
        );
      }
      if (remaining == 0) {
        return const Notice(
          'Hết chỗ. Buổi này đã hết chỗ. Vui lòng chọn khung giờ khác.',
          error: true,
        );
      }
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Notice(
            'Không đủ sức chứa cho lựa chọn hiện tại. Còn tối đa $remaining chỗ. Điều chỉnh số khách hoặc gửi yêu cầu riêng.',
            error: true,
          ),
          if (remaining < participants)
            TextButton(
              onPressed: saving
                  ? null
                  : () => changeParticipantCount(remaining),
              child: Text('Đổi thành $remaining khách'),
            ),
          TextButton.icon(
            onPressed: saving ? null : requestPrivateTime,
            icon: const Icon(Icons.edit_calendar_outlined),
            label: const Text('Gửi yêu cầu riêng'),
          ),
        ],
      );
    }
    final transfer = available.any(
      (option) =>
          canTransfer(option, offers[option['offerId']]!, _bankTransferReady),
    );
    if (slot['directPublicBooking'] == true) {
      return Notice(
        transfer
            ? 'Có thể đặt ngay và thanh toán qua VietQR hoặc thanh toán với hộ.'
            : 'Có thể xác nhận đặt chỗ ngay và thanh toán với hộ.',
      );
    }
    final hold = canRequestHold(slot);
    if (hold) {
      return Notice(
        transfer
            ? 'Có thể gửi yêu cầu giữ chỗ hoặc đặt ngay qua VietQR.'
            : 'Có thể gửi yêu cầu giữ chỗ và thanh toán với hộ.',
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Notice(
          transfer
              ? 'Sắp bắt đầu. Đã qua thời hạn gửi yêu cầu giữ chỗ. Bạn vẫn có thể đặt ngay qua VietQR.'
              : 'Sắp bắt đầu. Đã qua thời hạn gửi yêu cầu giữ chỗ. Vui lòng chọn giờ khác hoặc liên hệ hộ.',
          error: true,
        ),
        if (!transfer)
          TextButton.icon(
            onPressed: () => openChat(
              context,
              widget.api,
              'SERVICE',
              widget.data['id'].toString(),
            ),
            icon: const Icon(Icons.chat_bubble_outline),
            label: const Text('Liên hệ hộ'),
          ),
      ],
    );
  }

  void choose(Json slot, Json offer, {Json? previous}) => setState(() {
    final values = previous ?? object(widget.replaceRow?['payload']);
    clearSelection();
    selectedSlot = slot;
    selectedOffer = offer;
    units = minimumUnits(offer);
    if (offer['pricingType'] == 'PER_UNIT' &&
        values['offerId'] == offer['id']) {
      units = ((values['units'] as num?)?.toInt() ?? units).clamp(
        units,
        maximumUnits(offer),
      );
    }
    if (values['offerId'] == offer['id']) {
      for (final addon in records(offer['addons'])) {
        final entry = records(values['addons'])
            .where((item) => item['key'] == addon['key'])
            .firstOrNull;
        if (entry != null) {
          quantities[addon['key'].toString()] = (entry['quantity'] as num)
              .toInt()
              .clamp(0, (addon['maxQuantity'] as num?)?.toInt() ?? 100000);
        }
      }
    }
  });

  Json selectedItem() => {
    'kind': 'SERVICE',
    if (widget.direct && selectedSlot?['private'] == true)
      ...privateTime!
    else
      'slotId': selectedSlot?['id'],
    'offerId': selectedOffer?['id'],
    'participants': participants,
    'units': units,
    'addons': [
      for (final entry in quantities.entries)
        if (entry.value > 0) {'key': entry.key, 'quantity': entry.value},
    ],
    if (selectedOffer?['mealMode'] != null && dietary.text.trim().isNotEmpty)
      'dietaryNotes': dietary.text.trim(),
  };

  Future<void> add() async {
    if (!selectedCanBook) return;
    final slot = selectedSlot!, offer = selectedOffer!;
    if (offer['mealMode'] == 'MENU' &&
        !quantities.values.any((quantity) => quantity > 0)) {
      setState(() => error = const ApiFailure('MEAL_SELECTION_INVALID'));
      return;
    }
    final item = selectedItem();
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final epoch = widget.direct
          ? await _checkDirectBookingItem(widget.api, ownerEpoch, item)
          : await _addSelectedItem(
              context,
              widget.api,
              ownerEpoch,
              widget.data,
              widget.data['title'].toString(),
              item,
              service: {
                ...widget.data,
                'selectedSlot': {
                  'startsAt': slot['startsAt'],
                  'endsAt': slot['endsAt'],
                },
              },
              replaceRow: widget.replaceRow,
            );
      if (epoch != null && mounted) {
        Navigator.pop(context, (item: item, epoch: epoch));
      }
    } catch (failure) {
      if (mounted) {
        setState(() {
          error = failure;
          if (failure is ApiFailure &&
              failure.code == 'AVAILABILITY_CONFLICT') {
            clearSelection();
            error = failure;
            slots = findSlots();
          }
        });
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  final _daysKey = GlobalKey();
  Widget slotOption(
    Json slot,
    Json current,
    Json offer, {
    bool bookable = true,
  }) {
    final active =
        selectedSlot?['id'] == slot['id'] &&
        selectedOffer?['id'] == offer['id'];
    final chooseable = bookable && canChoose(current, offer);
    final period = const {
      'HOUR': 'giờ',
      'DAY': 'ngày',
      'TRIP': 'chuyến',
    }[offer['rentalPeriod']];
    final labelUnit = [
      offer['unitLabel'],
      if (period != null) period,
    ].join('/');
    final remaining = current['remainingUnits'] as int?;
    final rate = current['unitPriceVnd'] as num;
    final addons = records(offer['addons']);
    final mealMode = offer['mealMode'];
    final exclusive = offer['participationMode'] == 'EXCLUSIVE';
    final unavailable = switch (current['unavailableReason']) {
      'EXCLUSIVE_BOOKED' => 'Đã được đặt riêng',
      'EXCLUSIVE_UNAVAILABLE' => 'Đã có khách đặt ghép',
      _ when participants < ((offer['minParticipants'] as num?) ?? 1) =>
        'Cần ít nhất ${offer['minParticipants']} khách',
      _ => 'Không đủ chỗ cho lựa chọn này',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (!widget.direct)
          Material(
            color: active ? const Color(0xFFE5EDE6) : Colors.transparent,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: BorderSide(
                color: active
                    ? const Color(0xFF0C503E)
                    : const Color(0xFFE1E6E0),
              ),
            ),
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: chooseable && !active && !saving
                  ? () => choose(slot, offer)
                  : null,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      active ? Icons.check_circle_outline : Icons.access_time,
                      color: chooseable ? const Color(0xFF0C503E) : Colors.grey,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            offer['name'].toString(),
                            style: const TextStyle(fontWeight: FontWeight.w500),
                          ),
                          Text(
                            mealMode == 'MENU' && rate == 0
                                ? 'Tính theo món'
                                : '${money(rate.toInt())} / $labelUnit${mealMode == 'MENU' ? ' + giá món' : ''}',
                          ),
                          Text(
                            chooseable
                                ? remaining == null
                                      ? slot['remainingSeats'] != null &&
                                                slot['remainingSeats'] !=
                                                    current['remainingCapacity']
                                            ? "Còn ${slot['remainingSeats']} chỗ · Tối đa ${current['remainingCapacity']} khách/lần"
                                            : 'Còn ${current['remainingCapacity']} chỗ'
                                      : 'Còn $remaining ${offer['unitLabel']}'
                                : unavailable,
                            style: TextStyle(
                              color: chooseable
                                  ? const Color(0xFF0C503E)
                                  : const Color(0xFFA12D27),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (chooseable)
                      Text(
                        active ? 'Đã chọn' : 'Chọn',
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          color: Color(0xFF0C503E),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          )
        else
          ListTile(
            contentPadding: EdgeInsets.zero,
            enabled: chooseable && !saving,
            selected: active,
            onTap: chooseable && !active && !saving
                ? () => choose(slot, offer)
                : null,
            leading:
                slot['private'] == true &&
                    records(widget.data['offers']).length == 1
                ? null
                : Icon(
                    active
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                  ),
            title: Text(
              mealMode == 'MENU' && rate == 0
                  ? '${offer['name']} · Tính theo món'
                  : '${offer['name']} · ${money(rate.toInt())} / $labelUnit${mealMode == 'MENU' ? ' + giá món' : ''}',
            ),
            subtitle: Text(
              chooseable
                  ? slot['private'] == true
                        ? 'Kiểm tra chỗ khi thêm dịch vụ'
                        : 'Còn ${current['remainingCapacity']} chỗ'
                  : unavailable,
            ),
            trailing: active
                ? null
                : TextButton(
                    onPressed: chooseable && !active && !saving
                        ? () => choose(slot, offer)
                        : null,
                    child: Text(active ? 'Đã chọn' : 'Chọn'),
                  ),
          ),
        if (chooseable && exclusive)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 6),
            child: Text('Phục vụ riêng cho nhóm của bạn trong buổi này.'),
          ),
        if (active) ...[
          if (object(offer['terms'])['scopeDescription'] case final String scope
              when scope.isNotEmpty &&
                  scope != 'Tính tiền theo các món khách chọn.' &&
                  scope != 'Tính tiền theo món đã chọn.')
            Padding(padding: const EdgeInsets.only(top: 8), child: Text(scope)),
          if (offer['pricingType'] == 'PER_UNIT')
            BookingCount(
              animate: !widget.direct,
              label: 'Số ${offer['unitLabel'] ?? 'đơn vị'} muốn thuê',
              value: units,
              min: minimumUnits(offer),
              max: min(remaining ?? maximumUnits(offer), maximumUnits(offer)),
              onChanged: saving
                  ? null
                  : (value) => setState(() => units = value),
            ),
          if (mealMode == 'HOST_CHOICE')
            const Notice(
              'Hộ sẽ lên món cho cả nhóm theo số khách và ghi chú bên dưới.',
            ),
          if (addons.isNotEmpty)
            ExpansionTile(
              initiallyExpanded: mealMode == 'MENU',
              title: Text(
                mealMode == 'MENU'
                    ? 'Thực đơn · chọn món và số phần'
                    : 'Dịch vụ thêm (nếu cần)',
              ),
              tilePadding: EdgeInsets.zero,
              children: [
                for (final addon in addons) ...[
                  if (addon['photoKey'] != null)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: ApiPhoto(
                          api: widget.api,
                          authenticated: false,
                          url: '/media/${addon['photoKey']}',
                          width: 100,
                          height: 72,
                        ),
                      ),
                    ),
                  BookingCount(
                    animate: !widget.direct,
                    label:
                        '${addon['name']} · ${money((addon['unitPriceVnd'] as num).toInt())}${addon['unit'] == null || addon['unit'] == 'phần' ? '' : '/${addon['unit']}'}',
                    value: quantities[addon['key'].toString()] ?? 0,
                    min: 0,
                    max: (addon['maxQuantity'] as num?)?.toInt() ?? 100000,
                    onChanged: saving
                        ? null
                        : (value) => setState(
                            () => quantities[addon['key'].toString()] = value,
                          ),
                  ),
                  if (addon['note'] case final String note)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        note,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                ],
              ],
            ),
          if (mealMode != null)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: TextField(
                controller: dietary,
                enabled: !saving,
                maxLength: 1000,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Dị ứng và yêu cầu ăn uống',
                  floatingLabelBehavior: FloatingLabelBehavior.always,
                  hintText: 'Ví dụ 1 người dị ứng tôm, 2 người ăn chay',
                  alignLabelWithHint: true,
                ),
              ),
            ),
        ],
      ],
    );
  }

  bool matchesOffer(Json current) =>
      preferredOfferId == null ||
      current['offerId'].toString() == preferredOfferId;

  DateTime slotDay(Json slot) {
    final time = DateTime.parse(slot['startsAt'].toString())
        .toUtc()
        .add(const Duration(hours: 7));
    return DateTime(time.year, time.month, time.day);
  }

  bool slotOnDay(Json slot, DateTime day) {
    if (widget.direct) return slotDay(slot) == day;
    final start = DateTime.parse(slot['startsAt'].toString());
    final end = DateTime.parse(slot['endsAt'].toString());
    final midnight = DateTime.utc(
      day.year,
      day.month,
      day.day,
    ).subtract(const Duration(hours: 7));
    return start.isBefore(midnight.add(const Duration(days: 1))) &&
        end.isAfter(midnight);
  }

  void movePeriod(int direction) => setState(() {
    final next = monthView
        ? DateTime(periodStart.year, periodStart.month + direction)
        : periodStart.add(Duration(days: direction * 7));
    if (next.isBefore(today) &&
        (!monthView || next.month != today.month || next.year != today.year)) {
      periodStart = monthView ? DateTime(today.year, today.month) : today;
    } else {
      periodStart = next;
    }
    selectedDay = null;
    clearSelection();
    slots = findSlots();
  });

  Widget datePicker(List<Json> items, Map<dynamic, Json> offers) {
    final first = periodStart;
    final count = periodEnd.difference(first).inDays + 1;
    final days = List.generate(count, (i) => first.add(Duration(days: i)));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            IconButton(
              tooltip: 'Lịch trước',
              onPressed:
                  saving ||
                      (monthView
                          ? first.year == today.year &&
                                first.month == today.month
                          : !first.isAfter(today))
                  ? null
                  : () => movePeriod(-1),
              icon: const Icon(Icons.chevron_left),
            ),
            Expanded(
              child: Text(
                'Tháng ${first.month}/${first.year}',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            IconButton(
              tooltip: 'Lịch tiếp theo',
              onPressed:
                  saving ||
                      periodEnd.isAfter(today.add(const Duration(days: 700)))
                  ? null
                  : () => movePeriod(1),
              icon: const Icon(Icons.chevron_right),
            ),
          ],
        ),
        Row(
          children: [
            for (int i = 0; i < 7; i++)
              Expanded(
                child: Center(
                  child: Text(
                    const [
                      'T2',
                      'T3',
                      'T4',
                      'T5',
                      'T6',
                      'T7',
                      'CN',
                    ][(monthView ? i : (first.weekday - 1 + i)) % 7],
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 12,
                    ),
                  ),
                ),
              ),
          ],
        ),
        for (
          var row = 0;
          row < (days.length + (monthView ? first.weekday - 1 : 0) + 6) ~/ 7;
          row++
        )
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(
              children: [
                for (var col = 0; col < 7; col++)
                  Expanded(
                    child: Builder(
                      builder: (context) {
                        final i =
                            row * 7 + col - (monthView ? first.weekday - 1 : 0);
                        if (i < 0 || i >= days.length) {
                          return const SizedBox.shrink();
                        }
                        final date = days[i];
                        final offersToday = items
                            .where((s) => slotOnDay(s, date) && !hasStarted(s))
                            .expand((s) => records(s['offers']))
                            .where(matchesOffer)
                            .toList();
                        final open = offersToday.any(
                          (o) =>
                              offers[o['offerId']] != null &&
                              canChoose(o, offers[o['offerId']]!),
                        );
                        final active = date == selectedDay;
                        final ongoing = items.any(
                          (slot) =>
                              slotOnDay(slot, date) &&
                              hasStarted(slot) &&
                              !hasEnded(slot) &&
                              records(slot['offers']).any(matchesOffer),
                        );
                        final status = offersToday.isEmpty && ongoing
                            ? 'Đang diễn ra'
                            : offersToday.isEmpty
                            ? 'Chưa mở'
                            : open
                            ? 'Còn chỗ'
                            : offersToday.any(
                                (o) =>
                                    ((o['remainingCapacity'] as num?) ?? 0) > 0,
                              )
                            ? 'Xem giờ'
                            : offersToday.every(
                                (o) =>
                                    o['unavailableReason'] ==
                                    'EXCLUSIVE_BOOKED',
                              )
                            ? 'Đã đặt riêng'
                            : 'Hết chỗ';
                        return Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 2),
                          child: Semantics(
                            button: true,
                            selected: active,
                            label: '${date.day}/${date.month}, $status',
                            child: InkWell(
                              borderRadius: BorderRadius.circular(12),
                              onTap: saving || date.isBefore(today)
                                  ? null
                                  : () => selectDay(date),
                              child: AnimatedContainer(
                                duration:
                                    MediaQuery.disableAnimationsOf(context)
                                    ? Duration.zero
                                    : const Duration(milliseconds: 180),
                                constraints: const BoxConstraints(
                                  minHeight: 48,
                                ),
                                padding: const EdgeInsets.symmetric(
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: active
                                      ? Theme.of(context).colorScheme.primary
                                      : open
                                      ? const Color(0xffe3f4eb)
                                      : Colors.transparent,
                                  borderRadius: BorderRadius.circular(16),
                                ),
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(
                                      '${date.day}',
                                      style: TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w600,
                                        color: active
                                            ? Colors.white
                                            : open
                                            ? const Color(0xff075b46)
                                            : const Color(0xff697a8e),
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Container(
                                      height: 6,
                                      width: 6,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: status == 'Chưa mở'
                                            ? Colors.transparent
                                            : open
                                            ? (active
                                                  ? Colors.white
                                                  : const Color(0xff0f9169))
                                            : status == 'Xem giờ' || ongoing
                                            ? const Color(0xffe49938)
                                            : const Color(0xffc65347),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
              ],
            ),
          ),
        Wrap(
          spacing: 12,
          runSpacing: 4,
          children: [
            for (final (color, label) in const [
              (0xff0f9169, 'Còn chỗ'),
              (0xffe49938, 'Xem giờ'),
              (0xffc65347, 'Hết chỗ'),
              (0xff97a5b3, 'Chưa mở'),
            ])
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.circle, size: 7, color: Color(color)),
                  const SizedBox(width: 4),
                  Text(label, style: const TextStyle(fontSize: 11)),
                ],
              ),
          ],
        ),
      ],
    );
  }

  int? get estimatedTotal {
    final offer = selectedOffer;
    final slot = selectedSlot;
    final current = records(slot?['offers'])
        .where((o) => o['offerId'] == offer?['id'])
        .firstOrNull;
    final price =
        ((slot?['private'] == true ? offer : current)?['unitPriceVnd'] as num?)
            ?.toInt();
    if (offer == null || slot == null || price == null) return null;
    final int base;
    switch (offer['pricingType']) {
      case 'PER_PERSON':
        base = price * participants;
      case 'PER_UNIT':
        final duration = DateTime.parse(slot['endsAt'])
            .difference(DateTime.parse(slot['startsAt']))
            .inMinutes;
        base =
            units *
            switch (offer['rentalPeriod']) {
              'HOUR' => (price * duration + 30) ~/ 60,
              'DAY' => price * ((duration + 1439) ~/ 1440),
              _ => price,
            };
      case 'PER_HOUR':
        final start = DateTime.tryParse(slot['startsAt'].toString());
        final end = DateTime.tryParse(slot['endsAt'].toString());
        if (start == null || end == null) return null;
        base = (price * end.difference(start).inMinutes / 60).round();
      default:
        base = price;
    }
    return records(offer['addons']).fold<int>(
      base,
      (sum, addon) =>
          sum +
          ((addon['unitPriceVnd'] as num?)?.toInt() ?? 0) *
              (quantities[addon['key'].toString()] ?? 0),
    );
  }

  late int durationMinutes =
      (widget.data['defaultDurationMinutes'] as num?)?.toInt() ?? 60;
  late bool customDuration = !_DirectDurationState.presets.containsKey(
    durationMinutes,
  );
  late DateTime appointmentDay = today;
  TimeOfDay appointmentHour = const TimeOfDay(hour: 9, minute: 0);
  DateTime get appointmentStart => DateTime.utc(
    appointmentDay.year,
    appointmentDay.month,
    appointmentDay.day,
    appointmentHour.hour - 7,
    appointmentHour.minute,
  );
  bool get validAppointment =>
      durationMinutes > 0 &&
      durationMinutes <= 10080 &&
      appointmentStart.isAfter(DateTime.now());
  bool fits(Json offer) =>
      participants >= (offer['minParticipants'] as num? ?? 1) &&
      participants <= (offer['maxParticipants'] as num? ?? 1000);

  void updateAppointment() {
    final offers = records(widget.data['offers']);
    setState(() {
      error = null;
      privateTime = {
        'serviceId': widget.data['id'],
        'startsAt': appointmentStart.toIso8601String(),
        'endsAt': appointmentStart
            .add(Duration(minutes: durationMinutes))
            .toIso8601String(),
      };
      if (selectedOffer != null)
        selectedSlot = {'id': 'draft', 'private': true, ...privateTime!};
    });
    if (selectedOffer == null &&
        offers.length == 1 &&
        offers.single['participationMode'] != 'EXCLUSIVE' &&
        fits(offers.single)) {
      choose({'id': 'draft', 'private': true, ...privateTime!}, offers.single);
    }
  }

  Widget appointmentForm() {
    final day = appointmentDay;
    final offers = records(widget.data['offers']);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Text('Lịch phát sinh', style: hostHeading),
            TextButton(
              onPressed: saving ? null : () => selectDay(selectedDay),
              child: const Text('Theo lịch đã mở'),
            ),
          ],
        ),
        if (offers.length == 1 &&
            (offers.single['unitPriceVnd'] as num? ?? 0) > 0)
          Text(
            '${money((offers.single["unitPriceVnd"] as num).toInt())} / ${offers.single["unitLabel"] ?? "lượt"}',
            style: hostStrong,
          ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          icon: const Icon(Icons.calendar_today_outlined),
          label: Text('Ngày đón khách · ${day.day}/${day.month}/${day.year}'),
          onPressed: saving
              ? null
              : () async {
                  final value = await showDatePicker(
                    context: context,
                    initialDate: day,
                    firstDate: today,
                    lastDate: today.add(const Duration(days: 730)),
                  );
                  if (mounted && value != null) {
                    appointmentDay = value;
                    updateAppointment();
                  }
                },
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          icon: const Icon(Icons.schedule),
          label: Text('Giờ bắt đầu · ${appointmentHour.format(context)}'),
          onPressed: saving
              ? null
              : () async {
                  final value = await showTimePicker(
                    context: context,
                    initialTime: appointmentHour,
                  );
                  if (mounted && value != null) {
                    appointmentHour = value;
                    updateAppointment();
                  }
                },
        ),
        const SizedBox(height: 12),
        const Text('Thời lượng', style: hostStrong),
        Wrap(
          spacing: 6,
          children: [
            for (final e in _DirectDurationState.presets.entries)
              ChoiceChip(
                label: Text(e.value),
                selected: !customDuration && durationMinutes == e.key,
                onSelected: saving
                    ? null
                    : (_) {
                        customDuration = false;
                        durationMinutes = e.key;
                        updateAppointment();
                      },
              ),
            ChoiceChip(
              label: const Text('Tùy chỉnh'),
              selected: customDuration,
              onSelected: saving
                  ? null
                  : (_) => setState(() => customDuration = true),
            ),
          ],
        ),
        if (customDuration)
          TextFormField(
            initialValue: '$durationMinutes',
            enabled: !saving,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Số phút'),
            maxLength: 5,
            onChanged: (v) {
              durationMinutes = int.tryParse(v) ?? 0;
              updateAppointment();
            },
          ),
        Text(
          !appointmentStart.isAfter(DateTime.now())
              ? 'Giờ này đã qua. Hãy đổi ngày hoặc giờ.'
              : validAppointment
              ? 'Kết thúc lúc ${directEndTime(appointmentStart, durationMinutes)}'
              : 'Chọn từ 1 đến 10.080 phút.',
          style: hostNote.copyWith(
            color: validAppointment ? hostGreen : hostRed,
          ),
        ),
        BookingCount(
          animate: !widget.direct,
          label: 'Số khách',
          value: participants,
          onChanged: saving
              ? null
              : (v) {
                  participants = v;
                  updateAppointment();
                },
        ),
        if (error != null) ErrorPanel(error!),
        for (final offer in offers)
          slotOption(
            {'id': 'draft', 'private': true, ...privateTime!},
            {
              'offerId': offer['id'],
              'unitPriceVnd': offer['unitPriceVnd'] ?? 0,
              'available': fits(offer),
              'remainingCapacity': offer['maxParticipants'] ?? 1000,
            },
            offer,
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final day = selectedDay;
    return Scaffold(
      appBar: AppBar(title: const Text('Chọn lịch dịch vụ')),
      body: Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: widget.direct ? double.infinity : 740,
          ),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                widget.data['title'].toString(),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 12),
              if (privateTime != null)
                appointmentForm()
              else ...[
                if (!widget.direct) ...[
                  if (records(widget.data['offers']).length > 1)
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ChoiceChip(
                          label: const Text('Tất cả phương thức'),
                          selected: preferredOfferId == null,
                          onSelected: saving
                              ? null
                              : (_) => setState(() {
                                  preferredOfferId = null;
                                  clearSelection();
                                  slots = findSlots();
                                }),
                        ),
                        for (final offer in records(widget.data['offers']))
                          ChoiceChip(
                            label: Text(offer['name'].toString()),
                            selected:
                                preferredOfferId == offer['id'].toString(),
                            onSelected: saving
                                ? null
                                : (_) => setState(() {
                                    preferredOfferId = offer['id'].toString();
                                    clearSelection();
                                    slots = findSlots();
                                  }),
                          ),
                      ],
                    ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: SegmentedButton<bool>(
                          segments: const [
                            ButtonSegment(value: false, label: Text('Tuần')),
                            ButtonSegment(value: true, label: Text('Tháng')),
                          ],
                          selected: {monthView},
                          onSelectionChanged: saving
                              ? null
                              : (value) => setState(() {
                                  monthView = value.first;
                                  periodStart = selectedDay ?? today;
                                  if (monthView) {
                                    periodStart = DateTime(
                                      periodStart.year,
                                      periodStart.month,
                                    );
                                  }
                                  clearSelection();
                                  slots = findSlots();
                                }),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        tooltip: 'Chọn ngày',
                        onPressed: saving ? null : changeDate,
                        icon: const Icon(Icons.calendar_month_outlined),
                      ),
                    ],
                  ),
                ] else
                  Wrap(
                    spacing: 8,
                    children: [
                      BookingDateButton(
                        label: day == null
                            ? 'Chọn ngày'
                            : MaterialLocalizations.of(context)
                                  .formatShortDate(day),
                        onPressed: saving ? null : changeDate,
                      ),
                      if (day != null)
                        TextButton(
                          onPressed: saving ? null : () => selectDay(null),
                          child: const Text('Xem 7 ngày tới'),
                        ),
                    ],
                  ),
                BookingCount(
                  animate: !widget.direct,
                  label: 'Số người tham gia',
                  value: participants,
                  onChanged: saving ? null : changeParticipantCount,
                ),
                const SizedBox(height: 12),
                Text(
                  widget.direct && day == null
                      ? 'Khung giờ trong 7 ngày tới'
                      : 'Lịch phục vụ',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                if (error != null) ErrorPanel(error!),
                FutureBuilder<Json>(
                  future: slots,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return const LinearProgressIndicator();
                    }
                    if (snapshot.hasError) {
                      return Column(
                        children: [
                          ErrorPanel(snapshot.error!),
                          TextButton(
                            onPressed: () => setState(() {
                              clearSelection();
                              slots = findSlots();
                            }),
                            child: const Text('Tải lại khung giờ'),
                          ),
                        ],
                      );
                    }
                    _bankTransferReady =
                        snapshot.data?['bankTransferAvailable'] == true;
                    final items = records(snapshot.data?['items']);
                    final offers = {
                      for (final offer in records(widget.data['offers']))
                        offer['id']: offer,
                    };
                    final shown = widget.direct
                        ? items
                        : items
                              .where(
                                (slot) =>
                                    !hasEnded(slot) &&
                                    (day == null || slotOnDay(slot, day)) &&
                                    records(slot['offers']).any(matchesOffer),
                              )
                              .toList();
                    final available = shown.any(
                      (slot) => records(slot['offers']).any((current) {
                        final offer = offers[current['offerId']];
                        return (widget.direct || matchesOffer(current)) &&
                            offer != null &&
                            canChoose(current, offer);
                      }),
                    );
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (!widget.direct) ...[
                          KeyedSubtree(
                            key: _daysKey,
                            child: AnimatedSize(
                              duration: MediaQuery.disableAnimationsOf(context)
                                  ? Duration.zero
                                  : const Duration(milliseconds: 200),
                              alignment: Alignment.topCenter,
                              child: datePicker(items, offers),
                            ),
                          ),
                          const SizedBox(height: 12),
                          Text(
                            day == null
                                ? 'Khung giờ có lịch'
                                : 'Ngày ${day.day}/${day.month}',
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                        ],
                        if (widget.direct && offers.isNotEmpty)
                          OutlinedButton.icon(
                            onPressed: saving
                                ? null
                                : () {
                                    clearSelection();
                                    appointmentDay = selectedDay ?? today;
                                    updateAppointment();
                                  },
                            icon: const Icon(Icons.more_time),
                            label: const Text('Hẹn giờ riêng cho khách'),
                          ),
                        if ((widget.direct ? !available : shown.isEmpty) &&
                            privateTime == null)
                          Notice(
                            shown.isEmpty
                                ? widget.direct
                                      ? 'Chưa mở lịch. Chọn giờ riêng hoặc đổi ngày.'
                                      : 'Hộ chưa mở lịch cho khoảng này. Hãy chọn ngày khác.'
                                : 'Chưa có khung giờ đủ chỗ cho nhóm này. Hãy đổi ngày hoặc số người.',
                          ),
                        if (!widget.direct && shown.isEmpty)
                          Wrap(
                            spacing: 8,
                            children: [
                              TextButton.icon(
                                onPressed: () {
                                  setState(() {
                                    selectedDay = null;
                                    clearSelection();
                                  });
                                  final target = _daysKey.currentContext;
                                  if (target != null)
                                    Scrollable.ensureVisible(target);
                                },
                                icon: const Icon(Icons.event_outlined),
                                label: const Text('Chọn giờ khác'),
                              ),
                              TextButton.icon(
                                onPressed: requestPrivateTime,
                                icon: const Icon(Icons.edit_calendar_outlined),
                                label: const Text('Gửi yêu cầu riêng'),
                              ),
                            ],
                          ),
                        for (final slot in shown)
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(12),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(bookingWindow(slot)),
                                  if (!widget.direct)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 8),
                                      child: slotNotice(
                                        slot,
                                        records(slot['offers'])
                                            .where(
                                              (option) =>
                                                  matchesOffer(option) &&
                                                  offers[option['offerId']] !=
                                                      null,
                                            )
                                            .toList(),
                                        offers,
                                      ),
                                    ),
                                  for (final current in records(slot['offers']))
                                    if ((widget.direct ||
                                            (!hasStarted(slot) &&
                                                matchesOffer(current))) &&
                                        offers[current['offerId']] != null)
                                      if (offers[current['offerId']]
                                          case final Json offer)
                                        slotOption(
                                          slot,
                                          current,
                                          offer,
                                          bookable:
                                              widget.direct ||
                                              canRequestHold(slot) ||
                                              canTransfer(
                                                current,
                                                offer,
                                                _bankTransferReady,
                                              ),
                                        ),
                                ],
                              ),
                            ),
                          ),
                        if (((snapshot.data?['total'] as num?) ?? 0) >
                                items.length &&
                            day == null)
                          const Notice(
                            'Chọn một ngày để xem thêm lịch trong ngày đó.',
                          ),
                      ],
                    );
                  },
                ),
              ],
            ],
          ),
        ),
      ),
      bottomNavigationBar: !widget.direct && !selectedCanBook
          ? null
          : SafeArea(
              minimum: const EdgeInsets.fromLTRB(16, 8, 16, 16),
              child: Center(
                heightFactor: 1,
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: widget.direct ? double.infinity : 740,
                  ),
                  child: Row(
                    children: [
                      if (estimatedTotal != null) ...[
                        Expanded(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Tạm tính'),
                              Text(
                                money(estimatedTotal!),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        child: FilledButton(
                          onPressed:
                              !selectedCanBook ||
                                  saving ||
                                  (privateTime != null &&
                                      (!validAppointment ||
                                          selectedOffer == null ||
                                          !fits(selectedOffer!)))
                              ? null
                              : add,
                          child: Text(
                            saving
                                ? 'Đang kiểm tra…'
                                : widget.replaceRow == null
                                ? widget.direct
                                      ? 'Thêm vào đơn'
                                      : 'Thêm vào giỏ'
                                : 'Lưu lịch mới',
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}

// The item and its offer come from the same quote or booked snapshot.
class _OrderLines extends StatelessWidget {
  const _OrderLines(this.item, {this.host = false});
  final Json item;
  final bool host;
  @override
  Widget build(BuildContext context) {
    final snapshot = object(item['snapshot']);
    final menu = records(at(snapshot, 'offer.addons'));
    final notes = at(snapshot, 'meal.dietaryNotes')?.toString().trim() ?? '';
    final allergy = RegExp(
      r'dị ứng|di ung|phản vệ|allerg',
      caseSensitive: false,
    ).hasMatch(notes);
    final important =
        allergy ||
        RegExp(
          r'an toàn|nguy hiểm|tuyệt đối|không được|không thể|bệnh',
          caseSensitive: false,
        ).hasMatch(notes);
    final ink = important ? const Color(0xff922d1b) : const Color(0xff775014);
    final addons = records(item['addons']);
    final qty = item['quantity'];
    final unit =
        at(snapshot, 'offer.unitLabel') ??
        (item['kind'] == 'ROOM' ? 'đêm' : null);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (notes.isNotEmpty)
          Container(
            margin: const EdgeInsets.only(top: 10, bottom: 4),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: important
                  ? const Color(0xffffebe5)
                  : const Color(0xfffff5e2),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      important
                          ? Icons.warning_amber_rounded
                          : Icons.restaurant_outlined,
                      size: 19,
                      color: ink,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        allergy
                            ? 'Lưu ý dị ứng'
                            : important
                            ? 'Lưu ý an toàn'
                            : 'Yêu cầu ăn uống',
                        style: TextStyle(
                          color: ink,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(notes, style: TextStyle(color: ink)),
                if (important && host)
                  Text(
                    'Trao đổi với khách nếu chưa chắc có thể đáp ứng.',
                    style: TextStyle(color: ink, fontSize: 13),
                  ),
              ],
            ),
          ),
        if (at(snapshot, 'offer.rentalPeriod') != null)
          Text(
            '${at(snapshot, 'offer.name')} · ${money(snapshot['rentalRateVnd'] ?? at(snapshot, 'offer.unitPriceVnd'))}/$unit',
            style: hostNote,
          ),
        if (qty != null &&
            unit != null &&
            item['unitPriceVnd'] is num &&
            (addons.isEmpty || item['unitPriceVnd'] != 0))
          Text('$qty $unit × ${money((item['unitPriceVnd'] as num).toInt())}'),
        for (final line in addons)
          Builder(
            builder: (_) {
              final dishUnit = menu
                  .where((a) => a['key'] == line['key'])
                  .firstOrNull?['unit'];
              final price = line['unit_price_vnd'] ?? line['unitPriceVnd'];
              final amount = line['amount_vnd'] ?? line['amountVnd'];
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${line['name']}',
                            style: const TextStyle(fontWeight: FontWeight.w500),
                          ),
                          Text(
                            '${line['quantity']}${dishUnit == null ? '' : ' $dishUnit'}${price is num ? ' × ${money(price.toInt())}' : ''}',
                            style: hostNote,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    if (amount is num)
                      ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 115),
                        child: Text(
                          money(amount.toInt()),
                          style: const TextStyle(
                            fontWeight: FontWeight.w600,
                            color: Color(0xff075b48),
                          ),
                        ),
                      ),
                  ],
                ),
              );
            },
          ),
      ],
    );
  }
}

class BookingCheckoutPage extends StatefulWidget {
  const BookingCheckoutPage({
    super.key,
    required this.api,
    this.focusItemKey,
    this.onBrowse,
  });
  final TourismApi api;
  final String? focusItemKey;
  final VoidCallback? onBrowse;
  @override
  State<BookingCheckoutPage> createState() => _BookingCheckoutPageState();
}

typedef _CartAvailability = ({Map<String, String> items, String? group});

class _BookingCheckoutPageState extends State<BookingCheckoutPage>
    with WidgetsBindingObserver, RefreshOnChanges<BookingCheckoutPage> {
  late final epoch = widget.api.epoch;
  late int revision = widget.api.bookingCartRevision;
  final form = GlobalKey<FormState>(),
      checkout = GlobalKey(),
      scroll = ScrollController(),
      name = TextEditingController(),
      phone = TextEditingController(),
      email = TextEditingController();
  Json? quote, pending;
  String? selectedHousehold;
  final vouchers = <String, String>{};
  final voucherEnabled = <String>{};
  final availability = <String, _CartAvailability>{};
  final quotedItems = <String, Json>{};
  void rememberItems(List<Json> rows, Json quote) {
    final items = records(quote['items']);
    if (items.length != rows.length) return;
    for (final (i, row) in rows.indexed) {
      quotedItems[itemKey(row)] = items[i];
    }
  }

  final visibleTotals = <String, int>{};
  final referenceTotals = <String, int>{};
  final groupSignatures = <String, String>{};
  void syncGroupSignatures() {
    final groups = widget.api.bookingGroups;
    groupSignatures.removeWhere((id, _) => !groups.containsKey(id));
    for (final group in groups.entries) {
      final signature = group.value
          .map((r) => object(r['payload']).toString())
          .join('|');
      if (groupSignatures[group.key] != signature) {
        referenceTotals.remove(group.key);
        groupSignatures[group.key] = signature;
      }
    }
  }

  bool reviewing = false;
  String paymentMode = 'ADVANCE';
  final Map<String, String> paymentMethods = {};
  Json get instant => object(quote?['instant']);
  String get submitLabel {
    if (busy) return 'Đang xử lý…';
    if (pending != null) {
      return quote?['paymentMethodOptions'] == null
          ? 'Thử lại giữ chỗ'
          : 'Thử gửi lại';
    }
    if (instant.isNotEmpty) return 'Thanh toán ngay';
    if (quote?['directConfirmation'] == true) return 'Xác nhận đặt chỗ';
    return 'Gửi yêu cầu giữ chỗ';
  }

  Timer? _refreshTimer;
  bool _checkingAvailability = false;
  Object? error;
  bool busy = false, accepted = false;
  @override
  void initState() {
    super.initState();
    syncGroupSignatures();
    final groups = widget.api.bookingGroups;
    final focused = widget.api.bookingCart.where(
      (row) => bookingItemKey(object(row['payload'])) == widget.focusItemKey,
    );
    selectGroup(
      focused.firstOrNull?['householdId'] as String? ??
          widget.api.pendingBookings.keys.firstOrNull ??
          groups.keys.firstOrNull,
    );
    widget.api.addListener(changed);
    WidgetsBinding.instance.addObserver(this);
    watchChanges(widget.api, {'availability'}, refreshAvailability);
    _refreshTimer = Timer.periodic(
      const Duration(seconds: 25),
      (_) => refreshAvailability(),
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || widget.api.epoch != epoch) return;
      if (pending == null && selectedHousehold != null) {
        getQuote();
      }
      refreshAvailability();
    });
  }

  void selectGroup(String? householdId) {
    selectedHousehold = householdId;
    editingContact = false;
    voucherInput = '';
    codeError = null;
    final retry = widget.api.pendingBookings[householdId];
    pending = retry?.request;
    quote = retry?.quote;
    accepted = pending != null;
    reviewing = pending != null;
    paymentMode = pending?['paymentMode']?.toString() ?? 'ADVANCE';
    if (householdId != null && pending?['paymentMethod'] is String) {
      paymentMethods[householdId] = pending!['paymentMethod'] as String;
    }
    error = null;
    name.text =
        object(pending?['contact'])['name']?.toString() ??
        widget.api.user?['displayName']?.toString() ??
        '';
    phone.text =
        object(pending?['contact'])['phone']?.toString() ??
        widget.api.user?['phone']?.toString() ??
        '';
    email.text =
        object(pending?['contact'])['email']?.toString() ??
        widget.api.user?['email']?.toString() ??
        '';
  }

  void changed() {
    if (mounted && revision != widget.api.bookingCartRevision) {
      setState(() {
        revision = widget.api.bookingCartRevision;
        availability.clear();
        visibleTotals.clear();
        quotedItems.clear();
        syncGroupSignatures();
        referenceTotals.removeWhere(
          (id, _) => !widget.api.bookingGroups.containsKey(id),
        );
        final groups = widget.api.bookingGroups;
        if (!groups.containsKey(selectedHousehold)) {
          selectGroup(groups.keys.firstOrNull);
        } else if (pending == null) {
          quote = null;
          accepted = false;
        }
      });
      unawaited(getQuote());
      refreshAvailability();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) refreshAvailability();
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    widget.api.removeListener(changed);
    name.dispose();
    phone.dispose();
    email.dispose();
    scroll.dispose();
    super.dispose();
  }

  Json basket(String householdId, Iterable<Json> rows) => {
    'householdId': householdId,
    'items': [for (final row in rows) object(row['payload'])],
  };

  Iterable<Json> orderedItems(List<Json> rows) sync* {
    final focus = rows.indexWhere(
      (row) => bookingItemKey(object(row['payload'])) == widget.focusItemKey,
    );
    if (focus >= 0) yield rows[focus];
    for (final (index, row) in rows.indexed) {
      if (index != focus) yield row;
    }
  }

  bool get canCheck =>
      mounted &&
      widget.api.epoch == epoch &&
      ![
        AppLifecycleState.paused,
        AppLifecycleState.hidden,
      ].contains(WidgetsBinding.instance.lifecycleState) &&
      (ModalRoute.of(context)?.isCurrent ?? false);

  Future<Json> requestQuote(String householdId, Iterable<Json> rows) async =>
      object(
        (await widget.api.request(
          'POST',
          '/bookings/quote',
          body: {
            ...basket(householdId, rows),
            'voucherCode': ?vouchers[householdId],
            'paymentMethod': ?paymentMethods[householdId],
          },
        ))['quote'],
      );

  String itemKey(Json row) => bookingItemKey(object(row['payload']));

  String unavailableMessage(Json row, Json availability) {
    final remaining = availability['remainingCapacity'] as int?;
    switch (availability['reason']) {
      case 'CLOSED':
        return 'Buổi đã đóng nhận đặt chỗ. Hãy chọn khung giờ khác.';
      case 'IN_PROGRESS':
        return 'Buổi phục vụ đang diễn ra. Liên hệ hộ để hỏi khả năng tham gia.';
      case 'SERVICE_PAUSED':
        return 'Dịch vụ đã tạm ngưng nhận khách.';
      case 'EXCLUSIVE_BOOKED':
        return 'Đã được đặt riêng. Vui lòng chọn buổi khác.';
      case 'EXCLUSIVE_UNAVAILABLE':
        return 'Buổi đã có khách đặt ghép nên không thể đặt riêng.';
      case 'EQUIPMENT_UNAVAILABLE':
        return 'Không đủ dụng cụ cho lựa chọn này. Hãy chọn khung giờ khác.';
      case 'RENTAL_UNAVAILABLE':
        final units = availability['remainingUnits'];
        return units == 0
            ? 'Đã hết thiết bị cho thuê.'
            : 'Chỉ còn $units thiết bị trong thời gian này.';
      case 'ROOM_UNAVAILABLE':
        return 'Phòng không khả dụng trong toàn bộ kỳ lưu trú đã chọn.';
    }
    if (remaining != null && remaining > 0) {
      return 'Chỉ còn $remaining chỗ cho hạng mục này.';
    }
    if (object(row['payload'])['kind'] == 'ROOM') {
      return 'Phòng không còn khả dụng cho lịch đã chọn.';
    }
    return remaining == 0
        ? 'Khung giờ đã hết chỗ.'
        : 'Khung giờ hoặc phương thức bán không còn khả dụng.';
  }

  bool rememberConflict(
    ApiFailure failure,
    List<Json> rows,
    Map<String, String> messages,
  ) {
    final index = failure.availability['itemIndex'];
    if (failure.code != 'AVAILABILITY_CONFLICT' ||
        index is! int ||
        index < 0 ||
        index >= rows.length) {
      return false;
    }
    final row = rows.removeAt(index);
    messages[itemKey(row)] = unavailableMessage(row, failure.availability);
    return true;
  }

  Future<void> refreshAvailability() async {
    if (!canCheck || _checkingAvailability) return;
    _checkingAvailability = true;
    final startedRevision = revision;
    try {
      for (final group in widget.api.bookingGroups.entries) {
        if (!canCheck || startedRevision != revision) break;
        final id = group.key;
        if (widget.api.pendingBookings.containsKey(id) ||
            (selectedHousehold == id && busy)) {
          continue;
        }
        final previousQuote = selectedHousehold == id ? quote : null;
        final remaining = [...group.value];
        final messages = <String, String>{};
        String? warning;
        Json? checkedQuote;
        while (remaining.isNotEmpty &&
            canCheck &&
            startedRevision == revision) {
          try {
            checkedQuote = await requestQuote(id, remaining);
            if (checkedQuote['canHold'] == false) {
              warning = 'Đã quá thời gian nhận yêu cầu giữ chỗ. Vui lòng chọn lịch khác.';
            }
            break;
          } on ApiFailure catch (failure) {
            if (!rememberConflict(failure, remaining, messages)) {
              warning = failure.message;
              if ([
                'NETWORK_ERROR',
                'TIMEOUT',
                'RATE_LIMITED',
                'DATABASE_UNAVAILABLE',
              ].contains(failure.code)) {
                messages.addAll(availability[id]?.items ?? {});
                warning = 'Chưa kiểm tra lại được chỗ trống. Sẽ tự thử lại.';
              }
              break;
            }
          }
        }
        if (!canCheck ||
            startedRevision != revision ||
            (selectedHousehold == id &&
                (busy || !identical(previousQuote, quote)))) {
          continue;
        }
        setState(() {
          availability[id] = (items: messages, group: warning);
          if (messages.isEmpty && checkedQuote?['totalVnd'] is int) {
            final total = checkedQuote!['totalVnd'] as int;
            visibleTotals[id] = total;
            rememberItems(group.value, checkedQuote);
            referenceTotals.putIfAbsent(id, () => total);
          } else {
            visibleTotals.remove(id);
          }
          if (selectedHousehold != id || previousQuote == null) return;
          if (messages.isNotEmpty || checkedQuote == null) {
            quote = null;
            accepted = false;
          } else if (previousQuote['token'] != checkedQuote['token']) {
            quote = checkedQuote;
            accepted = false;
            error = const ApiFailure('QUOTE_CHANGED');
          } else {
            quote = checkedQuote;
          }
        });
      }
    } finally {
      _checkingAvailability = false;
      if (canCheck && startedRevision != revision) {
        unawaited(refreshAvailability());
      }
    }
  }

  Future<void> getQuote() async {
    final id = selectedHousehold;
    if (id == null || busy || pending != null || widget.api.epoch != epoch) {
      return;
    }
    final rows = widget.api.bookingGroups[id];
    if (rows == null || rows.isEmpty) return;
    final startedRevision = revision;
    setState(() {
      busy = true;
      error = null;
      if (!reviewing) quote = null;
      accepted = false;
    });
    try {
      final result = await requestQuote(id, rows);
      if (mounted && widget.api.epoch == epoch && startedRevision == revision) {
        setState(() {
          quote = result;
          rememberItems(rows, result);
          if (result['totalVnd'] case final int total) {
            referenceTotals.putIfAbsent(id, () => total);
            visibleTotals[id] = total;
          }
          if (result['voucherEligible'] == true) {
            voucherEnabled.add(id);
          } else {
            voucherEnabled.remove(id);
          }
          availability.remove(id);
        });
      }
    } catch (e) {
      if (mounted && widget.api.epoch == epoch && startedRevision == revision) {
        setState(() {
          error = e;
          quote = null;
          vouchers.remove(id);
          voucherInput = '';
          codeError = null;
        });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
    if (!mounted || widget.api.epoch != epoch) return;
    if (startedRevision != revision) {
      unawaited(getQuote());
    } else if (error != null) {
      unawaited(refreshAvailability());
    }
  }

  Future<void> hold() async {
    final id = selectedHousehold;
    if (id == null || busy || widget.api.epoch != epoch) return;
    if (pending == null) {
      if (quote == null || quote!['canHold'] == false || !accepted) return;
      final contact = form.currentState;
      if (contact == null) return;
      if (!contact.validate()) {
        setState(() => editingContact = true);
        WidgetsBinding.instance.addPostFrameCallback((_) {
          final target = form.currentContext;
          if (!mounted || target == null) return;
          Scrollable.ensureVisible(
            target,
            alignment: 0.15,
            duration: MediaQuery.disableAnimationsOf(context)
                ? Duration.zero
                : const Duration(milliseconds: 220),
          );
        });
        return;
      }
    }
    final request = pending ??= {
      ...basket(id, widget.api.bookingGroups[id]!),
      if (object(quote!['voucher'])['code'] case final String code)
        'voucherCode': code,
      'contact': {
        'name': name.text.trim(),
        'phone': phone.text.trim(),
        'email': email.text.trim().isEmpty ? null : email.text.trim(),
      },
      'expectedQuoteToken': quote!['token'],
      if (quote!['paymentMethod'] is String)
        'paymentMethod': quote!['paymentMethod'],
      if (instant.isNotEmpty)
        'paymentMode': quote!['paymentFullOnly'] == true ? 'FULL' : paymentMode,
      'idempotencyKey': bookingKey(),
    };
    widget.api.pendingBookings[id] = (request: request, quote: quote!);
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final response = await widget.api.request(
        'POST',
        '/bookings',
        body: request,
      );
      if (widget.api.epoch != epoch ||
          !identical(widget.api.pendingBookings[id]?.request, request)) {
        return;
      }
      widget.api.finishBookingGroup(id);
      if (!mounted) return;
      final route = MaterialPageRoute(
        settings: const CustomerFocusRoute(),
        builder: (_) => BookingDetailPage(
          api: widget.api,
          id: object(response['booking'])['id'].toString(),
        ),
      );
      if (widget.api.bookingCart.isEmpty && widget.onBrowse == null) {
        await Navigator.pushReplacement(context, route);
      } else {
        await Navigator.push(context, route);
      }
    } catch (e) {
      if (widget.api.epoch != epoch ||
          !identical(widget.api.pendingBookings[id]?.request, request)) {
        return;
      }
      final definitive =
          e is ApiFailure &&
          [
            'QUOTE_CHANGED',
            'VOUCHER_UNAVAILABLE',
            'AVAILABILITY_CONFLICT',
            'INVALID_REQUEST',
            'VALIDATION_ERROR',
            'HOLD_LIMIT',
            'HOLD_WINDOW_TOO_SHORT',
            'BOOKING_PAYMENT_UNAVAILABLE',
            'IDEMPOTENCY_CONFLICT',
            'FORBIDDEN',
            'HOUSEHOLD_NOT_APPROVED',
            'NOT_FOUND',
          ].contains(e.code);
      if (definitive) widget.api.pendingBookings.remove(id);
      if (mounted) {
        setState(() {
          error = e;
          if (definitive) {
            pending = null;
            quote = null;
            accepted = false;
          }
        });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
    if (mounted && selectedHousehold != id && quote == null) {
      await getQuote();
    }
    unawaited(refreshAvailability());
  }

  String groupName(String id, List<Json> rows) =>
      rows.firstOrNull?['householdName']?.toString() ?? 'Hộ #$id';

  bool editingContact = false;

  void backToCart() {
    setState(() {
      editingContact = false;
      reviewing = false;
      accepted = false;
      voucherInput = '';
      codeError = null;
    });
    if (scroll.hasClients) scroll.jumpTo(0);
  }

  Widget bill(Json value) {
    final total = value['totalVnd'] as int;
    final discount = object(value['voucher'])['discountVnd'] as int? ?? 0;
    final gross = object(value['voucher'])['grossVnd'] as int? ?? total;
    Widget amount(
      String label,
      String number, {
      bool bold = false,
      Color? color,
    }) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: bold ? 15 : 13,
                fontWeight: bold ? FontWeight.w700 : FontWeight.w400,
              ),
            ),
          ),
          Text(
            number,
            style: TextStyle(
              color: color,
              fontSize: bold ? 17 : 14,
              fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
            ),
          ),
        ],
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 12),
        const Text('Chi tiết thanh toán', style: _checkoutHeading),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              children: [
                amount('Tạm tính', money(gross)),
                if (discount > 0)
                  amount(
                    'Giảm giá',
                    '−${money(discount)}',
                    color: _bookingGreen,
                  ),
                const Divider(height: 18),
                amount('Tổng thanh toán', money(total), bold: true),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget discountField(String id) {
    final eligible = voucherEnabled.contains(id);
    final applied = vouchers[id];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 10),
        const Text('Mã giảm giá', style: _checkoutHeading),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextFormField(
                key: ValueKey((id, applied)),
                initialValue: applied,
                enabled: eligible && !busy && applied == null,
                textCapitalization: TextCapitalization.characters,
                maxLength: 32,
                decoration: InputDecoration(
                  counterText: '',
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 14,
                  ),
                  hintText: eligible
                      ? 'Mã giảm giá (không bắt buộc)'
                      : 'Chưa có ưu đãi',
                  hintStyle: const TextStyle(fontSize: 12),
                  errorText: codeError,
                ),
                onChanged: (v) {
                  voucherInput = v.trim().toUpperCase();
                  if (codeError != null) setState(() => codeError = null);
                },
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              style: OutlinedButton.styleFrom(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                minimumSize: const Size(72, 48),
              ),
              onPressed: busy || !eligible
                  ? null
                  : () => applyVoucher(id, applied == null ? voucherInput : ''),
              child: Text(applied == null ? 'Áp dụng' : 'Bỏ mã'),
            ),
          ],
        ),
        const SizedBox(height: 12),
      ],
    );
  }

  String voucherInput = '';
  String? codeError;
  Future<void> applyVoucher(String id, String selected) async {
    if (busy || pending != null || selectedHousehold != id) return;
    if (selected.isNotEmpty &&
        !RegExp(r'^[A-Z0-9][A-Z0-9_-]{2,31}$').hasMatch(selected)) {
      setState(() => codeError = 'Nhập mã ưu đãi hợp lệ');
      return;
    }
    if (selected == (vouchers[id] ?? '')) return;
    setState(() {
      voucherInput = '';
      codeError = null;
      if (selected.isEmpty) {
        vouchers.remove(id);
      } else {
        vouchers[id] = selected;
      }
    });
    await getQuote();
  }

  Future<void> chooseGroup(String id) async {
    setState(() => selectGroup(id));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = checkout.currentContext;
      if (target != null && mounted) {
        Scrollable.ensureVisible(
          target,
          duration: const Duration(milliseconds: 200),
        );
      } else if (mounted && scroll.hasClients) {
        scroll.animateTo(
          scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    });
    if (pending == null) await getQuote();
  }

  Future<void> editItem(String id, Json row) async {
    final item = object(row['payload']);
    final service = row['service'] as Json?;
    final room = item['kind'] == 'ROOM';
    if (room || service != null) {
      final result = await Navigator.push<({Json item, int epoch})>(
        context,
        MaterialPageRoute(
          builder: (_) => room
              ? _RoomSelection(
                  api: widget.api,
                  data: {
                    'id': item['roomId'],
                    'title': row['title'],
                    'householdId': id,
                    'householdName': row['householdName'],
                  },
                  replaceRow: row,
                )
              : _ServiceSelection(
                  api: widget.api,
                  data: service!,
                  replaceRow: row,
                ),
        ),
      );
      if (mounted && result != null && selectedHousehold == id) {
        await getQuote();
      }
      unawaited(refreshAvailability());
      return;
    }

    final edits = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Sửa hạng mục trong giỏ',
          action: 'Lưu vào giỏ',
          fields: const [
            FieldSpec(
              'participants',
              'Số khách',
              kind: InputKind.integer,
              required: true,
              min: 1,
              max: 1000,
            ),
          ],
          initial: item,
          save: (input) async => input,
        ),
      ),
    );
    if (!mounted || widget.api.epoch != epoch) return;
    if (edits != null &&
        widget.api.bookingCart.contains(row) &&
        !widget.api.pendingBookings.containsKey(id)) {
      widget.api.addBookingItem(
        id,
        row['title'].toString(),
        {...item, ...edits},
        householdName: row['householdName'] as String?,
        replaceRow: row,
      );
      if (selectedHousehold == id) unawaited(getQuote());
    }
    unawaited(refreshAvailability());
  }

  String cartSchedule(Json row) {
    final item = object(row['payload']);
    if (item['kind'] == 'ROOM') {
      return [item['checkInDate'], item['checkOutDate']]
          .map((date) => date.toString().split('-').reversed.join('/'))
          .join(' → ');
    }
    final slot = object(object(row['service'])['selectedSlot']);
    if (slot['startsAt'] != null && slot['endsAt'] != null) {
      return bookingWindow(slot);
    }
    return 'Xem lại giờ phục vụ';
  }

  Widget groupCard(String id, List<Json> rows) {
    final status = availability[id];
    final locked = busy || widget.api.pendingBookings.containsKey(id);
    final title = groupName(id, rows);
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (selectedHousehold != id)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(
                Icons.cottage_outlined,
                color: Theme.of(context).colorScheme.primary,
              ),
              title: Text(
                title,
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
          for (final (index, row) in orderedItems(rows).indexed) ...[
            if (index > 0) const Divider(height: 24),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (MediaQuery.sizeOf(context).width >= 370)
                  _BookingThumb(widget.api, object(row['payload'])),
                Expanded(
                  child: Text(
                    row['title'].toString(),
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                IconButton(
                  tooltip: 'Đổi lịch hoặc số khách',
                  onPressed: locked ? null : () => editItem(id, row),
                  icon: const Icon(Icons.edit_outlined),
                ),
                IconButton(
                  tooltip: 'Gỡ hạng mục',
                  onPressed: locked
                      ? null
                      : () {
                          final index = widget.api.bookingCart.indexOf(row);
                          if (index >= 0) {
                            widget.api.removeBookingItem(index);
                            if (quote == null) unawaited(getQuote());
                          }
                        },
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            Text(
              '${itemKey(row) == widget.focusItemKey ? 'Vừa chọn · ' : ''}${object(row['payload'])['participants']} khách',
            ),
            Text(cartSchedule(row)),
            if (status?.items[itemKey(row)] case final String warning)
              Semantics(
                liveRegion: true,
                child: Text(
                  warning,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),

            if ((quotedItems[itemKey(row)] ?? at(row, 'service.quotedItem'))
                case final Json line) ...[
              _OrderLines(line),
              if (line['totalVnd'] case final num total)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    'Thành tiền ${money(total.toInt())}',
                    style: hostStrong,
                  ),
                ),
            ],
          ],
          if (selectedHousehold != id || rows.length > 1)
            if ((widget.api.pendingBookings[id]?.quote['totalVnd'] ??
                    visibleTotals[id])
                case final int total)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  'Tạm tính: ${money(total)}',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
          if (status?.group case final String warning)
            Semantics(liveRegion: true, child: Notice(warning)),
          if (selectedHousehold != id)
            TextButton(
              onPressed: busy ? null : () => chooseGroup(id),
              child: Text(
                widget.api.pendingBookings.containsKey(id)
                    ? 'Kiểm tra yêu cầu của $title'
                    : 'Tiếp tục đặt với $title',
              ),
            ),
        ],
      ),
    );
  }

  Future<void> reviewCart() async {
    final before = selectedHousehold;
    await getQuote();
    if (!mounted ||
        selectedHousehold != before ||
        quote == null ||
        busy ||
        pending != null ||
        widget.api.epoch != epoch)
      return;
    if (quote!['canHold'] == false && quote!['paymentMethodOptions'] == null)
      return;
    setState(() {
      reviewing = true;
      accepted = false;
    });
    if (scroll.hasClients) scroll.jumpTo(0);
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    page: () => Scaffold(
      appBar: AppBar(
        title: Text(reviewing ? 'Thanh toán' : 'Giỏ đặt chỗ'),
        centerTitle: true,
        leading: reviewing && pending == null
            ? IconButton(
                tooltip: 'Về giỏ',
                icon: const Icon(Icons.arrow_back),
                onPressed: busy ? null : backToCart,
              )
            : null,
      ),
      body: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 740),
          child: SingleChildScrollView(
            controller: scroll,
            padding: EdgeInsets.fromLTRB(16, reviewing ? 0 : 16, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (!reviewing && widget.api.bookingCart.isNotEmpty) ...[
                  Row(
                    children: [
                      for (final (index, label) in [
                        '1. Dịch vụ',
                        '2. Xác nhận',
                      ].indexed)
                        Expanded(
                          child: Column(
                            children: [
                              AnimatedContainer(
                                duration:
                                    MediaQuery.disableAnimationsOf(context)
                                    ? Duration.zero
                                    : const Duration(milliseconds: 180),
                                margin: const EdgeInsets.all(3),
                                height: 4,
                                color: index == 0 || reviewing
                                    ? Theme.of(context).colorScheme.primary
                                    : const Color(0xffdce4eb),
                              ),
                              Text(
                                label,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: reviewing == (index == 1)
                                      ? FontWeight.w700
                                      : FontWeight.w400,
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (!reviewing)
                    const Text(
                      'Giỏ chưa giữ chỗ. Giá và chỗ trống được kiểm tra khi tiếp tục.',
                      style: TextStyle(fontSize: 13),
                    ),
                  const SizedBox(height: 12),
                ],
                if (!reviewing &&
                    widget.api.bookingGroups.length > 1 &&
                    widget.api.bookingGroups.keys.every(
                      (id) =>
                          visibleTotals[id] != null ||
                          widget.api.pendingBookings[id] != null,
                    ))
                  Panel(
                    child: Text(
                      'Tạm tính toàn giỏ: ${money(widget.api.bookingGroups.keys.fold<int>(0, (sum, id) => sum + ((widget.api.pendingBookings[id]?.quote['totalVnd'] ?? visibleTotals[id]) as int)))}',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                if (widget.api.bookingCart.isEmpty)
                  const EmptyPanel(
                    'Giỏ đang trống. Mở chi tiết phòng hoặc dịch vụ để thêm.',
                  ),
                if (widget.api.bookingGroups[selectedHousehold]
                    case final List<Json> rows) ...[
                  if (!reviewing)
                    Text(
                      'Đặt chỗ với ${groupName(selectedHousehold!, rows)}',
                      key: checkout,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 17,
                      ),
                    ),
                  if (!reviewing || quote == null)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      child: groupCard(selectedHousehold!, rows),
                    ),
                  if (error != null) ErrorPanel(error!),
                  if (!reviewing)
                    TextButton.icon(
                      onPressed: busy
                          ? null
                          : widget.onBrowse ??
                                (Navigator.of(context).canPop()
                                    ? () => Navigator.pop(context)
                                    : null),
                      icon: const Icon(Icons.add),
                      label: const Text('Chọn thêm phòng hoặc dịch vụ'),
                    ),
                  if (busy && quote == null) const LinearProgressIndicator(),
                  if (pending == null &&
                      (!reviewing ||
                          error != null ||
                          quote == null ||
                          referenceTotals[selectedHousehold] !=
                              quote?['totalVnd']))
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton.icon(
                        onPressed: busy ? null : getQuote,
                        icon: const Icon(Icons.refresh, size: 18),
                        label: const Text('Cập nhật giá'),
                      ),
                    ),
                  if (quote != null) ...[
                    if (referenceTotals[selectedHousehold]
                        case final int previous
                        when previous != quote!['totalVnd'])
                      Notice(
                        'Giá cũ ${money(previous)} · Giá mới ${money(quote!['totalVnd'] as int)}. Vui lòng xác nhận lại.',
                      ),
                    if (quote!['voucher'] case final Map voucher)
                      Text(
                        'Giá trước ưu đãi ${money(voucher['grossVnd'] as int)} · Giảm ${money(voucher['discountVnd'] as int)}',
                      ),
                    if (quote!['canHold'] == false)
                      Notice(
                        quote!['paymentUnavailable'] == true
                            ? 'Chuyển khoản tạm thời chưa khả dụng. Hãy chọn phương thức thanh toán khác.'
                            : 'Lịch này không còn nhận đặt. Vui lòng chọn khung giờ khác.',
                      ),
                    if (reviewing) ...[
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              records(quote!['items'])
                                      .every((item) => item['roomId'] != null)
                                  ? 'Thông tin đặt phòng'
                                  : 'Thông tin đặt chỗ',
                              style: _checkoutHeading,
                            ),
                          ),
                          if (pending == null)
                            TextButton(
                              onPressed: busy ? null : backToCart,
                              child: const Text('Chỉnh sửa'),
                            ),
                        ],
                      ),
                      for (final item in records(quote!['items']))
                        Card(
                          elevation: 0,
                          color: Colors.white,
                          margin: const EdgeInsets.symmetric(vertical: 8),
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(12, 14, 12, 0),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    _BookingThumb(
                                      widget.api,
                                      item,
                                      key: ValueKey((
                                        item['roomId'],
                                        item['serviceId'],
                                      )),
                                    ),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            groupName(selectedHousehold!, rows),
                                            style: _checkoutHeading,
                                          ),
                                          const SizedBox(height: 4),
                                          if (item['kind'] == 'ROOM' &&
                                              item['quantity'] != null &&
                                              item['unitPriceVnd'] is int) ...[
                                            Text(
                                              bookingWindow(item),
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: _bookingMuted,
                                              ),
                                            ),
                                            Text(
                                              "${item['quantity']} đêm · ${item['participants']} khách",
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: _bookingMuted,
                                              ),
                                            ),
                                          ] else ...[
                                            Text(
                                              '${object(item['snapshot'])['title']}',
                                              style: const TextStyle(
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            const SizedBox(height: 4),
                                            Text(
                                              '${bookingWindow(item)} · ${item['participants']} khách',
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: _bookingMuted,
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                if (item['kind'] == 'ROOM' &&
                                    item['quantity'] != null &&
                                    item['unitPriceVnd'] is int)
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${object(item['snapshot'])['title']}',
                                          style: const TextStyle(fontSize: 13),
                                        ),
                                      ),
                                      Text(
                                        '${money(item['unitPriceVnd'])}/đêm',
                                        style: const TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ],
                                  )
                                else ...[
                                  _OrderLines(item),
                                  Align(
                                    alignment: Alignment.centerRight,
                                    child: Text(
                                      money(item['totalVnd']),
                                      style: _checkoutHeading,
                                    ),
                                  ),
                                ],
                                ExpansionTile(
                                  tilePadding: EdgeInsets.zero,
                                  title: const Text('Điểm hẹn và điều kiện'),
                                  expandedCrossAxisAlignment:
                                      CrossAxisAlignment.start,
                                  children: [
                                    SizedBox(
                                      width: double.infinity,
                                      child: BookingConditions(
                                        snapshot: object(item['snapshot']),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      const SizedBox(height: 8),
                      const Text(
                        'Thông tin khách hàng',
                        style: _checkoutHeading,
                      ),
                      Card(
                        child: ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 12,
                          ),
                          key: const ValueKey('checkout-contact'),
                          leading: const CircleAvatar(
                            radius: 19,
                            backgroundColor: Color(0xffe6ecf4),
                            child: Icon(
                              Icons.person_rounded,
                              color: Color(0xff8da0b8),
                            ),
                          ),
                          title: Text(
                            name.text.isEmpty ? 'Thêm thông tin' : name.text,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          subtitle: Text(
                            phone.text,
                            style: const TextStyle(
                              fontSize: 13,
                              color: _bookingMuted,
                            ),
                          ),
                          trailing: Icon(
                            editingContact
                                ? Icons.expand_less
                                : Icons.chevron_right,
                          ),
                          onTap: pending != null || busy
                              ? null
                              : () => setState(
                                  () => editingContact = !editingContact,
                                ),
                        ),
                      ),
                      Form(
                        key: form,
                        child: Offstage(
                          offstage: !editingContact,
                          child: Column(
                            children: [
                              TextFormField(
                                controller: name,
                                enabled: !busy && pending == null,
                                decoration: const InputDecoration(
                                  labelText: 'Tên người liên hệ',
                                ),
                                maxLength: 150,
                                textInputAction: TextInputAction.next,
                                validator: (s) => s == null || s.trim().isEmpty
                                    ? 'Nhập tên liên hệ'
                                    : null,
                              ),
                              const SizedBox(height: 8),
                              TextFormField(
                                controller: phone,
                                textInputAction: TextInputAction.next,
                                enabled: !busy && pending == null,
                                decoration: const InputDecoration(
                                  labelText: 'Số điện thoại',
                                ),
                                keyboardType: TextInputType.phone,
                                validator: (s) =>
                                    RegExp(r'^\+?[0-9][0-9 ()-]{6,30}$')
                                        .hasMatch(s?.trim() ?? '')
                                    ? null
                                    : 'Nhập số điện thoại hợp lệ',
                              ),
                              const SizedBox(height: 14),
                              TextFormField(
                                controller: email,
                                enabled: !busy && pending == null,
                                decoration: const InputDecoration(
                                  labelText: 'Email liên hệ (tùy chọn)',
                                ),
                                keyboardType: TextInputType.emailAddress,
                              ),
                            ],
                          ),
                        ),
                      ),
                      if (pending == null && selectedHousehold != null)
                        discountField(selectedHousehold!),
                      if (quote!['paymentMethodOptions'] is List) ...[
                        const Text(
                          'Phương thức thanh toán',
                          style: _checkoutHeading,
                        ),
                        Card(
                          clipBehavior: Clip.antiAlias,
                          child: Column(
                            children: [
                              for (final option in [
                                'BANK_TRANSFER',
                                'AT_HOUSEHOLD',
                              ])
                                if ((quote!['paymentMethodOptions'] as List)
                                        .contains(option) ||
                                    option == 'BANK_TRANSFER')
                                  _PayChoice(
                                    transfer: option == 'BANK_TRANSFER',
                                    selected: quote!['paymentMethod'] == option,
                                    onTap:
                                        busy ||
                                            pending != null ||
                                            !(quote!['paymentMethodOptions']
                                                    as List)
                                                .contains(option) ||
                                            (option == 'BANK_TRANSFER' &&
                                                quote!['bankTransferAvailable'] !=
                                                    true)
                                        ? null
                                        : () {
                                            final id = selectedHousehold;
                                            if (id == null ||
                                                quote!['paymentMethod'] ==
                                                    option)
                                              return;
                                            paymentMethods[id] = option;
                                            getQuote();
                                          },
                                  ),
                            ],
                          ),
                        ),
                        if (quote!['bankTransferAvailable'] != true)
                          Notice(switch (quote!['bankTransferReason']) {
                            'NO_PAYMENT_REQUIRED' =>
                              'Đơn không phát sinh số tiền chuyển khoản.',
                            'SYNC_UNAVAILABLE' => 'VietQR đang chờ kết nối ngân hàng. Bạn có thể thanh toán với hộ.',
                            _ => 'VietQR chưa khả dụng. Bạn có thể thanh toán với hộ.',
                          }),
                        if (instant.isNotEmpty &&
                            (instant['paymentMinutes'] as num? ?? 15) < 5)
                          const Notice(
                            'Thời gian chuyển khoản còn ngắn. Nếu không kịp, hãy chọn thanh toán với hộ.',
                            error: true,
                          ),
                        if (quote!['directConfirmation'] == true)
                          const Notice(
                            'Đơn được xác nhận ngay. Bạn sẽ thanh toán với hộ theo thỏa thuận.',
                          ),
                      ],
                      if (instant.isNotEmpty) ...[
                        if (quote!['paymentFullOnly'] != true)
                          Notice(
                            'Đặt ngay · Giữ chỗ ${instant['paymentMinutes']} phút để thanh toán.',
                          ),
                        if (reviewing && quote!['paymentFullOnly'] != true)
                          SegmentedButton<String>(
                            segments: [
                              ButtonSegment(
                                value: 'ADVANCE',
                                label: Text(
                                  'Trả trước ${money(instant['advanceVnd'] as int)}',
                                ),
                              ),
                              ButtonSegment(
                                value: 'FULL',
                                label: Text(
                                  'Trả đủ ${money(instant['fullVnd'] as int)}',
                                ),
                              ),
                            ],
                            selected: {paymentMode},
                            onSelectionChanged: busy || pending != null
                                ? null
                                : (value) => setState(() {
                                    paymentMode = value.first;
                                    accepted = false;
                                  }),
                          ),
                        if (reviewing &&
                            paymentMode == 'ADVANCE' &&
                            quote!['paymentFullOnly'] != true)
                          Text(
                            'Còn lại sau khi trả trước: ${money((instant['fullVnd'] as int) - (instant['advanceVnd'] as int))}',
                          ),
                      ],
                      if (instant.isEmpty &&
                          quote!['paymentMethodOptions'] == null)
                        const ExpansionTile(
                          title: Text('Điều kiện giữ chỗ'),
                          children: [
                            Padding(
                              padding: EdgeInsets.all(12),
                              child: Text(
                                'Giữ chỗ tối đa 24 giờ và kết thúc trước giờ sử dụng 2 giờ. Hộ cần ít nhất 30 phút để phản hồi.',
                              ),
                            ),
                          ],
                        ),
                      if (quote!['holdExpiresAt'] != null &&
                          quote!['paymentMethodOptions'] == null)
                        Text(
                          'Hạn dự kiến: ${calendarTime(quote!['holdExpiresAt'])}',
                        ),
                      bill(quote!),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        value: accepted,
                        onChanged: busy || pending != null
                            ? null
                            : (v) => setState(() {
                                accepted = v ?? false;
                                if (accepted &&
                                    selectedHousehold != null &&
                                    quote?['totalVnd'] is int) {
                                  referenceTotals[selectedHousehold!] =
                                      quote!['totalVnd'] as int;
                                  if (error is ApiFailure &&
                                      (error as ApiFailure).code ==
                                          'QUOTE_CHANGED') {
                                    error = null;
                                  }
                                }
                              }),
                        title: const Text(
                          'Tôi đã kiểm tra hạng mục, thời gian, giá và điều kiện phục vụ.',
                        ),
                      ),
                    ],
                  ],
                  if (pending != null)
                    const Notice(
                      'Máy chủ chưa xác nhận kết quả. Thử lại gửi cùng yêu cầu để tránh tạo đơn trùng.',
                    ),
                ],
                if ((!reviewing || quote == null) &&
                    widget.api.bookingGroups.length > 1) ...[
                  const SizedBox(height: 20),
                  Text(
                    'Các hộ khác trong giỏ',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  for (final group in widget.api.bookingGroups.entries)
                    if (group.key != selectedHousehold)
                      Padding(
                        padding: const EdgeInsets.only(top: 12),
                        child: groupCard(group.key, group.value),
                      ),
                ],
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: widget.api.bookingGroups[selectedHousehold] == null
          ? null
          : SafeArea(
              minimum: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: Center(
                heightFactor: 1,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 740),
                  child: Row(
                    children: [
                      if (quote?['totalVnd'] is int) ...[
                        Expanded(
                          flex: 2,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                reviewing && instant.isNotEmpty
                                    ? (quote?['paymentFullOnly'] == true
                                          ? 'Tổng thanh toán'
                                          : 'Thanh toán kỳ này')
                                    : 'Tổng của hộ',
                              ),
                              Text(
                                money(
                                  reviewing && instant.isNotEmpty
                                      ? instant[quote?['paymentFullOnly'] ==
                                                        true ||
                                                    paymentMode == 'FULL'
                                                ? 'fullVnd'
                                                : 'advanceVnd']
                                            as int
                                      : quote!['totalVnd'] as int,
                                ),
                                style: Theme.of(context).textTheme.titleMedium
                                    ?.copyWith(
                                      fontSize: 18,
                                      fontWeight: FontWeight.w700,
                                    ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        flex: 3,
                        child: reviewing
                            ? FilledButton(
                                onPressed:
                                    busy ||
                                        (pending == null &&
                                            (!accepted ||
                                                quote?['canHold'] == false))
                                    ? null
                                    : hold,
                                child: busy
                                    ? const SizedBox.square(
                                        dimension: 20,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : Text(
                                        submitLabel,
                                        textAlign: TextAlign.center,
                                      ),
                              )
                            : FilledButton(
                                onPressed:
                                    busy ||
                                        quote == null ||
                                        (quote?['canHold'] == false &&
                                            quote?['paymentMethodOptions'] ==
                                                null)
                                    ? null
                                    : reviewCart,
                                child: const Text('Xem lại và xác nhận'),
                              ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    ),
  );
}

class BookingNotificationsPage extends StatefulWidget {
  const BookingNotificationsPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<BookingNotificationsPage> createState() =>
      _BookingNotificationsPageState();
}

class _BookingNotificationsPageState extends State<BookingNotificationsPage>
    with RefreshOnChanges<BookingNotificationsPage> {
  late final epoch = widget.api.epoch;
  Json? data;
  Object? error;
  int page = 1;
  bool unreadOnly = false;
  bool busy = false;
  bool opening = false;
  String group = '';
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'notifications'}, () async {
      await load();
    }, ready: () => !busy && !opening);
  }

  Future<void> load() async {
    if (!widget.api.signedIn || widget.api.epoch != epoch || busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request(
        'GET',
        '/notifications',
        query: {
          'page': page,
          'pageSize': 20,
          'unreadOnly': unreadOnly.toString(),
          if (group.isNotEmpty) 'group': group,
        },
      );
      if (mounted && widget.api.epoch == epoch) setState(() => data = result);
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> readAll() async {
    if (busy || opening || widget.api.epoch != epoch) return;
    setState(() => busy = true);
    try {
      await widget.api.request('POST', '/notifications/read-all');
      if (!mounted || widget.api.epoch != epoch) return;
      setState(() {
        page = 1;
        busy = false;
      });
      unawaited(widget.api.refreshUnreadNotifications());
      unawaited(widget.api.refreshUnreadExchanges());
      await load();
    } catch (failure) {
      if (mounted) {
        setState(() {
          busy = false;
          error = failure;
        });
      }
    }
  }

  Future<void> open(Json notification) async {
    if (busy || opening || widget.api.epoch != epoch || !widget.api.signedIn) {
      return;
    }
    setState(() => opening = true);
    try {
      await widget.api.request(
        'POST',
        '/notifications/${notification['id']}/read',
      );
      if (!mounted || widget.api.epoch != epoch) return;
      unawaited(widget.api.refreshUnreadNotifications());
      unawaited(widget.api.refreshUnreadExchanges());
      final navigation = object(notification['navigation']);
      if (navigation['screen'] == 'booking' &&
          navigation['bookingId'] != null) {
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => BookingDetailPage(
              api: widget.api,
              id: navigation['bookingId'].toString(),
              host: navigation['audience'] == 'host',
            ),
          ),
        );
      } else if (navigation['screen'] == 'request' ||
          navigation['screen'] == 'complaint') {
        final complaint = navigation['screen'] == 'complaint';
        final target = navigation[complaint ? 'complaintId' : 'requestId'];
        if (target != null) {
          await Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => CustomerRequestDetail(
                api: widget.api,
                id: target.toString(),
                host: navigation['audience'] == 'host',
                complaint: complaint,
              ),
            ),
          );
        }
      } else if ((widget.api.isHousehold ? _resourceLink(navigation) : null)
          case (final kind, final id)) {
        await Navigator.push<void>(
          context,
          MaterialPageRoute(
            builder: (_) => ResourceDetail(api: widget.api, kind: kind, id: id),
          ),
        );
      } else if (navigation['screen'] == 'householdApplication' &&
          widget.api.isHousehold) {
        await Navigator.push<void>(
          context,
          MaterialPageRoute(
            builder: (_) => Scaffold(
              appBar: AppBar(title: const Text('Hồ sơ hộ dân')),
              body: HouseholdHome(api: widget.api, showActivities: false),
            ),
          ),
        );
      } else if (navigation['screen'] == 'payoutHistory' &&
          widget.api.isHousehold) {
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => HostOutboundPage(
              api: widget.api,
              orderId: navigation['orderId']?.toString(),
              openBooking: (id) =>
                  BookingDetailPage(api: widget.api, id: id, host: true),
            ),
          ),
        );
      } else if ([
            'payoutAccount',
            'cooperation',
          ].contains(navigation['screen']) &&
          widget.api.isHousehold) {
        await Navigator.push<void>(
          context,
          MaterialPageRoute(
            builder: (_) => HostCooperationPage(
              api: widget.api,
              accountOnly: navigation['screen'] == 'payoutAccount',
            ),
          ),
        );
      } else if (navigation['screen'] == 'article' &&
          widget.api.isHousehold &&
          navigation['articleId'] != null) {
        await Navigator.push<void>(
          context,
          MaterialPageRoute(
            builder: (_) => HostArticlePage(
              api: widget.api,
              id: '${navigation['articleId']}',
            ),
          ),
        );
      } else if (navigation['screen'] == 'householdApplication' &&
          navigation['decision'] == 'APPROVED') {
        await widget.api.currentUser();
        if (!mounted || widget.api.epoch != epoch) return;
        final destination = await showDialog<ResourceKind>(
          context: context,
          builder: (context) => AlertDialog(
            title: Text(notification['title'].toString()),
            content: Text(notification['body'].toString()),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context, ResourceKind.place),
                child: Text(
                  navigation['initialPlaceId'] == null
                      ? 'Quản lý điểm phục vụ'
                      : 'Xem điểm đã duyệt',
                ),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(context, ResourceKind.service),
                child: const Text('Dịch vụ của tôi'),
              ),
            ],
          ),
        );
        if (destination != null && mounted && widget.api.isHousehold) {
          await Navigator.push<void>(
            context,
            MaterialPageRoute(
              builder: (_) =>
                  destination == ResourceKind.place &&
                      navigation['initialPlaceId'] != null
                  ? ResourceDetail(
                      api: widget.api,
                      kind: destination,
                      id: navigation['initialPlaceId'].toString(),
                    )
                  : ResourceList(api: widget.api, kind: destination),
            ),
          );
        }
      } else {
        await showDialog<void>(
          context: context,
          builder: (context) => AlertDialog(
            title: Text(notification['title'].toString()),
            content: Text(notification['body'].toString()),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Đóng'),
              ),
            ],
          ),
        );
      }
      if (mounted) await load();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => opening = false);
    }
  }

  (ResourceKind, String)? _resourceLink(Json navigation) {
    return switch ((
      navigation['screen'],
      navigation['serviceId'],
      navigation['placeId'],
    )) {
      ('serviceProfile', final String id, _) => (ResourceKind.service, id),
      ('placeProfile', _, final String id) => (ResourceKind.place, id),
      _ => null,
    };
  }

  bool _needsAttention(Json row) {
    if (row['readAt'] != null) return false;
    final type = row['type']?.toString() ?? '';
    final route = object(row['navigation']);
    return route['screen'] == 'request' ||
        route['screen'] == 'complaint' ||
        route['screen'] == 'serviceProfile' ||
        route['screen'] == 'placeProfile' ||
        route['screen'] == 'householdApplication' ||
        const {
          'BOOKING_HELD',
          'BOOKING_CANCEL_REQUESTED',
          'BOOKING_CHANGE_REQUESTED',
          'BOOKING_MONEY_UPDATED',
        }.contains(type);
  }

  Iterable<Widget> _customerAlerts(List<Json> rows) sync* {
    String? previous;
    for (final n in rows) {
      final date = calendarTime(n['createdAt']).split(' ').first;
      if (previous != date) {
        previous = date;
        yield Padding(
          padding: const EdgeInsets.fromLTRB(4, 16, 0, 6),
          child: Text(
            date,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        );
      }
      final type = n['type'].toString();
      final unread = n['readAt'] == null;
      final icon = type.contains('REFUND')
          ? Icons.currency_exchange_rounded
          : type.contains('PAYMENT') || type.contains('MONEY')
          ? Icons.account_balance_wallet_outlined
          : type.contains('CHANGE') || type.contains('REQUEST')
          ? Icons.edit_calendar_outlined
          : type.contains('CONFIRM')
          ? Icons.check_circle_outline_rounded
          : type.contains('BOOKING')
          ? Icons.event_available_outlined
          : Icons.notifications_outlined;
      String pretty(dynamic text) => text.toString().replaceAll(
        RegExp(r'\bbooking\b', caseSensitive: false),
        'đơn đặt',
      );
      yield ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        leading: CircleAvatar(
          backgroundColor: unread
              ? const Color(0xffddf4ec)
              : const Color(0xffedf1f4),
          child: Icon(
            icon,
            color: unread ? const Color(0xff075b46) : const Color(0xff627384),
          ),
        ),
        title: Text(
          pretty(n['title']),
          style: TextStyle(
            fontSize: 15,
            fontWeight: unread ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
        subtitle: Text(
          '${pretty(n['body'])}\n${calendarTime(n['createdAt']).split(' ').last}',
        ),
        trailing: unread
            ? const Badge(backgroundColor: Color(0xff08765a), smallSize: 9)
            : null,
        onTap: busy || opening ? null : () => open(n),
      );
    }
  }

  Widget _notification(Json n) {
    final route = object(n['navigation']);
    final unread = n['readAt'] == null;
    final label = switch (route['screen']) {
      'booking' => 'Xem đơn',
      'payoutHistory' => 'Xem bảng kê',
      'payoutAccount' => 'Xem tài khoản nhận tiền',
      'cooperation' => 'Xem hợp tác và gia hạn',
      'serviceProfile' => 'Xem dịch vụ',
      'placeProfile' => 'Xem nơi đón khách',
      'householdApplication' => 'Xem hồ sơ hộ',
      'request' || 'complaint' => 'Xem yêu cầu',
      'article' => 'Xem bài viết',
      _ => 'Xem thông báo',
    };
    return ListTile(
      leading: CircleAvatar(
        backgroundColor: unread
            ? const Color(0xffF4EAD6)
            : const Color(0xffE2EFE7),
        child: Icon(
          route['screen'] == 'booking'
              ? Icons.assignment_outlined
              : Icons.notifications_none,
          color: unread ? hostAmber : hostGreen,
        ),
      ),
      title: Text('${n['title']}', style: hostStrong),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${n['body']}'),
          Text(hostDate(n['createdAt']), style: hostNote),
          Text(
            label,
            style: const TextStyle(
              color: hostGreen,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
      trailing: unread
          ? const Icon(
              Icons.circle,
              color: hostGreen,
              size: 8,
              semanticLabel: 'Chưa đọc',
            )
          : null,
      onTap: busy || opening ? null : () => open(n),
    );
  }

  List<Widget> _hostNotifications(List<Json> rows) => [
    for (final (title, entries) in [
      ('Cần chú ý', rows.where(_needsAttention).toList()),
      ('Thông báo khác', rows.where((row) => !_needsAttention(row)).toList()),
    ])
      if (entries.isNotEmpty) ...[
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Text(title, style: hostStrong),
        ),
        Card(
          child: Column(
            children: [
              for (final (i, row) in entries.indexed) ...[
                if (i > 0) const Divider(height: 1, indent: 12, endIndent: 12),
                _notification(row),
              ],
            ],
          ),
        ),
      ],
  ];

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    page: () => Scaffold(
      appBar: AppBar(
        title: const Text('Thông báo'),
        actions: [
          if (widget.api.isHousehold && (data?['unreadCount'] as num? ?? 0) > 0)
            TextButton(
              onPressed: busy || opening ? null : readAll,
              child: const Text('Đọc tất cả'),
            ),
          if (!widget.api.isHousehold &&
              (data?['unreadCount'] as num? ?? 0) > 0)
            IconButton(
              onPressed: busy ? null : readAll,
              tooltip: 'Đánh dấu tất cả đã đọc',
              icon: const Icon(Icons.done_all_rounded),
            ),
          IconButton(
            onPressed: busy ? null : load,
            tooltip: 'Tải lại',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: widget.api.isHousehold ? double.infinity : 840,
          ),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (data != null)
                Text('${data!['unreadCount']} thông báo chưa đọc'),
              SwitchListTile(
                title: const Text('Chỉ chưa đọc'),
                value: unreadOnly,
                onChanged: busy
                    ? null
                    : (v) {
                        setState(() {
                          unreadOnly = v;
                          page = 1;
                        });
                        load();
                      },
              ),
              Builder(
                builder: (context) {
                  final chips = Wrap(
                    spacing: 8,
                    children: [
                      for (final (key, title) in const [
                        ('', 'Tất cả'),
                        ('BOOKINGS', 'Đơn đặt'),
                        ('REQUESTS', 'Yêu cầu'),
                        ('MONEY', 'Thu và hoàn tiền'),
                        ('SYSTEM', 'Hệ thống'),
                      ])
                        ChoiceChip(
                          label: Text(title),
                          selected: group == key,
                          onSelected: busy
                              ? null
                              : (_) {
                                  setState(() {
                                    group = key;
                                    page = 1;
                                  });
                                  load();
                                },
                        ),
                    ],
                  );
                  return widget.api.isHousehold
                      ? chips
                      : SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: chips,
                        );
                },
              ),
              if (busy) const LinearProgressIndicator(),
              if (error != null) ErrorPanel(error!, retry: load),
              if (data != null && records(data!['items']).isEmpty)
                const EmptyPanel('Chưa có thông báo trong bộ lọc này.'),
              if (widget.api.isHousehold)
                ..._hostNotifications(records(data?['items']))
              else
                ..._customerAlerts(records(data?['items'])),
              if (widget.api.isHousehold ||
                  page > 1 ||
                  (data?['total'] as num? ?? 0) > 20)
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 8,
                  children: [
                    TextButton(
                      onPressed: busy || page <= 1
                          ? null
                          : () {
                              setState(() => page--);
                              load();
                            },
                      child: const Text('Trang trước'),
                    ),
                    Text('Trang $page'),
                    TextButton(
                      onPressed:
                          busy || page * 20 >= (data?['total'] as int? ?? 0)
                          ? null
                          : () {
                              setState(() => page++);
                              load();
                            },
                      child: const Text('Trang sau'),
                    ),
                  ],
                ),
            ],
          ),
        ),
      ),
    ),
  );
}

class BookingListPage extends StatefulWidget {
  const BookingListPage({
    super.key,
    required this.api,
    this.host = false,
    this.initialStatus,
    this.toolbarBottom,
    this.onRequests,
    this.dateRange,
    this.embedded = false,
  });
  final TourismApi api;
  final bool host, embedded;
  final String? initialStatus;
  final PreferredSizeWidget? toolbarBottom;
  final VoidCallback? onRequests;
  final DateTimeRange? dateRange;
  @override
  State<BookingListPage> createState() => _BookingListPageState();
}

class _BookingListPageState extends State<BookingListPage>
    with RefreshOnChanges<BookingListPage> {
  late final epoch = widget.api.epoch;
  late String status = widget.initialStatus ?? '';
  int page = 1;
  HostGroup? group;
  String orderSource = '';
  String orderKind = '';
  String keyword = '';
  int revision = 0;
  late final previews = <String, Future<Json>>{};
  bool get activeHost =>
      mounted && widget.api.isHousehold && widget.api.epoch == epoch;
  Future<Json> grouped(int token) async {
    final chosen = group;
    final offset = (page - 1) * _hostPageSize;
    final query = <String, dynamic>{
      if (orderSource.isNotEmpty) 'source': orderSource,
      if (orderKind.isNotEmpty) 'orderKind': orderKind,
      if (keyword.isNotEmpty) 'q': keyword,
      if (dates case final range?) ...{
        'from': range.start.toUtc().toIso8601String(),
        'to': range.end.toUtc().toIso8601String(),
      },
    };
    final statuses = status.isNotEmpty
        ? [status]
        : switch (chosen) {
            HostGroup.action ||
            HostGroup.upcoming => ['PENDING', 'CANCEL_REQUESTED', 'CONFIRMED'],
            HostGroup.serving => ['CONFIRMED'],
            _ => [''],
          };
    final found = <String, Json>{};
    final now = DateTime.now();
    for (final filter in statuses) {
      if (filter == 'CANCEL_REQUESTED' && chosen == HostGroup.upcoming) {
        continue;
      }
      final params = {
        ...query,
        if (filter.isNotEmpty) 'status': filter,
        if (filter == 'PENDING')
          'sort': 'HOLD_EXPIRY'
        else if (filter == 'CONFIRMED' || filter == 'CANCEL_REQUESTED')
          'sort': 'START_TIME',
      };
      await for (final row in hostBookings(
        widget.api,
        params,
        active: () => activeHost && token == revision,
      )) {
        if (chosen == HostGroup.action &&
            filter == 'CONFIRMED' &&
            DateTime.tryParse("${row['firstStartsAt']}")?.isAfter(now) ==
                true) {
          break;
        }
        if (chosen != null && hostGroup(row, now: now) != chosen) continue;
        found["${row['id']}"] = row;
        if (found.length > offset + _hostPageSize) break;
      }
      if (found.length > offset + _hostPageSize) break;
    }
    final rows = found.values.skip(offset).take(_hostPageSize).toList();
    if (activeHost && token == revision) {
      previews.removeWhere((key, _) => !rows.any((b) => previewKey(b) == key));
    }
    List<Json> questions = [];
    Object? questionError;
    if (chosen == HostGroup.action &&
        page == 1 &&
        widget.onRequests != null &&
        activeHost &&
        revision == token) {
      try {
        final result = await widget.api.request(
          'GET',
          '/households/me/schedule-requests',
          query: {
            'excludeCancellation': 'true',
            'pageSize': 20,
            if (keyword.isNotEmpty) 'q': keyword,
          },
        );
        questions = records(result['items'])
            .where((r) => ['CUSTOMER', 'HOUSEHOLD'].contains(r['waitingOn']))
            .toList();
      } catch (e) {
        questionError = e;
      }
    }
    return {
      'items': rows,
      'questions': questions,
      'questionError': questionError,
      'hasNext': found.length > offset + _hostPageSize,
    };
  }

  String previewKey(Json row) =>
      "${row['id']}:${row['token']}:${row['fulfillmentStage']}";
  Future<Json> preview(Json row) => previews.putIfAbsent(
    previewKey(row),
    () => widget.api.request('GET', "$hostBookingPath/${row['id']}"),
  );
  void resetHost({HostGroup? filter, String state = '', String q = ''}) =>
      setState(() {
        page = 1;
        group = filter;
        status = state;
        keyword = q;
        search.text = q;
        future = null;
        load();
      });
  late DateTimeRange? dates = widget.dateRange;
  final search = TextEditingController();
  Future<Json>? future;
  Timer? refreshTimer;
  bool loading = false;
  @override
  void initState() {
    super.initState();
    if (widget.host && status.isEmpty && widget.dateRange == null) {
      group = HostGroup.action;
    }
    load();
    watchChanges(
      widget.api,
      {'bookings', if (widget.host) 'exchanges'},
      () async {
        if (widget.host) previews.clear();
        setState(load);
        await future;
      },
      ready: () => !loading,
    );
    refreshTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted &&
          (!widget.host || TickerMode.valuesOf(context).enabled) &&
          !loading &&
          widget.api.signedIn &&
          widget.api.epoch == epoch &&
          (ModalRoute.of(context)?.isCurrent ?? true)) {
        setState(load);
      }
    });
  }

  @override
  void dispose() {
    search.dispose();
    refreshTimer?.cancel();
    super.dispose();
  }

  void load() {
    if (widget.api.signedIn && widget.api.epoch == epoch) {
      loading = true;
      future = widget.host
          ? grouped(++revision)
          : widget.api.request(
              'GET',
              '/bookings',
              query: {
                'page': page,
                'pageSize': 20,
                if (orderSource.isNotEmpty) 'source': orderSource,
                if (orderKind.isNotEmpty) 'orderKind': orderKind,
                if (status.isNotEmpty) 'status': status,
                if (dates case final range?) ...{
                  'from': range.start.toUtc().toIso8601String(),
                  'to': range.end.toUtc().toIso8601String(),
                },
              },
            );
      final current = future!;
      current.then<void>(
        (_) {
          if (identical(current, future)) loading = false;
        },
        onError: (Object _, StackTrace _) {
          if (identical(current, future)) loading = false;
        },
      );
    }
  }

  void moveHost(int delta) => setState(() {
    page += delta;
    future = null;
    load();
  });
  void removeDates() => setState(() {
    dates = null;
    page = 1;
    future = null;
    load();
  });
  void clearHost() {
    orderSource = '';
    orderKind = '';
    dates = null;
    resetHost();
  }

  Future<void> reloadHost() async {
    if (!activeHost) return;
    setState(() {
      previews.clear();
      load();
    });
    try {
      await future;
    } catch (_) {
      /* FutureBuilder shows the failure. */
    }
  }

  void retryHost(Json b) => setState(() {
    previews.remove(previewKey(b));
  });
  Future<void> openHost(Json b) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) =>
            BookingDetailPage(api: widget.api, id: "${b['id']}", host: true),
      ),
    );
    await reloadHost();
  }

  void searchOrders() => resetHost(q: search.text.trim());

  Future<void> chooseDates() async {
    final selection = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099),
      helpText: 'Chọn khoảng ngày sử dụng dịch vụ',
    );
    if (!mounted || selection == null) return;
    DateTime midnight(DateTime day) => DateTime.utc(
      day.year,
      day.month,
      day.day,
    ).subtract(const Duration(hours: 7));
    final start = midnight(selection.start);
    final end = midnight(selection.end).add(const Duration(days: 1));
    if (end.difference(start).inDays > 93) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Chọn tối đa 93 ngày.')));
      return;
    }
    setState(() {
      dates = DateTimeRange(start: start, end: end);
      future = null;
      page = 1;
      load();
    });
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    host: widget.host,
    page: () => widget.host
        ? _hostList()
        : Scaffold(
            appBar: widget.embedded
                ? null
                : AppBar(
                    title: const Text('Lịch sử đặt chỗ'),
                    bottom: widget.toolbarBottom,
                    actions: [
                      if (!widget.host)
                        IconButton(
                          tooltip: 'Kiểm tra thao tác chưa rõ kết quả',
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) =>
                                  OperationRecoveryPage(api: widget.api),
                            ),
                          ),
                          icon: const Icon(Icons.restore),
                        ),
                      IconButton(
                        tooltip: 'Tải lại đơn đặt',
                        onPressed: () => setState(load),
                        icon: const Icon(Icons.refresh),
                      ),
                    ],
                  ),
            body: Center(
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: widget.host ? double.infinity : 840,
                ),
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (!widget.host)
                      ListenableBuilder(
                        listenable: widget.api,
                        builder: (context, _) => OutlinedButton.icon(
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              settings: const CustomerFocusRoute(),
                              builder: (_) =>
                                  BookingCheckoutPage(api: widget.api),
                            ),
                          ),
                          icon: const Icon(Icons.shopping_bag_outlined),
                          label: Text(
                            'Giỏ đặt chỗ (${widget.api.bookingCart.length})',
                          ),
                        ),
                      ),
                    Wrap(
                      spacing: 6,
                      children: [
                        for (final source in ['', 'ONLINE', 'OFFLINE'])
                          ChoiceChip(
                            label: Text(
                              hostOrderSource({'source': source}) ??
                                  'Tất cả nguồn',
                            ),
                            showCheckmark: false,
                            selected: orderSource == source,
                            onSelected: (_) => setState(() {
                              orderSource = source;
                              page = 1;
                              load();
                            }),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      initialValue: status,
                      decoration: const InputDecoration(
                        labelText: 'Lọc theo trạng thái',
                      ),
                      items: [
                        const DropdownMenuItem(
                          value: '',
                          child: Text('Tất cả'),
                        ),
                        for (final state in bookingStates.entries)
                          DropdownMenuItem(
                            value: state.key,
                            child: Text(state.value),
                          ),
                      ],
                      onChanged: (v) => setState(() {
                        status = v ?? '';
                        page = 1;
                        load();
                      }),
                    ),
                    const SizedBox(height: 12),
                    FutureBuilder<Json>(
                      future: future,
                      builder: (context, s) {
                        if (s.hasError) {
                          return ErrorPanel(
                            s.error!,
                            retry: () => setState(load),
                          );
                        }
                        if (!s.hasData) {
                          return const Center(
                            child: CircularProgressIndicator(),
                          );
                        }
                        final data = s.data!;
                        return Column(
                          children: [
                            if (records(data['items']).isEmpty)
                              const EmptyPanel(
                                'Chưa có đơn đặt trong trạng thái này.',
                              ),
                            for (final b in records(data['items']))
                              Card(
                                child: ListTile(
                                  title: Text(bookingReference(b)),
                                  subtitle: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        '${bookingStatusLabel(b)} · ${money(b['totalVnd'] as int)}\n'
                                        '${b['orderKind'] == 'PRODUCT' ? b['firstItemTitle'] ?? 'Sản phẩm' : calendarTime(b['firstStartsAt'])}',
                                      ),
                                      if (hostOrderSource(b)
                                          case final String label)
                                        Text(label),
                                      BookingPaymentProgress(booking: b),
                                      if ((object(
                                                    b['paymentOverview'],
                                                  )['dueVnd']
                                                  as num? ??
                                              0) >
                                          0)
                                        const Text('Thanh toán ngay'),
                                    ],
                                  ),
                                  isThreeLine: true,
                                  trailing: const Icon(Icons.chevron_right),
                                  onTap: () async {
                                    await Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        settings: widget.host
                                            ? null
                                            : const CustomerFocusRoute(),
                                        builder: (_) => BookingDetailPage(
                                          api: widget.api,
                                          id: b['id'].toString(),
                                          host: widget.host,
                                        ),
                                      ),
                                    );
                                    if (mounted) setState(load);
                                  },
                                ),
                              ),
                            PageButtons(
                              page: page,
                              total: data['total'] as int,
                              onPage: (v) => setState(() {
                                page = v;
                                load();
                              }),
                            ),
                          ],
                        );
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),
  );
}

class BookingDetailPage extends StatefulWidget {
  const BookingDetailPage({
    super.key,
    required this.api,
    required this.id,
    this.host = false,
    this.recordReceiptOnOpen = false,
  });
  final TourismApi api;
  final String id;
  final bool host, recordReceiptOnOpen;
  @override
  State<BookingDetailPage> createState() => _BookingDetailPageState();
}

Future<void> _showFinancialEntryImage(
  BuildContext context,
  TourismApi api,
  Json entry,
) {
  final image = api.request(
    'GET',
    '/bookings/${entry['bookingId']}/financial-entries/${entry['id']}/image',
    binary: true,
  );
  return showDialog<void>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: const Text('Ảnh minh chứng'),
      content: FutureBuilder<Json>(
        future: image,
        builder: (context, snapshot) {
          if (snapshot.hasError)
            return const Text('Chưa mở được ảnh minh chứng.');
          if (!snapshot.hasData) return const LinearProgressIndicator();
          return Image.memory(
            snapshot.data!['bytes'] as Uint8List,
            fit: BoxFit.contain,
          );
        },
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialog),
          child: const Text('Đóng'),
        ),
      ],
    ),
  );
}

class _BookingDetailPageState extends State<BookingDetailPage>
    with WidgetsBindingObserver, RefreshOnChanges<BookingDetailPage> {
  late final epoch = widget.api.epoch;
  Json? detail;
  Object? error;
  bool busy = false;
  Timer? timer;
  bool receiptPromptOpened = false;
  int loadVersion = 0;
  Json? cancellationRetry;
  String? fullAttemptKey;
  DateTime serverAt = DateTime.now().toUtc();
  DateTime loadedAt = DateTime.now().toUtc();
  DateTime get currentTime =>
      serverAt.add(DateTime.now().toUtc().difference(loadedAt));
  void applyDetail(Json data) {
    detail = data;
    loadedAt = DateTime.now().toUtc();
    serverAt =
        DateTime.tryParse(data['serverNow']?.toString() ?? '') ?? loadedAt;
    schedulePolling();
    if (widget.host && widget.recordReceiptOnOpen && !receiptPromptOpened) {
      receiptPromptOpened = true;
      final booking = object(data['booking']);
      if (data['payment'] == null &&
          ['CONFIRMED', 'COMPLETED'].contains(booking['status']) &&
          (object(booking['summary'])['balanceDueVnd'] as num? ?? 0) > 0) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted && ModalRoute.isCurrentOf(context) == true) {
            unawaited(record('RECEIPT'));
          }
        });
      }
    }
  }

  bool routeVisible = false;
  bool get canRefreshInBackground =>
      routeVisible &&
      WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed;

  String get path =>
      '${widget.host ? '/households/me/bookings' : '/bookings'}/${widget.id}';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    load();
    watchChanges(widget.api, {'bookings'}, () async {
      if (canRefreshInBackground) await load(background: true);
    }, ready: () => !busy);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final wasVisible = routeVisible;
    routeVisible = ModalRoute.isCurrentOf(context) ?? true;
    schedulePolling();
    if (!wasVisible && canRefreshInBackground && detail != null) {
      unawaited(load(background: true));
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    schedulePolling();
    if (canRefreshInBackground) unawaited(load(background: true));
  }

  void schedulePolling() {
    final booking = object(detail?['booking']);
    final hasPayment = records(object(detail?['payment'])['intents'])
        .any((i) => i['canApply'] == true);
    final shouldPoll =
        canRefreshInBackground &&
        (booking['status'] == 'PENDING' ||
            (widget.host && booking['status'] == 'CONFIRMED') ||
            booking['pendingCancellation'] != null ||
            hasPayment);
    if (!shouldPoll) {
      timer?.cancel();
      timer = null;
      return;
    }
    if (timer != null) return;
    timer = Timer.periodic(Duration(seconds: widget.host ? 30 : 5), (_) {
      if (mounted && canRefreshInBackground && !busy) {
        unawaited(load(background: true));
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    timer?.cancel();
    super.dispose();
  }

  Future<void> chooseNewSchedule(Json item) async {
    if (busy) return;
    final room = item['kind'] == 'ROOM';
    final id = room ? item['roomId'] : item['serviceId'];
    if (id == null) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final path = room ? 'rooms' : 'services';
      final data = await widget.api.request(
        'GET',
        '/public/$path/$id',
        authenticated: false,
      );
      if (!mounted) return;
      setState(() => busy = false);
      await selectBookingItem(
        context,
        widget.api,
        path,
        object(data[room ? 'room' : 'service']),
      );
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  DateTime? lastManualPaymentCheck;
  Future<void> checkPaymentStatus() async {
    final now = DateTime.now();
    if (lastManualPaymentCheck != null &&
        now.difference(lastManualPaymentCheck!) < const Duration(seconds: 10)) {
      return;
    }
    lastManualPaymentCheck = now;
    await load();
  }

  bool loadingDetail = false;
  Json visibleDetail(Json data) {
    final visible = Map<String, dynamic>.of(data)..remove('serverNow');
    final payment = object(data['payment']);
    if (payment['mode'] == 'PLATFORM_VERIFIED' && payment['sync'] is Map) {
      visible['payment'] = {
        ...payment,
        'sync': Map<String, dynamic>.of(object(payment['sync']))
          ..remove('lastSuccessAt'),
      };
    }
    return visible;
  }

  Future<void> load({bool background = false}) async {
    if (loadingDetail || !widget.api.signedIn || widget.api.epoch != epoch) {
      return;
    }
    loadingDetail = true;
    final version = ++loadVersion;
    try {
      final data = await widget.api.request('GET', path);
      if (mounted && widget.api.epoch == epoch && version == loadVersion) {
        if (error == null &&
            detail != null &&
            _sameBookingDetail(visibleDetail(detail!), visibleDetail(data))) {
          return;
        }
        setState(() {
          applyDetail(data);
          error = null;
        });
      }
    } catch (e) {
      if (mounted &&
          widget.api.epoch == epoch &&
          version == loadVersion &&
          (!background || detail == null)) {
        setState(() => error = e);
      }
    } finally {
      loadingDetail = false;
    }
  }

  bool can(String action) => detail?['allowedActions'] is List
      ? (detail!['allowedActions'] as List).contains(action)
      : !widget.host;

  Future<void> requestFullPayment() async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await widget.api.request(
        'POST',
        '$path/payment-attempts',
        body: {
          'mode': 'FULL',
          'idempotencyKey': fullAttemptKey ??= bookingKey(),
        },
      );
      await load();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> manageLink(bool revoke) async {
    if (busy) return;
    final epoch = widget.api.epoch;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        scrollable: true,
        title: Text(revoke ? 'Thu hồi mã nhận đơn?' : 'Chia sẻ mã nhận đơn'),
        content: Text(
          revoke ? 'Khách sẽ không thể dùng mã hiện tại.' : 'Chỉ cấp mã sau khi đã kiểm tra đúng khách. Mã mới dùng một lần trong 24 giờ và thay thế ngay mã cũ. Không hỏi mật khẩu của khách.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Để sau'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(revoke ? 'Thu hồi mã' : 'Cấp mã mới'),
          ),
        ],
      ),
    );
    if (!mounted || ok != true || busy || epoch != widget.api.epoch) return;
    setState(() => busy = true);
    try {
      final result = await widget.api.request(
        'POST',
        "$path/link/${revoke ? 'revoke' : 'issue'}",
        body: {},
      );
      if (!mounted || epoch != widget.api.epoch) return;
      if (!revoke) {
        final code = result['code'] as String;
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Mã nhận đơn'),
            scrollable: true,
            content: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                SelectableText(code, style: hostStrong),
                const SizedBox(height: 12),
                Text("Dùng một lần đến ${calendarTime(result['expiresAt'])}."),
                const Text(
                  'Gửi riêng cho khách. Khách vào Chuyến đi → Quản lý chuyến đi → Nhập mã đơn hộ gửi.',
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Đóng'),
              ),
              FilledButton(
                onPressed: () async {
                  await Clipboard.setData(ClipboardData(text: code));
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted)
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Đã sao chép mã nhận đơn.')),
                    );
                },
                child: const Text('Sao chép mã'),
              ),
            ],
          ),
        );
      }
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              e is ApiFailure
                  ? e.message
                  : 'Không thể cập nhật mã. Hãy tải lại đơn.',
            ),
          ),
        );
    } finally {
      if (mounted) {
        setState(() => busy = false);
        await load();
      }
    }
  }

  Future<void> transition(String action) async {
    if (busy || !can(action) || detail == null) return;
    final booking = object(detail!['booking']);
    final demoPayment = detail!['payment'] != null;
    final productOrder = booking['orderKind'] == 'PRODUCT';
    final quick = action == 'confirm' || action == 'complete';
    final title = {
      'confirm': 'Đồng ý nhận khách',
      'reject': 'Từ chối yêu cầu',
      'cancel': 'Hủy đơn đặt',
      'complete': productOrder
          ? 'Xác nhận đã giao sản phẩm tại hộ'
          : 'Xác nhận đã phục vụ đầy đủ',
    }[action]!;
    final reason = quick
        ? await showDialog<String>(
            context: context,
            builder: (dialog) => AlertDialog(
              title: Text(title),
              scrollable: true,
              content: productOrder
                  ? const Text(
                      'Xác nhận khách đã nhận sản phẩm. Số lượng đã giao sẽ được trừ khỏi tồn kho.',
                    )
                  : widget.host
                  ? HostCompletionCheck(
                      detail: detail!,
                      confirming: action == 'confirm',
                    )
                  : Text(
                      action == 'confirm'
                          ? demoPayment
                                ? 'Khách sẽ nhận yêu cầu thanh toán mô phỏng. Đơn được xác nhận khi đủ khoản thanh toán trước.'
                                : 'Bạn đồng ý đón khách theo lịch ${calendarTime(booking['firstStartsAt'])}. Khách sẽ nhận được thông báo.'
                          : 'Xác nhận tất cả hạng mục trong đơn đã kết thúc và được phục vụ đầy đủ.',
                    ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialog),
                  child: const Text('Quay lại'),
                ),
                FilledButton(
                  onPressed: () => Navigator.pop(
                    dialog,
                    action == 'confirm'
                        ? 'Hộ đồng ý đón khách theo lịch đã đặt.'
                        : productOrder
                        ? 'Hộ xác nhận khách đã nhận sản phẩm tại hộ.'
                        : 'Hộ xác nhận đã phục vụ đầy đủ tất cả hạng mục.',
                  ),
                  child: const Text('Xác nhận'),
                ),
              ],
            ),
          )
        : await askReason(
            context,
            title,
            scrollable: widget.host,
            description: action == 'cancel'
                ? 'Hủy giải phóng toàn bộ hạng mục. Khoản hoàn được ghi nhận riêng.'
                : null,
          );
    if (reason == null ||
        !mounted ||
        widget.api.epoch != epoch ||
        !widget.api.signedIn) {
      return;
    }
    loadVersion++;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final data = await widget.api.request(
        'POST',
        '$path/$action',
        body: {'expectedToken': booking['token'], 'reason': reason},
      );
      if (mounted && widget.api.epoch == epoch) {
        setState(() => applyDetail(data));
      }
    } catch (e) {
      if (widget.host && mounted) {
        await load();
        // A lost response may follow a successful command. Trust the fresh GET.
        if (!mounted || widget.api.epoch != epoch) return;
        final refreshed = object(detail?['booking']);
        const outcomes = {
          'confirm': 'CONFIRMED',
          'complete': 'COMPLETED',
          'reject': 'REJECTED',
          'cancel': 'CANCELLED',
        };
        if (refreshed['status'] == outcomes[action] &&
            refreshed['status'] != booking['status']) {
          return;
        }
      }
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> cancellationAction(String action) async {
    if (busy || cancellationRetry != null || detail == null) return;
    final b = object(detail!['booking']);
    final reason = await askReason(
      context,
      {
        'request': 'Gửi yêu cầu hủy',
        'withdraw': 'Rút yêu cầu hủy',
        'confirm': 'Xác nhận hủy',
      }[action]!,
      scrollable: widget.host,
      description: action == 'request'
          ? 'Yêu cầu được gửi ngay. Chỗ vẫn được giữ đến khi hộ xác nhận hủy; đơn chưa xác nhận vẫn hết hạn theo hạn cũ.'
          : action == 'confirm'
          ? 'Giải phóng chỗ của đơn này. Các khoản thu và hoàn tiền giữ nguyên để đối soát riêng.'
          : 'Tiếp tục booking theo thời hạn cũ, không gia hạn giữ chỗ.',
    );
    if (reason == null ||
        !mounted ||
        widget.api.epoch != epoch ||
        !widget.api.signedIn) {
      return;
    }
    final target = action == 'request'
        ? '/bookings/${widget.id}/cancellation-requests'
        : '$path/cancellation-requests/${object(b['pendingCancellation'])['id']}/$action';
    cancellationRetry = {
      'path': target,
      'body': {
        'expectedToken': b['token'],
        'idempotencyKey': bookingKey(),
        'reason': reason,
      },
    };
    await retryCancellation();
  }

  Future<void> retryCancellation() async {
    if (busy ||
        cancellationRetry == null ||
        widget.api.epoch != epoch ||
        !widget.api.signedIn) {
      return;
    }
    loadVersion++;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request(
        'POST',
        cancellationRetry!['path'].toString(),
        body: object(cancellationRetry!['body']),
      );
      if (!mounted || widget.api.epoch != epoch) return;
      setState(() {
        cancellationRetry = null;
        applyDetail(result);
      });
      // A replay returns the original decision; refresh to show subsequent changes.
      await load();
    } catch (e) {
      if (!mounted || widget.api.epoch != epoch) return;
      final definitive =
          e is ApiFailure &&
          [
            'STALE_VERSION',
            'HOLD_EXPIRED',
            'INVALID_STATE',
            'FORBIDDEN',
            'ACCOUNT_BLOCKED',
            'CANCELLATION_PENDING',
            'SERVICE_ALREADY_STARTED',
            'IDEMPOTENCY_CONFLICT',
            'INVALID_REQUEST',
            'VALIDATION_ERROR',
          ].contains(e.code);
      if (definitive) {
        cancellationRetry = null;
        await load();
      } else if (widget.host) {
        await load();
        if (object(detail?['booking'])['pendingCancellation'] == null) {
          cancellationRetry = null;
          if (object(detail?['booking'])['status'] == 'CANCELLED') return;
        }
      }
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<Uint8List?> pickEntryPhoto() async {
    try {
      final file = await FilePicker.pickFile(
        type: FileType.custom,
        allowedExtensions: ['jpg', 'jpeg', 'png', 'webp'],
      );
      if (file == null || !mounted) return null;
      const limit = 8 * 1024 * 1024;
      if (((await file.length()) ?? 0) > limit)
        throw const ApiFailure('PAYLOAD_TOO_LARGE');
      final bytes = await file.readAsBytes();
      if (bytes.length > limit) throw const ApiFailure('PAYLOAD_TOO_LARGE');
      return bytes;
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Không thể đọc ảnh. Hãy chọn ảnh JPG, PNG hoặc WebP dưới 8 MB.',
            ),
          ),
        );
      }
      return null;
    }
  }

  Future<void> attachEntryPhoto(Json entry) async {
    final bytes = await pickEntryPhoto();
    if (!mounted || bytes == null || busy || widget.api.epoch != epoch) return;
    setState(() => busy = true);
    try {
      await widget.api.request(
        'POST',
        '$path/financial-entries/${entry['id']}/image',
        bytes: bytes,
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Chưa xác nhận được ảnh. Kiểm tra lại trong Lịch sử và chứng từ.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
    if (mounted) await load();
  }

  Future<void> record(String type) async {
    final key = bookingKey(), b = object(detail!['booking']);
    Uint8List? proof;
    String? occurred;
    final receipt = type == 'RECEIPT';
    final canAttach = receipt || type == 'REFUND';
    final agreements = records(detail!['entries'])
        .where((e) => e['type'] == 'REFUND_AGREEMENT')
        .toList();
    await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: receipt ? 'Ghi khoản đã thu' : entryLabels[type]!,
          action: receipt ? 'Xác nhận đã nhận tiền' : 'Ghi nhận',
          description: type == 'REFUND_AGREEMENT'
              ? 'Thỏa thuận hoàn ghi nghĩa vụ; chỉ thực hoàn mới làm giảm tiền đang giữ.'
              : type == 'RECEIPT'
              ? 'Chỉ ghi khi đã nhận tiền. Kiểm tra lịch sử nếu khách đã trả khoản này trước đó.'
              : 'Chỉ ghi khi tiền đã được thu hoặc hoàn thực tế.',
          fields: [
            FieldSpec(
              'amountVnd',
              'Số tiền (VND)',
              kind: InputKind.integer,
              required: true,
              min: type == 'REFUND_ADJUSTMENT' ? -999999999999999 : 1,
              hint: type == 'REFUND_ADJUSTMENT'
                  ? 'Nhập phần tăng (dương) hoặc giảm (âm), không nhập tổng mới.'
                  : null,
            ),
            if (!['REFUND_AGREEMENT', 'REFUND_ADJUSTMENT'].contains(type))
              const FieldSpec(
                'paymentMethod',
                'Hình thức',
                kind: InputKind.choice,
                choices: {'CASH': 'Tiền mặt', 'BANK_TRANSFER': 'Chuyển khoản'},
                required: true,
              ),
            if (canAttach)
              const FieldSpec(
                'externalReference',
                'Mã giao dịch ngân hàng (nếu có)',
                maxLength: 150,
                showWhenKey: 'paymentMethod',
                showWhenValue: 'BANK_TRANSFER',
              ),
            if (['REFUND', 'REFUND_ADJUSTMENT'].contains(type))
              FieldSpec(
                'agreementId',
                'Thỏa thuận hoàn',
                kind: InputKind.choice,
                choices: {
                  for (final e in agreements)
                    e['id'].toString():
                        '#${e['id']} · ${money(e['amountVnd'] as int)}',
                },
                required: true,
              ),
            FieldSpec(
              'note',
              canAttach ? 'Ghi chú tùy chọn' : 'Lý do',
              required: !canAttach,
              maxLength: 2000,
            ),
          ],
          initial: {
            if (type == 'RECEIPT' &&
                (object(b['summary'])['balanceDueVnd'] as num? ?? 0) > 0)
              'amountVnd':
                  object(detail?['payment'])['outstandingVnd'] ??
                  object(b['summary'])['balanceDueVnd'],
            if (!['REFUND_AGREEMENT', 'REFUND_ADJUSTMENT'].contains(type))
              'paymentMethod': 'CASH',
            if (['REFUND', 'REFUND_ADJUSTMENT'].contains(type) &&
                agreements.length == 1)
              'agreementId': agreements.single['id'],
          },
          beforeActions: canAttach
              ? StatefulBuilder(
                  builder: (context, update) => OutlinedButton.icon(
                    onPressed: () async {
                      final bytes = await pickEntryPhoto();
                      if (context.mounted && bytes != null)
                        update(() => proof = bytes);
                    },
                    icon: Icon(
                      proof == null
                          ? Icons.add_a_photo_outlined
                          : Icons.check_circle_outline,
                    ),
                    label: Text(
                      proof == null
                          ? 'Thêm ảnh minh chứng'
                          : 'Đã chọn ảnh · Đổi ảnh',
                    ),
                  ),
                )
              : null,
          confirm: canAttach
              ? (context, input, _) {
                  final ref = (input['externalReference'] as String?)
                      ?.trim()
                      .toUpperCase();
                  final entries = records(detail!['entries']);
                  if (receipt &&
                      input['paymentMethod'] == 'BANK_TRANSFER' &&
                      ref != null &&
                      ref.isNotEmpty &&
                      entries.any(
                        (e) =>
                            e['type'] == 'RECEIPT' &&
                            e['paymentMethod'] == 'BANK_TRANSFER' &&
                            e['reversesEntryId'] == null &&
                            e['externalReference']
                                    ?.toString()
                                    .trim()
                                    .toUpperCase() ==
                                ref &&
                            !entries.any(
                              (other) => other['reversesEntryId'] == e['id'],
                            ),
                      )) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Đơn đã ghi nhận mã chuyển khoản này. Hãy kiểm tra lịch sử thu tiền.',
                        ),
                      ),
                    );
                    return Future.value(false);
                  }
                  final repeated = records(detail!['entries']).any((entry) {
                    final at = DateTime.tryParse('${entry['occurredAt']}');
                    return at != null &&
                        currentTime.difference(at).inMinutes.abs() <= 5 &&
                        entry['reversesEntryId'] == null &&
                        entry['type'] == type &&
                        entry['amountVnd'] == input['amountVnd'] &&
                        entry['paymentMethod'] == input['paymentMethod'];
                  });
                  return showDialog<bool>(
                    context: context,
                    builder: (dialog) => AlertDialog(
                      title: Text(
                        receipt
                            ? 'Kiểm tra khoản vừa nhận'
                            : 'Kiểm tra khoản đã trả',
                      ),
                      content: Text(
                        [
                          '${money(input['amountVnd'] as int)} · ${input['paymentMethod'] == 'CASH' ? 'Tiền mặt' : 'Chuyển khoản'}',
                          if (input['paymentMethod'] == 'BANK_TRANSFER' &&
                              ref != null &&
                              ref.isNotEmpty)
                            'Mã giao dịch ${input['externalReference']}',
                          if (repeated) 'Có khoản cùng số tiền và hình thức vừa được ghi. Chỉ xác nhận nếu đây là một giao dịch khác.',
                        ].join('\n\n'),
                      ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(dialog, false),
                          child: const Text('Sửa lại'),
                        ),
                        FilledButton(
                          onPressed: () => Navigator.pop(dialog, true),
                          child: const Text('Xác nhận'),
                        ),
                      ],
                    ),
                  );
                }
              : null,
          save: (input) async {
            occurred ??= bookingNow();
            final result = await widget.api.request(
              'POST',
              '$path/financial-entries',
              body: {
                ...input,
                'expectedToken': b['token'],
                'idempotencyKey': key,
                'type': type,
                'occurredAt': occurred,
                if (receipt) 'receiptPurpose': 'BALANCE',
                if (canAttach &&
                    (input['note'] as String? ?? '').trim().isEmpty)
                  'note': receipt
                      ? 'Hộ xác nhận đã nhận tiền.'
                      : 'Hộ xác nhận đã hoàn tiền.',
              },
            );
            if (proof case final bytes?) {
              final entryId = object(result['entry'])['id'];
              try {
                await widget.api.request(
                  'POST',
                  '$path/financial-entries/$entryId/image',
                  bytes: bytes,
                );
              } catch (_) {
                if (mounted && widget.api.epoch == epoch) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'Đã ghi tiền. Kiểm tra hoặc thêm lại ảnh ở Lịch sử và chứng từ.',
                      ),
                    ),
                  );
                }
              }
            }
            return result;
          },
        ),
      ),
    );
    if (mounted) await load();
  }

  Future<void> reverse(Json entry) async {
    final reason = await askReason(
      context,
      'Sửa khoản ghi nhầm #${entry['id']}',
      description:
          'Hệ thống ghi một dòng sửa riêng và lưu lại khoản gốc trong lịch sử.',
    );
    if (reason == null ||
        !mounted ||
        widget.api.epoch != epoch ||
        !widget.api.signedIn) {
      return;
    }
    final payload = {
      'expectedToken': object(detail!['booking'])['token'],
      'idempotencyKey': bookingKey(),
      'occurredAt': bookingNow(),
      'note': reason,
    };
    setState(() => busy = true);
    try {
      final response = await widget.api.request(
        'POST',
        '$path/financial-entries/${entry['id']}/reverse',
        body: payload,
      );
      if (mounted) setState(() => detail = response);
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> review() async {
    await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        settings: const CustomerFocusRoute(),
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Đánh giá chuyến đi',
          description: 'Đánh giá sẽ được Admin duyệt trước khi công khai.',
          action: 'Gửi đánh giá',
          fields: const [
            FieldSpec(
              'rating',
              'Số sao (1–5)',
              kind: InputKind.integer,
              required: true,
              min: 1,
              max: 5,
            ),
            FieldSpec(
              'comment',
              'Cảm nhận của bạn',
              kind: InputKind.paragraph,
              required: true,
              maxLength: 4000,
            ),
          ],
          initial: const {'rating': 5},
          save: (input) => widget.api.request(
            'POST',
            '/bookings/${widget.id}/review',
            body: input,
          ),
        ),
      ),
    );
    if (mounted) await load();
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    host: widget.host,
    page: () => Scaffold(
      appBar: AppBar(
        title: Text(widget.host ? 'Chi tiết đơn khách' : 'Chi tiết đặt chỗ'),
        actions: [
          IconButton(
            tooltip: 'Tải lại chi tiết',
            onPressed: busy ? null : load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: detail == null
          ? (error == null
                ? const Center(child: CircularProgressIndicator())
                : ErrorPanel(error!, retry: load))
          : Builder(
              builder: (context) {
                final b = object(detail!['booking']),
                    productOrder = b['orderKind'] == 'PRODUCT',
                    summary = object(b['summary']),
                    contact = object(b['contact']),
                    pending = b['status'] == 'PENDING',
                    cancelPending = b['pendingCancellation'] != null,
                    confirmed = b['status'] == 'CONFIRMED',
                    future =
                        productOrder ||
                        (DateTime.tryParse(b['firstStartsAt'].toString())
                                ?.isAfter(currentTime) ??
                            false);
                final payment = object(detail!['payment']);
                final intents = records(payment['intents']);
                final sync = object(payment['sync']);
                bool payable(Json intent) {
                  final expiry = DateTime.tryParse(
                    intent['expiresAt']?.toString() ?? '',
                  );
                  return intent['canApply'] == true &&
                      (expiry == null || expiry.isAfter(currentTime));
                }

                final awaitingPayment =
                    b['paymentStage'] == 'AWAITING_ADVANCE' && !cancelPending;
                final status = b['displayStatus'] ?? b['status'];
                final finance = object(b['financeStatus']);
                final refundFirst =
                    !widget.host &&
                    detail!['outbound'] != null &&
                    ([
                          'CANCELLED',
                          'CANCEL_REQUESTED',
                          'REJECTED',
                          'EXPIRED',
                          'NO_SHOW',
                        ].contains(status) ||
                        finance['refund'] == 'NEEDS_RECIPIENT');
                final paymentFirst = widget.host || intents.any(payable);
                final outboundPanel = BookingOutboundPanel(
                  api: widget.api,
                  bookingId: widget.id,
                  data: object(detail!['outbound']),
                  verified: payment['mode'] == 'PLATFORM_VERIFIED',
                  paidVnd: int.tryParse('${payment['appliedVnd']}'),
                  closed: [
                    'CANCELLED',
                    'EXPIRED',
                    'REJECTED',
                    'NO_SHOW',
                  ].contains(status),
                  host: widget.host,
                  reload: load,
                );
                final (icon, fill, tone) = switch (status) {
                  'CONFIRMED' || 'COMPLETED' => (
                    Icons.event_available_outlined,
                    const Color(0xFFE7F4EC),
                    const Color(0xFF075B46),
                  ),
                  'PENDING' || 'CANCEL_REQUESTED' => (
                    Icons.schedule_outlined,
                    const Color(0xFFFBF1DB),
                    const Color(0xFF79501C),
                  ),
                  'REJECTED' || 'CANCELLED' => (
                    Icons.event_busy_outlined,
                    const Color(0xFFFCEDE8),
                    const Color(0xFF8D3426),
                  ),
                  _ => (
                    Icons.receipt_long_outlined,
                    const Color(0xFFEEF1EF),
                    const Color(0xFF485954),
                  ),
                };
                final intro = <Widget>[
                  if (!widget.host) ...[
                    AnimatedContainer(
                      duration: motionTime(context, 180),
                      curve: Curves.easeOutCubic,
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: fill,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: tone.withValues(alpha: .2)),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Icon(icon, color: tone, size: 24),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  awaitingPayment
                                      ? widget.host
                                            ? 'Chờ khách thanh toán'
                                            : 'Chờ thanh toán'
                                      : bookingStatusLabel(
                                          b,
                                          host: widget.host,
                                        ),
                                  style: Theme.of(context).textTheme.titleLarge
                                      ?.copyWith(
                                        color: tone,
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                                if (widget.host && contact['name'] != null)
                                  Text(
                                    '${contact['name']} · ${calendarTime(b['firstStartsAt'])}',
                                  ),
                                if (!widget.host && confirmed && !productOrder)
                                  Text(
                                    '${calendarTime(b['firstStartsAt'])} – ${calendarTime(b['lastEndsAt'])}',
                                  ),
                                const SizedBox(height: 8),
                                Text(
                                  'Tổng giá trị ${money(b['totalVnd'] as int)}',
                                  style: Theme.of(context).textTheme.titleSmall,
                                ),
                                if (!widget.host && hostOrderSource(b) != null)
                                  Text(
                                    hostOrderSource(b)!,
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall,
                                  ),
                                if (widget.host || !awaitingPayment) ...[
                                  const SizedBox(height: 4),
                                  Text(
                                    'Mã đơn ${bookingReference(b)}',
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodySmall,
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (!widget.host) TripMilestones(booking: b),
                    const SizedBox(height: 10),
                    if (pending && payment['mode'] != 'PLATFORM_VERIFIED')
                      Notice(
                        '${awaitingPayment
                            ? 'Hạn thanh toán'
                            : widget.host
                            ? 'Trả lời trước'
                            : 'Chờ hộ trả lời trước'} ${calendarTime(b['holdExpiresAt'])}. Hết hạn, hệ thống sẽ giải phóng chỗ.',
                      ),
                  ],
                ];
                final payments = <Widget>[
                  if (refundFirst) ...[
                    if (finance['refund'] == 'PAID' &&
                        finance['settlement'] == 'PENDING')
                      const Notice(
                        'Đã hoàn đủ số tiền được duyệt. Nếp đang chốt sổ đơn này.',
                      ),
                    outboundPanel,
                  ],
                  if (!widget.host &&
                      detail!['allowedActions'] is List &&
                      can('enableBankTransfer'))
                    FilledButton.icon(
                      onPressed: busy ? null : requestFullPayment,
                      icon: const Icon(Icons.qr_code_2),
                      label: const Text('Thanh toán chuyển khoản VietQR'),
                    ),
                  if (!widget.host &&
                      detail!['allowedActions'] is List &&
                      can('payHeldRoom')) ...[
                    const Notice(
                      'Chỗ đang được giữ cho bạn. Mở mã QR và thanh toán trong thời hạn hiển thị để xác nhận đơn.',
                    ),
                    FilledButton.icon(
                      onPressed: busy ? null : requestFullPayment,
                      icon: const Icon(Icons.qr_code_2),
                      label: const Text('Thanh toán ngay bằng VietQR'),
                    ),
                  ],
                  if (payment.isNotEmpty && paymentFirst)
                    if (payment['mode'] == 'PLATFORM_VERIFIED')
                      CustomerTransferPayment(
                        host: widget.host,
                        payment: payment,
                        serverNow: currentTime,
                        onRefresh: checkPaymentStatus,
                        busy: busy,
                      )
                    else
                      Panel(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(switch (payment['mode']) {
                              'PLATFORM_VERIFIED' =>
                                'Thanh toán qua VietinBank',
                              'SEPAY_SANDBOX' => 'Thanh toán thử SePay',
                              _ => 'Thanh toán mô phỏng',
                            }, style: Theme.of(context).textTheme.titleMedium),
                            if (sync.isNotEmpty) ...[
                              Text(switch (sync['status']) {
                                'HEALTHY' =>
                                  payment['mode'] == 'PLATFORM_VERIFIED'
                                      ? 'Đang theo dõi giao dịch ngân hàng'
                                      : 'Đang theo dõi giao dịch thử',
                                'CONFIGURATION_REQUIRED' =>
                                  'Chưa xác minh được cấu hình SePay',
                                'RETRYING' =>
                                  'Đang đối soát · Kết nối SePay tạm gián đoạn',
                                _ =>
                                  payment['mode'] == 'PLATFORM_VERIFIED'
                                      ? 'Đang kết nối SePay'
                                      : 'Đang kết nối SePay Test Mode',
                              }),
                              if (sync['lastSuccessAt'] != null)
                                Text(
                                  'Đồng bộ gần nhất ${calendarTime(sync['lastSuccessAt'])}',
                                ),
                              if (!widget.host)
                                TextButton.icon(
                                  onPressed: busy ? null : checkPaymentStatus,
                                  icon: const Icon(Icons.refresh),
                                  label: const Text('Kiểm tra lại thanh toán'),
                                ),
                            ],
                            if (payment['mode'] == 'PLATFORM_VERIFIED')
                              const Text(
                                'Thanh toán bằng tiền thật. Kiểm tra tên người nhận và số tiền trước khi chuyển.',
                              )
                            else
                              const Text(
                                'Môi trường thử nghiệm. Vui lòng không chuyển tiền.',
                              ),
                            if (intents.isEmpty && pending)
                              Text(
                                detail!['allowedActions'] is List &&
                                        can('payHeldRoom')
                                    ? 'Chỗ đã được giữ. Bấm Thanh toán ngay để mở mã QR.'
                                    : 'Có thể thanh toán sau khi hộ đồng ý phục vụ.',
                              ),
                            if (intents.isNotEmpty) ...[
                              Text(
                                'Đã tính vào đơn ${money(payment['appliedVnd'] as int)}',
                              ),
                              if (pending || confirmed)
                                Text(
                                  'Còn lại ${money(payment['outstandingVnd'] as int)}',
                                ),
                            ],
                            for (final intent in {
                              for (final i in intents.where(payable))
                                '${i['purpose']}:${i['mode'] ?? 'STANDARD'}': i,
                            }.values) ...[
                              const Divider(),
                              Text(
                                intent['mode'] == 'FULL'
                                    ? 'Thanh toán toàn bộ'
                                    : intent['purpose'] == 'BOOKING_ADVANCE'
                                    ? 'Thanh toán trước'
                                    : intent['purpose'] == 'BOOKING_ADJUSTMENT'
                                    ? 'Thanh toán phần điều chỉnh hoặc dịch vụ bổ sung'
                                    : 'Thanh toán phần còn lại',
                              ),
                              Text(
                                'Cần thanh toán ${money((intent['requiredVnd'] as int) - (intent['paidVnd'] as int))} trước ${calendarTime(intent['expiresAt'])}',
                              ),
                              if (!widget.host &&
                                  payment['mode'] == 'PLATFORM_VERIFIED' &&
                                  payment['instructions'] == null)
                                const Notice(
                                  'Đang kết nối ngân hàng. Vui lòng chờ mã QR thanh toán.',
                                )
                              else if (!widget.host)
                                PaymentInstructions(
                                  data: object(payment['instructions']),
                                  reference: intent['referenceCode'].toString(),
                                  sandboxQr: intent['sandboxQrPng'] as String?,
                                  paymentQr: intent['paymentQrPng'] as String?,
                                  onRetry: checkPaymentStatus,
                                  amount:
                                      ((intent['requiredVnd'] as int) -
                                              (intent['paidVnd'] as int))
                                          .clamp(0, 999999999999999)
                                          .toInt(),
                                ),
                            ],
                            if (!widget.host &&
                                object(
                                      detail!['terms'],
                                    )['instantPaymentMode'] ==
                                    null &&
                                payment['instructions'] != null &&
                                intents.any(
                                  (i) =>
                                      i['canApply'] == true &&
                                      i['purpose'] == 'BOOKING_ADVANCE',
                                ) &&
                                !intents.any((i) => i['mode'] == 'FULL'))
                              OutlinedButton(
                                onPressed: busy ? null : requestFullPayment,
                                child: const Text(
                                  'Chuẩn bị thanh toán toàn bộ',
                                ),
                              ),
                            if (payment['needsReview'] == true)
                              Text(
                                payment['mode'] == 'PLATFORM_VERIFIED'
                                    ? 'Có khoản thanh toán cần quản trị viên đối soát.'
                                    : 'Có khoản mô phỏng cần quản trị viên đối soát.',
                              ),
                          ],
                        ),
                      ),
                ];
                final progress = <Widget>[
                  if (detail!['fulfillment'] != null &&
                      (widget.host ||
                          ![
                            'EXPIRED',
                            'REJECTED',
                            'CANCELLED',
                          ].contains(status) ||
                          object(detail!['fulfillment'])['arrivalAt'] != null ||
                          ((object(detail!['fulfillment'])['handledItems']
                                      as num?) ??
                                  0) >
                              0 ||
                          (object(detail!['fulfillment'])['actions'] as List?)
                                  ?.isNotEmpty ==
                              true ||
                          records(object(detail!['fulfillment'])['decisions'])
                              .isNotEmpty))
                    BookingFulfillmentPanel(
                      api: widget.api,
                      path: path,
                      detail: detail!,
                      host: widget.host,
                      reload: load,
                      requestKey: bookingKey,
                    ),
                ];
                final supplement = <Widget>[
                  if (widget.host && can('proposeSupplement'))
                    OutlinedButton.icon(
                      onPressed: busy
                          ? null
                          : () async {
                              await requestBookingChange(
                                context,
                                widget.api,
                                b,
                                host: true,
                                supplement: true,
                              );
                              if (mounted) load();
                            },
                      icon: const Icon(Icons.add_circle_outline),
                      label: const Text('Bổ sung dịch vụ đang phục vụ'),
                    ),
                ];
                final outbound = <Widget>[
                  if (detail!['outbound'] != null && !refundFirst)
                    if (widget.host || finance['refund'] != 'NONE')
                      outboundPanel
                    else
                      ExpansionTile(
                        title: const Text('Chứng từ và lịch sử thanh toán'),
                        children: [outboundPanel],
                      ),
                  if (payment.isNotEmpty && !paymentFirst)
                    ExpansionTile(
                      title: const Text('Tóm tắt thanh toán'),
                      children: [
                        ListTile(
                          title: const Text('Đã thanh toán'),
                          trailing: Text(
                            money(
                              (payment['appliedVnd'] as num?)?.toInt() ?? 0,
                            ),
                          ),
                        ),
                        if (payment['needsReview'] == true)
                          const ListTile(
                            title: Text(
                              'Có khoản thanh toán đang được quản trị viên đối soát.',
                            ),
                          ),
                      ],
                    ),
                ];
                final issues = <Widget>[
                  if (error != null)
                    ErrorPanel(
                      error!,
                      retry: widget.host && !busy ? load : null,
                    ),
                ];
                final customerNote = hostCustomerNote(
                  b,
                  object(detail!['terms'])['customerRequest'],
                );
                final note = <Widget>[
                  if (widget.host && customerNote.isNotEmpty)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Yêu cầu của khách'),
                      subtitle: Text(customerNote),
                    ),
                ];
                final actions = <Widget>[
                  if (cancelPending) ...[
                    Notice(
                      'Yêu cầu hủy lúc ${widget.host ? hostDate(object(b['pendingCancellation'])['createdAt']) : calendarTime(object(b['pendingCancellation'])['createdAt'])}. ${object(b['pendingCancellation'])['reason']}\n${productOrder ? 'Sản phẩm vẫn được giữ đến khi hộ xác nhận hủy.' : 'Chỗ vẫn được giữ đến khi hộ xác nhận hủy.'} Khoản thu/hoàn được xử lý riêng.',
                    ),
                    if (widget.host && can('confirmCancellation'))
                      FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: hostRed),
                        onPressed: busy || cancellationRetry != null
                            ? null
                            : () => cancellationAction('confirm'),
                        child: const Text('Xác nhận hủy theo yêu cầu khách'),
                      ),
                    if (!widget.host && future && can('withdrawCancellation'))
                      OutlinedButton(
                        onPressed: busy || cancellationRetry != null
                            ? null
                            : () => cancellationAction('withdraw'),
                        child: const Text('Rút yêu cầu hủy'),
                      ),
                  ],
                  if (cancellationRetry != null) ...[
                    const Notice(
                      'Chưa xác định được kết quả. Thử lại cùng yêu cầu để tránh xử lý trùng.',
                    ),
                    FilledButton(
                      onPressed: busy ? null : retryCancellation,
                      child: const Text('Thử lại thao tác hủy'),
                    ),
                  ],
                  if (widget.host &&
                      pending &&
                      !cancelPending &&
                      (can('confirm') || can('reject'))) ...[
                    if (can('confirm'))
                      FilledButton(
                        onPressed: busy ? null : () => transition('confirm'),
                        child: Text('Đồng ý nhận khách'),
                      ),
                    if (can('reject'))
                      OutlinedButton(
                        onPressed: busy ? null : () => transition('reject'),
                        child: const Text('Từ chối'),
                      ),
                  ],
                  if (widget.host &&
                      can('complete') &&
                      !cancelPending &&
                      confirmed &&
                      (productOrder ||
                          (DateTime.tryParse(b['lastEndsAt'].toString())
                                  ?.isBefore(currentTime) ??
                              false)))
                    FilledButton(
                      onPressed: busy ? null : () => transition('complete'),
                      child: Text(
                        productOrder
                            ? 'Xác nhận đã giao sản phẩm tại hộ'
                            : 'Xác nhận hoàn thành',
                      ),
                    ),
                ];
                final closed = <Widget>[
                  for (final request in records(
                    detail!['cancellations'],
                  ).where((r) => r['status'] != 'OPEN'))
                    ListTile(
                      title: Text(
                        {
                              'ACCEPTED': 'Hộ đã xác nhận hủy',
                              'WITHDRAWN': 'Khách đã rút yêu cầu hủy',
                              'CLOSED': 'Yêu cầu hủy đã đóng',
                            }[request['status']] ??
                            request['status'].toString(),
                      ),
                      subtitle: Text(
                        '${request['reason']}\n${request['closedReason'] ?? ''} · ${widget.host ? hostDate(request['closedAt']) : calendarTime(request['closedAt'])}',
                      ),
                    ),
                  if (b['closedReason'] != null)
                    Notice(b['closedReason'].toString()),
                ];
                final items = <Widget>[
                  if (records(detail!['items']).isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Text(
                      widget.host ? 'Khách đã đặt' : 'Lịch và hạng mục đã đặt',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 6),
                  ],
                  for (final item in records(detail!['items']))
                    if (widget.host)
                      _HostBookedService(item)
                    else
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                object(item['snapshot'])['title'].toString(),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 6),
                              Text(
                                bookingWindow(item),
                                style: Theme.of(context).textTheme.bodyMedium,
                              ),
                              Text(
                                '${item['participants']} khách · ${money(item['totalVnd'] as int)}',
                                style: TextStyle(
                                  color: Theme.of(context).colorScheme.primary,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              _OrderLines(item),
                              ExpansionTile(
                                tilePadding: EdgeInsets.zero,
                                childrenPadding: const EdgeInsets.only(
                                  bottom: 8,
                                ),
                                expandedCrossAxisAlignment:
                                    CrossAxisAlignment.start,
                                leading: const Icon(Icons.place_outlined),
                                title: const Text('Điểm hẹn và điều kiện'),
                                children: [
                                  SizedBox(
                                    width: double.infinity,
                                    child: BookingConditions(
                                      snapshot: object(item['snapshot']),
                                    ),
                                  ),
                                  Text(
                                    '${item['quantity']} ${label(item['pricingType'])}',
                                  ),
                                ],
                              ),
                              if (!widget.host &&
                                  [
                                    'EXPIRED',
                                    'REJECTED',
                                    'CANCELLED',
                                  ].contains(status) &&
                                  (item['roomId'] != null ||
                                      item['serviceId'] != null))
                                OutlinedButton.icon(
                                  onPressed: busy
                                      ? null
                                      : () => chooseNewSchedule(item),
                                  icon: const Icon(
                                    Icons.calendar_month_outlined,
                                  ),
                                  label: const Text('Chọn lịch mới'),
                                ),
                            ],
                          ),
                        ),
                      ),
                  const SizedBox(height: 12),
                ];
                final contacts = <Widget>[
                  Panel(
                    child: ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.contact_phone_outlined),
                      title: const Text('Liên hệ đặt chỗ'),
                      subtitle: Text(
                        [
                          '${contact['name']} · ${contact['phone']}',
                          if (contact['email'] != null) '${contact['email']}',
                        ].join('\n'),
                      ),
                    ),
                  ),
                  if (b['customerId'] != null)
                    OutlinedButton.icon(
                      onPressed: () =>
                          openChat(context, widget.api, 'BOOKING', widget.id),
                      icon: const Icon(
                        Icons.chat_bubble_outline_rounded,
                        size: 18,
                      ),
                      label: Text(
                        widget.host ? 'Nhắn tin với khách' : 'Nhắn tin với hộ',
                      ),
                    ),
                ];
                final changes = <Widget>[
                  if (can(widget.host ? 'proposeChange' : 'requestChange'))
                    OutlinedButton(
                      onPressed: busy
                          ? null
                          : () async {
                              await requestBookingChange(
                                context,
                                widget.api,
                                b,
                                host: widget.host,
                                flexible: object(detail?['fulfillment'])
                                    .isNotEmpty,
                              );
                              if (mounted) load();
                            },
                      child: Text(
                        widget.host
                            ? 'Đề xuất điều chỉnh đơn'
                            : 'Đề nghị đổi ngày / giờ',
                      ),
                    ),
                  if ((pending || confirmed) &&
                      future &&
                      !cancelPending &&
                      can(widget.host ? 'cancel' : 'requestCancellation'))
                    OutlinedButton(
                      onPressed: busy || cancellationRetry != null
                          ? null
                          : () => widget.host
                                ? transition('cancel')
                                : cancellationAction('request'),
                      child: Text(
                        widget.host ? 'Hủy đơn của khách' : 'Yêu cầu hủy đơn',
                      ),
                    ),
                  if (!widget.host)
                    TextButton.icon(
                      onPressed: () => sendCustomerComplaint(
                        context,
                        widget.api,
                        householdId: '${b['householdId']}',
                        bookingId: widget.id,
                        subject: 'Hỗ trợ đơn ${bookingReference(b)}',
                      ),
                      icon: const Icon(Icons.support_agent),
                      label: const Text('Cần hỗ trợ / Báo vấn đề'),
                    ),
                ];
                final ledger = <Widget>[
                  if (payment.isEmpty) ...[
                    if (b['paymentMethod'] == 'AT_HOUSEHOLD' &&
                        ['CONFIRMED', 'COMPLETED'].contains(b['status']))
                      Notice(
                        (summary['balanceDueVnd'] as num? ?? 0) == 0
                            ? 'Thanh toán với hộ · Đã thanh toán đủ'
                            : (summary['receivedVnd'] as num? ?? 0) > 0
                            ? 'Thanh toán với hộ · Đã thanh toán một phần'
                            : 'Thanh toán với hộ · Chưa thanh toán',
                      ),
                    const Divider(height: 32),
                    Text(
                      widget.host
                          ? 'Thu và hoàn của đơn'
                          : 'Thu và hoàn tiền do hộ ghi nhận',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 8),
                    Panel(
                      child: Column(
                        children: [
                          for (final (title, key) in const [
                            ('Đã thu', 'receivedVnd'),
                            ('Đã hoàn', 'refundedVnd'),
                            ('Hộ đang giữ', 'netReceivedVnd'),
                            ('Còn phải thu', 'balanceDueVnd'),
                            ('Còn phải hoàn', 'refundDueVnd'),
                          ])
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 5),
                              child: Row(
                                children: [
                                  Expanded(child: Text(title)),
                                  const SizedBox(width: 8),
                                  Flexible(
                                    child: Text(
                                      money(summary[key] as int),
                                      textAlign: TextAlign.end,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (widget.host &&
                        ![
                          'PENDING',
                          'REJECTED',
                          'EXPIRED',
                        ].contains(b['status']))
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          if ([
                                'CONFIRMED',
                                'COMPLETED',
                              ].contains(b['status']) &&
                              (summary['balanceDueVnd'] as num? ?? 0) > 0)
                            OutlinedButton(
                              onPressed: busy ? null : () => record('RECEIPT'),
                              child: const Text('Ghi thu tiền'),
                            ),
                          OutlinedButton(
                            onPressed: busy
                                ? null
                                : () => record('REFUND_AGREEMENT'),
                            child: const Text('Thỏa thuận hoàn'),
                          ),
                          if (records(detail!['entries'])
                              .any((e) => e['type'] == 'REFUND_AGREEMENT'))
                            OutlinedButton(
                              onPressed: busy
                                  ? null
                                  : () => record('REFUND_ADJUSTMENT'),
                              child: const Text('Điều chỉnh khoản hoàn'),
                            ),
                          if ((summary['refundDueVnd'] as num? ?? 0) > 0)
                            OutlinedButton(
                              onPressed: busy ? null : () => record('REFUND'),
                              child: const Text('Ghi hoàn tiền'),
                            ),
                        ],
                      ),
                    for (final entry in records(detail!['entries']))
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          '${entryLabels[entry['type']] ?? entry['type']} ${entry['reversesEntryId'] != null ? '(sửa khoản ghi nhầm)' : ''} · ${money(entry['amountVnd'] as int)}',
                        ),
                        subtitle: Text(
                          [
                            if (_directMethod(entry) case final method?) method,
                            if (entry['externalReference'] case final String ref
                                when widget.host && ref.isNotEmpty)
                              'Mã giao dịch $ref',
                            if (entry['note'] case final String note
                                when note.isNotEmpty)
                              note,
                            widget.host
                                ? hostDate(entry['occurredAt'])
                                : calendarTime(entry['occurredAt']),
                          ].join('\n'),
                        ),
                        onTap: entry['hasEvidence'] == true
                            ? () => _showFinancialEntryImage(
                                context,
                                widget.api,
                                entry,
                              )
                            : null,
                        leading: entry['hasEvidence'] == true
                            ? const Icon(
                                Icons.image_outlined,
                                semanticLabel: 'Xem ảnh minh chứng',
                              )
                            : widget.host &&
                                  entry['reversesEntryId'] == null &&
                                  ['RECEIPT', 'REFUND'].contains(entry['type'])
                            ? IconButton(
                                tooltip: 'Thêm ảnh minh chứng',
                                icon: const Icon(Icons.add_a_photo_outlined),
                                onPressed: busy
                                    ? null
                                    : () => attachEntryPhoto(entry),
                              )
                            : null,
                        trailing:
                            widget.host &&
                                entry['reversesEntryId'] == null &&
                                ['RECEIPT', 'REFUND'].contains(entry['type']) &&
                                !records(detail!['entries']).any(
                                  (e) => e['reversesEntryId'] == entry['id'],
                                )
                            ? IconButton(
                                tooltip: 'Sửa khoản ghi nhầm',
                                onPressed: busy ? null : () => reverse(entry),
                                icon: const Icon(Icons.undo),
                              )
                            : null,
                      ),
                  ],
                ];
                final tail = <Widget>[
                  const Divider(height: 32),
                  if (detail!['review'] != null)
                    BookingReviewCard(
                      review: object(detail!['review']),
                      onReply: widget.host
                          ? () async {
                              await submitReviewReply(
                                context,
                                widget.api,
                                object(detail!['review']),
                              );
                              if (mounted) await load();
                            }
                          : null,
                    )
                  else if (!widget.host && b['status'] == 'COMPLETED')
                    FilledButton(
                      onPressed: review,
                      child: const Text('Viết đánh giá'),
                    ),
                  if (records(detail!['history']).isNotEmpty)
                    ExpansionTile(
                      leading: const Icon(Icons.history),
                      title: const Text('Lịch sử xử lý'),
                      children: [
                        for (final h in records(detail!['history']))
                          ListTile(
                            title: Text(
                              bookingStates[h['to']] ?? h['to'].toString(),
                            ),
                            subtitle: Text(
                              '${widget.host ? hostDate(h['createdAt']) : calendarTime(h['createdAt'])} · ${h['reason'] ?? ''}',
                            ),
                          ),
                      ],
                    ),
                ];

                if (productOrder) {
                  final pickup = object(object(detail!['terms'])['pickup']);
                  final note = object(detail!['terms'])['customerRequest'];
                  final purchaseItems = records(detail!['productItems']);
                  final phoneNumber = phoneUri(contact['phone']?.toString());
                  return Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 620),
                      child: ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          ...issues,
                          Text(
                            bookingStatusLabel(b),
                            style: Theme.of(context).textTheme.headlineSmall,
                          ),
                          Text(
                            "${bookingReference(b)} · ${pickup['title'] ?? object(detail!['terms'])['householdTitle']}",
                          ),
                          if (widget.host)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text('${contact['name']}'),
                              subtitle: Text('${contact['phone']}'),
                              trailing: phoneNumber == null
                                  ? null
                                  : IconButton(
                                      tooltip: 'Gọi khách',
                                      icon: const Icon(Icons.call_outlined),
                                      onPressed: () => launchUrl(phoneNumber),
                                    ),
                            ),
                          TextButton.icon(
                            onPressed: () => openChat(
                              context,
                              widget.api,
                              'BOOKING',
                              widget.id,
                            ),
                            icon: const Icon(Icons.forum_outlined),
                            label: Text(
                              widget.host ? 'Nhắn tin với khách' : 'Liên hệ hộ',
                            ),
                          ),
                          Text(
                            'Sản phẩm đã đặt',
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          for (final item in purchaseItems)
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              leading: item['imageUrl'] is String
                                  ? SizedBox(
                                      width: 48,
                                      height: 48,
                                      child: ApiPhoto(
                                        api: widget.api,
                                        url: item['imageUrl'] as String,
                                        authenticated: false,
                                        height: 48,
                                        width: 48,
                                      ),
                                    )
                                  : const Icon(Icons.shopping_bag_outlined),
                              title: Text('${item['title']}'),
                              subtitle: Text(
                                "${productQuantity(item['quantityMinor'])} ${productUnitLabels[item['unit']]} × ${money(item['unitPriceVnd'] as int)}",
                              ),
                              trailing: Text(money(item['totalVnd'] as int)),
                            ),
                          const Divider(),
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(Icons.place_outlined),
                            title: Text(
                              pickup['title']?.toString() ??
                                  'Nhận sản phẩm tại hộ',
                            ),
                            subtitle: Text(pickup['address']?.toString() ?? ''),
                          ),
                          if (!widget.host && confirmed && !cancelPending)
                            const Notice(
                              'Bạn có thể đến địa điểm nhận sản phẩm của hộ.',
                            ),
                          if (note != null)
                            Text('Ghi chú nhận sản phẩm · $note'),
                          ...actions,
                          ...changes,
                          const Divider(),
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Tổng giá trị đơn'),
                            trailing: Text(money(b['totalVnd'] as int)),
                          ),
                          if (refundFirst) outboundPanel,
                          ...payments,
                          ...ledger,
                          if (records(payment['transactions']).isNotEmpty)
                            ExpansionTile(
                              title: const Text('Lịch sử chuyển khoản'),
                              children: [
                                for (final receipt in records(
                                  payment['transactions'],
                                ))
                                  ListTile(
                                    title: Text(
                                      money(receipt['receivedVnd'] as int),
                                    ),
                                    subtitle: Text(
                                      calendarTime(receipt['receivedAt']),
                                    ),
                                    trailing: Text(
                                      "Đã đối chiếu ${money(receipt['appliedVnd'] as int)}",
                                    ),
                                  ),
                              ],
                            ),
                          ...outbound,
                        ],
                      ),
                    ),
                  );
                }
                if (widget.host) {
                  final fulfillment = object(detail!['fulfillment']);
                  final orderItems = records(detail!['items']);
                  final phone =
                      contact['phone']?.toString().replaceAll(
                        RegExp(r'[ ()-]'),
                        '',
                      ) ??
                      '';
                  final heading = _HostBookingHeading(
                    booking: b,
                    items: orderItems,
                    call: RegExp(r'^\+?[0-9]{7,15}$').hasMatch(phone)
                        ? () async {
                            try {
                              if (await launchUrl(
                                Uri(scheme: 'tel', path: phone),
                              )) {
                                return;
                              }
                            } catch (_) {
                              // The number is also visible under Liên hệ.
                            }
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text(
                                    'Thiết bị chưa mở được ứng dụng gọi điện.',
                                  ),
                                ),
                              );
                            }
                          }
                        : null,
                    chat: b['customerId'] != null
                        ? () => openChat(
                            context,
                            widget.api,
                            'BOOKING',
                            widget.id,
                          )
                        : null,
                  );
                  final orderAction = actions
                      .whereType<FilledButton>()
                      .firstOrNull;
                  Widget layout(
                    Widget? serviceAction,
                    Widget? timeline,
                    List<Widget> serviceExtras,
                  ) {
                    final primary = pending
                        ? null
                        : orderAction ?? serviceAction;
                    return Scaffold(
                      backgroundColor: Colors.transparent,
                      bottomNavigationBar: primary == null
                          ? null
                          : HostActionBar(child: primary),
                      body: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 680),
                          child: ListView(
                            padding: const EdgeInsets.fromLTRB(16, 8, 16, 18),
                            children: [
                              heading,
                              if (b['source'] == 'OFFLINE') ...[
                                if (b['accountLinked'] == true)
                                  const ListTile(
                                    leading: Icon(
                                      Icons.verified_outlined,
                                      color: hostGreen,
                                    ),
                                    title: Text('Đã liên kết tài khoản'),
                                  )
                                else ...[
                                  if ([
                                    'CONFIRMED',
                                    'COMPLETED',
                                  ].contains(b['status']))
                                    TextButton.icon(
                                      onPressed: busy
                                          ? null
                                          : () => manageLink(false),
                                      icon: const Icon(Icons.share_outlined),
                                      label: const Text('Chia sẻ mã nhận đơn'),
                                    ),
                                  if (b['linkExpiresAt'] != null)
                                    ListTile(
                                      title: Text(
                                        "Mã có hạn đến ${calendarTime(b['linkExpiresAt'])}",
                                      ),
                                      trailing: TextButton(
                                        onPressed: busy
                                            ? null
                                            : () => manageLink(true),
                                        child: const Text('Thu hồi'),
                                      ),
                                    ),
                                ],
                              ],
                              const SizedBox(height: 12),
                              ...issues,
                              ...items,
                              ...note,
                              for (final action in actions)
                                if (!identical(action, primary)) ...[
                                  action,
                                  const SizedBox(height: 12),
                                ],
                              const Text('Thanh toán', style: hostHeading),
                              const SizedBox(height: 8),
                              _HostOrderPayment(
                                booking: b,
                                summary: summary,
                                payment: payment,
                              ),
                              if ((b['source'] == 'OFFLINE' ||
                                      b['paymentMethod'] == 'AT_HOUSEHOLD') &&
                                  payment.isEmpty &&
                                  [
                                    'CONFIRMED',
                                    'COMPLETED',
                                  ].contains(b['status']) &&
                                  !cancelPending &&
                                  (summary['balanceDueVnd'] as num? ?? 0) > 0)
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    OutlinedButton(
                                      onPressed: busy
                                          ? null
                                          : () => record('RECEIPT'),
                                      child: const Text('Ghi khoản đã thu'),
                                    ),
                                    TextButton.icon(
                                      icon: const Icon(Icons.copy_outlined),
                                      label: const Text(
                                        'Sao chép thông tin chuyển khoản',
                                      ),
                                      onPressed: () async {
                                        await Clipboard.setData(
                                          ClipboardData(
                                            text:
                                                'Số tiền: ${money((summary["balanceDueVnd"] as num).toInt())}\nNội dung chuyển khoản: ${bookingReference(b)}',
                                          ),
                                        );
                                        if (context.mounted)
                                          ScaffoldMessenger.of(context)
                                              .showSnackBar(
                                                const SnackBar(
                                                  content: Text(
                                                    'Đã sao chép số tiền và mã đơn. Gửi kèm tài khoản của hộ cho khách.',
                                                  ),
                                                ),
                                              );
                                      },
                                    ),
                                  ],
                                ),
                              if (payments.isNotEmpty || outbound.isNotEmpty)
                                _HostOrderExtras(
                                  title: 'Thanh toán và chuyển tiền',
                                  icon: Icons.account_balance_wallet_outlined,
                                  children: [...payments, ...outbound],
                                ),
                              const SizedBox(height: 10),
                              ?timeline,
                              ...serviceExtras,
                              if (serviceAction != null &&
                                  !identical(serviceAction, primary))
                                serviceAction,
                              ...supplement,
                              if (confirmed &&
                                  !cancelPending &&
                                  actions.isEmpty &&
                                  !hostWaitingPayment(b) &&
                                  future &&
                                  [
                                    null,
                                    'READY_FOR_ARRIVAL',
                                  ].contains(b['fulfillmentStage']))
                                const Notice(
                                  'Kiểm tra dịch vụ và lời dặn để chuẩn bị đón khách.',
                                ),
                              if (orderItems.isNotEmpty)
                                _HostOrderExtras(
                                  title: 'Điểm hẹn và điều kiện',
                                  icon: Icons.place_outlined,
                                  children: [
                                    for (final item in orderItems) ...[
                                      if (orderItems.length > 1)
                                        Text(
                                          titleOf(object(item['snapshot'])),
                                          style: hostStrong,
                                        ),
                                      BookingConditions(
                                        snapshot: object(item['snapshot']),
                                        host: true,
                                      ),
                                    ],
                                  ],
                                ),
                              _HostOrderExtras(
                                title: 'Liên hệ đặt chỗ',
                                icon: Icons.contact_phone_outlined,
                                children: [contacts.first],
                              ),
                              if (ledger.isNotEmpty ||
                                  closed.isNotEmpty ||
                                  tail.isNotEmpty)
                                _HostOrderExtras(
                                  title: 'Lịch sử và chứng từ',
                                  icon: Icons.history,
                                  children: [...ledger, ...closed, ...tail],
                                ),
                              if (changes.isNotEmpty)
                                _HostOrderExtras(
                                  title: 'Đổi lịch hoặc hủy đơn',
                                  icon: Icons.edit_calendar_outlined,
                                  children: changes,
                                ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }

                  if (fulfillment.isEmpty ||
                      fulfillment['stage'] == 'PENDING') {
                    return layout(null, null, const []);
                  }
                  return BookingFulfillmentPanel(
                    api: widget.api,
                    path: path,
                    detail: detail!,
                    host: true,
                    reload: load,
                    requestKey: bookingKey,
                    hostLayout: layout,
                  );
                }
                return Center(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: widget.host ? double.infinity : 840,
                    ),
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        ...intro,
                        ...payments,
                        if (detail?['activeProposal'] case {
                          'requestId': final String requestId,
                          'id': final String proposalId,
                        })
                          CustomerProposalsPage(
                            key: ValueKey(
                              'proposal-$proposalId-${object(detail?['payment'])['adjustment'] != null}',
                            ),
                            api: widget.api,
                            requestId: requestId,
                            activeId: proposalId,
                            onDecision: () => load(),
                          ),
                        ...progress,
                        ...supplement,
                        ...outbound,
                        ...issues,
                        ...note,
                        ...actions,
                        ...closed,
                        ...items,
                        for (final entry in [...contacts, ...changes]) ...[
                          entry,
                          const SizedBox(height: 8),
                        ],
                        ...ledger,
                        ...tail,
                      ],
                    ),
                  ),
                );
              },
            ),
    ),
  );
}

bool _sameBookingDetail(Object? a, Object? b) {
  if (a is Map && b is Map) {
    return a.length == b.length &&
        a.keys.every(
          (key) => b.containsKey(key) && _sameBookingDetail(a[key], b[key]),
        );
  }
  if (a is List && b is List) {
    if (a.length != b.length) return false;
    for (var index = 0; index < a.length; index++) {
      if (!_sameBookingDetail(a[index], b[index])) return false;
    }
    return true;
  }
  return a == b;
}

class CustomerTransferPayment extends StatefulWidget {
  const CustomerTransferPayment({
    super.key,
    required this.payment,
    required this.serverNow,
    required this.onRefresh,
    this.busy = false,
    this.host = false,
  });
  final Json payment;
  final DateTime serverNow;
  final Future<void> Function() onRefresh;
  final bool busy;
  final bool host;

  @override
  State<CustomerTransferPayment> createState() =>
      _CustomerTransferPaymentState();
}

class _CustomerTransferPaymentState extends State<CustomerTransferPayment> {
  bool refreshing = false;

  Future<void> refresh() async {
    if (refreshing || widget.busy) return;
    setState(() => refreshing = true);
    try {
      await widget.onRefresh();
    } finally {
      if (mounted) setState(() => refreshing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final payment = widget.payment;
    final intents = records(payment['intents'])
        .where((intent) => intent['canApply'] == true);
    final byPurpose = <String, Json>{
      for (final intent in intents)
        '${intent['purpose']}:${intent['mode'] ?? 'STANDARD'}': intent,
    };
    final sync = object(payment['sync']);
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            widget.host ? 'Thanh toán của khách' : 'Thanh toán đơn đặt chỗ',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 8),
          if (byPurpose.isNotEmpty && (payment['appliedVnd'] as num? ?? 0) > 0)
            Text('Đã nhận ${money((payment['appliedVnd'] as num).toInt())}'),
          if (byPurpose.isEmpty)
            if (widget.host) ...[
              Text(
                payment['transactions'] is List &&
                        records(payment['transactions']).fold<int>(
                              0,
                              (sum, e) =>
                                  sum +
                                  ((e['appliedVnd'] as num?)?.toInt() ?? 0),
                            ) <
                            (payment['appliedVnd'] as num? ?? 0)
                    ? 'Tổng đã ghi nhận'
                    : 'Đã nhận qua Nếp',
              ),
              Text(
                money((payment['appliedVnd'] as num? ?? 0).toInt()),
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                  color: const Color(0xFF075B46),
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              if ((payment['outstandingVnd'] as num? ?? 0) > 0)
                Text(
                  'Còn cần thanh toán ${money((payment['outstandingVnd'] as num).toInt())}',
                ),
              Text(
                payment['needsReview'] == true
                    ? 'Có khoản tiền cần quản trị viên đối soát. Trạng thái sẽ được cập nhật sau khi xử lý.'
                    : (payment['outstandingVnd'] as num? ?? 0) == 0
                    ? 'Hệ thống đã ghi nhận đủ tiền thanh toán của đơn.'
                    : 'Hiện chưa có yêu cầu thanh toán đang mở. Xem lịch sử để đối chiếu khoản đã nhận.',
              ),
            ] else
              Text(
                payment['needsReview'] == true
                    ? 'Có khoản tiền đang chờ đối soát.'
                    : (payment['outstandingVnd'] == 0 &&
                          (payment['appliedVnd'] as num? ?? 0) > 0)
                    ? 'Đã ghi nhận thanh toán.'
                    : 'Hiện chưa có yêu cầu thanh toán đang mở.',
              ),
          for (final intent in byPurpose.values) ...[
            if (widget.host) const Text('Khách cần thanh toán'),
            if (byPurpose.length > 1)
              Text(
                intent['purpose'] == 'BOOKING_ADJUSTMENT'
                    ? 'Phần dịch vụ bổ sung'
                    : 'Khoản thanh toán của đơn',
              ),
            Text(
              money(
                ((intent['requiredVnd'] as num).toInt() -
                        (intent['paidVnd'] as num).toInt())
                    .clamp(0, 999999999999999),
              ),
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                color: const Color(0xFF075B46),
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 12),
            _PaymentCountdown(
              key: ValueKey(intent['id'] ?? intent['referenceCode']),
              deadline: DateTime.tryParse(
                intent['expiresAt']?.toString() ?? '',
              ),
              serverNow: widget.serverNow,
              host: widget.host,
              instructions: !widget.host && payment['instructions'] == null
                  ? Notice(
                      'Chưa có thông tin chuyển khoản đã xác minh.',
                      error: true,
                      action: TextButton(
                        onPressed: refreshing ? null : refresh,
                        child: const Text('Thử lại'),
                      ),
                    )
                  : !widget.host || intent['paymentQrPng'] != null
                  ? PaymentInstructions(
                      data: object(payment['instructions']),
                      reference: intent['referenceCode'].toString(),
                      paymentQr: intent['paymentQrPng'] as String?,
                      onRetry: refreshing ? null : refresh,
                      amount:
                          ((intent['requiredVnd'] as num).toInt() -
                                  (intent['paidVnd'] as num).toInt())
                              .clamp(0, 999999999999999),
                    )
                  : null,
            ),
          ],
          const SizedBox(height: 12),
          if (byPurpose.isNotEmpty)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  sync['status'] == 'HEALTHY'
                      ? Icons.autorenew
                      : Icons.info_outline,
                  size: 18,
                  color: const Color(0xFF075B46),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    sync['status'] == 'HEALTHY'
                        ? widget.host
                              ? 'Đang tự động theo dõi thanh toán của khách.'
                              : 'Đã chuyển tiền? Đơn sẽ tự cập nhật khi ngân hàng xác nhận.'
                        : 'Kết nối ngân hàng đang gián đoạn. Hệ thống sẽ tiếp tục cập nhật khi kết nối lại.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              ],
            ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: widget.busy || refreshing ? null : refresh,
            icon: const Icon(Icons.refresh, size: 20),
            label: Text(
              refreshing
                  ? 'Đang kiểm tra…'
                  : widget.host
                  ? 'Cập nhật thanh toán'
                  : 'Kiểm tra thanh toán',
            ),
          ),
        ],
      ),
    );
  }
}

class _PaymentCountdown extends StatefulWidget {
  const _PaymentCountdown({
    super.key,
    required this.deadline,
    required this.serverNow,
    required this.host,
    required this.instructions,
  });

  final DateTime? deadline;
  final DateTime serverNow;
  final bool host;
  final Widget? instructions;

  @override
  State<_PaymentCountdown> createState() => _PaymentCountdownState();
}

class _PaymentCountdownState extends State<_PaymentCountdown>
    with WidgetsBindingObserver {
  late DateTime localAnchor;
  late final ValueNotifier<int?> seconds;
  Timer? timer;
  bool visible = false;
  bool get expired => seconds.value == 0;

  int? remaining() {
    final now = widget.serverNow.add(DateTime.now().difference(localAnchor));
    final milliseconds = widget.deadline?.difference(now).inMilliseconds;
    return milliseconds == null
        ? null
        : (milliseconds / 1000).ceil().clamp(0, 8640000);
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    localAnchor = DateTime.now();
    seconds = ValueNotifier(remaining());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    visible =
        (ModalRoute.isCurrentOf(context) ?? true) &&
        TickerMode.valuesOf(context).enabled;
    restart();
  }

  @override
  void didUpdateWidget(covariant _PaymentCountdown oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.serverNow != widget.serverNow) localAnchor = DateTime.now();
    if (oldWidget.serverNow != widget.serverNow ||
        oldWidget.deadline != widget.deadline) {
      restart();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (mounted) setState(restart);
  }

  void restart() {
    timer?.cancel();
    timer = null;
    seconds.value = remaining();
    if (!visible ||
        seconds.value == null ||
        expired ||
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.paused ||
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.hidden ||
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.detached) {
      return;
    }
    timer = Timer.periodic(const Duration(seconds: 1), (tick) {
      final next = remaining();
      if (next == 0) {
        tick.cancel();
        setState(() => seconds.value = 0);
      } else {
        seconds.value = next;
      }
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    seconds.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    const textColor = Color(0xFF79501C);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          decoration: BoxDecoration(
            color: const Color(0xFFFBF1DB),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            children: [
              const Icon(Icons.timer_outlined, color: textColor, size: 22),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  expired
                      ? 'Đã hết thời gian thanh toán'
                      : seconds.value == null
                      ? 'Kiểm tra hạn thanh toán của đơn'
                      : widget.host
                      ? 'Khách còn thời gian'
                      : 'Thời gian còn lại',
                  style: const TextStyle(color: textColor),
                ),
              ),
              if (seconds.value != null && !expired)
                ValueListenableBuilder<int?>(
                  valueListenable: seconds,
                  builder: (context, value, _) {
                    final count = value ?? 0;
                    final minutes = (count ~/ 60).toString().padLeft(2, '0');
                    final remainder = (count % 60).toString().padLeft(2, '0');
                    return Text(
                      '$minutes:$remainder',
                      style: const TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w800,
                        fontFeatures: [FontFeature.tabularFigures()],
                        color: textColor,
                      ),
                    );
                  },
                ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Text(
          widget.host
              ? expired
                    ? 'Bấm Cập nhật thanh toán để kiểm tra kết quả. Quản trị viên sẽ kiểm tra các khoản cần đối soát.'
                    : 'Hệ thống đang giữ chỗ cho khách. Khi nhận đủ tiền, đơn sẽ tự xác nhận để bạn chuẩn bị phục vụ.'
              : expired
              ? 'Bấm Kiểm tra thanh toán để xem trạng thái mới nhất. Nếu đã chuyển tiền, bạn có thể liên hệ hỗ trợ từ đơn này.'
              : 'Chỗ được giữ trong thời gian này. Khi nhận đủ tiền, đơn sẽ tự xác nhận.',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 18),
        if (!expired && widget.instructions != null) widget.instructions!,
      ],
    );
  }
}

class PaymentInstructions extends StatefulWidget {
  const PaymentInstructions({
    super.key,
    required this.data,
    required this.reference,
    required this.amount,
    this.sandboxQr,
    this.paymentQr,
    this.onRetry,
  });
  final Json data;
  final String reference;
  final int amount;
  final String? sandboxQr;
  final String? paymentQr;
  final Future<void> Function()? onRetry;

  bool get production => data['mode'] == 'PRODUCTION';
  String? get encodedQr => production ? paymentQr : sandboxQr;

  @override
  State<PaymentInstructions> createState() => _PaymentInstructionsState();
}

class _PaymentInstructionsState extends State<PaymentInstructions> {
  Json get data => widget.data;
  String get reference => widget.reference;
  int get amount => widget.amount;
  bool get production => widget.production;
  Future<void> Function()? get onRetry => widget.onRetry;
  String get transferContent => '${data['contentPrefix'] ?? ''}$reference';
  MemoryImage? qrImage;

  @override
  void initState() {
    super.initState();
    cacheQr();
  }

  @override
  void didUpdateWidget(covariant PaymentInstructions oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.encodedQr != widget.encodedQr ||
        oldWidget.production != production) {
      cacheQr();
    }
  }

  void cacheQr() {
    qrImage = null;
    final value = widget.encodedQr;
    if (value == null || value.length > (production ? 180000 : 20000)) {
      return;
    }
    try {
      qrImage = MemoryImage(base64Decode(value));
    } on FormatException {
      // The manual transfer details stay available when the image is invalid.
    }
  }

  Future<void> saveQr(BuildContext context, Uint8List bytes) async {
    try {
      await FilePicker.saveFile(
        fileName: production ? 'nep-$reference.png' : 'nep-test-$reference.png',
        bytes: bytes,
      );
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Chưa lưu được ảnh QR.')));
      }
    }
  }

  Future<void> copy(BuildContext context, String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (context.mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Đã sao chép')));
    }
  }

  Widget qrUnavailable() => Notice(
    'Chưa tải được mã QR. Bạn có thể thử lại hoặc dùng thông tin chuyển khoản bên dưới.',
    error: true,
    action: TextButton(onPressed: onRetry, child: const Text('Thử lại')),
  );

  Widget transferField(
    BuildContext context,
    String label,
    String value,
    String copyValue,
  ) => ListTile(
    contentPadding: EdgeInsets.zero,
    title: Text(label),
    subtitle: SelectableText(value),
    trailing: IconButton(
      tooltip: 'Sao chép ${label.toLowerCase()}',
      onPressed: () => copy(context, copyValue),
      icon: const Icon(Icons.copy_outlined),
    ),
  );

  Widget productionInstructions(BuildContext context) {
    final account = data['accountNumber']?.toString() ?? '';
    final valid =
        RegExp(r'^\d{5,32}$').hasMatch(account) &&
        RegExp(r'^SEVQR NEP[A-F0-9]{24}$').hasMatch(transferContent) &&
        amount > 0 &&
        (data['bank']?.toString().trim().isNotEmpty ?? false) &&
        (data['holder']?.toString().trim().isNotEmpty ?? false);
    if (!valid) {
      return Notice(
        'Chưa có thông tin chuyển khoản đã xác minh.',
        error: true,
        action: TextButton(onPressed: onRetry, child: const Text('Thử lại')),
      );
    }
    final image = qrImage;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (image == null)
          qrUnavailable()
        else
          Image(
            image: image,
            width: 256,
            height: 256,
            fit: BoxFit.contain,
            filterQuality: FilterQuality.none,
            semanticLabel: 'VietQR chuyển khoản',
            errorBuilder: (_, _, _) =>
                SizedBox(height: 304, child: Center(child: qrUnavailable())),
            frameBuilder: (context, child, frame, synchronouslyLoaded) {
              final ready = synchronouslyLoaded || frame != null;
              return Column(
                children: [
                  ColoredBox(
                    color: Colors.white,
                    child: SizedBox.square(
                      dimension: 256,
                      child: ready
                          ? child
                          : const Center(
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                    ),
                  ),
                  SizedBox(
                    height: 48,
                    child: TextButton.icon(
                      onPressed: ready
                          ? () => saveQr(context, image.bytes)
                          : null,
                      icon: const Icon(Icons.download_outlined),
                      label: const Text('Lưu ảnh QR'),
                    ),
                  ),
                ],
              );
            },
          ),
        Text(
          '${data['holder']} · ${data['bank']}',
          style: Theme.of(context).textTheme.titleSmall,
        ),
        transferField(context, 'Số tài khoản', account, account),
        transferField(context, 'Số tiền', money(amount), amount.toString()),
        transferField(
          context,
          'Nội dung chuyển khoản',
          transferContent,
          transferContent,
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => production
      ? productionInstructions(context)
      : Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (data['mode'] == 'SANDBOX') ...[
              const Notice(
                'SePay Test Mode. Mô phỏng giao dịch trong SePay bằng mã và số tiền này.',
              ),
              if (data['accountLast4'] != null)
                Text('Tài khoản thử kết thúc bằng ${data['accountLast4']}'),
            ],
            if (data['bank'] != null) Text('Ngân hàng thử: ${data['bank']}'),
            if (data['accountNumber'] != null)
              TextButton.icon(
                onPressed: () =>
                    copy(context, data['accountNumber'].toString()),
                icon: const Icon(Icons.copy),
                label: Text('Tài khoản thử ${data['accountNumber']}'),
              ),
            if (qrImage case final MemoryImage image)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Image(
                      image: image,
                      width: 160,
                      height: 160,
                      semanticLabel: 'QR mô phỏng, không chuyển khoản',
                    ),
                    TextButton.icon(
                      onPressed: () => saveQr(context, image.bytes),
                      icon: const Icon(Icons.download_outlined),
                      label: const Text('Lưu QR mô phỏng'),
                    ),
                  ],
                ),
              ),
            SelectableText(transferContent),
            Wrap(
              spacing: 8,
              children: [
                TextButton(
                  onPressed: () => copy(context, transferContent),
                  child: const Text('Sao chép nội dung'),
                ),
                TextButton(
                  onPressed: () => copy(context, amount.toString()),
                  child: const Text('Sao chép số tiền'),
                ),
              ],
            ),
          ],
        );
}

class BookingPaymentProgress extends StatelessWidget {
  const BookingPaymentProgress({super.key, required this.booking});
  final Json booking;

  @override
  Widget build(BuildContext context) {
    final payment = object(booking['paymentOverview']);
    final total = (booking['totalVnd'] as num?)?.toInt() ?? 0;
    if (payment.isEmpty) return Text('Giá trị đơn ${money(total)}');
    final paid = (payment['appliedVnd'] as num?)?.toInt() ?? 0;
    final due = (payment['dueVnd'] as num?)?.toInt() ?? 0;
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Đã trả ${money(paid)} / ${money(total)}'),
          const SizedBox(height: 4),
          ExcludeSemantics(
            child: LinearProgressIndicator(
              value: total > 0 ? (paid / total).clamp(0.0, 1.0).toDouble() : 0,
            ),
          ),
          if (due > 0) ...[
            const SizedBox(height: 4),
            Text(
              'Cần thanh toán ${money(due)} trước ${calendarTime(payment['expiresAt'])}',
            ),
          ],
          Text(switch (payment['mode']) {
            'PLATFORM_VERIFIED' => 'SePay Production',
            'SEPAY_SANDBOX' => 'SePay Sandbox',
            _ => 'Mô phỏng',
          }, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}

class BookingConditions extends StatelessWidget {
  const BookingConditions({
    super.key,
    required this.snapshot,
    this.host = false,
  });
  final bool host;
  final Json snapshot;
  @override
  Widget build(BuildContext context) {
    final offer = object(snapshot['offer']),
        profile = object(snapshot['profile']),
        terms = object(offer['terms'] ?? profile['terms']),
        details = object(profile['details']),
        arrival = object(snapshot['arrival']),
        meal = object(snapshot['meal']);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (meal.isNotEmpty) ...[
          Text(
            meal['mode'] == 'MENU'
                ? 'Bữa ăn · Khách chọn theo thực đơn'
                : 'Bữa ăn · Hộ lên món cho cả nhóm',
          ),
          if (meal['dietaryNotes'] case final String notes)
            Text(
              'Món cần tránh · $notes',
              style: host ? hostStrong.copyWith(color: hostRed) : null,
            ),
        ],
        if (arrival.isNotEmpty) ...[
          Text(
            host
                ? 'Nơi đón khách'
                : 'Thông tin điểm hẹn tại lúc chốt phương án',
            style: const TextStyle(fontWeight: FontWeight.bold),
          ),
          if (arrival['title'] != null) Text('${arrival['title']}'),
          if (arrival['address'] != null)
            SelectableText('${arrival['address']}'),
          if (arrival['directions'] != null)
            SelectableText('${arrival['directions']}'),
          if (arrival['contactPhone'] != null)
            SelectableText('Liên hệ: ${arrival['contactPhone']}'),
        ],
        if (offer['name'] != null)
          Text('${offer['name']} · ${label(offer['participationMode'])}'),
        if (terms['scopeDescription'] != null)
          Text(terms['scopeDescription'].toString()),
        if ((terms['includedItems'] as List? ?? []).isNotEmpty)
          Text('Bao gồm: ${(terms['includedItems'] as List).join(', ')}'),
        if ((terms['excludedItems'] as List? ?? []).isNotEmpty)
          Text('Không bao gồm: ${(terms['excludedItems'] as List).join(', ')}'),
        for (final key in [
          'houseRules',
          'participationConditions',
          'preparationNotes',
        ])
          if ((details[key] as List? ?? []).isNotEmpty)
            Text((details[key] as List).join('\n')),
      ],
    );
  }
}

class BookingLedgerPage extends StatefulWidget {
  const BookingLedgerPage({
    super.key,
    required this.api,
    this.refundsOnly = false,
  });
  final TourismApi api;
  final bool refundsOnly;
  @override
  State<BookingLedgerPage> createState() => _BookingLedgerPageState();
}

class _BookingLedgerPageState extends State<BookingLedgerPage>
    with RefreshOnChanges<BookingLedgerPage> {
  late final epoch = widget.api.epoch;
  int page = 1;
  late String filter = widget.refundsOnly ? 'REFUND' : '';
  Future<Json>? future;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings'}, () async {
      setState(load);
      await future;
    });
  }

  void load() {
    if (widget.api.isHousehold && widget.api.epoch == epoch) {
      future = widget.api.request(
        'GET',
        '/households/me/financial-entries',
        query: {
          'page': page,
          'pageSize': 20,
          if (filter.isNotEmpty) 'movement': filter,
        },
      );
    }
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    host: true,
    page: () => Scaffold(
      appBar: AppBar(
        title: const Text('Lịch sử giao dịch'),
        actions: [
          IconButton(
            tooltip: 'Tải lại sổ tiền',
            onPressed: () => setState(load),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<Json>(
        future: future,
        builder: (context, s) {
          if (s.hasError) {
            return ErrorPanel(s.error!, retry: () => setState(load));
          }
          if (!s.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const Notice(
                'Các khoản hẹn hoàn và điều chỉnh được ghi riêng. Chỉ khoản đã hoàn mới là tiền đã trả khách.',
              ),
              Wrap(
                spacing: 8,
                runSpacing: 4,
                children: [
                  for (final (key, title) in const [
                    ('', 'Tất cả'),
                    ('RECEIPT', 'Tiền thu'),
                    ('REFUND', 'Hoàn khách'),
                  ])
                    ChoiceChip(
                      label: Text(title),
                      selected: filter == key,
                      onSelected: (_) => setState(() {
                        filter = key;
                        page = 1;
                        load();
                      }),
                    ),
                  ActionChip(
                    label: const Text('Tiền nhận từ Nếp'),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => HostOutboundPage(
                          api: widget.api,
                          openBooking: (id) => BookingDetailPage(
                            api: widget.api,
                            id: id,
                            host: true,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              ...history(s.data!),
              PageButtons(
                page: page,
                total: (s.data!['total'] as num?)?.toInt() ?? 0,
                onPage: (v) => setState(() {
                  page = v;
                  load();
                }),
              ),
            ],
          );
        },
      ),
    ),
  );
  List<Widget> history(Json data) {
    final entries = records(data['items']);
    final voided = entries.map((e) => e['reversesEntryId']).nonNulls.toSet();
    final groups = <String, List<Json>>{};
    for (final e in entries) {
      final type = e['type'];
      if (filter == 'RECEIPT' && type != 'RECEIPT') continue;
      if (filter == 'REFUND' &&
          !const {
            'REFUND',
            'REFUND_AGREEMENT',
            'REFUND_ADJUSTMENT',
          }.contains(type)) {
        continue;
      }
      final time = DateTime.tryParse('${e['occurredAt']}');
      final day = time == null
          ? 'Chưa rõ ngày'
          : calendarDay(time.toUtc().add(const Duration(hours: 7)))
                .split('-')
                .reversed
                .join('/');
      (groups[day] ??= []).add(e);
    }
    if (groups.isEmpty) {
      return [const EmptyPanel('Chưa có giao dịch phù hợp trên trang này.')];
    }
    return [
      for (final group in groups.entries) ...[
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Text(group.key, style: hostNote),
        ),
        Card(
          child: Column(
            children: [
              for (final (i, e) in group.value.indexed) ...[
                if (i > 0) const Divider(height: 1, indent: 12, endIndent: 12),
                historyEntry(
                  e,
                  e['reversed'] == true || voided.contains(e['id']),
                ),
              ],
            ],
          ),
        ),
      ],
    ];
  }

  Widget historyEntry(Json e, bool undone) {
    final type = e['type'];
    final correction = e['reversesEntryId'] != null;
    final received = type == 'RECEIPT' && !correction && !undone;
    final paidBack = type == 'REFUND' && !correction && !undone;
    final amount = e['amountVnd'];
    final shown = amount is int ? money(amount.abs()) : 'Chưa có số tiền';
    final title = correction
        ? 'Sửa khoản ghi nhầm'
        : switch (type) {
            'RECEIPT' =>
              e['receiptPurpose'] == 'DEPOSIT'
                  ? 'Thu tiền cọc'
                  : 'Thu tiền khách',
            'REFUND' => 'Đã hoàn tiền khách',
            'REFUND_AGREEMENT' => 'Hẹn hoàn tiền',
            'REFUND_ADJUSTMENT' =>
              (amount is int && amount < 0)
                  ? 'Giảm khoản hẹn hoàn'
                  : 'Tăng khoản hẹn hoàn',
            'OTHER_INCOME' => 'Khoản thu khác',
            _ => 'Ghi nhận sổ tiền',
          };
    final local = DateTime.tryParse('${e['occurredAt']}')
        ?.toUtc()
        .add(const Duration(hours: 7));
    final time = local == null
        ? ''
        : ' · ${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
    final sign = received
        ? '+'
        : paidBack
        ? '−'
        : '';
    final method = [hostOrderSource(e), _directMethod(e)].nonNulls.join(' · ');
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      horizontalTitleGap: 8,
      minLeadingWidth: 28,
      titleAlignment: ListTileTitleAlignment.top,
      leading: CircleAvatar(
        radius: 14,
        backgroundColor: (paidBack ? hostAmber : hostGreen).withValues(
          alpha: .09,
        ),
        foregroundColor: paidBack ? hostAmber : hostGreen,
        child: Icon(
          received
              ? Icons.south_west
              : paidBack
              ? Icons.north_east
              : Icons.history,
          size: 17,
        ),
      ),
      title: Wrap(
        alignment: WrapAlignment.spaceBetween,
        spacing: 8,
        children: [
          Text(title, style: hostStrong),
          Text(
            '$sign$shown',
            style: hostStrong.copyWith(
              color: paidBack
                  ? hostAmber
                  : received
                  ? hostGreen
                  : hostInk,
            ),
          ),
        ],
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (e['customerName'] case final String name when name.isNotEmpty)
            Text(name, maxLines: 2, overflow: TextOverflow.ellipsis),
          Text(
            'DC-${e['bookingId'].toString().padLeft(6, '0')}$time',
            style: hostNote,
          ),
          if (method.isNotEmpty) Text(method, style: hostNote),
          if (e['recordedByName'] case final String name when name.isNotEmpty)
            Text('Người ghi · $name', style: hostNote),
          if (e['externalReference'] case final String ref when ref.isNotEmpty)
            Text('Mã giao dịch $ref'),
          if (e['note'] case final String note
              when note.trim().isNotEmpty &&
                  note != 'Hộ xác nhận đã nhận tiền.' &&
                  note != 'Hộ xác nhận đã hoàn tiền.')
            Text(note, maxLines: 2, overflow: TextOverflow.ellipsis),
          if (undone) const Text('Đã sửa khoản ghi nhầm'),
          if (e['hasEvidence'] == true)
            TextButton.icon(
              onPressed: () => _showFinancialEntryImage(context, widget.api, e),
              icon: const Icon(Icons.image_outlined),
              label: const Text('Ảnh minh chứng'),
            ),
          if (type == 'REFUND_AGREEMENT' && !correction && !undone)
            const Text('Khoản hẹn · xem đơn để biết số còn phải hoàn'),
        ],
      ),
      onTap: e['bookingId'] == null
          ? null
          : () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => BookingDetailPage(
                  api: widget.api,
                  id: e['bookingId'].toString(),
                  host: true,
                ),
              ),
            ),
    );
  }
}

const reviewModerationLabels = {
  'PENDING': 'Chờ Admin duyệt',
  'APPROVED': 'Đã duyệt công khai',
  'REJECTED': 'Admin từ chối',
  'HIDDEN': 'Admin đã ẩn',
};

Future<void> submitReviewReply(
  BuildContext context,
  TourismApi api,
  Json review,
) async {
  await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      builder: (_) => DataForm(
        api: api,
        title: 'Trả lời đánh giá',
        action: 'Gửi xét duyệt',
        description: 'Câu trả lời chỉ công khai sau khi quản trị viên duyệt. Khi sửa, nội dung sẽ chờ duyệt lại.',
        fields: const [
          FieldSpec(
            'comment',
            'Nội dung trả lời',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 4000,
          ),
        ],
        initial: {'comment': object(review['reply'])['comment'] ?? ''},
        save: (input) => api.request(
          'PUT',
          '/households/me/reviews/${review['id']}/reply',
          body: {...input, 'expectedToken': review['token']},
        ),
      ),
    ),
  );
}

class BookingReviewCard extends StatelessWidget {
  const BookingReviewCard({super.key, required this.review, this.onReply});
  final Json review;
  final VoidCallback? onReply;
  @override
  Widget build(BuildContext context) {
    final reply = object(review['reply']);
    final moderation = onReply == null
        ? reviewModerationLabels
        : const {
            'PENDING': 'Chờ xét duyệt',
            'APPROVED': 'Đã duyệt công khai',
            'REJECTED': 'Quản trị viên từ chối',
            'HIDDEN': 'Quản trị viên đã ẩn',
          };
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${review['rating']}/5 · ${review['comment']}'),
            Text(moderation[review['moderationStatus']] ?? 'Đã gửi đánh giá'),
            if (review['moderationReason'] != null)
              Text('Lý do kiểm duyệt: ${review['moderationReason']}'),
            if (reply.isNotEmpty) ...[
              const Divider(),
              Text('Hộ trả lời: ${reply['comment']}'),
              Text(moderation[reply['status']] ?? ''),
              if (reply['moderationReason'] != null)
                Text('Lý do kiểm duyệt trả lời: ${reply['moderationReason']}'),
            ],
            if (onReply != null && review['moderationStatus'] == 'APPROVED')
              TextButton(
                onPressed: onReply,
                child: Text(
                  reply.isEmpty
                      ? 'Trả lời đánh giá'
                      : 'Sửa trả lời và gửi duyệt lại',
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class HouseholdReviewsPage extends StatefulWidget {
  const HouseholdReviewsPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<HouseholdReviewsPage> createState() => _HouseholdReviewsPageState();
}

class _HouseholdReviewsPageState extends State<HouseholdReviewsPage>
    with RefreshOnChanges<HouseholdReviewsPage> {
  late final epoch = widget.api.epoch;
  int page = 1;
  String? status;
  Future<Json>? future;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings'}, () async {
      setState(load);
      await future;
    });
  }

  void load() {
    if (widget.api.isHousehold && widget.api.epoch == epoch) {
      future = widget.api.request(
        'GET',
        '/households/me/reviews',
        query: {'page': page, 'pageSize': 20, 'moderationStatus': ?status},
      );
    }
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    host: true,
    page: () => Scaffold(
      appBar: AppBar(
        title: const Text('Đánh giá của hộ'),
        actions: [
          IconButton(
            tooltip: 'Tải lại đánh giá',
            onPressed: () => setState(load),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<Json>(
        future: future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return ErrorPanel(snapshot.error!, retry: () => setState(load));
          }
          if (!snapshot.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              const Notice(
                'Quản trị viên quản lý cả đánh giá và câu trả lời. Chỉ nội dung đã duyệt được công khai.',
              ),
              DropdownButtonFormField<String>(
                initialValue: status ?? '',
                decoration: const InputDecoration(
                  labelText: 'Trạng thái đánh giá',
                ),
                items: [
                  const DropdownMenuItem(value: '', child: Text('Tất cả')),
                  for (final entry in reviewModerationLabels.entries)
                    DropdownMenuItem(
                      value: entry.key,
                      child: Text(entry.value),
                    ),
                ],
                onChanged: (value) => setState(() {
                  status = value == '' ? null : value;
                  page = 1;
                  load();
                }),
              ),
              if (records(snapshot.data!['items']).isEmpty)
                const EmptyPanel('Chưa có đánh giá trong bộ lọc này.'),
              for (final review in records(snapshot.data!['items']))
                BookingReviewCard(
                  review: review,
                  onReply: () async {
                    await submitReviewReply(context, widget.api, review);
                    if (mounted && widget.api.epoch == epoch) setState(load);
                  },
                ),
              PageButtons(
                page: page,
                total: snapshot.data!['total'] as int,
                onPage: (value) => setState(() {
                  page = value;
                  load();
                }),
              ),
            ],
          );
        },
      ),
    ),
  );
}

class PublicReviewsPanel extends StatefulWidget {
  const PublicReviewsPanel({
    super.key,
    required this.api,
    required this.householdId,
  });
  final TourismApi api;
  final String householdId;
  @override
  State<PublicReviewsPanel> createState() => _PublicReviewsPanelState();
}

class _PublicReviewsPanelState extends State<PublicReviewsPanel>
    with RefreshOnChanges<PublicReviewsPanel> {
  int page = 1;
  late Future<Json> future = load();
  @override
  void initState() {
    super.initState();
    watchChanges(widget.api, {'reviews'}, () async {
      setState(() {
        future = load();
      });
      await future;
    });
  }

  Future<Json> load() => widget.api.request(
    'GET',
    '/public/households/${widget.householdId}/reviews',
    authenticated: false,
    query: {'page': page, 'pageSize': 20},
  );
  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, s) {
      if (s.hasError) {
        return ErrorPanel(
          s.error!,
          retry: () => setState(() {
            future = load();
          }),
        );
      }
      if (!s.hasData) return const SizedBox.shrink();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Đánh giá từ khách đã hoàn thành chuyến đi',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          Text(
            s.data!['averageRating'] == null
                ? 'Chưa có đánh giá'
                : '${(s.data!['averageRating'] as num).toStringAsFixed(1)}/5 · ${s.data!['total']} đánh giá của hộ',
          ),
          for (final r in records(s.data!['items']))
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text('${r['rating']}/5 · ${r['comment']}'),
              subtitle: Text(
                '${calendarTime(r['createdAt'])}${r['reply'] != null ? '\nHộ trả lời: ${object(r['reply'])['comment']}' : ''}',
              ),
            ),
          if ((s.data!['total'] as int) > 20)
            PageButtons(
              page: page,
              total: s.data!['total'] as int,
              onPage: (v) => setState(() {
                page = v;
                future = load();
              }),
            ),
        ],
      );
    },
  );
}
