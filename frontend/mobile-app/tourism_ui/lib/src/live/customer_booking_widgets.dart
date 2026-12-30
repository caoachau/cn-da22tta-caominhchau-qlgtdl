part of 'bookings.dart';

const _bookingGreen = Color(0xff075b46);
const _bookingMuted = Color(0xff617591);
const _checkoutHeading = TextStyle(
  fontSize: 15,
  fontWeight: FontWeight.w700,
  color: Color(0xff131e35),
);

class TripMilestones extends StatelessWidget {
  const TripMilestones({super.key, required this.booking});
  final Json booking;
  @override
  Widget build(BuildContext context) {
    final state = booking['displayStatus'] ?? booking['status'];
    final refund = object(booking['financeStatus'])['refund'];
    if (booking['orderKind'] == 'PRODUCT') return const SizedBox.shrink();
    final returning = [
      'READY',
      'PROCESSING',
      'NEEDS_RECIPIENT',
      'PAID',
    ].contains(refund);
    if (!returning && !['PENDING', 'CONFIRMED', 'COMPLETED'].contains(state))
      return const SizedBox.shrink();
    final labels = returning
        ? ['Cần hoàn', 'Xử lý', 'Đã hoàn']
        : ['Đặt chỗ', 'Phục vụ', 'Hoàn thành'];
    final active = returning
        ? (refund == 'PAID'
              ? 2
              : refund == 'NEEDS_RECIPIENT'
              ? 0
              : 1)
        : (state == 'COMPLETED' ||
              [
                'AWAITING_SETTLEMENT',
                'COMPLETED',
              ].contains(booking['fulfillmentStage']))
        ? 2
        : [
            'IN_SERVICE',
            'WAITING_CONFIRMATION',
            'OUTCOMES_RECORDED',
          ].contains(booking['fulfillmentStage'])
        ? 1
        : 0;
    final color = Theme.of(context).colorScheme.primary;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final (i, label) in labels.indexed)
            Expanded(
              child: Semantics(
                selected: i == active,
                child: Column(
                  children: [
                    AnimatedContainer(
                      duration: MediaQuery.disableAnimationsOf(context)
                          ? Duration.zero
                          : const Duration(milliseconds: 220),
                      height: 4,
                      margin: const EdgeInsets.symmetric(horizontal: 2),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(3),
                        color: i <= active ? color : const Color(0xffdce4eb),
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      label,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 11,
                        color: i <= active ? color : const Color(0xff57687b),
                        fontWeight: i == active
                            ? FontWeight.w700
                            : FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

// Nightly prices follow calendar dates even if the device changes UTC offset.
int _stayNights(DateTime start, DateTime end) => DateTime.utc(
  end.year,
  end.month,
  end.day,
).difference(DateTime.utc(start.year, start.month, start.day)).inDays;

class _StayCalendar extends StatefulWidget {
  const _StayCalendar({
    super.key,
    required this.today,
    required this.range,
    required this.onSelect,
    required this.onPending,
    required this.available,
    required this.enabled,
  });
  final DateTime today;
  final DateTimeRange range;
  final ValueChanged<DateTimeRange> onSelect;
  final ValueChanged<bool> onPending;
  final bool? available;
  final bool enabled;
  @override
  State<_StayCalendar> createState() => _StayCalendarState();
}

class _StayCalendarState extends State<_StayCalendar> {
  late DateTime month = DateTime(
    widget.range.start.year,
    widget.range.start.month,
  );
  DateTime? start;
  @override
  void didUpdateWidget(_StayCalendar old) {
    super.didUpdateWidget(old);
    if (old.range != widget.range) {
      month = DateTime(widget.range.start.year, widget.range.start.month);
      start = null;
    }
  }

  void pick(DateTime day) {
    final begin = start;
    if (begin == null || !day.isAfter(begin) || _stayNights(begin, day) > 365) {
      setState(() => start = day);
      widget.onPending(true);
    } else {
      setState(() => start = null);
      widget.onSelect(DateTimeRange(start: begin, end: day));
    }
  }

  @override
  Widget build(BuildContext context) {
    final limit = widget.today.add(const Duration(days: 730));
    final count = DateUtils.getDaysInMonth(month.year, month.month),
        offset = month.weekday - 1;
    final first = start ?? widget.range.start, last = start ?? widget.range.end;
    const green = Color(0xff075b46);
    void move(int n) =>
        setState(() => month = DateTime(month.year, month.month + n));
    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
        child: Column(
          children: [
            const Padding(
              padding: EdgeInsets.only(left: 8, top: 4),
              child: Align(
                alignment: Alignment.centerLeft,
                child: Text('Chọn ngày lưu trú', style: _checkoutHeading),
              ),
            ),
            Row(
              children: [
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: Text(
                      'Tháng ${month.month}, ${month.year}',
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
                IconButton(
                  tooltip: 'Tháng trước',
                  onPressed: month.isAfter(widget.today)
                      ? () => move(-1)
                      : null,
                  icon: const Icon(Icons.chevron_left),
                ),
                IconButton(
                  tooltip: 'Tháng sau',
                  onPressed:
                      DateTime(month.year, month.month + 1).isAfter(limit)
                      ? null
                      : () => move(1),
                  icon: const Icon(Icons.chevron_right),
                ),
              ],
            ),
            Row(
              children: [
                for (final w in const [
                  'T2',
                  'T3',
                  'T4',
                  'T5',
                  'T6',
                  'T7',
                  'CN',
                ])
                  Expanded(
                    child: Center(
                      child: Text(
                        w,
                        style: const TextStyle(
                          fontSize: 12,
                          color: Color(0xff587183),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            AnimatedSize(
              duration: MediaQuery.disableAnimationsOf(context)
                  ? Duration.zero
                  : const Duration(milliseconds: 180),
              child: Column(
                children: [
                  for (int r = 0; r < (count + offset + 6) ~/ 7; r++)
                    Row(
                      children: [
                        for (int j = 0; j < 7; j++)
                          Expanded(
                            child: Builder(
                              builder: (context) {
                                final i = r * 7 + j - offset + 1;
                                if (i < 1 || i > count)
                                  return const SizedBox.shrink();
                                final day = DateTime(
                                  month.year,
                                  month.month,
                                  i,
                                );
                                final selected =
                                    !day.isBefore(first) && !day.isAfter(last);
                                final disabled =
                                    day.isBefore(widget.today) ||
                                    day.isAfter(limit) ||
                                    !widget.enabled;
                                final danger =
                                    start == null && widget.available == false;
                                return Semantics(
                                  button: true,
                                  selected: selected,
                                  label: calendarDay(day),
                                  child: InkWell(
                                    onTap: disabled ? null : () => pick(day),
                                    child: AnimatedContainer(
                                      duration:
                                          MediaQuery.disableAnimationsOf(
                                            context,
                                          )
                                          ? Duration.zero
                                          : const Duration(milliseconds: 160),
                                      alignment: Alignment.center,
                                      margin: const EdgeInsets.symmetric(
                                        vertical: 3,
                                      ),
                                      constraints: const BoxConstraints(
                                        minHeight: 38,
                                      ),
                                      decoration: BoxDecoration(
                                        color: selected
                                            ? (danger
                                                  ? const Color(0xffa64229)
                                                  : green)
                                            : Colors.transparent,
                                        borderRadius: BorderRadius.horizontal(
                                          left: day == first || j == 0
                                              ? const Radius.circular(24)
                                              : Radius.zero,
                                          right: day == last || j == 6
                                              ? const Radius.circular(24)
                                              : Radius.zero,
                                        ),
                                      ),
                                      child: Text(
                                        '$i',
                                        style: TextStyle(
                                          fontSize: 14,
                                          color: selected
                                              ? Colors.white
                                              : disabled
                                              ? const Color(0xff97a5b3)
                                              : null,
                                          fontWeight: selected
                                              ? FontWeight.w700
                                              : FontWeight.w500,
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
                ],
              ),
            ),
            const Divider(height: 24),
            Wrap(
              spacing: 16,
              runSpacing: 6,
              children: [
                for (final pair in [
                  (const Color(0xff075b46), 'Đã chọn'),
                  (const Color(0xffa64229), 'Không còn phòng'),
                  (const Color(0xffb3c0d2), 'Đã qua'),
                ])
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.circle, size: 8, color: pair.$1),
                      const SizedBox(width: 5),
                      Text(
                        pair.$2,
                        style: const TextStyle(
                          fontSize: 11,
                          color: _bookingMuted,
                        ),
                      ),
                    ],
                  ),
              ],
            ),
            if (start != null)
              Text(
                'Đã chọn ${first.day}/${first.month}. Chọn ngày trả phòng.',
                style: const TextStyle(color: green),
              ),
          ],
        ),
      ),
    );
  }
}

class _BookingThumb extends StatelessWidget {
  const _BookingThumb(this.api, this.data, {super.key});
  final TourismApi api;
  final Json data;
  @override
  Widget build(BuildContext context) {
    final room = data['roomId'],
        service = data['serviceId'] ?? object(data['snapshot'])['serviceId'];
    if (room == null && service == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(right: 12),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: SizedBox.square(
          dimension: 60,
          child: PublicCover(
            api: api,
            endpoint:
                '/public/${room != null ? 'rooms' : 'services'}/${room ?? service}/images',
            height: 60,
            fallback: Icon(
              room != null ? Icons.bed_outlined : Icons.explore_outlined,
            ),
          ),
        ),
      ),
    );
  }
}

class _PayChoice extends StatelessWidget {
  const _PayChoice({
    required this.transfer,
    required this.selected,
    required this.onTap,
  });
  final bool transfer, selected;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final color = Theme.of(context).colorScheme.primary;
    return AnimatedContainer(
      duration: MediaQuery.disableAnimationsOf(context)
          ? Duration.zero
          : const Duration(milliseconds: 180),
      decoration: BoxDecoration(
        border: transfer
            ? const Border(bottom: BorderSide(color: Color(0xffeef2f6)))
            : null,
      ),
      child: Material(
        type: MaterialType.transparency,
        child: Semantics(
          selected: selected,
          child: ListTile(
            enabled: onTap != null,
            onTap: onTap,
            contentPadding: const EdgeInsets.symmetric(horizontal: 12),
            leading: Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: onTap == null
                    ? Colors.grey
                    : transfer
                    ? const Color(0xff049fe1)
                    : const Color(0xff009872),
                borderRadius: BorderRadius.circular(9),
              ),
              child: Icon(
                transfer ? Icons.qr_code_rounded : Icons.payments_outlined,
                size: 20,
                color: Colors.white,
              ),
            ),
            title: Text(
              transfer ? 'Chuyển khoản VietQR' : 'Thanh toán với hộ',
              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
            ),
            trailing: Icon(
              selected
                  ? Icons.radio_button_checked
                  : Icons.radio_button_unchecked,
              color: selected ? color : Colors.grey,
            ),
          ),
        ),
      ),
    );
  }
}
