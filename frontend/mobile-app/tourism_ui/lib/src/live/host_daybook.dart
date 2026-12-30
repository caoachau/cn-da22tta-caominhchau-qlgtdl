import 'package:flutter/material.dart';

import 'api.dart';
import '../data.dart' show money;

const hostGreen = Color(0xff075B46);
const hostInk = Color(0xff18382E);
const hostAmber = Color(0xff80500D);
const hostGray = Color(0xff64736B);
const hostRed = Color(0xffA52A21);
const hostTint = Color(0xffE4EFE5);
const hostWarningTint = Color(0xffFBF0DF);
const hostBorder = Color(0xffE1E7E0);

String? hostScheduleLabel(Object? visibility) => switch (visibility) {
  'PUBLIC' => 'Theo lịch đã mở',
  'PRIVATE' => 'Lịch phát sinh',
  _ => null,
};

String? hostOrderSource(Json booking) => switch (booking['source']) {
  'ONLINE' || 'CUSTOM_PROPOSAL' => 'Qua Nếp',
  'OFFLINE' => 'Hộ tự ghi',
  _ => null,
};

String hostCustomerNote(Json booking, Object? note) {
  final text = note is String ? note : '';
  return (booking['source'] == 'OFFLINE'
          ? text.replaceFirst(RegExp(r'^Kênh đặt: [^\r\n]*(?:\r?\n|$)'), '')
          : text)
      .trim();
}

Color hostScheduleTone(Object? visibility) =>
    visibility == 'PRIVATE' ? hostAmber : hostGreen;

Widget hostOrderLabels(Json booking, List<Json> items) {
  final types = items
      .map((item) {
        if (item['kind'] == 'ROOM') return 'ROOM';
        return object(item['snapshot'])['slotVisibility'];
      })
      .whereType<String>()
      .toSet();
  final source = hostOrderSource(booking);
  return Wrap(
    spacing: 12,
    runSpacing: 4,
    children: [
      for (final type in types)
        if (type == 'ROOM' || hostScheduleLabel(type) != null)
          Text(
            type == 'ROOM' ? 'Lưu trú' : hostScheduleLabel(type)!,
            style: hostNote.copyWith(
              color: type == 'ROOM'
                  ? const Color(0xFF316687)
                  : hostScheduleTone(type),
            ),
          ),
      if (source != null) Text(source, style: hostNote),
    ],
  );
}

const hostFigure = TextStyle(
  fontSize: 23,
  height: 1.3,
  fontWeight: FontWeight.w600,
  color: hostInk,
);
const hostHeading = TextStyle(
  fontSize: 22,
  height: 1.35,
  fontWeight: FontWeight.w600,
  color: hostInk,
);
const hostNote = TextStyle(
  fontWeight: FontWeight.w400,
  fontSize: 14,
  height: 1.5,
  color: hostGray,
);
const hostStrong = TextStyle(
  fontSize: 17,
  height: 1.4,
  fontWeight: FontWeight.w600,
  color: hostInk,
);

ThemeData hostTheme(ThemeData base) {
  final t = base.textTheme.apply(bodyColor: hostInk, displayColor: hostInk);
  const bg = Color(0xffF7F8F4);
  return base.copyWith(
    scaffoldBackgroundColor: bg,
    chipTheme: base.chipTheme.copyWith(
      labelStyle: t.bodyMedium?.copyWith(
        fontSize: 15,
        fontWeight: FontWeight.w400,
      ),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
    ),
    inputDecorationTheme: base.inputDecorationTheme.copyWith(
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      labelStyle: t.bodyMedium?.copyWith(fontWeight: FontWeight.w400),
      errorMaxLines: 4,
    ),
    bottomSheetTheme: base.bottomSheetTheme.copyWith(
      showDragHandle: true,
      backgroundColor: Colors.white,
    ),
    cardTheme: base.cardTheme.copyWith(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    colorScheme: base.colorScheme.copyWith(
      primary: hostGreen,
      onSurface: hostInk,
      error: hostRed,
    ),
    appBarTheme: base.appBarTheme.copyWith(
      backgroundColor: bg,
      foregroundColor: hostInk,
      titleTextStyle: t.titleLarge?.merge(hostHeading),
    ),
    textTheme: t.copyWith(
      bodyMedium: t.bodyMedium?.copyWith(
        fontWeight: FontWeight.w400,
        fontSize: 16,
        height: 1.45,
      ),
      bodySmall: t.bodySmall?.copyWith(fontSize: 14, height: 1.45),
      titleSmall: t.titleSmall?.copyWith(fontSize: 15),
      titleMedium: t.titleMedium?.copyWith(
        fontSize: 16,
        height: 1.4,
        fontWeight: FontWeight.w400,
      ),
      titleLarge: t.titleLarge?.merge(hostHeading),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: hostGreen,
        foregroundColor: Colors.white,
        minimumSize: const Size(48, 52),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        textStyle: t.titleMedium?.copyWith(fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 50),
        foregroundColor: hostGreen,
        textStyle: t.bodyMedium?.copyWith(
          fontSize: 15,
          fontWeight: FontWeight.w600,
        ),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        minimumSize: const Size(48, 48),
        foregroundColor: hostGreen,
        textStyle: t.bodyMedium?.copyWith(
          fontSize: 15,
          fontWeight: FontWeight.w600,
        ),
      ),
    ),
  );
}

const _offset = Duration(hours: 7);
DateTime vietnamDay(DateTime instant) {
  final d = instant.toUtc().add(_offset);
  return DateTime.utc(d.year, d.month, d.day).subtract(_offset);
}

String _two(int n) => n.toString().padLeft(2, '0');
String hostDate(
  Object? value, {
  bool full = false,
  bool time = true,
  DateTime? now,
}) {
  final instant = DateTime.tryParse('$value')?.toUtc();
  if (instant == null) return 'Chưa có lịch';
  final d = instant.add(_offset);
  final today = now ?? DateTime.now();
  final diff = vietnamDay(instant).difference(vietnamDay(today)).inDays;
  const weekdays = [
    'Thứ Hai',
    'Thứ Ba',
    'Thứ Tư',
    'Thứ Năm',
    'Thứ Sáu',
    'Thứ Bảy',
    'Chủ nhật',
  ];
  final date = '${_two(d.day)}/${_two(d.month)}';
  final day = full
      ? '$date/${d.year}'
      : switch (diff) {
          0 => 'Hôm nay',
          1 => 'Ngày mai',
          _ =>
            '${weekdays[d.weekday - 1]}, $date${d.year == today.toUtc().add(_offset).year ? "" : "/${d.year}"}',
        };
  return time ? '$day · ${_two(d.hour)}:${_two(d.minute)}' : day;
}

String hostRange(Json item) {
  final start = DateTime.tryParse("${item['startsAt']}"),
      end = DateTime.tryParse("${item['endsAt']}");
  if (start == null || end == null) return hostDate(start);
  final until = end.toUtc().add(_offset);
  return '${hostDate(start)} – ${vietnamDay(start) == vietnamDay(end) ? "${_two(until.hour)}:${_two(until.minute)}" : hostDate(end)}';
}

String hostGuest(Json b) {
  final name = object(b['contact'])['name']?.toString().trim();
  return name != null && name.isNotEmpty
      ? name
      : 'Đơn ${b['referenceCode'] ?? b['code'] ?? b['id']}';
}

String hostStage(Object? stage) => switch (stage) {
  'READY_FOR_ARRIVAL' => 'Chuẩn bị đón khách',
  'WAITING_PAYMENT' => 'Chờ khách thanh toán',
  'IN_SERVICE' => 'Đang phục vụ',
  'OUTCOMES_RECORDED' => 'Đã ghi nhận kết quả',
  'WAITING_CONFIRMATION' => 'Chờ xác nhận kết quả',
  'NO_SHOW_REVIEW' => 'Đang xác minh khách chưa đến',
  'NEEDS_REVIEW' => 'Quản trị viên đang xác minh',
  'DISPUTED' => 'Đang xử lý phản ánh',
  'AWAITING_SETTLEMENT' => 'Đã hoàn thành · Chờ chốt tiền',
  'COMPLETED' => 'Đã hoàn thành',
  'NO_SHOW' => 'Khách không đến',
  'CANCELLED' => 'Đã hủy',
  'EXPIRED' => 'Đã hết hạn',
  'REJECTED' => 'Đã từ chối',
  'INTERRUPTED' => 'Dừng phục vụ',
  'PENDING' => 'Chờ hộ phản hồi',
  'CANCEL_REQUESTED' => 'Khách xin hủy',
  'CONFIRMED' => 'Đã xác nhận',
  _ => 'Xem chi tiết đơn',
};
String hostState(Json b) => '${b['displayStatus'] ?? b['status']}';
bool hostWaitingPayment(Json b) =>
    ['AWAITING_ADVANCE', 'AWAITING_BALANCE'].contains(b['paymentStage']) ||
    b['fulfillmentStage'] == 'WAITING_PAYMENT';
String hostStatus(Json b) {
  final state = hostState(b);
  if (b['orderKind'] == 'PRODUCT') return switch (state) {
    'PENDING' => 'Chờ thanh toán',
    'CONFIRMED' => 'Chờ nhận',
    'COMPLETED' => 'Đã nhận',
    'EXPIRED' => 'Hết hạn thanh toán',
    _ => hostStage(state),
  };
  if (!['PENDING', 'CONFIRMED'].contains(state)) return hostStage(state);
  if (hostWaitingPayment(b)) return 'Chờ khách thanh toán';
  if (b['fulfillmentStage'] == 'READY_FOR_ARRIVAL' &&
      DateTime.tryParse("${b['firstStartsAt']}")?.isAfter(DateTime.now()) ==
          false) {
    return 'Chưa xác thực khách đến';
  }
  if (b['fulfillmentStage'] == null &&
      state == 'CONFIRMED' &&
      DateTime.tryParse("${b['lastEndsAt']}")?.isAfter(DateTime.now()) ==
          false) {
    return 'Đã qua giờ · Chưa hoàn thành';
  }
  return hostStage(b['fulfillmentStage'] ?? state);
}

enum HostGroup {
  action('Cần xử lý'),
  upcoming('Sắp đón'),
  serving('Đang đón'),
  history('Lịch sử');

  const HostGroup(this.title);
  final String title;
}

// Display grouping only. Commands always use the actions returned on the detail.
HostGroup hostGroup(Json b, {DateTime? now}) {
  final state = hostState(b);
  if (state == 'CANCEL_REQUESTED') return HostGroup.action;
  if (state == 'PENDING') {
    return HostGroup.action;
  }
  if (state != 'CONFIRMED') return HostGroup.history;
  if (b['orderKind'] == 'PRODUCT') return HostGroup.action;
  final stage = b['fulfillmentStage'];
  final ends = DateTime.tryParse("${b['lastEndsAt']}");
  if (stage == null &&
      ends != null &&
      !ends.isAfter(now ?? DateTime.now()) &&
      !hostWaitingPayment(b)) {
    return HostGroup.action;
  }
  if ([
    'IN_SERVICE',
    'OUTCOMES_RECORDED',
    'WAITING_CONFIRMATION',
    'NO_SHOW_REVIEW',
    'DISPUTED',
    'NEEDS_REVIEW',
  ].contains(stage)) {
    return HostGroup.serving;
  }
  final first = DateTime.tryParse("${b['firstStartsAt']}");
  if (first != null && !first.isAfter(now ?? DateTime.now())) {
    return stage == 'READY_FOR_ARRIVAL' ? HostGroup.action : HostGroup.serving;
  }
  return HostGroup.upcoming;
}

class HostStatus extends StatelessWidget {
  const HostStatus(this.booking, {super.key, this.compact = false});
  final Json booking;
  final bool compact;
  @override
  Widget build(BuildContext context) {
    final stage = booking['fulfillmentStage'];
    final group = hostGroup(booking);
    final (
      tone,
      icon,
    ) = ['DISPUTED', 'NEEDS_REVIEW', 'NO_SHOW_REVIEW'].contains(stage)
        ? (hostRed, Icons.error_outline)
        : group == HostGroup.history
        ? (hostGray, Icons.history)
        : group == HostGroup.action ||
              hostWaitingPayment(booking) ||
              stage == 'WAITING_CONFIRMATION'
        ? (hostAmber, Icons.schedule)
        : (hostGreen, Icons.check_circle_outline);
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 8 : 10,
          vertical: compact ? 3 : 6,
        ),
        decoration: BoxDecoration(
          color: tone.withValues(alpha: .09),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!compact) ...[
              Icon(icon, size: 18, color: tone),
              const SizedBox(width: 6),
            ],
            Flexible(
              child: Text(
                hostStatus(booking),
                style: hostNote.copyWith(
                  color: tone,
                  fontSize: compact ? 12 : 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

const hostBookingPath = '/households/me/bookings';
// Read through the server pages. Never treat a filtered page as the total.
Stream<Json> hostBookings(
  TourismApi api,
  Json query, {
  bool Function()? active,
}) async* {
  final epoch = api.epoch;
  final seen = <String>{};
  for (var page = 1; ; page++) {
    if (!api.isHousehold || epoch != api.epoch || active?.call() == false) {
      return;
    }
    final data = await api.request(
      'GET',
      hostBookingPath,
      query: {...query, 'page': page, 'pageSize': 50},
    );
    final rows = records(data['items']);
    for (final row in rows) {
      if (active?.call() == false || epoch != api.epoch) return;
      if (seen.add("${row['id']}")) yield row;
    }
    final size = (data['pageSize'] as num?)?.toInt() ?? 50;
    if (rows.isEmpty || page * size >= (data['total'] as num? ?? rows.length)) {
      break;
    }
  }
}

class HostServicesPreview extends StatelessWidget {
  const HostServicesPreview(this.detail, {super.key, this.showNotes = false});
  final Json detail;
  final bool showNotes;
  @override
  Widget build(BuildContext context) {
    final items = records(detail['items']);
    final booking = object(detail['booking']);
    final note = hostCustomerNote(
      booking,
      object(detail['terms'])['customerRequest'],
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        hostOrderLabels(booking, items),
        for (final item in items) ...[
          Text(
            [
              object(item['snapshot'])['title'],
              if (item['participants'] != null) "${item['participants']} khách",
            ].nonNulls.join(' · '),
          ),
          if (showNotes)
            if (object(object(item['snapshot'])['meal'])['dietaryNotes']
                case final String notes when notes.trim().isNotEmpty)
              Text(
                'Món cần tránh · $notes',
                style: hostNote.copyWith(color: hostRed),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
        ],
        if (showNotes && note.isNotEmpty)
          Text(
            'Khách dặn · $note',
            style: hostNote.copyWith(color: hostAmber),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
      ],
    );
  }
}

String householdPrice(Json offer) {
  final amount = offer['unitPriceVnd'];
  final menu = offer['mealMode'] == 'MENU';
  if (menu && (amount == 0 || amount == null)) return 'Tính tiền theo món';
  if (amount is! num) return 'Chưa có giá';
  final unit =
      offer['unitLabel'] ??
      const {
        'PER_GROUP': 'nhóm',
        'PER_PERSON': 'người',
        'PER_HOUR': 'giờ',
        'PER_TRIP': 'chuyến',
        'FIXED_PACKAGE': 'gói',
      }[offer['pricingType']];
  return [
    money(amount.toInt()),
    if (unit != null) '/ $unit',
    if (offer['rentalPeriod'] != null)
      '/ ${const {'HOUR': 'giờ', 'DAY': 'ngày', 'TRIP': 'chuyến'}[offer['rentalPeriod']]}',
    if (menu) '+ món đã chọn',
  ].join(' ');
}

class HostQuickAction extends StatelessWidget {
  const HostQuickAction({
    super.key,
    required this.icon,
    required this.label,
    this.onTap,
  });
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Card(
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: hostGreen, size: 22),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                label,
                style: const TextStyle(fontWeight: FontWeight.w500),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class HostActionBar extends StatelessWidget {
  const HostActionBar({super.key, required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Material(
    color: Theme.of(context).scaffoldBackgroundColor,
    child: SafeArea(
      top: false,
      minimum: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: Align(
        alignment: Alignment.topCenter,
        heightFactor: 1,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 648),
          child: SizedBox(width: double.infinity, child: child),
        ),
      ),
    ),
  );
}

String hostShortTime(Object? value) {
  final utc = DateTime.tryParse('$value')?.toUtc();
  if (utc == null) return 'Chưa có lịch';
  final local = utc.add(_offset);
  final year = DateTime.now().toUtc().add(_offset).year;
  return '${_two(local.day)}/${_two(local.month)}${local.year == year ? "" : "/${local.year}"} · ${_two(local.hour)}:${_two(local.minute)}';
}

String? hostGuestCount(List<Json> items) {
  final counts = items
      .map((row) => row['participants'])
      .whereType<int>()
      .where((n) => n > 0)
      .toList();
  if (counts.isEmpty) return null;
  if (counts.length == items.length &&
      counts.every((count) => count == counts.first)) {
    return '${counts.first} khách';
  }
  return 'Xem số khách từng mục';
}
