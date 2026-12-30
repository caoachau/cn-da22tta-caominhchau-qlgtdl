import 'package:flutter/material.dart';

import '../data.dart' show money;
import 'api.dart';
import 'host_daybook.dart';
import 'host_business.dart' show HostAgendaPage;
import 'realtime.dart';
import 'common.dart';
import 'definitions.dart' show ResourceKind;
import 'management.dart'
    show
        ResourceDetail,
        ResourceList,
        isHostMealService,
        loadHostCalendarCatalog;

const calendarRoot = '/households/me/calendar';

class _CalendarAccess extends StatelessWidget {
  const _CalendarAccess({
    required this.api,
    required this.epoch,
    required this.page,
  });
  final TourismApi api;
  final int epoch;
  final Widget Function() page;
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: api,
    builder: (context, _) {
      if (!api.isHousehold || api.epoch != epoch) {
        return Scaffold(
          appBar: AppBar(title: const Text('Lịch và số khách tối đa')),
          body: const EmptyPanel(
            'Phiên đã thay đổi. Đăng nhập bằng tài khoản hộ dân và mở lại lịch để tiếp tục.',
          ),
        );
      }
      return page();
    },
  );
}

String calendarDay(DateTime day) =>
    '${day.year}-${day.month.toString().padLeft(2, '0')}-${day.day.toString().padLeft(2, '0')}';
String calendarTime(dynamic value) {
  if (value == null) return 'Không giới hạn';
  final day = DateTime.parse(value.toString())
      .toUtc()
      .add(const Duration(hours: 7));
  return '${_calendarDate(day)} ${day.hour.toString().padLeft(2, '0')}:${day.minute.toString().padLeft(2, '0')}';
}

DateTime? _localCalendarTime(Object? value) =>
    DateTime.tryParse(value?.toString() ?? '')
        ?.toUtc()
        .add(const Duration(hours: 7));

String _calendarDate(DateTime day) =>
    '${day.day.toString().padLeft(2, '0')}/${day.month.toString().padLeft(2, '0')}/${day.year}';

String bookingWindow(Json row) => _calendarWindow(row);

String _calendarWindow(Json row) {
  final start = _localCalendarTime(row['startsAt']);
  final end = _localCalendarTime(row['endsAt']);
  if (start == null) return 'Chưa có giờ bắt đầu';
  if (end == null) {
    return 'Từ ${_clockTime(start)}, ${_calendarDate(start)} đến khi mở lại';
  }
  if (calendarDay(start) == calendarDay(end)) {
    return '${_clockTime(start)} – ${_clockTime(end)}, ${_calendarDate(start)}';
  }
  return '${_clockTime(start)} ${_calendarDate(start)} đến ${_clockTime(end)} ${_calendarDate(end)}';
}

String? _calendarName(Object? value) =>
    value is String && value.trim().isNotEmpty ? value.trim() : null;

String _slotPlace(Json row) =>
    _calendarName(row['placeName']) ??
    (row['placeId'] == null
        ? 'Chưa chọn điểm tổ chức'
        : 'Chưa có tên nơi đón khách');

String _slotService(Json row) =>
    _calendarName(row['serviceName']) ?? 'Dịch vụ chưa có tên';

String _equipmentName(Json row) =>
    _calendarName(row['name']) ?? 'Đồ dùng chưa có tên';

String _equipmentCapacity(Json row) {
  final count = row['totalQuantity'];
  final maxPeople = row['maxPeoplePerUnit'];
  return [
    count == null ? 'Chưa có số lượng' : '$count món',
    if (maxPeople != null) 'Tối đa $maxPeople người/món',
  ].join(' · ');
}

String _usageLocations(Json row) {
  final uses = records(row['uses']);
  final places = {for (final use in uses) ?_calendarName(use['placeName'])};
  if (uses.isEmpty) return 'Dùng chung trong hộ · Chưa xếp lịch';
  if (places.isEmpty) return 'Có lịch chưa rõ điểm tổ chức';
  return places.length == 1
      ? 'Có lịch tại ${places.first}'
      : 'Có lịch tại ${places.first} và ${places.length - 1} điểm khác';
}

String _blockName(Json row) =>
    _calendarName(row['targetName']) ??
    (row['roomId'] != null ? 'Phòng chưa có tên' : 'Đồ dùng chưa có tên');

String _blockLocation(Json row) => row['roomId'] != null
    ? _calendarName(row['placeName']) ?? 'Chưa có tên điểm lưu trú'
    : _usageLocations(row);

String calendarSlotState(Json row, {DateTime? at}) {
  if (row['archivedAt'] != null) return 'Đã lưu trữ';
  final sales = row['salesStatus'] ?? row['status'];
  if (sales == 'CANCELLED') return 'Đã hủy';
  if (row['visibility'] == 'PRIVATE')
    return 'Lịch phát sinh · Chỉ quản lý nội bộ';
  if (sales == 'DRAFT') return 'Chưa mở bán';
  if (sales == 'CLOSED') return 'Đã đóng nhận đặt chỗ';
  if (sales == 'OPEN') {
    final now = at ?? DateTime.now();
    final ends = DateTime.tryParse('${row['endsAt']}');
    final starts = DateTime.tryParse('${row['startsAt']}');
    if (ends != null && !ends.isAfter(now)) return 'Đã kết thúc';
    if (starts != null && !starts.isAfter(now)) return 'Đang diễn ra';
    return switch (row['bookability']) {
      'UNLISTED' => 'Chưa đủ điều kiện công khai',
      'EQUIPMENT_UNAVAILABLE' => 'Không đủ dụng cụ',
      'RENTAL_UNAVAILABLE' => 'Hết thiết bị cho thuê',
      'EXCLUSIVE_BOOKED' => 'Đã được đặt riêng',
      'EXCLUSIVE_UNAVAILABLE' => 'Không thể đặt riêng',
      'FULL' => 'Hết chỗ',
      'AVAILABLE' => 'Đang nhận đặt chỗ',
      _ => row['remaining'] == 0 ? 'Hết chỗ' : 'Đã mở lịch',
    };
  }
  return calendarStatus(sales);
}

String slotOpeningNotice(Json slot) {
  final now = DateTime.now();
  final start = DateTime.tryParse('${slot['startsAt']}');
  final end = DateTime.tryParse('${slot['endsAt']}');
  if (end != null && !end.isAfter(now)) {
    return 'Buổi đã kết thúc. Khách không thấy buổi này trong lịch công khai.';
  }
  if (start != null && !start.isAfter(now)) {
    return 'Khách thấy buổi ở trạng thái Đang diễn ra và có thể liên hệ hộ.';
  }
  return 'Khách có thể xem và đặt ngay nếu còn đủ chỗ.';
}

String localInstant(Json value, String prefix) {
  final day = value['${prefix}Day'] as String,
      time = value['${prefix}Time'] as String;
  final date = DateTime.tryParse('${day}T$time:00+07:00');
  if (date == null ||
      calendarDay(date.toUtc().add(const Duration(hours: 7))) != day) {
    throw const ApiFailure('VALIDATION_ERROR');
  }
  return date.toUtc().toIso8601String();
}

String? validateNewSlotTime(Json input) {
  try {
    final start = DateTime.parse(localInstant(input, 'start'));
    final end = DateTime.parse(localInstant(input, 'end'));
    if (!end.isAfter(start)) {
      return 'Ngày/giờ kết thúc phải sau ngày/giờ bắt đầu.';
    }
    if (end.difference(start) > const Duration(days: 7)) {
      return 'Một buổi phục vụ không được kéo dài quá 7 ngày.';
    }
  } on ApiFailure {
    return 'Ngày hoặc giờ chưa hợp lệ. Nhập ngày theo năm-tháng-ngày và giờ theo HH:mm.';
  }
  return null;
}

Json timeInitial(
  Json value, {
  DateTime? defaultStart,
  int defaultDurationMinutes = 120,
}) {
  final now = DateTime.now().toUtc().add(const Duration(hours: 7));
  final next =
      defaultStart ?? DateTime.utc(now.year, now.month, now.day, now.hour + 1);
  final later = next.add(Duration(minutes: defaultDurationMinutes));
  final start =
      DateTime.tryParse(value['startsAt']?.toString() ?? '')
          ?.toUtc()
          .add(const Duration(hours: 7)) ??
      next;
  final end =
      DateTime.tryParse(value['endsAt']?.toString() ?? '')
          ?.toUtc()
          .add(const Duration(hours: 7)) ??
      later;
  return {
    'startDay': calendarDay(start),
    'startTime': _clockTime(start),
    'endDay': calendarDay(end),
    'endTime': _clockTime(end),
  };
}

String _clockTime(DateTime date) =>
    '${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';

const calendarTimeFields = [
  FieldSpec(
    'startDay',
    'Ngày bắt đầu',
    kind: InputKind.date,
    required: true,
    pattern: r'^\d{4}-\d{2}-\d{2}$',
  ),
  FieldSpec('startTime', 'Giờ bắt đầu', kind: InputKind.time, required: true),
  FieldSpec(
    'endDay',
    'Ngày kết thúc',
    kind: InputKind.date,
    required: true,
    pattern: r'^\d{4}-\d{2}-\d{2}$',
  ),
  FieldSpec('endTime', 'Giờ kết thúc', kind: InputKind.time, required: true),
];
const calendarReason = FieldSpec(
  'reason',
  'Lý do thay đổi',
  required: true,
  maxLength: 1000,
);
Json calendarConfiguration(Json slot) => {
  for (final key in [
    'serviceId',
    'placeId',
    'startsAt',
    'endsAt',
    'personCapacity',
    'visibility',
    'salesStatus',
    'readinessStatus',
    'readinessNote',
    'offers',
    'assignments',
  ])
    key: slot[key],
};

Future<List<Json>> publishedCalendarOffers(
  TourismApi api,
  String serviceId,
) async {
  try {
    final data = await api.request(
      'GET',
      '/public/services/$serviceId',
      authenticated: false,
    );
    final offers = records(object(data['service'])['offers']);
    final status = object(data['service'])['supplyStatus'];
    if (offers.isEmpty || status != null && status != 'AVAILABLE') {
      throw const ApiFailure('SLOT_NOT_READY');
    }
    return offers;
  } on ApiFailure catch (error) {
    if (error.code == 'NOT_FOUND') throw const ApiFailure('SLOT_NOT_READY');
    rethrow;
  }
}

class HostCalendarItemsPage extends StatefulWidget {
  const HostCalendarItemsPage({
    super.key,
    required this.api,
    this.day,
    this.breakMode = false,
  });

  final TourismApi api;
  final DateTime? day;
  final bool breakMode;

  @override
  State<HostCalendarItemsPage> createState() => _HostCalendarItemsPageState();
}

class _HostCalendarItemsPageState extends State<HostCalendarItemsPage> {
  late final epoch = widget.api.epoch;
  late var items = load();

  Future<List<List<Json>>> load() => Future.wait([
    for (final kind in [
      ResourceKind.service,
      ResourceKind.room,
      ResourceKind.product,
      ResourceKind.place,
    ])
      loadHostCalendarCatalog(widget.api, kind.endpoint),
    loadHostCalendarCatalog(widget.api, '/public/categories'),
    if (widget.breakMode)
      loadHostCalendarCatalog(widget.api, '$calendarRoot/resources'),
  ]);

  void refreshItems() {
    setState(() {
      items = load();
    });
  }

  Future<void> open(Widget destination) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(builder: (_) => destination),
    );
    if (mounted && widget.api.epoch == epoch) refreshItems();
  }

  String? serviceIssue(Json row, Json? venue, Set<Object?> categories) {
    final service = object(row['service']);
    final publication = object(row['publishedProfile']);
    if (publication['status'] != 'APPROVED') {
      return object(row['profile'])['status'] == 'PENDING'
          ? 'Đang chờ duyệt. Theo dõi trong chi tiết dịch vụ.'
          : 'Chưa có nội dung được duyệt. Mở chi tiết để hoàn tất.';
    }
    if (service['supplyStatus'] != 'AVAILABLE' ||
        service['visibility'] != 'VISIBLE') {
      return 'Đang ẩn hoặc ngừng cung cấp. Bật cung cấp trong chi tiết.';
    }
    final offers = records(row['offers']).where((o) => o['isActive'] == true);
    if (!offers.any((o) => o['unitPriceVnd'] is num)) {
      return 'Chưa có giá hoặc cách đặt đang bật. Bổ sung trong chi tiết.';
    }
    if (venue == null || !readyPlace(venue)) {
      return 'Nơi đón khách chưa sẵn sàng. Kiểm tra trong chi tiết.';
    }
    if (!categories.contains(
      service['categoryId'] ?? publication['categoryId'],
    )) {
      return 'Danh mục chưa sẵn sàng. Kiểm tra trong chi tiết.';
    }
    return null;
  }

  Widget entry(
    ResourceKind kind,
    Json row, {
    Json? venue,
    Set<Object?> categories = const {},
  }) {
    final root = object(row[kind.root]);
    final id = root['id'].toString();
    final title = titleOf(row);
    final detail = ResourceDetail(api: widget.api, kind: kind, id: id);
    final issue = kind == ResourceKind.service && !widget.breakMode
        ? serviceIssue(row, venue, categories)
        : null;
    final description = switch (kind) {
      ResourceKind.room =>
        widget.breakMode ? 'Tạm ngưng nhận đặt phòng này' : 'Xem lịch phòng',
      ResourceKind.product =>
        'Sản phẩm giới thiệu · Quản lý thông tin và khả năng cung cấp',
      _ when widget.breakMode => 'Chọn buổi cần ngừng nhận khách',
      _ => issue ?? 'Mở buổi phục vụ',
    };
    final destination = switch (kind) {
      ResourceKind.room when widget.breakMode => breakPage('roomId', id, title),
      ResourceKind.room => Scaffold(
        appBar: AppBar(title: Text(title)),
        body: HostAgendaPage(api: widget.api, roomId: id, roomTitle: title),
      ),
      ResourceKind.product => detail,
      _ when issue != null => detail,
      _ => CalendarPage(
        api: widget.api,
        onlyTab: true,
        serviceId: id,
        serviceTitle: title,
        serviceData: row,
        initialPlaceId: root['defaultPlaceId']?.toString(),
        initialPlaceTitle: venue == null ? null : titleOf(venue),
        defaultDurationMinutes: root['defaultDurationMinutes'] as int? ?? 120,
        initialCalendarDay: widget.day,
        startCreatingSlot: !widget.breakMode,
      ),
    };
    return item(title, description, () => open(destination));
  }

  CalendarPage breakPage(String key, String id, String title) => CalendarPage(
    api: widget.api,
    initialTab: 2,
    onlyTab: true,
    startCreatingSlot: true,
    initialCalendarDay: widget.day,
    blockTarget: (key, {'id': id, 'title': title}),
  );

  Widget item(String title, String description, VoidCallback action) =>
      ListTile(
        title: Text(title),
        subtitle: Text(description, style: hostNote),
        trailing: const Icon(Icons.chevron_right, size: 18),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12),
        onTap: action,
      );

  Widget section(String title, List<Widget> rows) => Padding(
    padding: const EdgeInsets.only(top: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.only(bottom: 4),
          child: Text(title, style: Theme.of(context).textTheme.titleMedium),
        ),
        Card(
          child: rows.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(12),
                  child: Text('Chưa có hạng mục', style: hostNote),
                )
              : Column(
                  children: [
                    for (final (index, row) in rows.indexed) ...[
                      if (index > 0)
                        const Divider(height: 1, indent: 12, endIndent: 12),
                      row,
                    ],
                  ],
                ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => _CalendarAccess(
    api: widget.api,
    epoch: epoch,
    page: () => Scaffold(
      appBar: AppBar(
        title: Text(widget.breakMode ? 'Báo ngày nghỉ' : 'Mở lịch đón khách'),
      ),
      body: FutureBuilder<List<List<Json>>>(
        future: items,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return ErrorPanel(
              snapshot.error!,
              retry: refreshItems,
            );
          }
          if (!snapshot.hasData)
            return const Center(child: CircularProgressIndicator());
          final data = snapshot.data!;
          final places = {
            for (final row in data[3]) '${object(row['place'])['id']}': row,
          };
          final meals = {
            for (final c in data[4])
              if (c['code'] == 'CUISINE') c['id'],
          };
          final categories = {for (final c in data[4]) c['id']};
          Iterable<Json> active(int index, ResourceKind kind) => data[index]
              .where((r) => object(r[kind.root])['archivedAt'] == null);
          List<Widget> services(bool meal) => [
            for (final row in active(0, ResourceKind.service))
              if (isHostMealService(row, meals) == meal)
                entry(
                  ResourceKind.service,
                  row,
                  venue: places['${object(row['service'])['defaultPlaceId']}'],
                  categories: categories,
                ),
          ];
          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              if (widget.breakMode)
                const Text(
                  'Chọn từng phòng, đồ dùng hoặc buổi cần nghỉ. Các hạng mục khác và đơn hiện có được giữ nguyên.',
                  style: hostNote,
                ),
              section('Ăn uống', services(true)),
              section('Trải nghiệm', services(false)),
              section('Lưu trú', [
                for (final row in active(1, ResourceKind.room))
                  entry(ResourceKind.room, row),
              ]),
              if (widget.breakMode)
                section('Đồ dùng', [
                  for (final row in data[5])
                    if (row['archivedAt'] == null)
                      item(
                        '${row['name']}',
                        'Tạm ngưng đồ dùng này',
                        () => open(
                          breakPage(
                            'resourceId',
                            '${row['id']}',
                            '${row['name']}',
                          ),
                        ),
                      ),
                ]),
              section('Sản phẩm địa phương · Không cần lịch', [
                for (final row in active(2, ResourceKind.product))
                  entry(ResourceKind.product, row),
              ]),
            ],
          );
        },
      ),
    ),
  );
}

class CalendarPage extends StatefulWidget {
  const CalendarPage({
    super.key,
    required this.api,
    this.serviceId,
    this.serviceTitle,
    this.initialPlaceId,
    this.initialPlaceTitle,
    this.defaultDurationMinutes = 120,
    this.startCreatingSlot = false,
    this.initialTab = 0,
    this.onlyTab = false,
    this.initialCalendarDay,
    this.initialEntry,
    this.blockTarget,
    this.templateSlot,
    this.preferDraft = false,
    this.serviceData,
  });
  final TourismApi api;
  final String? serviceId, serviceTitle;
  final String? initialPlaceId, initialPlaceTitle;
  final int defaultDurationMinutes;
  final bool startCreatingSlot, onlyTab;
  final int initialTab;
  final DateTime? initialCalendarDay;
  final String? initialEntry;
  final (String, Json)? blockTarget;
  final Json? templateSlot, serviceData;
  final bool preferDraft;
  @override
  State<CalendarPage> createState() => _CalendarPageState();
}

class _CalendarPageState extends State<CalendarPage>
    with RefreshOnChanges<CalendarPage> {
  late final int sessionEpoch = widget.api.epoch;
  int tab = 0, page = 1;
  bool history = false;
  final resourceSearch = TextEditingController();
  String resourceQuery = '';
  Json? placeFilter;
  DateTime? creationDay;
  DateTime from = DateTime.now().toUtc().add(const Duration(hours: 7));
  late DateTime to = from.add(const Duration(days: 29));
  late Future<Json> future;
  String get kind => ['slots', 'resources', 'blocks'][tab];
  @override
  void initState() {
    super.initState();
    tab = widget.initialTab;
    if (widget.initialCalendarDay case final day?) {
      from = DateTime.utc(day.year, day.month, day.day);
      creationDay = from;
      to = from.add(const Duration(days: 6));
    }
    if (widget.initialPlaceId != null && widget.serviceId == null) {
      placeFilter = {
        'id': widget.initialPlaceId,
        'title': widget.initialPlaceTitle ?? 'Điểm đã chọn',
      };
    }
    load();
    watchChanges(widget.api, {'availability'}, () async {
      setState(load);
      await future;
    });
    if (widget.startCreatingSlot) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted &&
            widget.api.isHousehold &&
            widget.api.epoch == sessionEpoch) {
          edit(null);
        }
      });
    }
    if (widget.initialEntry case final id?) {
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted || widget.api.epoch != sessionEpoch) return;
        try {
          final data = await widget.api.request(
            'GET',
            '$calendarRoot/$kind/$id',
          );
          final row = object(data[tab == 2 ? 'block' : 'resource']);
          if (mounted && widget.api.epoch == sessionEpoch && row.isNotEmpty) {
            await openEntry(row);
          }
        } catch (error) {
          if (mounted) {
            ScaffoldMessenger.of(context)
                .showSnackBar(SnackBar(content: Text(displayError(error))));
          }
        }
      });
    }
  }

  @override
  void dispose() {
    resourceSearch.dispose();
    super.dispose();
  }

  void searchResources() => setState(() {
    resourceQuery = resourceSearch.text.trim();
    page = 1;
    load();
  });

  void load() {
    if (!widget.api.isHousehold) {
      future = Future.value({'items': [], 'total': 0});
      return;
    }
    future = widget.api.request(
      'GET',
      '$calendarRoot/$kind',
      query: {
        'page': page,
        'pageSize': 20,
        if (tab == 0 && widget.serviceId != null) 'serviceId': widget.serviceId,
        if (tab == 0 && placeFilter != null) 'placeId': placeFilter!['id'],
        if (tab == 1 && resourceQuery.isNotEmpty) 'q': resourceQuery,
        if (tab != 1) ...{
          'from': '${calendarDay(from)}T00:00:00+07:00',
          'to':
              '${calendarDay(to.add(const Duration(days: 1)))}T00:00:00+07:00',
        },
        tab == 2 ? 'includeReleased' : 'includeArchived': history,
      },
    );
  }

  Future<void> range() async {
    final result = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099),
      initialDateRange: DateTimeRange(start: from, end: to),
    );
    if (result != null && mounted) {
      final days =
          DateTime.utc(result.end.year, result.end.month, result.end.day)
              .difference(
                DateTime.utc(
                  result.start.year,
                  result.start.month,
                  result.start.day,
                ),
              )
              .inDays;
      if (days >= 93) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Chọn một khoảng tối đa 93 ngày.')),
        );
        return;
      }
      setState(() {
        from = result.start;
        to = result.end;
        creationDay = DateTime.utc(from.year, from.month, from.day);
        page = 1;
        load();
      });
    }
  }

  Future<void> filterPlace() async {
    final selected = await Navigator.of(context).push<Json>(
      MaterialPageRoute(
        builder: (_) => ReferencePicker(
          api: widget.api,
          title: 'Xem lịch theo điểm',
          source: const ReferenceSource('/households/me/places', root: 'place'),
          nullable: true,
          emptyChoiceLabel: 'Tất cả nơi đón khách',
        ),
      ),
    );
    if (selected == null || !mounted) return;
    setState(() {
      placeFilter = selected['id'] == null ? null : selected;
      page = 1;
      load();
    });
  }

  Future<Json> slotVenue(String serviceId, Object? placeId) async {
    if (placeId == null) {
      final data = await widget.api.request(
        'GET',
        '/households/me/services/$serviceId',
      );
      placeId = object(data['service'])['defaultPlaceId'];
    }
    if (placeId == null) return {};
    return widget.api.request('GET', '/households/me/places/$placeId');
  }

  Future<Json?> form(
    String title,
    List<FieldSpec> fields,
    Json initial,
    Future<Json> Function(Json) save, {
    String? Function(Json)? validatePayload,
    String? description,
    Widget? slotHeading,
    String action = 'Lưu thay đổi',
    Future<bool?> Function(BuildContext, Json, Map<String, String>)? confirm,
    Map<String, String> referenceTitles = const {},
    Widget? Function(BuildContext, String)? emptyReferenceAction,
  }) async {
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          hostTools: true,
          hostSlot: slotHeading,
          title: title,
          action: action,
          fields: fields,
          initial: initial,
          save: save,
          validatePayload: validatePayload,
          confirm: confirm,
          initialReferenceTitles: referenceTitles,
          emptyReferenceAction: emptyReferenceAction,
          description: slotHeading == null
              ? (description ??
                    'Thời gian theo giờ Việt Nam. Các cam kết đã xác nhận và giữ chỗ còn hạn được giữ nguyên.')
              : null,
        ),
      ),
    );
    if (result != null && mounted) setState(load);
    return result;
  }

  Json slotTimes(Json input) {
    if (input['endMode'] == 'TIME') {
      return input;
    }
    final start = DateTime.parse(localInstant(input, 'start'));
    final duration =
        input['durationMinutes'] as int? ?? widget.defaultDurationMinutes;
    final end = start
        .add(Duration(minutes: duration))
        .add(const Duration(hours: 7));
    return {...input, 'endDay': calendarDay(end), 'endTime': _clockTime(end)};
  }

  String? validateSlot(Json input) {
    try {
      return validateNewSlotTime(slotTimes(input));
    } on ApiFailure {
      return 'Ngày hoặc giờ bắt đầu chưa hợp lệ.';
    }
  }

  Future<void> edit(Json? row) async {
    if (tab == 0) {
      if (row != null) {
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) =>
                CalendarSlotPage(api: widget.api, id: row['id'] as String),
          ),
        );
        if (mounted) setState(load);
        return;
      }
      Json? selected;
      if (widget.serviceId == null) {
        selected = await Navigator.push<Json>(
          context,
          MaterialPageRoute(
            builder: (c) => ReferencePicker(
              api: widget.api,
              title: 'Chọn dịch vụ',
              hostServiceCards: true,
              source: const ReferenceSource(
                '/households/me/services',
                root: 'service',
              ),
              emptyAction: FilledButton(
                onPressed: () => Navigator.push<void>(
                  c,
                  MaterialPageRoute(
                    builder: (_) => ResourceList(
                      api: widget.api,
                      kind: ResourceKind.service,
                    ),
                  ),
                ),
                child: const Text('Thêm dịch vụ'),
              ),
            ),
          ),
        );
        if (!mounted || selected == null || widget.api.epoch != sessionEpoch) {
          return;
        }
      }
      final template = widget.templateSlot;
      final selectedData =
          widget.serviceData ??
          (widget.serviceId != null
              ? await widget.api.request(
                  'GET',
                  '/households/me/services/${widget.serviceId}',
                )
              : object(selected?['serviceData']));
      if (!mounted || sessionEpoch != widget.api.epoch) return;
      final sessionCap =
          (at(selectedData, 'publishedProfile.details.sessionCapacity') ??
                  at(selectedData, 'profile.details.sessionCapacity'))
              as int?;
      final service = object(selectedData['service']);
      final serviceId = widget.serviceId ?? selected!['id'].toString();
      final task =
          widget.serviceTitle ??
          selected?['title']?.toString() ??
          'Dịch vụ đã chọn';
      final initialPlace =
          placeFilter?['id'] ??
          widget.initialPlaceId ??
          template?['placeId'] ??
          service['defaultPlaceId'];
      final initialPlaceTitle =
          placeFilter?['title'] ?? widget.initialPlaceTitle;
      final day = DateTime.now().toUtc().add(const Duration(hours: 7));
      final chosen =
          creationDay ?? DateTime.utc(day.year, day.month, day.day + 1);
      final oldStart = _localCalendarTime(template?['startsAt']);
      final oldEnd = _localCalendarTime(template?['endsAt']);
      final copiedMinutes = oldStart != null && oldEnd != null
          ? oldEnd.difference(oldStart).inMinutes
          : 0;
      final inherited = copiedMinutes > 0
          ? copiedMinutes
          : (service['defaultDurationMinutes'] as int? ??
                widget.defaultDurationMinutes);
      var defaultStart = DateTime.utc(
        chosen.year,
        chosen.month,
        chosen.day,
        oldStart?.hour ?? 9,
        oldStart?.minute ?? 0,
      );
      if (!defaultStart.isAfter(day)) {
        final nextHour = DateTime.utc(
          day.year,
          day.month,
          day.day,
          day.hour + 1,
        );
        defaultStart = template == null
            ? nextHour
            : DateTime.utc(
                nextHour.year,
                nextHour.month,
                nextHour.day + 1,
                oldStart?.hour ?? 9,
                oldStart?.minute ?? 0,
              );
      }
      final draft =
          widget.preferDraft ||
          (selected != null && selectedData['publishedProfile'] == null) ||
          template != null;
      final methods = records(selectedData['offers'])
          .where((o) => o['isActive'] == true)
          .toList();
      final limits = methods
          .map((o) => o['maxParticipants'])
          .whereType<int>()
          .toSet();
      String? unresolved;
      int overlap = 0;
      var offers = <Json>[];
      Object? confirmedPlaceId;
      final created = await form(
        'Mở lịch đón khách',
        [
          const FieldSpec(
            'placeId',
            'Nơi đón khách',
            kind: InputKind.reference,
            source: ReferenceSource(
              '/households/me/places',
              root: 'place',
              acceptPlaceDraft: true,
            ),
            hint: 'Theo nơi đón khách của dịch vụ nếu chưa đổi.',
          ),
          calendarTimeFields[0],
          calendarTimeFields[1],
          const FieldSpec(
            'durationMinutes',
            'Thời lượng (phút)',
            kind: InputKind.integer,
            required: true,
            min: 1,
            max: 10080,
          ),
          FieldSpec(
            'personCapacity',
            'Số khách tối đa mỗi buổi',
            kind: InputKind.integer,
            required: true,
            min: 1,
            max: sessionCap ?? 100000,
          ),
          const FieldSpec(
            'publishMode',
            'Sau khi tạo',
            kind: InputKind.choice,
            required: true,
            choices: {'OPEN': 'Mở nhận đặt chỗ', 'DRAFT': 'Lưu lịch để mở sau'},
            advanced: true,
          ),
        ],
        {
          if (initialPlace != null) 'placeId': initialPlace,
          ...timeInitial(
            {},
            defaultStart: defaultStart,
            defaultDurationMinutes: inherited,
          ),
          'durationMinutes': inherited,
          if (sessionCap != null)
            'personCapacity':
                (template?['personCapacity'] as int? ?? sessionCap).clamp(
                  1,
                  sessionCap,
                )
          else if (template != null)
            'personCapacity': template['personCapacity'],
          'publishMode': draft ? 'DRAFT' : 'OPEN',
        },
        (input) async {
          final open = input['publishMode'] == 'OPEN';
          final times = slotTimes(input);
          try {
            return await widget.api.request(
              'POST',
              '$calendarRoot/slots',
              body: {
                'serviceId': serviceId,
                'placeId': ?confirmedPlaceId,
                'startsAt': localInstant(times, 'start'),
                'endsAt': localInstant(times, 'end'),
                'personCapacity': input['personCapacity'],
                if (template?['instantBooking'] case final bool instant)
                  'instantBooking': instant,
                'visibility': template?['visibility'] ?? 'PUBLIC',
                'salesStatus': open ? 'OPEN' : 'DRAFT',
                'readinessStatus': open ? 'CONFIRMED' : 'AWAITING_CONFIRMATION',
                'offers': template != null
                    ? records(template['offers'])
                    : [
                        for (final offer in offers)
                          {'offerId': offer['id'], 'isEnabled': true},
                      ],
                if (template != null)
                  'assignments': records(template['assignments']),
              },
            );
          } on ApiFailure catch (e) {
            if (const [
              'NETWORK_ERROR',
              'TIMEOUT',
              'INTERNAL_ERROR',
              'DATABASE_UNAVAILABLE',
              'INVALID_RESPONSE',
            ].contains(e.code)) {
              unresolved = localInstant(times, 'start');
            }
            rethrow;
          }
        },
        validatePayload: validateSlot,
        referenceTitles: {
          if (initialPlace != null && initialPlaceTitle != null)
            'placeId': initialPlaceTitle.toString(),
        },
        slotHeading: Row(
          children: [
            HostThumbnail(
              api: widget.api,
              url: selectedData['coverUrl'],
              label: task,
              icon: isHostMealService(selectedData, const {})
                  ? Icons.restaurant_outlined
                  : Icons.landscape_outlined,
              size: 56,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(task, style: hostStrong),
                  if (template != null)
                    const Text('Sao chép cấu hình buổi cũ', style: hostNote),
                  if (sessionCap != null)
                    Text(
                      'Tối đa $sessionCap khách. Có thể giảm riêng cho buổi này.',
                      style: hostNote,
                    )
                  else if (limits.length == 1)
                    Text(
                      'Tối đa ${limits.single} khách mỗi đơn',
                      style: hostNote,
                    ),
                ],
              ),
            ),
          ],
        ),
        action: 'Xem lại lịch',
        confirm: (context, input, labels) async {
          if (unresolved != null) {
            await showDialog<void>(
              context: context,
              builder: (d) => AlertDialog(
                title: const Text('Kiểm tra lịch đã lưu'),
                content: Text(
                  'Chưa có phản hồi cho buổi ${hostDate(unresolved)}. Hãy quay lại xem lịch trước khi tạo tiếp để tránh trùng.',
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.pop(d),
                    child: const Text('Đã hiểu'),
                  ),
                ],
              ),
            );
            return false;
          }
          final open = input['publishMode'] == 'OPEN';
          final times = slotTimes(input);
          offers = [];
          final venue = await slotVenue(serviceId, input['placeId']);
          confirmedPlaceId = object(venue['place'])['id'] ?? input['placeId'];
          final venueName = venue.isEmpty
              ? 'Chưa chọn điểm tổ chức'
              : _calendarName(object(venue['publishedProfile'])['title']) ??
                    titleOf(venue);
          var ready =
              !open ||
              (readyPlace(venue) && template?['visibility'] != 'PRIVATE');
          if (open ||
              template != null ||
              selectedData['publishedProfile'] != null) {
            try {
              offers = await publishedCalendarOffers(widget.api, serviceId);
              if (template != null) {
                final saved = records(template['offers'])
                    .where((o) => o['isEnabled'] == true);
                final inheritedOffers = <Json>[];
                for (final o in saved) {
                  final match = offers
                      .where((v) => v['id'] == o['offerId'])
                      .firstOrNull;
                  if (match != null) {
                    inheritedOffers.add({
                      ...match,
                      'unitPriceVnd':
                          o['priceOverrideVnd'] ?? match['unitPriceVnd'],
                    });
                  }
                }
                offers = inheritedOffers;
                if (open && (offers.isEmpty || offers.length != saved.length)) {
                  ready = false;
                }
              }
            } on ApiFailure catch (e) {
              if (e.code != 'SLOT_NOT_READY') rethrow;
              ready = !open;
            }
          }
          final existing = <Json>[];
          for (int n = 1; ; n++) {
            final available = await widget.api.request(
              'GET',
              '$calendarRoot/slots',
              query: {
                'serviceId': serviceId,
                'from': localInstant(times, 'start'),
                'to': localInstant(times, 'end'),
                'page': n,
                'pageSize': 100,
              },
            );
            existing.addAll(records(available['items']));
            if (n * (available['pageSize'] as num? ?? 100) >=
                (available['total'] as num? ?? existing.length)) {
              break;
            }
            if (!context.mounted || widget.api.epoch != sessionEpoch) {
              return false;
            }
          }
          final rows = existing.where(
            (r) => r['salesStatus'] != 'CANCELLED' && r['archivedAt'] == null,
          );
          overlap = rows.length;
          final duplicate = rows.any(
            (r) =>
                r['placeId'] == confirmedPlaceId &&
                DateTime.tryParse("${r['startsAt']}") ==
                    DateTime.parse(localInstant(times, 'start')) &&
                DateTime.tryParse("${r['endsAt']}") ==
                    DateTime.parse(localInstant(times, 'end')),
          );
          if (!context.mounted || widget.api.epoch != sessionEpoch) {
            return false;
          }
          return Navigator.push<bool>(
            context,
            MaterialPageRoute(
              builder: (context) => Scaffold(
                appBar: AppBar(title: const Text('Xác nhận buổi phục vụ')),
                body: ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    const Text('Bước 2/2 · Kiểm tra lịch'),
                    Text(task, style: Theme.of(context).textTheme.titleLarge),
                    _CalendarLine(Icons.place_outlined, venueName),
                    Text(
                      hostRange({
                        'startsAt': localInstant(times, 'start'),
                        'endsAt': localInstant(times, 'end'),
                      }),
                      style: hostStrong,
                    ),
                    Text('Số khách tối đa: ${input['personCapacity']} người'),
                    if (overlap > 0)
                      Notice(
                        duplicate
                            ? 'Đã có buổi cùng giờ và cùng nơi đón khách. Hãy kiểm tra lịch trước khi tạo thêm.'
                            : 'Có $overlap buổi cùng dịch vụ trùng một phần thời gian. Kiểm tra khả năng phục vụ trước khi lưu.',
                        error: true,
                      ),
                    if (template != null)
                      for (final a in records(template['assignments']))
                        Text(
                          "${object(template['names'])[a['resourceId']] ?? 'Đồ dùng'} · ${a['quantity']} món, chuẩn bị ${a['preparationMinutes']} phút, dọn ${a['cleanupMinutes']} phút",
                        ),
                    if (offers.isNotEmpty)
                      for (final offer in offers)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text('${offer['name']}'),
                          subtitle: Text(householdPrice(offer)),
                        ),
                    Notice(
                      !ready
                          ? 'Dịch vụ, điểm tổ chức và phương thức bán cần đủ điều kiện công khai. Quay lại chọn lưu lịch để mở sau.'
                          : open
                          ? slotOpeningNotice({
                              'startsAt': localInstant(times, 'start'),
                              'endsAt': localInstant(times, 'end'),
                            })
                          : 'Lịch sẽ được lưu để bạn mở nhận đặt khi sẵn sàng.',
                      error: !ready,
                    ),
                    FilledButton(
                      onPressed: ready
                          ? () => Navigator.pop(context, true)
                          : null,
                      child: Text(
                        open ? 'Mở nhận đặt chỗ' : 'Lưu lịch để mở sau',
                      ),
                    ),
                    TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: const Text('Quay lại chỉnh sửa'),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      );
      if (created != null && mounted && widget.api.epoch == sessionEpoch) {
        final savedSlot = object(created['slot']);
        if (savedSlot['salesStatus'] == 'OPEN') {
          ScaffoldMessenger.of(
            context,
          ).showSnackBar(SnackBar(content: Text(slotOpeningNotice(savedSlot))));
        }

        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => CalendarSlotPage(
              api: widget.api,
              id: object(created['slot'])['id'].toString(),
            ),
          ),
        );
        if (mounted) setState(load);
      }
    } else if (tab == 1) {
      final single = row?['resourceType'] == 'SINGLE';
      final result = await form(
        row == null ? 'Thêm đồ dùng' : 'Sửa đồ dùng',
        [
          const FieldSpec(
            'name',
            'Tên đồ dùng',
            required: true,
            maxLength: 150,
            hint: 'Ví dụ xe đạp, thuyền hoặc áo phao',
          ),
          if (!single)
            const FieldSpec(
              'totalQuantity',
              'Hộ có bao nhiêu món?',
              kind: InputKind.integer,
              required: true,
              min: 1,
              max: 100000,
            ),
          const FieldSpec(
            'maxPeoplePerUnit',
            'Mỗi món dùng được cho bao nhiêu người?',
            kind: InputKind.integer,
            min: 1,
            max: 1000,
            hint: 'Có thể bỏ trống nếu không cần giới hạn',
          ),
          const FieldSpec(
            'supplyContact',
            'Liên hệ người phụ trách',
            maxLength: 1000,
            advanced: true,
          ),
          if (row != null) calendarReason,
        ],
        row ?? {'totalQuantity': 1},
        (input) => widget.api.request(
          row == null ? 'POST' : 'PUT',
          '$calendarRoot/resources${row == null ? '' : '/${row['id']}'}',
          body: {
            if (row == null) ...{
              'code': 'RES_${DateTime.now().microsecondsSinceEpoch}',
              'resourceType': 'POOL',
            },
            'name': input['name'],
            'totalQuantity': single ? 1 : input['totalQuantity'],
            'maxPeoplePerUnit': input['maxPeoplePerUnit'],
            'supplyContact': _calendarName(input['supplyContact']),
            if (row != null) ...{
              'expectedToken': row['token'],
              'reason': input['reason'],
            },
          },
        ),
        description: row == null
            ? 'Thêm đồ dùng của hộ. Bạn có thể chọn đồ dùng này khi sắp xếp một buổi phục vụ.'
            : _usageLocations(row),
        action: 'Lưu đồ dùng',
      );
      if (result != null && mounted) showSaved('Đã lưu đồ dùng.');
    } else {
      final result = await form(
        row == null ? 'Báo ngày nghỉ' : 'Sửa lịch tạm ngưng',
        [
          if (row == null) ...const [
            FieldSpec(
              'target',
              'Bạn cần tạm ngưng mục nào?',
              kind: InputKind.choice,
              required: true,
              choices: {'ROOM': 'Phòng lưu trú', 'RESOURCE': 'Đồ dùng'},
            ),
            FieldSpec(
              'roomId',
              'Phòng lưu trú',
              kind: InputKind.reference,
              source: ReferenceSource('/households/me/rooms', root: 'room'),
              required: true,
              showWhenKey: 'target',
              showWhenValue: 'ROOM',
            ),
            FieldSpec(
              'resourceId',
              'Đồ dùng',
              kind: InputKind.reference,
              source: ReferenceSource(
                '$calendarRoot/resources',
                subtitle: _equipmentCapacity,
              ),
              required: true,
              showWhenKey: 'target',
              showWhenValue: 'RESOURCE',
            ),
          ],
          calendarTimeFields[0],
          calendarTimeFields[1],
          const FieldSpec(
            'indefinite',
            'Tạm ngưng đến khi mở lại',
            kind: InputKind.toggle,
          ),
          const FieldSpec(
            'endDay',
            'Ngày kết thúc',
            kind: InputKind.date,
            required: true,
            pattern: r'^\d{4}-\d{2}-\d{2}$',
            showWhenKey: 'indefinite',
            showWhenValue: false,
          ),
          const FieldSpec(
            'endTime',
            'Giờ kết thúc',
            kind: InputKind.time,
            required: true,
            showWhenKey: 'indefinite',
            showWhenValue: false,
          ),
          if (row == null || row['roomId'] == null)
            FieldSpec(
              'quantity',
              'Số món ngừng sử dụng',
              kind: InputKind.integer,
              required: true,
              min: 1,
              max: 100000,
              showWhenKey: row == null ? 'target' : null,
              showWhenValue: 'RESOURCE',
            ),
          const FieldSpec(
            'reason',
            'Lý do tạm ngưng',
            required: true,
            maxLength: 1000,
            hint: 'Ví dụ dọn phòng hoặc sửa thuyền',
          ),
        ],
        {
          ...row ?? {},
          ...timeInitial(
            row ?? {},
            defaultStart: creationDay?.add(const Duration(hours: 9)),
          ),
          'target': row == null
              ? (widget.blockTarget?.$1 == 'resourceId' ? 'RESOURCE' : 'ROOM')
              : row['roomId'] != null
              ? 'ROOM'
              : 'RESOURCE',
          if (row == null && widget.blockTarget != null)
            widget.blockTarget!.$1: widget.blockTarget!.$2['id'],
          'quantity': row?['quantity'] ?? 1,
          'indefinite': row != null && row['endsAt'] == null,
        },
        (input) => widget.api.request(
          row == null ? 'POST' : 'PUT',
          '$calendarRoot/blocks${row == null ? '' : '/${row['id']}'}',
          body: {
            'roomId': row?['roomId'] ?? input['roomId'],
            'resourceId': row?['resourceId'] ?? input['resourceId'],
            'startsAt': localInstant(input, 'start'),
            'endsAt': input['indefinite'] == true
                ? null
                : localInstant(input, 'end'),
            'quantity': (row?['roomId'] ?? input['roomId']) != null
                ? 1
                : input['quantity'],
            'reason': input['reason'],
            if (row != null) 'expectedToken': row['token'],
          },
        ),
        validatePayload: (input) {
          try {
            final start = DateTime.parse(localInstant(input, 'start'));
            if (input['indefinite'] == true) return null;
            final end = DateTime.parse(localInstant(input, 'end'));
            if (!end.isAfter(start)) {
              return 'Giờ kết thúc phải sau giờ bắt đầu.';
            }
            if (!end.isAfter(DateTime.now())) {
              return 'Giờ kết thúc phải sau thời điểm hiện tại.';
            }
            return null;
          } on ApiFailure {
            return 'Kiểm tra lại ngày và giờ tạm ngưng.';
          }
        },
        description: row == null
            ? 'Chỉ tạm ngưng phòng hoặc đồ dùng đã chọn. Muốn nghỉ một buổi dịch vụ, mở buổi đó và chọn Ngừng nhận thêm khách. Chưa có thao tác nghỉ toàn hộ.'
            : '${_blockName(row)} · ${_blockLocation(row)}',
        referenceTitles: {
          if (row == null && widget.blockTarget != null)
            widget.blockTarget!.$1: widget.blockTarget!.$2['title'].toString(),
        },
        confirm: (c, input, labels) => _reviewBreak(c, input, row, labels),
        action: 'Lưu lịch tạm ngưng',
      );
      if (result != null && mounted) showSaved('Đã lưu lịch tạm ngưng.');
    }
  }

  Future<bool?> _reviewBreak(
    BuildContext context,
    Json input,
    Json? row,
    Map<String, String> labels,
  ) async {
    final start = localInstant(input, 'start');
    final end = input['indefinite'] == true ? null : localInstant(input, 'end');
    final room = (row?['roomId'] ?? input['roomId']) != null;
    final k = room ? 'roomId' : 'resourceId';
    final limit = DateTime.parse(start).add(const Duration(days: 30));
    final partial = end == null || DateTime.parse(end).isAfter(limit);
    final agenda = await widget.api.request(
      'GET',
      '/households/me/workspace/agenda',
      query: {
        k: row?[k] ?? input[k],
        'from': start,
        'to': partial ? limit.toIso8601String() : end,
      },
    );
    if (!context.mounted || widget.api.epoch != sessionEpoch) return false;
    final affected = <String, String>{
      for (final e in records(agenda['events']))
        if (e['bookingId'] != null &&
            e['kind'] != 'CHECK_OUT' &&
            ['PENDING', 'CONFIRMED'].contains(e['status']))
          e['bookingId'].toString():
              '${e['contact'] ?? 'Khách'} · ${e['title'] ?? 'Dịch vụ'} · ${hostDate(e['startsAt'])} · ${e['status'] == 'PENDING' ? 'Đang giữ chỗ' : 'Đã xác nhận'}',
    };
    final ids = {
      for (final e in records(agenda['events']))
        if (e['bookingId'] != null &&
            e['status'] == 'CONFIRMED' &&
            e['kind'] != 'CHECK_OUT')
          e['bookingId'],
    };
    return showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        scrollable: true,
        title: const Text('Kiểm tra ngày nghỉ'),
        content: Text(
          [
            labels[k] ?? (row == null ? 'Mục đã chọn' : _blockName(row)),
            _calendarWindow({'startsAt': start, 'endsAt': end}),
            if (!room) '${input['quantity']} món',
            'Lịch cho thấy ${ids.length} đơn đã xác nhận liên quan${partial ? ' trong 30 ngày đầu' : ''}.',
            ...affected.values,
            for (final hold in records(agenda['proposalHolds']))
              'Phương án đang giữ chỗ · ${hold['title'] ?? 'Dịch vụ'} · ${hostRange(hold)} · Hạn trả lời ${hostDate(hold['expiresAt'])}',
            if (affected.isNotEmpty) 'Chọn Quay lại để đổi thời gian nghỉ. Không tự hủy đơn hay hoàn tiền.',
            if (agenda['truncated'] == true) 'Danh sách chưa đầy đủ.',
            'Hệ thống kiểm tra lại toàn bộ thời gian khi lưu. Các đơn đã đặt và lượt giữ chỗ vẫn được bảo vệ.',
          ].join('\n'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(d, false),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(d, true),
            child: const Text('Xác nhận ngày nghỉ'),
          ),
        ],
      ),
    );
  }

  void showSaved(String message) =>
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));

  Future<void> remove(Json row) async {
    final block = tab == 2;
    final endpoint = '$calendarRoot/$kind/${row['id']}';
    final reason = await askReason(
      context,
      block ? 'Gỡ lịch tạm ngưng' : 'Lưu trữ đồ dùng',
      quickReasons: true,
      scrollable: true,
      description: block
          ? 'Phòng hoặc đồ dùng trở lại sử dụng. Lịch sử tạm ngưng vẫn được lưu.'
          : 'Đồ dùng sẽ ẩn khỏi danh sách đang sử dụng. Nếu đã xếp vào lịch, hãy kiểm tra lịch trước.',
    );
    if (reason == null || !mounted || widget.api.epoch != sessionEpoch) return;
    try {
      await widget.api.request(
        'DELETE',
        endpoint,
        body: {'expectedToken': row['token'], 'reason': reason},
      );
      if (mounted) {
        setState(load);
        showSaved(block ? 'Đã gỡ lịch tạm ngưng.' : 'Đã lưu trữ đồ dùng.');
      }
    } catch (error) {
      if (mounted) {
        showDialog<void>(
          context: context,
          builder: (_) => AlertDialog(content: ErrorPanel(error)),
        );
      }
    }
  }

  String get addLabel =>
      ['Tạo buổi phục vụ', 'Thêm đồ dùng', 'Báo ngày nghỉ'][tab];

  @override
  Widget build(BuildContext context) => _CalendarAccess(
    api: widget.api,
    epoch: sessionEpoch,
    page: () => buildPage(context),
  );

  Future<void> bookingPreference() async {
    final path =
        '$calendarRoot/services/${widget.serviceId}/booking-preference';
    try {
      final current = await widget.api.request('GET', path);
      if (!mounted) return;
      final choice = await showDialog<bool>(
        context: context,
        builder: (dialog) => SimpleDialog(
          title: const Text('Chế độ đặt cho lịch mới'),
          children: [
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 24, vertical: 8),
              child: Text(
                'Lịch hiện có giữ chế độ đang dùng. Bạn có thể chọn riêng khi mở từng buổi phục vụ.',
              ),
            ),
            SimpleDialogOption(
              onPressed: () => Navigator.pop(dialog, false),
              child: Text(
                current['instantBooking'] == true
                    ? 'Cần hộ xác nhận'
                    : '✓ Cần hộ xác nhận',
              ),
            ),
            SimpleDialogOption(
              onPressed: () => Navigator.pop(dialog, true),
              child: Text(
                current['instantBooking'] == true
                    ? '✓ Đặt ngay và thanh toán'
                    : 'Đặt ngay và thanh toán',
              ),
            ),
          ],
        ),
      );
      if (!mounted || choice == null || choice == current['instantBooking']) {
        return;
      }
      await widget.api.request('PUT', path, body: {'instantBooking': choice});
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã cập nhật chế độ đặt cho lịch mới.')),
        );
      }
    } catch (error) {
      if (mounted) {
        await showDialog<void>(
          context: context,
          builder: (dialog) => AlertDialog(
            title: const Text('Chưa cập nhật được chế độ đặt'),
            content: ErrorPanel(error),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialog),
                child: const Text('Đóng'),
              ),
            ],
          ),
        );
      }
    }
  }

  Widget buildPage(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.serviceTitle ?? 'Lịch phục vụ'),
      actions: [
        if (widget.serviceId != null)
          IconButton(
            tooltip: 'Chế độ đặt cho lịch mới',
            onPressed: bookingPreference,
            icon: const Icon(Icons.settings_outlined),
          ),
        IconButton(
          tooltip: 'Tải lại lịch',
          onPressed: () => setState(load),
          icon: const Icon(Icons.refresh),
        ),
        PopupMenuButton<bool>(
          tooltip: 'Tùy chọn danh sách',
          onSelected: (_) => setState(() {
            history = !history;
            page = 1;
            load();
          }),
          itemBuilder: (_) => [
            CheckedPopupMenuItem(
              value: true,
              checked: history,
              child: Text(tab == 2 ? 'Hiện lịch đã gỡ' : 'Hiện mục đã lưu trữ'),
            ),
          ],
        ),
      ],
    ),
    body: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.serviceId == null && !widget.onlyTab)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 6),
            child: SegmentedButton<int>(
              showSelectedIcon: false,
              segments: const [
                ButtonSegment(value: 0, label: Text('Buổi phục vụ')),
                ButtonSegment(value: 1, label: Text('Đồ dùng')),
                ButtonSegment(value: 2, label: Text('Ngày nghỉ')),
              ],
              selected: {tab},
              onSelectionChanged: (value) => setState(() {
                tab = value.first;
                page = 1;
                history = false;
                load();
              }),
            ),
          ),
        Expanded(
          child: FutureBuilder<Json>(
            key: ValueKey(kind),
            future: future,
            builder: (context, snapshot) => ListView(
              key: PageStorageKey(kind),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                if (tab == 1)
                  TextField(
                    controller: resourceSearch,
                    maxLength: 100,
                    textInputAction: TextInputAction.search,
                    onSubmitted: (_) => searchResources(),
                    decoration: InputDecoration(
                      labelText: 'Tên hoặc mã đồ dùng',
                      counterText: '',
                      suffixIcon: IconButton(
                        tooltip: 'Tìm đồ dùng',
                        onPressed: searchResources,
                        icon: const Icon(Icons.search),
                      ),
                    ),
                  ),
                if (tab != 1)
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    children: [
                      if (tab == 0)
                        OutlinedButton.icon(
                          onPressed: filterPlace,
                          icon: const Icon(Icons.place_outlined, size: 18),
                          label: Text(
                            placeFilter?['title']?.toString() ??
                                'Tất cả nơi đón khách',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      OutlinedButton.icon(
                        onPressed: range,
                        icon: const Icon(Icons.date_range_outlined, size: 18),
                        label: Text(
                          '${from.day}/${from.month} – ${to.day}/${to.month}${from.year != to.year ? '/${to.year}' : ''}',
                        ),
                      ),
                    ],
                  ),
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: FilledButton.icon(
                    onPressed: () => edit(null),
                    icon: const Icon(Icons.add),
                    label: Text(addLabel),
                  ),
                ),
                if (history)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: _CalendarLine(
                      Icons.history,
                      tab == 2
                          ? 'Đang hiện cả lịch đã gỡ'
                          : 'Đang hiện cả mục đã lưu trữ',
                    ),
                  ),
                ...entries(snapshot),
              ],
            ),
          ),
        ),
      ],
    ),
  );

  List<Widget> entries(AsyncSnapshot<Json> snapshot) {
    if (snapshot.connectionState != ConnectionState.done) {
      return const [
        Padding(
          padding: EdgeInsets.symmetric(vertical: 24),
          child: Column(
            children: [
              CircularProgressIndicator(),
              SizedBox(height: 12),
              Text('Đang tải danh sách…'),
            ],
          ),
        ),
      ];
    }
    if (snapshot.hasError) {
      return [ErrorPanel(snapshot.error!, retry: () => setState(load))];
    }
    final data = snapshot.data ?? {};
    final rows = records(data['items']);
    return [
      if (rows.isEmpty)
        EmptyPanel(switch (tab) {
          1 => 'Chưa có đồ dùng. Thêm xe, thuyền hoặc dụng cụ để chọn khi sắp lịch.',
          2 =>
            'Không có phòng hoặc đồ dùng tạm ngưng trong những ngày đã chọn.',
          _ when placeFilter != null =>
            'Điểm này chưa có buổi phục vụ trong những ngày đã chọn.',
          _ => 'Chưa có buổi phục vụ trong những ngày đã chọn.',
        }),
      for (final row in rows)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: entryCard(row, onTap: () => openEntry(row)),
        ),
      if ((data['total'] as num? ?? 0) > 20 || page > 1)
        PageButtons(
          page: page,
          total: (data['total'] as num? ?? 0).toInt(),
          onPage: (value) => setState(() {
            page = value;
            load();
          }),
        ),
    ];
  }

  Widget entryCard(Json row, {VoidCallback? onTap}) {
    if (tab == 0) {
      final count = row['personCapacity'];
      final state = calendarSlotState(row);
      return _CalendarCard(
        title: _slotPlace(row),
        icon: Icons.place_outlined,
        state: state,
        highlighted: state == 'Đang nhận đặt chỗ',
        onTap: onTap,
        lines: [
          _CalendarLine(Icons.local_activity_outlined, _slotService(row)),
          if (hostScheduleLabel(row['visibility']) case final String label)
            Text(
              label,
              style: hostNote.copyWith(
                color: hostScheduleTone(row['visibility']),
              ),
            ),
          _CalendarLine(Icons.schedule, _calendarWindow(row)),
          if (count != null)
            _CalendarLine(Icons.people_outline, 'Tối đa $count khách'),
        ],
      );
    }
    if (tab == 1) {
      return _CalendarCard(
        title: _equipmentName(row),
        icon: Icons.inventory_2_outlined,
        state: row['archivedAt'] == null ? null : 'Đã lưu trữ',
        onTap: onTap,
        lines: [
          _CalendarLine(Icons.people_outline, _equipmentCapacity(row)),
          _CalendarLine(Icons.place_outlined, _usageLocations(row)),
        ],
      );
    }
    final room = row['roomId'] != null;
    final quantity = row['quantity'];
    return _CalendarCard(
      title: _blockName(row),
      icon: room ? Icons.hotel_outlined : Icons.inventory_2_outlined,
      state: _blockState(row),
      onTap: onTap,
      lines: [
        _CalendarLine(Icons.place_outlined, _blockLocation(row)),
        _CalendarLine(Icons.schedule, _calendarWindow(row)),
        if (!room && quantity != null)
          _CalendarLine(Icons.remove_circle_outline, 'Tạm ngưng $quantity món'),
        if (_calendarName(row['reason']) case final reason?)
          _CalendarLine(Icons.notes, reason),
      ],
    );
  }

  Future<void> openEntry(Json row) async {
    if (tab == 0) {
      await edit(row);
      return;
    }
    final block = tab == 2;
    final readOnly = row['archivedAt'] != null || row['releasedAt'] != null;
    final card = entryCard(row);
    final action = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (context) => _CalendarAccess(
          api: widget.api,
          epoch: sessionEpoch,
          page: () => Scaffold(
            appBar: AppBar(
              title: Text(block ? 'Lịch tạm ngưng' : 'Thông tin đồ dùng'),
            ),
            body: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                card,
                if (!block)
                  OutlinedButton.icon(
                    icon: const Icon(Icons.event),
                    label: const Text('Xem lịch và số lượng sử dụng'),
                    onPressed: () => Navigator.push<void>(
                      context,
                      MaterialPageRoute(
                        builder: (_) => Scaffold(
                          appBar: AppBar(title: Text(_equipmentName(row))),
                          body: HostAgendaPage(
                            api: widget.api,
                            resourceId: row['id'].toString(),
                            resourceTitle: _equipmentName(row),
                          ),
                        ),
                      ),
                    ),
                  ),
                if (records(row['uses']).isNotEmpty) ...[
                  const SizedBox(height: 20),
                  Text(
                    'Các lịch có dùng đồ này',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  for (final use in records(row['uses']))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.place_outlined),
                      title: Text(_slotPlace(use)),
                      subtitle: Text(_slotService(use)),
                      trailing: use['placeId'] == null
                          ? null
                          : const Icon(Icons.chevron_right),
                      onTap: use['placeId'] == null
                          ? null
                          : () => Navigator.of(context).push<void>(
                              MaterialPageRoute(
                                builder: (_) => CalendarPage(
                                  api: widget.api,
                                  initialPlaceId: use['placeId'].toString(),
                                  initialPlaceTitle: _slotPlace(use),
                                ),
                              ),
                            ),
                    ),
                ],
                if ((block ? null : _calendarName(row['supplyContact']))
                    case final contact?) ...[
                  const SizedBox(height: 12),
                  _CalendarLine(Icons.call_outlined, contact),
                ],
                if (!readOnly) ...[
                  const SizedBox(height: 20),
                  FilledButton.icon(
                    onPressed: () => Navigator.pop(context, 'edit'),
                    icon: const Icon(Icons.edit_outlined),
                    label: Text(block ? 'Sửa lịch tạm ngưng' : 'Sửa đồ dùng'),
                  ),
                  OutlinedButton(
                    onPressed: () => Navigator.pop(context, 'remove'),
                    child: Text(
                      block ? 'Gỡ lịch tạm ngưng' : 'Lưu trữ đồ dùng',
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
    if (!mounted || widget.api.epoch != sessionEpoch) return;
    if (action == 'edit') await edit(row);
    if (action == 'remove') await remove(row);
  }
}

String _blockState(Json row) {
  if (row['releasedAt'] != null) return 'Đã gỡ';
  final now = DateTime.now().toUtc();
  final end = DateTime.tryParse(row['endsAt']?.toString() ?? '');
  if (end != null && !end.isAfter(now)) return 'Đã hết thời gian';
  final start = DateTime.tryParse(row['startsAt']?.toString() ?? '');
  return start != null && start.isAfter(now)
      ? 'Sắp tạm ngưng'
      : 'Đang tạm ngưng';
}

class _CalendarLine extends StatelessWidget {
  const _CalendarLine(this.icon, this.text);

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Icon(icon, size: 16, color: colors.onSurfaceVariant),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(text, style: TextStyle(color: colors.onSurfaceVariant)),
          ),
        ],
      ),
    );
  }
}

class _CalendarCard extends StatelessWidget {
  const _CalendarCard({
    required this.title,
    required this.icon,
    required this.lines,
    this.state,
    this.highlighted = false,
    this.onTap,
  });

  final String title;
  final IconData icon;
  final List<Widget> lines;
  final String? state;
  final bool highlighted;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context), colors = theme.colorScheme;
    return Card(
      margin: EdgeInsets.zero,
      elevation: 0,
      clipBehavior: Clip.antiAlias,
      color: colors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: colors.outlineVariant),
      ),
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: colors.primaryContainer,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(7),
                      child: Icon(
                        icon,
                        size: 20,
                        color: colors.onPrimaryContainer,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  if (onTap != null) const Icon(Icons.chevron_right),
                ],
              ),
              const SizedBox(height: 6),
              ...lines,
              if (state case final status?) ...[
                const SizedBox(height: 9),
                DecoratedBox(
                  decoration: BoxDecoration(
                    color: highlighted
                        ? colors.primaryContainer
                        : colors.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 4,
                    ),
                    child: Text(
                      status,
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: highlighted
                            ? colors.onPrimaryContainer
                            : colors.onSurfaceVariant,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

String calendarStatus(dynamic value) =>
    const {
      'DRAFT': 'Lịch nháp — chưa mở bán',
      'OPEN': 'Đang nhận đặt chỗ',
      'CLOSED': 'Đã đóng',
      'CANCELLED': 'Đã hủy',
      'CONFIRMED': 'Hộ đã sẵn sàng phục vụ',
      'AWAITING_CONFIRMATION': 'Hộ chưa xác nhận sẵn sàng',
      'UNAVAILABLE': 'Chưa sẵn sàng',
    }[value] ??
    'Chưa rõ trạng thái';

class CalendarSlotPage extends StatefulWidget {
  const CalendarSlotPage({super.key, required this.api, required this.id});
  final TourismApi api;
  final String id;
  @override
  State<CalendarSlotPage> createState() => _CalendarSlotPageState();
}

class _CalendarSlotPageState extends State<CalendarSlotPage>
    with RefreshOnChanges<CalendarSlotPage> {
  late final int sessionEpoch = widget.api.epoch;
  late Future<Json> future;
  String get path => '$calendarRoot/slots/${widget.id}';
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'availability'}, () async {
      setState(load);
      await future;
    });
  }

  void load() {
    if (!widget.api.isHousehold) {
      future = Future.value({'slot': {}});
      return;
    }
    future = widget.api.request('GET', path);
  }

  Future<void> safe(Future<void> Function() work) async {
    try {
      await work();
    } catch (error) {
      if (mounted) {
        showDialog<void>(
          context: context,
          builder: (_) => AlertDialog(content: ErrorPanel(error)),
        );
      }
    }
  }

  Future<void> openSales(Json slot) async {
    final available = await publishedCalendarOffers(
      widget.api,
      slot['serviceId'].toString(),
    );
    if (!mounted || widget.api.epoch != sessionEpoch) return;
    final current = records(slot['offers']);
    final approvedIds = available
        .map((offer) => offer['id'].toString())
        .toSet();
    final enabled = current
        .where(
          (offer) =>
              offer['isEnabled'] == true &&
              approvedIds.contains(offer['offerId'].toString()),
        )
        .map((offer) => offer['offerId'].toString())
        .toSet();
    if (current.isNotEmpty && enabled.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Hãy bật ít nhất một cách đặt hợp lệ trong Giá và cách khách đặt.',
            ),
          ),
        );
      }
      return;
    }
    final selected = available
        .where(
          (offer) =>
              enabled.isEmpty || enabled.contains(offer['id'].toString()),
        )
        .toList();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Mở bán buổi phục vụ'),
        scrollable: true,
        content: Text(
          [
            hostRange(slot),
            'Tối đa ${slot['personCapacity']} khách',
            for (final offer in selected)
              "${offer['name']} · ${householdPrice({...offer, 'unitPriceVnd': current.where((item) => item['offerId'] == offer['id']).firstOrNull?['priceOverrideVnd'] ?? offer['unitPriceVnd']})}",
            'Xác nhận đã chuẩn bị đủ đồ dùng và sẵn sàng phục vụ theo giá trên?',
          ].join('\n'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Để sau'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Mở bán ngay'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted || widget.api.epoch != sessionEpoch) {
      return;
    }
    final offers = [
      for (final old in current)
        if (!selected.any(
          (offer) => offer['id'].toString() == old['offerId'].toString(),
        ))
          {...old, 'isEnabled': false},
      for (final offer in selected)
        {
          'offerId': offer['id'],
          'isEnabled': true,
          'priceOverrideVnd': current
              .where(
                (old) => old['offerId'].toString() == offer['id'].toString(),
              )
              .firstOrNull?['priceOverrideVnd'],
        },
    ];
    await widget.api.request(
      'PUT',
      path,
      body: {
        ...calendarConfiguration(slot),
        'visibility': 'PUBLIC',
        'salesStatus': 'OPEN',
        'readinessStatus': 'CONFIRMED',
        'offers': offers,
        'expectedToken': slot['token'],
        'reason': 'Hộ xác nhận sẵn sàng phục vụ và mở bán khung giờ',
      },
    );
    if (mounted && widget.api.epoch == sessionEpoch) setState(load);
  }

  Future<void> form(
    String title,
    Json slot,
    List<FieldSpec> fields,
    Json initial,
    Json Function(Json) configuration,
  ) async {
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          hostTools: true,
          title: title,
          action: 'Lưu thay đổi',
          fields: [...fields, calendarReason],
          initial: initial,
          description: '${_slotService(slot)} · ${_slotPlace(slot)}',
          emptyReferenceAction: (context, key) => key != 'resourceId'
              ? null
              : FilledButton(
                  onPressed: () => Navigator.push<void>(
                    context,
                    MaterialPageRoute(
                      builder: (_) =>
                          CalendarPage(api: widget.api, initialTab: 1),
                    ),
                  ),
                  child: const Text('Đến trang quản lý thiết bị'),
                ),
          save: (input) => widget.api.request(
            'PUT',
            path,
            body: {
              ...calendarConfiguration(slot),
              ...configuration(input),
              'expectedToken': slot['token'],
              'reason': input['reason'],
            },
          ),
        ),
      ),
    );
    if (result != null && mounted) setState(load);
  }

  Future<void> settings(Json slot) => form(
    'Sửa buổi phục vụ',
    slot,
    [
      ...calendarTimeFields,
      const FieldSpec(
        'personCapacity',
        'Số khách tối đa',
        kind: InputKind.integer,
        required: true,
        min: 1,
        max: 100000,
      ),
      const FieldSpec(
        'visibility',
        'Hiển thị',
        kind: InputKind.choice,
        required: true,
        choices: {'PUBLIC': 'Theo lịch đã mở', 'PRIVATE': 'Lịch phát sinh'},
        advanced: true,
      ),
      const FieldSpec(
        'readinessStatus',
        'Sẵn sàng phục vụ — hộ tự xác nhận',
        kind: InputKind.choice,
        required: true,
        choices: {
          'AWAITING_CONFIRMATION': 'Hộ chưa xác nhận sẵn sàng',
          'CONFIRMED': 'Hộ xác nhận đã sẵn sàng',
          'UNAVAILABLE': 'Chưa sẵn sàng',
        },
        advanced: true,
      ),
      const FieldSpec(
        'instantBooking',
        'Cho khách đặt ngay và thanh toán',
        kind: InputKind.toggle,
      ),
      const FieldSpec(
        'readinessNote',
        'Ghi chú sẵn sàng',
        kind: InputKind.paragraph,
        maxLength: 1000,
        advanced: true,
      ),
    ],
    {...slot, ...timeInitial(slot)},
    (input) => {
      'startsAt': localInstant(input, 'start'),
      'endsAt': localInstant(input, 'end'),
      'personCapacity': input['personCapacity'],
      'instantBooking': input['instantBooking'] == true,
      'visibility': input['visibility'],
      'readinessStatus': input['readinessStatus'],
      'readinessNote': input['readinessNote'],
    },
  );
  Future<void> offer(Json slot, [Json? current]) async {
    final data = await widget.api.request(
      'GET',
      '/households/me/services/${slot['serviceId']}',
    );
    if (!mounted) return;
    final offers = records(data['offers']);
    await form(
      'Cách đặt theo lịch',
      slot,
      [
        FieldSpec(
          'offerId',
          'Cách khách đặt và tính tiền',
          readOnly: current != null,
          kind: InputKind.choice,
          required: true,
          choices: {
            for (final o in offers) o['id'] as String: o['name'] as String,
          },
        ),
        const FieldSpec(
          'isEnabled',
          'Nhận khách theo cách này',
          kind: InputKind.toggle,
        ),
        const FieldSpec(
          'priceOverrideVnd',
          'Giá riêng buổi này (đồng)',
          kind: InputKind.integer,
          hint: 'Để trống để dùng giá hiện hành của dịch vụ.',
        ),
      ],
      current ?? {'isEnabled': true},
      (input) => {
        'offers': [
          ...records(slot['offers'])
              .where((o) => o['offerId'] != input['offerId']),
          {
            'offerId': input['offerId'],
            'isEnabled': input['isEnabled'] ?? false,
            'priceOverrideVnd': input['priceOverrideVnd'],
          },
        ],
      },
    );
  }

  Future<void> changePrice(Json slot, Json current) async {
    final servicePath = '/households/me/services/${slot['serviceId']}';
    final service = await widget.api.request('GET', servicePath);
    if (!mounted) return;
    final method = records(service['offers'])
        .where((row) => row['id'] == current['offerId'])
        .firstOrNull;
    if (method == null) return;
    if (method['mealMode'] == 'MENU' && current['priceOverrideVnd'] == null) {
      await Navigator.push<void>(
        context,
        MaterialPageRoute(
          builder: (_) => ResourceDetail(
            api: widget.api,
            kind: ResourceKind.service,
            id: slot['serviceId'].toString(),
          ),
        ),
      );
      if (mounted) setState(load);
      return;
    }
    final defaultPrice = (method['unitPriceVnd'] as num).toInt();
    final slotPrice =
        (current['priceOverrideVnd'] as num?)?.toInt() ?? defaultPrice;
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      builder: (context) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            title: const Text('Đổi giá buổi này'),
            subtitle: Text(
              "Buổi này · ${householdPrice({...method, 'unitPriceVnd': slotPrice})}",
            ),
            leading: const Icon(Icons.event_outlined),
            onTap: () => Navigator.pop(context, 'slot'),
          ),
          ListTile(
            title: const Text('Đổi giá mặc định của dịch vụ'),
            subtitle: Text('Giá thường ngày · ${householdPrice(method)}'),
            leading: const Icon(Icons.sell_outlined),
            onTap: () => Navigator.pop(context, 'default'),
          ),
          const SizedBox(height: 16),
        ],
      ),
    );
    if (!mounted || choice == null) return;
    if (choice == 'slot') {
      await offer(slot, current);
      return;
    }
    final saved = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          hostTools: true,
          title: 'Đổi giá mặc định',
          action: 'Cập nhật giá',
          description: 'Áp dụng cho dịch vụ và các buổi dùng giá mặc định. Đơn đã đặt sử dụng giá đã chốt.',
          fields: const [
            FieldSpec(
              'unitPriceVnd',
              'Giá mặc định (đồng)',
              kind: InputKind.integer,
              required: true,
              min: 0,
              max: 999999999999999,
            ),
            calendarReason,
          ],
          initial: {'unitPriceVnd': defaultPrice},
          save: (input) => widget.api.request(
            'PATCH',
            '$servicePath/offers/${method['id']}/pricing',
            body: {...input, 'expectedToken': method['token']},
          ),
        ),
      ),
    );
    if (saved != null && mounted) setState(load);
  }

  Future<void> assignment(Json slot) async {
    await form(
      'Xếp thiết bị cho buổi phục vụ',
      slot,
      const [
        FieldSpec(
          'resourceId',
          'Thiết bị hoặc phương tiện',
          kind: InputKind.reference,
          required: true,
          source: ReferenceSource(
            '$calendarRoot/resources',
            subtitle: _equipmentCapacity,
          ),
        ),
        FieldSpec(
          'quantity',
          'Dành bao nhiêu món cho buổi này?',
          kind: InputKind.integer,
          required: true,
          min: 1,
          max: 100000,
        ),
        FieldSpec(
          'usageBasis',
          'Khách dùng như thế nào?',
          kind: InputKind.choice,
          required: true,
          choices: {
            'SHARED_ONCE': 'Mọi khách dùng chung trong buổi',
            'PER_PERSON': 'Tính theo số khách',
            'FIXED': 'Tính theo từng lượt đặt',
            'PER_UNIT': 'Tính theo số món khách đặt',
          },
        ),
        FieldSpec(
          'unitsRequired',
          'Cần bao nhiêu món cho mỗi phần?',
          kind: InputKind.integer,
          required: true,
          min: 1,
          max: 100000,
          hint: 'Tính theo khách, lượt đặt hoặc món đã chọn ở trên',
          showWhenKey: 'usageBasis',
          showWhenValue: {'PER_PERSON', 'FIXED', 'PER_UNIT'},
        ),
        FieldSpec(
          'preparationMinutes',
          'Chuẩn bị trước (phút)',
          kind: InputKind.integer,
          required: true,
          min: 0,
          max: 10080,
          advanced: true,
        ),
        FieldSpec(
          'cleanupMinutes',
          'Dọn dẹp sau (phút)',
          kind: InputKind.integer,
          required: true,
          min: 0,
          max: 10080,
          advanced: true,
        ),
      ],
      {
        'quantity': 1,
        'unitsRequired': 1,
        'usageBasis': 'SHARED_ONCE',
        'preparationMinutes': 0,
        'cleanupMinutes': 0,
      },
      (input) => {
        'assignments': [
          ...records(slot['assignments'])
              .where((a) => a['resourceId'] != input['resourceId']),
          {
            'resourceId': input['resourceId'],
            'quantity': input['quantity'],
            'allocationMode': input['usageBasis'] == 'SHARED_ONCE'
                ? 'SESSION_SHARED'
                : 'PER_BOOKING_QUOTA',
            'preparationMinutes': input['preparationMinutes'],
            'cleanupMinutes': input['cleanupMinutes'],
            'note': null,
            'rules': [
              for (final o in records(
                slot['offers'],
              ).where((o) => o['isEnabled'] == true))
                {
                  'offerId': o['offerId'],
                  'usageBasis': input['usageBasis'],
                  'unitsRequired': input['usageBasis'] == 'SHARED_ONCE'
                      ? input['quantity']
                      : input['unitsRequired'],
                  'maxPeoplePerUnit': null,
                },
            ],
          },
        ],
      },
    );
  }

  Future<void> copySlot(Json slot, Json names) async {
    final today = DateTime.now().toUtc().add(const Duration(hours: 7));
    final start = DateTime.utc(today.year, today.month, today.day);
    final previous = _localCalendarTime(slot['startsAt'])!;
    final minutes = _localCalendarTime(slot['endsAt'])!
        .difference(previous)
        .inMinutes;
    if (minutes < 1 || minutes > 10080) {
      throw const ApiFailure('INVALID_REQUEST');
    }
    int pattern = 0;
    final weekdays = <int>{previous.weekday};
    final day = await showModalBottomSheet<DateTime>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Chọn ngày cho buổi mới', style: hostHeading),
                const Text(
                  'Mỗi lần chỉ tạo một buổi sau khi bạn xem lại. Không lặp tự động.',
                ),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final (i, name) in [
                      'Mỗi ngày',
                      'Cuối tuần',
                      'Thứ trong tuần',
                    ].indexed)
                      ChoiceChip(
                        label: Text(name),
                        selected: pattern == i,
                        onSelected: (_) => update(() => pattern = i),
                      ),
                  ],
                ),
                if (pattern == 2)
                  Wrap(
                    spacing: 4,
                    children: [
                      for (int i = 1; i <= 7; i++)
                        FilterChip(
                          label: Text(i == 7 ? 'CN' : 'T${i + 1}'),
                          selected: weekdays.contains(i),
                          onSelected: (v) => update(
                            () => v ? weekdays.add(i) : weekdays.remove(i),
                          ),
                        ),
                    ],
                  ),
                const Text(
                  'Chọn một ngày gợi ý trong 14 ngày tới',
                  style: hostNote,
                ),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final d in List.generate(
                      14,
                      (i) => start.add(Duration(days: i + 1)),
                    ))
                      if (pattern == 0 ||
                          (pattern == 1 && d.weekday >= 6) ||
                          (pattern == 2 && weekdays.contains(d.weekday)))
                        ActionChip(
                          label: Text('${d.day}/${d.month}'),
                          onPressed: () => Navigator.pop(ctx, d),
                        ),
                  ],
                ),
                TextButton.icon(
                  icon: const Icon(Icons.calendar_today),
                  label: const Text('Chọn ngày khác'),
                  onPressed: () async {
                    final choice = await showDatePicker(
                      context: ctx,
                      initialDate: start.add(const Duration(days: 1)),
                      firstDate: start,
                      lastDate: DateTime(2099, 12, 31),
                    );
                    if (ctx.mounted && choice != null) {
                      Navigator.pop(
                        ctx,
                        DateTime.utc(choice.year, choice.month, choice.day),
                      );
                    }
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (!mounted || day == null || sessionEpoch != widget.api.epoch) return;
    await Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => CalendarPage(
          api: widget.api,
          onlyTab: true,
          serviceId: slot['serviceId'].toString(),
          serviceTitle: _slotService(slot),
          initialCalendarDay: day,
          initialPlaceId: slot['placeId']?.toString(),
          initialPlaceTitle: _slotPlace(slot),
          defaultDurationMinutes: minutes,
          startCreatingSlot: true,
          templateSlot: {...slot, 'names': names},
        ),
      ),
    );
    if (mounted) setState(load);
  }

  bool changingSales = false;

  Future<void> changeSales(
    Json slot,
    String action,
    String title,
    String description,
  ) async {
    if (changingSales) return;
    final reason = await askReason(
      context,
      title,
      description: description,
      scrollable: true,
      quickReasons: action != 'cancel',
    );
    if (reason == null ||
        !mounted ||
        widget.api.epoch != sessionEpoch ||
        changingSales) {
      return;
    }
    setState(() => changingSales = true);
    await safe(() async {
      await widget.api.request(
        action == 'archive' ? 'DELETE' : 'POST',
        action == 'archive' ? path : '$path/$action',
        body: {'expectedToken': slot['token'], 'reason': reason},
      );
      if (mounted) setState(load);
    });
    if (mounted) setState(() => changingSales = false);
  }

  @override
  Widget build(BuildContext context) => _CalendarAccess(
    api: widget.api,
    epoch: sessionEpoch,
    page: () => buildPage(context),
  );
  Widget buildPage(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Chi tiết buổi phục vụ'),
      actions: [
        IconButton(
          tooltip: 'Tải lại buổi phục vụ',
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
        if (snapshot.connectionState != ConnectionState.done ||
            !snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final data = snapshot.data!,
            slot = object(data['slot']),
            archived = slot['archivedAt'] != null,
            cancelled = slot['salesStatus'] == 'CANCELLED',
            open = slot['salesStatus'] == 'OPEN',
            slotState = calendarSlotState(slot),
            resources = object(data['resourceNames']),
            offers = object(data['offerNames']),
            now = DateTime.now().toUtc(),
            upcoming =
                DateTime.tryParse(slot['startsAt'].toString())?.isAfter(now) ??
                false,
            ended =
                !(DateTime.tryParse(slot['endsAt'].toString())?.isAfter(now) ??
                    true),
            occupied =
                (data['occupiedPeople'] as num? ?? 0) > 0 ||
                data['hasExclusiveReservation'] == true,
            immutable = archived || cancelled || changingSales;
        final canOpen =
            !immutable && upcoming && slot['visibility'] == 'PUBLIC' && !open;
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            _CalendarCard(
              title: _slotService(slot),
              icon: Icons.local_activity_outlined,
              state: slotState,
              highlighted: upcoming && open && !archived,
              lines: [
                if (hostScheduleLabel(slot['visibility'])
                    case final String label)
                  Text(
                    label,
                    style: hostNote.copyWith(
                      color: hostScheduleTone(slot['visibility']),
                    ),
                  ),
                _CalendarLine(Icons.place_outlined, _slotPlace(slot)),
                _CalendarLine(Icons.schedule, _calendarWindow(slot)),
                if (slot['personCapacity'] case final capacity?)
                  _CalendarLine(Icons.people_outline, 'Tối đa $capacity khách'),
                if (data['occupiedPeople'] case final count?)
                  _CalendarLine(
                    Icons.bookmark_outline,
                    '$count khách đang giữ chỗ hoặc đã đặt',
                  ),
              ],
            ),
            if (open && upcoming && !archived)
              SlotCapacity(
                key: ObjectKey(slot),
                api: widget.api,
                id: widget.id,
                slot: slot,
              ),
            if (data['hasExclusiveReservation'] == true &&
                slotState != 'Đã được đặt riêng')
              const Notice('Đã được đặt riêng.'),
            const SizedBox(height: 16),
            if (canOpen)
              FilledButton.icon(
                onPressed: () => safe(() => openSales(slot)),
                icon: const Icon(Icons.storefront_outlined),
                label: const Text('Mở nhận khách'),
              ),
            if (canOpen)
              OutlinedButton(
                onPressed: () => settings(slot),
                child: const Text('Sửa buổi và số khách tối đa'),
              )
            else if (!immutable)
              FilledButton(
                onPressed: () => settings(slot),
                child: const Text('Sửa buổi và số khách tối đa'),
              ),
            if (open && !archived && !ended)
              OutlinedButton(
                onPressed: changingSales
                    ? null
                    : () => changeSales(
                        slot,
                        'close',
                        'Đóng bán buổi phục vụ',
                        'Ngừng nhận đặt mới. Các đơn và giữ chỗ còn hạn vẫn được giữ.',
                      ),
                child: const Text('Ngừng nhận thêm khách'),
              ),
            if (open && !archived && !ended)
              const Text(
                'Ngừng nhận thêm vẫn giữ các đơn đã xác nhận và lượt giữ chỗ còn hạn.',
                style: hostNote,
              ),
            if (!archived &&
                !cancelled &&
                slot['serviceId'] != null &&
                slot['startsAt'] != null &&
                slot['endsAt'] != null)
              TextButton.icon(
                icon: const Icon(Icons.copy_outlined),
                label: const Text('Sao chép sang ngày khác'),
                onPressed: changingSales
                    ? null
                    : () => safe(() => copySlot(slot, resources)),
              ),
            ExpansionTile(
              title: const Text('Giá và cách khách đặt'),
              tilePadding: EdgeInsets.zero,
              children: [
                Text(
                  'Cách khách đặt',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                if (records(slot['offers']).isEmpty)
                  const Text('Chưa có cách đặt cho buổi phục vụ này.'),
                for (final o in records(slot['offers']))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    onTap: immutable
                        ? null
                        : () => safe(() => changePrice(slot, o)),
                    title: Text(
                      _calendarName(offers[o['offerId'].toString()]) ??
                          'Cách đặt chưa có tên',
                    ),
                    subtitle: Text(
                      '${o['isEnabled'] == true ? 'Đang bật' : 'Đã tắt'} · ${o['priceOverrideVnd'] is num ? (o['priceOverrideVnd'] == 0 ? 'Có giá riêng · xem cách tính' : 'Giá buổi này ${money((o['priceOverrideVnd'] as num).toInt())}') : 'Dùng giá mặc định'}',
                    ),
                    trailing: immutable
                        ? null
                        : const Icon(Icons.edit_outlined),
                  ),
                OutlinedButton(
                  onPressed: immutable ? null : () => safe(() => offer(slot)),
                  child: const Text('Chỉnh cách đặt'),
                ),
              ],
            ),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              initiallyExpanded: records(slot['assignments']).isNotEmpty,
              title: const Text('Đồ dùng và phương tiện'),
              children: [
                Text(
                  'Chỉ xếp khi buổi này cần đồ dùng',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const Text(
                  'Ví dụ thuyền, xe đạp hoặc áo phao. Món ăn được quản lý trong thực đơn của dịch vụ.',
                ),
                if (records(slot['assignments']).isEmpty)
                  const Text(
                    'Chưa xếp thiết bị. Có thể bỏ qua nếu buổi này không cần thiết bị.',
                  ),
                for (final a in records(slot['assignments']))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      '${_calendarName(resources[a['resourceId'].toString()]) ?? 'Đồ dùng chưa có tên'} · ${a['quantity']} món',
                    ),
                    subtitle: Text(
                      [
                        a['allocationMode'] == 'SESSION_SHARED'
                            ? 'Dùng chung trong buổi'
                            : 'Tính theo từng lượt đặt',
                        if ((a['preparationMinutes'] as num? ?? 0) > 0)
                          'Chuẩn bị ${a['preparationMinutes']} phút',
                        if ((a['cleanupMinutes'] as num? ?? 0) > 0)
                          'Dọn ${a['cleanupMinutes']} phút',
                      ].join(' · '),
                    ),
                    trailing: IconButton(
                      tooltip: 'Bỏ đồ dùng khỏi buổi',
                      onPressed: immutable
                          ? null
                          : () => form(
                              'Bỏ đồ dùng khỏi buổi',
                              slot,
                              [],
                              {},
                              (_) => {
                                'assignments': records(slot['assignments'])
                                    .where(
                                      (item) =>
                                          item['resourceId'] != a['resourceId'],
                                    )
                                    .toList(),
                              },
                            ),
                      icon: const Icon(Icons.remove_circle_outline),
                    ),
                  ),
                OutlinedButton.icon(
                  onPressed: immutable ? null : () => assignment(slot),
                  icon: const Icon(Icons.add),
                  label: const Text('Xếp đồ dùng cho buổi'),
                ),
              ],
            ),
            if (!archived) ...[
              const SizedBox(height: 20),
              Text(
                'Quản lý lịch',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              if (!cancelled && upcoming)
                OutlinedButton(
                  onPressed: changingSales || occupied
                      ? null
                      : () => changeSales(
                          slot,
                          'cancel',
                          'Hủy buổi phục vụ',
                          'Hủy vĩnh viễn buổi phục vụ và giải phóng đồ dùng. Chỉ thực hiện được khi chưa có đơn hoặc giữ chỗ còn hiệu lực.',
                        ),
                  child: const Text('Hủy buổi phục vụ'),
                ),
              TextButton(
                onPressed: changingSales || occupied || (open && !ended)
                    ? null
                    : () => changeSales(
                        slot,
                        'archive',
                        'Lưu trữ buổi phục vụ',
                        'Ẩn khỏi danh sách đang quản lý, giữ trạng thái bán cũ và lịch sử. Đồ dùng còn phân bổ được giải phóng.',
                      ),
                child: const Text('Lưu trữ buổi phục vụ'),
              ),
              if (occupied)
                const Notice(
                  'Đang có cam kết hoặc giữ chỗ. Có thể đóng bán, nhưng cần xử lý cam kết trước khi hủy hoặc lưu trữ.',
                ),
              if (open && !ended && !occupied)
                const Notice(
                  'Đóng bán trước khi lưu trữ buổi phục vụ chưa kết thúc.',
                ),
            ],
          ],
        );
      },
    ),
  );
}

// Details are requested on demand. The agenda's remaining field is only
// nominal capacity, and may ignore resource quotas and exclusive reservations.
class SlotCapacity extends StatefulWidget {
  const SlotCapacity({
    super.key,
    required this.api,
    required this.id,
    this.slot,
  });
  final TourismApi api;
  final String id;
  final Json? slot;
  @override
  State<SlotCapacity> createState() => _SlotCapacityState();
}

class _SlotCapacityState extends State<SlotCapacity> {
  late Future<List<String>> info = load();
  Future<List<String>> load() async {
    final api = widget.api, epoch = api.epoch;
    final lines = <String>[];
    Json? slot = widget.slot;
    if (slot == null) {
      final detail = await api.request(
        'GET',
        '$calendarRoot/slots/${widget.id}',
      );
      slot = object(detail['slot']);
      if (detail['occupiedPeople'] case final num n) {
        lines.add('$n khách đã đặt hoặc đang giữ chỗ');
      }
    }
    if (slot['bookability'] == 'EXCLUSIVE_BOOKED') {
      if (widget.slot == null) lines.add('Đã được đặt riêng.');
      return lines;
    }
    if (slot['remaining'] case final num remaining) {
      if (slot['bookability'] == 'AVAILABLE') {
        final seats = slot['remainingSeats'] ?? remaining;
        lines.add('Còn $seats chỗ.');
        if (seats != remaining)
          lines.add('Có thể đặt tối đa $remaining khách mỗi đơn.');
      }
      return lines;
    }
    if (slot['salesStatus'] == 'OPEN' &&
        DateTime.tryParse("${slot['startsAt']}")?.isAfter(DateTime.now()) ==
            true) {
      for (int i = 1; api.epoch == epoch && mounted; i++) {
        final data = await api.request(
          'GET',
          "/public/services/${slot['serviceId']}/slots",
          authenticated: false,
          query: {
            'from': slot['startsAt'],
            'to': slot['endsAt'],
            'pageSize': 100,
            'page': i,
            'participants': 1,
            'units': 1,
          },
        );
        final row = records(data['items'])
            .where((r) => r['id'] == widget.id)
            .firstOrNull;
        if (row != null) {
          if (records(row['offers'])
              .any((o) => o['unavailableReason'] == 'EXCLUSIVE_BOOKED'))
            return lines;
          if (row['remainingCapacity'] case final num n) {
            lines.add(
              n == 0
                  ? 'Hết chỗ theo lịch công khai'
                  : 'Còn tối đa $n chỗ tùy cách đặt và số khách mỗi đơn',
            );
          }
          return lines;
        }
        if (i * (data['pageSize'] as num? ?? 100) >=
            (data['total'] as num? ?? 0)) {
          break;
        }
      }
      lines.add('Chưa xác định được chỗ trống trên lịch công khai.');
    }
    return lines;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<String>>(
    future: info,
    builder: (c, s) {
      if (s.hasError) {
        return TextButton(
          onPressed: () => setState(() {
            info = load();
          }),
          child: const Text('Kiểm tra lại chỗ trống'),
        );
      }
      if (!s.hasData) return const LinearProgressIndicator();
      return Text(s.data!.join('\n'), style: hostNote);
    },
  );
}
