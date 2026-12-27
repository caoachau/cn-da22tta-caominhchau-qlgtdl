part of 'app.dart';

const _customerGreen = Color(0xFF0C503E);
const _customerMint = Color(0xFFE5EDE6);
const _customerCanvas = Color(0xFFFFFCF7);
const _customerInk = Color(0xFF1C2E27);
const _customerMuted = Color(0xFF616B63);
const _customerBorder = Color(0xFFE1E6E0);
const _customerWarm = Color(0xFFC8A46B);

ThemeData _customerTheme(ThemeData base) {
  final buttonShape = RoundedRectangleBorder(
    borderRadius: BorderRadius.circular(12),
  );
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: _customerBorder),
  );
  return base.copyWith(
    scaffoldBackgroundColor: _customerCanvas,
    colorScheme: base.colorScheme.copyWith(
      primary: _customerGreen,
      primaryContainer: _customerMint,
      onPrimaryContainer: _customerGreen,
      secondary: const Color(0xFF27866D),
      onSurface: _customerInk,
      onSurfaceVariant: _customerMuted,
      outlineVariant: _customerBorder,
      error: const Color(0xFFA12D27),
    ),
    appBarTheme: base.appBarTheme.copyWith(
      backgroundColor: _customerCanvas,
      foregroundColor: _customerInk,
      scrolledUnderElevation: 0,
    ),
    cardTheme: base.cardTheme.copyWith(
      margin: const EdgeInsets.symmetric(vertical: 6),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: _customerBorder),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: _customerGreen,
        minimumSize: const Size(48, 48),
        shape: buttonShape,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: _customerGreen,
        minimumSize: const Size(48, 48),
        shape: buttonShape,
        side: const BorderSide(color: _customerMuted),
      ),
    ),
    inputDecorationTheme: base.inputDecorationTheme.copyWith(
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(
        borderSide: const BorderSide(color: _customerGreen, width: 2),
      ),
    ),
    textTheme: base.textTheme.apply(
      bodyColor: _customerInk,
      displayColor: _customerInk,
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: _customerGreen,
        minimumSize: const Size(48, 48),
      ),
    ),
  );
}

class _CustomerWorkspace extends StatefulWidget {
  const _CustomerWorkspace({
    super.key,
    required this.api,
    required this.tab,
    required this.onSelect,
  });
  final TourismApi api;
  final int tab;
  final ValueChanged<int> onSelect;

  @override
  State<_CustomerWorkspace> createState() => _CustomerWorkspaceState();
}

class _CustomerWorkspaceState extends State<_CustomerWorkspace> {
  final visited = <int>{};

  Widget page(int index) {
    final api = widget.api;
    return switch (index) {
      0 => PublicCatalog(api: api, onTrips: () => widget.onSelect(2)),
      1 => SavedCatalogPage(api: api, onBrowse: () => widget.onSelect(0)),
      2 => _CustomerTrips(api: api, onBrowse: () => widget.onSelect(0)),
      3 when api.signedIn => ChatInboxPage(api: api),
      3 => _CustomerSignInPage(
        api: api,
        title: 'Tin nhắn',
        icon: Icons.forum_outlined,
        message: 'Đăng nhập để trao đổi với hộ dân và xem lại cuộc trò chuyện.',
      ),
      _ => Scaffold(
        appBar: AppBar(title: const Text('Cá nhân')),
        body: LiveAccount(api: api),
      ),
    };
  }

  @override
  Widget build(BuildContext context) {
    visited.add(widget.tab);
    return IndexedStack(
      index: widget.tab,
      children: [
        for (var i = 0; i < 5; i++)
          TickerMode(
            enabled: widget.tab == i,
            child: visited.contains(i) ? page(i) : const SizedBox.shrink(),
          ),
      ],
    );
  }
}

class _CustomerSignInPage extends StatelessWidget {
  const _CustomerSignInPage({
    required this.api,
    required this.title,
    required this.icon,
    required this.message,
  });

  final TourismApi api;
  final String title;
  final IconData icon;
  final String message;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        EmptyPanel(
          message,
          action: FilledButton.icon(
            onPressed: () => openAuthentication(context, api),
            icon: Icon(icon),
            label: const Text('Đăng nhập'),
          ),
        ),
      ],
    ),
  );
}

enum _TripGroup {
  attention('Cần xử lý'),
  upcoming('Sắp tới'),
  underway('Theo lịch hôm nay'),
  requests('Yêu cầu'),
  history('Lịch sử');

  const _TripGroup(this.label);
  final String label;
}

class _CustomerActivity {
  const _CustomerActivity.booking(this.data, this.group, this.priority)
    : request = false;
  const _CustomerActivity.exchange(this.data, this.priority)
    : group = _TripGroup.requests,
      request = true;

  final Json data;
  final int priority;
  final _TripGroup group;
  final bool request;
  String get state => (data['displayStatus'] ?? data['status']).toString();
  String get reference => request ? requestTitle(data) : bookingReference(data);
  String get title =>
      request ? reference : data['firstItemTitle']?.toString() ?? reference;
  String get label =>
      request ? requestStatusLabel(data) : bookingStatusLabel(data);
  String? get date =>
      (request ? data['proposalExpiresAt'] : data['firstStartsAt'])?.toString();
  String? get household => data['householdTitle']?.toString();
  String get action => switch ((request, state)) {
    (true, 'PROPOSED') => 'Xem phương án',
    (false, _)
        when object(data['financeStatus'])['refund'] == 'NEEDS_RECIPIENT' =>
      'Xác minh tài khoản nhận hoàn',
    (false, _)
        when [
          'READY',
          'PROCESSING',
          'PAID',
        ].contains(object(data['financeStatus'])['refund']) =>
      'Theo dõi khoản hoàn',
    (false, _)
        when (object(data['summary'])['refundDueVnd'] as num? ?? 0) > 0 =>
      'Theo dõi khoản hoàn',
    (false, 'CANCEL_REQUESTED') => 'Theo dõi yêu cầu hủy',
    (false, _)
        when (object(data['paymentOverview'])['dueVnd'] as num? ?? 0) > 0 =>
      'Thanh toán ngay',
    (false, _) when data['fulfillmentStage'] == 'WAITING_CONFIRMATION' =>
      'Xem kết quả phục vụ',
    (false, _) when data['fulfillmentStage'] == 'NO_SHOW_REVIEW' =>
      'Phản hồi việc chưa đến',
    (false, _) when data['fulfillmentStage'] == 'DISPUTED' =>
      'Theo dõi phản ánh',
    (false, _)
        when [
          'AWAITING_ADVANCE',
          'AWAITING_BALANCE',
        ].contains(data['paymentStage']) =>
      'Xem thanh toán',
    (false, 'COMPLETED') when data['hasReview'] == false => 'Viết đánh giá',
    _ => request ? 'Xem yêu cầu' : 'Xem chi tiết đơn',
  };

  void open(BuildContext context, TourismApi api) => _push(
    context,
    request
        ? CustomerRequestDetail(api: api, id: data['id'].toString())
        : BookingDetailPage(api: api, id: data['id'].toString()),
  );
}

_CustomerActivity _bookingActivity(Json row, DateTime now) {
  final state = row['displayStatus'] ?? row['status'];
  final start = DateTime.tryParse(row['firstStartsAt']?.toString() ?? '');
  final end = DateTime.tryParse(row['lastEndsAt']?.toString() ?? '');
  final active =
      start != null && end != null && !now.isBefore(start) && now.isBefore(end);
  return switch (state) {
    _ when object(row['financeStatus'])['refund'] == 'NEEDS_RECIPIENT' =>
      _CustomerActivity.booking(row, _TripGroup.attention, 1),
    _ when (object(row['paymentOverview'])['dueVnd'] as num? ?? 0) > 0 =>
      _CustomerActivity.booking(row, _TripGroup.attention, 0),
    'CONFIRMED' when row['customerActionRequired'] == true =>
      _CustomerActivity.booking(row, _TripGroup.attention, 1),
    'CANCEL_REQUESTED' ||
    'PENDING' => _CustomerActivity.booking(row, _TripGroup.upcoming, 10),
    'CONFIRMED' when active => _CustomerActivity.booking(
      row,
      _TripGroup.underway,
      2,
    ),
    'CONFIRMED' when start != null && now.isBefore(start) =>
      _CustomerActivity.booking(row, _TripGroup.upcoming, 3),
    'CONFIRMED' => _CustomerActivity.booking(row, _TripGroup.underway, 10),
    'COMPLETED' when row['hasReview'] == false => _CustomerActivity.booking(
      row,
      _TripGroup.history,
      8,
    ),
    _ => _CustomerActivity.booking(row, _TripGroup.history, 10),
  };
}

Future<List<_CustomerActivity>> _loadCustomerActivities(TourismApi api) async {
  final lists = await Future.wait([
    api.request(
      'GET',
      '/bookings',
      query: {'page': 1, 'pageSize': 20, 'sort': 'ACTION'},
    ),
    api.request(
      'GET',
      '/schedule-requests',
      query: {'page': 1, 'pageSize': 20},
    ),
  ]);
  final now = DateTime.now();
  return [
    for (final row in records(lists[0]['items'])) _bookingActivity(row, now),
    for (final row in records(lists[1]['items']))
      if (row['kind'] != 'BOOKING_CANCEL')
        _CustomerActivity.exchange(row, _requestPriority(row, now)),
  ]..sort((a, b) {
    final precedence = a.priority.compareTo(b.priority);
    if (precedence != 0) return precedence;
    final aDate =
        object(a.data['paymentOverview'])['expiresAt']?.toString() ??
        a.data['holdExpiresAt']?.toString() ??
        a.date;
    final bDate =
        object(b.data['paymentOverview'])['expiresAt']?.toString() ??
        b.data['holdExpiresAt']?.toString() ??
        b.date;
    return aDate != null && bDate != null ? aDate.compareTo(bDate) : 0;
  });
}

int _requestPriority(Json request, DateTime now) {
  final deadline = DateTime.tryParse(
    request['proposalExpiresAt']?.toString() ?? '',
  );
  return switch (request['waitingOn']) {
    'CUSTOMER' when deadline == null || deadline.isAfter(now) => 0,
    _ => 10,
  };
}

class _CustomerActivityCard extends StatelessWidget {
  const _CustomerActivityCard(this.entry, this.api);
  final _CustomerActivity entry;
  final TourismApi api;

  @override
  Widget build(BuildContext context) {
    final date = entry.date;
    final deadline = entry.data['holdExpiresAt'];
    final refund = object(entry.data['summary'])['refundDueVnd'];
    final finance = object(entry.data['financeStatus']);
    final refundAmount = (finance['refundAmountVnd'] as num?)?.toInt() ?? 0;
    final refundPaid = (finance['refundPaidVnd'] as num?)?.toInt() ?? 0;
    final theme = Theme.of(context).textTheme;
    final (statusBackground, statusForeground) = switch (entry.state) {
      'PENDING' ||
      'OPEN' ||
      'PROPOSED' ||
      'CANCEL_REQUESTED' => (const Color(0xFFF8EDD7), const Color(0xFF785018)),
      'CANCELLED' ||
      'REJECTED' ||
      'EXPIRED' => (const Color(0xFFF9E9E6), const Color(0xFF873629)),
      _ => (_customerMint, _customerGreen),
    };
    return MergeSemantics(
      child: Card(
        margin: EdgeInsets.zero,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => entry.open(context, api),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Icon(
                      entry.request
                          ? Icons.event_note_outlined
                          : Icons.event_available_outlined,
                      color: _customerGreen,
                      size: 20,
                    ),
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: statusBackground,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 5,
                        ),
                        child: Text(
                          entry.label,
                          style: TextStyle(
                            color: statusForeground,
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 7),
                Text(entry.title, style: theme.titleMedium),
                if (entry.title != entry.reference || entry.household != null)
                  Text(
                    [
                      if (entry.title != entry.reference) entry.reference,
                      ?entry.household,
                    ].join(' · '),
                    style: const TextStyle(color: _customerMuted),
                  ),
                if (date != null)
                  Text(
                    '${entry.request ? 'Phản hồi trước' : 'Lịch phục vụ'} ${calendarTime(date)}',
                  ),
                if (!entry.request &&
                    entry.state == 'PENDING' &&
                    deadline != null &&
                    object(entry.data['paymentOverview']).isEmpty)
                  Text(
                    '${entry.data['paymentStage'] == 'AWAITING_ADVANCE' ? 'Hạn thanh toán' : 'Giữ chỗ đến'} ${calendarTime(deadline)}',
                  ),
                if (!entry.request) BookingPaymentProgress(booking: entry.data),
                if (refundAmount > 0)
                  Text('Đã hoàn ${money(refundPaid)} / ${money(refundAmount)}')
                else if (refund is num && refund > 0)
                  Text('Còn cần hoàn ${money(refund.toInt())}'),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        entry.action,
                        style: const TextStyle(
                          color: _customerGreen,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const Icon(
                      Icons.arrow_forward_rounded,
                      color: _customerGreen,
                      size: 18,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CustomerActivityStrip extends StatefulWidget {
  const _CustomerActivityStrip({required this.api, required this.onTrips});
  final TourismApi api;
  final VoidCallback onTrips;

  @override
  State<_CustomerActivityStrip> createState() => _CustomerActivityStripState();
}

class _CustomerActivityStripState extends State<_CustomerActivityStrip>
    with RefreshOnChanges<_CustomerActivityStrip> {
  late Future<List<_CustomerActivity>> future;

  void load() => future = _loadCustomerActivities(widget.api);

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings', 'exchanges'}, () async {
      setState(load);
      await future;
    });
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: future,
    builder: (context, snapshot) {
      if (snapshot.hasError) {
        return ErrorPanel(snapshot.error!, retry: () => setState(load));
      }
      final entries = snapshot.data?.where((e) => e.priority <= 1).toList();
      if (entries == null || entries.isEmpty) return const SizedBox.shrink();
      final urgent = entries.first.priority == 0;
      return Padding(
        padding: const EdgeInsets.only(top: 20, bottom: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _SectionTitle(
              urgent ? 'Cần bạn xử lý' : 'Hoạt động của bạn',
              onTap: widget.onTrips,
            ),
            _CustomerGrid(
              minWidth: 300,
              maxColumns: 2,
              children: [
                for (final entry in entries.take(2))
                  _CustomerActivityCard(entry, widget.api),
              ],
            ),
            if (entries.length > 2)
              TextButton(
                onPressed: widget.onTrips,
                child: Text('Xem thêm ${entries.length - 2} hoạt động gần đây'),
              ),
          ],
        ),
      );
    },
  );
}

class _CustomerTrips extends StatefulWidget {
  const _CustomerTrips({required this.api, required this.onBrowse});
  final TourismApi api;
  final VoidCallback onBrowse;
  @override
  State<_CustomerTrips> createState() => _CustomerTripsState();
}

class _CustomerTripsState extends State<_CustomerTrips>
    with RefreshOnChanges<_CustomerTrips> {
  late Future<List<_CustomerActivity>> future;
  _TripGroup group = _TripGroup.attention;
  final search = TextEditingController();
  DateTime? day;

  void load() => future = widget.api.signedIn
      ? _loadCustomerActivities(widget.api)
      : Future.value(const []);

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings', 'exchanges'}, () async {
      setState(load);
      await future;
    }, ready: () => widget.api.signedIn);
  }

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  Future<void> chooseDay() async {
    final today = DateTime.now().toUtc().add(const Duration(hours: 7));
    final picked = await showDatePicker(
      context: context,
      initialDate: day ?? DateTime(today.year, today.month, today.day),
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
      helpText: 'Xem các đơn phục vụ trong ngày',
    );
    if (!mounted || picked == null) return;
    setState(() => day = picked);
  }

  Widget dayOrders() {
    final selected = day!;
    final start = DateTime.utc(
      selected.year,
      selected.month,
      selected.day,
    ).subtract(const Duration(hours: 7));
    return BookingListPage(
      key: ValueKey(start),
      api: widget.api,
      embedded: true,
      dateRange: DateTimeRange(
        start: start,
        end: start.add(const Duration(days: 1)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final api = widget.api;
    if (!api.signedIn) {
      return _CustomerSignInPage(
        api: api,
        title: 'Chuyến đi',
        icon: Icons.event_available_outlined,
        message: 'Đăng nhập để theo dõi đơn đặt, yêu cầu lịch riêng và chuyến đi của bạn.',
      );
    }
    return Scaffold(
      appBar: AppBar(
        title: const Text('Chuyến đi'),
        actions: [
          IconButton(
            tooltip: day != null
                ? 'Về danh sách chuyến đi'
                : 'Xem đơn theo ngày',
            onPressed: day != null
                ? () => setState(() => day = null)
                : chooseDay,
            icon: Icon(
              day != null
                  ? Icons.view_list_outlined
                  : Icons.date_range_outlined,
            ),
          ),
          IconButton(
            tooltip: 'Tất cả đơn đặt và kiểm tra thao tác',
            onPressed: () => _push(context, BookingListPage(api: api)),
            icon: const Icon(Icons.receipt_long_outlined),
          ),
        ],
      ),
      body: Column(
        children: [
          if (day != null) ...[
            TextButton.icon(
              onPressed: chooseDay,
              icon: const Icon(Icons.calendar_today_outlined),
              label: Text(calendarDay(day!)),
            ),
            Expanded(child: dayOrders()),
          ] else ...[
            SizedBox(
              width: double.infinity,
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 4,
                ),
                child: Row(
                  children: [
                    for (final filter in _TripGroup.values)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(filter.label),
                          selected: group == filter,
                          onSelected: (_) => setState(() => group = filter),
                        ),
                      ),
                  ],
                ),
              ),
            ),
            Expanded(
              child: group == _TripGroup.requests
                  ? CustomerRequestsPage(api: api, embedded: true)
                  : FutureBuilder(
                      future: future,
                      builder: (context, snapshot) => RefreshIndicator(
                        onRefresh: () async {
                          setState(load);
                          try {
                            await future;
                          } catch (_) {}
                        },
                        child: ListView(
                          key: PageStorageKey(group),
                          physics: const AlwaysScrollableScrollPhysics(),
                          padding: const EdgeInsets.all(16),
                          children: [
                            if (snapshot.hasError)
                              ErrorPanel(
                                snapshot.error!,
                                retry: () => setState(load),
                              )
                            else if (!snapshot.hasData)
                              const _CatalogSkeleton()
                            else ...[
                              if (group == _TripGroup.history) ...[
                                TextField(
                                  controller: search,
                                  decoration: const InputDecoration(
                                    labelText: 'Tìm trong các đơn gần đây',
                                    prefixIcon: Icon(Icons.search_rounded),
                                  ),
                                  onChanged: (_) => setState(() {}),
                                ),
                                const SizedBox(height: 12),
                              ],
                              _entries(snapshot.data!),
                            ],
                          ],
                        ),
                      ),
                    ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _entries(List<_CustomerActivity> items) {
    final keyword = search.text.trim().toLowerCase();
    final shown = items
        .where(
          (entry) =>
              (entry.group == group ||
                  (group == _TripGroup.attention &&
                      entry.request &&
                      entry.priority == 0)) &&
              (group != _TripGroup.history ||
                  keyword.isEmpty ||
                  '${entry.reference} ${entry.title} ${entry.household ?? ''}'
                      .toLowerCase()
                      .contains(keyword)),
        )
        .toList();
    return Column(
      children: [
        if (shown.isEmpty)
          EmptyPanel(
            'Chưa có chuyến đi gần đây trong nhóm này.',
            action: TextButton(
              onPressed: widget.onBrowse,
              child: const Text('Khám phá dịch vụ'),
            ),
          )
        else
          _CustomerGrid(
            minWidth: 285,
            maxColumns: 3,
            children: [
              for (final entry in shown)
                _CustomerActivityCard(entry, widget.api),
            ],
          ),
        TextButton.icon(
          onPressed: () => _push(context, BookingListPage(api: widget.api)),
          icon: const Icon(Icons.receipt_long_outlined),
          label: const Text('Xem tất cả đơn đặt'),
        ),
      ],
    );
  }
}

class _CustomerGrid extends StatelessWidget {
  const _CustomerGrid({
    required this.children,
    required this.minWidth,
    this.maxColumns = 4,
  });
  final List<Widget> children;
  final double minWidth;
  final int maxColumns;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      const gap = 12.0;
      final readableWidth =
          minWidth *
          math.max(1, MediaQuery.textScalerOf(context).scale(1) / 1.25);
      final columns = ((box.maxWidth + gap) / (readableWidth + gap))
          .floor()
          .clamp(1, maxColumns);
      final width = (box.maxWidth - (columns - 1) * gap) / columns;
      return Wrap(
        spacing: gap,
        runSpacing: gap,
        children: [
          for (final child in children) SizedBox(width: width, child: child),
        ],
      );
    },
  );
}
