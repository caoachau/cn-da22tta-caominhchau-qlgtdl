import 'package:flutter/material.dart';

import '../data.dart' show money;
import 'api.dart';
import 'bookings.dart' show BookingDetailPage, bookingKey, bookingStates;
import 'calendar.dart';
import 'common.dart';
import 'realtime.dart';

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
  const HostAgendaPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<HostAgendaPage> createState() => _HostAgendaPageState();
}

class _HostAgendaPageState extends State<HostAgendaPage>
    with RefreshOnChanges<HostAgendaPage> {
  DateTime anchor = _localToday();
  int mode = 1;
  (String, Json)? filter;
  late Future<Json> future;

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
    load();
    watchChanges(widget.api, {'availability', 'bookings'}, () async {
      setState(load);
      await future;
    });
  }

  void load() {
    final range = window;
    future = widget.api.request(
      'GET',
      '$_workspace/agenda',
      query: {
        ..._boundaries(range.start, range.end),
        if (filter case final current?) current.$1: current.$2['id'],
      },
    );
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

  Future<void> chooseFilter() async {
    final type = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final (id, icon, label) in const [
              ('roomId', Icons.bed_outlined, 'Phòng lưu trú'),
              ('serviceId', Icons.explore_outlined, 'Dịch vụ'),
              ('resourceId', Icons.inventory_2_outlined, 'Tài nguyên'),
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

  @override
  Widget build(BuildContext context) {
    final range = window;
    final title = switch (mode) {
      0 => MaterialLocalizations.of(context).formatCompactDate(anchor),
      2 => 'Tháng ${anchor.month}/${anchor.year}',
      _ =>
        '${range.start.day}/${range.start.month} đến ${range.end.subtract(const Duration(days: 1)).day}/${range.end.subtract(const Duration(days: 1)).month}',
    };
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: SizedBox(
            width: double.infinity,
            child: SegmentedButton<int>(
              segments: const [
                ButtonSegment(value: 0, label: Text('Ngày')),
                ButtonSegment(value: 1, label: Text('Tuần')),
                ButtonSegment(value: 2, label: Text('Tháng')),
              ],
              showSelectedIcon: false,
              selected: {mode},
              onSelectionChanged: (values) => setState(() {
                mode = values.single;
                load();
              }),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(10, 3, 10, 0),
          child: Row(
            children: [
              IconButton(
                tooltip: 'Khoảng trước',
                onPressed: () => shift(-1),
                icon: const Icon(Icons.chevron_left),
              ),
              Expanded(
                child: TextButton(
                  onPressed: chooseDate,
                  child: Text(title, textAlign: TextAlign.center),
                ),
              ),
              IconButton(
                tooltip: 'Khoảng sau',
                onPressed: () => shift(1),
                icon: const Icon(Icons.chevron_right),
              ),
            ],
          ),
        ),
        Expanded(
          child: FutureBuilder<Json>(
            future: future,
            builder: (context, snapshot) => ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    OutlinedButton.icon(
                      onPressed: chooseFilter,
                      icon: const Icon(Icons.filter_list, size: 18),
                      label: Text(
                        filter?.$2['title']?.toString() ?? 'Lọc lịch',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (filter != null)
                      IconButton(
                        tooltip: 'Bỏ lọc',
                        onPressed: () => setState(() {
                          filter = null;
                          load();
                        }),
                        icon: const Icon(Icons.close),
                      ),
                    IconButton(
                      tooltip: 'Tải lại lịch',
                      onPressed: () => setState(load),
                      icon: const Icon(Icons.refresh),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.tonalIcon(
                        onPressed: () async {
                          await _open(
                            context,
                            CalendarPage(
                              api: widget.api,
                              onlyTab: true,
                              initialCalendarDay: anchor,
                            ),
                          );
                          if (mounted) setState(load);
                        },
                        icon: const Icon(Icons.schedule, size: 18),
                        label: const Text('Khung giờ'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: FilledButton.tonalIcon(
                        onPressed: () async {
                          await _open(
                            context,
                            CalendarPage(
                              api: widget.api,
                              initialTab: 2,
                              onlyTab: true,
                              initialCalendarDay: anchor,
                            ),
                          );
                          if (mounted) setState(load);
                        },
                        icon: const Icon(Icons.event_busy_outlined, size: 18),
                        label: const Text('Lịch chặn'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (snapshot.hasError)
                  ErrorPanel(snapshot.error!, retry: () => setState(load))
                else if (!snapshot.hasData)
                  const Center(child: CircularProgressIndicator())
                else
                  ..._agenda(snapshot.data!, range),
              ],
            ),
          ),
        ),
      ],
    );
  }

  List<Widget> _agenda(Json data, DateTimeRange range) {
    final groups = <String, List<Json>>{};
    final first = calendarDay(range.start);
    for (final event in records(data['events'])) {
      final local = calendarTime(event['startsAt']).split(' ').first;
      (groups[local.compareTo(first) < 0 ? first : local] ??= []).add(event);
    }
    final warnings = records(data['warnings']);
    final resources = records(data['resourceUsage']);
    return [
      if (data['truncated'] == true)
        const Notice(
          'Khoảng được chọn có nhiều lịch. Chuyển sang tuần hoặc ngày để xem đủ.',
        ),
      if (warnings.isNotEmpty)
        Notice(
          warnings
              .take(4)
              .map(
                (row) => '${row['title'] ?? 'Lịch phục vụ'}: ${row['message']}',
              )
              .join('\n'),
        ),
      if (resources.isNotEmpty)
        Card(
          child: ExpansionTile(
            leading: const Icon(Icons.inventory_2_outlined),
            title: const Text('Sử dụng tài nguyên'),
            subtitle: const Text('Mức sử dụng cao nhất trong khoảng đang xem'),
            children: [
              for (final item in resources)
                ListTile(
                  title: Text('${item['name']}'),
                  trailing: Text('${item['used']} / ${item['total']}'),
                ),
            ],
          ),
        ),
      if (groups.isEmpty) const EmptyPanel('Chưa có lịch trong khoảng này.'),
      for (final group in groups.entries) ...[
        Padding(
          padding: const EdgeInsets.fromLTRB(2, 12, 0, 5),
          child: Text(
            group.key,
            style: const TextStyle(color: _ink, fontWeight: FontWeight.w800),
          ),
        ),
        for (final event in group.value) _event(event),
      ],
    ];
  }

  Widget _event(Json event) {
    final (icon, kind, color) = switch (event['kind']) {
      'CHECK_IN' => (Icons.login, 'Nhận phòng', const Color(0xFF1D5C79)),
      'CHECK_OUT' => (Icons.logout, 'Trả phòng', const Color(0xFF1D5C79)),
      'STAY' => (Icons.bed_outlined, 'Đang lưu trú', const Color(0xFF1D5C79)),
      'SLOT' => (Icons.event_available_outlined, 'Khung giờ', _green),
      'BLOCK' => (
        Icons.event_busy_outlined,
        'Lịch chặn',
        const Color(0xFF895619),
      ),
      _ => (Icons.explore_outlined, 'Lịch trải nghiệm', _green),
    };
    final details = [
      '$kind · ${calendarTime(event['startsAt'])}',
      if (event['endsAt'] != null) 'Đến ${calendarTime(event['endsAt'])}',
      if (event['contact'] != null)
        '${event['contact']} · ${event['participants']} khách',
      if (event['remaining'] != null)
        '${event['remaining']} / ${event['capacity']} chỗ theo sức chứa',
      if (event['place'] != null) '${event['place']}',
      if (event['reason'] != null) '${event['reason']}',
      if (event['status'] != null)
        bookingStates[event['status']] ?? label(event['status']),
    ];
    return Card(
      child: ListTile(
        leading: Icon(icon, color: color),
        title: Text(
          event['title']?.toString() ?? kind,
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        subtitle: Text(details.join('\n')),
        trailing: const Icon(Icons.chevron_right, size: 19),
        onTap: () => openEvent(event),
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
    report = widget.api.request('GET', '$_workspace/report', query: query);
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const Padding(
        padding: EdgeInsets.fromLTRB(3, 4, 0, 6),
        child: Text(
          'Tình hình hôm nay',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
        ),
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
              title: Text('Thực thu ${money(_amount(data, 'receivedVnd'))}'),
              subtitle: Text(
                'Đã hoàn ${money(_amount(data, 'refundedVnd'))}\nGiá trị đơn hoàn thành ${money(_amount(data, 'completedValueVnd'))}',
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
  const HostBusinessPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<HostBusinessPage> createState() => _HostBusinessPageState();
}

class _HostBusinessPageState extends State<HostBusinessPage>
    with RefreshOnChanges<HostBusinessPage> {
  late DateTimeRange dates = DateTimeRange(
    start: _localToday().subtract(const Duration(days: 6)),
    end: _localToday(),
  );
  late Future<List<Json>> future;
  int page = 1;
  String mode = 'DIRECT';
  final busy = <String>{};

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(
      widget.api,
      {'bookings', 'householdWorkspace', 'notifications'},
      () async {
        setState(load);
        await future;
      },
    );
  }

  void load() {
    future = Future.wait([
      widget.api.request(
        'GET',
        '$_workspace/report',
        query: {..._boundaries(dates.start, dates.end.add(const Duration(days: 1))), 'mode': mode},
      ),
      widget.api.request(
        'GET',
        '$_workspace/expenses',
        query: {
          'from': calendarDay(dates.start),
          'to': calendarDay(dates.end),
          'page': page,
        },
      ),
    ]);
  }

  Future<void> pickRange() async {
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099),
      initialDateRange: dates,
      helpText: 'Chọn khoảng báo cáo',
    );
    if (range == null || !mounted) return;
    final start = DateTime.utc(
      range.start.year,
      range.start.month,
      range.start.day,
    );
    final end = DateTime.utc(range.end.year, range.end.month, range.end.day);
    if (end.difference(start).inDays >= 93) {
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

  Future<void> recordExpense() async {
    final key = bookingKey(bytes: 16);
    final data = await Navigator.of(context).push<Json>(
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Ghi khoản chi',
          action: 'Ghi khoản chi',
          fields: const [
            FieldSpec(
              'description',
              'Nội dung chi',
              required: true,
              maxLength: 200,
            ),
            FieldSpec(
              'amountVnd',
              'Số tiền (đ)',
              kind: InputKind.integer,
              required: true,
              min: 1,
              max: 999999999999999,
            ),
            FieldSpec(
              'occurredOn',
              'Ngày chi',
              kind: InputKind.date,
              required: true,
              pickerOnly: true,
              allowPastPickerDate: true,
            ),
          ],
          initial: {
            'occurredOn': calendarDay(_localToday())
                .split('-')
                .reversed
                .join('/'),
          },
          save: (data) => widget.api.request(
            'POST',
            '$_workspace/expenses',
            body: {...data, 'key': key},
          ),
        ),
      ),
    );
    if (data != null && mounted) {
      final day = DateTime.tryParse('${object(data['expense'])['occurredOn']}');
      setState(() {
        if (day != null &&
            (day.isBefore(dates.start) || day.isAfter(dates.end))) {
          dates = DateTimeRange(start: day, end: day);
        }
        page = 1;
        load();
      });
    }
  }

  Future<void> voidExpense(Json item) async {
    final id = '${item['id']}';
    if (busy.contains(id)) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Bỏ khoản chi này?'),
        content: const Text(
          'Khoản chi vẫn xuất hiện trong lịch sử và được loại khỏi tổng chi.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Bỏ khoản chi'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => busy.add(id));
    try {
      await widget.api.request('POST', '$_workspace/expenses/$id/void');
      if (mounted) setState(load);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(displayError(error))));
      }
    } finally {
      if (mounted) setState(() => busy.remove(id));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Báo cáo và chi phí'),
      actions: [
        IconButton(
          tooltip: 'Tải lại',
          onPressed: () => setState(load),
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value:'PLATFORM',label:Text('Qua Nếp.')),
            ButtonSegment(value:'DIRECT',label:Text('Thu chi trực tiếp')),
            ButtonSegment(value:'COMBINED',label:Text('Tổng hợp')),
          ],
          selected:{mode},
          onSelectionChanged:(value)=>setState((){mode=value.single;page=1;load();}),
        ),
        OutlinedButton.icon(
          onPressed: pickRange,
          icon: const Icon(Icons.date_range_outlined),
          label: Text(
            '${calendarDay(dates.start)} đến ${calendarDay(dates.end)}',
          ),
        ),
        const SizedBox(height: 12),
        FutureBuilder<List<Json>>(
          future: future,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return ErrorPanel(snapshot.error!, retry: () => setState(load));
            }
            if (!snapshot.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final [report, expenses] = snapshot.data!;
            final platform = object(report['platform']);
            final direct = mode=='COMBINED'?object(report['direct']):report;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if(report['asOf']!=null) Text('Số dư theo thời điểm ${calendarTime(report['asOf'])}'),
                if(platform.isNotEmpty)
                  Card(child: Column(children:[
                    const ListTile(title:Text('Tài chính qua Nếp. · Mock')),
                    _metric('Doanh thu dịch vụ đã chốt',platform,'serviceRevenueVnd'),
                    _metric('Phí giao dịch đã ghi nhận',platform,'feeVnd'),
                    _metric('Bồi hoàn theo quyết toán',platform,'compensationVnd'),
                    _metric('Phí định kỳ đã ghi nhận',platform,'periodicExpenseVnd'),
                    _metric('Phí định kỳ đã thanh toán',platform,'periodicPaidVnd'),
                    _metric('Thực nhận qua giải ngân',platform,'payoutReceivedVnd'),
                    _metric('Đã bù trừ trong kỳ',platform,'offsetVnd'),
                    _metric('Đã trả công nợ trực tiếp',platform,'debtPaidVnd'),
                    _metric('Dòng tiền ròng qua Nếp.',platform,'netCashVnd'),
                    const Divider(height:1),
                    _metric('Còn phải trả hộ tại thời điểm xem',platform,'payoutDueVnd'),
                    _metric('Công nợ tại thời điểm xem',platform,'debtVnd'),
                  ])),
                if(mode=='COMBINED') Card(child:_metric('Tổng dòng tiền ròng hai nguồn',report,'netCashVnd')),
                if(mode!='PLATFORM') ...[
                Card(
                  child: Column(
                    children: [
                      const ListTile(title:Text('Sổ thu chi trực tiếp')),
                      _metric(
                        'Đơn tạo trong kỳ (${direct['bookingCount']})',
                        direct,
                        'bookingValueVnd',
                      ),
                      _metric(
                        'Đơn hoàn thành (${direct['completedCount']})',
                        direct,
                        'completedValueVnd',
                      ),
                      _metric('Thực thu trực tiếp', direct, 'receivedVnd'),
                      _metric('Trong đó tiền cọc', direct, 'depositsVnd'),
                      _metric('Đã hoàn trực tiếp', direct, 'refundedVnd'),
                      _metric('Khoản chi do hộ ghi', direct, 'expensesVnd'),
                      _metric('Dòng tiền ròng trực tiếp', direct, 'netCashVnd'),
                      const Divider(height: 1),
                      _metric(
                        'Còn phải hoàn (mọi kỳ)',
                        direct,
                        'refundDueVnd',
                      ),
                    ],
                  ),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8, horizontal: 4),
                  child: Text(
                    'Các chỉ số thu, hoàn, chi và dòng tiền ròng theo kỳ đã chọn. Khoản còn phải hoàn tính trên toàn bộ sổ của hộ.',
                  ),
                ),
                const SizedBox(height: 8),
                FilledButton.icon(
                  onPressed: recordExpense,
                  icon: const Icon(Icons.add),
                  label: const Text('Ghi khoản chi'),
                ),
                const SizedBox(height: 10),
                if (records(expenses['items']).isEmpty)
                  const EmptyPanel('Chưa có khoản chi trong khoảng này.'),
                for (final item in records(expenses['items']))
                  Card(
                    child: ListTile(
                      title: Text('${item['description']}'),
                      subtitle: Text(
                        '${item['occurredOn']} · ${money(_amount(item, 'amountVnd'))}${item['voidedAt'] == null ? '' : ' · Đã bỏ'}',
                      ),
                      trailing: item['voidedAt'] != null
                          ? null
                          : IconButton(
                              tooltip: 'Bỏ khoản chi',
                              onPressed: busy.contains('${item['id']}')
                                  ? null
                                  : () => voidExpense(item),
                              icon: const Icon(Icons.remove_circle_outline),
                            ),
                    ),
                  ),
                PageButtons(
                  page: page,
                  total: _amount(expenses, 'total'),
                  onPage: (value) => setState(() {
                    page = value;
                    load();
                  }),
                ),
                ],
              ],
            );
          },
        ),
      ],
    ),
  );
  Widget _metric(String label, Json data, String key) => ListTile(
    dense: true,
    title: Text(label),
    trailing: Text(
      money(_amount(data, key)),
      style: const TextStyle(color: _green, fontWeight: FontWeight.w800),
    ),
  );
}
