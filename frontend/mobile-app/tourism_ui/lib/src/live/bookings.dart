import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data.dart' show money;
import '../motion.dart' show motionTime;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'booking_fulfillment.dart';
import 'booking_outbound.dart';
import 'host_chat.dart' show openChat;
import 'host_content.dart' show HostArticlePage;
import 'realtime.dart';
import 'requests.dart';
import 'proposals.dart';
import 'recovery.dart';
import 'common.dart';
import 'calendar.dart';
import 'management.dart' show openAuthentication, ResourceDetail, ResourceList;
import 'definitions.dart' show ResourceKind;
import 'public_calendar.dart';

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
    '${item['kind']}:${item['roomId'] ?? item['slotId']}';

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
      builder: (_) => BookingCheckoutPage(
        api: api,
        focusItemKey: bookingItemKey(result.item),
      ),
    ),
  );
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
  if (object(quote['quote'])['canHold'] == false) {
    throw const ApiFailure('HOLD_WINDOW_TOO_SHORT');
  }
  api.addBookingItem(
    householdId,
    title,
    item,
    householdName: listing['householdName'] as String?,
    service: service,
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
  bool saving = false, invalidRange = false;
  Object? error;
  late Future<Json> availability;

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
    availability = checkRoom();
    watchChanges(widget.api, {'availability'}, () async {
      setState(() => availability = checkRoom());
      await availability;
    }, ready: () => !saving);
  }

  Future<Json> checkRoom() => widget.api.request(
    'GET',
    '/public/rooms/${widget.data['id']}/availability',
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
      'roomId': widget.data['id'],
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
              widget.data,
              widget.data['title'].toString(),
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
          appBar: AppBar(title: const Text('Chọn lịch ở')),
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
                  BookingDateButton(
                    label:
                        '${localizations.formatShortDate(dates.start)} → ${localizations.formatShortDate(dates.end)}',
                    onPressed: saving ? null : changeDates,
                  ),
                  BookingCount(
                    label: 'Số khách ở phòng',
                    value: participants,
                    max: min(
                      1000,
                      (widget.data['maxGuests'] as num?)?.toInt() ?? 1000,
                    ),
                    onChanged: saving
                        ? null
                        : (value) => setState(() {
                            participants = value;
                            error = null;
                            availability = checkRoom();
                          }),
                  ),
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
                      onPressed: () =>
                          setState(() => availability = checkRoom()),
                      child: const Text('Kiểm tra lại'),
                    ),
                  ] else if (!checking && available)
                    Notice(
                      widget.direct ? 'Phòng còn trống theo lịch đã chọn.' : 'Phòng còn trống theo lịch đã chọn. Thêm vào giỏ chưa giữ chỗ.',
                    )
                  else if (!checking)
                    Notice(switch (snapshot.data?['reason']) {
                      'CAPACITY' => 'Số khách vượt sức chứa của phòng. Hãy giảm số khách hoặc chọn phòng khác.',
                      'PAST' => 'Giờ nhận phòng đã qua. Hãy chọn ngày khác.',
                      _ => 'Phòng không còn trống trong khoảng này. Hãy đổi ngày hoặc chọn phòng khác.',
                    }),
                  if (error != null) ErrorPanel(error!),
                ],
              ),
            ),
          ),
          bottomNavigationBar: SafeArea(
            minimum: const EdgeInsets.fromLTRB(16, 8, 16, 16),
            child: FilledButton(
              onPressed: available && !invalidRange && !saving ? add : null,
              child: Text(
                saving
                    ? 'Đang kiểm tra…'
                    : widget.replaceRow == null
                    ? 'Thêm phòng'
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
  Json? selectedSlot, selectedOffer;
  int units = 1;
  final quantities = <String, int>{};
  late final dietary = TextEditingController(
    text: object(widget.replaceRow?['payload'])['dietaryNotes']?.toString(),
  );
  bool saving = false;
  Object? error;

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
        for (final slot in records(result['items'])) {
          final key = slot['id'].toString();
          final entry = combined.putIfAbsent(
            key,
            () => {...slot, 'offers': <Json>[]},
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
    return {'items': items, 'total': items.length};
  }

  @override
  void dispose() {
    dietary.dispose();
    super.dispose();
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
        if (current != null && canChoose(current, offer)) {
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
              .clamp(0, (addon['maxQuantity'] as num?)?.toInt() ?? 1);
        }
      }
    }
  });

  Json selectedItem() => {
    'kind': 'SERVICE',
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
              '${widget.data['title']} · ${offer['name']}',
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

  Widget slotOption(Json slot, Json current, Json offer) {
    final active =
        selectedSlot?['id'] == slot['id'] &&
        selectedOffer?['id'] == offer['id'];
    final chooseable = canChoose(current, offer);
    final rate = current['unitPriceVnd'] as num;
    final addons = records(offer['addons']);
    final mealMode = offer['mealMode'];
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
                      active
                          ? Icons.radio_button_checked
                          : Icons.radio_button_unchecked,
                      color: chooseable ? const Color(0xFF0C503E) : Colors.grey,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            offer['name'].toString(),
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          Text(
                            mealMode == 'MENU' && rate == 0
                                ? 'Tính theo món'
                                : '${money(rate.toInt())} / ${offer['unitLabel']}${mealMode == 'MENU' ? ' + giá món' : ''}',
                          ),
                          Text(
                            chooseable
                                ? 'Còn ${current['remainingCapacity']} chỗ'
                                : participants <
                                      ((offer['minParticipants'] as num?) ?? 1)
                                ? 'Cần ít nhất ${offer['minParticipants']} khách'
                                : 'Không đủ chỗ cho nhóm',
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
            leading: Icon(
              active
                  ? Icons.radio_button_checked
                  : Icons.radio_button_unchecked,
            ),
            title: Text(
              mealMode == 'MENU' && rate == 0
                  ? '${offer['name']} · Tính theo món'
                  : '${offer['name']} · ${money(rate.toInt())} / ${offer['unitLabel']}${mealMode == 'MENU' ? ' + giá món' : ''}',
            ),
            subtitle: Text(
              chooseable
                  ? 'Còn ${current['remainingCapacity']} chỗ'
                  : participants < ((offer['minParticipants'] as num?) ?? 1)
                  ? 'Cần ít nhất ${offer['minParticipants']} khách'
                  : 'Không đủ chỗ cho nhóm này',
            ),
            trailing: TextButton(
              onPressed: chooseable && !active && !saving
                  ? () => choose(slot, offer)
                  : null,
              child: Text(active ? 'Đã chọn' : 'Chọn'),
            ),
          ),
        if (active) ...[
          if (object(offer['terms'])['scopeDescription'] case final String scope
              when scope.isNotEmpty)
            Text(scope),
          if (offer['pricingType'] == 'PER_UNIT')
            BookingCount(
              label: 'Số ${offer['unitLabel'] ?? 'đơn vị'} muốn thuê',
              value: units,
              min: minimumUnits(offer),
              max: maximumUnits(offer),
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
                for (final addon in addons)
                  BookingCount(
                    label:
                        '${addon['name']} · ${money((addon['unitPriceVnd'] as num).toInt())}',
                    value: quantities[addon['key'].toString()] ?? 0,
                    min: 0,
                    max: (addon['maxQuantity'] as num?)?.toInt() ?? 1,
                    onChanged: saving
                        ? null
                        : (value) => setState(
                            () => quantities[addon['key'].toString()] = value,
                          ),
                  ),
              ],
            ),
          if (mealMode != null)
            TextField(
              controller: dietary,
              enabled: !saving,
              maxLength: 1000,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Ghi chú món cần tránh (không bắt buộc)',
                hintText: 'Ví dụ 1 người dị ứng tôm, 2 người ăn chay',
                alignLabelWithHint: true,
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
                            .where((s) => slotDay(s) == date)
                            .expand((s) => records(s['offers']))
                            .where(matchesOffer)
                            .toList();
                        final open = offersToday.any(
                          (o) =>
                              offers[o['offerId']] != null &&
                              canChoose(o, offers[o['offerId']]!),
                        );
                        final active = date == selectedDay;
                        final status = offersToday.isEmpty
                            ? 'Chưa mở'
                            : open
                            ? 'Còn chỗ'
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
                              child: Container(
                                constraints: const BoxConstraints(
                                  minHeight: 66,
                                ),
                                padding: const EdgeInsets.symmetric(
                                  vertical: 6,
                                ),
                                decoration: BoxDecoration(
                                  color: active
                                      ? Theme.of(context).colorScheme.primary
                                      : Colors.white,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: active
                                        ? Theme.of(context).colorScheme.primary
                                        : const Color(0xFFE1E6E0),
                                  ),
                                ),
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Text(
                                      '${date.day}',
                                      style: TextStyle(
                                        fontSize: 17,
                                        fontWeight: FontWeight.w700,
                                        color: active ? Colors.white : null,
                                      ),
                                    ),
                                    Text(
                                      monthView
                                          ? (offersToday.isEmpty
                                                ? '–'
                                                : open
                                                ? 'Có'
                                                : 'Hết')
                                          : status,
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 10,
                                        color: active
                                            ? Colors.white
                                            : open
                                            ? const Color(0xFF0C503E)
                                            : const Color(0xFF616B63),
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
        const Text(
          'Còn chỗ · Hết chỗ cho nhóm · Chưa mở lịch',
          style: TextStyle(fontSize: 12, color: Color(0xFF616B63)),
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
    final price = (current?['unitPriceVnd'] as num?)?.toInt();
    if (offer == null || slot == null || price == null) return null;
    final int base;
    switch (offer['pricingType']) {
      case 'PER_PERSON':
        base = price * participants;
      case 'PER_UNIT':
        base = price * units;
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
                          selected: preferredOfferId == offer['id'].toString(),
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
                label: 'Số người tham gia',
                value: participants,
                onChanged: saving
                    ? null
                    : (value) => setState(() {
                        final previous = selectedItem();
                        participants = value;
                        clearSelection();
                        loadSlots(previous: previous);
                      }),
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
                                  (day == null || slotDay(slot) == day) &&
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
                        datePicker(items, offers),
                        const SizedBox(height: 12),
                        Text(
                          day == null
                              ? 'Khung giờ có lịch'
                              : 'Ngày ${day.day}/${day.month}',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                      ],
                      if (!available)
                        Notice(
                          shown.isEmpty
                              ? 'Hộ chưa mở lịch cho khoảng này. Hãy chọn ngày khác.'
                              : 'Chưa có khung giờ đủ chỗ cho nhóm này. Hãy đổi ngày hoặc số người.',
                        ),
                      for (final slot in shown)
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${calendarTime(slot['startsAt'])} → ${calendarTime(slot['endsAt'])}',
                                ),
                                for (final current in records(slot['offers']))
                                  if ((widget.direct ||
                                          matchesOffer(current)) &&
                                      offers[current['offerId']] != null)
                                    if (offers[current['offerId']]
                                        case final Json offer)
                                      slotOption(slot, current, offer),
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
          ),
        ),
      ),
      bottomNavigationBar: SafeArea(
        minimum: const EdgeInsets.fromLTRB(16, 8, 16, 16),
        child: Center(
          heightFactor: 1,
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: widget.direct ? double.infinity : 740,
            ),
            child: Row(
              children: [
                if (!widget.direct && estimatedTotal != null) ...[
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
                    onPressed: selectedSlot == null || saving ? null : add,
                    child: Text(
                      saving
                          ? 'Đang kiểm tra…'
                          : widget.replaceRow == null
                          ? 'Thêm dịch vụ'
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

  String unavailableMessage(Json row, int? remaining) {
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
    final remaining = failure.availability['remainingCapacity'];
    messages[itemKey(row)] = unavailableMessage(
      row,
      remaining is int ? remaining : null,
    );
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
      quote = null;
      accepted = false;
    });
    try {
      final result = await requestQuote(id, rows);
      if (mounted && widget.api.epoch == epoch && startedRevision == revision) {
        setState(() {
          quote = result;
          if (result['totalVnd'] case final int total) {
            referenceTotals.putIfAbsent(id, () => total);
            visibleTotals[id] = total;
          }
          if (result['voucherEligible'] == true) voucherEnabled.add(id);
          availability.remove(id);
        });
      }
    } catch (e) {
      if (mounted && widget.api.epoch == epoch && startedRevision == revision) {
        setState(() => error = e);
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
    if (pending == null &&
        (quote == null ||
            quote!['canHold'] == false ||
            !form.currentState!.validate() ||
            !accepted)) {
      return;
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
    unawaited(refreshAvailability());
  }

  String groupName(String id, List<Json> rows) =>
      rows.firstOrNull?['householdName']?.toString() ?? 'Hộ #$id';

  Future<void> enterVoucher(String id) async {
    var value = vouchers[id] ?? '';
    final form = GlobalKey<FormState>();
    final selected = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Mã ưu đãi'),
        content: Form(
          key: form,
          child: TextFormField(
            initialValue: value,
            autofocus: true,
            maxLength: 32,
            textCapitalization: TextCapitalization.characters,
            decoration: const InputDecoration(labelText: 'Mã ưu đãi của đơn'),
            onChanged: (next) => value = next.trim().toUpperCase(),
            validator: (_) =>
                RegExp(r'^[A-Z0-9][A-Z0-9_-]{2,31}$').hasMatch(value)
                ? null
                : 'Nhập mã ưu đãi hợp lệ',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Đóng'),
          ),
          if (vouchers.containsKey(id))
            TextButton(
              onPressed: () => Navigator.pop(dialog, ''),
              child: const Text('Bỏ mã'),
            ),
          FilledButton(
            onPressed: () {
              if (form.currentState!.validate()) Navigator.pop(dialog, value);
            },
            child: const Text('Áp dụng'),
          ),
        ],
      ),
    );
    if (!mounted || selected == null || selectedHousehold != id) return;
    setState(() {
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
      return '${item['checkInDate']} → ${item['checkOutDate']}';
    }
    final slot = object(object(row['service'])['selectedSlot']);
    if (slot['startsAt'] != null && slot['endsAt'] != null) {
      return '${calendarTime(slot['startsAt'])} → ${calendarTime(slot['endsAt'])}';
    }
    return 'Khung giờ #${item['slotId']}';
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
            if (index > 0) const Divider(height: 8),
            ListTile(
              contentPadding: EdgeInsets.zero,
              selected: itemKey(row) == widget.focusItemKey,
              selectedTileColor: Theme.of(context).colorScheme.primaryContainer,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              title: Text(row['title'].toString()),
              subtitle: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${itemKey(row) == widget.focusItemKey ? 'Vừa chọn · ' : ''}${object(row['payload'])['participants']} khách · ${cartSchedule(row)}',
                  ),
                  if (status?.items[itemKey(row)] case final String warning)
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        warning,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                ],
              ),
              trailing: Wrap(
                children: [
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
            ),
          ],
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

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    page: () => Scaffold(
      appBar: AppBar(
        title: Text(reviewing ? 'Xác nhận yêu cầu' : 'Giỏ đặt chỗ'),
        actions: [
          if (reviewing && pending == null)
            TextButton(
              onPressed: busy
                  ? null
                  : () => setState(() {
                      reviewing = false;
                      accepted = false;
                    }),
              child: const Text('Về giỏ'),
            ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 740),
          child: ListView(
            controller: scroll,
            padding: const EdgeInsets.all(16),
            children: [
              if (widget.api.bookingCart.isNotEmpty)
                const Notice(
                  'Giỏ chưa giữ chỗ. Khi bạn gửi yêu cầu, hệ thống kiểm tra lại giá và chỗ trống cho từng hộ.',
                ),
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
                Text(
                  'Đặt chỗ với ${groupName(selectedHousehold!, rows)}',
                  key: checkout,
                  style: Theme.of(context).textTheme.titleLarge,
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
                if (!reviewing &&
                    pending == null &&
                    voucherEnabled.contains(selectedHousehold))
                  TextButton.icon(
                    onPressed: busy
                        ? null
                        : () => enterVoucher(selectedHousehold!),
                    icon: const Icon(Icons.local_offer_outlined),
                    label: Text(
                      vouchers.containsKey(selectedHousehold)
                          ? 'Mã ưu đãi ${vouchers[selectedHousehold]}'
                          : 'Thêm mã ưu đãi',
                    ),
                  ),
                if (pending == null)
                  OutlinedButton.icon(
                    onPressed: busy ? null : getQuote,
                    icon: const Icon(Icons.refresh),
                    label: Text(busy ? 'Đang cập nhật giá…' : 'Cập nhật giá'),
                  ),
                if (quote != null) ...[
                  if (referenceTotals[selectedHousehold] case final int previous
                      when previous != quote!['totalVnd'])
                    Notice(
                      'Giá cũ ${money(previous)} · Giá mới ${money(quote!['totalVnd'] as int)}. Vui lòng xác nhận lại.',
                    ),
                  if (quote!['voucher'] case final Map voucher)
                    Text(
                      'Giá trước ưu đãi ${money(voucher['grossVnd'] as int)} · Giảm ${money(voucher['discountVnd'] as int)}',
                    ),
                  if (reviewing && quote!['paymentMethodOptions'] is List) ...[
                    const Text('Phương thức thanh toán'),
                    Wrap(
                      spacing: 8,
                      children: [
                        for (final option in ['BANK_TRANSFER', 'AT_HOUSEHOLD'])
                          ChoiceChip(
                            label: Text(
                              option == 'BANK_TRANSFER'
                                  ? 'Chuyển khoản VietQR'
                                  : 'Thanh toán với hộ',
                            ),
                            selected: quote!['paymentMethod'] == option,
                            onSelected:
                                busy ||
                                    pending != null ||
                                    (option == 'BANK_TRANSFER' &&
                                        quote!['bankTransferAvailable'] != true)
                                ? null
                                : (_) {
                                    final id = selectedHousehold;
                                    if (id == null ||
                                        quote!['paymentMethod'] == option) {
                                      return;
                                    }
                                    paymentMethods[id] = option;
                                    getQuote();
                                  },
                          ),
                      ],
                    ),
                    if (quote!['bankTransferAvailable'] != true)
                      const Notice(
                        'Chuyển khoản đang tạm thời chưa khả dụng. Bạn có thể thanh toán với hộ.',
                      ),
                    if (quote!['paymentMethod'] == 'BANK_TRANSFER' &&
                        instant.isEmpty)
                      const Notice(
                        'Hộ xác nhận lịch trước, sau đó bạn sẽ nhận mã VietQR để thanh toán.',
                      ),
                  ],
                  if (instant.isNotEmpty) ...[
                    Notice(
                      'Đặt ngay · Giữ chỗ ${instant['paymentMinutes']} phút để thanh toán.',
                    ),
                    if (reviewing && quote!['paymentFullOnly'] == true)
                      Text(
                        'Thanh toán toàn bộ ${money(instant['fullVnd'] as int)}',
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
                  if (instant.isEmpty)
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
                  if (quote!['canHold'] == false)
                    Notice(
                      quote!['paymentUnavailable'] == true
                          ? 'Chuyển khoản tạm thời chưa khả dụng. Hãy chọn phương thức thanh toán khác.'
                          : 'Đã quá thời gian nhận yêu cầu giữ chỗ cho lịch này. Vui lòng chọn lịch khác.',
                    ),
                  if (quote!['holdExpiresAt'] != null)
                    Text(
                      'Hạn dự kiến: ${calendarTime(quote!['holdExpiresAt'])}',
                    ),
                  if (reviewing) ...[
                    for (final item in records(quote!['items']))
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${object(item['snapshot'])['title']} · ${money(item['totalVnd'] as int)}\n${calendarTime(item['startsAt'])} → ${calendarTime(item['endsAt'])}',
                            ),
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
                            for (final addon in records(item['addons']))
                              Text(
                                '${addon['name']} ×${addon['quantity']} · ${money(addon['amount_vnd'] as int)}',
                              ),
                          ],
                        ),
                      ),
                    Text(
                      'Thông tin liên hệ',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 12),
                    Form(
                      key: form,
                      child: Column(
                        children: [
                          TextFormField(
                            controller: name,
                            enabled: !busy && pending == null,
                            decoration: const InputDecoration(
                              labelText: 'Tên người liên hệ',
                            ),
                            maxLength: 150,
                            validator: (s) => s == null || s.trim().isEmpty
                                ? 'Nhập tên liên hệ'
                                : null,
                          ),
                          TextFormField(
                            controller: phone,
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
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                reviewing && instant.isNotEmpty
                                    ? 'Thanh toán kỳ này'
                                    : 'Tổng của hộ',
                              ),
                              Text(
                                money(
                                  reviewing && instant.isNotEmpty
                                      ? instant[paymentMode == 'FULL'
                                                ? 'fullVnd'
                                                : 'advanceVnd']
                                            as int
                                      : quote!['totalVnd'] as int,
                                ),
                                style: Theme.of(context).textTheme.titleLarge,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        child: reviewing
                            ? FilledButton(
                                onPressed:
                                    busy ||
                                        (pending == null &&
                                            (!accepted ||
                                                quote?['canHold'] == false))
                                    ? null
                                    : hold,
                                child: Text(
                                  busy
                                      ? 'Đang xử lý…'
                                      : pending != null
                                      ? 'Thử lại giữ chỗ'
                                      : instant.isNotEmpty
                                      ? 'Thanh toán'
                                      : 'Gửi yêu cầu giữ chỗ',
                                ),
                              )
                            : FilledButton(
                                onPressed:
                                    busy ||
                                        quote == null ||
                                        quote?['canHold'] == false
                                    ? null
                                    : () => setState(() {
                                        reviewing = true;
                                        accepted = false;
                                        if (scroll.hasClients) scroll.jumpTo(0);
                                      }),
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
  String group = '';
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'notifications'}, () async {
      await load();
    }, ready: () => !busy);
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
    if (busy || widget.api.epoch != epoch) return;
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
    if (busy || widget.api.epoch != epoch || !widget.api.signedIn) return;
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
    }
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    page: () => Scaffold(
      appBar: AppBar(
        title: const Text('Thông báo'),
        actions: [
          if ((data?['unreadCount'] as num? ?? 0) > 0)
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
              Wrap(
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
              ),
              if (busy) const LinearProgressIndicator(),
              if (error != null) ErrorPanel(error!, retry: load),
              if (data != null && records(data!['items']).isEmpty)
                const EmptyPanel('Chưa có thông báo trong bộ lọc này.'),
              for (final n in records(data?['items']))
                Card(
                  child: ListTile(
                    leading: Icon(
                      n['readAt'] == null
                          ? Icons.notifications_active_outlined
                          : Icons.notifications_none,
                    ),
                    title: Text(n['title'].toString()),
                    subtitle: Text(
                      '${n['body']}\n${calendarTime(n['createdAt'])}',
                    ),
                    onTap: busy ? null : () => open(n),
                  ),
                ),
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
    this.dateRange,
    this.embedded = false,
  });
  final TourismApi api;
  final bool host, embedded;
  final String? initialStatus;
  final PreferredSizeWidget? toolbarBottom;
  final DateTimeRange? dateRange;
  @override
  State<BookingListPage> createState() => _BookingListPageState();
}

class _BookingListPageState extends State<BookingListPage>
    with RefreshOnChanges<BookingListPage> {
  late final epoch = widget.api.epoch;
  late String status = widget.initialStatus ?? '';
  int page = 1;
  late DateTimeRange? dates = widget.dateRange;
  final search = TextEditingController();
  Future<Json>? future;
  Timer? refreshTimer;
  bool loading = false;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings'}, () async {
      setState(load);
      await future;
    }, ready: () => !loading);
    refreshTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted &&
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
      future = widget.api.request(
        'GET',
        widget.host ? '/households/me/bookings' : '/bookings',
        query: {
          'page': page,
          'pageSize': 20,
          if (widget.host && search.text.trim().isNotEmpty)
            'q': search.text.trim(),
          if (status.isNotEmpty) 'status': status,
          if (widget.host && status == 'PENDING') 'sort': 'HOLD_EXPIRY',
          if (widget.host && (status == 'CANCEL_REQUESTED' || dates != null))
            'sort': 'START_TIME'
          else if (widget.host && status.isEmpty)
            'sort': 'ACTION',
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

  void searchOrders() => setState(() {
    page = 1;
    load();
  });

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
      page = 1;
      load();
    });
  }

  @override
  Widget build(BuildContext context) => _BookingAccess(
    api: widget.api,
    epoch: epoch,
    host: widget.host,
    page: () => Scaffold(
      appBar: widget.embedded
          ? null
          : AppBar(
              title: Text(widget.host ? 'Đơn đặt của hộ' : 'Chuyến đi của tôi'),
              bottom: widget.toolbarBottom,
              actions: [
                if (!widget.host)
                  IconButton(
                    tooltip: 'Kiểm tra thao tác chưa rõ kết quả',
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => OperationRecoveryPage(api: widget.api),
                      ),
                    ),
                    icon: const Icon(Icons.restore),
                  ),
                if (widget.host)
                  TextButton(
                    onPressed: () => setState(load),
                    child: const Text('Tải lại'),
                  )
                else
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
                        builder: (_) => BookingCheckoutPage(api: widget.api),
                      ),
                    ),
                    icon: const Icon(Icons.shopping_bag_outlined),
                    label: Text(
                      'Giỏ đặt chỗ (${widget.api.bookingCart.length})',
                    ),
                  ),
                ),
              if (widget.host) ...[
                TextField(
                  controller: search,
                  textInputAction: TextInputAction.search,
                  maxLength: 100,
                  decoration: InputDecoration(
                    counterText: '',
                    labelText: 'Tên khách, điện thoại hoặc mã đơn',
                    suffixIcon: IconButton(
                      tooltip: 'Tìm đơn',
                      onPressed: searchOrders,
                      icon: const Icon(Icons.search),
                    ),
                  ),
                  onSubmitted: (_) => searchOrders(),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: chooseDates,
                      icon: const Icon(Icons.date_range_outlined, size: 18),
                      label: Text(
                        dates == null
                            ? 'Lọc theo ngày'
                            : '${calendarDay(dates!.start.add(const Duration(hours: 7)))} đến ${calendarDay(dates!.end.add(const Duration(hours: 7)).subtract(const Duration(days: 1)))}',
                      ),
                    ),
                    if (dates != null)
                      IconButton(
                        tooltip: 'Bỏ lọc ngày',
                        onPressed: () => setState(() {
                          dates = null;
                          page = 1;
                          load();
                        }),
                        icon: const Icon(Icons.close),
                      ),
                    IconButton(
                      tooltip: 'T?i l?i đến ??t',
                      onPressed: () => setState(load),
                      icon: const Icon(Icons.refresh),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
              ],
              DropdownButtonFormField<String>(
                initialValue: status,
                decoration: const InputDecoration(
                  labelText: 'Lọc theo trạng thái',
                ),
                items: [
                  const DropdownMenuItem(value: '', child: Text('Tất cả')),
                  for (final state in bookingStates.entries)
                    DropdownMenuItem(
                      value: state.key,
                      child: Text(
                        widget.host
                            ? _hostBookingState(state.key)
                            : state.value,
                      ),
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
                    return ErrorPanel(s.error!, retry: () => setState(load));
                  }
                  if (!s.hasData) {
                    return const Center(child: CircularProgressIndicator());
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
                            title: Text(
                              (widget.host
                                          ? object(b['contact'])['name']
                                          : null)
                                      ?.toString() ??
                                  bookingReference(b),
                            ),
                            subtitle: widget.host
                                ? _HostOrderSummary(booking: b)
                                : Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        '${bookingStatusLabel(b)} · ${money(b['totalVnd'] as int)}\n'
                                        '${calendarTime(b['firstStartsAt'])}',
                                      ),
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

class _HostOrderSummary extends StatelessWidget {
  const _HostOrderSummary({required this.booking});
  final Json booking;

  @override
  Widget build(BuildContext context) {
    final state = booking['displayStatus'] ?? booking['status'];
    final urgent = state == 'PENDING' || state == 'CANCEL_REQUESTED';
    final tone = urgent
        ? const Color(0xFF79501C)
        : Theme.of(context).colorScheme.primary;
    return Padding(
      padding: const EdgeInsets.only(top: 5, bottom: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (object(booking['contact'])['name'] != null) ...[
            Text(bookingReference(booking)),
            const SizedBox(height: 4),
          ],
          Text(
            bookingStatusLabel(booking, host: true),
            style: TextStyle(color: tone, fontWeight: FontWeight.w700),
          ),
          Text(
            state == 'PENDING' && booking['holdExpiresAt'] != null
                ? '${booking['paymentStage'] == 'AWAITING_ADVANCE' ? 'Hạn thanh toán' : 'Trả lời trước'} ${calendarTime(booking['holdExpiresAt'])}'
                : 'Lịch sử dụng ${calendarTime(booking['firstStartsAt'])}',
          ),
          Text('Giá trị đơn ${money(booking['totalVnd'] as int)}'),
        ],
      ),
    );
  }
}

class BookingDetailPage extends StatefulWidget {
  const BookingDetailPage({
    super.key,
    required this.api,
    required this.id,
    this.host = false,
  });
  final TourismApi api;
  final String id;
  final bool host;
  @override
  State<BookingDetailPage> createState() => _BookingDetailPageState();
}

class _BookingDetailPageState extends State<BookingDetailPage>
    with RefreshOnChanges<BookingDetailPage> {
  late final epoch = widget.api.epoch;
  Json? detail;
  Object? error;
  bool busy = false;
  Timer? timer;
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
  }

  String get path =>
      '${widget.host ? '/households/me/bookings' : '/bookings'}/${widget.id}';
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings'}, () async {
      await load();
    }, ready: () => !busy);
    timer = Timer.periodic(Duration(seconds: widget.host ? 30 : 5), (_) {
      if (!mounted ||
          busy ||
          widget.api.epoch != epoch ||
          (ModalRoute.of(context)?.isCurrent != true) ||
          WidgetsBinding.instance.lifecycleState != AppLifecycleState.resumed) {
        return;
      }
      final booking = object(detail?['booking']);
      final hasPayment = records(object(detail?['payment'])['intents'])
          .any((i) => i['canApply'] == true);
      if (booking['status'] == 'PENDING' ||
          booking['pendingCancellation'] != null ||
          (!widget.host && hasPayment)) {
        load();
      }
    });
  }

  @override
  void dispose() {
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
  Future<void> load() async {
    if (loadingDetail || !widget.api.signedIn || widget.api.epoch != epoch) {
      return;
    }
    loadingDetail = true;
    final version = ++loadVersion;
    try {
      final data = await widget.api.request('GET', path);
      if (mounted && widget.api.epoch == epoch && version == loadVersion) {
        setState(() {
          applyDetail(data);
          error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      loadingDetail = false;
    }
  }

  bool can(String action) =>
      detail?['allowedActions'] == null ||
      (detail!['allowedActions'] as List).contains(action);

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

  Future<void> transition(String action) async {
    if (busy || !can(action) || detail == null) return;
    final booking = object(detail!['booking']);
    final demoPayment = detail!['payment'] != null;
    final quick = action == 'confirm' || action == 'complete';
    final title = {
      'confirm': demoPayment ? 'Đồng ý phục vụ' : 'Xác nhận nhận khách',
      'reject': 'Từ chối yêu cầu',
      'cancel': 'Hủy đơn đặt',
      'complete': 'Xác nhận đã phục vụ đầy đủ',
    }[action]!;
    final reason = quick
        ? await showDialog<String>(
            context: context,
            builder: (dialog) => AlertDialog(
              title: Text(title),
              content: Text(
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
      }
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> record(String type) async {
    final key = bookingKey(), b = object(detail!['booking']);
    String? occurred;
    final agreements = records(detail!['entries'])
        .where((e) => e['type'] == 'REFUND_AGREEMENT')
        .toList();
    await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: entryLabels[type]!,
          action: 'Ghi nhận',
          description: type == 'REFUND_AGREEMENT'
              ? 'Thỏa thuận hoàn ghi nghĩa vụ; chỉ thực hoàn mới làm giảm tiền đang giữ.'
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
                choices: {
                  'CASH': 'Tiền mặt',
                  'BANK_TRANSFER': 'Chuyển khoản',
                  'OTHER': 'Khác',
                },
                required: true,
              ),
            if (type == 'RECEIPT')
              const FieldSpec(
                'receiptPurpose',
                'Mục đích thu',
                kind: InputKind.choice,
                choices: {'DEPOSIT': 'Đặt cọc', 'BALANCE': 'Thanh toán'},
                required: true,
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
            const FieldSpec(
              'note',
              'Nội dung / chứng từ',
              required: true,
              maxLength: 2000,
            ),
          ],
          initial: {
            if (!['REFUND_AGREEMENT', 'REFUND_ADJUSTMENT'].contains(type))
              'paymentMethod': 'CASH',
            if (type == 'RECEIPT') 'receiptPurpose': 'DEPOSIT',
            if (['REFUND', 'REFUND_ADJUSTMENT'].contains(type) &&
                agreements.length == 1)
              'agreementId': agreements.single['id'],
          },
          save: (input) {
            occurred ??= bookingNow();
            return widget.api.request(
              'POST',
              '$path/financial-entries',
              body: {
                ...input,
                'expectedToken': b['token'],
                'idempotencyKey': key,
                'type': type,
                'occurredAt': occurred,
              },
            );
          },
        ),
      ),
    );
    if (mounted) await load();
  }

  Future<void> reverse(Json entry) async {
    final reason = await askReason(
      context,
      'Đảo chứng từ #${entry['id']}',
      description: 'Ghi một bút toán đảo, giữ nguyên chứng từ gốc.',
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
        title: const Text('Chi tiết đặt chỗ'),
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
                    summary = object(b['summary']),
                    contact = object(b['contact']),
                    pending = b['status'] == 'PENDING',
                    cancelPending = b['pendingCancellation'] != null,
                    confirmed = b['status'] == 'CONFIRMED',
                    future = DateTime.parse(b['firstStartsAt'].toString())
                        .isAfter(currentTime);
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
                return Center(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxWidth: widget.host ? double.infinity : 840,
                    ),
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        AnimatedContainer(
                          duration: motionTime(context, 180),
                          curve: Curves.easeOutCubic,
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: fill,
                            borderRadius: BorderRadius.circular(18),
                            border: Border.all(
                              color: tone.withValues(alpha: .2),
                            ),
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
                                          ? widget.host ? 'Chờ khách thanh toán' : 'Chờ thanh toán'
                                          : bookingStatusLabel(b, host: widget.host),
                                      style: Theme.of(context)
                                          .textTheme
                                          .titleLarge
                                          ?.copyWith(
                                            color: tone,
                                            fontWeight: FontWeight.w700,
                                          ),
                                    ),
                                    if (widget.host && contact['name'] != null)
                                      Text(
                                        '${contact['name']} · ${calendarTime(b['firstStartsAt'])}',
                                      ),
                                    if (!widget.host && confirmed)
                                      Text(
                                        '${calendarTime(b['firstStartsAt'])} – ${calendarTime(b['lastEndsAt'])}',
                                      ),
                                    const SizedBox(height: 8),
                                    Text(
                                      'Tổng giá trị ${money(b['totalVnd'] as int)}',
                                      style: Theme.of(context)
                                          .textTheme
                                          .titleSmall,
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
                        const SizedBox(height: 10),
                        if (pending && payment['mode'] != 'PLATFORM_VERIFIED')
                          Notice(
                            '${awaitingPayment
                                ? 'Hạn thanh toán'
                                : widget.host
                                ? 'Trả lời trước'
                                : 'Chờ hộ trả lời trước'} ${calendarTime(b['holdExpiresAt'])}. Hết hạn, hệ thống sẽ giải phóng chỗ.',
                          ),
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
                              busy: busy || loadingDetail,
                            )
                          else
                          Panel(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  switch (payment['mode']) {
                                    'PLATFORM_VERIFIED' =>
                                      'Thanh toán qua VietinBank',
                                    'SEPAY_SANDBOX' => 'Thanh toán thử SePay',
                                    _ => 'Thanh toán mô phỏng',
                                  },
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleMedium,
                                ),
                                if (sync.isNotEmpty) ...[
                                  Text(switch (sync['status']) {
                                    'HEALTHY' =>
                                      payment['mode'] == 'PLATFORM_VERIFIED'
                                          ? 'Đang theo dõi giao dịch ngân hàng'
                                          : 'Đang theo dõi giao dịch thử',
                                    'CONFIGURATION_REQUIRED' =>
                                      'Chưa xác minh được cấu hình SePay',
                                    'RETRYING' => 'Đang đối soát · Kết nối SePay tạm gián đoạn',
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
                                      onPressed: busy
                                          ? null
                                          : checkPaymentStatus,
                                      icon: const Icon(Icons.refresh),
                                      label: const Text(
                                        'Kiểm tra lại thanh toán',
                                      ),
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
                                    '${i['purpose']}:${i['mode'] ?? 'STANDARD'}':
                                        i,
                                }.values) ...[
                                  const Divider(),
                                  Text(
                                    intent['mode'] == 'FULL'
                                        ? 'Thanh toán toàn bộ'
                                        : intent['purpose'] == 'BOOKING_ADVANCE'
                                        ? 'Thanh toán trước'
                                        : intent['purpose'] ==
                                              'BOOKING_ADJUSTMENT'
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
                                      reference: intent['referenceCode']
                                          .toString(),
                                      sandboxQr:
                                          intent['sandboxQrPng'] as String?,
                                      paymentQr:
                                          intent['paymentQrPng'] as String?,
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
                        if (detail!['fulfillment'] != null &&
                            (widget.host ||
                                ![
                                  'EXPIRED',
                                  'REJECTED',
                                  'CANCELLED',
                                ].contains(status) ||
                                object(detail!['fulfillment'])['arrivalAt'] !=
                                    null ||
                                ((object(detail!['fulfillment'])['handledItems']
                                            as num?) ??
                                        0) >
                                    0 ||
                                (object(detail!['fulfillment'])['actions']
                                            as List?)
                                        ?.isNotEmpty ==
                                    true ||
                                records(
                                  object(detail!['fulfillment'])['decisions'],
                                ).isNotEmpty))
                          BookingFulfillmentPanel(
                            api: widget.api,
                            path: path,
                            detail: detail!,
                            host: widget.host,
                            reload: load,
                            requestKey: bookingKey,
                          ),
                        if (widget.host && can('proposeSupplement'))
                          FilledButton.tonalIcon(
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
                        if (detail!['outbound'] != null && !refundFirst)
                          if (widget.host || finance['refund'] != 'NONE')
                            outboundPanel
                          else
                            ExpansionTile(
                              title: const Text(
                                'Chứng từ và lịch sử thanh toán',
                              ),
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
                                    (payment['appliedVnd'] as num?)?.toInt() ??
                                        0,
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
                        if (error != null) ErrorPanel(error!),
                        if (widget.host &&
                            object(detail!['terms'])['customerRequest'] != null)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Yêu cầu của khách'),
                            subtitle: Text(
                              object(
                                detail!['terms'],
                              )['customerRequest'].toString(),
                            ),
                          ),
                        if (cancelPending) ...[
                          Notice(
                            'Yêu cầu hủy lúc ${calendarTime(object(b['pendingCancellation'])['createdAt'])}. ${object(b['pendingCancellation'])['reason']}\nChỗ vẫn được giữ đến khi hộ xác nhận hủy. Khoản thu/hoàn được xử lý riêng.',
                          ),
                          if (widget.host && can('confirmCancellation'))
                            FilledButton(
                              onPressed: busy || cancellationRetry != null
                                  ? null
                                  : () => cancellationAction('confirm'),
                              child: const Text(
                                'Xác nhận hủy theo yêu cầu khách',
                              ),
                            ),
                          if (!widget.host &&
                              future &&
                              can('withdrawCancellation'))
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
                            (can('confirm') || can('reject')))
                          Wrap(
                            spacing: 8,
                            children: [
                              if (can('confirm'))
                                FilledButton(
                                  onPressed: busy
                                      ? null
                                      : () => transition('confirm'),
                                  child: Text(
                                    payment.isEmpty
                                        ? 'Xác nhận nhận khách'
                                        : 'Đồng ý phục vụ',
                                  ),
                                ),
                              if (can('reject'))
                                OutlinedButton(
                                  onPressed: busy
                                      ? null
                                      : () => transition('reject'),
                                  child: const Text('Từ chối'),
                                ),
                            ],
                          ),
                        if (widget.host &&
                            can('complete') &&
                            !cancelPending &&
                            confirmed &&
                            DateTime.parse(b['lastEndsAt'].toString())
                                .isBefore(currentTime))
                          FilledButton(
                            onPressed: busy
                                ? null
                                : () => transition('complete'),
                            child: const Text('Hoàn thành phục vụ'),
                          ),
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
                              '${request['reason']}\n${request['closedReason'] ?? ''} · ${calendarTime(request['closedAt'])}',
                            ),
                          ),
                        if (b['closedReason'] != null)
                          Notice(b['closedReason'].toString()),
                        if (records(detail!['items']).isNotEmpty) ...[
                          const SizedBox(height: 12),
                          Text(
                            'Lịch và hạng mục đã đặt',
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          const SizedBox(height: 6),
                        ],
                        for (final item in records(detail!['items']))
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(12),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    object(
                                      item['snapshot'],
                                    )['title'].toString(),
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleMedium,
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    '${calendarTime(item['startsAt'])} → ${calendarTime(item['endsAt'])}',
                                    style: Theme.of(context)
                                        .textTheme
                                        .bodyMedium,
                                  ),
                                  Text(
                                    '${item['participants']} khách · ${money(item['totalVnd'] as int)}',
                                    style: TextStyle(
                                      color: Theme.of(context)
                                          .colorScheme
                                          .primary,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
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
                                      for (final addon in records(
                                        item['addons'],
                                      ))
                                        Text(
                                          '${addon['name']} ×${addon['quantity']} · ${money(addon['amount_vnd'] as int)}',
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
                        Panel(
                          child: ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(Icons.contact_phone_outlined),
                            title: const Text('Liên hệ đặt chỗ'),
                            subtitle: Text(
                              [
                                '${contact['name']} · ${contact['phone']}',
                                if (contact['email'] != null)
                                  '${contact['email']}',
                              ].join('\n'),
                            ),
                          ),
                        ),
                        if (b['customerId'] != null)
                          OutlinedButton.icon(
                            onPressed: () => openChat(
                              context,
                              widget.api,
                              'BOOKING',
                              widget.id,
                            ),
                            icon: const Icon(
                              Icons.chat_bubble_outline_rounded,
                              size: 18,
                            ),
                            label: Text(
                              widget.host
                                  ? 'Nhắn tin với khách'
                                  : 'Nhắn tin với hộ',
                            ),
                          ),
                        if (can(
                          widget.host ? 'proposeChange' : 'requestChange',
                        ))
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
                              widget.host
                                  ? 'Hộ chủ động hủy đơn'
                                  : 'Yêu cầu hủy đơn',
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
                        if (payment.isEmpty) ...[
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
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 5,
                                    ),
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
                              children: [
                                if ([
                                  'CONFIRMED',
                                  'COMPLETED',
                                ].contains(b['status']))
                                  OutlinedButton(
                                    onPressed: busy
                                        ? null
                                        : () => record('RECEIPT'),
                                    child: const Text('Ghi thu tiền'),
                                  ),
                                OutlinedButton(
                                  onPressed: busy
                                      ? null
                                      : () => record('REFUND_AGREEMENT'),
                                  child: const Text('Thỏa thuận hoàn'),
                                ),
                                if (records(
                                  detail!['entries'],
                                ).any((e) => e['type'] == 'REFUND_AGREEMENT'))
                                  OutlinedButton(
                                    onPressed: busy
                                        ? null
                                        : () => record('REFUND_ADJUSTMENT'),
                                    child: const Text('Điều chỉnh khoản hoàn'),
                                  ),
                                if (records(
                                  detail!['entries'],
                                ).any((e) => e['type'] == 'REFUND_AGREEMENT'))
                                  OutlinedButton(
                                    onPressed: busy
                                        ? null
                                        : () => record('REFUND'),
                                    child: const Text('Ghi hoàn tiền'),
                                  ),
                              ],
                            ),
                          for (final entry in records(detail!['entries']))
                            ListTile(
                              contentPadding: EdgeInsets.zero,
                              title: Text(
                                '${entryLabels[entry['type']] ?? entry['type']} ${entry['reversesEntryId'] != null ? '(đảo #${entry['reversesEntryId']})' : ''} · ${money(entry['amountVnd'] as int)}',
                              ),
                              subtitle: Text(
                                '${entry['note']}\n${calendarTime(entry['occurredAt'])}',
                              ),
                              trailing:
                                  widget.host &&
                                      entry['reversesEntryId'] == null &&
                                      [
                                        'RECEIPT',
                                        'REFUND',
                                      ].contains(entry['type']) &&
                                      !records(detail!['entries']).any(
                                        (e) =>
                                            e['reversesEntryId'] == entry['id'],
                                      )
                                  ? IconButton(
                                      tooltip: 'Đảo chứng từ',
                                      onPressed: busy
                                          ? null
                                          : () => reverse(entry),
                                      icon: const Icon(Icons.undo),
                                    )
                                  : null,
                            ),
                        ],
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
                                    bookingStates[h['to']] ??
                                        h['to'].toString(),
                                  ),
                                  subtitle: Text(
                                    '${calendarTime(h['createdAt'])} · ${h['reason'] ?? ''}',
                                  ),
                                ),
                            ],
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
    ),
  );
}

class CustomerTransferPayment extends StatefulWidget {
  const CustomerTransferPayment({
    super.key, required this.payment, required this.serverNow,
    required this.onRefresh, this.busy = false, this.host = false,
  });
  final Json payment;
  final DateTime serverNow;
  final Future<void> Function() onRefresh;
  final bool busy;
  final bool host;

  @override
  State<CustomerTransferPayment> createState() => _CustomerTransferPaymentState();
}

class _CustomerTransferPaymentState extends State<CustomerTransferPayment> {
  late DateTime receivedAt;
  Timer? timer;
  bool refreshing = false;

  @override
  void initState() {
    super.initState();
    receivedAt = DateTime.now();
    timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void didUpdateWidget(covariant CustomerTransferPayment oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.serverNow != widget.serverNow) receivedAt = DateTime.now();
  }

  @override
  void dispose() {
    timer?.cancel();
    super.dispose();
  }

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
    final now = widget.serverNow.add(DateTime.now().difference(receivedAt));
    final intents = records(payment['intents']).where((intent) => intent['canApply'] == true);
    final byPurpose = <String, Json>{
      for (final intent in intents) '${intent['purpose']}:${intent['mode'] ?? 'STANDARD'}': intent,
    };
    final sync = object(payment['sync']);
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(widget.host ? 'Thanh toán của khách' : 'Thanh toán đơn đặt chỗ', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          if (byPurpose.isNotEmpty && (payment['appliedVnd'] as num? ?? 0) > 0)
            Text('Đã nhận ${money((payment['appliedVnd'] as num).toInt())}'),
          if (byPurpose.isEmpty)
            if (widget.host) ...[
              const Text('Đã nhận qua Nếp'),
              Text(money((payment['appliedVnd'] as num? ?? 0).toInt()),
                style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                  color: const Color(0xFF075B46), fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              if ((payment['outstandingVnd'] as num? ?? 0) > 0)
                Text('Còn cần thanh toán ${money((payment['outstandingVnd'] as num).toInt())}'),
              Text(payment['needsReview'] == true
                ? 'Có khoản tiền cần Admin đối soát. Trạng thái sẽ được cập nhật sau khi xử lý.'
                : (payment['outstandingVnd'] as num? ?? 0) == 0
                ? 'Hệ thống đã ghi nhận đủ tiền thanh toán của đơn.'
                : 'Hiện chưa có yêu cầu thanh toán đang mở. Xem lịch sử để đối chiếu khoản đã nhận.'),
            ] else
              const Text('Đang cập nhật thông tin thanh toán.'),
          for (final intent in byPurpose.values) ...[
            if (widget.host) const Text('Khách cần thanh toán'),
            if (byPurpose.length > 1)
              Text(intent['purpose'] == 'BOOKING_ADJUSTMENT' ? 'Phần dịch vụ bổ sung' : 'Khoản thanh toán của đơn'),
            Text(money(((intent['requiredVnd'] as num).toInt() - (intent['paidVnd'] as num).toInt()).clamp(0, 999999999999999)),
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: const Color(0xFF075B46), fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            Builder(builder: (context) {
              final expiry = DateTime.tryParse(intent['expiresAt']?.toString() ?? '');
              final remaining = expiry?.difference(now) ?? Duration.zero;
              final seconds = (remaining.inMilliseconds / 1000).ceil().clamp(0, 8640000);
              final expired = expiry != null && !expiry.isAfter(now);
              final countdown = '${(seconds ~/ 60).toString().padLeft(2, '0')}:${(seconds % 60).toString().padLeft(2, '0')}';
              return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFBF1DB), borderRadius: BorderRadius.circular(12)),
                  child: Row(children: [
                    const Icon(Icons.timer_outlined, color: Color(0xFF79501C), size: 22),
                    const SizedBox(width: 10),
                    Expanded(child: Text(expired ? 'Đã hết thời gian thanh toán' : expiry == null ? 'Kiểm tra hạn thanh toán của đơn' : widget.host ? 'Khách còn thời gian' : 'Thời gian còn lại',
                      style: const TextStyle(color: Color(0xFF79501C)))),
                    if (expiry != null && !expired)
                      Text(countdown, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: Color(0xFF79501C))),
                  ]),
                ),
                const SizedBox(height: 10),
                Text(widget.host
                  ? expired
                    ? 'Bấm Cập nhật thanh toán để kiểm tra kết quả. Các khoản cần đối soát sẽ được Admin xử lý.'
                    : 'Hệ thống đang giữ chỗ cho khách. Khi nhận đủ tiền, đơn sẽ tự xác nhận để bạn chuẩn bị phục vụ.'
                  : expired
                    ? 'Bấm Kiểm tra thanh toán để xem trạng thái mới nhất. Nếu đã chuyển tiền, bạn có thể liên hệ hỗ trợ từ đơn này.'
                    : 'Chỗ được giữ trong thời gian này. Khi nhận đủ tiền, đơn sẽ tự xác nhận.',
                  style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 18),
                if (!expired && !widget.host)
                  PaymentInstructions(
                    compact: true, data: object(payment['instructions']),
                    reference: intent['referenceCode'].toString(),
                    paymentQr: intent['paymentQrPng'] as String?,
                    amount: ((intent['requiredVnd'] as num).toInt() - (intent['paidVnd'] as num).toInt()).clamp(0, 999999999999999),
                  ),
              ]);
            }),
          ],
          const SizedBox(height: 12),
          if (byPurpose.isNotEmpty) Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(sync['status'] == 'HEALTHY' ? Icons.autorenew : Icons.info_outline, size: 18, color: const Color(0xFF075B46)),
            const SizedBox(width: 8),
            Expanded(child: Text(sync['status'] == 'HEALTHY'
              ? widget.host ? 'Đang tự động theo dõi thanh toán của khách.' : 'Đã chuyển tiền? Đơn sẽ tự cập nhật khi ngân hàng xác nhận.'
              : 'Kết nối ngân hàng đang gián đoạn. Hệ thống sẽ tiếp tục cập nhật khi kết nối lại.',
              style: Theme.of(context).textTheme.bodySmall)),
          ]),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: widget.busy || refreshing ? null : refresh,
            icon: const Icon(Icons.refresh, size: 20),
            label: Text(refreshing ? 'Đang kiểm tra…' : widget.host ? 'Cập nhật thanh toán' : 'Kiểm tra thanh toán'),
          ),
        ],
      ),
    );
  }
}

class PaymentInstructions extends StatelessWidget {
  const PaymentInstructions({
    super.key,
    required this.data,
    required this.reference,
    required this.amount,
    this.sandboxQr,
    this.paymentQr,
    this.compact = false,
  });
  final Json data;
  final String reference;
  final int amount;
  final String? sandboxQr;
  final String? paymentQr;
  final bool compact;
  bool get production => data['mode'] == 'PRODUCTION';
  String get transferContent => '${data['contentPrefix'] ?? ''}$reference';

  Uint8List? get imageBytes {
    final value = production ? paymentQr : sandboxQr;
    if (value == null || value.length > (production ? 180000 : 20000)) {
      return null;
    }
    try {
      return base64Decode(value);
    } on FormatException {
      return null;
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

  @override
  Widget build(BuildContext context) => production && compact
      ? Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (imageBytes case final Uint8List bytes) ...[
              Center(
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    border: Border.all(color: const Color(0xFFE0E8E3)),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Image.memory(bytes, width: 216, height: 216,
                    semanticLabel: 'Mã QR thanh toán ${money(amount)}'),
                ),
              ),
              const SizedBox(height: 12),
              Text('Mở ứng dụng ngân hàng để quét mã',
                textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
              Center(child: TextButton.icon(
                onPressed: () => saveQr(context, bytes),
                icon: const Icon(Icons.download_outlined, size: 20),
                label: const Text('Lưu mã QR vào máy'),
              )),
            ] else
              const Notice('Chưa tải được mã QR. Bấm Kiểm tra thanh toán hoặc chuyển khoản bằng thông tin bên dưới.'),
            const SizedBox(height: 4),
            Text('${data['holder'] ?? ''}', textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleSmall),
            Text('${data['bank'] ?? ''}', textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 12),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('Chuyển khoản thủ công'),
              subtitle: const Text('Sao chép thông tin nếu cần'),
              children: [
                if (data['accountNumber'] != null)
                  ListTile(contentPadding: EdgeInsets.zero,
                    title: const Text('Số tài khoản'),
                    subtitle: SelectableText('${data['accountNumber']}'),
                    trailing: IconButton(tooltip: 'Sao chép số tài khoản',
                      onPressed: () => copy(context, '${data['accountNumber']}'),
                      icon: const Icon(Icons.copy_outlined)),
                  ),
                ListTile(contentPadding: EdgeInsets.zero,
                  title: const Text('Số tiền'),
                  subtitle: Text(money(amount)),
                  trailing: IconButton(tooltip: 'Sao chép số tiền',
                    onPressed: () => copy(context, amount.toString()),
                    icon: const Icon(Icons.copy_outlined)),
                ),
                ListTile(contentPadding: EdgeInsets.zero,
                  title: const Text('Nội dung chuyển khoản'),
                  subtitle: SelectableText(transferContent),
                  trailing: IconButton(tooltip: 'Sao chép nội dung',
                    onPressed: () => copy(context, transferContent),
                    icon: const Icon(Icons.copy_outlined)),
                ),
                const Padding(padding: EdgeInsets.only(bottom: 12),
                  child: Text('Giữ nguyên số tiền và nội dung để hệ thống nhận đúng đơn của bạn.')),
              ],
            ),
          ],
        )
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
      if (production) ...[
        if (data['holder'] != null) Text('Người nhận: ${data['holder']}'),
        if (data['accountLast4'] != null)
          Text('Tài khoản kết thúc bằng ${data['accountLast4']}'),
        if (imageBytes == null)
          const Notice('QR chưa tải được. Vui lòng kiểm tra lại thanh toán.'),
      ],
      if (data['bank'] != null)
        Text('${production ? 'Ngân hàng' : 'Ngân hàng thử'}: ${data['bank']}'),
      if (data['accountNumber'] != null)
        TextButton.icon(
          onPressed: () => copy(context, data['accountNumber'].toString()),
          icon: const Icon(Icons.copy),
          label: Text(
            '${production ? 'Tài khoản' : 'Tài khoản thử'} ${data['accountNumber']}',
          ),
        ),
      if (imageBytes case final Uint8List bytes)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Image.memory(
                bytes,
                width: 160,
                height: 160,
                semanticLabel: production
                    ? 'VietQR chuyển khoản'
                    : 'QR mô phỏng, không chuyển khoản',
              ),
              TextButton.icon(
                onPressed: () => saveQr(context, bytes),
                icon: const Icon(Icons.download_outlined),
                label: Text(production ? 'Lưu QR' : 'Lưu QR mô phỏng'),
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
  const BookingConditions({super.key, required this.snapshot});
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
            Text('Món cần tránh · $notes'),
        ],
        if (arrival.isNotEmpty) ...[
          const Text(
            'Thông tin điểm hẹn tại lúc chốt phương án',
            style: TextStyle(fontWeight: FontWeight.bold),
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
  const BookingLedgerPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<BookingLedgerPage> createState() => _BookingLedgerPageState();
}

class _BookingLedgerPageState extends State<BookingLedgerPage>
    with RefreshOnChanges<BookingLedgerPage> {
  late final epoch = widget.api.epoch;
  int page = 1;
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
        query: {'page': page, 'pageSize': 20},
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
        title: const Text('Sổ thu–hoàn'),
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
                'Sổ ghi tiền thực tế đã thu và đã hoàn theo từng đơn. Tiền đang giữ bằng tiền đã thu trừ tiền đã hoàn. Tiền cọc cho chuyến chưa diễn ra chưa phải doanh thu đã thực hiện.',
              ),
              if (records(s.data!['items']).isEmpty)
                const EmptyPanel('Chưa có chứng từ.'),
              for (final e in records(s.data!['items']))
                ListTile(
                  title: Text(
                    '${entryLabels[e['type']] ?? e['type']} · ${money(e['amountVnd'] as int)}',
                  ),
                  subtitle: Text(
                    'DC-${e['bookingId'].toString().padLeft(6, '0')} · ${calendarTime(e['occurredAt'])}\n${e['note']}${e['reversesEntryId'] != null ? ' · Đảo #${e['reversesEntryId']}' : ''}',
                  ),
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => BookingDetailPage(
                        api: widget.api,
                        id: e['bookingId'].toString(),
                        host: true,
                      ),
                    ),
                  ),
                ),
              PageButtons(
                page: page,
                total: s.data!['total'] as int,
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
        action: 'Gửi Admin duyệt',
        description: 'Câu trả lời chỉ công khai sau khi Admin duyệt. Khi sửa, nội dung sẽ chờ duyệt lại.',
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
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('${review['rating']}/5 · ${review['comment']}'),
            Text(
              reviewModerationLabels[review['moderationStatus']] ??
                  'Đã gửi đánh giá',
            ),
            if (review['moderationReason'] != null)
              Text('Lý do kiểm duyệt: ${review['moderationReason']}'),
            if (reply.isNotEmpty) ...[
              const Divider(),
              Text('Hộ trả lời: ${reply['comment']}'),
              Text(reviewModerationLabels[reply['status']] ?? ''),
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
                'Admin quản lý cả đánh giá và câu trả lời. Chỉ nội dung đã duyệt được công khai.',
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
      setState(() => future = load());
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
          retry: () => setState(() => future = load()),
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
