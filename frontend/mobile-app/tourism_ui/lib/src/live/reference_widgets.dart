part of 'app.dart';

const uiGreen = Color(0xFF075B46),
    uiInk = Color(0xFF182D28),
    uiMuted = Color(0xFF526760),
    uiBg = Color(0xFFF4F7F5),
    uiBorder = Color(0xFFDEE7E1),
    uiMint = Color(0xFFE7F4EC);

ThemeData referenceTheme() {
  final base = tourismTheme();
  final controlShape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(14),
  );
  final inputBorder = OutlineInputBorder(
    borderRadius: BorderRadius.circular(14),
    borderSide: const BorderSide(color: Color(0xFF83938B)),
  );
  return base.copyWith(
    scaffoldBackgroundColor: uiBg,
    colorScheme: ColorScheme.fromSeed(
      seedColor: uiGreen,
      primary: uiGreen,
      primaryContainer: uiMint,
      onPrimaryContainer: uiGreen,
      surface: Colors.white,
      onSurface: uiInk,
      outline: const Color(0xFF71867B),
      outlineVariant: uiBorder,
    ),
    textTheme: base.textTheme.apply(bodyColor: uiInk, displayColor: uiInk),
    appBarTheme: base.appBarTheme.copyWith(
      backgroundColor: uiBg,
      foregroundColor: uiInk,
      titleTextStyle: const TextStyle(
        fontFamily: 'packages/tourism_ui/Jakarta',
        fontSize: 17,
        fontWeight: FontWeight.w700,
        color: uiInk,
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: uiGreen,
        foregroundColor: Colors.white,
        minimumSize: const Size(48, 50),
        shape: controlShape,
        textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: uiInk,
        minimumSize: const Size(48, 50),
        side: const BorderSide(color: Color(0xFFB8C8BF)),
        shape: controlShape,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: uiGreen),
    ),
    inputDecorationTheme: base.inputDecorationTheme.copyWith(
      hintStyle: const TextStyle(color: uiMuted, fontSize: 13),
      labelStyle: const TextStyle(color: uiMuted, fontSize: 14),
      helperStyle: const TextStyle(color: uiMuted),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      border: inputBorder,
      enabledBorder: inputBorder,
      focusedBorder: inputBorder.copyWith(
        borderSide: const BorderSide(color: uiGreen, width: 2),
      ),
    ),
    cardTheme: base.cardTheme.copyWith(
      color: Colors.white,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: uiBorder),
      ),
    ),
    dialogTheme: base.dialogTheme.copyWith(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
    ),
  );
}

enum MissingFeature {
  favorites(
    'Yêu thích',
    'Chức năng lưu địa điểm yêu thích chưa được triển khai. Thao tác này chưa lưu dữ liệu.',
  ),
  booking(
    'Đặt chỗ và lịch phục vụ',
    'Bạn có thể đặt phòng và dịch vụ từ trang chi tiết, hoặc quản lý chuyến đi ở mục Đặt chỗ.',
  ),
  payment(
    'Thanh toán trực tiếp',
    'Màn xem thử này không tạo giao dịch. Để đặt thật, thêm phòng/dịch vụ vào giỏ ở trang chi tiết; hộ ghi nhận khoản tiền trong đơn đặt.',
  ),
  gateway(
    'Thanh toán trực tuyến',
    'Ví điện tử và thẻ ngân hàng nằm ngoài MVP. Khách và hộ dân thỏa thuận thanh toán trực tiếp.',
  ),
  messages(
    'Tin nhắn',
    'Chat trong ứng dụng chưa được triển khai và nằm ngoài MVP. Bạn có thể lấy số liên hệ ở trang chi tiết.',
  ),
  notifications(
    'Thông báo',
    'Chưa có API danh sách thông báo dành cho ứng dụng.',
  ),
  reviews(
    'Đánh giá',
    'Mở chuyến đi đã hoàn thành trong mục Đặt chỗ để viết hoặc xem đánh giá.',
  ),
  vouchers(
    'Mã giảm giá',
    'Mã giảm giá chưa có trong phạm vi MVP. Hiện không có mã nào được áp dụng.',
  ),
  map(
    'Bản đồ',
    'Bản đồ tích hợp và định vị chưa có trong MVP. Sơ đồ xem thử không thể hiện vị trí thật, khoảng cách hay chỉ đường.',
  ),
  statistics(
    'Thống kê thu nhập',
    'Biểu đồ thống kê tổng hợp chưa triển khai. Các chứng từ thu/hoàn thực tế đã có trong mục Đơn đặt và sổ tiền.',
  ),
  profile(
    'Chỉnh sửa tài khoản',
    'Hiện đã có đăng ký, đăng nhập và kiểm tra tài khoản. Chỉnh sửa hồ sơ, ảnh đại diện và đổi mật khẩu chưa có API.',
  ),
  availability(
    'Khả năng phục vụ',
    'Ngày chọn chỉ dùng để xem bố cục. Chưa kiểm tra phòng trống, lịch dịch vụ, sức chứa hoặc tài nguyên.',
  ),
  sorting(
    'Sắp xếp phổ biến',
    'Chưa có dữ liệu đặt dịch vụ và đánh giá để xếp hạng phổ biến. Danh sách hiện theo thứ tự công khai từ hệ thống.',
  );

  const MissingFeature(this.title, this.description);
  final String title, description;
}

Future<void> featureAlert(
  BuildContext context,
  MissingFeature feature, {
  VoidCallback? preview,
}) async {
  final show = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      icon: const Icon(Icons.info_outline, color: uiGreen),
      title: Text(feature.title),
      content: Text('Chức năng chưa khả dụng\n\n${feature.description}'),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, false),
          child: const Text('Đã hiểu'),
        ),
        if (preview != null)
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Xem bố cục'),
          ),
      ],
    ),
  );
  if (show == true && context.mounted) preview?.call();
}

void _push(BuildContext context, Widget page) => Navigator.push(
  context,
  MaterialPageRoute<void>(
    settings: const CustomerFocusRoute(),
    builder: (_) => page,
  ),
);

class _FeatureNote extends StatelessWidget {
  const _FeatureNote(this.text, {this.feature});
  final String text;
  final MissingFeature? feature;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Material(
      color: const Color(0xFFFFF8E8),
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: feature == null ? null : () => featureAlert(context, feature!),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(
                Icons.info_outline,
                size: 15,
                color: Color(0xFF91651F),
              ),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  text,
                  style: const TextStyle(
                    fontSize: 10,
                    height: 1.5,
                    color: Color(0xFF805E28),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _Surface extends StatelessWidget {
  const _Surface({
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
  });
  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(18),
      boxShadow: [
        BoxShadow(
          color: const Color(0xFF273A4A).withValues(alpha: .035),
          blurRadius: 7,
          offset: const Offset(0, 2),
        ),
      ],
    ),
    child: Material(
      color: Colors.white,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: uiBorder),
      ),
      child: InkWell(
        onTap: onTap,
        hoverColor: uiMint.withValues(alpha: .56),
        focusColor: uiMint,
        child: Padding(padding: padding, child: child),
      ),
    ),
  );
}

class _PrimaryButton extends StatelessWidget {
  const _PrimaryButton(this.title, {required this.onTap, this.icon});
  final String title;
  final VoidCallback? onTap;
  final IconData? icon;
  @override
  Widget build(BuildContext context) {
    final button = SizedBox(
      width: double.infinity,
      child: FilledButton(
        onPressed: onTap,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Flexible(
              child: Text(
                title,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
            if (icon != null) ...[
              const SizedBox(width: 10),
              Icon(icon, size: 18),
            ],
          ],
        ),
      ),
    );
    return onTap == null ? button : TouchFeedback(child: button);
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.title, {this.action = 'Xem tất cả', this.onTap});
  final String title, action;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 12, bottom: 4),
    child: Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
          ),
        ),
        if (onTap != null)
          InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(10),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(
                children: [
                  Text(
                    action,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: uiGreen,
                    ),
                  ),
                  const Icon(Icons.chevron_right, size: 17, color: uiGreen),
                ],
              ),
            ),
          ),
      ],
    ),
  );
}

class _Pill extends StatelessWidget {
  const _Pill(
    this.text, {
    this.active = false,
    this.icon,
    this.onTap,
    this.color,
  });
  final String text;
  final bool active;
  final IconData? icon;
  final VoidCallback? onTap;
  final Color? color;
  @override
  Widget build(BuildContext context) => Material(
    color: active ? uiGreen : color ?? const Color(0xFFF0F4F8),
    borderRadius: BorderRadius.circular(22),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(22),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(icon, size: 15, color: active ? Colors.white : uiGreen),
              const SizedBox(width: 5),
            ],
            Text(
              text,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: active ? Colors.white : uiInk,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _UnreadCount extends StatelessWidget {
  const _UnreadCount(this.count);
  final int count;

  @override
  Widget build(BuildContext context) => Badge(
    backgroundColor: const Color(0xFFB42431),
    label: Text(count > 99 ? '99+' : '$count'),
  );
}

class _BottomNavigation extends StatelessWidget {
  const _BottomNavigation({
    required this.selected,
    required this.onSelect,
    this.host = false,
    this.chatCount = 0,
    this.actionCount = 0,
  });
  final int selected;
  final bool host;
  final int chatCount, actionCount;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(
      color: Colors.white,
      border: Border(top: BorderSide(color: uiBorder)),
    ),
    child: SafeArea(
      top: false,
      child: Row(
        children: [
          for (final (i, item)
              in (host
                      ? _hostDestinations
                      : [
                          (Icons.explore_outlined, 'Khám phá'),
                          (Icons.favorite_border_rounded, 'Đã lưu'),
                          (Icons.event_available_outlined, 'Chuyến đi'),
                          (Icons.forum_outlined, 'Tin nhắn'),
                          (Icons.person_outline, 'Cá nhân'),
                        ])
                  .indexed)
            Expanded(
              child: Semantics(
                button: true,
                selected: selected == i,
                label: host && i == 1 && actionCount > 0
                    ? '${item.$2}, $actionCount đơn và yêu cầu cần xử lý'
                    : !host && i == 3 && chatCount > 0
                    ? '${item.$2}, $chatCount chưa đọc'
                    : item.$2,
                onTap: () => onSelect(i),
                child: ExcludeSemantics(
                  child: InkWell(
                    onTap: () => onSelect(i),
                    hoverColor: uiMint.withValues(alpha: .5),
                    focusColor: uiMint,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(3, 7, 3, 9),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          AnimatedContainer(
                            duration: motionTime(context, 180),
                            curve: Curves.easeOutCubic,
                            width: selected == i ? 46 : 36,
                            height: 30,
                            decoration: BoxDecoration(
                              color: selected == i
                                  ? uiMint
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Stack(
                              alignment: Alignment.center,
                              clipBehavior: Clip.none,
                              children: [
                                Icon(
                                  item.$1,
                                  size: 21,
                                  color: selected == i ? uiGreen : uiMuted,
                                ),
                                if (host && i == 1 && actionCount > 0)
                                  Positioned(
                                    top: -4,
                                    right: -8,
                                    child: _UnreadCount(actionCount),
                                  ),
                                if (!host && i == 3 && chatCount > 0)
                                  Positioned(
                                    top: -4,
                                    right: -8,
                                    child: _UnreadCount(chatCount),
                                  ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            item.$2,
                            textAlign: TextAlign.center,
                            maxLines: host ? null : 1,
                            softWrap: host,
                            overflow: TextOverflow.clip,
                            textScaler: host
                                ? MediaQuery.textScalerOf(context)
                                : MediaQuery.textScalerOf(context)
                                      .clamp(maxScaleFactor: 1.25),
                            style: TextStyle(
                              height: 1.24,
                              fontSize: host ? 12 : 10.5,
                              fontWeight: selected == i
                                  ? FontWeight.w700
                                  : FontWeight.w500,
                              color: selected == i ? uiGreen : uiMuted,
                            ),
                          ),
                        ],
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

enum PublicKind {
  service('services', 'service', 'Trải nghiệm'),
  room('rooms', 'room', 'Lưu trú'),
  place('places', 'place', 'Điểm phục vụ');

  const PublicKind(this.path, this.root, this.title);
  final String path, root, title;
}

class _Listing {
  const _Listing(this.kind, this.data);
  final PublicKind kind;
  final Json data;
  String get id => data['id'].toString();
  String get title => titleOf(data);
  Json get place => kind == PublicKind.place ? data : object(data['place']);
  Json get location => object(place['details']);
  String get locality =>
      location['locality']?.toString() ?? 'Địa phương chưa cập nhật';
  List<Json> get offers => records(data['offers']);
  bool get hasMeals => offers.any((offer) => offer['mealMode'] != null);
  List<Json> get pricedOffers =>
      offers.where((o) => o['unitPriceVnd'] is num).toList();
  bool get comparable =>
      pricedOffers.isNotEmpty &&
      pricedOffers.every(
        (o) =>
            o['pricingType'] == pricedOffers.first['pricingType'] &&
            _unit(o) == _unit(pricedOffers.first),
      );
  bool get menuPricing => offers.any((o) => o['mealMode'] == 'MENU');
  int? get price => kind == PublicKind.room
      ? (data['nightlyPriceVnd'] as num?)?.toInt()
      : !comparable || menuPricing
      ? null
      : pricedOffers
            .map((o) => (o['unitPriceVnd'] as num).toInt())
            .reduce(math.min);
  Json get firstOffer => pricedOffers.isEmpty
      ? {}
      : pricedOffers.reduce(
          (a, b) =>
              (a['unitPriceVnd'] as num) <= (b['unitPriceVnd'] as num) ? a : b,
        );
  String get unit => kind == PublicKind.room ? 'đêm' : _unit(firstOffer);
  String get priceLabel {
    if (menuPricing) {
      final costs = [
        for (final o in offers.where(
          (v) => v['mealMode'] == 'MENU' && v['unitPriceVnd'] == 0,
        ))
          for (final a in records(o['addons']))
            if (a['isActive'] != false && a['unitPriceVnd'] is int)
              a['unitPriceVnd'] as int,
      ];
      return costs.isEmpty
          ? 'Tính theo món'
          : 'Món từ ${money(costs.reduce(math.min))}';
    }
    if (price == null) {
      return offers.isEmpty ? 'Liên hệ hộ' : 'Xem phương án và giá';
    }
    final varies =
        kind == PublicKind.service &&
        pricedOffers.any((o) => o['unitPriceVnd'] != price);
    return '${varies ? 'Từ ' : ''}${money(price!)}${unit.isEmpty ? '' : ' /$unit'}';
  }

  String get image => kind == PublicKind.room
      ? 'pao_landscape'
      : kind == PublicKind.place
      ? 'eco'
      : hasMeals ||
            '${data['title']}'.toLowerCase().contains('bánh') ||
            '${data['title']}'.toLowerCase().contains('ẩm')
      ? 'food'
      : 'trek';
  List<String> get tags => kind == PublicKind.room
      ? [
          'Tối đa ${data['maxGuests'] ?? '—'} khách',
          ..._strings(object(data['details'])['amenities']).take(2),
        ]
      : kind == PublicKind.place
      ? ['Điểm phục vụ']
      : [
          if (hasMeals) 'Đặt món',
          object(data['category'])['name']?.toString() ?? 'Trải nghiệm',
          '${data['defaultDurationMinutes'] ?? '—'} phút',
        ];
}

List<String> _strings(dynamic value) =>
    value is List ? value.whereType<String>().toList() : [];
String _unit(Json offer) => switch (offer['pricingType']) {
  'PER_PERSON' => 'người',
  'PER_GROUP' => 'nhóm',
  'PER_TRIP' => 'chuyến',
  'FIXED_PACKAGE' => 'gói',
  'PER_HOUR' => 'giờ',
  'PER_UNIT' => [
    offer['unitLabel'] ?? 'đơn vị',
    if (offer['rentalPeriod'] != null)
      const {
        'HOUR': 'giờ',
        'DAY': 'ngày',
        'TRIP': 'chuyến',
      }[offer['rentalPeriod']],
  ].join('/'),
  _ => '',
};

String _offerPrice(Json offer) {
  final price = (offer['unitPriceVnd'] as num).toInt();
  final base = '${money(price)} /${_unit(offer)}';
  if (offer['mealMode'] == 'MENU') {
    return price == 0 ? 'Tính theo món đã chọn' : '$base + giá món';
  }
  return base;
}

class _HouseRating extends StatefulWidget {
  const _HouseRating(this.api, this.id, {this.overlay = false});
  final TourismApi api;
  final String id;
  final bool overlay;
  @override
  State<_HouseRating> createState() => _HouseRatingState();
}

class _HouseRatingState extends State<_HouseRating> {
  static final cache = Expando<Map<String, (DateTime, Future<Json>)>>();
  Future<Json> get rating {
    final byHost = cache[widget.api] ??= {};
    final previous = byHost[widget.id];
    if (previous != null &&
        DateTime.now().difference(previous.$1).inSeconds < 60)
      return previous.$2;
    final request = widget.api.request(
      'GET',
      '/public/households/${widget.id}/reviews',
      authenticated: false,
      query: {'page': 1, 'pageSize': 1},
    );
    byHost[widget.id] = (DateTime.now(), request);
    return request;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: rating,
    builder: (context, s) {
      final score = s.data?['averageRating'];
      if (score is! num || s.hasError) return const SizedBox.shrink();
      return Tooltip(
        message: 'Đánh giá của hộ',
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: BoxDecoration(
            color: widget.overlay ? Colors.black54 : Colors.transparent,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.star_rounded,
                color: Color(0xffffb40d),
                size: 16,
              ),
              Text(
                ' ${score.toStringAsFixed(1)} (${s.data?['total']})',
                style: TextStyle(
                  fontSize: 12,
                  color: widget.overlay ? Colors.white : _customerInk,
                ),
              ),
            ],
          ),
        ),
      );
    },
  );
}

class _ListingPhoto extends StatelessWidget {
  const _ListingPhoto(this.item, {required this.api, this.height = 150});
  final _Listing item;
  final TourismApi api;
  final double height;
  @override
  Widget build(BuildContext context) => Stack(
    children: [
      PublicCover(
        key: ValueKey((item.kind, item.id, item.data['revisionId'])),
        api: api,
        endpoint: '/public/${item.kind.path}/${item.id}/images',
        alignment: item.kind == PublicKind.room
            ? const Alignment(0, .65)
            : Alignment.center,
        height: height,
        fallback: _NoPublicPhoto(height: height),
      ),
      if (item.data['householdId'] != null)
        Positioned(
          bottom: 9,
          left: 10,
          child: _HouseRating(
            api,
            '${item.data['householdId']}',
            overlay: true,
          ),
        ),
      Positioned(
        right: 4,
        top: 2,
        child: DecoratedBox(
          decoration: const BoxDecoration(
            color: Colors.white,
            shape: BoxShape.circle,
          ),
          child: _SavedButton(api: api, type: item.kind.path, id: item.id),
        ),
      ),
    ],
  );
}

class _Price extends StatelessWidget {
  const _Price(this.item, {this.large = false, this.singleLine = false});
  final _Listing item;
  final bool large, singleLine;
  @override
  Widget build(BuildContext context) => Text(
    item.priceLabel,
    maxLines: singleLine ? 1 : null,
    overflow: singleLine ? TextOverflow.ellipsis : null,
    style: TextStyle(
      fontSize: large ? 20 : 14,
      fontWeight: FontWeight.w700,
      color: _customerGreen,
      height: 1.4,
    ),
  );
}

// Keep a line in compact cards even when its optional text is missing.
class _CatalogCardLine extends StatelessWidget {
  const _CatalogCardLine(this.text, {required this.style});

  final String? text;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    final value = text?.trim() ?? '';
    return Text(
      value.isEmpty ? '\u00a0' : value,
      semanticsLabel: value.isEmpty ? '' : null,
      style: style,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
    );
  }
}

class _SearchCategoryLabel extends StatelessWidget {
  const _SearchCategoryLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 6),
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
    decoration: BoxDecoration(
      color: _customerMint,
      borderRadius: BorderRadius.circular(8),
    ),
    child: Text(
      text,
      style: const TextStyle(
        color: _customerGreen,
        fontSize: 12,
        fontWeight: FontWeight.w600,
      ),
    ),
  );
}

class _ListingCard extends StatelessWidget {
  const _ListingCard({
    required this.api,
    required this.item,
    this.compact = false,
    this.categoryLabel,
  });
  final TourismApi api;
  final _Listing item;
  final bool compact;
  final String? categoryLabel;

  String? get compactMetadata {
    if (item.kind == PublicKind.room && item.data['maxGuests'] != null) {
      return 'Tối đa ${item.data['maxGuests']} khách';
    }
    if (item.kind == PublicKind.service &&
        !item.hasMeals &&
        item.data['defaultDurationMinutes'] != null) {
      return '${item.data['defaultDurationMinutes']} phút';
    }
    return item.data['householdName']?.toString();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    button: true,
    label: 'Xem chi tiết ${item.title}',
    onTap: () => _push(
      context,
      PublicDetail(api: api, kind: item.kind, id: item.id, heroTag: context),
    ),
    child: _Surface(
      padding: EdgeInsets.zero,
      onTap: () => _push(
        context,
        PublicDetail(api: api, kind: item.kind, id: item.id, heroTag: context),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Hero(
            tag: context,
            child: LayoutBuilder(
              builder: (context, bounds) => _ListingPhoto(
                item,
                api: api,
                height: compact
                    ? (bounds.maxWidth * .72).clamp(108, 182).toDouble()
                    : (bounds.maxWidth * .548).clamp(160, 255).toDouble(),
              ),
            ),
          ),
          Padding(
            padding: EdgeInsets.all(compact ? 10 : 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (categoryLabel != null) _SearchCategoryLabel(categoryLabel!),
                Text(
                  item.title,
                  maxLines: compact ? 1 : 3,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: compact ? 14 : 17,
                    height: 1.4,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(
                      Icons.location_on_outlined,
                      size: 13,
                      color: uiGreen,
                    ),
                    const SizedBox(width: 3),
                    Expanded(
                      child: Text(
                        item.locality,
                        maxLines: compact ? 1 : 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: _customerMuted,
                          height: 1.5,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                if (compact)
                  _CatalogCardLine(
                    compactMetadata,
                    style: const TextStyle(fontSize: 12, color: uiMuted),
                  )
                else if (item.data['householdName'] case final String household)
                  Text(
                    household,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12, color: uiMuted),
                  ),
                if (!compact) const SizedBox(height: 8),
                if (!compact)
                  Wrap(
                    spacing: 5,
                    runSpacing: 5,
                    children: item.tags
                        .map(
                          (s) => Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF1F5F9),
                              borderRadius: BorderRadius.circular(5),
                            ),
                            child: Text(
                              s,
                              style: const TextStyle(
                                fontSize: 12,
                                color: uiMuted,
                              ),
                            ),
                          ),
                        )
                        .toList(),
                  ),
                if (!compact) const Divider(height: 24, color: uiBorder),
                const SizedBox(height: 8),
                if (compact)
                  _Price(item, singleLine: true)
                else
                  Row(
                    children: [
                      if (item.kind != PublicKind.place)
                        Expanded(
                          child: Text(
                            item.kind == PublicKind.room
                                ? 'Giá mỗi đêm'
                                : 'Giá dịch vụ',
                            style: const TextStyle(
                              color: _customerMuted,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      Flexible(
                        flex: 2,
                        child: Align(
                          alignment: Alignment.centerRight,
                          child: _Price(item, large: true),
                        ),
                      ),
                    ],
                  ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
