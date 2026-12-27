part of 'app.dart';

class PublicCatalog extends StatefulWidget {
  const PublicCatalog({super.key, required this.api, this.onTrips});
  final TourismApi api;
  final VoidCallback? onTrips;
  @override
  State<PublicCatalog> createState() => _PublicCatalogState();
}

class _PublicCatalogState extends State<PublicCatalog>
    with RefreshOnChanges<PublicCatalog> {
  late Future<List<_Listing>> future;
  late Future<Json> households;
  late Future<Json> products;
  late Future<Json> articles;
  late Future<Json> configuredBanners;
  String locality = '';
  PublicKind? featuredKind;

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'catalog', 'home'}, () async {
      setState(load);
      await future;
    });
  }

  Future<Json> section(String path, {int limit = 6, Json query = const {}}) =>
      widget.api.request(
        'GET',
        '/public/$path',
        authenticated: false,
        query: {'page': 1, 'pageSize': limit, ...query},
      );

  void load() {
    final filter = <String, dynamic>{if (locality.isNotEmpty) 'q': locality};
    future =
        Future.wait([
          for (final kind in [
            PublicKind.service,
            PublicKind.room,
            PublicKind.place,
          ])
            section(kind.path, limit: 4, query: filter).then(
              (data) =>
                  records(data['items'])
                      .map((row) => _Listing(kind, row))
                      .toList(),
            ),
        ]).then(
          (groups) => [
            for (var i = 0; i < 4; i++)
              for (final group in groups)
                if (group.length > i) group[i],
          ],
        );
    households = section('households', limit: 4, query: filter);
    products = section('products', limit: 4, query: filter);
    articles = section('articles', limit: 4, query: filter);
    configuredBanners = widget.api.request(
      'GET',
      '/public/home-banners',
      authenticated: false,
    );
    future.ignore();
    households.ignore();
    products.ignore();
    articles.ignore();
    configuredBanners.ignore();
  }

  void search({
    PublicKind? kind,
    String? query,
    String? scope,
    bool autofocus = false,
  }) => _push(
    context,
    SearchResults(
      api: widget.api,
      initialKind: kind,
      initialQuery: query ?? locality,
      autofocus: autofocus,
      initialScope: scope,
    ),
  );

  Future<void> chooseLocality() async {
    final result = await showDialog<String>(
      context: context,
      builder: (context) => _LocalityDialog(initial: locality),
    );
    if (!mounted || result == null || result == locality) return;
    setState(() {
      locality = result;
      featuredKind = null;
      load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final grid = MediaQuery.sizeOf(context).width >= 620;
    return RefreshIndicator(
      onRefresh: () async {
        setState(load);
        try {
          await future;
        } catch (_) {}
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: EdgeInsets.fromLTRB(grid ? 28 : 16, 8, grid ? 28 : 16, 28),
        children: [
          Row(
            children: [
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: chooseLocality,
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.only(right: 8),
                    ),
                    icon: const Icon(Icons.location_on_outlined, size: 21),
                    label: Text(
                      locality.isEmpty ? 'Khám phá Việt Nam' : locality,
                    ),
                  ),
                ),
              ),
              TextButton.icon(
                onPressed: () => _push(
                  context,
                  _ReferenceMap(api: widget.api, locality: locality),
                ),
                icon: const Icon(Icons.map_outlined, size: 20),
                label: const Text('Bản đồ'),
              ),
            ],
          ),
          _SearchEntry(onTap: () => search(autofocus: true)),
          if (widget.api.signedIn && widget.onTrips != null)
            _CustomerActivityStrip(api: widget.api, onTrips: widget.onTrips!),
          const SizedBox(height: 20),
          _CatalogHero(
            api: widget.api,
            banners: configuredBanners,
            onOpen: (target) => switch (target) {
              'rooms' => search(kind: PublicKind.room),
              'services' => search(kind: PublicKind.service),
              'meals' => search(scope: 'meals'),
              'products' => search(scope: 'products'),
              'households' => search(scope: 'households'),
              'places' => search(kind: PublicKind.place),
              _ => search(),
            },
          ),
          const SizedBox(height: 6),
          _CustomerGrid(
            minWidth: 56,
            maxColumns: 5,
            children: [
              _CategoryShortcut(
                'Lưu trú',
                Icons.bed_outlined,
                () => search(kind: PublicKind.room),
              ),
              _CategoryShortcut(
                'Đặt món',
                Icons.restaurant_outlined,
                () => search(scope: 'meals'),
              ),
              _CategoryShortcut(
                'Trải nghiệm',
                Icons.landscape_outlined,
                () => search(kind: PublicKind.service),
              ),
              _CategoryShortcut(
                'Đặc sản',
                Icons.storefront_outlined,
                () => search(scope: 'products'),
              ),
              _CategoryShortcut(
                'Tất cả',
                Icons.grid_view_rounded,
                () => search(),
              ),
            ],
          ),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 4,
            children: [
              TextButton.icon(
                onPressed: () => search(scope: 'households'),
                icon: const Icon(Icons.cottage_outlined, size: 17),
                label: const Text('Hộ dân'),
              ),
              TextButton.icon(
                onPressed: () =>
                    search(kind: PublicKind.service, query: 'hướng dẫn'),
                icon: const Icon(Icons.groups_outlined, size: 17),
                label: const Text('Hướng dẫn'),
              ),
              TextButton.icon(
                onPressed: () =>
                    search(kind: PublicKind.service, query: 'thuê xe'),
                icon: const Icon(Icons.directions_bike_outlined, size: 17),
                label: const Text('Thuê xe'),
              ),
            ],
          ),
          const SizedBox(height: 0),
          _SectionTitle(
            'Gợi ý cho chuyến đi',
            onTap: () => search(kind: featuredKind),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final kind in [
                  null,
                  PublicKind.room,
                  PublicKind.service,
                  PublicKind.place,
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(kind?.title ?? 'Tất cả'),
                      selected: featuredKind == kind,
                      onSelected: (_) => setState(() => featuredKind = kind),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          FutureBuilder<List<_Listing>>(
            future: future,
            builder: (context, snapshot) {
              if (snapshot.hasError) {
                return ErrorPanel(snapshot.error!, retry: () => setState(load));
              }
              if (!snapshot.hasData) {
                return const _CatalogSkeleton(compact: true);
              }
              final items = snapshot.data!
                  .where(
                    (item) => featuredKind == null || item.kind == featuredKind,
                  )
                  .take(8);
              if (items.isEmpty) {
                return EmptyPanel(
                  'Chưa có nội dung công khai phù hợp với lựa chọn của bạn.',
                  action: TextButton(
                    onPressed: () => search(),
                    child: const Text('Tìm thêm dịch vụ'),
                  ),
                );
              }
              return _CustomerGrid(
                minWidth: 137,
                children: [
                  for (final item in items)
                    _ListingCard(api: widget.api, item: item, compact: true),
                ],
              );
            },
          ),
          _CatalogExtraSection(
            api: widget.api,
            future: households,
            type: 'households',
            title: 'Gặp gỡ hộ dân',
            onMore: () => search(scope: 'households'),
            onRetry: () => setState(
              () => households = section(
                'households',
                query: {if (locality.isNotEmpty) 'q': locality},
              ),
            ),
          ),
          _CatalogExtraSection(
            api: widget.api,
            future: products,
            type: 'products',
            title: 'Đặc sản địa phương',
            onMore: () => search(scope: 'products'),
            onRetry: () => setState(
              () => products = section(
                'products',
                query: {if (locality.isNotEmpty) 'q': locality},
              ),
            ),
          ),
          _CatalogExtraSection(
            api: widget.api,
            future: articles,
            type: 'articles',
            title: 'Câu chuyện bản địa',
            onMore: () => search(scope: 'articles'),
            onRetry: () => setState(
              () => articles = section(
                'articles',
                query: {if (locality.isNotEmpty) 'q': locality},
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _LocalityDialog extends StatefulWidget {
  const _LocalityDialog({required this.initial});
  final String initial;
  @override
  State<_LocalityDialog> createState() => _LocalityDialogState();
}

class _LocalityDialogState extends State<_LocalityDialog> {
  late final input = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Chọn địa phương'),
    content: TextField(
      controller: input,
      maxLength: 100,
      autofocus: true,
      textInputAction: TextInputAction.done,
      decoration: const InputDecoration(
        labelText: 'Tên tỉnh, thành phố hoặc xã',
        hintText: 'Ví dụ Vĩnh Long',
      ),
      onSubmitted: (text) => Navigator.pop(context, text.trim()),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context, ''),
        child: const Text('Cả nước'),
      ),
      FilledButton(
        onPressed: () => Navigator.pop(context, input.text.trim()),
        child: const Text('Áp dụng'),
      ),
    ],
  );
}

String _bannerDescription(Json item) {
  final body = item['body']?.toString() ?? '';
  // The demo banner stores its picture credit in the description.
  // Keep the complete credit in the image information dialog.
  if (body.contains('creativecommons.org/licenses/')) {
    return 'Khám phá nhịp sống và cảnh quan cùng người địa phương.';
  }
  return body;
}

class _CatalogHero extends StatefulWidget {
  const _CatalogHero({
    required this.api,
    required this.banners,
    required this.onOpen,
  });
  final TourismApi api;
  final Future<Json> banners;
  final ValueChanged<String> onOpen;
  @override
  State<_CatalogHero> createState() => _CatalogHeroState();
}

class _CatalogHeroState extends State<_CatalogHero> {
  static const defaults = <Json>[
    {
      'title': 'Một chuyến đi,\nngàn thương mến.',
      'body': 'Gặp người địa phương, thưởng thức bữa cơm quê và những trải nghiệm đáng nhớ.',
      'asset': 'nep_editorial_river.webp',
      'target': 'all',
    },
  ];
  final controller = PageController();
  int index = 0;

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: widget.banners,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done &&
          !snapshot.hasData) {
        return const _LoadingBlock(height: 240, radius: 18);
      }
      final remote = records(snapshot.data?['items']);
      final items = remote.isEmpty ? defaults : remote;
      return LayoutBuilder(
        builder: (context, box) {
          final scale = MediaQuery.textScalerOf(context).scale(1);
          final bannerHeight = box.maxWidth >= 650 ? 330.0 : 220.0;
          return Column(
            children: [
              SizedBox(
                height: bannerHeight + math.max(0, (scale - 1) * 210),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(18),
                  child: PageView.builder(
                    controller: controller,
                    itemCount: items.length,
                    onPageChanged: (page) => setState(() => index = page),
                    itemBuilder: (context, page) {
                      final item = items[page];
                      final asset = item['asset'];
                      final photoUrl = item['imageUrl'];
                      return ColoredBox(
                        color: _customerGreen,
                        child: Stack(
                          fit: StackFit.expand,
                          children: [
                            if (asset is String)
                              Image.asset(
                                'packages/tourism_ui/assets/images/$asset',
                                fit: BoxFit.cover,
                                excludeFromSemantics: true,
                              )
                            else if (photoUrl is String)
                              if (photoUrl.startsWith('/media/'))
                                ApiPhoto(
                                  api: widget.api,
                                  url: photoUrl,
                                  authenticated: false,
                                  height: bannerHeight,
                                  label: 'Ảnh giới thiệu',
                                )
                              else if (Uri.tryParse(photoUrl)?.scheme ==
                                  'https')
                                Image.network(
                                  photoUrl,
                                  fit: BoxFit.cover,
                                  webHtmlElementStrategy:
                                      WebHtmlElementStrategy.fallback,
                                  excludeFromSemantics: true,
                                  errorBuilder: (_, _, _) =>
                                      const SizedBox.shrink(),
                                ),
                            const DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.bottomLeft,
                                  end: Alignment.topRight,
                                  colors: [
                                    Color(0xF0143026),
                                    Color(0x951A3127),
                                    Color(0x20212D22),
                                  ],
                                  stops: [0, .57, 1],
                                ),
                              ),
                            ),
                            Align(
                              alignment: Alignment.bottomLeft,
                              child: SingleChildScrollView(
                                padding: EdgeInsets.all(
                                  box.maxWidth >= 650 ? 28 : 18,
                                ),
                                child: ConstrainedBox(
                                  constraints: const BoxConstraints(
                                    maxWidth: 520,
                                  ),
                                  child: Column(
                                    mainAxisSize: MainAxisSize.min,
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        titleOf(item).replaceFirst(
                                          RegExp(r' \(mô phỏng\)$'),
                                          '',
                                        ),
                                        style: TextStyle(
                                          fontFamily:
                                              'packages/tourism_ui/Playfair',
                                          fontSize: box.maxWidth >= 650
                                              ? 37
                                              : 28,
                                          color: Colors.white,
                                          height: 1.22,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      if ((item['body']?.toString() ?? '')
                                          .isNotEmpty) ...[
                                        const SizedBox(height: 8),
                                        Text(
                                          _bannerDescription(item),
                                          style: const TextStyle(
                                            color: Colors.white,
                                            height: 1.45,
                                          ),
                                        ),
                                      ],
                                      const SizedBox(height: 12),
                                      FilledButton.icon(
                                        onPressed: () => widget.onOpen(
                                          item['target']?.toString() ?? 'all',
                                        ),
                                        style: FilledButton.styleFrom(
                                          foregroundColor: _customerGreen,
                                          backgroundColor: const Color(
                                            0xFFFFF1D4,
                                          ),
                                        ),
                                        icon: const Icon(
                                          Icons.arrow_forward_rounded,
                                          size: 19,
                                        ),
                                        iconAlignment: IconAlignment.end,
                                        label: const Text('Khám phá ngay'),
                                      ),
                                      TextButton(
                                        style: TextButton.styleFrom(
                                          foregroundColor: Colors.white,
                                          minimumSize: const Size(44, 44),
                                          padding: EdgeInsets.zero,
                                        ),
                                        onPressed: () => showDialog<void>(
                                          context: context,
                                          builder: (context) => AlertDialog(
                                            title: const Text('Thông tin ảnh'),
                                            content: SelectableText(
                                              asset != null
                                                  ? 'Ảnh minh họa AI từ bộ thiết kế Nếp.'
                                                  : item['body']?.toString() ?? 'Chưa có thông tin nguồn ảnh.',
                                            ),
                                            actions: [
                                              TextButton(
                                                onPressed: () =>
                                                    Navigator.pop(context),
                                                child: const Text('Đóng'),
                                              ),
                                            ],
                                          ),
                                        ),
                                        child: Text(
                                          asset != null
                                              ? 'Ảnh minh họa'
                                              : 'Nguồn ảnh',
                                          style: const TextStyle(fontSize: 11),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                ),
              ),
              if (items.length > 1)
                Wrap(
                  alignment: WrapAlignment.center,
                  children: [
                    for (var page = 0; page < items.length; page++)
                      Semantics(
                        selected: page == index,
                        child: IconButton(
                          tooltip: 'Xem ảnh giới thiệu ${page + 1}',
                          onPressed: () {
                            if (MediaQuery.disableAnimationsOf(context)) {
                              controller.jumpToPage(page);
                            } else {
                              controller.animateToPage(
                                page,
                                duration: const Duration(milliseconds: 220),
                                curve: Curves.easeOut,
                              );
                            }
                          },
                          icon: Icon(
                            Icons.circle,
                            color: page == index
                                ? _customerGreen
                                : _customerWarm,
                            size: page == index ? 11 : 7,
                          ),
                        ),
                      ),
                  ],
                ),
            ],
          );
        },
      );
    },
  );
}

class _SearchEntry extends StatelessWidget {
  const _SearchEntry({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    shape: RoundedRectangleBorder(
      side: const BorderSide(color: _customerBorder),
      borderRadius: BorderRadius.circular(12),
    ),
    child: InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: onTap,
      child: const Padding(
        padding: EdgeInsets.all(14),
        child: Row(
          children: [
            Icon(Icons.search_rounded, size: 22, color: _customerGreen),
            SizedBox(width: 10),
            Expanded(
              child: Text(
                'Tìm hộ dân, lưu trú, trải nghiệm…',
                style: TextStyle(color: _customerMuted),
              ),
            ),
            Icon(Icons.arrow_forward_rounded, size: 19, color: _customerGreen),
          ],
        ),
      ),
    ),
  );
}

class _CategoryShortcut extends StatelessWidget {
  const _CategoryShortcut(this.title, this.icon, this.onTap);
  final String title;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: onTap,
    style: TextButton.styleFrom(
      padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 6),
      foregroundColor: _customerInk,
    ),
    child: Column(
      children: [
        Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: _customerMint,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Icon(icon, color: _customerGreen, size: 22),
        ),
        const SizedBox(height: 6),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
        ),
      ],
    ),
  );
}

class _CatalogExtraSection extends StatelessWidget {
  const _CatalogExtraSection({
    required this.api,
    required this.future,
    required this.type,
    required this.title,
    required this.onMore,
    required this.onRetry,
  });
  final TourismApi api;
  final Future<Json> future;
  final String type, title;
  final VoidCallback onMore, onRetry;

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, snapshot) {
      final rows = records(snapshot.data?['items']);
      if (snapshot.hasError) {
        return Padding(
          padding: const EdgeInsets.only(top: 16),
          child: ErrorPanel(snapshot.error!, retry: onRetry),
        );
      }
      if (rows.isEmpty) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(top: 22),
        child: Column(
          children: [
            _SectionTitle(title, onTap: onMore),
            _CustomerGrid(
              minWidth: 137,
              children: [
                for (final row in rows)
                  _CatalogExtraCard(api: api, type: type, row: row),
              ],
            ),
          ],
        ),
      );
    },
  );
}

class _CatalogExtraCard extends StatelessWidget {
  const _CatalogExtraCard({
    required this.api,
    required this.type,
    required this.row,
  });
  final TourismApi api;
  final String type;
  final Json row;

  @override
  Widget build(BuildContext context) {
    final product = type == 'products';
    final article = type == 'articles';
    final id = row['id'].toString();
    final price = row['referencePriceVnd'];
    final subtitle = product
        ? price is num
              ? '${money(price.toInt())}${row['priceUnit'] == null ? '' : ' / ${row['priceUnit']}'}'
              : 'Liên hệ hộ để biết giá'
        : article
        ? row['householdTitle']?.toString()
        : object(row['details'])['locality']?.toString();
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _push(context, _publicTargetPage(api, type, id)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Stack(
              children: [
                if (article)
                  const SizedBox(
                    height: 104,
                    width: double.infinity,
                    child: ColoredBox(
                      color: Color(0xFFF4EBDD),
                      child: Icon(
                        Icons.auto_stories_outlined,
                        size: 35,
                        color: _customerGreen,
                      ),
                    ),
                  )
                else
                  PublicCover(
                    key: ValueKey((
                      type,
                      id,
                      row['revisionId'] ?? row['publishedRevisionId'],
                    )),
                    api: api,
                    endpoint: '/public/$type/$id/images',
                    height: 116,
                    fallback: const _NoPublicPhoto(height: 116),
                  ),
                Positioned(
                  top: 4,
                  right: 4,
                  child: Material(
                    color: Colors.white,
                    shape: const CircleBorder(),
                    child: _SavedButton(api: api, type: type, id: id),
                  ),
                ),
              ],
            ),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    titleOf(row),
                    style: const TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 15,
                    ),
                  ),
                  if (subtitle != null)
                    Text(
                      subtitle,
                      style: const TextStyle(
                        color: _customerMuted,
                        fontSize: 13,
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CatalogSkeleton extends StatelessWidget {
  const _CatalogSkeleton({this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Đang tải nội dung',
    liveRegion: true,
    child: LayoutBuilder(
      builder: (context, size) {
        final columns =
            compact &&
                size.maxWidth >= 310 &&
                MediaQuery.textScalerOf(context).scale(1) <= 1.4
            ? 2
            : 1;
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (var column = 0; column < columns; column++) ...[
              if (column > 0) const SizedBox(width: 12),
              Expanded(
                child: _Surface(
                  padding: EdgeInsets.zero,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _LoadingBlock(height: compact ? 115 : 178, radius: 0),
                      const Padding(
                        padding: EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            FractionallySizedBox(
                              widthFactor: .8,
                              child: _LoadingBlock(height: 13),
                            ),
                            SizedBox(height: 10),
                            FractionallySizedBox(
                              widthFactor: .54,
                              child: _LoadingBlock(height: 10),
                            ),
                            SizedBox(height: 18),
                            FractionallySizedBox(
                              widthFactor: .38,
                              child: _LoadingBlock(height: 12),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        );
      },
    ),
  );
}

class _LoadingBlock extends StatelessWidget {
  const _LoadingBlock({required this.height, this.radius = 6});

  final double height, radius;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    height: height,
    decoration: BoxDecoration(
      color: const Color(0xFFE8EEEA),
      borderRadius: BorderRadius.circular(radius),
    ),
  );
}

class SearchResults extends StatefulWidget {
  const SearchResults({
    super.key,
    required this.api,
    this.initialKind,
    this.initialQuery = '',
    this.autofocus = false,
    this.mealsOnly = false,
    this.initialScope,
  });
  final TourismApi api;
  final PublicKind? initialKind;
  final String initialQuery;
  final bool autofocus;
  final bool mealsOnly;
  final String? initialScope;
  @override
  State<SearchResults> createState() => _SearchResultsState();
}

String _searchGroup((String, Json) entry) =>
    entry.$1 == 'services' &&
        records(entry.$2['offers']).any((o) => o['mealMode'] != null)
    ? 'meals'
    : entry.$1;

class _SearchResultsState extends State<SearchResults>
    with RefreshOnChanges<SearchResults> {
  late String? scope = widget.mealsOnly ? 'meals' : widget.initialScope;
  late PublicKind? kind = scope == 'meals'
      ? PublicKind.service
      : widget.initialKind;
  late final search = TextEditingController(text: widget.initialQuery);
  Timer? debounce;
  List<String> recent = const [];
  Json filters = {};
  int page = 1;
  late Future<({List<(String, Json)> rows, int total, bool more})> future;
  @override
  void initState() {
    super.initState();
    load();
    unawaited(loadHistory());
    watchChanges(widget.api, {'catalog'}, () async {
      setState(load);
      await future;
    });
  }

  @override
  void dispose() {
    debounce?.cancel();
    search.dispose();
    super.dispose();
  }

  void load() {
    final paths = switch (scope) {
      'households' || 'products' || 'articles' => [scope!],
      'meals' => ['services'],
      _ =>
        kind != null
            ? [kind!.path]
            : [
                'households',
                'services',
                'rooms',
                'places',
                'products',
                'articles',
              ],
    };
    final text = search.text.trim();
    final requestPage = page;
    final query = {
      ...filters,
      'page': requestPage,
      'pageSize': paths.length > 1 ? 5 : 20,
      if (scope == 'meals') 'meals': 'true',
      if (text.isNotEmpty) 'q': text,
    };
    future =
        Future.wait(
          paths.map((path) async {
            final data = await widget.api.request(
              'GET',
              '/public/$path',
              authenticated: false,
              query: query,
            );
            return (
              rows: records(data['items']).map((item) => (path, item)).toList(),
              total: (data['total'] as num?)?.toInt() ?? 0,
            );
          }),
        ).then(
          (results) => (
            rows: [
              for (var i = 0; i < (query['pageSize'] as int); i++)
                for (final result in results)
                  if (result.rows.length > i) result.rows[i],
            ],
            total: results.fold<int>(0, (sum, result) => sum + result.total),
            more: results.any(
              (result) =>
                  requestPage * (query['pageSize'] as int) < result.total,
            ),
          ),
        );
    future.ignore();
  }

  void change(PublicKind? value, [String? target]) => setState(() {
    kind = value;
    scope = target;
    filters = {};
    page = 1;
    load();
  });

  Future<void> loadHistory() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (mounted) {
        setState(
          () => recent = prefs.getStringList('nep_recent_searches') ?? const [],
        );
      }
    } catch (_) {}
  }

  void submit(String text) {
    debounce?.cancel();
    setState(() {
      page = 1;
      load();
    });
    final term = text.trim();
    if (term.isNotEmpty) {
      saveHistory(
        [term, ...recent.where((value) => value != term)].take(6).toList(),
      );
    }
  }

  Future<void> saveHistory(List<String> values) async {
    setState(() => recent = values);
    try {
      await (await SharedPreferences.getInstance()).setStringList(
        'nep_recent_searches',
        values,
      );
    } catch (_) {}
  }

  void type(String _) {
    debounce?.cancel();
    debounce = Timer(const Duration(milliseconds: 350), () {
      if (mounted) {
        setState(() {
          page = 1;
          load();
        });
      }
    });
  }

  Future<void> filter() async {
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Bộ lọc tìm kiếm',
          initial: filters,
          memberOnly: false,
          fields: [
            if (kind == PublicKind.room) ...const [
              FieldSpec(
                'guests',
                'Số khách',
                kind: InputKind.integer,
                min: 1,
                max: 1000,
              ),
              FieldSpec(
                'minPriceVnd',
                'Giá tối thiểu mỗi đêm (VND)',
                kind: InputKind.integer,
              ),
              FieldSpec(
                'maxPriceVnd',
                'Giá tối đa mỗi đêm (VND)',
                kind: InputKind.integer,
              ),
            ],
            if (kind == PublicKind.service) ...const [
              FieldSpec(
                'categoryId',
                'Danh mục',
                kind: InputKind.reference,
                source: ReferenceSource(
                  '/public/categories',
                  query: {'kind': 'SERVICE'},
                  public: true,
                ),
              ),
              FieldSpec(
                'pricingType',
                'Cách tính tiền',
                kind: InputKind.choice,
                choices: {
                  'PER_PERSON': 'Theo người',
                  'PER_GROUP': 'Theo nhóm',
                  'PER_TRIP': 'Theo chuyến',
                  'FIXED_PACKAGE': 'Gói cố định',
                  'PER_HOUR': 'Theo giờ',
                  'PER_UNIT': 'Theo đơn vị',
                },
              ),
              FieldSpec(
                'participationMode',
                'Cách tham gia',
                kind: InputKind.choice,
                choices: {'SHARED': 'Bán ghép', 'EXCLUSIVE': 'Thuê riêng'},
              ),
            ],
            if (kind == PublicKind.place)
              const FieldSpec('locality', 'Địa phương', maxLength: 200),
          ],
          action: 'Áp dụng bộ lọc',
          validatePayload: (d) =>
              d['minPriceVnd'] != null &&
                  d['maxPriceVnd'] != null &&
                  (d['minPriceVnd'] as int) > (d['maxPriceVnd'] as int)
              ? 'Giá tối thiểu không được lớn hơn tối đa.'
              : null,
          save: (d) async => d,
        ),
      ),
    );
    if (result != null && mounted) {
      setState(() {
        filters = result;
        page = 1;
        load();
      });
    }
  }

  void openFilter() {
    filter();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      titleSpacing: 0,
      title: TextField(
        controller: search,
        autofocus: widget.autofocus,
        maxLength: 100,
        decoration: InputDecoration(
          counterText: '',
          hintText: 'Tên dịch vụ, điểm đến…',
          prefixIcon: const Icon(Icons.search, size: 19),
          suffixIcon: IconButton(
            tooltip: 'Xóa tìm kiếm',
            icon: const Icon(Icons.cancel, size: 17, color: uiMuted),
            onPressed: () => setState(() {
              debounce?.cancel();
              search.clear();
              page = 1;
              load();
            }),
          ),
        ),
        style: const TextStyle(fontSize: 14),
        textInputAction: TextInputAction.search,
        onSubmitted: submit,
        onChanged: type,
      ),
      actions: [
        if (kind != null)
          IconButton(
            tooltip: 'Bộ lọc',
            onPressed: openFilter,
            icon: const Icon(Icons.tune),
          ),
      ],
    ),
    body: Column(
      children: [
        SizedBox(
          width: double.infinity,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                for (final entry in <(PublicKind?, String?, String)>[
                  (null, null, 'Tất cả'),
                  (null, 'households', 'Hộ dân'),
                  (PublicKind.room, null, 'Lưu trú'),
                  (PublicKind.service, null, 'Trải nghiệm'),
                  (PublicKind.service, 'meals', 'Đặt món'),
                  (PublicKind.place, null, 'Điểm phục vụ'),
                  (null, 'products', 'Đặc sản'),
                  (null, 'articles', 'Bài viết'),
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: _Pill(
                      entry.$3,
                      active: kind == entry.$1 && scope == entry.$2,
                      onTap: () => change(entry.$1, entry.$2),
                    ),
                  ),
              ],
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 0, 14, 10),
          child: Row(
            children: [
              if (kind != null)
                _Pill(
                  'Lọc${filters.isEmpty ? '' : ' (${filters.length})'}',
                  icon: Icons.filter_alt_outlined,
                  onTap: openFilter,
                  color: uiMint,
                ),
              const Spacer(),
              IconButton(
                tooltip: 'Bản đồ',
                onPressed: () => _push(
                  context,
                  _ReferenceMap(api: widget.api, locality: search.text.trim()),
                ),
                icon: const Icon(Icons.map_outlined, color: uiGreen),
              ),
            ],
          ),
        ),
        if (filters.isNotEmpty)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => setState(() {
                filters = {};
                page = 1;
                load();
              }),
              child: const Text('Xóa bộ lọc'),
            ),
          ),
        Expanded(
          child:
              FutureBuilder<
                ({List<(String, Json)> rows, int total, bool more})
              >(
                future: future,
                builder: (context, snapshot) {
                  if (snapshot.hasError) {
                    return Padding(
                      padding: const EdgeInsets.all(16),
                      child: ErrorPanel(
                        snapshot.error!,
                        retry: () => setState(load),
                      ),
                    );
                  }
                  if (!snapshot.hasData ||
                      snapshot.connectionState == ConnectionState.waiting) {
                    return ListView(
                      padding: const EdgeInsets.all(16),
                      children: const [_CatalogSkeleton()],
                    );
                  }
                  final data = snapshot.data!;
                  return ListView(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    children: [
                      if (search.text.trim().isEmpty && recent.isNotEmpty) ...[
                        _SectionTitle(
                          'Tìm gần đây',
                          action: 'Xóa',
                          onTap: () => saveHistory([]),
                        ),
                        Wrap(
                          spacing: 8,
                          children: [
                            for (final term in recent)
                              ActionChip(
                                label: Text(term),
                                onPressed: () {
                                  search.text = term;
                                  submit(term);
                                },
                              ),
                          ],
                        ),
                      ],
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Text(
                          'Tìm thấy ${data.total} kết quả',
                          style: const TextStyle(fontSize: 12, color: uiMuted),
                        ),
                      ),
                      if (data.rows.isEmpty)
                        EmptyPanel(
                          'Chưa có nội dung phù hợp. Hãy đổi từ khóa hoặc bộ lọc.',
                          action: OutlinedButton(
                            onPressed: () => setState(() {
                              search.clear();
                              kind = null;
                              scope = null;
                              filters = {};
                              page = 1;
                              load();
                            }),
                            child: const Text('Đặt lại tìm kiếm'),
                          ),
                        ),
                      for (final (group, title) in [
                        ('households', 'Hộ dân'),
                        ('rooms', 'Lưu trú'),
                        ('meals', 'Ẩm thực'),
                        ('services', 'Trải nghiệm và dịch vụ'),
                        ('places', 'Điểm phục vụ'),
                        ('products', 'Đặc sản'),
                        ('articles', 'Câu chuyện bản địa'),
                      ])
                        if (data.rows.any(
                          (entry) => _searchGroup(entry) == group,
                        )) ...[
                          _SectionTitle(title),
                          _CustomerGrid(
                            minWidth: 145,
                            children: [
                              for (final (path, row) in data.rows.where(
                                (entry) => _searchGroup(entry) == group,
                              ))
                                if (path == 'households' ||
                                    path == 'products' ||
                                    path == 'articles')
                                  _CatalogExtraCard(
                                    api: widget.api,
                                    type: path,
                                    row: row,
                                  )
                                else
                                  _ListingCard(
                                    api: widget.api,
                                    item: _Listing(
                                      PublicKind.values.firstWhere(
                                        (kind) => kind.path == path,
                                      ),
                                      row,
                                    ),
                                    compact: true,
                                  ),
                            ],
                          ),
                        ],
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          IconButton(
                            tooltip: 'Trang trước',
                            onPressed: page > 1
                                ? () => setState(() {
                                    page--;
                                    load();
                                  })
                                : null,
                            icon: const Icon(Icons.chevron_left),
                          ),
                          Text(
                            'Trang $page',
                            style: const TextStyle(fontSize: 12),
                          ),
                          IconButton(
                            tooltip: 'Trang sau',
                            onPressed: data.more
                                ? () => setState(() {
                                    page++;
                                    load();
                                  })
                                : null,
                            icon: const Icon(Icons.chevron_right),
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
