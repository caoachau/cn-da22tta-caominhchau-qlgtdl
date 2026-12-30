part of 'app.dart';

enum _GuideStatus {
  todo('Chưa hoàn thành', Icons.radio_button_unchecked),
  pending('Đang chờ duyệt', Icons.schedule_outlined),
  done('Đã hoàn thành', Icons.check_circle_outline),
  rejected('Cần chỉnh sửa', Icons.edit_outlined);

  const _GuideStatus(this.label, this.icon);
  final String label;
  final IconData icon;
}

class _HostStartGuide extends StatefulWidget {
  const _HostStartGuide({required this.api});
  final TourismApi api;

  @override
  State<_HostStartGuide> createState() => _HostStartGuideState();
}

class _HostStartGuideState extends State<_HostStartGuide> {
  TourismApi get api => widget.api;
  late final epoch = api.epoch;
  late Future<({Json profile, List<_GuideStatus> steps})> progress = load();

  Future<Json> household() async {
    try {
      return await api.request('GET', '/households/me');
    } on ApiFailure catch (error) {
      if (error.code == 'NOT_FOUND') return {};
      rethrow;
    }
  }

  Future<List<Json>> listings(String path, {Json query = const {}}) async {
    final rows = <Json>[];
    for (int page = 1; api.epoch == epoch; page++) {
      final data = await api.request(
        'GET',
        path,
        query: {...query, 'page': page, 'pageSize': 100},
      );
      final batch = records(data['items']);
      rows.addAll(batch);
      if (batch.isEmpty ||
          page * (data['pageSize'] as num? ?? 100) >=
              (data['total'] as num? ?? rows.length)) {
        break;
      }
    }
    return rows;
  }

  _GuideStatus review(Iterable<Json> rows) {
    if (rows.any(
      (row) => object(row['publishedProfile'])['status'] == 'APPROVED',
    )) {
      return _GuideStatus.done;
    }
    final statuses = rows.map((row) => object(row['profile'])['status']);
    if (statuses.contains('PENDING')) return _GuideStatus.pending;
    if (statuses.contains('REJECTED')) return _GuideStatus.rejected;
    return _GuideStatus.todo;
  }

  Future<({Json profile, List<_GuideStatus> steps})> load() async {
    final h = await household();
    final owner = object(h['household']);
    final info = object(h['profile']);
    final home = switch (info['status'] ?? owner['approvalStatus']) {
      'APPROVED' => _GuideStatus.done,
      'PENDING' => _GuideStatus.pending,
      'REJECTED' => _GuideStatus.rejected,
      _ => _GuideStatus.todo,
    };
    if (owner.isEmpty || api.epoch != epoch) {
      return (
        profile: info,
        steps: [home, ...List.filled(4, _GuideStatus.todo)],
      );
    }
    final now = DateTime.now().toUtc();
    final queryStart = DateTime.fromMillisecondsSinceEpoch(
      now.millisecondsSinceEpoch ~/ 1000 * 1000,
      isUtc: true,
    );
    final [places, services, rooms, slots] = await Future.wait([
      listings(ResourceKind.place.endpoint),
      listings(ResourceKind.service.endpoint),
      listings(ResourceKind.room.endpoint),
      listings(
        '$calendarRoot/slots',
        query: {
          'from': queryStart.toIso8601String(),
          'to': queryStart.add(const Duration(days: 30)).toIso8601String(),
        },
      ),
    ]);
    Iterable<Json> active(List<Json> rows, ResourceKind kind) =>
        rows.where((r) => object(r[kind.root])['archivedAt'] == null);
    final currentPlaces = active(places, ResourceKind.place);
    final currentServices = active(services, ResourceKind.service);
    final currentRooms = active(rooms, ResourceKind.room);
    final serviceReview = review([...currentServices, ...currentRooms]);
    final hasOpen = slots.any(
      (s) =>
          s['salesStatus'] == 'OPEN' &&
          s['readinessStatus'] == 'CONFIRMED' &&
          s['visibility'] == 'PUBLIC' &&
          DateTime.tryParse('${s['startsAt']}')?.isAfter(now) == true,
    );
    return (
      profile: info,
      steps: [
        home,
        currentPlaces.any(readyPlace)
            ? _GuideStatus.done
            : review(currentPlaces),
        currentServices.isNotEmpty || currentRooms.isNotEmpty
            ? _GuideStatus.done
            : _GuideStatus.todo,
        serviceReview,
        hasOpen ? _GuideStatus.done : _GuideStatus.todo,
      ],
    );
  }

  void reload() => setState(() {
    progress = load();
  });

  Future<void> open(int step) async {
    final page = switch (step) {
      0 => _hostProfile(api),
      1 => ResourceList(api: api, kind: ResourceKind.place),
      2 || 3 => _hostCatalog(api),
      _ => Scaffold(
        appBar: AppBar(title: const Text('Lịch khách')),
        body: HostAgendaPage(api: api, initialSales: true),
      ),
    };
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => page));
    if (mounted && epoch == api.epoch) reload();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Bắt đầu đón khách'),
      actions: [
        IconButton(
          tooltip: 'Hướng dẫn sử dụng',
          icon: const Icon(Icons.help_outline),
          onPressed: () => _push(context, const HostGuidePage()),
        ),
      ],
    ),
    body: FutureBuilder<({Json profile, List<_GuideStatus> steps})>(
      future: progress,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return ErrorPanel(snapshot.error!, retry: reload);
        }
        final data = snapshot.data!;
        final done = data.steps
            .where((status) => status == _GuideStatus.done)
            .length;
        final next = data.steps.indexWhere(
          (status) =>
              status == _GuideStatus.todo || status == _GuideStatus.rejected,
        );
        const titles = [
          'Thông tin gia đình',
          'Nơi đón khách',
          'Tạo dịch vụ đầu tiên',
          'Đưa dịch vụ lên trang',
          'Mở lịch nhận khách',
        ];
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (data.profile['avatarUrl'] case final String cover)
              ClipRRect(
                borderRadius: BorderRadius.circular(18),
                child: ApiPhoto(
                  api: api,
                  url: cover,
                  height: 160,
                  width: double.infinity,
                  label: 'Ảnh của hộ',
                ),
              ),
            const SizedBox(height: 12),
            const Text('Cùng nhà mình đón khách!', style: hostHeading),
            const Text(
              'Mở từng mục để hoàn thiện thông tin hoặc xem kết quả.',
              style: hostNote,
            ),
            const SizedBox(height: 12),
            Text(
              'Đã hoàn thành $done/${titles.length} bước',
              style: hostStrong,
            ),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: LinearProgressIndicator(
                value: done / titles.length,
                borderRadius: BorderRadius.circular(8),
              ),
            ),
            Card(
              child: Column(
                children: [
                  for (final (index, status) in data.steps.indexed) ...[
                    if (index != 0)
                      const Divider(height: 1, indent: 12, endIndent: 12),
                    ListTile(
                      leading: Icon(
                        status.icon,
                        color: status == _GuideStatus.rejected
                            ? hostAmber
                            : hostGreen,
                      ),
                      title: Text(titles[index]),
                      subtitle: Text(
                        index == 4
                            ? '${status.label} · xem 30 ngày tới'
                            : status.label,
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => open(index),
                    ),
                  ],
                ],
              ),
            ),
            if (next >= 0) ...[
              const SizedBox(height: 12),
              FilledButton(
                onPressed: () => open(next),
                child: Text(titles[next]),
              ),
            ],
          ],
        );
      },
    ),
  );
}
