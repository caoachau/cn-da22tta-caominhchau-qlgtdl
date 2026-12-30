part of 'app.dart';

enum _HostTab { today, orders, calendar, money, more }

const _hostDestinations = [
  (Icons.space_dashboard_outlined, 'Hôm nay'),
  (Icons.assignment_outlined, 'Đơn khách'),
  (Icons.calendar_month_outlined, 'Lịch khách'),
  (Icons.account_balance_wallet_outlined, 'Sổ tiền'),
  (Icons.menu, 'Thêm'),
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

  Widget destination(int index) => switch (_HostTab.values[index]) {
    _HostTab.today => HouseholdDashboard(
      api: widget.api,
      onActionCount: widget.onActionCount,
      onOrders: widget.onOrders,
      onCalendar: () => widget.onTab(_HostTab.calendar.index),
      onBusiness: () => widget.onTab(_HostTab.money.index),
      onNotifications: () => widget.onHeaderAction(_HeaderAction.notifications),
    ),
    _HostTab.orders => _HostOrders(api: widget.api, focus: widget.ordersFocus),
    _HostTab.calendar => HostAgendaPage(api: widget.api),
    _HostTab.money => HostMoneyPage(
      api: widget.api,
      onOrders: () => widget.onTab(_HostTab.orders.index),
    ),
    _HostTab.more => _HostManagement(api: widget.api),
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
        if (requests)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () => setState(() {
                requests = false;
                widget.focus.value = null;
              }),
              icon: const Icon(Icons.arrow_back),
              label: const Text('Danh sách đơn'),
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
                  onRequests: () => setState(() {
                    requests = true;
                    onlyWaitingRequests = false;
                    widget.focus.value = null;
                  }),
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
        if (!requests && MediaQuery.viewInsetsOf(context).bottom == 0)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
            child: FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Ghi đơn khách'),
              onPressed: () =>
                  _push(context, OfflineBookingPage(api: widget.api)),
            ),
          ),
      ],
    );
  }
}

Widget _hostProfile(TourismApi api) => Scaffold(
  appBar: AppBar(title: const Text('Hồ sơ hộ dân')),
  body: HouseholdHome(api: api, showActivities: false),
);

Widget _hostCatalog(TourismApi api, [int group = 0]) => Scaffold(
  appBar: AppBar(title: const Text('Dịch vụ')),
  body: HostCatalog(api: api, initialGroup: group),
);

class _HostManagement extends StatefulWidget {
  const _HostManagement({required this.api});
  final TourismApi api;
  @override
  State<_HostManagement> createState() => _HostManagementState();
}

class _HostManagementState extends State<_HostManagement>
    with RefreshOnChanges<_HostManagement> {
  TourismApi get api => widget.api;
  late Future<Json> profile;
  void load() {
    profile = api.request('GET', '/households/me');
  }

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(api, {'profiles', 'householdWorkspace'}, () async {
      setState(load);
      await profile;
    });
  }

  Widget householdCard() => FutureBuilder<Json>(
    future: profile,
    builder: (context, snapshot) {
      final data = snapshot.data ?? const <String, dynamic>{};
      final h = object(data['household']);
      final p = object(data['profile']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Card(
            color: const Color(0xffE2EFE7),
            child: ListTile(
              leading: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: SizedBox(
                  width: 52,
                  height: 52,
                  child: p['avatarUrl'] is String
                      ? ApiPhoto(
                          api: api,
                          url: p['avatarUrl'] as String,
                          height: 52,
                        )
                      : const Icon(Icons.home_work_outlined, color: hostGreen),
                ),
              ),
              title: Text(
                p['title']?.toString() ?? 'Hồ sơ hộ dân',
                style: hostStrong,
              ),
              subtitle: Text(switch (snapshot.connectionState) {
                ConnectionState.waiting => 'Đang tải hồ sơ…',
                _ when snapshot.hasError => 'Mở để kiểm tra hồ sơ',
                _ => [
                  if (object(p['details'])['locality'] case final String area)
                    area,
                  if (h['publishedRevisionId'] != null)
                    'Xem như khách du lịch'
                  else if (h['approvalStatus'] != null)
                    label(h['approvalStatus']),
                ].join(' · '),
              }),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _push(
                context,
                h['publishedRevisionId'] != null
                    ? PublicHouseholdPage(api: api, id: h['id'].toString())
                    : _hostProfile(api),
              ),
            ),
          ),
          if (snapshot.hasError &&
              (snapshot.error is! ApiFailure ||
                  (snapshot.error as ApiFailure).code != 'NOT_FOUND'))
            ErrorPanel(snapshot.error!, retry: () => setState(load)),
        ],
      );
    },
  );

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const _SectionTitle('Nhà mình'),
      householdCard(),
      const _SectionTitle('Dịch vụ của nhà mình'),
      _HostLinks(
        links: [
          (
            Icons.storefront_outlined,
            'Xem tất cả dịch vụ',
            'Quản lý ăn uống, trải nghiệm, phòng nghỉ và sản phẩm',
            _hostCatalog(api),
          ),
        ],
      ),
      const _SectionTitle('Nơi đón khách và đồ dùng'),
      _HostLinks(
        links: [
          (
            Icons.location_on_outlined,
            'Nơi đón khách',
            'Địa chỉ và hướng dẫn đường đi',
            ResourceList(api: api, kind: ResourceKind.place),
          ),
          (
            Icons.inventory_2_outlined,
            'Đồ dùng',
            'Thiết bị và phương tiện dùng chung',
            CalendarPage(api: api, initialTab: 1, onlyTab: true),
          ),
        ],
      ),
      const _SectionTitle('Hồ sơ và nội dung'),
      _HostLinks(
        links: [
          (
            Icons.photo_library_outlined,
            'Hồ sơ hộ dân',
            'Hồ sơ và album ảnh của hộ',
            _hostProfile(api),
          ),
          (
            Icons.article_outlined,
            'Bài viết địa phương',
            'Giới thiệu văn hóa và câu chuyện của hộ',
            HostArticlesPage(api: api),
          ),
        ],
      ),
      const _SectionTitle('Kinh doanh'),
      _HostLinks(
        links: [
          (
            Icons.star_border,
            'Đánh giá của khách',
            'Xem và phản hồi đánh giá',
            HouseholdReviewsPage(api: api),
          ),
        ],
      ),
      const HostVouchersEntry(),
      const _SectionTitle('Nhận tiền và hợp tác'),
      _HostLinks(
        links: [
          (
            Icons.account_balance_outlined,
            'Tài khoản nhận tiền',
            'Kiểm tra và cập nhật tài khoản',
            HostCooperationPage(api: api, accountOnly: true),
          ),
          (
            Icons.handshake_outlined,
            'Hợp tác và gia hạn',
            'Thỏa thuận và phí định kỳ',
            HostCooperationPage(api: api),
          ),
        ],
      ),
      const _SectionTitle('Cá nhân và hỗ trợ'),
      _HostLinks(
        links: [
          (
            Icons.person_outline,
            'Cá nhân và đăng xuất',
            'Thông tin tài khoản',
            Scaffold(
              appBar: AppBar(title: const Text('Cá nhân')),
              body: LiveAccount(api: api),
            ),
          ),
          (
            Icons.settings_outlined,
            'Cài đặt tài khoản',
            'Mật khẩu và tùy chọn thông báo',
            HostSettingsPage(api: api),
          ),
          (
            Icons.checklist_outlined,
            'Bắt đầu đón khách',
            'Xem các bước còn lại',
            _HostStartGuide(api: api),
          ),
          (
            Icons.headset_mic_outlined,
            'Cần giúp đỡ?',
            'Hướng dẫn và cách liên hệ hỗ trợ',
            const HostGuidePage(),
          ),
        ],
      ),
      const SizedBox(height: 8),
    ],
  );
}

class _HostLinks extends StatelessWidget {
  const _HostLinks({required this.links});
  final List<(IconData, String, String, Widget)> links;

  @override
  Widget build(BuildContext context) {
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
          'Mở Đơn khách để xem thời hạn giữ chỗ và phản hồi. Để tự ghi đơn, chọn Ghi đơn khách.',
        ),
        SizedBox(height: 16),
        _SectionTitle('Mở lịch phục vụ'),
        Text(
          'Mở Lịch khách, chọn ngày và tạo buổi phục vụ. Dùng Ngày nghỉ khi không nhận thêm khách hoặc khi đồ dùng không sẵn sàng.',
        ),
        SizedBox(height: 16),
        _SectionTitle('Gửi nội dung xét duyệt'),
        Text(
          'Vào Thêm và chọn loại dịch vụ để chuẩn bị nội dung, ảnh và giá. Xem lại thông tin trước khi gửi. Theo dõi kết quả qua biểu tượng chuông.',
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
