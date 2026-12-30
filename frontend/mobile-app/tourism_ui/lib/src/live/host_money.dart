part of 'host_business.dart';

int _moneyValue(Json data, String key) => int.tryParse('${data[key]}') ?? 0;

enum _MoneyPeriod {
  today('Hôm nay'),
  week('Tuần này'),
  month('Tháng này'),
  custom('Khoảng ngày');

  const _MoneyPeriod(this.label);
  final String label;
}

class HostMoneyPage extends StatefulWidget {
  const HostMoneyPage({super.key, required this.api, this.onOrders});
  final TourismApi api;
  final VoidCallback? onOrders;

  @override
  State<HostMoneyPage> createState() => _HostMoneyPageState();
}

class _HostMoneyPageState extends State<HostMoneyPage>
    with RefreshOnChanges<HostMoneyPage> {
  late Future<Json> report, outbound, receivables;
  _MoneyPeriod period = _MoneyPeriod.week;
  DateTimeRange? custom;

  DateTimeRange get dates {
    final today = _localToday();
    final start = switch (period) {
      _MoneyPeriod.today => today,
      _MoneyPeriod.week => today.subtract(Duration(days: today.weekday - 1)),
      _MoneyPeriod.month => DateTime.utc(today.year, today.month),
      _MoneyPeriod.custom => custom!.start,
    };
    return DateTimeRange(start: start, end: custom?.end ?? today);
  }

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings', 'householdWorkspace'}, refresh);
  }

  void loadReport() {
    report = widget.api.request(
      'GET',
      '$_workspace/report',
      query: {
        ..._boundaries(dates.start, dates.end.add(const Duration(days: 1))),
        'mode': 'COMBINED',
      },
    );
  }

  void loadBalances() {
    outbound = widget.api.request('GET', hostOutboundPath);
    receivables = widget.api.request(
      'GET',
      '$_workspace/receivables',
      query: {'pageSize': 1},
    );
  }

  void load() {
    loadReport();
    loadBalances();
  }

  Future<void> refresh() async {
    if (!mounted) return;
    setState(load);
    try {
      await Future.wait([report, outbound, receivables]);
    } catch (_) {
      // Each section shows its own retry.
    }
  }

  Future<void> choosePeriod(_MoneyPeriod next) async {
    final selection = next == _MoneyPeriod.custom
        ? await showDateRangePicker(
            context: context,
            firstDate: DateTime(2000),
            lastDate: _localToday(),
            initialDateRange: dates,
            helpText: 'Chọn khoảng ngày xem tiền',
          )
        : null;
    if (!mounted || (next == _MoneyPeriod.custom && selection == null)) return;
    if (selection != null && selection.duration.inDays >= 93) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Chọn tối đa 93 ngày.')));
      return;
    }
    setState(() {
      period = next;
      custom = selection;
      loadReport();
    });
  }

  Widget section(
    Future<Json> future,
    Widget Function(Json) render,
    VoidCallback retry, {
    bool optional = false,
  }) => FutureBuilder<Json>(
    future: future,
    builder: (context, snapshot) {
      if (snapshot.hasData) return render(snapshot.data!);
      if (snapshot.hasError) {
        if (optional &&
            snapshot.error is ApiFailure &&
            (snapshot.error as ApiFailure).code == 'NOT_FOUND')
          return const SizedBox.shrink();
        return ErrorPanel(snapshot.error!, retry: () => setState(retry));
      }
      return const LinearProgressIndicator();
    },
  );

  Widget received(Json data) {
    final direct = object(data['direct']);
    final platform = object(data['platform']);
    final received = _moneyValue(direct, 'receivedVnd');
    final transferred = _moneyValue(platform, 'payoutReceivedVnd');
    final refunded = _moneyValue(direct, 'refundedVnd');
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: hostGreen,
        borderRadius: BorderRadius.circular(20),
      ),
      child: DefaultTextStyle(
        style: const TextStyle(color: Colors.white, fontSize: 15, height: 1.45),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Tổng tiền đã nhận'),
            Text(
              money(received + transferred),
              style: hostFigure.copyWith(color: Colors.white),
            ),
            const Divider(color: Colors.white38, height: 24),
            Text('Khách trả trực tiếp  ${money(received)}'),
            Text(
              'Nếp đã chuyển${platform['source'] == 'DEMO' ? ' · Mô phỏng' : ''}  ${money(transferred)}',
            ),
            if (refunded > 0) Text('Hộ đã trả lại khách  ${money(refunded)}'),
          ],
        ),
      ),
    );
  }

  Widget pending(Json data) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Tiền chờ nhận từ Nếp', style: hostHeading),
          const SizedBox(height: 8),
          Text(money(_moneyValue(data, 'payoutDueVnd')), style: hostFigure),
          Text(
            data['source'] == 'DEMO' ? 'Có thể nhận · Mô phỏng' : 'Có thể nhận',
            style: hostNote,
          ),
          if (data['nextPayoutReviewAt'] case final String next)
            Text(
              'Kỳ tổng hợp dự kiến ${hostDate(next, full: true)}',
              style: hostNote,
            ),
          const SizedBox(height: 8),
          for (final (label, key) in const [
            ('Chờ hoàn thành đơn', 'pendingServiceVnd'),
            ('Đang kiểm tra', 'pendingSettlementVnd'),
            ('Đang chuyển tiền', 'payoutReservedVnd'),
            ('Đang tranh chấp', 'disputedVnd'),
          ])
            if (_moneyValue(data, key) > 0)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text('$label  ${money(_moneyValue(data, key))}'),
              ),
          TextButton.icon(
            onPressed: () => _open(
              context,
              HostOutboundPage(
                api: widget.api,
                openBooking: (id) =>
                    BookingDetailPage(api: widget.api, id: id, host: true),
              ),
            ),
            icon: const Icon(Icons.arrow_forward),
            label: const Text('Chi tiết nhận tiền'),
          ),
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: refresh,
    child: ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            for (final value in _MoneyPeriod.values.take(3))
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  child: TextButton(
                    onPressed: () => choosePeriod(value),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(horizontal: 3),
                      backgroundColor: value == period
                          ? Theme.of(context).colorScheme.primary
                          : Theme.of(context).colorScheme.surface,
                      foregroundColor: value == period
                          ? Theme.of(context).colorScheme.onPrimary
                          : Theme.of(context).colorScheme.onSurface,
                    ),
                    child: Semantics(
                      selected: value == period,
                      child: Text(value.label, textAlign: TextAlign.center),
                    ),
                  ),
                ),
              ),
          ],
        ),
        TextButton.icon(
          onPressed: () => choosePeriod(_MoneyPeriod.custom),
          icon: const Icon(Icons.calendar_today_outlined, size: 17, semanticLabel: 'Chọn khoảng ngày'),
          label: Text(
            DateUtils.isSameDay(dates.start, dates.end)
                ? calendarDay(dates.start).split('-').reversed.join('/')
                : '${calendarDay(dates.start).split('-').reversed.join('/')} – ${calendarDay(dates.end).split('-').reversed.join('/')}',
            style: hostNote,
            textAlign: TextAlign.center,
          ),
        ),
        const SizedBox(height: 4),
        section(report, received, loadReport),
        const SizedBox(height: 12),
        section(outbound, pending, loadBalances, optional: true),
        section(receivables, (data) {
          final total = _moneyValue(data, 'total');
          if (total == 0) return const SizedBox.shrink();
          return Card(
            margin: const EdgeInsets.only(top: 10),
            child: ListTile(
              leading: const Icon(Icons.pending_actions, color: hostAmber),
              title: const Text('Khách chưa trả đủ'),
              subtitle: Text(
                '$total đơn · ${money(_moneyValue(data, 'balanceDueVnd'))}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () =>
                  _open(context, _HostReceivablesPage(api: widget.api)),
            ),
          );
        }, loadBalances),
        const SizedBox(height: 8),
        Card(
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: const Text('Lịch sử giao dịch'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(context, BookingLedgerPage(api: widget.api)),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.account_balance_outlined),
                title: const Text('Tài khoản nhận tiền'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  HostCooperationPage(api: widget.api, accountOnly: true),
                ),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.bar_chart),
                title: const Text('Báo cáo doanh thu'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _open(
                  context,
                  HostBusinessPage(api: widget.api, initialDates: dates),
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _HostReceivablesPage extends StatefulWidget {
  const _HostReceivablesPage({required this.api});
  final TourismApi api;
  @override
  State<_HostReceivablesPage> createState() => _HostReceivablesPageState();
}

class _HostReceivablesPageState extends State<_HostReceivablesPage>
    with RefreshOnChanges<_HostReceivablesPage> {
  int page = 1;
  late Future<Json> data;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'bookings'}, refresh);
  }

  void load() {
    data = widget.api.request(
      'GET',
      '$_workspace/receivables',
      query: {'page': page, 'pageSize': 20},
    );
  }

  Future<void> refresh() async {
    if (!mounted) return;
    setState(load);
    try {
      await data;
    } catch (_) {
      /* ErrorPanel displays the error. */
    }
  }

  Future<void> open(Json row, {bool record = false}) async {
    await _open(
      context,
      BookingDetailPage(
        api: widget.api,
        id: '${row['bookingId']}',
        host: true,
        recordReceiptOnOpen: record,
      ),
    );
    await refresh();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Khách chưa trả đủ')),
    body: FutureBuilder<Json>(
      future: data,
      builder: (context, snapshot) {
        if (snapshot.hasError)
          return ErrorPanel(snapshot.error!, retry: refresh);
        if (!snapshot.hasData)
          return const Center(child: CircularProgressIndicator());
        final result = snapshot.data!;
        final total = _moneyValue(result, 'total');
        return RefreshIndicator(
          onRefresh: refresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                money(_moneyValue(result, 'balanceDueVnd')),
                style: hostFigure,
              ),
              Text('$total đơn còn phải thu'),
              if (total == 0) const SizedBox(height: 12),
              if (total == 0) const Text('Hiện không có đơn còn phải thu.'),
              for (final row in records(result['items']))
                Card(
                  child: Column(
                    children: [
                      ListTile(
                        title: Text('${row['customerName']}'),
                        subtitle: Text(
                          [
                            row['title'] ?? row['bookingCode'],
                            hostDate(row['startsAt']),
                            if (row['status'] == 'COMPLETED')
                              'Đã phục vụ'
                            else
                              'Đã xác nhận',
                          ].join(' · '),
                        ),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => open(row),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                        child: Wrap(
                          spacing: 12,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              'Còn thiếu ${money(_moneyValue(row, 'balanceDueVnd'))}',
                              style: hostStrong,
                            ),
                            TextButton(
                              onPressed: () => open(row, record: true),
                              child: const Text('Ghi khoản đã thu'),
                            ),
                            if (phoneUri(row['phone'] as String?) case final phone?)
                              TextButton(onPressed: () async {
                                if (!await launchUrl(phone) && context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(content: Text('Thiết bị này chưa mở được cuộc gọi.')));
                                }
                              }, child: const Text('Gọi khách')),
                            if (row['canChat'] == true)
                              TextButton(onPressed: () => openChat(context, widget.api, 'BOOKING', '${row['bookingId']}'),
                                child: const Text('Nhắn tin')),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              if (total > 20)
                PageButtons(
                  page: page,
                  pageSize: 20,
                  total: total,
                  onPage: (value) => setState(() {
                    page = value;
                    load();
                  }),
                ),
            ],
          ),
        );
      },
    ),
  );
}
