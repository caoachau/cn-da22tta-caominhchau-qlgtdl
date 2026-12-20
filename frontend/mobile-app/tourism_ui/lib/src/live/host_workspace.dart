part of 'app.dart';

const _hostDestinations = [
  (Icons.space_dashboard_outlined, 'Tổng quan'),
  (Icons.assignment_outlined, 'Đơn đặt'),
  (Icons.calendar_month_outlined, 'Lịch'),
  (Icons.storefront_outlined, 'Dịch vụ'),
  (Icons.grid_view_outlined, 'Quản lý'),
];

class _HostWorkspace extends StatefulWidget {
  const _HostWorkspace({
    super.key,
    required this.api,
    required this.index,
    required this.ordersFocus,
    required this.onActionCount,
    required this.onOrders,
    required this.onTab,
    required this.onHeaderAction,
  });

  final TourismApi api;
  final int index;
  final ValueNotifier<String?> ordersFocus;
  final ValueChanged<int> onActionCount, onTab;
  final ValueChanged<String> onOrders;
  final ValueChanged<_HeaderAction> onHeaderAction;

  @override
  State<_HostWorkspace> createState() => _HostWorkspaceState();
}

class _HostWorkspaceState extends State<_HostWorkspace> {
  final Set<int> visited = {};

  Widget destination(int index) => switch (index) {
    0 => HouseholdDashboard(
      api: widget.api,
      onActionCount: widget.onActionCount,
      onOrders: widget.onOrders,
      onCalendar: () => widget.onTab(2),
      onBusiness: () => widget.onTab(4),
      onNotifications: () => widget.onHeaderAction(_HeaderAction.notifications),
    ),
    1 => _HostOrders(api: widget.api, focus: widget.ordersFocus),
    2 => HostAgendaPage(api: widget.api),
    3 => _HostServices(api: widget.api),
    4 => _HostManagement(api: widget.api),
    _ => const SizedBox.shrink(),
  };

  @override
  Widget build(BuildContext context) {
    visited.add(widget.index);
    return IndexedStack(
      index: widget.index,
      children: [
        for (var index = 0; index < _hostDestinations.length; index++)
          if (visited.contains(index))
            TickerMode(
              enabled: index == widget.index,
              child: destination(index),
            )
          else
            const SizedBox.shrink(),
      ],
    );
  }
}

class _HostOrders extends StatefulWidget {
  const _HostOrders({required this.api, required this.focus});
  final TourismApi api;
  final ValueNotifier<String?> focus;

  @override
  State<_HostOrders> createState() => _HostOrdersState();
}

class _HostOrdersState extends State<_HostOrders> {
  late bool requests = widget.focus.value == 'REQUESTS';
  late String? status = requests ? null : widget.focus.value;
  late bool onlyWaitingRequests = requests;
  bool requestsVisited = false;
  bool bookingsVisited = false;

  @override
  void initState() {
    super.initState();
    widget.focus.addListener(focusOrders);
  }

  @override
  void dispose() {
    widget.focus.removeListener(focusOrders);
    super.dispose();
  }

  void focusOrders() {
    final filter = widget.focus.value;
    if (filter == null) return;
    setState(() {
      requests = filter == 'REQUESTS';
      if (requests) {
        onlyWaitingRequests = true;
      } else {
        status = filter;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    if (requests) {
      requestsVisited = true;
    } else {
      bookingsVisited = true;
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          child: SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, label: Text('Danh sách đơn')),
              ButtonSegment(value: true, label: Text('Yêu cầu riêng')),
            ],
            selected: {requests},
            showSelectedIcon: false,
            onSelectionChanged: (value) => setState(() {
              requests = value.single;
              widget.focus.value = null;
            }),
          ),
        ),
        if (!requests)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
            child: FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Ghi đơn trực tiếp'),
              onPressed: () =>
                  _push(context, OfflineBookingPage(api: widget.api)),
            ),
          ),
        Expanded(
          child: IndexedStack(
            index: requests ? 1 : 0,
            children: [
              if (bookingsVisited)
                BookingListPage(
                  key: ValueKey(status),
                  api: widget.api,
                  host: true,
                  initialStatus: status,
                  embedded: true,
                )
              else
                const SizedBox.shrink(),
              if (requestsVisited)
                CustomerRequestsPage(
                  key: ValueKey(onlyWaitingRequests),
                  api: widget.api,
                  host: true,
                  initialNeedsReply: onlyWaitingRequests,
                  embedded: true,
                )
              else
                const SizedBox.shrink(),
            ],
          ),
        ),
      ],
    );
  }
}

class _HostServices extends StatelessWidget {
  const _HostServices({required this.api});
  final TourismApi api;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const _SectionTitle('Nội dung hộ cung cấp'),
      _HostLinks(
        links: [
          (
            Icons.bed_outlined,
            'Phòng lưu trú',
            'Phòng, giá theo đêm và số khách',
            ResourceList(api: api, kind: ResourceKind.room),
          ),
          (
            Icons.explore_outlined,
            'Dịch vụ',
            'Ăn uống, trải nghiệm và dịch vụ bổ trợ',
            ResourceList(api: api, kind: ResourceKind.service),
          ),
          (
            Icons.shopping_basket_outlined,
            'Sản phẩm',
            'Giới thiệu sản phẩm địa phương',
            ResourceList(api: api, kind: ResourceKind.product),
          ),
          (
            Icons.inventory_2_outlined,
            'Tài nguyên',
            'Đồ dùng, phương tiện và số lượng phục vụ',
            CalendarPage(api: api, initialTab: 1, onlyTab: true),
          ),
        ],
      ),
    ],
  );
}

class _HostManagement extends StatelessWidget {
  const _HostManagement({required this.api});
  final TourismApi api;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const _SectionTitle('Kinh doanh'),
      HostOutboundEntry(api: api, openBooking: (id) => BookingDetailPage(api: api, id: id, host: true)),
      HostVouchersEntry(api: api),
      HostCooperationEntry(api: api),
      _HostLinks(
        links: [
          (
            Icons.bar_chart_outlined,
            'Báo cáo và chi phí',
            'Tổng hợp hoạt động theo khoảng ngày',
            HostBusinessPage(api: api),
          ),
          (
            Icons.receipt_long_outlined,
            'Sổ thu và hoàn tiền',
            'Tiền cọc, khoản thu và tiền cần hoàn',
            BookingLedgerPage(api: api),
          ),
        ],
        grid: true,
      ),
      const _SectionTitle('Hồ sơ và quảng bá'),
      _HostLinks(
        links: [
          (
            Icons.badge_outlined,
            'Hồ sơ hộ dân',
            'Giới thiệu, ảnh và thông tin liên hệ',
            Scaffold(
              appBar: AppBar(title: const Text('Hồ sơ hộ dân')),
              body: HouseholdHome(api: api, showActivities: false),
            ),
          ),
          (
            Icons.location_on_outlined,
            'Điểm phục vụ',
            'Địa chỉ, vị trí và thông tin nơi đón khách',
            ResourceList(api: api, kind: ResourceKind.place),
          ),
          (
            Icons.article_outlined,
            'Bài viết địa phương',
            'Giới thiệu văn hóa và câu chuyện của hộ',
            HostArticlesPage(api: api),
          ),
          (
            Icons.visibility_outlined,
            'Xem trang của hộ',
            'Nội dung hiện đang hiển thị với khách',
            _HostPublicPreview(api: api),
          ),
        ],
      ),
      const _SectionTitle('Đánh giá và phản hồi'),
      _HostLinks(
        links: [
          (
            Icons.star_border,
            'Đánh giá của khách',
            'Xem, trả lời và theo dõi kiểm duyệt',
            HouseholdReviewsPage(api: api),
          ),
        ],
      ),
      const _SectionTitle('Tài khoản và hỗ trợ'),
      _HostLinks(
        links: [
          (
            Icons.manage_accounts_outlined,
            'Cá nhân và đăng xuất',
            'Chỉnh thông tin tài khoản',
            Scaffold(
              appBar: AppBar(title: const Text('Cá nhân')),
              body: LiveAccount(api: api),
            ),
          ),
          (
            Icons.settings_outlined,
            'Cài đặt tài khoản',
            'Đổi mật khẩu và tùy chọn thông báo',
            HostSettingsPage(api: api),
          ),
          (
            Icons.help_outline,
            'Hướng dẫn sử dụng',
            'Xem cách tiếp nhận khách và mở lịch',
            const HostGuidePage(),
          ),
        ],
      ),
    ],
  );
}

class _HostLinks extends StatelessWidget {
  const _HostLinks({required this.links, this.grid = false});
  final List<(IconData, String, String, Widget)> links;
  final bool grid;

  @override
  Widget build(BuildContext context) {
    if (grid && MediaQuery.textScalerOf(context).scale(14) <= 18) {
      return IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final (index, (icon, title, description, page))
                in links.indexed) ...[
              if (index != 0) const SizedBox(width: 8),
              Expanded(
                child: Card(
                  margin: EdgeInsets.zero,
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => _push(context, page),
                    child: Padding(
                      padding: const EdgeInsets.all(13),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(icon, color: uiGreen),
                          const SizedBox(height: 9),
                          Text(
                            title,
                            style: const TextStyle(fontWeight: FontWeight.w800),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            description,
                            style: const TextStyle(
                              color: uiMuted,
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      );
    }
    return _Surface(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (final (index, (icon, title, description, page))
              in links.indexed) ...[
            if (index > 0) const Divider(height: 1, indent: 56),
            ListTile(
              leading: Icon(icon, color: uiGreen, size: 22),
              title: Text(
                title,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: Text(description),
              trailing: const Icon(Icons.chevron_right, size: 20),
              onTap: () => _push(context, page),
            ),
          ],
        ],
      ),
    );
  }
}

class _HostPublicPreview extends StatefulWidget {
  const _HostPublicPreview({required this.api});
  final TourismApi api;
  @override
  State<_HostPublicPreview> createState() => _HostPublicPreviewState();
}

class _HostPublicPreviewState extends State<_HostPublicPreview> {
  late Future<Json> future = load();
  Future<Json> load() => widget.api.request('GET', '/households/me');

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, snapshot) {
      final id = object(snapshot.data?['household'])['id'];
      if (id != null &&
          object(snapshot.data?['household'])['publishedRevisionId'] != null) {
        return PublicHouseholdPage(api: widget.api, id: '$id');
      }
      return Scaffold(
        appBar: AppBar(title: const Text('Xem trang của hộ')),
        body: Padding(
          padding: const EdgeInsets.all(16),
          child: snapshot.hasError
              ? ErrorPanel(
                  snapshot.error!,
                  retry: () => setState(() => future = load()),
                )
              : snapshot.connectionState != ConnectionState.done
              ? const Center(child: CircularProgressIndicator())
              : const EmptyPanel('Hồ sơ hộ chưa có bản công khai để xem.'),
        ),
      );
    },
  );
}

class HostGuidePage extends StatelessWidget {
  const HostGuidePage({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Hướng dẫn sử dụng')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        _SectionTitle('Nhận khách'),
        Text(
          'Mở Đơn đặt để xem thời hạn giữ chỗ và phản hồi. Nếu khách gọi hoặc nhắn Zalo, chọn Ghi đơn trực tiếp.',
        ),
        SizedBox(height: 16),
        _SectionTitle('Mở lịch phục vụ'),
        Text(
          'Mở Lịch, chọn ngày và tạo khung giờ. Dùng Lịch chặn khi không nhận thêm khách hoặc khi đồ dùng không sẵn sàng.',
        ),
        SizedBox(height: 16),
        _SectionTitle('Gửi nội dung xét duyệt'),
        Text(
          'Mở Dịch vụ để chuẩn bị nội dung, ảnh và giá. Xem lại thông tin trước khi gửi. Theo dõi kết quả qua biểu tượng chuông.',
        ),
        SizedBox(height: 16),
        _SectionTitle('Khi cần hỗ trợ'),
        Text(
          'Ghi lại mã đơn hoặc mã hỗ trợ hiện trên màn hình rồi cung cấp cho quản trị viên đang hỗ trợ hộ.',
        ),
      ],
    ),
  );
}
