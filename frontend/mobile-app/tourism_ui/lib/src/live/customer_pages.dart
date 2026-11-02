part of 'app.dart';

Widget _publicTargetPage(TourismApi api, String type, String id) =>
    type == 'households'
    ? PublicHouseholdPage(api: api, id: id)
    : PublicDetail(
        api: api,
        kind: PublicKind.values.firstWhere((k) => k.path == type),
        id: id,
      );

Future<void> _toggleSaved(
  BuildContext context,
  TourismApi api,
  String type,
  String id,
) async {
  try {
    await api.saved.toggle(type, id);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            api.saved.contains(type, id)
                ? 'Đã lưu trên thiết bị này.'
                : 'Đã gỡ khỏi danh sách.',
          ),
        ),
      );
    }
  } catch (_) {
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Chưa lưu được. Kiểm tra quyền lưu trữ; danh sách tối đa 100 mục.',
          ),
        ),
      );
    }
  }
}

class _SavedButton extends StatelessWidget {
  const _SavedButton({required this.api, required this.type, required this.id});
  final TourismApi api;
  final String type, id;
  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: api.saved,
    builder: (context, _) => IconButton(
      tooltip: api.saved.contains(type, id)
          ? 'Gỡ khỏi Đã lưu'
          : 'Lưu trên thiết bị',
      onPressed: () => _toggleSaved(context, api, type, id),
      icon: Icon(
        api.saved.contains(type, id) ? Icons.favorite : Icons.favorite_border,
        color: uiGreen,
      ),
    ),
  );
}

Future<void> _sharePublic(
  BuildContext context,
  String type,
  String id,
  String title,
) async {
  final uri = publicShareUri(type, id, browserBase: kIsWeb ? Uri.base : null);
  if (uri == null) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Chưa có địa chỉ web công khai để chia sẻ.'),
      ),
    );
    return;
  }
  await Clipboard.setData(ClipboardData(text: '$title\n$uri'));
  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Đã sao chép liên kết mở đúng trang.')),
    );
  }
}

Future<void> _openExternal(
  BuildContext context,
  Uri uri,
  String fallback,
) async {
  var opened = false;
  try {
    opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
  } catch (_) {}
  if (!opened && context.mounted) {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Không mở được ứng dụng'),
        content: SelectableText(fallback),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Đóng'),
          ),
          TextButton(
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: fallback));
              if (dialogContext.mounted) Navigator.pop(dialogContext);
            },
            child: const Text('Sao chép'),
          ),
        ],
      ),
    );
  }
}

Future<void> _directions(BuildContext context, Json location) async {
  final uri = directionsUri(location);
  final address = [
    location['address'],
    location['locality'],
    location['directions'],
  ].whereType<String>().join('\n');
  if (uri != null) {
    return _openExternal(
      context,
      uri,
      address.isEmpty ? uri.toString() : address,
    );
  }
  await showDialog<void>(
    context: context,
    builder: (c) => AlertDialog(
      title: const Text('Chỉ dẫn đến điểm'),
      content: SelectableText(
        'Chưa có tọa độ lối vào.\n${address.isEmpty ? 'Liên hệ hộ để nhận chỉ dẫn.' : address}',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(c),
          child: const Text('Đóng'),
        ),
      ],
    ),
  );
}

class PublicHouseholdPage extends StatefulWidget {
  const PublicHouseholdPage({super.key, required this.api, required this.id});
  final TourismApi api;
  final String id;
  @override
  State<PublicHouseholdPage> createState() => _PublicHouseholdPageState();
}

class _PublicHouseholdPageState extends State<PublicHouseholdPage> {
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/households/${widget.id}',
      authenticated: false,
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Hộ dân'),
      actions: [
        _SavedButton(api: widget.api, type: 'households', id: widget.id),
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
        final data = snapshot.data!,
            h = object(data['household']),
            details = object(h['details']);
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              '${h['title']}',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            if (_strings(details['aliases']).isNotEmpty)
              Text('Còn gọi: ${_strings(details['aliases']).join(', ')}'),
            Text('${details['locality'] ?? 'Chưa cập nhật địa phương'}'),
            PublicGallery(
              api: widget.api,
              endpoint: '/public/households/${widget.id}/images',
            ),
            Text('${h['body'] ?? ''}'),
            for (final section in records(details['introductionSections'])) ...[
              const SizedBox(height: 12),
              Text(
                '${section['heading']}',
                style: const TextStyle(fontWeight: FontWeight.bold),
              ),
              Text('${section['text']}'),
            ],
            TextButton.icon(
              onPressed: () => _sharePublic(
                context,
                'households',
                widget.id,
                '${h['title']}',
              ),
              icon: const Icon(Icons.ios_share),
              label: const Text('Chia sẻ trang hộ'),
            ),
            _PublicInformation(
              api: widget.api,
              type: 'HOUSEHOLD',
              id: widget.id,
            ),
            _HouseholdContact(api: widget.api, householdId: widget.id),
            TextButton.icon(
              onPressed: () async {
                if (!widget.api.signedIn) {
                  await openAuthentication(context, widget.api);
                }
                if (context.mounted && widget.api.signedIn) {
                  await sendCustomerQuestion(
                    context,
                    widget.api,
                    householdId: widget.id,
                  );
                }
              },
              icon: const Icon(Icons.question_answer_outlined),
              label: const Text('Hỏi lịch riêng'),
            ),

            for (final kind in [
              PublicKind.service,
              PublicKind.room,
              PublicKind.place,
            ]) ...[
              const Divider(height: 32),
              Text(kind.title, style: Theme.of(context).textTheme.titleLarge),
              if (records(object(data[kind.path])['items']).isEmpty)
                const Text('Chưa có nội dung công khai.'),
              for (final row in records(object(data[kind.path])['items']))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(titleOf(row)),
                  subtitle: Text(
                    kind == PublicKind.place
                        ? 'Điểm phục vụ'
                        : 'Xem giá, điều kiện và lịch',
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => _push(
                    context,
                    PublicDetail(
                      api: widget.api,
                      kind: kind,
                      id: '${row['id']}',
                    ),
                  ),
                ),
              if ((object(data[kind.path])['total'] as num? ?? 0) > 20)
                TextButton(
                  onPressed: () => _push(
                    context,
                    HouseholdCatalogPage(
                      api: widget.api,
                      id: widget.id,
                      kind: kind,
                    ),
                  ),
                  child: const Text('Xem toàn bộ'),
                ),
            ],
            const Divider(),
            PublicReviewsPanel(api: widget.api, householdId: widget.id),
          ],
        );
      },
    ),
  );
}

class PublicHouseholdsPage extends StatefulWidget {
  const PublicHouseholdsPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<PublicHouseholdsPage> createState() => _PublicHouseholdsPageState();
}

class _PublicHouseholdsPageState extends State<PublicHouseholdsPage> {
  final search = TextEditingController();
  int page = 1;
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/households',
      authenticated: false,
      query: {
        'page': page,
        'pageSize': 20,
        if (search.text.trim().isNotEmpty) 'q': search.text.trim(),
      },
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Tìm hộ dân')),
    body: Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: TextField(
            controller: search,
            decoration: InputDecoration(
              labelText: 'Tên hộ, tên gọi khác, địa phương',
              suffixIcon: IconButton(
                tooltip: 'Tìm hộ',
                onPressed: () => setState(() {
                  page = 1;
                  load();
                }),
                icon: const Icon(Icons.search),
              ),
            ),
            onSubmitted: (_) => setState(() {
              page = 1;
              load();
            }),
          ),
        ),
        Expanded(
          child: FutureBuilder<Json>(
            future: future,
            builder: (context, s) {
              if (s.hasError) {
                return ErrorPanel(s.error!, retry: () => setState(load));
              }
              if (!s.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final data = s.data!;
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (records(data['items']).isEmpty)
                    const Text(
                      'Không tìm thấy hộ phù hợp. Thử tên hoặc địa phương khác.',
                    ),
                  for (final h in records(data['items']))
                    ListTile(
                      title: Text('${h['title']}'),
                      subtitle: Text(
                        '${object(h['details'])['locality'] ?? ''}',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => _push(
                        context,
                        PublicHouseholdPage(api: widget.api, id: '${h['id']}'),
                      ),
                    ),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      TextButton(
                        onPressed: page > 1
                            ? () => setState(() {
                                page--;
                                load();
                              })
                            : null,
                        child: const Text('Trang trước'),
                      ),
                      Text('Trang $page'),
                      TextButton(
                        onPressed: page * 20 < (data['total'] as num)
                            ? () => setState(() {
                                page++;
                                load();
                              })
                            : null,
                        child: const Text('Trang sau'),
                      ),
                    ],
                  ),
                ],
              );
            },
          ),
        ),
      ],
    ),
  );
}

class HouseholdCatalogPage extends StatefulWidget {
  const HouseholdCatalogPage({
    super.key,
    required this.api,
    required this.id,
    required this.kind,
  });
  final TourismApi api;
  final String id;
  final PublicKind kind;
  @override
  State<HouseholdCatalogPage> createState() => _HouseholdCatalogPageState();
}

class _HouseholdCatalogPageState extends State<HouseholdCatalogPage> {
  int page = 1;
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/${widget.kind.path}',
      authenticated: false,
      query: {'householdId': widget.id, 'page': page, 'pageSize': 20},
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.kind.title)),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, s) {
        if (s.hasError) {
          return ErrorPanel(s.error!, retry: () => setState(load));
        }
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            for (final row in records(s.data!['items']))
              _ListingCard(item: _Listing(widget.kind, row), api: widget.api),
            Row(
              children: [
                TextButton(
                  onPressed: page > 1
                      ? () => setState(() {
                          page--;
                          load();
                        })
                      : null,
                  child: const Text('Trước'),
                ),
                Text('Trang $page'),
                TextButton(
                  onPressed: page * 20 < (s.data!['total'] as num)
                      ? () => setState(() {
                          page++;
                          load();
                        })
                      : null,
                  child: const Text('Sau'),
                ),
              ],
            ),
          ],
        );
      },
    ),
  );
}

class _HouseholdContact extends StatefulWidget {
  const _HouseholdContact({
    required this.api,
    required this.householdId,
    this.location = const {},
  });
  final TourismApi api;
  final String householdId;
  final Json location;
  @override
  State<_HouseholdContact> createState() => _HouseholdContactState();
}

class _HouseholdContactState extends State<_HouseholdContact> {
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/information/HOUSEHOLD/${widget.householdId}',
      authenticated: false,
    );
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, s) {
      final details = object(object(s.data?['item'])['details']);
      final phone =
          widget.location['contactPhone']?.toString() ??
          details['contactPhone']?.toString();
      final call = phoneUri(phone),
          zalo = zaloUri(details['zaloContact']?.toString());
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (s.hasError) ErrorPanel(s.error!, retry: () => setState(load)),
          if (s.connectionState == ConnectionState.waiting)
            const LinearProgressIndicator(),
          Text(phone ?? 'Hộ chưa công khai số liên hệ.'),
          Wrap(
            spacing: 8,
            children: [
              if (call != null)
                OutlinedButton.icon(
                  onPressed: () => _openExternal(context, call, phone!),
                  icon: const Icon(Icons.call),
                  label: const Text('Gọi hộ'),
                ),
              if (zalo != null)
                OutlinedButton(
                  onPressed: () =>
                      _openExternal(context, zalo, '${details['zaloContact']}'),
                  child: const Text('Mở Zalo'),
                ),
              if (phone != null)
                TextButton(
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: phone));
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Đã sao chép số liên hệ.'),
                        ),
                      );
                    }
                  },
                  child: const Text('Sao chép số'),
                ),
            ],
          ),
          const Text(
            'Trao đổi qua điện thoại/Zalo chưa tạo yêu cầu đặt chỗ trong ứng dụng.',
            style: TextStyle(color: uiMuted, fontSize: 12),
          ),
        ],
      );
    },
  );
}

class _PublicInformation extends StatefulWidget {
  const _PublicInformation({
    required this.api,
    required this.type,
    required this.id,
  });
  final TourismApi api;
  final String type, id;
  @override
  State<_PublicInformation> createState() => _PublicInformationState();
}

class _PublicInformationState extends State<_PublicInformation> {
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/information/${widget.type}/${widget.id}',
      authenticated: false,
    );
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, s) {
      if (s.hasError) {
        return TextButton(
          onPressed: () => setState(load),
          child: const Text('Chưa tải được mốc xác nhận · Thử lại'),
        );
      }
      final info = object(s.data?['information']);
      final stamp = DateTime.tryParse('${info['confirmedAt']}');
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Text(
          stamp == null
              ? 'Chưa có xác nhận còn khớp thông tin/giá hiện tại.'
              : 'Hộ xác nhận thông tin/giá: ${dateText(stamp.toUtc().add(const Duration(hours: 7)))} (giờ Việt Nam).',
          style: const TextStyle(fontSize: 12, color: uiMuted),
        ),
      );
    },
  );
}

class SavedCatalogPage extends StatefulWidget {
  const SavedCatalogPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<SavedCatalogPage> createState() => _SavedCatalogPageState();
}

class _SavedCatalogPageState extends State<SavedCatalogPage> {
  late Future<void> future;
  @override
  void initState() {
    super.initState();
    future = widget.api.saved.load();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Đã lưu')),
    body: FutureBuilder<void>(
      future: future,
      builder: (context, s) {
        if (s.hasError) {
          return ErrorPanel(
            s.error!,
            retry: () => setState(() => future = widget.api.saved.load()),
          );
        }
        if (s.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        return ListenableBuilder(
          listenable: widget.api.saved,
          builder: (context, _) {
            final refs = widget.api.saved.items;
            final estimable = refs
                .where((r) => ['rooms', 'services'].contains(r['type']))
                .toList();
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const Text(
                  'Danh sách công khai lưu trên thiết bị này, dùng chung cho người sử dụng thiết bị. Giá và tình trạng được kiểm tra lại khi mở.',
                ),
                const SizedBox(height: 12),
                if (refs.isEmpty)
                  const Text(
                    'Chưa có mục đã lưu. Bấm biểu tượng trái tim ở trang giới thiệu.',
                  ),
                for (final ref in refs)
                  _SavedRow(
                    key: ValueKey('${ref['type']}:${ref['id']}'),
                    api: widget.api,
                    reference: ref,
                  ),
                if (estimable.isNotEmpty)
                  FilledButton(
                    onPressed: estimable.length <= 20
                        ? () => _push(
                            context,
                            EstimatePage(
                              api: widget.api,
                              references: estimable,
                            ),
                          )
                        : null,
                    child: const Text('Tính dự toán các dịch vụ/phòng đã lưu'),
                  ),
                if (estimable.length > 20)
                  const Text(
                    'Mỗi dự toán tối đa 20 mục. Gỡ bớt hoặc mở từng dịch vụ để tính.',
                  ),
              ],
            );
          },
        );
      },
    ),
  );
}

class _SavedRow extends StatefulWidget {
  const _SavedRow({super.key, required this.api, required this.reference});
  final TourismApi api;
  final Map<String, String> reference;
  @override
  State<_SavedRow> createState() => _SavedRowState();
}

class _SavedRowState extends State<_SavedRow> {
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/${widget.reference['type']}/${widget.reference['id']}',
      authenticated: false,
    );
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, s) {
      final type = widget.reference['type']!, id = widget.reference['id']!;
      final root = type == 'households'
          ? 'household'
          : PublicKind.values.firstWhere((k) => k.path == type).root;
      final unavailable =
          s.error is ApiFailure && (s.error as ApiFailure).code == 'NOT_FOUND';
      return ListTile(
        title: Text(
          s.hasData
              ? titleOf(object(s.data![root]))
              : unavailable
              ? 'Nội dung không còn công khai'
              : s.hasError
              ? 'Chưa tải được · Bấm để thử lại'
              : 'Đang kiểm tra…',
        ),
        subtitle: Text('${publicSegments[type]} · #$id'),
        trailing: IconButton(
          tooltip: 'Gỡ mục đã lưu',
          onPressed: () => _toggleSaved(context, widget.api, type, id),
          icon: const Icon(Icons.delete_outline),
        ),
        onTap: unavailable
            ? null
            : s.hasError
            ? () => setState(load)
            : () => _push(context, _publicTargetPage(widget.api, type, id)),
      );
    },
  );
}

class EstimatePage extends StatefulWidget {
  const EstimatePage({super.key, required this.api, required this.references});
  final TourismApi api;
  final List<Map<String, String>> references;
  @override
  State<EstimatePage> createState() => _EstimatePageState();
}

class _EstimatePageState extends State<EstimatePage> {
  late Future<void> loading;
  final List<Json> rows = [];
  final extra = TextEditingController(text: '0'),
      group = TextEditingController();
  Json? result;
  Object? error;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    loading = load();
    extra.addListener(invalidate);
    group.addListener(invalidate);
  }

  void invalidate() {
    if (mounted && result != null) setState(() => result = null);
  }

  @override
  void dispose() {
    extra.dispose();
    group.dispose();
    super.dispose();
  }

  Future<void> load() async {
    rows.clear();
    for (final ref in widget.references) {
      try {
        final kind = ref['type'] == 'rooms'
            ? PublicKind.room
            : PublicKind.service;
        final data = await widget.api.request(
          'GET',
          '/public/${kind.path}/${ref['id']}',
          authenticated: false,
        );
        final item = object(data[kind.root]), offers = records(item['offers']);
        rows.add({
          'item': item,
          'kind': kind.path,
          'selection': {
            'kind': kind == PublicKind.room ? 'ROOM' : 'SERVICE',
            'id': ref['id'],
            'participants': kind == PublicKind.room
                ? 1
                : offers.first['minParticipants'],
            if (kind == PublicKind.room) 'nights': 1,
            if (kind == PublicKind.service) ...{
              'offerId': offers.first['id'],
              'units': 1,
              'minutes': item['defaultDurationMinutes'],
              'addons': <Json>[],
            },
          },
        });
      } on ApiFailure catch (e) {
        if (e.code != 'NOT_FOUND') rethrow;
        rows.add({'unavailable': true, 'id': ref['id']});
      }
    }
  }

  Future<void> edit(int index) async {
    final row = rows[index], item = object(row['item']);
    var selection = object(row['selection']);
    final service = selection['kind'] == 'SERVICE';
    final offers = records(item['offers']);
    if (service) {
      final picked = await showDialog<Json>(
        context: context,
        builder: (c) => SimpleDialog(
          title: const Text('Chọn phương thức tính giá'),
          children: [
            for (final o in offers)
              SimpleDialogOption(
                onPressed: () => Navigator.pop(c, o),
                child: Text(
                  '${o['name']} · ${money((o['unitPriceVnd'] as num).toInt())}/${_unit(o)}',
                ),
              ),
          ],
        ),
      );
      if (picked == null || !mounted) return;
      if (selection['offerId'] != picked['id']) {
        selection = {
          ...selection,
          'offerId': picked['id'],
          'participants': picked['minParticipants'],
          'units': 1,
          'addons': <Json>[],
        };
      }
    }
    final offer = service
        ? offers.firstWhere((o) => o['id'] == selection['offerId'])
        : <String, dynamic>{};
    final addonRows = records(offer['addons']);
    final form = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Giả định cho ${item['title']}',
          memberOnly: false,
          save: (data) async => data,
          action: 'Áp dụng giả định',
          initial: {
            ...selection,
            for (final a in records(selection['addons']))
              'addon_${a['key']}': a['quantity'],
          },
          fields: [
            FieldSpec(
              'participants',
              'Số người dùng hoạt động/phòng này',
              kind: InputKind.integer,
              required: true,
              min: service ? (offer['minParticipants'] as num).toDouble() : 1,
              max: service
                  ? (offer['maxParticipants'] as num).toDouble()
                  : (item['maxGuests'] as num).toDouble(),
            ),
            if (!service)
              const FieldSpec(
                'nights',
                'Số đêm',
                kind: InputKind.integer,
                required: true,
                min: 1,
                max: 366,
              ),
            if (offer['pricingType'] == 'PER_UNIT')
              FieldSpec(
                'units',
                'Số ${offer['unitLabel']}',
                kind: InputKind.integer,
                required: true,
                min: 1,
                max: (offer['maxUnits'] as num).toDouble(),
              ),
            if (offer['pricingType'] == 'PER_HOUR')
              const FieldSpec(
                'minutes',
                'Thời lượng dự kiến (phút)',
                kind: InputKind.integer,
                required: true,
                min: 1,
                max: 527040,
              ),
            for (final a in addonRows)
              FieldSpec(
                'addon_${a['key']}',
                '${a['name']} · ${money((a['unitPriceVnd'] as num).toInt())}/đơn vị',
                kind: InputKind.integer,
                min: 0,
                max: (a['maxQuantity'] as num).toDouble(),
              ),
          ],
        ),
      ),
    );
    if (form == null || !mounted) return;
    setState(() {
      row['selection'] = {
        ...selection,
        ...Map<String, dynamic>.fromEntries(
          form.entries.where((e) => !e.key.startsWith('addon_')),
        ),
        if (service)
          'addons': [
            for (final a in addonRows)
              if ((form['addon_${a['key']}'] as num? ?? 0) > 0)
                {'key': a['key'], 'quantity': form['addon_${a['key']}']},
          ],
      };
      result = null;
      error = null;
    });
  }

  Future<void> calculate() async {
    final cost = int.tryParse(extra.text.trim()),
        people = group.text.trim().isEmpty
            ? null
            : int.tryParse(group.text.trim());
    if (cost == null ||
        cost < 0 ||
        cost > 999999999999999 ||
        (group.text.trim().isNotEmpty &&
            (people == null || people < 1 || people > 10000))) {
      setState(() => error = const ApiFailure('INVALID_REQUEST'));
      return;
    }
    setState(() {
      busy = true;
      error = null;
      result = null;
    });
    try {
      final data = await widget.api.request(
        'POST',
        '/public/estimates',
        authenticated: false,
        body: {
          'items': rows
              .where((r) => r['selection'] != null)
              .map((r) => r['selection'])
              .toList(),
          'extraCostVnd': cost,
          'groupSize': ?people,
        },
      );
      if (mounted) setState(() => result = object(data['estimate']));
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Dự toán nhóm')),
    body: FutureBuilder<void>(
      future: loading,
      builder: (context, s) {
        if (s.hasError) {
          return ErrorPanel(
            s.error!,
            retry: () => setState(() => loading = load()),
          );
        }
        if (s.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const Text(
              'Giá tham khảo theo từng hoạt động. Chưa kiểm tra lịch, chưa giữ chỗ. Mỗi hộ có booking riêng.',
            ),
            for (final (i, row) in rows.indexed)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        row['unavailable'] == true
                            ? 'Mục #${row['id']} không còn công khai, chưa được tính.'
                            : '${object(row['item'])['title']}',
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                      if (row['selection'] != null) ...[
                        Text(
                          '${object(row['selection'])['participants']} người · ${object(row['selection'])['nights'] != null ? '${object(row['selection'])['nights']} đêm' : '${object(row['selection'])['minutes']} phút giả định'}',
                        ),
                        TextButton(
                          onPressed: busy ? null : () => edit(i),
                          child: const Text(
                            'Chỉnh người, phương thức và phụ phí',
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            TextField(
              controller: extra,
              enabled: !busy,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Chi phí khác tự dự kiến (VND)',
                helperText: 'Ví dụ chi phí di chuyển. Không phải khoản hộ thu.',
              ),
            ),
            TextField(
              controller: group,
              enabled: !busy,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Số người trong đoàn (tùy chọn)',
                helperText:
                    'Không cộng số người của các hoạt động thành quy mô đoàn.',
              ),
            ),
            if (error != null) ErrorPanel(error!),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: busy || rows.every((r) => r['selection'] == null)
                  ? null
                  : calculate,
              child: Text(busy ? 'Đang tính…' : 'Tính theo giá công khai'),
            ),
            if (result != null) ...[
              const Divider(height: 32),
              for (final line in records(result!['items']))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text('${line['title'] ?? 'Mục #${line['id']}'}'),
                  subtitle: Text(
                    line['status'] == 'PRICED' ? '${line['householdName']}' : 'Chưa tính: không còn công khai hoặc lựa chọn vượt điều kiện.',
                  ),
                  trailing: Text(
                    line['totalVnd'] == null
                        ? 'Chưa tính'
                        : money((line['totalVnd'] as num).toInt()),
                  ),
                ),
              Text(
                'Tổng các khoản đã tính: ${money((result!['totalKnownVnd'] as num).toInt())}',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              if ((result!['unpricedCount'] as num) > 0 ||
                  rows.any((r) => r['unavailable'] == true))
                const Text(
                  'Còn khoản chưa tính. Đây chưa phải toàn bộ chi phí.',
                  style: TextStyle(color: Colors.deepOrange),
                ),
              if (result!['groupSize'] != null)
                Text(
                  'Chia đều tham khảo: ${money(((result!['totalKnownVnd'] as num) / (result!['groupSize'] as num)).round())}/người. Không phải giá hộ thu theo người.',
                ),
              Text(
                'Tính lúc ${result!['calculatedAt']}. Giá theo lịch và điều kiện cần được xác nhận lại khi đặt.',
              ),
              OutlinedButton.icon(
                onPressed: () async {
                  final summary = StringBuffer(
                    'Dự toán tham khảo — chưa giữ chỗ\n',
                  );
                  for (final line in records(result!['items'])) {
                    final assumptions = object(line['assumptions']);
                    summary.writeln(
                      '${line['title'] ?? 'Mục #${line['id']}'}: ${line['totalVnd'] == null ? 'Chưa tính' : money((line['totalVnd'] as num).toInt())} · ${assumptions['participants'] ?? line['participants']} người${assumptions['nights'] != null ? ' · ${assumptions['nights']} đêm' : ''}${assumptions['minutes'] != null ? ' · ${assumptions['minutes']} phút' : ''}',
                    );
                    final link = publicShareUri(
                      '${line['kind']}',
                      '${line['id']}',
                      browserBase: kIsWeb ? Uri.base : null,
                    );
                    if (link != null) {
                      summary.writeln(link);
                    }
                  }
                  summary.writeln(
                    'Tổng khoản đã tính (gồm chi phí tự dự kiến): ${money((result!['totalKnownVnd'] as num).toInt())}',
                  );
                  if ((result!['unpricedCount'] as num) > 0 ||
                      rows.any((r) => r['unavailable'] == true)) {
                    summary.writeln('Còn khoản chưa tính; tổng chưa đầy đủ.');
                  }
                  summary.writeln(
                    'Tính lúc ${result!['calculatedAt']}. Kiểm tra lại giá, lịch và điều kiện trước khi đặt.',
                  );
                  await Clipboard.setData(
                    ClipboardData(text: summary.toString()),
                  );
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text(
                          'Đã sao chép dự toán và liên kết công khai.',
                        ),
                      ),
                    );
                  }
                },
                icon: const Icon(Icons.copy),
                label: const Text('Sao chép dự toán để chia sẻ'),
              ),
            ],
          ],
        );
      },
    ),
  );
}

class _NoPublicPhoto extends StatelessWidget {
  const _NoPublicPhoto({required this.height});
  final double height;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: height,
    width: double.infinity,
    child: const ColoredBox(
      color: uiMint,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.image_not_supported_outlined, color: uiMuted),
            SizedBox(height: 8),
            Text('Chưa có ảnh thực tế', style: TextStyle(color: uiMuted)),
          ],
        ),
      ),
    ),
  );
}
