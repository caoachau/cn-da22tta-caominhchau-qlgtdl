part of 'app.dart';

String _filterLabel(String key, dynamic value) => switch (key) {
  'guests' => '$value khách',
  'minPriceVnd' => 'Từ ${money(value as int)}',
  'maxPriceVnd' => 'Đến ${money(value as int)}',
  'categoryId' => 'Danh mục đã chọn',
  'pricingType' => _unit({'pricingType': value}),
  'participationMode' => value == 'SHARED' ? 'Bán ghép' : 'Thuê riêng',
  _ => value.toString(),
};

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
  late Future<Json> households, popular, topRated;
  late Future<Json> products;
  late Future<Json> articles;
  late Future<Json> configuredBanners;
  String locality = '';
  int generation = 0;
  ValueNotifier<String>? get province =>
      context.findAncestorStateOfType<_LiveShellState>()?.provinceLabel;
  void openMap() =>
      _push(context, _ReferenceMap(api: widget.api, locality: locality));
  Future<void> locate(bool explicit) async {
    final resolver = context.getInheritedWidgetOfExactType<ProvinceLocator>();
    if (resolver == null) return;
    final id = ++generation;
    String? value;
    try {
      value = await resolver.locate(explicit);
    } catch (_) {}
    if (!mounted || id != generation) return;
    if (value == null) {
      if (explicit)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Không lấy được vị trí. Hãy cho phép định vị hoặc chọn tỉnh, thành phố.',
            ),
          ),
        );
      return;
    }
    province?.value = value;
    if (explicit)
      setState(() {
        locality = value!;
        load();
      });
  }

  @override
  void initState() {
    super.initState();
    load();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) locate(false);
    });
    watchChanges(widget.api, {'catalog', 'home'}, () async {
      setState(load);
      await future;
    });
  }

  Future<Json> section(String path, {int limit = 16, Json query = const {}}) =>
      widget.api.request(
        'GET',
        '/public/$path',
        authenticated: false,
        query: {'page': 1, 'pageSize': limit, ...query},
      );

  void load() {
    final filter = <String, dynamic>{if (locality.isNotEmpty) 'q': locality};
    future = Future.wait([
      for (final kind in [
        PublicKind.service,
        PublicKind.room,
        PublicKind.place,
      ])
        section(kind.path, query: filter).then(
          (data) =>
              records(data['items']).map((row) => _Listing(kind, row)).toList(),
        ),
    ]).then((groups) => groups.expand((items) => items).toList());
    households = section('households', query: filter);
    products = section('products', query: filter);
    articles = section('articles', query: filter);
    popular = rankedHouseholds('BOOKED')..ignore();
    topRated = rankedHouseholds('TOP_RATED')..ignore();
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

  Future<Json> rankedHouseholds(String sort) => section(
    'households',
    query: {'sort': sort, if (locality.isNotEmpty) 'q': locality},
  );

  void search({
    PublicKind? kind,
    String? query,
    String? scope,
    bool autofocus = false,
    bool showFilter = false,
  }) => _push(
    context,
    SearchResults(
      api: widget.api,
      initialKind: kind,
      initialQuery: query ?? locality,
      autofocus: autofocus,
      showFilter: showFilter,
      initialScope: scope,
    ),
  );

  Future<void> chooseLocality() async {
    final result = await showDialog<String>(
      context: context,
      builder: (context) => _LocalityDialog(
        initial: locality,
        locate:
            context.getInheritedWidgetOfExactType<ProvinceLocator>() != null,
      ),
    );
    if (!mounted || result == null) return;
    if (result == '@gps') {
      await locate(true);
      return;
    }
    generation++;
    province?.value = result.isEmpty ? 'Cả nước' : result;
    setState(() {
      locality = result;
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
        padding: EdgeInsets.fromLTRB(grid ? 28 : 16, 0, grid ? 28 : 16, 28),
        children: [
          _SearchEntry(
            onTap: () => search(autofocus: true),
            onFilter: () => search(showFilter: true),
          ),
          const SizedBox(height: 12),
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
          const SizedBox(height: 12),
          LayoutBuilder(
            builder: (context, bounds) {
              final cols = bounds.maxWidth >= 800
                  ? 8
                  : MediaQuery.textScalerOf(context).scale(1) > 1.35 &&
                        bounds.maxWidth < 340
                  ? 2
                  : 4;
              return Wrap(
                runSpacing: 10,
                children: [
                  for (final tile in [
                    _CategoryShortcut(
                      'Lưu trú',
                      _Scene.stay,
                      () => search(kind: PublicKind.room),
                    ),
                    _CategoryShortcut(
                      'Đặt món',
                      _Scene.meal,
                      () => search(scope: 'meals'),
                    ),
                    _CategoryShortcut(
                      'Trải nghiệm',
                      _Scene.river,
                      () => search(kind: PublicKind.service),
                    ),
                    _CategoryShortcut(
                      'Đặc sản',
                      _Scene.basket,
                      () => search(scope: 'products'),
                    ),
                    _CategoryShortcut(
                      'Hộ dân',
                      _Scene.family,
                      () => search(scope: 'households'),
                    ),
                    _CategoryShortcut(
                      'Hướng dẫn',
                      _Scene.map,
                      () =>
                          search(kind: PublicKind.service, query: 'hướng dẫn'),
                    ),
                    _CategoryShortcut(
                      'Thuê xe',
                      _Scene.bike,
                      () => search(kind: PublicKind.service, query: 'thuê xe'),
                    ),
                    _CategoryShortcut('Tất cả', _Scene.all, () => search()),
                  ])
                    SizedBox(width: bounds.maxWidth / cols, child: tile),
                ],
              );
            },
          ),

          _CatalogExtraSection(
            api: widget.api,
            future: popular,
            type: 'households',
            title: 'Nổi bật · Hộ được đặt nhiều',
            onRetry: () => setState(() => popular = rankedHouseholds('BOOKED')),
          ),
          _CatalogExtraSection(
            api: widget.api,
            future: topRated,
            type: 'households',
            title: 'Hộ được đánh giá cao',
            onRetry: () =>
                setState(() => topRated = rankedHouseholds('TOP_RATED')),
          ),
          FutureBuilder<List<_Listing>>(
            future: future,
            builder: (context, snapshot) {
              if (snapshot.hasError) {
                return ErrorPanel(snapshot.error!, retry: () => setState(load));
              }
              if (!snapshot.hasData) {
                return const _CatalogSkeleton(compact: true);
              }
              final items = snapshot.data!;
              if (items.isEmpty) {
                return EmptyPanel(
                  'Chưa có nội dung công khai phù hợp với lựa chọn của bạn.',
                  action: TextButton(
                    onPressed: () => search(),
                    child: const Text('Tìm thêm dịch vụ'),
                  ),
                );
              }
              return Reveal(
                child: Column(
                  children: [
                    for (final group in [
                      ('Bữa cơm nhà', PublicKind.service, true),
                      ('Nơi nghỉ chân', PublicKind.room, false),
                      ('Trải nghiệm địa phương', PublicKind.service, false),
                      ('Điểm đến quanh vùng', PublicKind.place, false),
                    ])
                      if (items.any(
                        (i) => i.kind == group.$2 && i.hasMeals == group.$3,
                      )) ...[
                        _SectionTitle(
                          group.$1,
                          onTap: () => search(
                            kind: group.$2,
                            scope: group.$3 ? 'meals' : null,
                          ),
                        ),
                        _CatalogCarousel(
                          children: [
                            for (final item in items.where(
                              (i) =>
                                  i.kind == group.$2 && i.hasMeals == group.$3,
                            ))
                              _ListingCard(
                                api: widget.api,
                                item: item,
                                compact: true,
                              ),
                          ],
                        ),
                      ],
                  ],
                ),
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
  const _LocalityDialog({required this.initial, this.locate = false});
  final bool locate;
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
    content: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (widget.locate)
          TextButton.icon(
            onPressed: () => Navigator.pop(context, '@gps'),
            icon: const Icon(Icons.my_location),
            label: const Text('Dùng vị trí hiện tại'),
          ),
        TextField(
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
      ],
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
          final bannerHeight = box.maxWidth >= 650
              ? 280.0
              : box.maxWidth < 330
              ? 200.0
              : 182.0;
          return Column(
            children: [
              SizedBox(
                height: bannerHeight + math.max(0, (scale - 1) * 210),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(18),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      PageView.builder(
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
                                  alignment: Alignment.centerLeft,
                                  child: Padding(
                                    padding: EdgeInsets.fromLTRB(
                                      box.maxWidth >= 650 ? 28 : 16,
                                      8,
                                      38,
                                      8,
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
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: box.maxWidth >= 650
                                                  ? 32
                                                  : 20,
                                              color: Colors.white,
                                              height: 1.22,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                          if ((item['body']?.toString() ?? '')
                                              .isNotEmpty) ...[
                                            const SizedBox(height: 5),
                                            Text(
                                              _bannerDescription(item),
                                              maxLines: 2,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: Colors.white,
                                                height: 1.45,
                                              ),
                                            ),
                                          ],
                                          const SizedBox(height: 10),
                                          FilledButton.icon(
                                            onPressed: () => widget.onOpen(
                                              item['target']?.toString() ??
                                                  'all',
                                            ),
                                            style: FilledButton.styleFrom(
                                              foregroundColor: _customerGreen,
                                              backgroundColor: Colors.white,
                                              minimumSize: const Size(44, 44),
                                              shape: const StadiumBorder(),
                                              textStyle: const TextStyle(
                                                fontSize: 13,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                            icon: const Icon(
                                              Icons.arrow_forward_rounded,
                                              size: 19,
                                            ),
                                            iconAlignment: IconAlignment.end,
                                            label: const Text('Khám phá ngay'),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                                Positioned(
                                  top: 0,
                                  right: 0,
                                  child: IconButton(
                                    tooltip: 'Nguồn ảnh',
                                    color: Colors.white,
                                    icon: const Icon(
                                      Icons.info_outline,
                                      size: 19,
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
                                  ),
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                      if (items.length > 1)
                        Positioned(
                          right: 2,
                          bottom: 0,
                          child: Wrap(
                            alignment: WrapAlignment.center,
                            children: [
                              for (var page = 0; page < items.length; page++)
                                Semantics(
                                  selected: page == index,
                                  child: IconButton(
                                    tooltip: 'Xem ảnh giới thiệu ${page + 1}',
                                    onPressed: () {
                                      if (MediaQuery.disableAnimationsOf(
                                        context,
                                      )) {
                                        controller.jumpToPage(page);
                                      } else {
                                        controller.animateToPage(
                                          page,
                                          duration: const Duration(
                                            milliseconds: 220,
                                          ),
                                          curve: Curves.easeOut,
                                        );
                                      }
                                    },
                                    icon: AnimatedContainer(
                                      duration: _motion(context),
                                      width: page == index ? 18 : 7,
                                      height: 7,
                                      decoration: BoxDecoration(
                                        color: page == index
                                            ? Colors.white
                                            : Colors.white60,
                                        borderRadius: BorderRadius.circular(8),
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
            ],
          );
        },
      );
    },
  );
}

class _SearchEntry extends StatelessWidget {
  const _SearchEntry({required this.onTap, required this.onFilter});
  final VoidCallback onTap, onFilter;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8),
    child: Material(
      color: Colors.white,
      shadowColor: const Color(0x220d3455),
      elevation: 3,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0xffdfe8f3)),
      ),
      clipBehavior: Clip.antiAlias,
      child: Row(
        children: [
          Expanded(
            child: InkWell(
              onTap: onTap,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(13, 14, 0, 14),
                child: Row(
                  children: [
                    const Icon(
                      Icons.search_rounded,
                      size: 21,
                      color: Color(0xff8aa0bd),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        MediaQuery.sizeOf(context).width < 360
                            ? 'Tìm nơi ở, trải nghiệm…'
                            : 'Tìm homestay, trải nghiệm, ẩm thực…',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Color(0xff788fad),
                          fontSize: 13,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          IconButton(
            tooltip: 'Bộ lọc tìm kiếm',
            onPressed: onFilter,
            icon: const Icon(
              Icons.tune_rounded,
              size: 20,
              color: Color(0xff59708e),
            ),
          ),
        ],
      ),
    ),
  );
}

class _CatalogCarousel extends StatefulWidget {
  const _CatalogCarousel({required this.children, this.maxCardWidth = 224});
  final List<Widget> children;
  final double maxCardWidth;

  @override
  State<_CatalogCarousel> createState() => _CatalogCarouselState();
}

class _CatalogCarouselState extends State<_CatalogCarousel> {
  final controller = ScrollController();

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final width = math.min(box.maxWidth * .76, widget.maxCardWidth);
      final behavior = ScrollConfiguration.of(context);
      return ScrollConfiguration(
        behavior: behavior.copyWith(
          dragDevices: {...behavior.dragDevices, PointerDeviceKind.mouse},
        ),
        child: Scrollbar(
          controller: controller,
          child: SingleChildScrollView(
            controller: controller,
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final (i, card) in widget.children.indexed)
                  Padding(
                    padding: EdgeInsets.only(left: i == 0 ? 0 : 12),
                    child: SizedBox(width: width, child: card),
                  ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

class _CatalogExtraSection extends StatelessWidget {
  const _CatalogExtraSection({
    required this.api,
    required this.future,
    required this.type,
    required this.title,
    this.onMore,
    required this.onRetry,
  });
  final TourismApi api;
  final Future<Json> future;
  final String type, title;
  final VoidCallback? onMore;
  final VoidCallback onRetry;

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
      final showRanking = rows.any(
        (row) => row['bookingCount'] is num || row['averageRating'] is num,
      );
      return Padding(
        padding: const EdgeInsets.only(top: 22),
        child: Column(
          children: [
            _SectionTitle(title, onTap: onMore),
            _CatalogCarousel(
              maxCardWidth: type == 'articles' ? 360 : 258,
              children: [
                for (final row in rows)
                  _CatalogExtraCard(
                    api: api,
                    type: type,
                    row: row,
                    compact: true,
                    showRanking: showRanking,
                  ),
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
    this.categoryLabel,
    this.compact = false,
    this.showRanking = false,
  });
  final TourismApi api;
  final String type;
  final Json row;
  final String? categoryLabel;
  final bool compact, showRanking;

  @override
  Widget build(BuildContext context) {
    final product = type == 'products';
    final article = type == 'articles';
    final id = row['id'].toString();
    final subtitle = product
        ? publicProductPrice(row)
        : article
        ? row['householdTitle']?.toString()
        : object(row['details'])['locality']?.toString();
    final ranking = [
      if (row['bookingCount'] case final num count) '${count.toInt()} lượt đặt',
      if (row['averageRating'] case final num rating)
        '★ ${rating.toStringAsFixed(1).replaceAll('.', ',')} · ${row['reviewCount']} đánh giá',
    ];
    const rankingStyle = TextStyle(color: _customerGreen, fontSize: 12);
    const subtitleStyle = TextStyle(color: _customerMuted, fontSize: 13);
    void open() => _push(context, _publicTargetPage(api, type, id));
    return Semantics(
      label: 'Xem chi tiết ${titleOf(row)}',
      button: true,
      container: true,
      explicitChildNodes: true,
      onTap: open,
      child: Card(
        margin: EdgeInsets.zero,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          excludeFromSemantics: true,
          onTap: open,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Stack(
                children: [
                  if (article && row['householdId'] != null)
                    PublicCover(
                      api: api,
                      endpoint:
                          '/public/households/${row['householdId']}/images',
                      height: 154,
                      fallback: const _NoPublicPhoto(height: 154),
                    )
                  else if (article)
                    const _NoPublicPhoto(height: 154)
                  else
                    PublicCover(
                      key: ValueKey((
                        type,
                        id,
                        row['revisionId'] ?? row['publishedRevisionId'],
                      )),
                      api: api,
                      endpoint: '/public/$type/$id/images',
                      height: 154,
                      fallback: const _NoPublicPhoto(height: 154),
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
                    if (categoryLabel != null)
                      _SearchCategoryLabel(categoryLabel!),

                    Text(
                      titleOf(row),
                      maxLines: compact ? 1 : null,
                      overflow: compact ? TextOverflow.ellipsis : null,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                      ),
                    ),
                    if (compact) ...[
                      if (showRanking)
                        _CatalogCardLine(
                          ranking.join(' · '),
                          style: rankingStyle,
                        ),
                      _CatalogCardLine(subtitle, style: subtitleStyle),
                    ] else ...[
                      for (final metric in ranking)
                        Text(metric, style: rankingStyle),
                      if (subtitle != null)
                        Text(subtitle, style: subtitleStyle),
                    ],
                  ],
                ),
              ),
            ],
          ),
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
    this.showFilter = false,
  });
  final bool showFilter;
  final TourismApi api;
  final PublicKind? initialKind;
  final String initialQuery;
  final bool autofocus;
  final bool mealsOnly;
  final String? initialScope;
  @override
  State<SearchResults> createState() => _SearchResultsState();
}

const _searchCategories = [
  ('households', 'Hộ dân', Icons.cottage_outlined),
  ('rooms', 'Lưu trú', Icons.bed_outlined),
  ('meals', 'Ẩm thực', Icons.restaurant_outlined),
  ('services', 'Trải nghiệm và dịch vụ', Icons.landscape_outlined),
  ('rentals', 'Cho thuê', Icons.pedal_bike_outlined),
  ('places', 'Điểm phục vụ', Icons.location_on_outlined),
  ('products', 'Đặc sản', Icons.shopping_basket_outlined),
  ('articles', 'Câu chuyện bản địa', Icons.article_outlined),
];

String _searchGroup((String, Json) entry) {
  if (entry.$1 != 'services') return entry.$1;
  final code = at(entry.$2, 'category.code');
  final offers = records(entry.$2['offers']);
  if (code == 'CUISINE' || offers.any((o) => o['mealMode'] != null)) {
    return 'meals';
  }
  if (code == 'EQUIPMENT_RENTAL' ||
      offers.any((o) => o['rentalPeriod'] != null)) {
    return 'rentals';
  }
  return 'services';
}

class _SearchResultsState extends State<SearchResults>
    with RefreshOnChanges<SearchResults> {
  late String? scope = widget.mealsOnly ? 'meals' : widget.initialScope;
  late PublicKind? kind = scope == 'meals'
      ? PublicKind.service
      : widget.initialKind;
  final _selectedCategory = GlobalKey();
  void showActiveCategory() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final target = _selectedCategory.currentContext;
      if (target != null)
        Scrollable.ensureVisible(
          target,
          alignment: .5,
          duration: _motion(context),
        );
    });
  }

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
    showActiveCategory();
    if (widget.showFilter)
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) openFilter();
      });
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
      if (scope == 'meals')
        'meals': 'true'
      else if (kind == PublicKind.service && paths.singleOrNull == 'services')
        'meals': 'false',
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

  bool alphabetical = false;
  List<(String, Json)> sortedGroup(List<(String, Json)> rows, String group) {
    final result = rows.where((row) => _searchGroup(row) == group).toList();
    if (alphabetical)
      result.sort(
        (a, b) =>
            foldSearchText(titleOf(a.$2))
                .compareTo(foldSearchText(titleOf(b.$2))),
      );
    return result;
  }

  Future<void> selectOrder() async {
    final value = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Sắp xếp từng nhóm trên trang này',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            for (final (v, label) in [
              (false, 'Mặc định'),
              (true, 'Tên từ A đến Z'),
            ])
              ListTile(
                title: Text(label),
                trailing: Icon(
                  v == alphabetical
                      ? Icons.radio_button_checked
                      : Icons.radio_button_unchecked,
                ),
                onTap: () => Navigator.pop(c, v),
              ),
          ],
        ),
      ),
    );
    if (mounted && value != null) setState(() => alphabetical = value);
  }

  void change(PublicKind? value, [String? target]) => setState(() {
    kind = value;
    scope = target;
    showActiveCategory();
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
        settings: const CustomerFocusRoute(),
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Bộ lọc tìm kiếm',
          mealsOnly: scope == 'meals'
              ? true
              : kind == PublicKind.service
              ? false
              : null,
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

  Future<void> openFilter() async {
    FocusScope.of(context).unfocus();
    if (kind == null) {
      final target = await showModalBottomSheet<PublicKind>(
        context: context,
        showDragHandle: true,
        builder: (c) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Bạn muốn lọc theo loại nào?',
                style: TextStyle(fontWeight: FontWeight.bold, fontSize: 17),
              ),
              for (final (k, label, icon) in [
                (PublicKind.room, 'Lưu trú', Icons.bed_outlined),
                (
                  PublicKind.service,
                  'Trải nghiệm và ẩm thực',
                  Icons.local_dining_outlined,
                ),
                (PublicKind.place, 'Điểm phục vụ', Icons.place_outlined),
              ])
                ListTile(
                  leading: Icon(icon, color: _customerGreen),
                  title: Text(label),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.pop(c, k),
                ),
            ],
          ),
        ),
      );
      if (!mounted || target == null) return;
      change(target);
    }
    await filter();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      titleSpacing: 0,
      backgroundColor: Colors.white,
      leadingWidth: 44,
      title: TextField(
        controller: search,
        autofocus: widget.autofocus,
        maxLength: 100,
        decoration: InputDecoration(
          counterText: '',
          hintText: 'Tìm homestay, trải nghiệm, ẩm thực…',
          isDense: true,
          filled: true,
          fillColor: const Color(0xfff1f5f9),
          contentPadding: const EdgeInsets.symmetric(vertical: 12),
          border: const OutlineInputBorder(
            borderRadius: BorderRadius.all(Radius.circular(30)),
            borderSide: BorderSide.none,
          ),
          enabledBorder: const OutlineInputBorder(
            borderRadius: BorderRadius.all(Radius.circular(30)),
            borderSide: BorderSide.none,
          ),
          focusedBorder: const OutlineInputBorder(
            borderRadius: BorderRadius.all(Radius.circular(30)),
            borderSide: BorderSide(color: Color(0xffbddaca)),
          ),
          prefixIcon: const Icon(
            Icons.search_rounded,
            size: 19,
            color: _customerGreen,
          ),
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
        IconButton(
          tooltip: 'Bộ lọc tìm kiếm',
          onPressed: openFilter,
          icon: Badge(
            isLabelVisible: filters.isNotEmpty,
            child: const Icon(
              Icons.tune_rounded,
              color: _customerGreen,
              size: 21,
            ),
          ),
        ),
      ],
    ),
    body: Column(
      children: [
        SizedBox(
          width: double.infinity,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
            child: Row(
              children: [
                for (final entry in <(PublicKind?, String?, String)>[
                  (null, null, 'Tất cả'),
                  (PublicKind.room, null, 'Lưu trú'),
                  (null, 'households', 'Hộ dân'),
                  (PublicKind.service, null, 'Dịch vụ'),
                  (PublicKind.service, 'meals', 'Đặt món'),
                  (PublicKind.place, null, 'Điểm phục vụ'),
                  (null, 'products', 'Đặc sản'),
                  (null, 'articles', 'Bài viết'),
                ])
                  Padding(
                    key: kind == entry.$1 && scope == entry.$2
                        ? _selectedCategory
                        : null,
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
        Container(
          color: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Row(
            children: [
              Expanded(
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _Pill(
                        'Lọc${filters.isEmpty ? '' : ' (${filters.length})'}',
                        icon: Icons.filter_alt_outlined,
                        onTap: openFilter,
                        color: uiMint,
                      ),
                      const SizedBox(width: 8),
                      _Pill(
                        'Giá phòng',
                        icon: Icons.keyboard_arrow_down,
                        onTap: () {
                          if (kind != PublicKind.room) change(PublicKind.room);
                          filter();
                        },
                      ),
                      const SizedBox(width: 8),
                      _Pill(
                        alphabetical ? 'A – Z' : 'Sắp xếp',
                        icon: Icons.sort_rounded,
                        onTap: selectOrder,
                      ),
                      const SizedBox(width: 8),
                      _Pill(
                        'Khu vực',
                        icon: Icons.location_on_outlined,
                        onTap: () async {
                          final result = await showDialog<String>(
                            context: context,
                            builder: (_) =>
                                _LocalityDialog(initial: search.text),
                          );
                          if (mounted && result != null) {
                            search.text = result;
                            submit(result);
                          }
                        },
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 4),
              IconButton(
                tooltip: 'Bản đồ',
                onPressed: () async {
                  final request = future;
                  try {
                    final results = await request;
                    if (!mounted || request != future) return;
                    final places = <String, Json>{};
                    for (final (type, row) in results.rows) {
                      final place = type == 'places'
                          ? row
                          : object(row['place']);
                      if (place['id'] != null)
                        places[place['id'].toString()] = place;
                    }
                    _push(
                      context,
                      _ReferenceMap(
                        api: widget.api,
                        matching: places.values.toList(),
                        locality: search.text.trim(),
                      ),
                    );
                  } catch (_) {
                    if (mounted)
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Chưa tải được các điểm trên trang. Vui lòng thử lại.',
                          ),
                        ),
                      );
                  }
                },
                icon: const Icon(
                  Icons.map_outlined,
                  color: _customerGreen,
                  size: 19,
                ),
              ),
            ],
          ),
        ),
        if (filters.isNotEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final key in filters.keys)
                  ActionChip(
                    avatar: const Icon(Icons.close, size: 16),
                    tooltip: 'Bỏ lọc ${_filterLabel(key, filters[key])}',
                    label: Text(_filterLabel(key, filters[key])),
                    onPressed: () => setState(() {
                      filters.remove(key);
                      page = 1;
                      load();
                    }),
                  ),
                TextButton(
                  onPressed: () => setState(() {
                    filters = {};
                    page = 1;
                    load();
                  }),
                  child: const Text('Xóa bộ lọc'),
                ),
              ],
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
                        padding: const EdgeInsets.only(top: 8, bottom: 4),
                        child: Text(
                          '${data.total} kết quả',
                          style: const TextStyle(
                            fontSize: 13,
                            color: _customerMuted,
                          ),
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
                              showActiveCategory();
                              filters = {};
                              page = 1;
                              load();
                            }),
                            child: const Text('Đặt lại tìm kiếm'),
                          ),
                        ),
                      for (final (group, title, icon) in _searchCategories)
                        if (sortedGroup(data.rows, group) case final items
                            when items.isNotEmpty) ...[
                          Padding(
                            padding: const EdgeInsets.only(top: 10, bottom: 12),
                            child: Semantics(
                              header: true,
                              child: Row(
                                children: [
                                  Icon(icon, size: 20, color: _customerGreen),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      title,
                                      style: const TextStyle(
                                        fontSize: 18,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          _CustomerGrid(
                            minWidth: 310,
                            maxColumns: 3,
                            children: [
                              for (final (path, row) in items)
                                if (path == 'households' ||
                                    path == 'products' ||
                                    path == 'articles')
                                  _CatalogExtraCard(
                                    api: widget.api,
                                    type: path,
                                    row: row,
                                    categoryLabel: title,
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
                                    categoryLabel: title,
                                  ),
                            ],
                          ),
                          const SizedBox(height: 16),
                        ],
                      if (data.more || page > 1)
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
