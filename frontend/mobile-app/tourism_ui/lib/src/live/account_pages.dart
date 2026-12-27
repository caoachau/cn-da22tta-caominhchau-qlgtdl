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
              const SizedBox(height: 20),
              Text(
                'Tài khoản và chuyến đi',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              _Surface(
                padding: EdgeInsets.zero,
                child: Column(
                  children: [
                    if (user != null && user['role'] != 'ADMIN')
                      _MenuRow(
                        'Chỉnh sửa hồ sơ',
                        Icons.manage_accounts_outlined,
                        uiGreen,
                        () => editProfile(user),
                      ),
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
                      _MenuRow(
                        'Chuyến đi của tôi',
                        Icons.event_available_outlined,
                        uiGreen,
                        () => _openBookings(context, widget.api),
                      ),
                      _MenuRow(
                        'Chuyến đi đã hoàn thành',
                        Icons.star_outline,
                        uiGreen,
                        () => _openBookings(
                          context,
                          widget.api,
                          status: 'COMPLETED',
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
  late DateTimeRange arrivals;
  Timer? refreshTimer;
  bool loading = false;

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'profiles', 'bookings', 'exchanges'}, () async {
      setState(load);
      await tasks;
    }, ready: () => !loading);
    refreshTimer = Timer.periodic(const Duration(seconds: 20), (_) {
      if (mounted && !loading && (ModalRoute.of(context)?.isCurrent ?? true)) {
        setState(load);
      }
    });
  }

  @override
  void dispose() {
    refreshTimer?.cancel();
    super.dispose();
  }

  void load() {
    if (!widget.api.isHousehold) {
      tasks = Future.value([]);
      return;
    }
    final today = DateTime.now().toUtc().add(const Duration(hours: 7));
    final midnight = DateTime.utc(
      today.year,
      today.month,
      today.day,
    ).subtract(const Duration(hours: 7));
    arrivals = DateTimeRange(
      start: midnight,
      end: midnight.add(const Duration(days: 2)),
    );
    const endpoint = '/households/me/bookings';
    const paging = {'page': 1, 'pageSize': 3};
    loading = true;
    tasks = Future.wait([
      fetchSection(
        endpoint,
        query: {...paging, 'status': 'PENDING', 'sort': 'HOLD_EXPIRY', 'needsHostResponse': 'true'},
      ),
      fetchSection(
        endpoint,
        query: {...paging, 'status': 'CANCEL_REQUESTED', 'sort': 'START_TIME'},
      ),
      fetchSection(
        '/households/me/schedule-requests',
        query: {...paging, 'needsReply': 'true'},
      ),
      fetchSection(
        endpoint,
        query: {
          ...paging,
          'status': 'CONFIRMED',
          'sort': 'START_TIME',
          'from': arrivals.start.toIso8601String(),
          'to': arrivals.end.toIso8601String(),
        },
      ),
    ]);
    final active = tasks;
    active.then<void>(
      (results) {
        if (!mounted || !identical(active, tasks)) return;
        loading = false;
        if (results.take(3).every((section) => section.error == null)) {
          widget.onActionCount(
            results
                .take(3)
                .fold<int>(0, (total, result) => total + taskCount(result)),
          );
        }
      },
      onError: (Object _, StackTrace _) {
        if (identical(active, tasks)) loading = false;
      },
    );
  }

  Future<_TaskSection> fetchSection(String path, {required Json query}) async {
    try {
      return (
        page: await widget.api.request('GET', path, query: query),
        error: null,
      );
    } catch (error) {
      return (page: null, error: error);
    }
  }

  Future<void> open(Widget page) async {
    await Navigator.of(context)
        .push<void>(MaterialPageRoute(builder: (_) => page));
    if (mounted) setState(load);
  }

  Widget bookingTile(Json booking, String action, String subtitle) {
    final name = object(booking['contact'])['name']?.toString();
    return _TaskTile(
      title: name == null || name.isEmpty ? action : '$action · $name',
      subtitle: subtitle,
      onTap: () => open(
        BookingDetailPage(
          api: widget.api,
          id: booking['id'].toString(),
          host: true,
        ),
      ),
    );
  }

  Widget section(
    String title,
    _TaskSection result,
    String empty,
    Widget Function(Json) tile, {
    required IconData icon,
    required int order,
    bool priority = false,
    required VoidCallback onViewAll,
  }) {
    final rows = records(result.page?['items']);
    final count = (result.page?['total'] as num?)?.toInt() ?? rows.length;
    final needsAttention = priority && count > 0;
    final accent = needsAttention ? const Color(0xFF8A5115) : uiGreen;
    final tint = needsAttention ? const Color(0xFFFFF0D9) : uiMint;
    return Reveal(
      order: order,
      child: _Surface(
        padding: EdgeInsets.zero,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 14, 14, 10),
              child: Row(
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: tint,
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(8),
                      child: Icon(icon, color: accent, size: 19),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      title,
                      style: Theme.of(context).textTheme.titleMedium
                          ?.copyWith(fontWeight: FontWeight.w800, height: 1.3),
                    ),
                  ),
                  if (count > 0) ...[
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: tint,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        '$count',
                        style: TextStyle(
                          color: accent,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (result.error case final error?)
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 10),
                child: taskError(error),
              )
            else if (rows.isEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                child: Text(
                  empty,
                  style: const TextStyle(color: uiMuted, height: 1.4),
                ),
              )
            else
              for (final row in rows) ...[
                const Divider(height: 1, color: uiBorder),
                tile(row),
              ],
            if (count > 0)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                child: TextButton(
                  onPressed: onViewAll,
                  child: const Text('Xem tất cả'),
                ),
              ),
          ],
        ),
      ),
    );
  }

  int taskCount(_TaskSection result) =>
      (result.page?['total'] as num?)?.toInt() ??
      records(result.page?['items']).length;

  bool hasTasks(_TaskSection result) =>
      result.error != null || taskCount(result) > 0;

  Widget taskError(Object? error) {
    final code = error is ApiFailure ? error.code : null;
    final message = switch (code) {
      'INVALID_REQUEST' || 'VALIDATION_ERROR' =>
        'Máy chủ không chấp nhận bộ lọc của màn này. Hãy thử tải lại.',
      _ => error == null ? 'Chưa tải được việc cần làm của hộ.' : null,
    };
    if (message == null) return ErrorPanel(error!, retry: () => setState(load));
    return Notice(
      message,
      error: true,
      action: TextButton(
        onPressed: () => setState(load),
        child: const Text('Thử lại'),
      ),
    );
  }

  Widget summary(BuildContext context, List<_TaskSection> data) {
    final today = arrivals.start.add(const Duration(hours: 7));
    final day = today.day.toString().padLeft(2, '0');
    final month = today.month.toString().padLeft(2, '0');
    final pending = data.take(3);
    final count = pending.fold<int>(
      0,
      (total, result) => total + taskCount(result),
    );
    final complete = pending.every((result) => result.error == null);
    return Reveal(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(2, 4, 2, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Hôm nay, $day/$month',
              style: const TextStyle(
                color: uiMuted,
                fontWeight: FontWeight.w600,
                fontSize: 12,
              ),
            ),
            const SizedBox(height: 5),
            Text(
              complete && count > 0 ? '$count việc cần xử lý' : 'Cần xử lý',
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                color: uiInk,
                fontWeight: FontWeight.w800,
                height: 1.3,
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.api.signedIn) return SignInRequired(api: widget.api);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Việc cần làm'),
        actions: [
          TextButton(
            onPressed: () => setState(load),
            child: const Text('Tải lại'),
          ),
        ],
      ),
      body: FutureBuilder<List<_TaskSection>>(
        future: tasks,
        builder: (context, snapshot) {
          final data = snapshot.data;
          if (data == null || data.isEmpty) {
            return const _TaskDashboardLoading();
          }
          if (data.every((section) => section.error != null)) {
            final firstError = data.first.error;
            final sharedError =
                firstError is ApiFailure &&
                    data.every((section) {
                      final error = section.error;
                      return error is ApiFailure &&
                          error.code == firstError.code;
                    })
                ? firstError
                : null;
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [taskError(sharedError)],
            );
          }
          return RefreshIndicator(
            onRefresh: () async {
              setState(load);
              try {
                await tasks;
              } catch (_) {}
            },
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
              children: [
                summary(context, data),
                if (!data.take(3).any(hasTasks))
                  const _Surface(
                    child: Text('Chưa có đơn hoặc yêu cầu cần xử lý.'),
                  ),
                if (hasTasks(data[0])) ...[
                  section(
                    'Đơn cần xác nhận',
                    data[0],
                    'Chưa có đơn cần hộ xác nhận.',
                    (booking) => bookingTile(
                      booking,
                      booking['paymentStage'] == 'AWAITING_ADVANCE'
                          ? 'Chờ thanh toán trước'
                          : 'Đơn mới',
                      '${booking['paymentStage'] == 'AWAITING_ADVANCE' ? 'Hạn thanh toán' : 'Trả lời trước'} ${calendarTime(booking['holdExpiresAt'])}',
                    ),
                    icon: Icons.assignment_outlined,
                    order: 1,
                    priority: true,
                    onViewAll: () => widget.onOrders('PENDING'),
                  ),
                  const SizedBox(height: 10),
                ],
                if (hasTasks(data[1])) ...[
                  section(
                    'Khách xin hủy',
                    data[1],
                    'Chưa có yêu cầu hủy cần xử lý.',
                    (booking) => bookingTile(
                      booking,
                      'Xem yêu cầu hủy',
                      booking['status'] == 'PENDING'
                          ? 'Hạn giữ chỗ ${calendarTime(booking['holdExpiresAt'])}'
                          : 'Lịch sử dụng ${calendarTime(booking['firstStartsAt'])}',
                    ),
                    icon: Icons.event_busy_outlined,
                    order: 2,
                    priority: true,
                    onViewAll: () => widget.onOrders('CANCEL_REQUESTED'),
                  ),
                  const SizedBox(height: 10),
                ],
                if (hasTasks(data[2]))
                  section(
                    'Trao đổi cần trả lời',
                    data[2],
                    'Chưa có câu hỏi hoặc đề nghị đổi lịch.',
                    (request) => _TaskTile(
                      title: requestTitle(request),
                      subtitle: '${request['message']}',
                      onTap: () => open(
                        CustomerRequestDetail(
                          api: widget.api,
                          id: '${request['id']}',
                          host: true,
                        ),
                      ),
                    ),
                    icon: Icons.chat_bubble_outline,
                    order: 3,
                    onViewAll: () => widget.onOrders('REQUESTS'),
                  ),
                const SizedBox(height: 18),
                section(
                  'Đón khách hôm nay và ngày mai',
                  data[3],
                  'Chưa có lịch đón khách đã xác nhận.',
                  (booking) => bookingTile(
                    booking,
                    'Lịch đón khách',
                    calendarTime(booking['firstStartsAt']),
                  ),
                  icon: Icons.event_available_outlined,
                  order: 4,
                  onViewAll: widget.onCalendar,
                ),
                const SizedBox(height: 14),
                HostTodayPanel(
                  api: widget.api,
                  onCalendar: widget.onCalendar,
                  onBusiness: widget.onBusiness,
                ),
                if (widget.api.unreadNotifications > 0)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.notifications_outlined),
                    title: Text(
                      '${widget.api.unreadNotifications} thông báo chưa đọc',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: widget.onNotifications,
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _TaskTile extends StatelessWidget {
  const _TaskTile({
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final String title, subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ListTile(
    minTileHeight: 60,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
    onTap: onTap,
    title: Text(
      title,
      style: Theme.of(context).textTheme.titleSmall
          ?.copyWith(fontWeight: FontWeight.w700),
    ),
    subtitle: Text(
      subtitle,
      maxLines: 2,
      overflow: TextOverflow.ellipsis,
      style: Theme.of(context).textTheme.bodySmall
          ?.copyWith(color: uiMuted, height: 1.45),
    ),
    trailing: const Icon(Icons.chevron_right_rounded, color: uiGreen, size: 19),
  );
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
