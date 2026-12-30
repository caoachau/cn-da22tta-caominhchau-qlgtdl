part of 'app.dart';

const _customerGreen = Color(0xFF0C503E);
const _customerMint = Color(0xffe3f4eb);
const _customerCanvas = Color(0xfff7f9fa);
const _customerInk = Color(0xff142134);
const _customerMuted = Color(0xff53677a);
const _customerBorder = Color(0xffe2e9ef);

ThemeData _customerTheme(ThemeData base) {
  const buttonShape = StadiumBorder();
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: _customerBorder),
  );
  return base.copyWith(
    scaffoldBackgroundColor: _customerCanvas,
    chipTheme: base.chipTheme.copyWith(
      backgroundColor: Colors.white,
      selectedColor: _customerGreen,
      showCheckmark: false,
      side: const BorderSide(color: _customerBorder),
      shape: const StadiumBorder(),
      labelStyle: WidgetStateTextStyle.resolveWith(
        (s) => TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
          color: s.contains(WidgetState.selected) ? Colors.white : _customerInk,
        ),
      ),
    ),
    snackBarTheme: const SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: _customerGreen,
    ),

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
      0 => PublicCatalog(
        key: context.findAncestorStateOfType<_LiveShellState>()?.catalogKey,
        api: api,
        onTrips: () => widget.onSelect(2),
      ),
      1 => SavedCatalogPage(api: api, onBrowse: () => widget.onSelect(0)),
      2 => _CustomerTrips(
        key: context.findAncestorStateOfType<_LiveShellState>()?.customerTrips,
        api: api,
        onBrowse: () => widget.onSelect(0),
      ),
      3 when api.signedIn => ChatInboxPage(api: api),
      3 => _CustomerSignInPage(
        api: api,
        title: 'Tin nhắn',
        icon: Icons.forum_outlined,
        message: 'Đăng nhập để trao đổi với hộ dân và xem lại cuộc trò chuyện.',
      ),
      4 when !api.signedIn => Scaffold(
        body: CustomerSignIn(api: api, onBack: () => widget.onSelect(0)),
      ),
      _ => Scaffold(
        body: SafeArea(child: LiveAccount(api: api)),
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
  underway('Đang phục vụ'),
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
  final terminal = const {
    'COMPLETED',
    'CANCELLED',
    'REJECTED',
    'EXPIRED',
    'NO_SHOW',
  }.contains(state);
  final start = DateTime.tryParse(row['firstStartsAt']?.toString() ?? '');
  final end = DateTime.tryParse(row['lastEndsAt']?.toString() ?? '');
  final active =
      start != null && end != null && !now.isBefore(start) && now.isBefore(end);
  return switch (state) {
    _
        when [
              'READY',
              'PROCESSING',
              'NEEDS_RECIPIENT',
            ].contains(object(row['financeStatus'])['refund']) ||
            (object(row['summary'])['refundDueVnd'] as num? ?? 0) > 0 =>
      _CustomerActivity.booking(row, _TripGroup.attention, 1),
    _
        when !terminal &&
            (object(row['paymentOverview'])['dueVnd'] as num? ?? 0) > 0 =>
      _CustomerActivity.booking(row, _TripGroup.attention, 0),
    'CONFIRMED' when row['customerActionRequired'] == true =>
      _CustomerActivity.booking(row, _TripGroup.attention, 1),
    'CANCEL_REQUESTED' ||
    'PENDING' => _CustomerActivity.booking(row, _TripGroup.upcoming, 10),
    'CONFIRMED' when row['orderKind'] == 'PRODUCT' => _CustomerActivity.booking(
      row,
      _TripGroup.upcoming,
      3,
    ),
    'CONFIRMED' when active => _CustomerActivity.booking(
      row,
      _TripGroup.underway,
      2,
    ),
    'CONFIRMED' when start != null && now.isBefore(start) =>
      _CustomerActivity.booking(row, _TripGroup.upcoming, 3),
    'CONFIRMED' => _CustomerActivity.booking(row, _TripGroup.attention, 10),
    'COMPLETED' when row['hasReview'] == false => _CustomerActivity.booking(
      row,
      _TripGroup.history,
      8,
    ),
    _ => _CustomerActivity.booking(row, _TripGroup.history, 10),
  };
}

Future<List<_CustomerActivity>> _loadCustomerActivities(
  TourismApi api, {
  String source = '',
  DateTime? day,
}) async {
  final epoch = api.epoch;
  final start = day == null
      ? null
      : DateTime.utc(
          day.year,
          day.month,
          day.day,
        ).subtract(const Duration(hours: 7));
  final pendingRequests = api
      .request('GET', '/schedule-requests', query: {'page': 1, 'pageSize': 20})
      .then((data) => records(data['items']), onError: (Object _) => <Json>[]);
  final byId = <String, Json>{};
  for (var page = 1; api.epoch == epoch; page++) {
    const limit = 20;
    final data = await api.request(
      'GET',
      '/bookings',
      query: {
        'page': page,
        'pageSize': limit,
        'sort': 'ACTION',
        if (source.isNotEmpty) 'source': source,
        if (start != null) ...{
          'from': start.toIso8601String(),
          'to': start.add(const Duration(days: 1)).toIso8601String(),
        },
      },
    );
    final previous = byId.length;
    for (final row in records(data['items'])) {
      byId['${row['id']}'] = row;
    }
    if (byId.length == previous || page * limit >= (data['total'] as num? ?? 0))
      break;
  }
  final requests = await pendingRequests;
  if (api.epoch != epoch) return [];
  final now = DateTime.now();
  return [
    for (final row in byId.values) _bookingActivity(row, now),
    for (final row in requests)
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
  const _CustomerActivityCard(
    this.entry,
    this.api, {
    this.onVisibility,
    this.hidden = false,
  });
  final _CustomerActivity entry;
  final TourismApi api;
  final VoidCallback? onVisibility;
  final bool hidden;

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
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      semanticContainer: false,
      child: Column(
        children: [
          InkWell(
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
                  Row(
                    children: [
                      if (!entry.request &&
                          entry.data['householdId'] != null) ...[
                        ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: SizedBox.square(
                            dimension: 56,
                            child: PublicCover(
                              api: api,
                              endpoint:
                                  '/public/households/${entry.data['householdId']}/images',
                              height: 56,
                              fallback: const Icon(Icons.cottage_outlined),
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        child: Text(
                          entry.title,
                          style: theme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    [
                      if (entry.title != entry.reference) entry.reference,
                      ?entry.household,
                      if (!entry.request) ?hostOrderSource(entry.data),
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
                  if (!entry.request) ...[
                    TripMilestones(booking: entry.data),
                    BookingPaymentProgress(booking: entry.data),
                  ],
                  if (refundAmount > 0)
                    Text(
                      'Đã hoàn ${money(refundPaid)} / ${money(refundAmount)}',
                    )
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
          if (onVisibility != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 8),
              child: Align(
                alignment: Alignment.centerRight,
                child: TextButton.icon(
                  onPressed: onVisibility,
                  icon: Icon(
                    hidden
                        ? Icons.visibility_outlined
                        : Icons.visibility_off_outlined,
                  ),
                  label: Text(hidden ? 'Hiện lại' : 'Ẩn khỏi lịch sử'),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _CustomerTrips extends StatefulWidget {
  const _CustomerTrips({super.key, required this.api, required this.onBrowse});
  final TourismApi api;
  final VoidCallback onBrowse;
  @override
  State<_CustomerTrips> createState() => _CustomerTripsState();
}

class _CustomerTripsState extends State<_CustomerTrips>
    with RefreshOnChanges<_CustomerTrips> {
  bool pickedGroup = false;
  late Future<List<_CustomerActivity>> future;
  _TripGroup group = _TripGroup.attention;
  String orderSource = '';
  final search = TextEditingController();
  DateTime? day;

  void openGroup(_TripGroup target) => setState(() {
    pickedGroup = true;
    group = target;
    showHidden = false;
    day = null;
    orderSource = '';
    search.clear();
    load();
  });

  void load() {
    future = widget.api.signedIn
        ? _loadCustomerActivities(widget.api, source: orderSource, day: day)
        : Future.value(const []);
    final current = future;
    current.then((rows) {
      if (!mounted || current != future || pickedGroup || rows.isEmpty) return;
      final best = rows.first;
      final suggested = best.request && best.priority == 0
          ? _TripGroup.attention
          : best.group;
      if (group != suggested) setState(() => group = suggested);
    }, onError: (Object _) {});
  }

  @override
  void initState() {
    super.initState();
    load();
    if (widget.api.signedIn) loadHidden();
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

  bool showHidden = false;
  Set<String> hidden = {};
  late final String hiddenKey = 'nep.trips.hidden.${widget.api.user?['id']}';

  Future<void> loadHidden() async {
    final values = (await SharedPreferences.getInstance()).getStringList(
      hiddenKey,
    );
    if (mounted && values != null) setState(() => hidden = values.toSet());
  }

  Future<void> toggleHidden(String id) async {
    final values = {...hidden};
    if (!values.remove(id)) values.add(id);
    await (await SharedPreferences.getInstance()).setStringList(
      hiddenKey,
      values.toList(),
    );
    if (mounted) setState(() => hidden = values);
  }

  Future<void> editFilters() async {
    var source = orderSource;
    var date = day;
    var keyword = search.text;
    final applied = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheet) => StatefulBuilder(
        builder: (sheet, update) => SafeArea(
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              20,
              0,
              20,
              20 + MediaQuery.viewInsetsOf(sheet).bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Lọc chuyến đi',
                  style: Theme.of(sheet).textTheme.titleLarge,
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: source,
                  decoration: const InputDecoration(labelText: 'Nguồn đơn'),
                  items: const [
                    DropdownMenuItem(value: '', child: Text('Tất cả nguồn')),
                    DropdownMenuItem(value: 'ONLINE', child: Text('Qua Nếp')),
                    DropdownMenuItem(
                      value: 'OFFLINE',
                      child: Text('Hộ tự ghi'),
                    ),
                  ],
                  onChanged: (value) => update(() => source = value ?? ''),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.calendar_today_outlined),
                  title: Text(
                    date == null ? 'Mọi ngày phục vụ' : calendarDay(date!),
                  ),
                  trailing: date == null
                      ? null
                      : IconButton(
                          tooltip: 'Bỏ lọc ngày',
                          icon: const Icon(Icons.close),
                          onPressed: () => update(() => date = null),
                        ),
                  onTap: () async {
                    final picked = await showDatePicker(
                      context: sheet,
                      initialDate: date ?? DateTime.now(),
                      firstDate: DateTime(2000),
                      lastDate: DateTime(2100),
                    );
                    if (picked != null && sheet.mounted)
                      update(() => date = picked);
                  },
                ),
                TextFormField(
                  initialValue: search.text,
                  decoration: const InputDecoration(
                    labelText: 'Tên dịch vụ hoặc mã đơn',
                  ),
                  onChanged: (value) => keyword = value,
                ),
                const SizedBox(height: 14),
                FilledButton(
                  onPressed: () => Navigator.pop(sheet, true),
                  child: const Text('Áp dụng'),
                ),
                TextButton(
                  onPressed: () {
                    source = '';
                    date = null;
                    keyword = '';
                    Navigator.pop(sheet, true);
                  },
                  child: const Text('Xóa bộ lọc'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (applied != true || !mounted) return;
    setState(() {
      orderSource = source;
      day = date;
      search.text = keyword;
      load();
    });
  }

  Future<void> receiveOrder() async {
    final epoch = widget.api.epoch;
    final id = await showDialog<String>(
      context: context,
      builder: (_) => _ReceiveOrder(api: widget.api),
    );
    if (id == null || !mounted || widget.api.epoch != epoch) return;
    setState(() {
      day = null;
      orderSource = '';
      group = _TripGroup.upcoming;
      load();
    });
    await Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => BookingDetailPage(api: widget.api, id: id),
      ),
    );
    if (mounted && widget.api.epoch == epoch) setState(load);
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
          if (group != _TripGroup.requests && !showHidden)
            IconButton(
              tooltip: 'Lọc chuyến đi',
              onPressed: editFilters,
              icon: Badge(
                isLabelVisible:
                    orderSource.isNotEmpty ||
                    day != null ||
                    search.text.trim().isNotEmpty,
                child: const Icon(Icons.tune_rounded),
              ),
            ),
          PopupMenuButton<String>(
            tooltip: 'Quản lý chuyến đi',
            onSelected: (value) {
              if (value == 'receive') {
                receiveOrder();
              } else {
                setState(() {
                  showHidden = !showHidden;
                  pickedGroup = true;
                  group = _TripGroup.history;
                  orderSource = '';
                  day = null;
                  search.clear();
                  load();
                });
              }
            },
            itemBuilder: (_) => [
              const PopupMenuItem(
                value: 'receive',
                child: Text('Nhập mã đơn hộ gửi'),
              ),
              PopupMenuItem(
                value: 'hidden',
                child: Text(
                  showHidden ? 'Về lịch sử chuyến đi' : 'Chuyến đi đã ẩn',
                ),
              ),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          if (showHidden)
            const ListTile(
              title: Text('Chuyến đi đã ẩn'),
              subtitle: Text('Chỉ ẩn trên thiết bị này.'),
            )
          else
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
                          onSelected: (_) => setState(() {
                            pickedGroup = true;
                            group = filter;
                          }),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          Expanded(
            child: group == _TripGroup.requests && !showHidden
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
                            if (orderSource.isNotEmpty)
                              Align(
                                alignment: Alignment.centerLeft,
                                child: InputChip(
                                  label: Text(
                                    hostOrderSource({'source': orderSource})!,
                                  ),
                                  onDeleted: () => setState(() {
                                    orderSource = '';
                                    load();
                                  }),
                                ),
                              ),
                            _entries(snapshot.data!),
                          ],
                        ],
                      ),
                    ),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _entries(List<_CustomerActivity> items) {
    final keyword = foldSearchText(search.text.trim());
    final shown = items.where((entry) {
      final archived = !entry.request && hidden.contains('${entry.data['id']}');
      if (showHidden) return archived;
      if (archived || (day != null && entry.request)) return false;
      return (entry.group == group ||
              (group == _TripGroup.attention &&
                  orderSource.isEmpty &&
                  entry.request &&
                  entry.priority == 0)) &&
          foldSearchText(
            '${entry.reference} ${entry.title} ${entry.household ?? ''}',
          ).contains(keyword);
    }).toList();
    return Column(
      children: [
        if (shown.isEmpty)
          EmptyPanel(
            showHidden
                ? 'Chưa có chuyến đi đã ẩn.'
                : 'Chưa có chuyến đi phù hợp.',
            action: showHidden
                ? null
                : TextButton(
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
                _CustomerActivityCard(
                  entry,
                  widget.api,
                  onVisibility:
                      !entry.request && entry.group == _TripGroup.history
                      ? () => toggleHidden('${entry.data['id']}')
                      : null,
                  hidden: showHidden,
                ),
            ],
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
          .clamp(
            1,
            children.length == 1 && box.maxWidth < 550 ? 1 : maxColumns,
          );
      final width = (box.maxWidth - (columns - 1) * gap) / columns;
      return SizedBox(
        width: double.infinity,
        child: Wrap(
          spacing: gap,
          runSpacing: gap,
          children: [
            for (final child in children) SizedBox(width: width, child: child),
          ],
        ),
      );
    },
  );
}

class _ReceiveOrder extends StatefulWidget {
  const _ReceiveOrder({required this.api});
  final TourismApi api;
  @override
  State<_ReceiveOrder> createState() => _ReceiveOrderState();
}

class _ReceiveOrderState extends State<_ReceiveOrder> {
  final code = TextEditingController(), password = TextEditingController();
  bool busy = false;
  String? message;
  @override
  void dispose() {
    code.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (busy) return;
    final value = code.text.trim().toUpperCase();
    if (!RegExp(r'^DC-[0-9]{6,19}-[A-F0-9]{24}$').hasMatch(value) ||
        password.text.isEmpty) {
      setState(
        () => message = 'Dán đầy đủ mã hộ gửi và nhập mật khẩu Nếp của bạn.',
      );
      return;
    }
    setState(() {
      busy = true;
      message = null;
    });
    try {
      final result = await widget.api.request(
        'POST',
        '/bookings/receive-order',
        body: {'code': value, 'password': password.text},
      );
      if (mounted) Navigator.pop(context, result['bookingId'].toString());
    } catch (e) {
      if (!mounted) return;
      password.clear();
      setState(() {
        busy = false;
        message = e is ApiFailure
            ? e.message
            : 'Hãy kiểm tra Chuyến đi trước khi thử lại.';
      });
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !busy,
    child: AlertDialog(
      title: const Text('Nhập mã đơn hộ gửi'),
      scrollable: true,
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Nếu hộ đã đặt giúp bạn ngoài Nếp, hãy nhập mã họ gửi để thêm đơn có sẵn vào Chuyến đi. Mã dùng một lần trong 24 giờ. Chỉ nhập mật khẩu tại Nếp.',
          ),
          const SizedBox(height: 16),
          TextField(
            controller: code,
            enabled: !busy,
            autocorrect: false,
            enableSuggestions: false,
            decoration: const InputDecoration(labelText: 'Mã nhận đơn'),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: password,
            enabled: !busy,
            obscureText: true,
            autocorrect: false,
            enableSuggestions: false,
            decoration: const InputDecoration(labelText: 'Mật khẩu Nếp'),
          ),
          if (message != null)
            Text(
              message!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: busy ? null : () => Navigator.pop(context),
          child: const Text('Để sau'),
        ),
        FilledButton(
          onPressed: busy ? null : submit,
          child: Text(busy ? 'Đang xác minh…' : 'Nhận đơn'),
        ),
      ],
    ),
  );
}
