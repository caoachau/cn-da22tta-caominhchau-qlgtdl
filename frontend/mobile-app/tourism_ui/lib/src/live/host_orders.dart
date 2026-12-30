part of 'bookings.dart';

const _hostPageSize = 10;

extension _HostOrderList on _BookingListPageState {
  Widget _hostList() => Scaffold(
    appBar: widget.embedded
        ? null
        : AppBar(
            title: const Text('Đơn khách'),
            bottom: widget.toolbarBottom,
            actions: [
              IconButton(
                tooltip: 'Tải lại đơn khách',
                icon: const Icon(Icons.refresh),
                onPressed: reloadHost,
              ),
            ],
          ),
    body: RefreshIndicator(
      onRefresh: reloadHost,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: search,
                  textInputAction: TextInputAction.search,
                  maxLength: 100,
                  decoration: InputDecoration(
                    counterText: '',
                    hintText: 'Tìm tên khách, mã đơn…',
                    prefixIcon: IconButton(
                      tooltip: 'Tìm đơn',
                      onPressed: searchOrders,
                      icon: const Icon(Icons.search),
                    ),
                  ),
                  onSubmitted: (_) => searchOrders(),
                ),
              ),
              IconButton(
                tooltip: 'Lọc theo nguồn đơn, ngày và trạng thái',
                icon: Badge(
                  isLabelVisible: orderSource.isNotEmpty || status.isNotEmpty || dates != null,
                  child: const Icon(Icons.tune),
                ),
                onPressed: filters,
              ),
            ],
          ),
          if(orderSource.isNotEmpty)
            Align(alignment:Alignment.centerLeft, child:InputChip(
              label:Text(hostOrderSource({'source':orderSource})!),
              onDeleted:()=>applySource(''),
            )),
          Wrap(spacing: 8, children: [
            for (final (value, label) in const [('', 'Mọi loại đơn'), ('SERVICE', 'Dịch vụ'), ('PRODUCT', 'Sản phẩm')])
              ChoiceChip(
                label: Text(label), selected: orderKind == value,
                onSelected: (_) {
                  orderKind = value;
                  resetHost(filter: group, state: status, q: keyword);
                },
              ),
          ]),
          const SizedBox(height: 10),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final choice in HostGroup.values)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      selected: group == choice,
                      showCheckmark: false,
                      label: Text(choice.title),
                      onSelected: (_) => resetHost(
                        filter: group == choice ? null : choice,
                        q: keyword,
                      ),
                      labelStyle: TextStyle(
                        color: group == choice ? Colors.white : hostInk,
                        fontWeight: group == choice
                            ? FontWeight.w600
                            : FontWeight.w400,
                      ),
                      selectedColor: hostGreen,
                      backgroundColor: hostTint,
                      side: BorderSide.none,
                    ),
                  ),
              ],
            ),
          ),
          if (group == HostGroup.action && widget.onRequests != null)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: widget.onRequests,
                icon: Badge.count(
                  count: widget.api.unreadExchanges,
                  isLabelVisible: widget.api.unreadExchanges > 0,
                  child: Tooltip(
                    message: '${widget.api.unreadExchanges} trao đổi chưa đọc',
                    child: const Icon(Icons.forum_outlined),
                  ),
                ),
                label: const Text('Khách hỏi riêng'),
              ),
            ),
          if (group == null || keyword.isNotEmpty || dates != null || orderSource.isNotEmpty)
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  [
                    if (group == null)
                      status.isEmpty ? 'Tất cả đơn' : hostStage(status),
                    if (keyword.isNotEmpty) '“$keyword”',
                    if (dates != null)
                      '${hostDate(dates!.start, full: true, time: false)} – ${hostDate(dates!.end.subtract(const Duration(days: 1)), full: true, time: false)}',
                  ].join(' · '),
                  style: hostNote,
                ),
                TextButton(onPressed: clearHost, child: const Text('Bỏ lọc')),
              ],
            ),
          const SizedBox(height: 12),
          FutureBuilder<Json>(
            key: ValueKey((group, status, dates, keyword, page)),
            future: future,
            builder: (context, snap) {
              if (snap.hasError) {
                return ErrorPanel(snap.error!, retry: reloadHost);
              }
              if (!snap.hasData) return const LinearProgressIndicator();
              final rows = records(snap.data?['items']);
              final next = snap.data?['hasNext'] == true;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (snap.data?['questionError'] != null)
                    TextButton(
                      onPressed: reloadHost,
                      child: const Text('Tải lại yêu cầu riêng'),
                    ),
                  for (final r in records(snap.data?['questions']))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(
                        Icons.question_answer_outlined,
                        color: hostGreen,
                      ),
                      title: Text(
                        '${requestTitle(r)} · ${requestStatusLabel(r, host: true)}',
                        style: hostStrong,
                      ),
                      subtitle: Text(
                        r['message']?.toString() ?? '',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () async {
                        await Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => CustomerRequestDetail(
                              api: widget.api,
                              id: r['id'].toString(),
                              host: true,
                            ),
                          ),
                        );
                        if (activeHost) await reloadHost();
                      },
                    ),
                  if (rows.isEmpty && records(snap.data?['questions']).isEmpty)
                    EmptyPanel(
                      switch (group) {
                        HostGroup.action => 'Chưa có đơn cần xử lý.',
                        HostGroup.upcoming => 'Chưa có khách sắp đến.',
                        HostGroup.serving => 'Chưa có đơn đang phục vụ.',
                        _ => 'Không tìm thấy đơn phù hợp.',
                      },
                      action: TextButton(
                        onPressed: clearHost,
                        child: const Text('Xem tất cả đơn'),
                      ),
                    ),
                  for (final b in rows)
                    _HostOrderSummary(
                      key: ValueKey(b['id']),
                      booking: b,
                      preview: preview(b),
                      onTap: () => openHost(b),
                      onRetry: () => retryHost(b),
                    ),
                  if (page > 1 || next)
                    Row(
                      children: [
                        IconButton(
                          tooltip: 'Trang trước',
                          onPressed: page > 1 ? () => moveHost(-1) : null,
                          icon: const Icon(Icons.chevron_left),
                        ),
                        Expanded(
                          child: Text(
                            'Trang $page',
                            textAlign: TextAlign.center,
                          ),
                        ),
                        IconButton(
                          tooltip: 'Trang sau',
                          onPressed: next ? () => moveHost(1) : null,
                          icon: const Icon(Icons.chevron_right),
                        ),
                      ],
                    ),
                ],
              );
            },
          ),
        ],
      ),
    ),
  );
  void applySource(String value) {
    orderSource=value;
    resetHost(filter:group,state:status,q:search.text.trim());
  }
  Future<void> filters() async {
    final selection = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Lọc đơn khách', style: hostHeading),
              const SizedBox(height:12),
              const Text('Nguồn đơn', style:hostStrong),
              Wrap(spacing:8,alignment:WrapAlignment.center,children:[
                for(final source in ['','ONLINE','OFFLINE'])
                  ChoiceChip(label:Text(hostOrderSource({'source':source})??'Tất cả'),
                    selected:source==orderSource,showCheckmark:false,
                    onSelected:(_)=>Navigator.pop(context,'SOURCE:$source')),
              ]),
              ListTile(
                leading: const Icon(Icons.date_range),
                title: const Text('Chọn ngày sử dụng'),
                onTap: () => Navigator.pop(context, 'DATE'),
              ),
              if (dates != null)
                ListTile(
                  leading: const Icon(Icons.close),
                  title: const Text('Bỏ lọc ngày'),
                  onTap: () => Navigator.pop(context, 'REMOVE'),
                ),
              for (final state in ['', ...bookingStates.keys])
                ListTile(
                  title: Text(
                    state.isEmpty ? 'Tất cả trạng thái' : hostStage(state),
                  ),
                  selected: status == state && group == null,
                  onTap: () => Navigator.pop(context, state),
                ),
            ],
          ),
        ),
      ),
    );
    if (!activeHost || selection == null) return;
    if(selection.startsWith('SOURCE:')){
      applySource(selection.substring(7));
      return;
    }
    if (selection == 'DATE') {
      await chooseDates();
      return;
    }
    if (selection == 'REMOVE') {
      removeDates();
      return;
    }
    resetHost(state: selection, q: search.text.trim());
  }
}

class _HostOrderSummary extends StatelessWidget {
  const _HostOrderSummary({
    super.key,
    required this.booking,
    required this.preview,
    required this.onTap,
    required this.onRetry,
  });
  final Json booking;
  final Future<Json> preview;
  final VoidCallback onTap, onRetry;
  @override
  Widget build(BuildContext context) {
    final b = booking;
    final pending = hostState(b) == 'PENDING';
    final deadline =
        object(b['paymentOverview'])['expiresAt'] ??
        (pending ? b['holdExpiresAt'] : null);
    return Card(
      color: Colors.white,
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      hostGuest(b),
                      style: hostStrong.copyWith(fontSize: 17),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Flexible(child: HostStatus(b, compact: true)),
                  const Icon(Icons.chevron_right, size: 20, color: hostGreen),
                ],
              ),
              const SizedBox(height: 8),

              if (deadline != null)
                Text(
                  "${hostWaitingPayment(b) ? 'Hạn thanh toán' : 'Trả lời trước'} ${hostDate(deadline, full: true)}",
                  style: hostNote.copyWith(
                    color: hostAmber,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              if (b['orderKind'] == 'PRODUCT') ...[
                _OrderMeta(
                  Icons.shopping_bag_outlined,
                  "${b['firstItemTitle'] ?? 'Sản phẩm'} × ${productQuantity(object(b['productPreview'])['quantityMinor'])} ${productUnitLabels[object(b['productPreview'])['unit']] ?? ''}",
                ),
                const SizedBox(height: 6),
                Text("${money(b['totalVnd'] as int)} · ${(object(b['paymentOverview'])['appliedVnd'] as num? ?? object(b['summary'])['receivedVnd'] as num? ?? 0) >= (b['totalVnd'] as num) ? 'Đã thanh toán đủ' : 'Còn phải thu'}"),
                Text(bookingReference(b),style:hostNote),
              ]
              else FutureBuilder<Json>(
                future: preview,
                builder: (context, s) {
                  if (s.hasError) {
                    return TextButton.icon(
                      onPressed: onRetry,
                      icon: const Icon(Icons.refresh),
                      label: const Text('Tải lại dịch vụ'),
                    );
                  }
                  if (!s.hasData) {
                    return _OrderMeta(
                      Icons.calendar_today_outlined,
                      hostShortTime(b['firstStartsAt']),
                    );
                  }
                  final items = records(s.data!['items']);
                  final lastEnd =
                      items
                          .map(
                            (item) =>
                                DateTime.tryParse("${item['endsAt']}")?.toUtc(),
                          )
                          .whereType<DateTime>()
                          .toList()
                        ..sort();
                  final first = DateTime.tryParse("${b['firstStartsAt']}");
                  final overnight =
                      first != null &&
                      lastEnd.isNotEmpty &&
                      vietnamDay(first) != vietnamDay(lastEnd.last);
                  final titles = items
                      .map((item) => object(item['snapshot'])['title'])
                      .whereType<String>()
                      .where((text) => text.trim().isNotEmpty)
                      .toSet();
                  final title = [
                    ...titles.take(1),
                    if (items.length > 1) '+${items.length - 1} mục',
                  ].join(' · ');
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              title,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            money((b['totalVnd'] as num).toInt()),
                            style: hostStrong.copyWith(color: hostGreen),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 16,
                        runSpacing: 8,
                        children: [
                          _OrderMeta(
                            Icons.calendar_today_outlined,
                            hostShortTime(b['firstStartsAt']) +
                                (overnight
                                    ? ' → ' + hostShortTime(lastEnd.last)
                                    : ''),
                          ),
                          if (hostGuestCount(items) case final count?)
                            _OrderMeta(Icons.people_outline, count),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 8,
                        runSpacing: 4,
                        children: [
                          hostOrderLabels(b, items),
                          Text(bookingReference(b), style: hostNote),
                        ],
                      ),
                    ],
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OrderMeta extends StatelessWidget {
  const _OrderMeta(this.icon, this.text);
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(icon, size: 16, color: hostGreen),
      const SizedBox(width: 6),
      Flexible(
        child: Text(text, style: hostNote.copyWith(color: hostInk)),
      ),
    ],
  );
}

class _HostBookingHeading extends StatelessWidget {
  const _HostBookingHeading({
    required this.booking,
    required this.items,
    this.call,
    this.chat,
  });
  final Json booking;
  final List<Json> items;
  final VoidCallback? call, chat;

  @override
  Widget build(BuildContext context) {
    final date =
        object(booking['paymentOverview'])['expiresAt'] ??
        booking['holdExpiresAt'];
    return Card(
      color: hostTint,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            HostStatus(booking, compact: true),
            const SizedBox(height: 8),
            Text(hostGuest(booking), style: hostHeading),
            hostOrderLabels(booking, items),
            const SizedBox(height: 8),
            Wrap(
              spacing: 16,
              runSpacing: 8,
              children: [
                _OrderMeta(
                  Icons.calendar_today_outlined,
                  hostShortTime(booking['firstStartsAt']),
                ),
                if (hostGuestCount(items) case final count?)
                  _OrderMeta(Icons.people_outline, count),
              ],
            ),
            const SizedBox(height: 6),
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              spacing: 12,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text('Mã đơn ${bookingReference(booking)}', style: hostNote),
                if (booking['totalVnd'] case final num total)
                  Text(
                    money(total.toInt()),
                    style: hostStrong.copyWith(fontSize: 19, color: hostGreen),
                  ),
              ],
            ),
            if (booking['status'] == 'PENDING' && date != null)
              Text(
                "${hostWaitingPayment(booking)
                    ? 'Hạn thanh toán'
                    : booking['pendingCancellation'] != null
                    ? 'Giữ chỗ đến'
                    : 'Trả lời trước'} ${hostDate(date, full: true)}",
                style: hostNote.copyWith(color: hostAmber),
              ),
            if (call != null || chat != null) ...[
              const Divider(height: 20, color: hostBorder),
              LayoutBuilder(
                builder: (context, constraints) {
                  final links = [
                    if (call != null)
                      _contact(call!, Icons.call_outlined, 'Gọi khách'),
                    if (chat != null)
                      _contact(chat!, Icons.chat_bubble_outline, 'Nhắn tin'),
                  ];
                  if (links.length == 2 &&
                      constraints.maxWidth >= 270 &&
                      MediaQuery.textScalerOf(context).scale(16) <= 19) {
                    return Row(
                      children: [
                        Expanded(child: links.first),
                        const SizedBox(width: 8),
                        Expanded(child: links.last),
                      ],
                    );
                  }
                  return Wrap(spacing: 8, runSpacing: 8, children: links);
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _contact(VoidCallback onTap, IconData icon, String label) =>
      TextButton.icon(
        onPressed: onTap,
        icon: Icon(icon, size: 17),
        label: Text(label),
        style: TextButton.styleFrom(
          backgroundColor: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      );
}

class _HostBookedService extends StatelessWidget {
  const _HostBookedService(this.item);
  final Json item;
  @override
  Widget build(BuildContext context) {
    final snapshot = object(item['snapshot']);
    return Card(
      color: Colors.white,
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(titleOf(snapshot), style: hostStrong),
            if (hostScheduleLabel(snapshot['slotVisibility'])
                case final String label)
              Text(
                label,
                style: hostNote.copyWith(
                  color: hostScheduleTone(snapshot['slotVisibility']),
                ),
              ),
            Text(bookingWindow(item), style: hostNote),
            Wrap(
              spacing: 10,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (item['participants'] != null)
                  Text("${item['participants']} khách", style: hostNote),
                Text(
                  money((item['totalVnd'] as num).toInt()),
                  style: hostStrong,
                ),
              ],
            ),
            _OrderLines(item, host: true),
            if (at(snapshot, 'meal.mode') == 'HOST_CHOICE')
              if (at(snapshot, 'offer.terms.scopeDescription')
                  case final String scope)
                Text(scope),
          ],
        ),
      ),
    );
  }
}

class _HostOrderExtras extends StatelessWidget {
  const _HostOrderExtras({
    required this.title,
    required this.icon,
    required this.children,
  });
  final String title;
  final IconData icon;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 8),
    child: Card(
      clipBehavior: Clip.antiAlias,
      child: ExpansionTile(
        shape: const Border(),
        collapsedShape: const Border(),
        leading: Icon(icon, color: hostGreen, size: 21),
        title: Text(title, style: hostStrong.copyWith(fontSize: 15)),
        childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 10),
        expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    ),
  );
}

class _HostOrderPayment extends StatelessWidget {
  const _HostOrderPayment({
    required this.booking,
    required this.summary,
    required this.payment,
  });
  final Json booking, summary, payment;
  @override
  Widget build(BuildContext context) {
    final online = payment.isNotEmpty;
    final total = booking['totalVnd'];
    final paid = online ? payment['appliedVnd'] : summary['receivedVnd'];
    final due = online ? payment['outstandingVnd'] : summary['balanceDueVnd'];
    final active =
        const {
          'PENDING',
          'CONFIRMED',
          'COMPLETED',
        }.contains(booking['status']) &&
        booking['pendingCancellation'] == null;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if(active && due is num && due>0)...[
              const Text('Còn phải thu',style:hostNote),
              Text(money(due.toInt()),style:hostFigure.copyWith(color:hostGreen)),
            ],
            if(total is num) Text('Tổng giá trị đơn · ${money(total.toInt())}',style:hostStrong),
            const SizedBox(height:6),
            if(paid is num)
              Text("${online?'Khách đã thanh toán qua Nếp.':'Hộ ghi nhận đã thu'} · ${money(paid.toInt())}"),
            if (!online) ...[
              if ((booking['source']=='OFFLINE' || booking['paymentMethod']=='AT_HOUSEHOLD') && active && paid is num && due is num)
                Text(paid==0?'Chưa thanh toán':due>0?'Thanh toán một phần':'Đã thanh toán đủ',style:hostNote),
              if ((summary['refundedVnd'] as num? ?? 0) > 0) ...[
                Text('Đã hoàn khách · ${money(summary['refundedVnd'] as int)}'),
                if (summary['netReceivedVnd'] case final int net)
                  Text('Hộ thực giữ · ${money(net)}', style: hostStrong),
              ],
              if ((summary['refundDueVnd'] as num? ?? 0) > 0)
                Text(
                  'Còn phải hoàn · ${money(summary['refundDueVnd'] as int)}',
                  style: hostNote.copyWith(color: hostAmber),
                ),
            ] else if (paid is num && paid > 0)
              const Text(
                'Xem Sổ tiền để biết số tiền đã chuyển về hộ.',
                style: hostNote,
              ),
            if (online && payment['needsReview'] == true)
              const Text('Có khoản đang chờ đối soát.', style: hostNote),
            if (online && active && paid is num && paid > 0 && due == 0)
              const Text(
                'Đã thanh toán đủ',
                style: TextStyle(color: hostGreen, fontWeight: FontWeight.w600),
              ),
          ],
        ),
      ),
    );
  }
}
