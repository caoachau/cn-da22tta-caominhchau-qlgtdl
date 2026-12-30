part of 'app.dart';

class _ReferenceMap extends StatefulWidget {
  const _ReferenceMap({required this.api, this.locality = '', this.matching});
  final List<Json>? matching;
  final TourismApi api;
  final String locality;
  @override
  State<_ReferenceMap> createState() => _ReferenceMapState();
}

class _ReferenceMapState extends State<_ReferenceMap> {
  int page = 1;
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    if (widget.matching case final List<Json> places) {
      future = Future.value({'items': places, 'total': places.length});
      return;
    }
    future = widget.api.request(
      'GET',
      '/public/places',
      authenticated: false,
      query: {
        'page': page,
        'pageSize': 20,
        if (widget.locality.isNotEmpty) 'q': widget.locality,
      },
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Chỉ đường tới điểm phục vụ')),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, s) {
        if (s.hasError) {
          return ErrorPanel(s.error!, retry: () => setState(load));
        }
        if (!s.hasData || s.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        final rows = records(s.data!['items']);
        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 740),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (widget.matching != null)
                  Text(
                    'Điểm phục vụ trong trang kết quả này',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                const SizedBox(height: 8),
                const Text(
                  'Chạm tên để xem điểm. Chạm mũi tên để mở chỉ đường.',
                ),
                const SizedBox(height: 12),
                if (rows.isEmpty)
                  const EmptyPanel('Chưa có điểm phục vụ công khai.'),
                for (final place in rows)
                  Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: ListTile(
                      title: Text(titleOf(place)),
                      subtitle:
                          object(place['details'])['address'] == titleOf(place)
                          ? null
                          : Text(
                              '${object(place['details'])['address'] ?? 'Chưa có địa chỉ'}',
                            ),
                      leading: const Icon(
                        Icons.place_outlined,
                        color: _customerGreen,
                      ),
                      trailing: IconButton(
                        tooltip: 'Chỉ đường',
                        icon: const Icon(Icons.directions_outlined),
                        onPressed: () =>
                            _directions(context, object(place['details'])),
                      ),
                      onTap: () => _push(
                        context,
                        PublicDetail(
                          api: widget.api,
                          kind: PublicKind.place,
                          id: place['id'].toString(),
                        ),
                      ),
                    ),
                  ),
                if (widget.matching == null &&
                    (page > 1 || (s.data!['total'] as num) > 20))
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
            ),
          ),
        );
      },
    ),
  );
}
