part of 'management.dart';

String catalogPrice(ResourceKind kind, Json data) {
  final root = object(data[kind.root]);
  if (kind == ResourceKind.service) {
    final prices = records(data['offers'])
        .where((r) => r['isActive'] == true)
        .map(householdPrice)
        .toSet();
    return prices.isEmpty
        ? 'Chưa có cách đặt đang bật'
        : prices.length == 1
        ? prices.first
        : '${prices.length} cách tính giá';
  }
  if (kind == ResourceKind.room) {
    if (root['nightlyPriceVnd'] case final num price) {
      return '${money(price.toInt())} / đêm';
    }
    return 'Chưa có giá';
  }
  final details = object(object(data['profile'])['details']);
  if(details['pricingMode']=='FIXED')return publicProductPrice(details);
  final price = details['referencePriceVnd'] ?? root['referencePriceVnd'];
  final unit = details['priceUnit'] ?? root['priceUnit'];
  return price is num
      ? 'Tham khảo · ${money(price.toInt())}${unit == null ? '' : ' / $unit'}'
      : 'Liên hệ để biết giá';
}

Future<List<Json>> _allRows(
  TourismApi api,
  String path, {
  bool public = false,
  Json query = const {},
}) async {
  final epoch = api.epoch;
  final rows = <Json>[];
  for (int page = 1; ; page++) {
    if (api.epoch != epoch || !api.isHousehold) {
      throw const ApiFailure('SESSION_CHANGED');
    }
    final data = await api.request(
      'GET',
      path,
      authenticated: !public,
      query: {...query, 'page': page, 'pageSize': 100},
    );
    final batch = records(data['items']);
    rows.addAll(batch);
    if (page * (data['pageSize'] as num? ?? 100) >=
        (data['total'] as num? ?? rows.length)) {
      return rows;
    }
    if (batch.isEmpty && !public) throw const ApiFailure('INVALID_RESPONSE');
  }
}

Future<List<Json>> _categories(TourismApi api) => _allRows(
  api,
  '/public/categories',
  public: true,
  query: {'kind': 'SERVICE'},
);

Future<List<Json>> loadHostCalendarCatalog(TourismApi api, String path) =>
    path == '/public/categories' ? _categories(api) : _allRows(api, path);

bool isHostMealService(Json row, Set<Object?> mealCategories) =>
    mealCategories.contains(
      object(row['profile'])['categoryId'] ??
          object(row['service'])['categoryId'],
    ) ||
    records(
      row['offers'],
    ).any((offer) => const {'MENU', 'HOST_CHOICE'}.contains(offer['mealMode']));
Future<Json> _categoryFor(TourismApi api, Object? id) async {
  try {
    return (await _categories(api)).where((c) => c['id'] == id).firstOrNull ??
        {};
  } on ApiFailure {
    return {};
  }
}

Future<String?> _categoryTitle(TourismApi api, Json profile) async {
  final id = profile['categoryId'] ?? at(profile, 'details.categoryId');
  if (id == null) return null;
  try {
    final rows = await _allRows(
      api,
      '/public/categories',
      public: true,
      query: {'kind': profile['categoryId'] == null ? 'PRODUCT' : 'SERVICE'},
    );
    return rows.where((c) => c['id'] == id).firstOrNull?['name'] as String?;
  } on ApiFailure {
    return null;
  }
}

class _ReviewPhotos extends StatefulWidget {
  const _ReviewPhotos({
    super.key,
    required this.api,
    required this.path,
    required this.revision,
    this.onAdd,
  });
  final VoidCallback? onAdd;
  final TourismApi api;
  final String path;
  final Object? revision;
  @override
  State<_ReviewPhotos> createState() => _ReviewPhotosState();
}

class _ReviewPhotosState extends State<_ReviewPhotos> {
  late Future<Json> photos = load();
  Future<Json> load() => widget.api.request(
    'GET',
    '${widget.path}/images',
    query: {'revisionId': widget.revision},
  );
  @override
  void didUpdateWidget(_ReviewPhotos old) {
    super.didUpdateWidget(old);
    if (old.revision != widget.revision) photos = load();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: photos,
    builder: (context, s) {
      if (s.hasError) {
        return ErrorPanel(
          s.error!,
          retry: () => setState(() {
            photos = load();
          }),
        );
      }
      if (!s.hasData) return const LinearProgressIndicator();
      final rows = records(s.data?['images']);
      if (rows.isEmpty) {
        if (widget.onAdd != null)
          return Material(
            color: hostTint,
            child: InkWell(
              onTap: widget.onAdd,
              child: const SizedBox(
                height: 128,
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.add_a_photo_outlined,
                        color: hostGreen,
                        size: 30,
                      ),
                      SizedBox(height: 8),
                      Text('Thêm ảnh giới thiệu', style: hostStrong),
                    ],
                  ),
                ),
              ),
            ),
          );
        return const Padding(
          padding: EdgeInsets.symmetric(vertical: 12),
          child: Text('Chưa có ảnh giới thiệu', style: hostNote),
        );
      }
      final urls = rows.map((r) => r['url']).whereType<String>().toList();
      if (urls.isEmpty) return const SizedBox.shrink();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Stack(
            children: [
              AspectRatio(
                aspectRatio: 16 / 9,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: PageView(
                    children: [
                      for (final url in urls)
                        ApiPhoto(
                          api: widget.api,
                          url: url,
                          width: double.infinity,
                        ),
                    ],
                  ),
                ),
              ),
              if (widget.onAdd != null)
                Positioned(
                  right: 8,
                  bottom: 8,
                  child: FilledButton.tonalIcon(
                    onPressed: widget.onAdd,
                    icon: const Icon(Icons.photo_camera_outlined, size: 18),
                    label: const Text('Đổi ảnh'),
                  ),
                ),
            ],
          ),
          if (urls.length > 1)
            Text('${urls.length} ảnh · Vuốt để xem thêm', style: hostNote),
        ],
      );
    },
  );
}

class HostCatalog extends StatefulWidget {
  const HostCatalog({super.key, required this.api, this.initialGroup = 0});
  final TourismApi api;
  final int initialGroup;
  @override
  State<HostCatalog> createState() => _HostCatalogState();
}

class _HostCatalogState extends State<HostCatalog>
    with RefreshOnChanges<HostCatalog> {
  static const groups = [
    'Tất cả',
    'Ăn uống',
    'Trải nghiệm',
    'Phòng ở',
    'Sản phẩm địa phương',
  ];
  static const kinds = [
    ResourceKind.service,
    ResourceKind.room,
    ResourceKind.product,
  ];
  late final epoch = widget.api.epoch;
  late Future<Json> future;
  late int group = widget.initialGroup;
  bool busy = false, filter = false;
  String q = '';
  bool get active =>
      mounted && epoch == widget.api.epoch && widget.api.isHousehold;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(
      widget.api,
      {'profiles', 'availability', 'householdWorkspace'},
      refresh,
      ready: () => !busy,
    );
  }

  void load() {
    future = read();
  }

  Future<void> refresh() async {
    if (!active) return;
    setState(load);
    try {
      await future;
    } on ApiFailure {
      /* displayed in the list */
    }
  }

  Future<Json> read() async {
    final h = await widget.api.request('GET', '/households/me');
    if (!active) throw const ApiFailure('SESSION_CHANGED');
    final data = await Future.wait([
      _categories(widget.api),
      for (final kind in kinds) _allRows(widget.api, kind.endpoint),
    ]);
    return {
      ...h,
      'categories': data.first,
      for (final (i, kind) in kinds.indexed) kind.path: data[i + 1],
    };
  }

  Future<void> visit(Widget page) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(builder: (_) => page),
    );
    await refresh();
  }

  Future<void> create(Json data, List<Json> categories) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      final food = categories.where((c) => c['code'] == 'CUISINE').firstOrNull;
      if (group == 1 && food == null)
        throw const ApiFailure('INVALID_SERVICE_CATEGORY');
      final type = group != 0
          ? group
          : await Navigator.of(context).push<int>(
              MaterialPageRoute(
                builder: (context) => Scaffold(
                  appBar: AppBar(title: const Text('Thêm mới')),
                  body: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      const Text(
                        'Nhà mình muốn phục vụ gì?',
                        style: hostHeading,
                      ),
                      const SizedBox(height: 16),
                      LayoutBuilder(
                        builder: (context, box) => Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: [
                            for (final (index, icon, description, tone)
                                in const [
                                  (
                                    1,
                                    Icons.restaurant_outlined,
                                    'Bữa cơm, món ăn',
                                    hostWarningTint,
                                  ),
                                  (
                                    2,
                                    Icons.park_outlined,
                                    'Tham quan, hoạt động',
                                    hostTint,
                                  ),
                                  (
                                    3,
                                    Icons.bed_outlined,
                                    'Lưu trú qua đêm',
                                    Color(0xffe5edf4),
                                  ),
                                  (
                                    4,
                                    Icons.local_mall_outlined,
                                    'Đặc sản địa phương',
                                    Color(0xffeee7ee),
                                  ),
                                ])
                              SizedBox(
                                width: (box.maxWidth - 10) / 2,
                                child: Card(
                                  clipBehavior: Clip.antiAlias,
                                  child: InkWell(
                                    onTap: index == 1 && food == null
                                        ? null
                                        : () => Navigator.pop(context, index),
                                    child: Padding(
                                      padding: const EdgeInsets.all(9),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.stretch,
                                        children: [
                                          Container(
                                            height: 82,
                                            decoration: BoxDecoration(
                                              color: tone,
                                              borderRadius:
                                                  BorderRadius.circular(12),
                                            ),
                                            child: Icon(
                                              icon,
                                              color: hostGreen,
                                              size: 37,
                                            ),
                                          ),
                                          Padding(
                                            padding: const EdgeInsets.fromLTRB(
                                              3,
                                              10,
                                              3,
                                              2,
                                            ),
                                            child: Text(
                                              index == 3
                                                  ? 'Phòng nghỉ'
                                                  : groups[index],
                                              style: hostStrong,
                                            ),
                                          ),
                                          Padding(
                                            padding: const EdgeInsets.symmetric(
                                              horizontal: 3,
                                            ),
                                            child: Text(
                                              index == 1 && food == null
                                                  ? 'Chưa có danh mục'
                                                  : description,
                                              style: hostNote,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
      if (!mounted || !active || type == null) return;
      final kind = type < 3
          ? ResourceKind.service
          : type == 3
          ? ResourceKind.room
          : ResourceKind.product;
      final others = categories.where((c) => c['code'] != 'CUISINE').toList();
      await _createContent(
        context,
        widget.api,
        kind,
        data,
        mealsOnly: type < 3 ? type == 1 : null,
        selected: type == 1
            ? food
            : type == 2 && others.length == 1
            ? others.single
            : null,
      );
      if (active) {
        q = '';
        filter = false;
        await refresh();
      }
    } catch (e) {
      if (mounted && active) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(displayError(e))));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, s) {
      if (!active) return const SizedBox.shrink();
      if (s.hasError) {
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            ErrorPanel(s.error!, retry: refresh),
            TextButton(
              onPressed: () => visit(HouseholdHome(api: widget.api)),
              child: const Text('Xem hồ sơ hộ'),
            ),
          ],
        );
      }
      if (!s.hasData) return const Center(child: CircularProgressIndicator());
      final data = s.data!,
          h = object(data['household']),
          categories = records(data['categories']);
      final approved =
          h['approvalStatus'] == 'APPROVED' && h['archivedAt'] == null;
      final meals = categories
          .where((c) => c['code'] == 'CUISINE')
          .map((e) => e['id'])
          .toSet();
      final rows = <(ResourceKind, Json, int)>[];
      for (final kind in kinds) {
        for (final row in records(data[kind.path])) {
          final g = kind == ResourceKind.room
              ? 3
              : kind == ResourceKind.product
              ? 4
              : isHostMealService(row, meals)
              ? 1
              : 2;
          if ((group == 0 || g == group) &&
              foldSearchText(titleOf(row)).contains(q)) {
            rows.add((kind, row, g));
          }
        }
      }
      if (group == 0) {
        final ordered = [
          for (var g = 1; g <= 4; g++) ...rows.where((r) => r.$3 == g),
        ];
        rows
          ..clear()
          ..addAll(ordered);
      }
      return RefreshIndicator(
        onRefresh: refresh,
        child: ListView.builder(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          itemCount: rows.length + 2,
          itemBuilder: (context, i) {
            if (i == 0) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${rows.length} mục',
                              style: hostFigure.copyWith(color: hostGreen),
                            ),
                            const Text('Đang quản lý', style: hostNote),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Tìm và lọc',
                        icon: Icon(filter ? Icons.close : Icons.search),
                        onPressed: () => setState(() {
                          filter = !filter;
                          q = '';
                        }),
                      ),
                      if (approved)
                        FilledButton.icon(
                          onPressed: busy
                              ? null
                              : () => create(data, categories),
                          icon: const Icon(Icons.add, size: 16),
                          label: Text(busy ? 'Đang mở…' : 'Thêm mới'),
                        ),
                    ],
                  ),
                  if (!approved)
                    const Notice('Hộ cần được duyệt trước khi thêm nội dung.'),
                  const SizedBox(height: 12),
                  if (filter) ...[
                    TextField(
                      decoration: const InputDecoration(
                        labelText: 'Tìm theo tên',
                        prefixIcon: Icon(Icons.search),
                      ),
                      onChanged: (v) => setState(() => q = foldSearchText(v)),
                    ),
                    Wrap(
                      children: [
                        for (final kind in kinds)
                          TextButton(
                            onPressed: () => visit(
                              ResourceList(api: widget.api, kind: kind),
                            ),
                            child: Text('Lọc ${kind.title.toLowerCase()}'),
                          ),
                      ],
                    ),
                  ],
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final (index, name) in groups.indexed)
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(index == 4 ? 'Sản phẩm' : name),
                              showCheckmark: false,
                              selected: group == index,
                              labelStyle: TextStyle(
                                color: group == index ? Colors.white : hostInk,
                                fontSize: 14,
                              ),
                              selectedColor: hostGreen,
                              backgroundColor: Colors.white,
                              side: BorderSide.none,
                              onSelected: (_) => setState(() => group = index),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  if (rows.isEmpty)
                    const EmptyPanel(
                      'Chưa có nội dung phù hợp. Chọn nhóm khác hoặc thêm mới.',
                    ),
                ],
              );
            }
            if (i > rows.length) {
              return Card(
                color: hostTint,
                child: ListTile(
                  leading: const Icon(
                    Icons.inventory_2_outlined,
                    color: hostGreen,
                  ),
                  title: const Text('Đồ dùng và phương tiện'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => visit(
                    CalendarPage(api: widget.api, initialTab: 1, onlyTab: true),
                  ),
                ),
              );
            }
            final (kind, row, g) = rows[i - 1];
            final root = object(row[kind.root]),
                p = object(row['profile']),
                pub = object(row['publishedProfile']),
                id = "${root['id']}";
            final editable =
                approved &&
                root['archivedAt'] == null &&
                root['supplyStatus'] != 'RETIRED';
            final state = root['archivedAt'] != null
                ? 'Đã lưu trữ'
                : switch (root['supplyStatus']) {
                    'COMING_SOON' => 'Sắp có',
                    'OUT_OF_SEASON' => 'Hết mùa',
                    'DISCONTINUED' || 'RETIRED' => 'Ngừng cung cấp',
                    'PAUSED' || 'SUSPENDED' => 'Tạm nghỉ',
                    _ => switch (p['status']) {
                      'DRAFT' => 'Bản nháp',
                      'PENDING' => 'Chờ duyệt',
                      'REJECTED' => 'Cần sửa thông tin',
                      _ =>
                        root['visibility'] == 'HIDDEN'
                            ? 'Đang ẩn'
                            : pub.isNotEmpty
                            ? 'Đã công khai'
                            : 'Xem trạng thái',
                    },
                  };
            void detail() =>
                visit(ResourceDetail(api: widget.api, kind: kind, id: id));
            final title = titleOf(row);
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (group == 0 && (i == 1 || rows[i - 2].$3 != g))
                  Padding(
                    padding: const EdgeInsets.only(top: 8, bottom: 8),
                    child: Text(
                      '${groups[g]} · ${rows.where((x) => x.$3 == g).length}',
                      style: hostStrong,
                    ),
                  ),
                Card(
                  clipBehavior: Clip.antiAlias,
                  margin: const EdgeInsets.only(bottom: 12),
                  child: InkWell(
                    onTap: detail,
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              HostThumbnail(
                                api: widget.api,
                                url: row['coverUrl'],
                                label: title,
                                icon: switch (g) {
                                  1 => Icons.restaurant_outlined,
                                  3 => Icons.bed_outlined,
                                  4 => Icons.shopping_basket_outlined,
                                  _ => Icons.park_outlined,
                                },
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(title, style: hostStrong),
                                    if (kind == ResourceKind.service &&
                                        rows
                                                .where(
                                                  (entry) =>
                                                      titleOf(entry.$2) ==
                                                      title,
                                                )
                                                .length >
                                            1)
                                      Text(
                                        records(row['offers'])
                                            .map((o) => o['name'])
                                            .join(' · '),
                                        style: hostNote,
                                      ),
                                    if (kind == ResourceKind.product &&
                                        at(p,'details.pricingMode') == 'FIXED' &&
                                        object(row['inventory']).isNotEmpty)
                                      Text(
                                        (object(row['inventory'])['availableMinor'] as num? ?? 0) > 0
                                          ? "Còn ${productQuantity(object(row['inventory'])['availableMinor'])} ${productUnitLabels[object(row['inventory'])['unit']]}"
                                          : 'Hết hàng',
                                        style: hostNote,
                                      )
                                    else if (productSupply[at(
                                          p,
                                          'details.availability',
                                        )]
                                        case final String supply)
                                      Text(supply, style: hostNote),
                                    Text(
                                      catalogPrice(kind, row),
                                      style: hostNote.copyWith(
                                        color: hostGreen,
                                        fontWeight: FontWeight.w500,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    _CatalogBadge(
                                      state,
                                      public: state == 'Đã công khai',
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(
                                Icons.chevron_right,
                                size: 19,
                                color: hostGreen,
                              ),
                            ],
                          ),
                          if (editable &&
                              kind == ResourceKind.room &&
                              pub.isNotEmpty)
                            Align(
                              alignment: Alignment.centerRight,
                              child: TextButton(
                                onPressed: () => visit(
                                  Scaffold(
                                    appBar: AppBar(title: Text(title)),
                                    body: HostAgendaPage(
                                      api: widget.api,
                                      roomId: id,
                                      roomTitle: title,
                                    ),
                                  ),
                                ),
                                child: const Text('Lịch phòng'),
                              ),
                            )
                          else if (editable &&
                              kind == ResourceKind.service) ...[
                            const Divider(height: 12, color: hostBorder),
                            Row(
                              children: [
                                Expanded(
                                  child:
                                      state == 'Đã công khai' &&
                                          root['supplyStatus'] == 'AVAILABLE' &&
                                          root['visibility'] == 'VISIBLE'
                                      ? _PublicSchedule(
                                          key: ValueKey((id, s.data)),
                                          api: widget.api,
                                          id: id,
                                        )
                                      : const SizedBox.shrink(),
                                ),
                                TextButton(
                                  onPressed: () async {
                                    await _openServiceCalendar(
                                      context,
                                      widget.api,
                                      id,
                                      pub.isEmpty ? p : pub,
                                    );
                                    await refresh();
                                  },
                                  child: const Text('Lịch'),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      );
    },
  );
}

class _CatalogBadge extends StatelessWidget {
  const _CatalogBadge(this.text, {required this.public});
  final String text;
  final bool public;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
    decoration: BoxDecoration(
      color: public ? hostTint : hostWarningTint,
      borderRadius: BorderRadius.circular(9),
    ),
    child: Text(
      text,
      style: hostNote.copyWith(
        fontSize: 12,
        color: public ? hostGreen : hostAmber,
      ),
    ),
  );
}

class _PublicSchedule extends StatefulWidget {
  const _PublicSchedule({
    super.key,
    required this.api,
    required this.id,
    this.detailed = false,
  });
  final bool detailed;
  final TourismApi api;
  final String id;
  @override
  State<_PublicSchedule> createState() => _PublicScheduleState();
}

class _PublicScheduleState extends State<_PublicSchedule> {
  late final result = load();
  Future<String> load() async {
    final from = DateTime.now().toUtc();
    final start = DateTime.fromMillisecondsSinceEpoch(
      from.millisecondsSinceEpoch ~/ 1000 * 1000,
      isUtc: true,
    );
    final rows = await _allRows(
      widget.api,
      '/public/services/${widget.id}/slots',
      public: true,
      query: {
        'from': start.toIso8601String(),
        'to': start.add(const Duration(days: 30)).toIso8601String(),
        'participants': 1,
        'units': 1,
      },
    );
    final future =
        rows
            .where(
              (r) =>
                  DateTime.tryParse("${r['startsAt']}")?.isAfter(from) == true,
            )
            .toList()
          ..sort(
            (a, b) =>
                a['startsAt'].toString().compareTo(b['startsAt'].toString()),
          );
    if (future.isEmpty) return 'Chưa có lịch trong 30 ngày';
    final next = future.first;
    final time = DateTime.parse(next['startsAt'])
        .toUtc()
        .add(const Duration(hours: 7));
    final when =
        '${time.day}/${time.month} · ${time.hour}:${time.minute.toString().padLeft(2, '0')}';
    final result = <String>['Buổi tới · $when'];
    if (widget.detailed) {
      final data = await widget.api.request(
        'GET',
        '$calendarRoot/slots/${next['id']}',
      );
      if (data['occupiedPeople'] != null)
        result.add("Đang giữ hoặc đã đặt: ${data['occupiedPeople']} khách");
    }
    result.add(
      next['available'] == true
          ? 'Còn ${next['remainingCapacity']} khách'
          : next['remainingCapacity'] == 0
          ? 'Đã hết chỗ'
          : 'Kiểm tra số khách tối thiểu',
    );
    return result.join('\n');
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<String>(
    future: result,
    builder: (c, s) => Text(
      s.hasError
          ? 'Mở lịch để kiểm tra tình trạng'
          : s.data ?? 'Đang xem lịch…',
      style: hostNote,
    ),
  );
}
