import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../data.dart' show money;
import 'api.dart';
import 'bookings.dart'
    show BookingDetailPage, BookingLedgerPage, bookingStates;
import 'booking_outbound.dart';
import 'host_cooperation.dart';
import 'calendar.dart';
import 'common.dart';
import 'host_daybook.dart';
import 'host_chat.dart' show openChat;
import 'customer_support.dart' show phoneUri;
import 'realtime.dart';

part 'host_money.dart';

const _workspace = '/households/me/workspace';
const _ink = Color(0xFF182D28);
const _green = Color(0xFF075B46);
const _vietnamOffset = Duration(hours: 7);
DateTime _localToday() {
  final now = DateTime.now().toUtc().add(_vietnamOffset);
  return DateTime.utc(now.year, now.month, now.day);
}

Json _boundaries(DateTime start, DateTime end) => {
  'from': '${calendarDay(start)}T00:00:00+07:00',
  'to': '${calendarDay(end)}T00:00:00+07:00',
};

Future<void> _open(BuildContext context, Widget page) =>
    Navigator.of(context).push<void>(MaterialPageRoute(builder: (_) => page));

class HostAgendaPage extends StatefulWidget {
  const HostAgendaPage({
    super.key,
    this.initialSales = false,
    required this.api,
    this.roomId,
    this.roomTitle,
    this.resourceId,
    this.resourceTitle,
  });
  final String? roomId, roomTitle, resourceId, resourceTitle;
  final TourismApi api;
  final bool initialSales;
  @override
  State<HostAgendaPage> createState() => _HostAgendaPageState();
}

class _HostAgendaPageState extends State<HostAgendaPage>
    with RefreshOnChanges<HostAgendaPage> {
  DateTime anchor = _localToday();
  int mode = 1;
  late bool sales = widget.initialSales;
  bool history = false;
  final Map<String, Future<Json>> _details = {};
  (String, Json)? filter;
  late Future<Json> future;
  Timer? _clock;

  DateTimeRange get window {
    final start = switch (mode) {
      0 => anchor,
      1 => anchor.subtract(Duration(days: anchor.weekday - 1)),
      _ => DateTime.utc(anchor.year, anchor.month),
    };
    final end = switch (mode) {
      0 => start.add(const Duration(days: 1)),
      1 => start.add(const Duration(days: 7)),
      _ => DateTime.utc(start.year, start.month + 1),
    };
    return DateTimeRange(start: start, end: end);
  }

  @override
  void initState() {
    super.initState();
    if (widget.roomId != null) {
      filter = ('roomId', {'id': widget.roomId, 'title': widget.roomTitle});
    }
    if (widget.resourceId != null) {
      filter = (
        'resourceId',
        {'id': widget.resourceId, 'title': widget.resourceTitle},
      );
      sales = true;
    }
    load();
    _clock = Timer.periodic(const Duration(seconds: 15), (_) {
      if (mounted && sales) setState(() {});
    });
    watchChanges(widget.api, {'availability', 'bookings'}, () async {
      setState(load);
      await future;
    });
  }

  void load() {
    _details.clear();
    final range = window;
    future = widget.api.request(
      'GET',
      '$_workspace/agenda',
      query: {
        ..._boundaries(range.start, range.end),
        if (sales) 'includeBookability': 'true',
        if (filter case final current?) current.$1: current.$2['id'],
      },
    );
  }

  @override
  void dispose() {
    _clock?.cancel();
    super.dispose();
  }

  void shift(int steps) => setState(() {
    anchor = mode == 2
        ? DateTime.utc(anchor.year, anchor.month + steps)
        : anchor.add(Duration(days: steps * (mode == 1 ? 7 : 1)));
    load();
  });

  Future<void> chooseDate() async {
    final value = await showDatePicker(
      context: context,
      initialDate: anchor,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099),
      helpText: 'Chọn ngày xem lịch',
    );
    if (mounted && value != null) {
      setState(() {
        anchor = DateTime.utc(value.year, value.month, value.day);
        load();
      });
    }
  }

  Future<void> chooseFilter({String? target}) async {
    final type =
        target ??
        await showModalBottomSheet<String>(
          context: context,
          showDragHandle: true,
          builder: (context) => SafeArea(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (final (id, icon, label) in const [
                  ('roomId', Icons.bed_outlined, 'Phòng lưu trú'),
                  ('serviceId', Icons.explore_outlined, 'Dịch vụ'),
                  (
                    'resourceId',
                    Icons.inventory_2_outlined,
                    'Đồ dùng và phương tiện',
                  ),
                ])
                  ListTile(
                    leading: Icon(icon),
                    title: Text(label),
                    onTap: () => Navigator.pop(context, id),
                  ),
              ],
            ),
          ),
        );
    if (type == null || !mounted) return;
    final source = switch (type) {
      'roomId' => const ReferenceSource('/households/me/rooms', root: 'room'),
      'serviceId' => const ReferenceSource(
        '/households/me/services',
        root: 'service',
      ),
      _ => const ReferenceSource('$calendarRoot/resources', root: ''),
    };
    final value = await Navigator.of(context).push<Json>(
      MaterialPageRoute(
        builder: (_) => ReferencePicker(
          api: widget.api,
          title: 'Chọn mục xem lịch',
          source: source,
        ),
      ),
    );
    if (mounted && value != null) {
      setState(() {
        filter = (type, value);
        load();
      });
    }
  }

  Future<void> openEvent(Json event) async {
    final booking = event['bookingId'];
    final page = switch (event['kind']) {
      'SLOT' => CalendarSlotPage(api: widget.api, id: '${event['id']}'),
      'BLOCK' => CalendarPage(
        api: widget.api,
        initialTab: 2,
        onlyTab: true,
        initialCalendarDay: DateTime.parse(event['startsAt'] as String)
            .add(_vietnamOffset),
        initialEntry: event['id']?.toString(),
      ),
      _ when booking != null => BookingDetailPage(
        api: widget.api,
        id: '$booking',
        host: true,
      ),
      _ => null,
    };
    if (page == null) return;
    await _open(context, page);
    if (mounted) setState(load);
  }

  Future<void> agendaOptions() async {
    final action = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (context) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const ListTile(title: Text('Tùy chọn lịch', style: hostStrong)),
              for (final (i, title, icon) in const [
                (0, 'Ngày', Icons.today_outlined),
                (1, 'Tuần', Icons.view_week_outlined),
                (2, 'Tháng', Icons.calendar_month_outlined),
              ])
                ListTile(
                  leading: Icon(icon),
                  title: Text(title),
                  trailing: mode == i
                      ? const Icon(Icons.check, color: hostGreen)
                      : null,
                  onTap: () => Navigator.pop(context, '$i'),
                ),
              ListTile(
                leading: const Icon(Icons.bed_outlined),
                title: const Text('Lịch phòng'),
                onTap: () => Navigator.pop(context, 'ROOMS'),
              ),
              ListTile(
                leading: const Icon(Icons.filter_alt_outlined),
                title: const Text('Lọc theo phòng, dịch vụ hoặc đồ dùng'),
                onTap: () => Navigator.pop(context, 'FILTER'),
              ),
              if (filter != null)
                ListTile(
                  leading: const Icon(Icons.filter_alt_off_outlined),
                  title: const Text('Bỏ lọc'),
                  onTap: () => Navigator.pop(context, 'CLEAR'),
                ),
              ListTile(
                leading: const Icon(Icons.history),
                title: Text(history ? 'Ẩn lịch đã qua' : 'Hiện cả lịch đã qua'),
                onTap: () => Navigator.pop(context, 'HISTORY'),
              ),
              ListTile(
                leading: const Icon(Icons.refresh),
                title: const Text('Tải lại lịch'),
                onTap: () => Navigator.pop(context, 'RELOAD'),
              ),
              ListTile(
                leading: const Icon(Icons.event_available_outlined),
                title: const Text('Các buổi phục vụ'),
                onTap: () => Navigator.pop(context, 'SLOTS'),
              ),
              ListTile(
                leading: const Icon(Icons.event_busy_outlined),
                title: const Text('Xem ngày nghỉ'),
                onTap: () => Navigator.pop(context, 'BLOCKS'),
              ),
            ],
          ),
        ),
      ),
    );
    if (!mounted || action == null) return;
    switch (action) {
      case 'FILTER':
        await chooseFilter();
      case 'ROOMS':
        await chooseFilter(target: 'roomId');
      case 'SLOTS':
        await goToCalendar(0);
      case 'BLOCKS':
        await goToCalendar(2);
      case 'HISTORY':
        setState(() => history = !history);
      default:
        setState(() {
          if (action == 'CLEAR') filter = null;
          mode = int.tryParse(action) ?? mode;
          load();
        });
    }
  }

  bool isSalesEvent(Json event) =>
      const {'SLOT', 'BLOCK'}.contains(event['kind']);

  bool visibleEvent(Json event) {
    if (isSalesEvent(event) != sales) return false;
    if (sales && event['visibility'] == 'PRIVATE' && filter?.$1 != 'serviceId')
      return false;
    if (history) return true;
    if (const {
      'CANCELLED',
      'COMPLETED',
      'NO_SHOW',
      'INTERRUPTED',
    }.contains(event['status'])) {
      return false;
    }
    if (event['kind'] == 'BLOCK' && event['endsAt'] == null) return true;
    final end = DateTime.tryParse("${event['endsAt'] ?? event['startsAt']}");
    return end == null ||
        end.isAfter(DateTime.now()) ||
        (!sales &&
            event['status'] == 'CONFIRMED' &&
            event['kind'] != 'CHECK_IN');
  }

  bool touchesDay(Json event, DateTime day) {
    final start = DateTime.tryParse("${event['startsAt']}")
        ?.toUtc()
        .add(_vietnamOffset);
    if (start == null || !start.isBefore(day.add(const Duration(days: 1)))) {
      return false;
    }
    if (!start.isBefore(day)) return true;
    if (event['kind'] == 'BLOCK' && event['endsAt'] == null) return true;
    return DateTime.tryParse("${event['endsAt']}")
            ?.toUtc()
            .add(_vietnamOffset)
            .isAfter(day) ==
        true;
  }

  Widget weekStrip(DateTime start, List<Json> events) => Card(
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
      child: Row(
        children: [
          for (var i = 0; i < 7; i++)
            Expanded(child: dayTile(start.add(Duration(days: i)), events)),
        ],
      ),
    ),
  );

  Widget dayTile(DateTime day, List<Json> events) {
    const weekday = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    final selected = day == anchor;
    final today = day == _localToday();
    final hasEvents = events.any((e) => touchesDay(e, day));
    final textColor = selected ? Colors.white : hostInk;
    return Semantics(
      button: true,
      selected: selected,
      label:
          'Ngày ${day.day} tháng ${day.month}${today ? ', hôm nay' : ''}${hasEvents ? ', có lịch' : ''}',
      excludeSemantics: true,
      child: Material(
        color: selected
            ? hostGreen
            : today
            ? hostTint
            : Colors.transparent,
        borderRadius: BorderRadius.circular(13),
        child: InkWell(
          borderRadius: BorderRadius.circular(13),
          onTap: () => setState(() => anchor = day),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                FittedBox(
                  child: Text(
                    weekday[day.weekday - 1],
                    style: hostNote.copyWith(fontSize: 11, color: textColor),
                  ),
                ),
                const SizedBox(height: 4),
                FittedBox(
                  child: Text(
                    '${day.day}',
                    style: hostStrong.copyWith(fontSize: 14, color: textColor),
                  ),
                ),
                const SizedBox(height: 4),
                Icon(
                  Icons.circle,
                  size: 5,
                  color: hasEvents
                      ? (selected ? Colors.white : hostAmber)
                      : Colors.transparent,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (filter case ('roomId', final room)) {
      return _RoomMonth(
        key: ValueKey(room['id']),
        api: widget.api,
        room: room,
        change: () => chooseFilter(target: 'roomId'),
        options: agendaOptions,
        close: widget.roomId == null
            ? () => setState(() {
                filter = null;
                load();
              })
            : null,
      );
    }
    final range = window;
    final compact =
        MediaQuery.sizeOf(context).width < 350 ||
        MediaQuery.textScalerOf(context).scale(16) > 18;
    final title = mode == 0
        ? 'Ngày ${anchor.day}/${anchor.month}'
        : compact
        ? '${anchor.month}/${anchor.year}'
        : 'Tháng ${anchor.month}, ${anchor.year}';
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 2, 10, 0),
          child: Row(
            children: [
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: chooseDate,
                    icon: const Icon(Icons.expand_more, size: 18),
                    iconAlignment: IconAlignment.end,
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                    ),
                    label: Text(title, style: hostStrong),
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Khoảng trước',
                onPressed: () => shift(-1),
                icon: const Icon(Icons.chevron_left),
              ),
              IconButton(
                tooltip: 'Khoảng sau',
                onPressed: () => shift(1),
                icon: const Icon(Icons.chevron_right),
              ),
              IconButton(
                tooltip: 'Tùy chọn lịch',
                onPressed: agendaOptions,
                icon: const Icon(Icons.tune, color: hostGreen),
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<Json>(
            future: future,
            builder: (context, snapshot) {
              final data = snapshot.connectionState == ConnectionState.done
                  ? snapshot.data
                  : null;
              final events = records(data?['events'])
                  .where(visibleEvent)
                  .toList();
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 2, 16, 12),
                children: [
                  if (mode == 1) weekStrip(range.start, events),
                  const SizedBox(height: 6),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      spacing: 8,
                      children: [
                        for (final (value, label) in const [
                          (false, 'Lịch đón khách'),
                          (true, 'Lịch mở bán'),
                        ])
                          ChoiceChip(
                            label: Text(label),
                            selected: sales == value,
                            showCheckmark: false,
                            selectedColor: hostTint,
                            labelStyle: TextStyle(
                              color: sales == value ? hostGreen : hostGray,
                              fontWeight: sales == value
                                  ? FontWeight.w600
                                  : FontWeight.w400,
                            ),
                            side: BorderSide.none,
                            onSelected: (_) => setState(() {
                              sales = value;
                              load();
                            }),
                          ),
                      ],
                    ),
                  ),
                  if (filter case final selected?)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: InputChip(
                        label: Text('${selected.$2['title'] ?? 'Đang lọc'}'),
                        onDeleted: () => setState(() {
                          filter = null;
                          load();
                        }),
                      ),
                    ),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          mode == 2
                              ? 'Lịch trong tháng'
                              : anchor == _localToday()
                              ? 'Hôm nay'
                              : '${anchor.day}/${anchor.month}',
                          style: hostStrong,
                        ),
                      ),
                      if (anchor != _localToday())
                        TextButton(
                          onPressed: () => setState(() {
                            anchor = _localToday();
                            history = false;
                            load();
                          }),
                          child: const Text('Về hôm nay'),
                        ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  if (snapshot.hasError)
                    ErrorPanel(snapshot.error!, retry: () => setState(load))
                  else if (data == null)
                    const LinearProgressIndicator()
                  else
                    ..._agenda(data, range, events),
                ],
              );
            },
          ),
        ),
        if (MediaQuery.viewInsetsOf(context).bottom == 0)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
            child: Flex(
              direction: compact ? Axis.vertical : Axis.horizontal,
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: compact
                  ? CrossAxisAlignment.stretch
                  : CrossAxisAlignment.center,
              children: [
                if (filter?.$1 != 'roomId') ...[
                  Expanded(
                    flex: compact ? 0 : 1,
                    child: FilledButton.icon(
                      onPressed: () => goToCalendar(0, create: true),
                      icon: const Icon(Icons.calendar_month_outlined, size: 18),
                      label: const Text('Mở lịch', textAlign: TextAlign.center),
                    ),
                  ),
                  const SizedBox(width: 8, height: 8),
                ],
                Expanded(
                  flex: compact ? 0 : 1,
                  child: OutlinedButton.icon(
                    onPressed: () => goToCalendar(2, create: true),
                    icon: const Icon(Icons.event_busy_outlined, size: 18),
                    label: const Text(
                      'Báo ngày nghỉ',
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }

  Future<void> goToCalendar(int tab, {bool create = false}) async {
    if (create && (tab == 0 || tab == 2)) {
      await _open(
        context,
        HostCalendarItemsPage(
          api: widget.api,
          day: anchor,
          breakMode: tab == 2,
        ),
      );
      if (mounted) setState(load);
      return;
    }
    final current = filter;
    final service = tab == 0 && current?.$1 == 'serviceId' ? current?.$2 : null;
    final serviceData = object(service?['serviceData']);
    final root = object(serviceData['service']);
    await _open(
      context,
      CalendarPage(
        api: widget.api,
        initialTab: tab,
        onlyTab: true,
        initialCalendarDay: anchor,
        startCreatingSlot: create,
        serviceId: service?['id']?.toString(),
        serviceTitle: service?['title']?.toString(),
        initialPlaceId: root['defaultPlaceId']?.toString(),
        preferDraft: service != null && serviceData['publishedProfile'] == null,
        defaultDurationMinutes: root['defaultDurationMinutes'] as int? ?? 120,
        blockTarget: tab == 2 && ['roomId', 'resourceId'].contains(current?.$1)
            ? current
            : null,
      ),
    );
    if (mounted) setState(load);
  }

  List<Widget> _agenda(Json data, DateTimeRange range, List<Json> events) {
    final groups = <String, List<Json>>{};
    final first = calendarDay(range.start);
    for (final event in events) {
      if (mode != 2 && !touchesDay(event, anchor)) continue;
      final local = calendarDay(
        DateTime.parse(event['startsAt']).toUtc().add(const Duration(hours: 7)),
      );
      (groups[local.compareTo(first) < 0 ? first : local] ??= []).add(event);
    }
    final eventIds = groups.values
        .expand((rows) => rows)
        .map((row) => row['id'])
        .toSet();
    final warnings = records(data['warnings'])
        .where((row) => mode == 2 || eventIds.contains(row['id']))
        .toList();
    final resources = records(data['resourceUsage']);
    return [
      if (data['truncated'] == true)
        const Notice(
          'Khoảng được chọn có nhiều lịch. Chuyển sang tuần hoặc ngày để xem đủ.',
        ),
      if (sales && warnings.isNotEmpty)
        Notice(
          warnings
              .take(4)
              .map(
                (row) => '${row['title'] ?? 'Lịch phục vụ'}: ${row['message']}',
              )
              .join('\n'),
        ),
      if (sales && resources.isNotEmpty)
        Card(
          child: ExpansionTile(
            leading: const Icon(Icons.inventory_2_outlined),
            title: const Text('Đồ dùng và phương tiện'),
            subtitle: const Text('Mức sử dụng cao nhất trong khoảng đang xem'),
            children: [
              for (final item in resources)
                ListTile(
                  title: Text('${item['name']}'),
                  subtitle: Text(
                    'Dùng nhiều nhất ${item['used']} / ${item['total']} · Còn ít nhất ${((item['total'] as num) - (item['used'] as num)).clamp(0, item['total'])}',
                  ),
                ),
            ],
          ),
        ),
      if (groups.isEmpty)
        EmptyPanel(
          sales
              ? 'Chưa có buổi hoặc ngày nghỉ trong khoảng đang xem.'
              : mode == 2
              ? 'Chưa có khách trong tháng này.'
              : 'Chưa có khách đến trong ngày này.',
        ),
      for (final group in groups.entries) ...[
        if (mode == 2)
          Padding(
            padding: const EdgeInsets.fromLTRB(2, 12, 0, 5),
            child: Text(
              hostDate('${group.key}T00:00:00+07:00', time: false),
              style: const TextStyle(color: _ink, fontWeight: FontWeight.w600),
            ),
          ),
        if (group.value.every(
          (e) => e['place'] != null && e['place'] == group.value.first['place'],
        ))
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Text('${group.value.first['place']}', style: hostStrong),
          ),
        for (final event in group.value)
          _event(
            event,
            showPlace: !group.value.every(
              (e) => e['place'] == group.value.first['place'],
            ),
          ),
      ],
    ];
  }

  Widget _eventNote(Json event) {
    final id = event['bookingId'].toString();
    return FutureBuilder<Json>(
      future: _details.putIfAbsent(
        id,
        () => widget.api.request('GET', '$hostBookingPath/$id'),
      ),
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return const Text('Mở đơn để xem lời dặn', style: hostNote);
        }
        if (!snapshot.hasData) return const SizedBox.shrink();
        final data = snapshot.data!;
        final item = records(data['items'])
            .where((row) => row['id'] == event['id'])
            .firstOrNull;
        final diet = object(object(item?['snapshot'])['meal'])['dietaryNotes'];
        final note = hostCustomerNote(
          object(data['booking']),
          object(data['terms'])['customerRequest'],
        );
        final hasDiet = diet is String && diet.trim().isNotEmpty;
        final important = RegExp(
          r'dị ứng|an toàn|không ăn|không dùng|nguy hiểm',
          caseSensitive: false,
        ).hasMatch(note);
        if (!hasDiet && note.isEmpty) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 8),
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: hostWarningTint,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (hasDiet)
                    Text(
                      'Món cần tránh: $diet',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: hostNote.copyWith(color: hostRed),
                    ),
                  if (note.isNotEmpty)
                    Text(
                      important ? 'Lưu ý: $note' : 'Lời dặn: $note',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: hostNote.copyWith(
                        color: important ? hostRed : hostAmber,
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _event(Json event, {required bool showPlace}) {
    final kind = event['kind'];
    final visibility = event['visibility'];
    final hasOrder = event['bookingId'] != null;
    final (type, color) = switch (kind) {
      'CHECK_IN' => ('Nhận phòng', const Color(0xFF316687)),
      'CHECK_OUT' => ('Trả phòng', const Color(0xFF316687)),
      'STAY' => ('Đang lưu trú', const Color(0xFF316687)),
      'BLOCK' => ('Tạm ngừng nhận khách', hostAmber),
      _ => (
        hostScheduleLabel(visibility) ?? 'Dịch vụ',
        hostScheduleTone(visibility),
      ),
    };
    final source = hostOrderSource(event);
    final start = calendarTime(event['startsAt']).split(' ').last;
    final end = event['endsAt'] == null
        ? null
        : calendarTime(event['endsAt']).split(' ').last;
    final status = switch (kind) {
      'SLOT' => calendarSlotState(event),
      'BLOCK' => 'Xem phạm vi ngày nghỉ',
      _ => bookingStates[event['status']] ?? 'Xem trạng thái',
    };
    final details = [
      if (event['contact'] != null)
        '${event['contact']} · ${event['participants']} khách',
      if (event['capacity'] != null) 'Tối đa ${event['capacity']} khách',
      if (event['remaining'] is int && status == 'Đang nhận đặt chỗ')
        event['remaining'] == 0
            ? 'Đã hết chỗ'
            : 'Còn ${event['remaining']} chỗ',
      for (final a in records(event['allocated']))
        '${a['name']} · ${a['quantity']} món',
      if (showPlace && event['place'] != null) '${event['place']}',
      if (event['reason'] != null) '${event['reason']}',
      if (hasOrder &&
          event['status'] == 'CONFIRMED' &&
          DateTime.tryParse('${event['endsAt']}')?.isBefore(DateTime.now()) ==
              true)
        'Đã qua giờ · Kiểm tra lại đơn',
    ];
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => openEvent(event),
        child: Container(
          decoration: BoxDecoration(
            border: Border(left: BorderSide(color: color, width: 3)),
          ),
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(type, style: hostNote.copyWith(color: color)),
                  ),
                  if (source != null)
                    Flexible(
                      child: Align(
                        alignment: Alignment.centerRight,
                        child: Text(
                          source,
                          textAlign: TextAlign.end,
                          style: hostNote,
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                mode == 2 || kind == 'BLOCK'
                    ? hostRange(event)
                    : (end == null ? start : '$start – $end'),
                style: Theme.of(context).textTheme.titleMedium
                    ?.copyWith(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 6),
              Text(event['title']?.toString() ?? type),
              if (details.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(details.join('\n'), style: hostNote),
              ],
              if (hasOrder) _eventNote(event),
              if (kind == 'SLOT' && event['status'] == 'OPEN')
                ExpansionTile(
                  tilePadding: EdgeInsets.zero,
                  childrenPadding: EdgeInsets.zero,
                  title: const Text('Kiểm tra chỗ', style: hostNote),
                  children: [
                    SlotCapacity(
                      key: ObjectKey(event),
                      api: widget.api,
                      id: '${event['id']}',
                    ),
                  ],
                ),
              const Divider(height: 20),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      status,
                      style: hostNote.copyWith(color: hostGreen),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    hasOrder ? 'Xem đơn' : 'Chi tiết',
                    style: hostNote.copyWith(color: hostGreen),
                  ),
                  const Icon(Icons.chevron_right, size: 18, color: hostGreen),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class HostTodayPanel extends StatefulWidget {
  const HostTodayPanel({
    super.key,
    required this.api,
    required this.onCalendar,
    required this.onBusiness,
  });
  final TourismApi api;
  final VoidCallback onCalendar, onBusiness;
  @override
  State<HostTodayPanel> createState() => _HostTodayPanelState();
}

class _HostTodayPanelState extends State<HostTodayPanel>
    with RefreshOnChanges<HostTodayPanel> {
  late Future<Json> agenda, report;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(
      widget.api,
      {'bookings', 'availability', 'householdWorkspace'},
      () async {
        setState(load);
        await Future.wait([agenda, report]);
      },
    );
  }

  void load() {
    final today = _localToday();
    final query = _boundaries(today, today.add(const Duration(days: 1)));
    agenda = widget.api.request('GET', '$_workspace/agenda', query: query);
    report = widget.api.request(
      'GET',
      '$_workspace/report',
      query: {...query, 'mode': 'DIRECT'},
    );
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const Padding(
        padding: EdgeInsets.fromLTRB(0, 24, 0, 12),
        child: Text('Lịch và báo cáo hôm nay', style: hostStrong),
      ),
      FutureBuilder<Json>(
        future: agenda,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return ErrorPanel(snapshot.error!, retry: () => setState(load));
          }
          if (!snapshot.hasData) return const LinearProgressIndicator();
          final rows = records(snapshot.data!['events']);
          final now = DateTime.now().toUtc();
          final checkIns = rows
              .where(
                (e) => e['kind'] == 'CHECK_IN' && e['status'] == 'CONFIRMED',
              )
              .length;
          final checkOuts = rows
              .where(
                (e) => e['kind'] == 'CHECK_OUT' && e['status'] == 'CONFIRMED',
              )
              .length;
          final active = rows
              .where(
                (e) =>
                    ['ACTIVITY', 'STAY'].contains(e['kind']) &&
                    e['status'] == 'CONFIRMED' &&
                    DateTime.tryParse('${e['startsAt']}')?.isAfter(now) ==
                        false &&
                    DateTime.tryParse('${e['endsAt']}')?.isAfter(now) == true,
              )
              .length;
          final warnings = records(snapshot.data!['warnings']);
          return Card(
            child: ListTile(
              leading: const Icon(Icons.calendar_month_outlined, color: _green),
              title: const Text('Lịch phục vụ'),
              subtitle: Text(
                '$checkIns nhận phòng · $checkOuts trả phòng\n$active lượt đang phục vụ${warnings.isEmpty ? '' : ' · ${warnings.length} cảnh báo lịch'}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: widget.onCalendar,
            ),
          );
        },
      ),
      const SizedBox(height: 8),
      FutureBuilder<Json>(
        future: report,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return ErrorPanel(snapshot.error!, retry: () => setState(load));
          }
          if (!snapshot.hasData) return const LinearProgressIndicator();
          final data = snapshot.data!;
          return Card(
            child: ListTile(
              leading: const Icon(Icons.payments_outlined, color: _green),
              title: const Text('Sổ tiền và báo cáo'),
              subtitle: Text(
                  'Thu trực tiếp ${money(_moneyValue(data, 'receivedVnd'))}\nĐã hoàn ${money(_moneyValue(data, 'refundedVnd'))}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: widget.onBusiness,
            ),
          );
        },
      ),
    ],
  );
}

int _amount(Json data, String key) => (data[key] as num?)?.toInt() ?? 0;

class HostBusinessPage extends StatefulWidget {
  const HostBusinessPage({super.key, required this.api, this.initialDates});
  final TourismApi api;
  final DateTimeRange? initialDates;

  @override
  State<HostBusinessPage> createState() => _HostBusinessPageState();
}

class _HostBusinessPageState extends State<HostBusinessPage>
    with RefreshOnChanges<HostBusinessPage> {
  late DateTimeRange dates = widget.initialDates ??
      DateTimeRange(start: _localToday().subtract(const Duration(days: 6)), end: _localToday());
  late Future<List<Json>> data;

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings', 'householdWorkspace'}, refresh);
  }

  void load() {
    data = Future.wait([
      widget.api.request('GET', '$_workspace/report', query: {
        ..._boundaries(dates.start, dates.end.add(const Duration(days: 1))),
        'mode': 'COMBINED',
      }),
      widget.api.request('GET', '$_workspace/receivables', query: {'pageSize': 1}),
    ]);
  }

  Future<void> refresh() async {
    if (!mounted) return;
    setState(load);
    try { await data; } catch (_) { /* ErrorPanel displays the error. */ }
  }

  Future<void> chooseDates() async {
    final chosen = await showDateRangePicker(context: context, initialDateRange: dates,
      firstDate: DateTime(2000), lastDate: _localToday(), helpText: 'Chọn kỳ báo cáo');
    if (!mounted || chosen == null) return;
    if (chosen.duration.inDays >= 93) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Chọn tối đa 93 ngày.')));
      return;
    }
    setState(() {
      dates = DateTimeRange(start: DateTime.utc(chosen.start.year, chosen.start.month, chosen.start.day),
        end: DateTime.utc(chosen.end.year, chosen.end.month, chosen.end.day));
      load();
    });
  }

  Widget metric(String label, int value) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Wrap(spacing: 12, runSpacing: 4, children: [
      Text(label), Text(money(value), style: hostStrong),
    ]),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Báo cáo doanh thu'),
      actions: [IconButton(tooltip: 'Chọn khoảng ngày', onPressed: chooseDates, icon: const Icon(Icons.calendar_today_outlined))]),
    body: FutureBuilder<List<Json>>(
      future: data,
      builder: (context, snapshot) {
        if (snapshot.hasError) return ErrorPanel(snapshot.error!, retry: refresh);
        if (!snapshot.hasData) return const Center(child: CircularProgressIndicator());
        final [report, outstanding] = snapshot.data!;
        final direct = object(report['direct']);
        final platform = object(report['platform']);
        return RefreshIndicator(onRefresh: refresh, child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          children: [
            Text('${calendarDay(dates.start).split('-').reversed.join('/')} – ${calendarDay(dates.end).split('-').reversed.join('/')}', style: hostNote),
            const SizedBox(height: 12),
            const Text('Giá trị dịch vụ trong kỳ', style: hostHeading),
            metric('Giá trị đơn đã đặt', _moneyValue(report, 'bookingValueVnd')),
            metric('Giá trị dịch vụ đã hoàn thành', _moneyValue(report, 'completedValueVnd')),
            const Divider(height: 28),
            const Text('Dòng tiền trong kỳ', style: hostHeading),
            metric('Khách trả tiền mặt', _moneyValue(direct, 'cashReceivedVnd')),
            metric('Khách chuyển thẳng cho hộ', _moneyValue(direct, 'transferReceivedVnd')),
            metric('Khách thanh toán qua Nếp', _moneyValue(platform, 'customerPaidVnd')),
            metric('Nếp chuyển về hộ', _moneyValue(platform, 'payoutReceivedVnd')),
            metric('Hộ đã hoàn khách', _moneyValue(direct, 'refundedVnd')),
            metric('Nếp đã hoàn khách', _moneyValue(platform, 'customerRefundedVnd')),
            metric('Phí giao dịch', _moneyValue(platform, 'feeVnd')),
            if (platform['source'] == 'DEMO') const Text('Tiền qua Nếp trong môi trường mô phỏng.', style: hostNote),
            const Divider(height: 28),
            const Text('Các khoản còn chờ hiện tại', style: hostHeading),
            metric('Khách còn phải trả', _moneyValue(outstanding, 'balanceDueVnd')),
            metric('Đủ điều kiện chuyển từ Nếp', _moneyValue(platform, 'payoutDueVnd')),
          ],
        ));
      },
    ),
  );
}


class _RoomMonth extends StatefulWidget {
  const _RoomMonth({
    super.key,
    required this.api,
    required this.room,
    required this.change,
    required this.options,
    this.close,
  });
  final TourismApi api;
  final Json room;
  final VoidCallback change, options;
  final VoidCallback? close;
  @override
  State<_RoomMonth> createState() => _RoomMonthState();
}

class _RoomMonthState extends State<_RoomMonth>
    with RefreshOnChanges<_RoomMonth> {
  late DateTime first = DateTime.utc(_localToday().year, _localToday().month);
  String get month => calendarDay(first).substring(0, 7);
  String get path => "$calendarRoot/rooms/${widget.room['id']}/nights";
  late Future<Json> future;
  final picked = <String>{};
  bool busy = false, range = false;
  String? start;
  Object? issue;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'availability', 'bookings'}, () async {
      setState(load);
      await future;
    }, ready: () => !busy && picked.isEmpty);
  }

  void load() {
    picked.clear();
    start = null;
    future = widget.api.request('GET', path, query: {'month': month});
  }

  void shift(int n) => setState(() {
    issue = null;
    first = DateTime.utc(first.year, first.month + n);
    load();
  });
  Future<void> save(bool open) async {
    if (busy || picked.isEmpty) return;
    setState(() {
      busy = true;
      issue = null;
    });
    try {
      final data = await widget.api.request(
        'PUT',
        path,
        body: {'month': month, 'days': picked.toList()..sort(), 'open': open},
      );
      if (mounted)
        setState(() {
          future = Future.value(data);
          picked.clear();
          start = null;
        });
    } catch (e) {
      if (mounted)
        setState(() {
          issue = e;
          load();
        });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  static const labels = {
    'OPEN': 'Mở',
    'CLOSED': 'Đóng',
    'PAST': 'Qua',
    'BOOKED': 'Đặt',
    'HELD': 'Giữ',
    'BLOCKED': 'Nghỉ',
    'UNLISTED': 'Tắt',
  };
  void choose(Json n, List<Json> nights) {
    String day = n['day'];
    if (!['OPEN', 'CLOSED'].contains(n['status'])) {
      if (n['bookingId'] != null) {
        _open(
          context,
          BookingDetailPage(api: widget.api, id: n['bookingId'], host: true),
        ).then((_) {
          if (mounted) setState(load);
        });
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(switch (n['status']) {
              'BLOCKED' => 'Gỡ ngày nghỉ ở Tùy chọn lịch → Xem ngày nghỉ.',
              'UNLISTED' =>
                'Kiểm tra trạng thái công khai và cung cấp của phòng.',
              _ => 'Đã qua giờ nhận phòng.',
            }),
          ),
        );
      }
      return;
    }
    setState(() {
      if (!range) {
        if (!picked.add(day)) picked.remove(day);
        return;
      }
      if (start == null) {
        start = day;
        picked
          ..clear()
          ..add(day);
        return;
      }
      final bounds = [start!, day]..sort();
      final span = nights.where(
        (r) =>
            bounds.first.compareTo(r['day']) <= 0 &&
            bounds.last.compareTo(r['day']) >= 0,
      );
      if (span.any((r) => !['OPEN', 'CLOSED'].contains(r['status']))) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Khoảng này có đêm không thể thay đổi. Hãy chọn lại.',
            ),
          ),
        );
        picked.clear();
      } else {
        picked.addAll(span.map((r) => r['day'] as String));
      }
      start = null;
    });
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, s) {
      if (s.hasError) return ErrorPanel(s.error!, retry: () => setState(load));
      if (s.connectionState != ConnectionState.done)
        return const Center(child: CircularProgressIndicator());
      final data = s.data!, nights = records(data['nights']);
      final booked = nights
          .where((n) => n['bookingId'] != null)
          .map((n) => n['bookingId'].toString())
          .toSet();
      return AbsorbPointer(
        absorbing: busy,
        child: ListView(
          padding: const EdgeInsets.all(12),
          children: [
            Row(
              children: [
                Expanded(child: Text(titleOf(widget.room), style: hostHeading)),
                TextButton(
                  onPressed: widget.change,
                  child: const Text('Đổi phòng'),
                ),
                IconButton(
                  onPressed: widget.options,
                  icon: const Icon(Icons.tune),
                ),
                if (widget.close != null)
                  IconButton(
                    onPressed: widget.close,
                    icon: const Icon(Icons.close),
                  ),
              ],
            ),
            Text(
              "${money(data['nightlyPriceVnd'])} / đêm · ${data['maxGuests']} khách",
              style: hostNote,
            ),
            Row(
              children: [
                IconButton(
                  onPressed: () => shift(-1),
                  icon: const Icon(Icons.chevron_left),
                ),
                Expanded(
                  child: Text(
                    'Tháng ${first.month}/${first.year}',
                    style: hostStrong,
                    textAlign: TextAlign.center,
                  ),
                ),
                IconButton(
                  onPressed: () => shift(1),
                  icon: const Icon(Icons.chevron_right),
                ),
              ],
            ),
            Wrap(
              spacing: 8,
              children: [
                for (final r in [false, true])
                  ChoiceChip(
                    label: Text(r ? 'Khoảng ngày' : 'Từng đêm'),
                    selected: range == r,
                    onSelected: (_) => setState(() {
                      range = r;
                      picked.clear();
                      start = null;
                    }),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                for (final name in ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'])
                  Expanded(
                    child: Center(child: Text(name, style: hostNote)),
                  ),
              ],
            ),
            GridView.count(
              crossAxisCount: 7,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 4,
              crossAxisSpacing: 3,
              childAspectRatio: 0.72,
              children: [
                for (int i = 1; i < first.weekday; i++) const SizedBox(),
                for (final n in nights)
                  Material(
                    color: picked.contains(n['day'])
                        ? hostGreen
                        : switch (n['status']) {
                            'OPEN' => hostTint,
                            'BOOKED' || 'HELD' => const Color(0xffffefd5),
                            _ => const Color(0xffeeeeee),
                          },
                    borderRadius: BorderRadius.circular(8),
                    child: InkWell(
                      onTap: () => choose(n, nights),
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: DefaultTextStyle(
                          style: TextStyle(
                            color: picked.contains(n['day'])
                                ? Colors.white
                                : hostInk,
                            fontSize: 15,
                          ),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(n['day'].substring(8)),
                              Text(
                                labels[n['status']]!,
                                style: const TextStyle(fontSize: 11),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              start != null
                  ? 'Chọn đêm cuối, tính cả hai đầu.'
                  : 'Đã chọn ${picked.length} đêm · Không tính ngày trả phòng.',
              style: hostNote,
            ),
            if (issue != null) ErrorPanel(issue!),
            if (busy) const LinearProgressIndicator(),
            if (picked.isNotEmpty)
              Wrap(
                spacing: 8,
                children: [
                  FilledButton(
                    onPressed: () => save(true),
                    child: const Text('Mở bán'),
                  ),
                  OutlinedButton(
                    onPressed: () => save(false),
                    child: const Text('Đóng lịch'),
                  ),
                ],
              ),
            for (final id in booked)
              ListTile(
                title: Text("DC-${id.padLeft(6, '0')}"),
                subtitle: Text(
                  nights
                      .where((n) => n['bookingId'] == id)
                      .map((n) => n['day'].substring(8))
                      .join(', '),
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => choose(
                  nights.firstWhere((n) => n['bookingId'] == id),
                  nights,
                ),
              ),
          ],
        ),
      );
    },
  );
}
