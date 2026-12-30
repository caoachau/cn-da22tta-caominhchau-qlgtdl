part of 'app.dart';

Future<void> _openBookings(
  BuildContext context,
  TourismApi api, {
  bool host = false,
  String? status,
}) async {
  if (!api.signedIn) {
    await openAuthentication(context, api);
  }
  if (context.mounted && api.signedIn) {
    _push(
      context,
      BookingListPage(api: api, host: host, initialStatus: status),
    );
  }
}

class _MyTravelSummary extends StatefulWidget {
  const _MyTravelSummary(this.api, {super.key});
  final TourismApi api;
  @override
  State<_MyTravelSummary> createState() => _MyTravelSummaryState();
}

Future<void> _accountSettings(BuildContext context, TourismApi api) async {
  final action = await showModalBottomSheet<int>(
    context: context,
    showDragHandle: true,
    builder: (c) => SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label(api.user?['role']),
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
          ),
          ListTile(
            leading: const Icon(Icons.lock_outline_rounded),
            title: const Text('Đổi mật khẩu'),
            onTap: () => Navigator.pop(c, 1),
          ),
          ListTile(
            leading: const Icon(Icons.shopping_bag_outlined),
            title: const Text('Giỏ đặt chỗ'),
            onTap: () => Navigator.pop(c, 2),
          ),
        ],
      ),
    ),
  );
  if (!context.mounted) return;
  if (action == 1) openPasswordChange(context, api);
  if (action == 2) _push(context, BookingCheckoutPage(api: api));
}

class _MyTravelSummaryState extends State<_MyTravelSummary>
    with RefreshOnChanges<_MyTravelSummary> {
  TourismApi get api => widget.api;
  late Future<List<_CustomerActivity>> future;
  Future<List<_CustomerActivity>> load() async {
    final epoch = api.epoch;
    final byId = <String, _CustomerActivity>{};
    for (int i = 1; mounted && api.epoch == epoch; i++) {
      final data = await api.request(
        'GET',
        '/bookings',
        query: {'page': i, 'pageSize': 20, 'sort': 'ACTION'},
      );
      final rows = records(data['items']);
      final previous = byId.length;
      for (final row in rows) {
        byId[row['id'].toString()] = _bookingActivity(row, DateTime.now());
      }
      if (previous == byId.length || i * 20 >= (data['total'] as num? ?? 0))
        break;
    }
    return byId.values.toList();
  }

  @override
  void initState() {
    super.initState();
    future = load();
    watchChanges(api, {'bookings', 'reviews'}, () async {
      setState(() {
        future = load();
      });
      await future;
    });
  }

  void saved() => _push(context, SavedCatalogPage(api: api));
  void history() => _viewTrips(_TripGroup.history);

  void _viewTrips(_TripGroup group) {
    final shell = context.findAncestorStateOfType<_LiveShellState>();
    if (shell != null) {
      shell.openTrips(group);
    } else {
      _openBookings(
        context,
        api,
        status: group == _TripGroup.history ? 'COMPLETED' : null,
      );
    }
  }

  Future<void> reviews(List<_CustomerActivity> entries) async {
    final selected = await showModalBottomSheet<_CustomerActivity>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            const ListTile(
              title: Text(
                'Đánh giá của tôi',
                style: TextStyle(fontWeight: FontWeight.bold),
              ),
            ),
            if (entries.isEmpty)
              const ListTile(title: Text('Bạn chưa đánh giá chuyến đi nào.')),
            for (final e in entries)
              ListTile(
                title: Text(e.title),
                subtitle: Text(e.reference),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.pop(context, e),
              ),
          ],
        ),
      ),
    );
    if (mounted && selected != null) selected.open(context, api);
  }

  void voucher() => showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (c) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Mã giảm giá',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 10),
            const Text(
              'Nhập mã ở bước Thanh toán rồi chọn Áp dụng. Bạn sẽ thấy số tiền được giảm trước khi đặt chỗ.',
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () {
                Navigator.pop(c);
                _push(context, BookingCheckoutPage(api: api));
              },
              child: const Text('Mở giỏ đặt chỗ'),
            ),
          ],
        ),
      ),
    ),
  );
  Widget trip(_CustomerActivity entry) {
    final id = entry.data['householdId'];
    final status =
        entry.state == 'CONFIRMED' && entry.group == _TripGroup.upcoming
        ? 'Sắp diễn ra'
        : entry.label;
    final due =
        (object(entry.data['paymentOverview'])['dueVnd'] as num? ?? 0) > 0;
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          children: [
            Row(
              children: [
                if (id != null) ...[
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: SizedBox.square(
                      dimension: 60,
                      child: PublicCover(
                        api: api,
                        endpoint: '/public/households/$id/images',
                        height: 60,
                        fallback: const Icon(Icons.cottage_outlined),
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        entry.title,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (entry.date != null)
                        Text(
                          calendarTime(entry.date!),
                          style: const TextStyle(
                            fontSize: 12,
                            color: _customerMuted,
                          ),
                        ),
                      const SizedBox(height: 4),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: due ? const Color(0xfffff0d9) : _customerMint,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        child: Text(
                          status,
                          style: TextStyle(
                            fontSize: 11,
                            color: due
                                ? const Color(0xff995b06)
                                : _customerGreen,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            TripMilestones(booking: entry.data),
            if (due) BookingPaymentProgress(booking: entry.data),
            const SizedBox(height: 8),
            OutlinedButtonTheme(
              data: OutlinedButtonThemeData(
                style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  minimumSize: const Size(0, 40),
                  textStyle: const TextStyle(fontSize: 12),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(9),
                  ),
                  side: const BorderSide(color: _customerBorder),
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => entry.open(context, api),
                      child: Text(due ? 'Thanh toán ngay' : 'Xem chi tiết'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton(
                      onPressed: () => openChat(
                        context,
                        api,
                        'BOOKING',
                        entry.data['id'].toString(),
                      ),
                      child: const Text('Liên hệ chủ nhà'),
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

  @override
  Widget build(BuildContext context) => FutureBuilder<List<_CustomerActivity>>(
    future: future,
    builder: (context, s) {
      final entries = s.data ?? [];
      final reviewed = entries
          .where((e) => e.data['hasReview'] == true)
          .toList();
      final upcoming = entries
          .where(
            (e) =>
                e.group != _TripGroup.history &&
                e.state != 'COMPLETED' &&
                !['CANCELLED', 'EXPIRED', 'REJECTED'].contains(e.state),
          )
          .toList();
      final done = entries.where((e) => e.state == 'COMPLETED').toList()
        ..sort((a, b) => (b.date ?? '').compareTo(a.date ?? ''));
      Widget stat(int? n, String label, VoidCallback tap) => Expanded(
        child: InkWell(
          onTap: tap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Column(
              children: [
                Text(
                  n?.toString() ?? '–',
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 11, color: _customerMuted),
                ),
              ],
            ),
          ),
        ),
      );
      Widget menu(String title, IconData icon, Color color, VoidCallback tap) =>
          ListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 14),
            minTileHeight: 50,
            minLeadingWidth: 28,
            horizontalTitleGap: 10,
            leading: CircleAvatar(
              radius: 14,
              backgroundColor: color.withValues(alpha: .09),
              child: Icon(icon, size: 16, color: color),
            ),
            title: Text(title, style: const TextStyle(fontSize: 13)),
            trailing: const Icon(
              Icons.chevron_right,
              size: 18,
              color: Color(0xff98a6b9),
            ),
            onTap: tap,
          );
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Card(
            child: ListenableBuilder(
              listenable: api.saved,
              builder: (context, _) => Row(
                children: [
                  stat(s.data?.length, 'Chuyến đi', history),
                  const SizedBox(height: 26, child: VerticalDivider(width: 1)),
                  stat(
                    s.hasData ? reviewed.length : null,
                    'Đánh giá',
                    () => reviews(reviewed),
                  ),
                  const SizedBox(height: 26, child: VerticalDivider(width: 1)),
                  stat(api.saved.items.length, 'Địa điểm yêu thích', saved),
                ],
              ),
            ),
          ),
          const SizedBox(height: 4),
          Card(
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                menu(
                  'Địa điểm yêu thích',
                  Icons.favorite_rounded,
                  const Color(0xfff63e60),
                  saved,
                ),
                const Divider(height: 1, indent: 14, endIndent: 14),
                menu(
                  'Lịch sử đặt dịch vụ',
                  Icons.history_rounded,
                  const Color(0xff02a3ef),
                  history,
                ),
                const Divider(height: 1, indent: 14, endIndent: 14),
                menu(
                  'Đánh giá của tôi',
                  Icons.chat_bubble_outline,
                  const Color(0xfffb3d98),
                  () => reviews(reviewed),
                ),
                const Divider(height: 1, indent: 14, endIndent: 14),
                menu(
                  'Mã giảm giá',
                  Icons.confirmation_number_outlined,
                  const Color(0xff00b57b),
                  voucher,
                ),
                const Divider(height: 1, indent: 14, endIndent: 14),
                menu(
                  'Cài đặt tài khoản',
                  Icons.settings_outlined,
                  _customerMuted,
                  () => _accountSettings(context, api),
                ),
              ],
            ),
          ),
          if (s.hasError)
            ErrorPanel(
              s.error!,
              retry: () => setState(() {
                future = load();
              }),
            )
          else if (!s.hasData)
            const LinearProgressIndicator()
          else
            for (final (title, list, completed) in [
              ('Chuyến đi sắp tới', upcoming, false),
              ('Chuyến đi đã hoàn thành', done, true),
            ]) ...[
              Row(
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: () => _viewTrips(
                      completed ? _TripGroup.history : _TripGroup.upcoming,
                    ),
                    child: const Text(
                      'Xem tất cả ›',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                ],
              ),
              if (list.isNotEmpty)
                trip(list.first)
              else
                Text(
                  completed
                      ? 'Chưa có chuyến đi hoàn thành.'
                      : 'Chưa có lịch sắp tới.',
                  style: const TextStyle(fontSize: 13, color: _customerMuted),
                ),
            ],
        ],
      );
    },
  );
}

class LiveAccount extends StatefulWidget {
  const LiveAccount({super.key, required this.api});
  final TourismApi api;
  @override
  State<LiveAccount> createState() => _LiveAccountState();
}

class _LiveAccountState extends State<LiveAccount> {
  bool busy = false;
  Object? error;
  Future<void> logout() async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api.logout();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> refresh() async {
    try {
      await widget.api.currentUser();
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  Future<void> editProfile(Json user) async {
    final updated = await Navigator.of(context).push<Json>(
      MaterialPageRoute(
        settings: user['role'] == 'CUSTOMER'
            ? const CustomerFocusRoute()
            : null,
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Chỉnh sửa hồ sơ',
          action: 'Lưu thông tin',
          initial: user,
          fields: const [
            FieldSpec(
              'displayName',
              'Họ và tên',
              required: true,
              maxLength: 150,
            ),
            FieldSpec(
              'phone',
              'Số điện thoại',
              kind: InputKind.phone,
              minLength: 8,
              maxLength: 32,
            ),
            FieldSpec('email', 'Email đăng nhập', readOnly: true),
          ],
          save: (input) => widget.api.updateProfile(
            input['displayName'] as String,
            input['phone'] as String?,
          ),
        ),
      ),
    );
    if (mounted && updated != null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Đã cập nhật hồ sơ.')));
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      final user = widget.api.user,
          name = user?['displayName']?.toString() ?? 'Khách vãng lai';
      return Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: widget.api.isHousehold ? double.infinity : 740,
          ),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
            children: [
              if (user == null) ...[
                Text(
                  'Chuyến đi của bạn bắt đầu ở đây',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontFamily: 'packages/tourism_ui/Playfair',
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (user?['role'] == 'CUSTOMER')
                Row(
                  children: [
                    _InitialAvatar(name, size: 60),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            name,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 18,
                            ),
                          ),
                          TextButton.icon(
                            onPressed: () => editProfile(user!),
                            style: TextButton.styleFrom(
                              minimumSize: const Size(0, 32),
                              padding: EdgeInsets.zero,
                            ),
                            iconAlignment: IconAlignment.end,
                            icon: const Icon(Icons.chevron_right, size: 17),
                            label: const Text('Chỉnh sửa hồ sơ'),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Cài đặt tài khoản',
                      onPressed: () => _accountSettings(context, widget.api),
                      icon: const Icon(
                        Icons.settings_outlined,
                        size: 21,
                        color: _customerMuted,
                      ),
                    ),
                  ],
                )
              else
                Reveal(
                  child: _Surface(
                    padding: const EdgeInsets.all(18),
                    child: Row(
                      children: [
                        _InitialAvatar(name, size: 52),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                name,
                                style: Theme.of(context).textTheme.titleLarge
                                    ?.copyWith(fontWeight: FontWeight.w800),
                              ),
                              if (user != null) ...[
                                const SizedBox(height: 3),
                                Text(
                                  label(user['role']),
                                  style: const TextStyle(
                                    color: uiGreen,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              if (error != null) ErrorPanel(error!),
              if (widget.api.sessionNotice != null)
                Notice(widget.api.sessionNotice!),
              if (user?['role'] == 'CUSTOMER')
                _MyTravelSummary(widget.api, key: ValueKey(widget.api.epoch)),
              const SizedBox(height: 20),
              Text(
                user?['role'] == 'CUSTOMER'
                    ? 'Yêu cầu và hỗ trợ'
                    : 'Tài khoản và chuyến đi',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              _Surface(
                padding: EdgeInsets.zero,
                child: Column(
                  children: [
                    if (user != null &&
                        user['role'] != 'ADMIN' &&
                        user['role'] != 'CUSTOMER')
                      _MenuRow(
                        'Chỉnh sửa hồ sơ',
                        Icons.manage_accounts_outlined,
                        uiGreen,
                        () => editProfile(user),
                      ),
                    if (user?['role'] != 'CUSTOMER')
                      _MenuRow(
                        'Địa điểm đã lưu',
                        Icons.favorite_border,
                        uiGreen,
                        () => _push(context, SavedCatalogPage(api: widget.api)),
                      ),
                    if (widget.api.isHousehold)
                      _MenuRow(
                        'Đánh giá của hộ',
                        Icons.reviews_outlined,
                        uiGreen,
                        () => _push(
                          context,
                          HouseholdReviewsPage(api: widget.api),
                        ),
                      ),
                    if (user != null) ...[
                      if (user['role'] == 'CUSTOMER')
                        _MenuRow(
                          'Yêu cầu riêng đã gửi',
                          Icons.forum_outlined,
                          uiGreen,
                          () => _push(
                            context,
                            CustomerRequestsPage(api: widget.api),
                          ),
                        ),
                      if (!widget.api.isHousehold) ...[
                        _MenuRow(
                          'Phản ánh đã gửi',
                          Icons.support_agent_outlined,
                          uiGreen,
                          () => _push(
                            context,
                            CustomerRequestsPage(
                              api: widget.api,
                              initialComplaints: true,
                            ),
                          ),
                        ),
                        if (user['role'] != 'CUSTOMER')
                          _MenuRow(
                            'Đổi mật khẩu',
                            Icons.lock_outline_rounded,
                            uiGreen,
                            () => openPasswordChange(context, widget.api),
                          ),
                      ],
                    ],
                  ],
                ),
              ),
              if (user == null) ...[
                _PrimaryButton(
                  'Đăng nhập',
                  onTap: () => openAuthentication(context, widget.api),
                ),
                TextButton(
                  onPressed: () =>
                      openAuthentication(context, widget.api, register: true),
                  child: const Text('Tạo tài khoản khách thành viên'),
                ),
              ],
              if (user?['role'] == 'CUSTOMER') ...[
                const SizedBox(height: 20),
                Text(
                  'Trở thành người đón khách',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                _Surface(
                  padding: EdgeInsets.zero,
                  child: _MenuRow(
                    'Đăng ký trở thành hộ dân',
                    Icons.add_home_outlined,
                    uiGreen,
                    () => _push(
                      context,
                      Scaffold(
                        appBar: AppBar(
                          title: const Text('Đăng ký trở thành hộ dân'),
                        ),
                        body: HouseholdHome(api: widget.api),
                      ),
                    ),
                  ),
                ),
              ],
              if (widget.api.isHousehold)
                _Surface(
                  padding: EdgeInsets.zero,
                  child: _MenuRow(
                    'Quản lý hồ sơ hộ dân',
                    Icons.cottage_outlined,
                    uiGreen,
                    () => _push(
                      context,
                      Scaffold(
                        appBar: AppBar(title: const Text('Hồ sơ hộ dân')),
                        body: HouseholdHome(api: widget.api),
                      ),
                    ),
                  ),
                ),
              if (user != null) ...[
                const SizedBox(height: 12),
                if (user['role'] != 'CUSTOMER')
                  _Surface(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          user['email'].toString(),
                          style: const TextStyle(fontSize: 11),
                        ),
                        if (user['phone'] != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              user['phone'].toString(),
                              style: const TextStyle(
                                fontSize: 11,
                                color: uiMuted,
                              ),
                            ),
                          ),
                        const SizedBox(height: 6),
                        Text(
                          'Tài khoản: ${user['status'] == 'ACTIVE' ? 'Đang hoạt động' : 'Không hoạt động'}',
                          style: const TextStyle(fontSize: 10, color: uiMuted),
                        ),
                      ],
                    ),
                  ),
                TextButton.icon(
                  onPressed: busy ? null : refresh,
                  icon: const Icon(Icons.refresh, size: 17),
                  label: const Text('Cập nhật thông tin và quyền'),
                ),
                TextButton.icon(
                  onPressed: busy ? null : logout,
                  icon: const Icon(Icons.logout, size: 17),
                  label: Text(busy ? 'Đang đăng xuất…' : 'Đăng xuất'),
                ),
              ],
            ],
          ),
        ),
      );
    },
  );
}

class _InitialAvatar extends StatelessWidget {
  const _InitialAvatar(this.name, {this.size = 46});
  final String name;
  final double size;
  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: uiMint,
      shape: BoxShape.circle,
      border: Border.all(color: const Color(0xFFC8E9DD), width: 2),
    ),
    alignment: Alignment.center,
    child: Text(
      name.isEmpty ? '?' : name.characters.first.toUpperCase(),
      style: TextStyle(
        color: uiGreen,
        fontSize: size * .35,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _MenuRow extends StatelessWidget {
  const _MenuRow(this.title, this.icon, this.color, this.onTap);
  final String title;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => ListTile(
    minTileHeight: 54,
    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 3),
    onTap: onTap,
    leading: Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: color.withValues(alpha: .08),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Icon(icon, size: 18, color: color),
    ),
    title: Text(
      title,
      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
    ),
    trailing: const Icon(Icons.chevron_right, size: 18, color: uiMuted),
  );
}

class HouseholdDashboard extends StatefulWidget {
  const HouseholdDashboard({
    super.key,
    required this.api,
    required this.onActionCount,
    required this.onOrders,
    required this.onCalendar,
    required this.onBusiness,
    required this.onNotifications,
  });
  final TourismApi api;
  final ValueChanged<int> onActionCount;
  final ValueChanged<String> onOrders;
  final VoidCallback onCalendar, onBusiness, onNotifications;

  @override
  State<HouseholdDashboard> createState() => _HouseholdDashboardState();
}

typedef _TaskSection = ({Json? page, Object? error});

class _HouseholdDashboardState extends State<HouseholdDashboard>
    with RefreshOnChanges<HouseholdDashboard> {
  late Future<List<_TaskSection>> tasks;
  Timer? refreshTimer;
  bool loading = false;
  late final epoch = widget.api.epoch;
  bool get current =>
      mounted && epoch == widget.api.epoch && widget.api.isHousehold;

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(
      widget.api,
      {'profiles', 'bookings', 'exchanges', 'householdWorkspace'},
      () async {
        setState(load);
        await tasks;
      },
      ready: () => !loading,
    );
    refreshTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (current && !loading && (ModalRoute.of(context)?.isCurrent ?? true)) {
        setState(load);
      }
    });
  }

  @override
  void dispose() {
    refreshTimer?.cancel();
    super.dispose();
  }

  Future<_TaskSection> section(Future<Json> Function() read) async {
    try {
      return (page: await read(), error: null);
    } catch (e) {
      return (page: null, error: e);
    }
  }

  // Only direct-payment agreements can be handled by the household.
  // Use the server's outstanding balance, never compute it from partial entries.
  String? lastEntry;
  final agreementOrders = <String>{};
  Future<Json> refunds() async {
    final ids = <String>{};
    String? newest;
    for (var page = 1; current; page++) {
      final data = await widget.api.request(
        'GET',
        '/households/me/financial-entries',
        query: {'page': page, 'pageSize': 100},
      );
      final rows = records(data['items']);
      if (rows.isEmpty) break;
      newest ??= rows.first['id']?.toString();
      for (final entry in rows) {
        if (lastEntry != null && entry['id'] == lastEntry) break;
        if ([
              'REFUND_AGREEMENT',
              'REFUND_ADJUSTMENT',
              'REFUND',
            ].contains(entry['type']) &&
            entry['bookingId'] != null) {
          ids.add("${entry['bookingId']}");
        }
      }
      if (rows.any((r) => lastEntry != null && r['id'] == lastEntry) ||
          page * (data['pageSize'] as num? ?? 100) >=
              (data['total'] as num? ?? rows.length)) {
        break;
      }
    }
    if (!current) return {};
    lastEntry = newest;
    agreementOrders.addAll(ids);
    final work = <Json>[];
    for (final id in agreementOrders.toList()) {
      if (!current) break;
      final detail = await widget.api.request('GET', '$hostBookingPath/$id');
      final b = object(detail['booking']);
      if ((object(b['summary'])['refundDueVnd'] as num? ?? 0) <= 0) {
        agreementOrders.remove(id);
      } else if (detail['payment'] == null &&
          [
            'CANCELLED',
            'COMPLETED',
            'CONFIRMED',
            'NO_SHOW',
            'INTERRUPTED',
          ].contains(hostState(b))) {
        work.add({'booking': b, 'title': 'Kiểm tra tiền cần hoàn'});
      }
    }
    return {'items': work, 'total': work.length};
  }

  Future<Json> serviceWork() async {
    final now = DateTime.now().toUtc();
    final today = vietnamDay(now),
        end = vietnamDay(now).add(const Duration(days: 2));
    final rows = <Json>[];
    await for (final b in hostBookings(widget.api, {
      'status': 'CONFIRMED',
      'sort': 'START_TIME',
    }, active: () => current)) {
      final first = DateTime.tryParse("${b['firstStartsAt']}");
      if (first == null || hostState(b) != 'CONFIRMED') continue;
      if (!first.isBefore(end)) break;
      if (first.isBefore(today) && hostWaitingPayment(b)) continue;
      rows.add(b);
    }
    final jobs = <Json>[], arrivals = <Json>[];
    Object? failure;
    // Only the detail has the current check-in, outcome and confirmation rights.
    for (var i = 0; i < rows.length && current; i += 3) {
      final batch = await Future.wait(
        rows
            .skip(i)
            .take(3)
            .map(
              (b) => section(
                () => widget.api.request('GET', '$hostBookingPath/${b['id']}'),
              ),
            ),
      );
      for (final (index, part) in batch.indexed) {
        final row = rows[i + index];
        final d = part.page ?? {};
        final b = object(d['booking']);
        if (part.error != null || b.isEmpty) {
          failure = part.error ?? const ApiFailure('INVALID_RESPONSE');
          continue;
        }
        if (hostState(b) != 'CONFIRMED') continue;
        final f = object(d['fulfillment']);
        final actions = f['actions'] as List? ?? [];
        final allowed = d['allowedActions'] as List? ?? [];
        final at = DateTime.tryParse(
          "${b['firstStartsAt'] ?? row['firstStartsAt']}",
        );
        final until = DateTime.tryParse("${b['lastEndsAt']}");
        final title = actions.contains('check-in')
            ? 'Xác thực khách đến'
            : actions.contains('confirm') || allowed.contains('complete')
            ? 'Xác nhận hoàn thành'
            : actions.contains('no-show')
            ? 'Kiểm tra khách chưa đến'
            : actions.contains('outcomes') &&
                  until != null &&
                  !until.isAfter(now) &&
                  f['handledItems'] != f['itemCount']
            ? 'Ghi nhận đã phục vụ'
            : records(f['disputes']).any((r) => r['canReply'] == true)
            ? 'Trả lời phản ánh'
            : null;
        if (title != null) {
          jobs.add({'booking': b, 'title': title, 'due': f['responseDue']});
        }
        if (at != null &&
            !at.isBefore(today) &&
            at.isBefore(end) &&
            f['arrivalAt'] == null &&
            (until == null || until.isAfter(now)) &&
            !hostWaitingPayment(b) &&
            ![
              'IN_SERVICE',
              'WAITING_CONFIRMATION',
              'OUTCOMES_RECORDED',
              'NO_SHOW_REVIEW',
              'DISPUTED',
            ].contains(b['fulfillmentStage'])) {
          arrivals.add(d);
        }
      }
    }
    return {
      'items': jobs,
      'total': jobs.length,
      'arrivals': arrivals,
      'failure': failure,
      'today': today,
    };
  }

  void load() {
    if (!current) {
      tasks = Future.value([]);
      return;
    }
    if (loading) return;
    const paging = {'page': 1, 'pageSize': 3};
    loading = true;
    tasks = Future.wait([
      section(
        () => widget.api.request(
          'GET',
          hostBookingPath,
          query: {
            ...paging,
            'status': 'PENDING',
            'sort': 'HOLD_EXPIRY',
            'needsHostResponse': 'true',
          },
        ),
      ),
      section(
        () => widget.api.request(
          'GET',
          hostBookingPath,
          query: {
            ...paging,
            'status': 'CANCEL_REQUESTED',
            'sort': 'START_TIME',
          },
        ),
      ),
      section(
        () => widget.api.request(
          'GET',
          '/households/me/schedule-requests',
          query: {...paging, 'needsReply': 'true'},
        ),
      ),
      section(serviceWork),
      section(refunds),
    ]);
    final active = tasks;
    active.then((results) {
      if (!current || active != tasks) return;
      loading = false;
      widget.onActionCount(complete(results) ? count(results) : 0);
    });
  }

  bool complete(List<_TaskSection> sections) =>
      sections.every((s) => s.error == null && s.page?['failure'] == null);
  int count(List<_TaskSection> sections) => sections.fold(
    0,
    (n, s) =>
        n +
        ((s.page?['total'] as num?)?.toInt() ??
            records(s.page?['items']).length),
  );
  Future<void> open(Widget page) async {
    await Navigator.of(context)
        .push<void>(MaterialPageRoute(builder: (_) => page));
    if (current) setState(load);
  }

  void order(Json b) =>
      open(BookingDetailPage(api: widget.api, id: "${b['id']}", host: true));
  Widget taskError(Object? error) {
    if (error is ApiFailure &&
        ['INVALID_REQUEST', 'VALIDATION_ERROR'].contains(error.code)) {
      return Notice(
        'Chưa tải được việc của hộ. Hãy thử lại.',
        error: true,
        action: TextButton(
          onPressed: () => setState(load),
          child: const Text('Thử lại'),
        ),
      );
    }
    return ErrorPanel(
      error ?? const ApiFailure('INVALID_RESPONSE'),
      retry: () => setState(load),
    );
  }

  Widget task(
    String title,
    String subtitle,
    VoidCallback onTap, {
    bool urgent = false,
  }) => ListTile(
    contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    leading: Container(
      padding: const EdgeInsets.all(9),
      decoration: BoxDecoration(
        color: urgent ? hostWarningTint : hostTint,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(
        urgent ? Icons.schedule_outlined : Icons.forum_outlined,
        size: 20,
        color: urgent ? hostAmber : hostGreen,
      ),
    ),
    title: Text(title, style: hostStrong.copyWith(fontSize: 16)),
    subtitle: subtitle.trim().isEmpty
        ? null
        : Text(
            subtitle,
            style: hostNote,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
          ),
    trailing: const Icon(Icons.chevron_right, color: hostGreen, size: 20),
    onTap: onTap,
  );

  List<Widget> work(List<_TaskSection> data) {
    final widgets = <Widget>[];
    var shown = 0;
    for (final (i, s) in data.indexed) {
      final error = s.error ?? s.page?['failure'];
      if (error != null) widgets.add(taskError(error));
      final rows = records(s.page?['items']);
      final limit = (3 - shown).clamp(0, 3);
      for (final row in showAllTasks ? rows : rows.take(limit)) {
        shown++;
        if (i == 2) {
          final name = object(row['contact'])['name'];
          widgets.add(
            task(
              row['kind'] == 'PRIVATE_SCHEDULE'
                  ? 'Khách hỏi lịch riêng'
                  : requestTitle(row),
              [
                if (name != null) '$name',
                if (object(row['preferences'])['participants']
                    case final num guests)
                  '$guests khách',
                if (name == null &&
                    object(row['preferences'])['participants'] == null)
                  if (row['message'] case final String message) message,
              ].join(' · '),
              () => open(
                CustomerRequestDetail(
                  api: widget.api,
                  id: "${row['id']}",
                  host: true,
                ),
              ),
            ),
          );
        } else {
          final b = i >= 3 ? object(row['booking']) : row;
          final title = switch (i) {
            0 => 'Đơn mới',
            1 => 'Khách xin hủy',
            _ => row['title'],
          };
          final due = i == 3
              ? row['due']
              : b['status'] == 'PENDING'
              ? b['holdExpiresAt']
              : null;
          widgets.add(
            task(
              '$title',
              [
                hostGuest(b),
                if (due == null && b['firstStartsAt'] != null)
                  hostShortTime(b['firstStartsAt']),
                if (due != null) 'Trả lời trước ${hostShortTime(due)}',
              ].join(' · '),
              () => order(b),
              urgent: true,
            ),
          );
        }
      }
      if (showAllTasks &&
          i < 3 &&
          (s.page?['total'] as num? ?? 0) > rows.length) {
        widgets.add(
          TextButton(
            onPressed: () =>
                widget.onOrders(['PENDING', 'CANCEL_REQUESTED', 'REQUESTS'][i]),
            child: Text(
              [
                'Xem tất cả đơn mới',
                'Xem tất cả yêu cầu hủy',
                'Xem tất cả câu hỏi',
              ][i],
            ),
          ),
        );
      }
    }
    final visibleRows = data.fold(
      0,
      (n, section) => n + records(section.page?['items']).length,
    );
    if (visibleRows > shown || showAllTasks) {
      widgets.add(
        TextButton(
          onPressed: () => setState(() => showAllTasks = !showAllTasks),
          child: Text(showAllTasks ? 'Thu gọn' : 'Xem tất cả việc'),
        ),
      );
    }
    return widgets;
  }

  bool showAllTasks = false;

  @override
  Widget build(BuildContext context) {
    if (!widget.api.signedIn) return SignInRequired(api: widget.api);
    return FutureBuilder<List<_TaskSection>>(
      future: tasks,
      builder: (context, snapshot) {
        final data = snapshot.data;
        if (data == null || data.isEmpty) return const _TaskDashboardLoading();
        final done = complete(data), n = count(data);
        final name = widget.api.user?['displayName']?.toString().trim();
        final today = DateTime.now();
        final allFailed = data.every((s) => s.error != null);
        return RefreshIndicator(
          onRefresh: () async {
            setState(load);
            await tasks;
          },
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: [
              Text(
                MaterialLocalizations.of(
                  context,
                ).formatFullDate(today.toUtc().add(const Duration(hours: 7))),
                style: hostNote,
              ),
              const SizedBox(height: 4),
              Text(
                'Xin chào${name == null || name.isEmpty ? '!' : ', $name!'}',
                style: hostHeading,
              ),
              const SizedBox(height: 16),
              Container(
                decoration: BoxDecoration(
                  color: hostTint,
                  borderRadius: BorderRadius.circular(18),
                ),
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            done && n > 0
                                ? '$n việc cần xử lý'
                                : 'Việc cần làm',
                            style: hostHeading.copyWith(color: hostGreen),
                          ),
                        ),
                        const SizedBox(width: 8),
                        const Icon(
                          Icons.assignment_turned_in_outlined,
                          color: hostGreen,
                        ),
                      ],
                    ),
                    const SizedBox(height: 9),
                    if (allFailed)
                      taskError(data.first.error)
                    else if (done && n == 0)
                      const Text('Đã xử lý hết việc.', style: hostNote)
                    else
                      Card(
                        clipBehavior: Clip.antiAlias,
                        child: Column(
                          children: [
                            for (final (index, item) in work(data).indexed) ...[
                              if (index > 0)
                                const Divider(
                                  height: 1,
                                  indent: 10,
                                  endIndent: 10,
                                  color: hostBorder,
                                ),
                              item,
                            ],
                          ],
                        ),
                      ),
                  ],
                ),
              ),
              if (data[3].page case final service?) ...[
                const SizedBox(height: 10),
                Row(
                  children: [
                    const Expanded(
                      child: Text('Lịch đón khách', style: hostHeading),
                    ),
                    TextButton(
                      onPressed: widget.onCalendar,
                      child: const Text('Xem lịch'),
                    ),
                  ],
                ),
                if (records(service['arrivals']).isEmpty &&
                    service['failure'] == null)
                  const Card(
                    child: ListTile(
                      leading: Icon(
                        Icons.event_available_outlined,
                        color: hostGreen,
                      ),
                      title: Text('Hôm nay chưa có khách đến'),
                      subtitle: Text('Ngày mai cũng chưa có lịch đón khách.'),
                    ),
                  )
                else
                  for (var i = 0; i < 2; i++)
                    _ArrivalGroup(
                      day: (service['today'] as DateTime).add(
                        Duration(days: i),
                      ),
                      title: i == 0 ? 'Hôm nay' : 'Ngày mai',
                      arrivals: records(service['arrivals']),
                      onOpen: order,
                      complete: service['failure'] == null,
                    ),
              ],
              const SizedBox(height: 24),
              const Text('Thao tác nhanh', style: hostHeading),
              const SizedBox(height: 12),
              LayoutBuilder(
                builder: (context, constraints) {
                  final columns =
                      constraints.maxWidth < 270 ||
                          MediaQuery.textScalerOf(context).scale(16) > 22
                      ? 1
                      : 2;
                  final actions = [
                    (
                      Icons.assignment_add,
                      'Ghi đơn khách',
                      () => open(OfflineBookingPage(api: widget.api)),
                    ),
                    (
                      Icons.calendar_month_outlined,
                      'Mở lịch',
                      () => open(HostCalendarItemsPage(api: widget.api)),
                    ),
                    (
                      Icons.event_busy_outlined,
                      'Báo ngày nghỉ',
                      () => open(
                        HostCalendarItemsPage(api: widget.api, breakMode: true),
                      ),
                    ),
                    (
                      Icons.account_balance_wallet_outlined,
                      'Xem sổ tiền',
                      widget.onBusiness,
                    ),
                  ];
                  return Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final (icon, label, action) in actions)
                        SizedBox(
                          width:
                              (constraints.maxWidth - (columns - 1) * 8) /
                              columns,
                          child: HostQuickAction(
                            icon: icon,
                            label: label,
                            onTap: action,
                          ),
                        ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 12),
              if (!allFailed)
                OutlinedButton.icon(
                  onPressed: () => _push(context, _hostCatalog(widget.api)),
                  icon: const Icon(Icons.storefront_outlined),
                  label: const Text('Dịch vụ của nhà mình'),
                ),
              if (!allFailed)
                HostTodayPanel(
                  api: widget.api,
                  onCalendar: widget.onCalendar,
                  onBusiness: widget.onBusiness,
                ),
              if (widget.api.unreadNotifications > 0)
                TextButton.icon(
                  onPressed: widget.onNotifications,
                  icon: const Icon(Icons.notifications_outlined),
                  label: Text(
                    '${widget.api.unreadNotifications} thông báo chưa đọc',
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

class _ArrivalGroup extends StatelessWidget {
  const _ArrivalGroup({
    required this.day,
    required this.title,
    required this.arrivals,
    required this.onOpen,
    required this.complete,
  });
  final DateTime day;
  final String title;
  final List<Json> arrivals;
  final ValueChanged<Json> onOpen;
  final bool complete;
  @override
  Widget build(BuildContext context) {
    final rows = arrivals
        .where(
          (d) =>
              vietnamDay(
                DateTime.parse("${object(d['booking'])['firstStartsAt']}"),
              ) ==
              day,
        )
        .toList();
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: _Surface(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(title, style: hostStrong),
            if (rows.isEmpty)
              Text(
                complete ? 'Chưa có khách sắp đến.' : 'Chưa tải đủ lịch.',
                style: hostNote,
              ),
            for (final d in rows)
              Builder(
                builder: (context) {
                  final b = object(d['booking']);
                  return InkWell(
                    onTap: () => onOpen(b),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Divider(height: 22),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            SizedBox(
                              width: 72,
                              child: FittedBox(
                                fit: BoxFit.scaleDown,
                                alignment: Alignment.topLeft,
                                child: Text(
                                  hostDate(b['firstStartsAt'])
                                      .split(' · ')
                                      .last,
                                  style: hostFigure.copyWith(color: hostGreen),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(hostGuest(b), style: hostStrong),
                                  HostServicesPreview(d, showNotes: true),
                                  const SizedBox(height: 6),
                                  HostStatus(b),
                                ],
                              ),
                            ),
                            const Icon(Icons.chevron_right, size: 18),
                          ],
                        ),
                      ],
                    ),
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}

class _TaskDashboardLoading extends StatelessWidget {
  const _TaskDashboardLoading();

  Widget bar(double width, double height, Color color) => Container(
    width: width,
    height: height,
    decoration: BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(6),
    ),
  );

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Đang tải việc cần làm',
    child: ExcludeSemantics(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          Reveal(
            child: Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: const Color(0xFFDAEAE4),
                borderRadius: BorderRadius.circular(18),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  bar(88, 13, const Color(0xFFC4DBD2)),
                  const SizedBox(height: 10),
                  bar(188, 21, const Color(0xFFC4DBD2)),
                  const SizedBox(height: 10),
                  bar(137, 14, const Color(0xFFC4DBD2)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          for (var index = 0; index < 3; index++) ...[
            Reveal(
              order: index + 1,
              child: _Surface(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        bar(35, 35, uiMint),
                        const SizedBox(width: 10),
                        Flexible(child: bar(128, 15, uiBorder)),
                      ],
                    ),
                    const SizedBox(height: 10),
                    bar(169, 13, uiBorder),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
          ],
        ],
      ),
    ),
  );
}
