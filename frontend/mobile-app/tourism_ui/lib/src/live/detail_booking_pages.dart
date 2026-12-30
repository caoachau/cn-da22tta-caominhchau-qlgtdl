part of 'app.dart';

class PublicDetail extends StatefulWidget {
  const PublicDetail({
    super.key,
    required this.api,
    required this.kind,
    required this.id,
    this.heroTag,
  });
  final Object? heroTag;
  final TourismApi api;
  final PublicKind kind;
  final String id;
  @override
  State<PublicDetail> createState() => _PublicDetailState();
}

class _PublicDetailState extends State<PublicDetail>
    with RefreshOnChanges<PublicDetail> {
  late Future<Json> future;
  int tab = 0;
  String? selectedOfferId;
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
      '/public/${widget.kind.path}/${widget.id}',
      authenticated: false,
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.white,
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return SafeArea(
            child: Column(
              children: [
                Align(alignment: Alignment.centerLeft, child: BackButton()),
                ErrorPanel(snapshot.error!, retry: () => setState(load)),
              ],
            ),
          );
        }
        if (!snapshot.hasData) {
          return const _DetailLoading();
        }
        final item = _Listing(
          widget.kind,
          object(snapshot.data![widget.kind.root]),
        );
        final supply = item.data['supplyStatus'];
        final paused = supply == 'PAUSED' || supply == 'RETIRED';
        final supplyLabel = supply == 'RETIRED'
            ? 'Đã ngừng phục vụ'
            : 'Tạm ngưng nhận đặt';
        final wide = MediaQuery.sizeOf(context).width >= 960;
        final options = Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              item.offers.length == 1
                  ? 'Thông tin đặt dịch vụ'
                  : 'Chọn cách trải nghiệm',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            for (final offer in item.offers)
              Card(
                child: InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: paused || item.offers.length == 1
                      ? null
                      : () => setState(
                          () => selectedOfferId = offer['id'].toString(),
                        ),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (item.offers.length > 1) ...[
                          Icon(
                            selectedOfferId == offer['id'].toString()
                                ? Icons.radio_button_checked
                                : Icons.radio_button_unchecked,
                            color: _customerGreen,
                          ),
                          const SizedBox(width: 12),
                        ],
                        Expanded(
                          child: _CustomerOffer(api: widget.api, offer: offer),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        );
        return Column(
          children: [
            Expanded(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    flex: 6,
                    child: ListView(
                      padding: EdgeInsets.zero,
                      children: [
                        if (paused)
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
                            child: Notice(
                              '$supplyLabel. Nếu đã đặt, bạn có thể xem thông tin trong Chuyến đi.',
                            ),
                          ),
                        Padding(
                          padding: EdgeInsets.zero,
                          child: ClipRRect(
                            borderRadius: BorderRadius.zero,
                            child: Stack(
                              children: [
                                Hero(
                                  tag: widget.heroTag ?? this,
                                  child: PublicGallery(
                                    api: widget.api,
                                    key: ValueKey(item.data['revisionId']),
                                    endpoint:
                                        '/public/${widget.kind.path}/${widget.id}/images',
                                    height:
                                        MediaQuery.sizeOf(context).width >= 960
                                        ? 350
                                        : (MediaQuery.sizeOf(context).width *
                                                  .72)
                                              .clamp(224, 340)
                                              .toDouble(),
                                    fallback: _NoPublicPhoto(
                                      height: wide ? 240 : 152,
                                    ),
                                  ),
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(10),
                                  child: Row(
                                    children: [
                                      _RoundButton(
                                        Icons.arrow_back_rounded,
                                        'Quay lại',
                                        () => Navigator.pop(context),
                                      ),
                                      const Spacer(),
                                      Material(
                                        color: Colors.white,
                                        shape: const CircleBorder(),
                                        child: _CustomerCartButton(widget.api),
                                      ),
                                      const SizedBox(width: 8),
                                      Material(
                                        color: Colors.white,
                                        shape: const CircleBorder(),
                                        clipBehavior: Clip.antiAlias,
                                        child: _SavedButton(
                                          api: widget.api,
                                          type: widget.kind.path,
                                          id: widget.id,
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      _RoundButton(
                                        Icons.ios_share,
                                        'Chia sẻ liên kết',
                                        () => _sharePublic(
                                          context,
                                          widget.kind.path,
                                          widget.id,
                                          item.title,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 18, 16, 6),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _DetailIntro(
                                api: widget.api,
                                item: item,
                                onHousehold: () => _push(
                                  context,
                                  PublicHouseholdPage(
                                    api: widget.api,
                                    id: '${item.data['householdId']}',
                                  ),
                                ),
                              ),
                              const SizedBox(height: 12),
                              Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                children: item.tags
                                    .map(
                                      (s) => Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 10,
                                          vertical: 7,
                                        ),
                                        decoration: BoxDecoration(
                                          color: const Color(0xfffff9f1),
                                          borderRadius: BorderRadius.circular(
                                            22,
                                          ),
                                          border: Border.all(
                                            color: const Color(0xffffdfad),
                                          ),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(
                                              item.kind == PublicKind.room
                                                  ? Icons.cottage_outlined
                                                  : item.hasMeals
                                                  ? Icons.restaurant
                                                  : Icons.explore_outlined,
                                              size: 14,
                                              color: const Color(0xffae5809),
                                            ),
                                            const SizedBox(width: 5),
                                            Flexible(
                                              child: Text(
                                                s,
                                                style: const TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w500,
                                                  color: Color(0xff924408),
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    )
                                    .toList(),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          child: _DetailTabs(
                            labels: [
                              'Giới thiệu',
                              item.kind == PublicKind.service
                                  ? 'Phương thức'
                                  : 'Tiện nghi',
                              'Đánh giá',
                              'Vị trí',
                            ],
                            active: tab,
                            onSelected: (index) => setState(() => tab = index),
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (tab == 0) ...[
                                Text(
                                  item.data['body']?.toString() ??
                                      'Chủ hộ chưa bổ sung mô tả.',
                                  style: const TextStyle(
                                    fontSize: 14,
                                    color: _customerMuted,
                                    height: 1.65,
                                  ),
                                ),
                                PublicGallery(
                                  api: widget.api,
                                  endpoint:
                                      '/public/${widget.kind.path}/${widget.id}/images',
                                  key: ValueKey(item.data['revisionId']),
                                  thumbnails: true,
                                  height: 85,
                                ),
                              ],
                              if (tab == 1) ...[
                                if (item.kind == PublicKind.service) ...[
                                  if (wide && item.offers.isNotEmpty)
                                    const Text('Chọn cách đặt ở cột bên phải.')
                                  else if (item.offers.isEmpty)
                                    const Text(
                                      'Liên hệ hộ để hỏi giá và cách đặt.',
                                    )
                                  else
                                    options,
                                ] else ...[
                                  for (final s in _strings(
                                    object(item.data['details'])['amenities'],
                                  ))
                                    ListTile(
                                      dense: true,
                                      leading: const Icon(
                                        Icons.check_circle_outline,
                                        color: uiGreen,
                                      ),
                                      title: Text(s),
                                    ),
                                  if (_strings(
                                    object(item.data['details'])['amenities'],
                                  ).isEmpty)
                                    const Text(
                                      'Chưa công khai danh sách tiện nghi.',
                                      style: TextStyle(color: uiMuted),
                                    ),
                                  const SizedBox(height: 12),
                                  if (item.kind == PublicKind.room)
                                    Text(
                                      'Nhận phòng ${item.data['checkInTime']} · Trả phòng ${item.data['checkOutTime']}',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  for (final s in _strings(
                                    object(item.data['details'])['houseRules'],
                                  ))
                                    Padding(
                                      padding: const EdgeInsets.only(top: 10),
                                      child: Text(
                                        '• $s',
                                        style: const TextStyle(fontSize: 12),
                                      ),
                                    ),
                                ],
                              ],
                              if (tab == 3) ...[
                                Text(
                                  item.place['title']?.toString() ?? item.title,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  [
                                    item.location['address'],
                                    item.location['locality'],
                                  ].whereType<String>().join(', '),
                                  style: const TextStyle(
                                    fontSize: 12,
                                    height: 1.7,
                                  ),
                                ),
                                if (item.location['directions'] != null)
                                  Text(item.location['directions'].toString()),
                                const SizedBox(height: 14),
                                OutlinedButton.icon(
                                  onPressed: () =>
                                      _directions(context, item.location),
                                  icon: const Icon(Icons.map_outlined),
                                  label: const Text('Xem bản đồ'),
                                ),
                              ],
                              if (tab == 2)
                                PublicReviewsPanel(
                                  api: widget.api,
                                  householdId: item.data['householdId']
                                      .toString(),
                                ),
                              if (tab == 0 &&
                                  !wide &&
                                  item.offers.isNotEmpty) ...[
                                const SizedBox(height: 16),
                                options,
                              ],
                              if (widget.kind != PublicKind.place)
                                ExpansionTile(
                                  title: const Text(
                                    'Điều kiện và thông tin từ hộ',
                                  ),
                                  tilePadding: EdgeInsets.zero,
                                  expandedCrossAxisAlignment:
                                      CrossAxisAlignment.start,
                                  children: [
                                    if (widget.kind == PublicKind.service) ...[
                                      for (final condition in _strings(
                                        object(
                                          item.data['details'],
                                        )['participationConditions'],
                                      ))
                                        Text('Điều kiện: $condition'),
                                      for (final note in _strings(
                                        object(
                                          item.data['details'],
                                        )['preparationNotes'],
                                      ))
                                        Text('Chuẩn bị: $note'),
                                      if (_strings(
                                        object(
                                          item.data['details'],
                                        )['participationConditions'],
                                      ).isEmpty)
                                        const Text(
                                          'Hộ chưa xác nhận điều kiện tham gia. Nếu đi cùng trẻ em hoặc người lớn tuổi, hãy hỏi hộ về hỗ trợ cần thiết.',
                                        ),
                                    ],
                                    if (widget.kind == PublicKind.room) ...[
                                      for (final rule in _strings(
                                        object(
                                          item.data['details'],
                                        )['houseRules'],
                                      ))
                                        Text('Quy định: $rule'),
                                      for (final term in _strings(
                                        object(
                                          item.data['terms'],
                                        )['excludedItems'],
                                      ))
                                        Text('Chưa gồm: $term'),
                                    ],
                                    _PublicInformation(
                                      api: widget.api,
                                      type: widget.kind == PublicKind.room
                                          ? 'ROOM'
                                          : 'SERVICE',
                                      id: widget.id,
                                    ),
                                  ],
                                ),
                              Wrap(
                                spacing: 8,
                                children: [
                                  TextButton.icon(
                                    onPressed: () async {
                                      if (!widget.api.signedIn) {
                                        await openAuthentication(
                                          context,
                                          widget.api,
                                        );
                                      }
                                      if (context.mounted &&
                                          widget.api.signedIn) {
                                        await sendCustomerQuestion(
                                          context,
                                          widget.api,
                                          householdId:
                                              '${item.data['householdId']}',
                                          serviceId:
                                              widget.kind == PublicKind.service
                                              ? widget.id
                                              : null,
                                        );
                                      }
                                    },
                                    icon: const Icon(
                                      Icons.question_answer_outlined,
                                    ),
                                    label: Text(
                                      widget.kind == PublicKind.service
                                          ? 'Gửi yêu cầu riêng'
                                          : 'Hỏi lịch riêng',
                                    ),
                                  ),
                                  TextButton(
                                    onPressed: () async {
                                      if (!widget.api.signedIn) {
                                        await openAuthentication(
                                          context,
                                          widget.api,
                                        );
                                      }
                                      if (context.mounted &&
                                          widget.api.signedIn) {
                                        await sendCustomerComplaint(
                                          context,
                                          widget.api,
                                          householdId:
                                              '${item.data['householdId']}',
                                          subject: 'Thông tin: ${item.title}',
                                          lockSubject: true,
                                        );
                                      }
                                    },
                                    child: const Text('Báo sai thông tin'),
                                  ),
                                ],
                              ),
                              TextButton.icon(
                                onPressed: () =>
                                    _contact(context, widget.api, item),
                                icon: const Icon(
                                  Icons.phone_outlined,
                                  size: 17,
                                ),
                                label: const Text('Thông tin liên hệ hộ dân'),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (wide)
                    Expanded(
                      flex: 4,
                      child: ListView(
                        padding: const EdgeInsets.all(24),
                        children: [
                          Text(
                            item.title,
                            style: Theme.of(context).textTheme.headlineSmall,
                          ),
                          const SizedBox(height: 12),
                          _Price(item, large: true),
                          const SizedBox(height: 18),
                          if (item.offers.isNotEmpty) options,
                          const SizedBox(height: 12),
                          const Notice(
                            'Chọn lịch để xem giá và số chỗ còn lại.',
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            _BottomActions(
              child: Row(
                children: [
                  _SmallAction(
                    Icons.forum_outlined,
                    'Nhắn tin',
                    () => openChat(
                      context,
                      widget.api,
                      switch (item.kind) {
                        PublicKind.room => 'ROOM',
                        PublicKind.service => 'SERVICE',
                        PublicKind.place => 'HOUSEHOLD',
                      },
                      item.kind == PublicKind.place
                          ? item.data['householdId'].toString()
                          : item.id,
                    ),
                  ),
                  const SizedBox(width: 10),
                  ListenableBuilder(
                    listenable: widget.api.saved,
                    builder: (_, _) => _SmallAction(
                      widget.api.saved.contains(widget.kind.path, widget.id)
                          ? Icons.favorite_rounded
                          : Icons.favorite_outline,
                      'Yêu thích',
                      () => _toggleSaved(
                        context,
                        widget.api,
                        widget.kind.path,
                        widget.id,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: _PrimaryButton(
                      paused
                          ? supplyLabel
                          : item.kind == PublicKind.place
                          ? 'Liên hệ'
                          : 'Đặt ngay',
                      onTap: paused
                          ? null
                          : () async {
                              if (item.kind == PublicKind.place) {
                                _contact(context, widget.api, item);
                                return;
                              }
                              await selectBookingItem(
                                context,
                                widget.api,
                                item.kind.path,
                                item.data,
                                preferredOfferId: item.offers.length == 1
                                    ? item.offers.single['id'].toString()
                                    : selectedOfferId,
                              );
                            },
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    ),
  );
}

class _CustomerOffer extends StatelessWidget {
  const _CustomerOffer({required this.api, required this.offer});
  final TourismApi api;
  final Json offer;
  @override
  Widget build(BuildContext context) {
    final terms = object(offer['terms']);
    final menu = offer['mealMode'] == 'MENU';
    final fixed = offer['mealMode'] == 'HOST_CHOICE';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          offer['name']?.toString() ?? 'Phương thức phục vụ',
          style: Theme.of(context).textTheme.titleMedium
              ?.copyWith(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 6),
        Text(
          _offerPrice(offer),
          style: const TextStyle(
            color: _customerGreen,
            fontWeight: FontWeight.w700,
            fontSize: 17,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          '${offer['minParticipants']}–${offer['maxParticipants']} khách · ${offer['participationMode'] == 'EXCLUSIVE' ? 'Nhóm riêng' : 'Có thể ghép khách'}',
          style: const TextStyle(color: _customerMuted),
        ),
        if (fixed)
          const Text('Hộ chuẩn bị thực đơn theo số khách và ghi chú ăn uống.'),
        if (offer['pricingType'] == 'PER_UNIT')
          Text(
            '${offer['participantsPerUnit']} khách / ${offer['unitLabel']} · Tối đa ${offer['maxUnits']}',
          ),
        if (records(offer['addons']).isNotEmpty)
          ExpansionTile(
            tilePadding: EdgeInsets.zero,
            childrenPadding: EdgeInsets.zero,
            title: Text(menu ? 'Xem thực đơn' : 'Dịch vụ bổ sung'),
            children: [
              for (final addon in records(offer['addons']))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: addon['photoKey'] == null
                      ? null
                      : ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: ApiPhoto(
                            api: api,
                            authenticated: false,
                            url: '/media/${addon['photoKey']}',
                            width: 42,
                            height: 42,
                          ),
                        ),
                  title: Text(addon['name'].toString()),
                  subtitle: Text(
                    [
                      if (addon['unit'] != null) 'Theo ${addon['unit']}',
                      if (addon['maxQuantity'] != null)
                        'Tối đa ${addon['maxQuantity']} mỗi đơn',
                      if (addon['description'] != null) addon['description'],
                      if (addon['note'] != null) addon['note'],
                    ].join(' · '),
                  ),
                  trailing: Text(money((addon['unitPriceVnd'] as num).toInt())),
                ),
            ],
          ),
        ExpansionTile(
          tilePadding: EdgeInsets.zero,
          title: const Text('Thông tin phục vụ'),
          childrenPadding: const EdgeInsets.only(bottom: 8),
          expandedCrossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (terms['scopeDescription'] case final String scope
                when scope.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(scope),
              ),
            for (final (heading, list) in [
              ('Bao gồm', terms['includedItems']),
              ('Chưa gồm', terms['excludedItems']),
            ])
              if (list is List && list.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 5),
                  child: Text('$heading – ${list.join(', ')}'),
                ),
          ],
        ),
      ],
    );
  }
}

class _DetailLoading extends StatelessWidget {
  const _DetailLoading();

  @override
  Widget build(BuildContext context) => SafeArea(
    child: Semantics(
      label: 'Đang tải thông tin',
      liveRegion: true,
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: const [
          Align(alignment: Alignment.centerLeft, child: BackButton()),
          _LoadingBlock(height: 248, radius: 22),
          SizedBox(height: 18),
          FractionallySizedBox(
            alignment: Alignment.centerLeft,
            widthFactor: .78,
            child: _LoadingBlock(height: 27),
          ),
          SizedBox(height: 14),
          FractionallySizedBox(
            alignment: Alignment.centerLeft,
            widthFactor: .48,
            child: _LoadingBlock(height: 12),
          ),
          SizedBox(height: 18),
          _LoadingBlock(height: 64, radius: 14),
        ],
      ),
    ),
  );
}

class _DetailIntro extends StatelessWidget {
  const _DetailIntro({
    required this.item,
    required this.api,
    required this.onHousehold,
  });
  final TourismApi api;

  final _Listing item;
  final VoidCallback onHousehold;

  @override
  Widget build(BuildContext context) => Reveal(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Semantics(
                header: true,
                child: Text(
                  item.title,
                  style: const TextStyle(
                    fontSize: 21,
                    height: 1.25,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ),
            if (item.data['householdId'] != null)
              _HouseRating(api, '${item.data['householdId']}'),
          ],
        ),
        const SizedBox(height: 10),
        if (item.data['householdId'] == null)
          Text(
            item.locality,
            style: const TextStyle(color: _customerMuted, fontSize: 13),
          ),
        if (item.data['householdId'] != null)
          Semantics(
            label: 'Xem trang hộ cung cấp',
            button: true,
            child: InkWell(
              onTap: onHousehold,
              borderRadius: BorderRadius.circular(12),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  children: [
                    ClipOval(
                      child: SizedBox.square(
                        dimension: 42,
                        child: PublicCover(
                          api: api,
                          endpoint:
                              '/public/households/${item.data['householdId']}/images',
                          height: 42,
                          fallback: const Icon(Icons.cottage_outlined),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Hộ gia đình: ${item.data['householdName'] ?? 'Xem trang hộ cung cấp'}',
                            style: const TextStyle(
                              fontWeight: FontWeight.w600,
                              fontSize: 13,
                            ),
                          ),
                          Text(
                            item.locality,
                            style: const TextStyle(
                              color: _customerMuted,
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right, size: 20, color: uiGreen),
                  ],
                ),
              ),
            ),
          ),
        if (item.kind != PublicKind.place) ...[
          const SizedBox(height: 4),
          _Price(item, large: true),
        ],
      ],
    ),
  );
}

class _DetailTabs extends StatelessWidget {
  const _DetailTabs({
    required this.labels,
    required this.active,
    required this.onSelected,
  });

  final List<String> labels;
  final int active;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.transparent,
    child: Padding(
      padding: EdgeInsets.zero,
      child: Row(
        children: [
          for (final (index, label) in labels.indexed)
            Expanded(
              child: Semantics(
                selected: index == active,
                child: AnimatedContainer(
                  duration: motionTime(context, 180),
                  curve: Curves.easeOutCubic,
                  decoration: BoxDecoration(
                    border: Border(
                      bottom: BorderSide(
                        color: index == active
                            ? _customerGreen
                            : _customerBorder,
                        width: index == active ? 2 : 1,
                      ),
                    ),
                  ),
                  child: TextButton(
                    onPressed: () => onSelected(index),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(horizontal: 3),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(10),
                      ),
                    ),
                    child: Text(
                      label,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: index == active
                            ? FontWeight.w700
                            : FontWeight.w500,
                        color: index == active
                            ? _customerGreen
                            : _customerMuted,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

class _RoundButton extends StatelessWidget {
  const _RoundButton(this.icon, this.title, this.onTap);
  final IconData icon;
  final String title;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => TouchFeedback(
    child: IconButton(
      tooltip: title,
      onPressed: onTap,
      style: IconButton.styleFrom(
        backgroundColor: Colors.white,
        minimumSize: const Size(44, 44),
      ),
      icon: Icon(icon, color: uiInk, size: 20),
    ),
  );
}

class _SmallAction extends StatelessWidget {
  const _SmallAction(this.icon, this.title, this.onTap);
  final IconData icon;
  final String title;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(10),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 20, color: uiGreen),
          const SizedBox(height: 4),
          Text(title, style: const TextStyle(fontSize: 9, color: uiMuted)),
        ],
      ),
    ),
  );
}

class _BottomActions extends StatelessWidget {
  const _BottomActions({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colors.white,
      border: Border(top: BorderSide(color: uiBorder)),
    ),
    child: SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
        child: child,
      ),
    ),
  );
}

Future<void> _contact(BuildContext context, TourismApi api, _Listing item) =>
    showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Liên hệ hộ dân'),
        content: SingleChildScrollView(
          child: _HouseholdContact(
            api: api,
            householdId: '${item.data['householdId']}',
            location: item.location,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: const Text('Đóng'),
          ),
        ],
      ),
    );

class ReferenceBooking extends StatefulWidget {
  const ReferenceBooking({
    super.key,
    required this.api,
    required this.kind,
    required this.data,
  });
  final TourismApi api;
  final PublicKind kind;
  final Json data;
  @override
  State<ReferenceBooking> createState() => _ReferenceBookingState();
}

class _ReferenceBookingState extends State<ReferenceBooking> {
  late final item = _Listing(widget.kind, widget.data);
  late final DateTime today;
  late DateTime month;
  DateTime? start, end;
  int guests = 1, offerIndex = 0, units = 1;
  Json get offer => item.offers.isEmpty ? {} : item.offers[offerIndex];
  int get maxGuests =>
      (item.kind == PublicKind.room
              ? item.data['maxGuests']
              : offer['maxParticipants'])
          as int? ??
      1;
  int get minGuests => (offer['minParticipants'] as int?) ?? 1;
  @override
  void initState() {
    super.initState();
    final now = DateTime.now().toUtc().add(const Duration(hours: 7));
    today = DateTime(now.year, now.month, now.day);
    month = DateTime(today.year, today.month);
    guests = minGuests;
  }

  void selectDate(DateTime date) => setState(() {
    if (item.kind != PublicKind.room) {
      start = date;
      end = date;
    } else if (start == null || end != null || !date.isAfter(start!)) {
      start = date;
      end = null;
    } else {
      end = date;
    }
  });
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(
        item.kind == PublicKind.room ? 'Đặt phòng' : 'Đặt trải nghiệm',
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.fromLTRB(16, 6, 16, 24),
      children: [
        _SummaryCard(item),
        const _FeatureNote(
          'Bản xem bố cục · Chưa kiểm tra còn chỗ và chưa gửi yêu cầu đặt.',
          feature: MissingFeature.availability,
        ),
        _Surface(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.kind == PublicKind.room
                    ? 'Chọn ngày lưu trú'
                    : 'Chọn ngày trải nghiệm',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Tháng ${month.month}, ${month.year}',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Tháng trước',
                    onPressed: month.isAfter(DateTime(today.year, today.month))
                        ? () => setState(
                            () => month = DateTime(month.year, month.month - 1),
                          )
                        : null,
                    icon: const Icon(Icons.chevron_left, size: 20),
                  ),
                  IconButton(
                    tooltip: 'Tháng sau',
                    onPressed: () => setState(
                      () => month = DateTime(month.year, month.month + 1),
                    ),
                    icon: const Icon(Icons.chevron_right, size: 20),
                  ),
                ],
              ),
              Row(
                children: [
                  for (final s in ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'])
                    Expanded(
                      child: Text(
                        s,
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 10, color: uiMuted),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 7,
                  mainAxisExtent: 42,
                ),
                itemCount:
                    ((month.weekday -
                                1 +
                                DateTime(month.year, month.month + 1, 0).day) /
                            7)
                        .ceil() *
                    7,
                itemBuilder: (context, index) {
                  final day = index - month.weekday + 2,
                      last = DateTime(month.year, month.month + 1, 0).day;
                  if (day < 1 || day > last) return const SizedBox();
                  final date = DateTime(month.year, month.month, day),
                      past = date.isBefore(today);
                  final selected =
                      start != null &&
                      !date.isBefore(start!) &&
                      (end == null ? date == start : !date.isAfter(end!));
                  return Semantics(
                    button: true,
                    selected: selected,
                    label: 'Ngày ${dateText(date)}',
                    child: InkWell(
                      onTap: past ? null : () => selectDate(date),
                      borderRadius: BorderRadius.circular(24),
                      child: Container(
                        alignment: Alignment.center,
                        margin: const EdgeInsets.symmetric(vertical: 3),
                        decoration: BoxDecoration(
                          color: selected ? uiGreen : Colors.transparent,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          '$day',
                          style: TextStyle(
                            fontSize: 11,
                            color: selected
                                ? Colors.white
                                : past
                                ? const Color(0xFFBEC8D4)
                                : uiInk,
                            fontWeight: selected
                                ? FontWeight.w700
                                : FontWeight.w400,
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
              const Divider(color: uiBorder),
              const Row(
                children: [
                  Icon(Icons.circle, size: 8, color: uiGreen),
                  SizedBox(width: 6),
                  Text(
                    'Đã chọn',
                    style: TextStyle(fontSize: 9, color: uiMuted),
                  ),
                  Spacer(),
                  Text(
                    'Chưa kiểm tra chỗ trống',
                    style: TextStyle(fontSize: 9, color: uiMuted),
                  ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        _Surface(
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Số lượng khách',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      'Tối đa $maxGuests khách${item.kind == PublicKind.room ? '/phòng' : ''}',
                      style: const TextStyle(fontSize: 10, color: uiMuted),
                    ),
                  ],
                ),
              ),
              _Counter(
                value: guests,
                min: minGuests,
                max: maxGuests,
                onChange: (v) => setState(() => guests = v),
                label: 'Số khách',
              ),
            ],
          ),
        ),
        _SectionTitle(
          item.kind == PublicKind.room
              ? 'Phòng đã chọn'
              : 'Chọn phương thức tham gia',
          action: 'Xem chi tiết',
          onTap: () => Navigator.pop(context),
        ),
        if (item.kind == PublicKind.room)
          _Surface(
            child: Row(
              children: [
                const Photo('room', height: 58, width: 60, radius: 10),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        item.title,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Tối đa $maxGuests khách',
                        style: const TextStyle(fontSize: 10, color: uiMuted),
                      ),
                      const SizedBox(height: 5),
                      _Price(item),
                    ],
                  ),
                ),
                const Icon(
                  Icons.radio_button_checked,
                  color: uiGreen,
                  size: 22,
                ),
              ],
            ),
          )
        else
          for (final (i, o) in item.offers.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _Surface(
                onTap: () => setState(() {
                  offerIndex = i;
                  guests = minGuests;
                  units = 1;
                }),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            o['name'].toString(),
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _offerPrice(o),
                            style: const TextStyle(
                              color: uiGreen,
                              fontSize: 12,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${label(o['participationMode'])} · ${o['minParticipants']}–${o['maxParticipants']} khách',
                            style: const TextStyle(
                              fontSize: 10,
                              color: uiMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Icon(
                      i == offerIndex
                          ? Icons.radio_button_checked
                          : Icons.radio_button_unchecked,
                      color: uiGreen,
                      size: 22,
                    ),
                  ],
                ),
              ),
            ),
        if (offer['pricingType'] == 'PER_UNIT')
          _Surface(
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Số ${offer['unitLabel']}',
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
                _Counter(
                  value: units,
                  min: 1,
                  max: offer['maxUnits'] as int? ?? 1,
                  onChange: (v) => setState(() => units = v),
                  label: 'Số đơn vị',
                ),
              ],
            ),
          ),
      ],
    ),
    bottomNavigationBar: _BottomActions(
      child: _PrimaryButton(
        'Tiếp tục',
        icon: Icons.arrow_forward,
        onTap: () {
          if (start == null || end == null) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  item.kind == PublicKind.room
                      ? 'Chọn ngày nhận và ngày trả phòng.'
                      : 'Chọn ngày trải nghiệm.',
                ),
              ),
            );
            return;
          }
          featureAlert(
            context,
            MissingFeature.payment,
            preview: () => _push(
              context,
              ReferenceCheckout(
                api: widget.api,
                kind: item.kind,
                data: item.data,
                start: start!,
                end: end!,
                guests: guests,
                offer: offer,
                units: units,
              ),
            ),
          );
        },
      ),
    ),
  );
}

class _Counter extends StatelessWidget {
  const _Counter({
    required this.value,
    required this.min,
    required this.max,
    required this.onChange,
    required this.label,
  });
  final int value, min, max;
  final ValueChanged<int> onChange;
  final String label;
  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      IconButton(
        tooltip: 'Giảm $label',
        onPressed: value > min ? () => onChange(value - 1) : null,
        icon: const Icon(Icons.remove_circle_outline, size: 23, color: uiMuted),
      ),
      Text(
        '$value',
        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12),
      ),
      IconButton(
        tooltip: 'Tăng $label',
        onPressed: value < max ? () => onChange(value + 1) : null,
        icon: const Icon(Icons.add_circle_outline, size: 23, color: uiGreen),
      ),
    ],
  );
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard(this.item, {this.extra});
  final _Listing item;
  final String? extra;
  @override
  Widget build(BuildContext context) => _Surface(
    padding: const EdgeInsets.all(12),
    child: Row(
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: Photo(
            item.kind == PublicKind.room ? 'pao' : item.image,
            width: 76,
            height: 78,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.title,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 7),
              Text(
                item.locality,
                style: const TextStyle(fontSize: 10, color: uiMuted),
              ),
              const SizedBox(height: 6),
              if (extra != null)
                Text(
                  extra!,
                  style: const TextStyle(fontSize: 10, color: uiMuted),
                )
              else
                _Price(item),
            ],
          ),
        ),
      ],
    ),
  );
}

class ReferenceCheckout extends StatelessWidget {
  const ReferenceCheckout({
    super.key,
    required this.api,
    required this.kind,
    required this.data,
    required this.start,
    required this.end,
    required this.guests,
    this.offer = const {},
    this.units = 1,
  });
  final TourismApi api;
  final PublicKind kind;
  final Json data, offer;
  final DateTime start, end;
  final int guests, units;
  int? get total {
    if (kind == PublicKind.room) {
      return (data['nightlyPriceVnd'] as int) * end.difference(start).inDays;
    }
    final quantity = switch (offer['pricingType']) {
      'PER_PERSON' => guests,
      'PER_GROUP' || 'PER_TRIP' || 'FIXED_PACKAGE' => 1,
      'PER_UNIT' => units,
      _ => null,
    };
    return quantity == null ? null : quantity * (offer['unitPriceVnd'] as int);
  }

  @override
  Widget build(BuildContext context) {
    final item = _Listing(kind, data);
    return Scaffold(
      appBar: AppBar(title: const Text('Thanh toán')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        children: [
          _SectionTitle(
            'Thông tin đặt ${kind == PublicKind.room ? 'phòng' : 'dịch vụ'}',
            action: 'Chỉnh sửa',
            onTap: () => Navigator.pop(context),
          ),
          _SummaryCard(
            item,
            extra:
                '${dateText(start)}${kind == PublicKind.room ? ' – ${dateText(end)}' : ''}\n$guests khách',
          ),
          const _FeatureNote(
            'Thông tin xem thử · Chưa có booking và chưa phát sinh thanh toán.',
            feature: MissingFeature.payment,
          ),
          const _SectionTitle('Thông tin khách hàng'),
          ListenableBuilder(
            listenable: api,
            builder: (context, _) => _Surface(
              onTap: () => api.signedIn
                  ? featureAlert(context, MissingFeature.profile)
                  : openAuthentication(context, api),
              child: Row(
                children: [
                  const CircleAvatar(
                    backgroundColor: Color(0xFFE4EAF2),
                    child: Icon(Icons.person, color: uiMuted),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          api.user?['displayName']?.toString() ??
                              'Đăng nhập để cập nhật',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          api.user?['phone']?.toString() ??
                              'Chưa có số điện thoại',
                          style: const TextStyle(fontSize: 10, color: uiMuted),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, size: 18, color: uiMuted),
                ],
              ),
            ),
          ),
          const _SectionTitle('Mã giảm giá'),
          Row(
            children: [
              Expanded(
                child: TextField(
                  readOnly: true,
                  onTap: () => featureAlert(context, MissingFeature.vouchers),
                  decoration: const InputDecoration(
                    hintText: 'NHẬP MÃ · Chưa hỗ trợ',
                  ),
                ),
              ),
              const SizedBox(width: 10),
              OutlinedButton(
                onPressed: () => featureAlert(context, MissingFeature.vouchers),
                style: OutlinedButton.styleFrom(
                  foregroundColor: uiGreen,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: const Text('Áp dụng'),
              ),
            ],
          ),
          const _SectionTitle('Phương thức thanh toán'),
          _Surface(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                _paymentRow(
                  context,
                  'Ví điện tử (MoMo, ZaloPay)',
                  'Ngoài MVP',
                  Icons.account_balance_wallet,
                  const Color(0xFFAB0065),
                ),
                const Divider(height: 1, color: uiBorder),
                _paymentRow(
                  context,
                  'Thẻ ngân hàng',
                  'Ngoài MVP',
                  Icons.credit_card,
                  const Color(0xFF03ABE2),
                ),
                const Divider(height: 1, color: uiBorder),
                _paymentRow(
                  context,
                  'Thanh toán trực tiếp',
                  'Thỏa thuận với hộ dân',
                  Icons.payments,
                  const Color(0xFF009C73),
                  cash: true,
                ),
              ],
            ),
          ),
          const _SectionTitle('Chi tiết thanh toán'),
          _Surface(
            child: Column(
              children: [
                _amountRow(
                  'Giá dự kiến',
                  total == null ? 'Cần xác nhận thời lượng' : money(total!),
                ),
                const SizedBox(height: 12),
                _amountRow('Giảm giá', 'Chưa áp dụng'),
                const Divider(height: 26, color: uiBorder),
                _amountRow(
                  'Tổng dự kiến',
                  total == null ? 'Liên hệ hộ' : money(total!),
                  strong: true,
                ),
                const SizedBox(height: 10),
                const Text(
                  'Giá tham khảo theo cấu hình đang công khai, chưa phải báo giá được hộ xác nhận.',
                  style: TextStyle(fontSize: 10, color: uiMuted, height: 1.6),
                ),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: _BottomActions(
        child: _PrimaryButton(
          'Thanh toán',
          icon: Icons.lock_outline,
          onTap: () => featureAlert(context, MissingFeature.payment),
        ),
      ),
    );
  }

  Widget _paymentRow(
    BuildContext context,
    String title,
    String subtitle,
    IconData icon,
    Color color, {
    bool cash = false,
  }) => ListTile(
    onTap: () => featureAlert(
      context,
      cash ? MissingFeature.payment : MissingFeature.gateway,
    ),
    leading: Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Icon(icon, color: Colors.white, size: 18),
    ),
    title: Text(title, style: const TextStyle(fontSize: 11)),
    subtitle: Text(
      subtitle,
      style: const TextStyle(fontSize: 9, color: uiMuted),
    ),
    trailing: Icon(
      cash ? Icons.radio_button_checked : Icons.radio_button_unchecked,
      size: 21,
      color: cash ? uiGreen : const Color(0xFFCCD7E6),
    ),
  );
  Widget _amountRow(String title, String value, {bool strong = false}) => Row(
    children: [
      Expanded(
        child: Text(
          title,
          style: TextStyle(
            fontSize: 12,
            fontWeight: strong ? FontWeight.w700 : FontWeight.w400,
          ),
        ),
      ),
      Text(
        value,
        style: TextStyle(
          fontSize: strong ? 15 : 12,
          fontWeight: FontWeight.w700,
          color: strong ? uiGreen : uiInk,
        ),
      ),
    ],
  );
}
