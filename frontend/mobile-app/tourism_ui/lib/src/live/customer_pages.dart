part of 'app.dart';

Widget _publicTargetPage(TourismApi api, String type, String id) =>
    switch (type) {
      'households' => PublicHouseholdPage(api: api, id: id),
      'products' => PublicProductPage(api: api, id: id),
      'articles' => _PublicArticlePage(api: api, id: id),
      _ => PublicDetail(
        api: api,
        kind: PublicKind.values.firstWhere((k) => k.path == type),
        id: id,
      ),
    };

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
          duration: const Duration(milliseconds: 1600),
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
      icon: AnimatedSwitcher(
        duration: _motion(context),
        transitionBuilder: (child, animation) =>
            ScaleTransition(scale: animation, child: child),
        child: Icon(
          api.saved.contains(type, id) ? Icons.favorite : Icons.favorite_border,
          key: ValueKey(api.saved.contains(type, id)),
          size: 21,
          color: api.saved.contains(type, id)
              ? const Color(0xffcf3558)
              : uiGreen,
        ),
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
  final text = uri == null ? '$title – Nếp.' : '$title\n$uri';
  if (uri != null && await sharePublicText(text)) return;
  if (!context.mounted) return;
  if (uri != null) {
    try {
      await Clipboard.setData(ClipboardData(text: text));
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã sao chép liên kết mở đúng trang.')),
        );
      }
      return;
    } catch (_) {}
  }
  if (!context.mounted) return;
  await showDialog<void>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: const Text('Chia sẻ nội dung'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (uri == null)
            const Text(
              'Chưa có liên kết công khai. Bạn có thể gửi tên này cho bạn bè.',
            ),
          const SizedBox(height: 12),
          SelectableText(text),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () async {
            try {
              await Clipboard.setData(ClipboardData(text: text));
              if (dialog.mounted) Navigator.pop(dialog);
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Đã sao chép nội dung chia sẻ.'),
                  ),
                );
              }
            } catch (_) {
              // The selectable text remains available for manual copying.
            }
          },
          child: const Text('Sao chép'),
        ),
        TextButton(
          onPressed: () => Navigator.pop(dialog),
          child: const Text('Đóng'),
        ),
      ],
    ),
  );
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

class _PublicHouseholdPageState extends State<PublicHouseholdPage>
    with RefreshOnChanges<PublicHouseholdPage> {
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'catalog'}, () async {
      setState(load);
      await future;
    });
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
            Row(
              children: [
                HouseholdAvatar(
                  api: widget.api,
                  url: h['avatarUrl'] as String?,
                  authenticated: false,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    '${h['title']}',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                ),
              ],
            ),
            if (_strings(details['aliases']).isNotEmpty)
              Text('Còn gọi: ${_strings(details['aliases']).join(', ')}'),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.place_outlined, color: _customerGreen),
              title: Text(
                '${details['locality'] ?? 'Chưa cập nhật địa phương'}',
              ),
            ),
            ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: PublicGallery(
                key: ValueKey(h['revisionId']),
                api: widget.api,
                endpoint: '/public/households/${widget.id}/images',
              ),
            ),
            const SizedBox(height: 16),
            Text('${h['body'] ?? ''}', style: const TextStyle(height: 1.6)),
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
            Card(
              child: ExpansionTile(
                title: const Text('Thông tin và liên hệ'),
                leading: const Icon(Icons.info_outline),
                children: [
                  _PublicInformation(
                    api: widget.api,
                    type: 'HOUSEHOLD',
                    id: widget.id,
                  ),
                  _HouseholdContact(api: widget.api, householdId: widget.id),
                ],
              ),
            ),
            TextButton.icon(
              onPressed: () =>
                  openChat(context, widget.api, 'HOUSEHOLD', widget.id),
              icon: const Icon(Icons.chat_bubble_outline_rounded),
              label: const Text('Nhắn tin với hộ'),
            ),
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
                  leading: ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: SizedBox.square(
                      dimension: 54,
                      child: PublicCover(
                        api: widget.api,
                        endpoint: '/public/${kind.path}/${row['id']}/images',
                        height: 54,
                        fallback: const Icon(Icons.cottage_outlined),
                      ),
                    ),
                  ),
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
            OutlinedButton.icon(
              onPressed: () => _push(
                context,
                _HouseholdProductsPage(api: widget.api, householdId: widget.id),
              ),
              icon: const Icon(Icons.storefront_outlined),
              label: const Text('Sản phẩm của hộ'),
            ),
            PublicReviewsPanel(api: widget.api, householdId: widget.id),
            _HouseholdArticleSection(api: widget.api, householdId: widget.id),
          ],
        );
      },
    ),
  );
}

class _HouseholdArticleSection extends StatefulWidget {
  const _HouseholdArticleSection({
    required this.api,
    required this.householdId,
  });
  final TourismApi api;
  final String householdId;
  @override
  State<_HouseholdArticleSection> createState() =>
      _HouseholdArticleSectionState();
}

class _HouseholdArticleSectionState extends State<_HouseholdArticleSection>
    with RefreshOnChanges<_HouseholdArticleSection> {
  late Future<Json> future;

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'catalog'}, () async {
      setState(load);
      await future;
    });
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/public/households/${widget.householdId}/articles',
      query: {'page': 1, 'pageSize': 6},
      authenticated: false,
    );
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, snapshot) {
      final posts = records(snapshot.data?['items']);
      if (posts.isEmpty) return const SizedBox.shrink();
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const _SectionTitle('Câu chuyện của hộ'),
          _CustomerGrid(
            minWidth: 220,
            children: [
              for (final row in posts)
                _CatalogExtraCard(api: widget.api, type: 'articles', row: row),
            ],
          ),
        ],
      );
    },
  );
}

Widget? _demoEditorialArticle(Json article) {
  if (!const bool.fromEnvironment('DEMO_CATALOG')) return null;
  final title = titleOf(article);
  final (String file, String caption, String link)? image = switch (title) {
    'Bờ biển và những tên gọi quanh Ba Động' ||
    'Bờ biển và những tên gọi quanh Ba Động (mô phỏng)' => (
      'nep_ba_dong.webp',
      'Biển Ba Động · Baoothersks · CC BY 4.0',
      'https://commons.wikimedia.org/wiki/File:Bi%E1%BB%83n_Ba_%C4%90%E1%BB%99ng,_Tr%C3%A0_Vinh.jpg',
    ),
    'Tham quan không gian văn hóa quanh Ao Bà Om' ||
    'Tham quan không gian văn hóa quanh Ao Bà Om (mô phỏng)' => (
      'nep_ao_ba_om.webp',
      'Ao Bà Om · ASM · CC BY-SA 3.0',
      'https://commons.wikimedia.org/wiki/File:Ao_B%C3%A0_Om,_Tr%C3%A0_Vinh.jpg',
    ),
    _ => null,
  };
  if (image == null) return null;
  return Builder(
    builder: (context) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Image.asset(
            'packages/tourism_ui/assets/images/${image.$1}',
            width: double.infinity,
            fit: BoxFit.cover,
            semanticLabel: image.$2,
          ),
        ),
        TextButton(
          onPressed: () =>
              _openExternal(context, Uri.parse(image.$3), image.$3),
          child: Text(
            '${image.$2} · Xem nguồn',
            style: const TextStyle(fontSize: 12),
          ),
        ),
      ],
    ),
  );
}

class _PublicArticlePage extends StatefulWidget {
  const _PublicArticlePage({required this.api, required this.id});
  final TourismApi api;
  final String id;
  @override
  State<_PublicArticlePage> createState() => _PublicArticlePageState();
}

class _PublicArticlePageState extends State<_PublicArticlePage> {
  late Future<Json> future = load();
  Future<Json> load() => widget.api.request(
    'GET',
    '/public/articles/${widget.id}',
    authenticated: false,
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Câu chuyện bản địa'),
      actions: [_SavedButton(api: widget.api, type: 'articles', id: widget.id)],
    ),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return ErrorPanel(
            snapshot.error!,
            retry: () => setState(() {
              future = load();
            }),
          );
        }
        if (!snapshot.hasData) {
          return const Padding(
            padding: EdgeInsets.all(16),
            child: _CatalogSkeleton(),
          );
        }
        final article = object(snapshot.data!['article']);
        final title = titleOf(article);
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 680),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (_demoEditorialArticle(article) case final Widget photo)
                      photo
                    else if (article['householdId'] != null) ...[
                      ClipRRect(
                        borderRadius: BorderRadius.circular(18),
                        child: PublicCover(
                          api: widget.api,
                          endpoint:
                              '/public/households/${article['householdId']}/images',
                          height: 204,
                          fallback: const SizedBox.shrink(),
                        ),
                      ),
                      const SizedBox(height: 14),
                    ],
                    Text(
                      title,
                      style: Theme.of(context).textTheme.headlineMedium
                          ?.copyWith(
                            fontFamily: 'packages/tourism_ui/Playfair',
                            fontWeight: FontWeight.w700,
                          ),
                    ),
                    TextButton.icon(
                      onPressed: () => _push(
                        context,
                        PublicHouseholdPage(
                          api: widget.api,
                          id: article['householdId'].toString(),
                        ),
                      ),
                      icon: const Icon(Icons.cottage_outlined),
                      label: Text(article['householdTitle'].toString()),
                    ),
                    const Divider(),
                    SelectableText(
                      article['body']?.toString() ?? '',
                      style: const TextStyle(fontSize: 16, height: 1.7),
                    ),
                    const SizedBox(height: 20),
                    OutlinedButton.icon(
                      onPressed: () =>
                          _sharePublic(context, 'articles', widget.id, title),
                      icon: const Icon(Icons.ios_share),
                      label: const Text('Chia sẻ'),
                    ),
                  ],
                ),
              ),
            ),
          ],
        );
      },
    ),
  );
}

class PublicProductPage extends StatefulWidget {
  const PublicProductPage({required this.api, required this.id});
  final TourismApi api;
  final String id;

  @override
  State<PublicProductPage> createState() => PublicProductPageState();
}

class PublicProductPageState extends State<PublicProductPage>
    with RefreshOnChanges<PublicProductPage> {
  late Future<Json> future;

  void load() {
    future = widget.api.request(
      'GET',
      '/public/products/${widget.id}',
      authenticated: false,
    );
  }

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'catalog'}, () async {
      setState(load);
      await future;
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Đặc sản địa phương'),
      actions: [_SavedButton(api: widget.api, type: 'products', id: widget.id)],
    ),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return ErrorPanel(snapshot.error!, retry: () => setState(load));
        }
        if (!snapshot.hasData) {
          return const Padding(
            padding: EdgeInsets.all(16),
            child: _CatalogSkeleton(),
          );
        }
        final product = object(snapshot.data!['product']);
        final householdId = product['householdId'].toString();
        final purchase = product['purchaseState'];
        final canBuy = purchase == 'BUY';
        final unit = productUnitLabels[product['saleUnit']];
        final pickup = object(product['pickupInfo']);
        final supply = switch (purchase) {
          'BUY' => 'Còn ${productQuantity(product['availableMinor'])} $unit',
          'SOLD_OUT' => 'Hết hàng',
          'PAUSED' => 'Tạm ngưng nhận đơn',
          'ASK' => 'Cần hỏi trước',
          'SEASONAL' => 'Có theo mùa',
          _ =>
            productSupply[product['availability']] ??
                'Hỏi hộ về khả năng cung cấp',
        };
        final phone = phoneUri(product['contactPhone'] as String?);
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: PublicGallery(
                key: ValueKey(product['publishedRevisionId']),
                api: widget.api,
                endpoint: '/public/products/${widget.id}/images',
              ),
            ),
            const SizedBox(height: 14),
            Text(
              titleOf(product),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            if (product['categoryName'] case final String name) Text(name),
            Text(
              publicProductPrice(product),
              style: Theme.of(context).textTheme.titleLarge
                  ?.copyWith(color: _customerGreen),
            ),
            Align(
              alignment: Alignment.centerLeft,
              child: Chip(label: Text(supply), backgroundColor: _customerMint),
            ),
            const SizedBox(height: 12),
            Text(product['body']?.toString() ?? ''),
            if ((pickup['address'] ?? product['pickup'])
                case final String address)
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.place_outlined),
                title: const Text('Nhận sản phẩm trực tiếp tại hộ'),
                subtitle: Text(address),
              ),
            const SizedBox(height: 12),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.cottage_outlined),
              title: Text(
                product['householdTitle']?.toString() ?? 'Hộ cung cấp',
              ),
              subtitle: product['locality'] == null
                  ? null
                  : Text(product['locality'].toString()),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _push(
                context,
                PublicHouseholdPage(api: widget.api, id: householdId),
              ),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (canBuy)
                  FilledButton.icon(
                    onPressed: () async {
                      if (!widget.api.signedIn)
                        await openAuthentication(context, widget.api);
                      if (!context.mounted || !widget.api.signedIn) return;
                      _push(
                        context,
                        _ProductCheckout(api: widget.api, product: product),
                      );
                    },
                    icon: const Icon(Icons.shopping_bag_outlined),
                    label: const Text('Đặt mua'),
                  ),
                if (purchase == 'SOLD_OUT')
                  const FilledButton(onPressed: null, child: Text('Hết hàng')),
                OutlinedButton.icon(
                  onPressed: () => openChat(
                    context,
                    widget.api,
                    'HOUSEHOLD',
                    householdId,
                    initialMessage:
                        'Tôi muốn hỏi mua ${titleOf(product)}. Nhà mình còn hàng không?',
                  ),
                  icon: const Icon(Icons.forum_outlined),
                  label: Text(switch (purchase) {
                    'ASK' => 'Hỏi sản phẩm',
                    'SEASONAL' => 'Hỏi khả năng cung cấp',
                    _ => 'Liên hệ hộ',
                  }),
                ),
                if (phone != null)
                  OutlinedButton.icon(
                    onPressed: () =>
                        _openExternal(context, phone, product['contactPhone']),
                    icon: const Icon(Icons.call_outlined),
                    label: const Text('Gọi hộ'),
                  ),
                OutlinedButton.icon(
                  onPressed: () => _sharePublic(
                    context,
                    'products',
                    widget.id,
                    titleOf(product),
                  ),
                  icon: const Icon(Icons.ios_share),
                  label: const Text('Chia sẻ'),
                ),
              ],
            ),
          ],
        );
      },
    ),
  );
}

class _HouseholdProductsPage extends StatefulWidget {
  const _HouseholdProductsPage({required this.api, required this.householdId});
  final TourismApi api;
  final String householdId;

  @override
  State<_HouseholdProductsPage> createState() => _HouseholdProductsPageState();
}

class _HouseholdProductsPageState extends State<_HouseholdProductsPage>
    with RefreshOnChanges<_HouseholdProductsPage> {
  int page = 1;
  late Future<Json> future = load();
  @override
  void initState() {
    super.initState();
    watchChanges(widget.api, {'catalog'}, () async {
      setState(() {
        future = load();
      });
      await future;
    });
  }

  Future<Json> load() => widget.api.request(
    'GET',
    '/public/products',
    query: {'householdId': widget.householdId, 'page': page, 'pageSize': 20},
    authenticated: false,
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Sản phẩm của hộ')),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return ErrorPanel(
            snapshot.error!,
            retry: () => setState(() {
              future = load();
            }),
          );
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final rows = records(snapshot.data!['items']);
        if (rows.isEmpty) {
          return const EmptyPanel('Hộ chưa có sản phẩm đang giới thiệu.');
        }
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            for (final product in rows)
              Card(
                child: ExpansionTile(
                  leading: const Icon(Icons.storefront_outlined),
                  title: Text(titleOf(product)),
                  subtitle: Text(publicProductPrice(product)),
                  children: [
                    PublicGallery(
                      key: ValueKey(product['publishedRevisionId']),
                      api: widget.api,
                      endpoint: '/public/products/${product['id']}/images',
                    ),
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          Text(product['body'].toString()),
                          TextButton(
                            onPressed: () => _push(
                              context,
                              PublicProductPage(
                                api: widget.api,
                                id: '${product['id']}',
                              ),
                            ),
                            child: const Text('Xem sản phẩm và liên hệ'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            PageButtons(
              page: page,
              total: snapshot.data!['total'] as int,
              onPage: (next) => setState(() {
                page = next;
                future = load();
              }),
            ),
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

class _PublicHouseholdsPageState extends State<PublicHouseholdsPage>
    with RefreshOnChanges<PublicHouseholdsPage> {
  final search = TextEditingController();
  int page = 1;
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'catalog'}, () async {
      setState(load);
      await future;
    });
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

class _HouseholdCatalogPageState extends State<HouseholdCatalogPage>
    with RefreshOnChanges<HouseholdCatalogPage> {
  int page = 1;
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'catalog'}, () async {
      setState(load);
      await future;
    });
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
              ? 'Hộ chưa xác nhận lại thông tin và giá hiện tại. Bạn có thể nhắn tin để hỏi trước khi đặt.'
              : 'Hộ xác nhận thông tin/giá: ${dateText(stamp.toUtc().add(const Duration(hours: 7)))} (giờ Việt Nam).',
          style: const TextStyle(fontSize: 12, color: uiMuted),
        ),
      );
    },
  );
}

class SavedCatalogPage extends StatefulWidget {
  const SavedCatalogPage({super.key, required this.api, this.onBrowse});
  final TourismApi api;
  final VoidCallback? onBrowse;
  @override
  State<SavedCatalogPage> createState() => _SavedCatalogPageState();
}

class _SavedCatalogPageState extends State<SavedCatalogPage> {
  late Future<void> future;
  String? kind;
  bool newestFirst = true;
  @override
  void initState() {
    super.initState();
    future = widget.api.saved.load();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Đã lưu'),
      actions: [_CustomerCartButton(widget.api)],
    ),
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
            final ordered = newestFirst ? refs.reversed : refs;
            final filtered = ordered.where(
              (ref) => kind == null || ref['type'] == kind,
            );
            final estimable = refs
                .where((r) => ['rooms', 'services'].contains(r['type']))
                .toList();
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (refs.isNotEmpty ||
                    MediaQuery.sizeOf(context).width >= 600) ...[
                  const Text(
                    'Lưu trên thiết bị này',
                    style: TextStyle(color: _customerMuted, fontSize: 13),
                  ),
                  Row(
                    children: [
                      Expanded(
                        child: SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              for (final (type, label) in <(String?, String)>[
                                (null, 'Tất cả'),
                                ('households', 'Hộ dân'),
                                ('rooms', 'Lưu trú'),
                                ('services', 'Dịch vụ'),
                                ('products', 'Đặc sản'),
                                ('articles', 'Bài viết'),
                                ('places', 'Điểm phục vụ'),
                              ])
                                Padding(
                                  padding: const EdgeInsets.only(right: 8),
                                  child: ChoiceChip(
                                    label: Text(label),
                                    selected: kind == type,
                                    onSelected: (_) =>
                                        setState(() => kind = type),
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: newestFirst
                            ? 'Đang hiển thị mục lưu gần nhất trước'
                            : 'Đang hiển thị mục lưu lâu nhất trước',
                        onPressed: () =>
                            setState(() => newestFirst = !newestFirst),
                        icon: const Icon(Icons.sort_rounded),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                ],
                if (filtered.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: 48,
                      horizontal: 12,
                    ),
                    child: Column(
                      children: [
                        const CustomPaint(
                          size: Size(160, 136),
                          painter: _DeltaArt(_Scene.map),
                        ),
                        const SizedBox(height: 16),
                        Text(
                          refs.isEmpty
                              ? 'Lưu lại nơi bạn muốn đến'
                              : 'Nhóm này chưa có mục đã lưu',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 10),
                        const Text(
                          'Chạm vào trái tim trên ảnh để lưu địa điểm và dịch vụ trên thiết bị này.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: _customerMuted),
                        ),
                        if (widget.onBrowse != null) ...[
                          const SizedBox(height: 20),
                          FilledButton(
                            onPressed: widget.onBrowse,
                            child: const Text('Khám phá dịch vụ'),
                          ),
                        ],
                      ],
                    ),
                  ),
                for (final ref in filtered)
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
                    child: const Text('Ước tính chi phí cho nhóm'),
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
      final (root, label) = switch (type) {
        'households' => ('household', 'Hộ dân'),
        'products' => ('product', 'Đặc sản'),
        'articles' => ('article', 'Bài viết'),
        _ => (
          PublicKind.values.firstWhere((k) => k.path == type).root,
          PublicKind.values.firstWhere((k) => k.path == type).title,
        ),
      };
      final unavailable =
          s.error is ApiFailure && (s.error as ApiFailure).code == 'NOT_FOUND';
      if (s.hasData && ['rooms', 'services', 'places'].contains(type))
        return Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: _ListingCard(
            api: widget.api,
            item: _Listing(
              PublicKind.values.firstWhere((k) => k.path == type),
              object(s.data![root]),
            ),
          ),
        );
      if (s.hasData)
        return Padding(
          padding: const EdgeInsets.only(bottom: 14),
          child: _CatalogExtraCard(
            api: widget.api,
            type: type,
            row: object(s.data![root]),
          ),
        );
      return Card(
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 12,
            vertical: 8,
          ),
          leading: s.hasData && type != 'articles'
              ? ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: SizedBox(
                    width: 70,
                    height: 70,
                    child: PublicCover(
                      api: widget.api,
                      endpoint: '/public/$type/$id/images',
                      height: 70,
                      fallback: Container(
                        color: _customerMint,
                        child: const Icon(Icons.image_not_supported_outlined),
                      ),
                    ),
                  ),
                )
              : const Icon(Icons.bookmark_outline),
          title: Text(
            s.hasData
                ? titleOf(object(s.data![root]))
                : unavailable
                ? 'Nội dung không còn công khai'
                : s.hasError
                ? 'Chưa tải được · Bấm để thử lại'
                : 'Đang kiểm tra…',
          ),
          subtitle: Text(label),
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
        ),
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
                max: (a['maxQuantity'] as num? ?? 100000).toDouble(),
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
            retry: () => setState(() {
              loading = load();
            }),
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
            Text('Hộ chưa cung cấp ảnh', style: TextStyle(color: uiMuted)),
          ],
        ),
      ),
    ),
  );
}
