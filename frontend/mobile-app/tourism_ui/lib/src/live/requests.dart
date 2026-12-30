import 'dart:async';

import 'package:url_launcher/url_launcher.dart';

import '../data.dart' show money;

import 'package:flutter/material.dart';

import 'api.dart';
import 'realtime.dart';
import 'common.dart';
import 'calendar.dart' show calendarDay, calendarTime;
import 'bookings.dart';
import 'proposals.dart';
import 'recovery.dart';

String requestLabel(dynamic value) =>
    const {
      'SERVICE_INQUIRY': 'Hỏi dịch vụ',
      'PRIVATE_SCHEDULE': 'Hỏi lịch riêng',
      'BOOKING_CHANGE': 'Đề nghị đổi lịch',
      'BOOKING_CANCEL': 'Yêu cầu hủy',
      'OPEN': 'Chờ xử lý',
      'PROPOSED': 'Có phương án cần trả lời',
      'ANSWERED': 'Hộ đã trả lời',
      'DECLINED': 'Hộ từ chối',
      'WITHDRAWN': 'Đã rút',
      'ACCEPTED': 'Đã chấp nhận',
      'EXPIRED': 'Hết hạn',
      'CLOSED': 'Đã đóng',
      'IN_REVIEW': 'Đang xem xét',
      'RESOLVED': 'Đã xử lý',
      'REJECTED': 'Không chấp nhận',
    }[value] ??
    value?.toString() ??
    '';

String requestStatusLabel(Json request, {bool host = false}) =>
    switch (request['waitingOn']) {
      'CUSTOMER' => host ? 'Chờ khách phản hồi' : 'Bạn cần phản hồi',
      'HOUSEHOLD' => host ? 'Bạn cần phản hồi' : 'Chờ hộ dân phản hồi',
      _ => requestLabel(request['status']),
    };

String requestTitle(Json request) =>
    object(request['preferences'])['scope'] == 'IN_SERVICE_SUPPLEMENT'
    ? 'Bổ sung dịch vụ trong chuyến đi'
    : requestLabel(request['kind']);

Future<void> sendCustomerQuestion(
  BuildContext context,
  TourismApi api, {
  required String householdId,
  String? serviceId,
  int? participants,
}) async {
  final key = bookingKey();
  final result = await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      settings: const CustomerFocusRoute(),
      builder: (_) => DataForm(
        api: api,
        title: serviceId == null ? 'Hỏi lịch riêng' : 'Gửi yêu cầu riêng',
        description: 'Bạn có thể hỏi giờ khác, đổi nơi phục vụ hoặc trao đổi về món ăn. Hộ sẽ trả lời trước khi hai bên chốt lịch. Gửi yêu cầu chưa giữ chỗ.',
        action: 'Gửi yêu cầu',
        initial: {
          if (participants != null)
            'preferences': {'participants': participants},
          'contact': {
            'name': api.user?['displayName'],
            'phone': api.user?['phone'],
          },
        },
        fields: const [
          FieldSpec(
            'message',
            'Câu hỏi / hoạt động mong muốn',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 4000,
          ),
          FieldSpec(
            'contact.name',
            'Tên liên hệ',
            required: true,
            maxLength: 150,
          ),
          FieldSpec(
            'contact.phone',
            'Điện thoại liên hệ',
            kind: InputKind.phone,
            required: true,
            maxLength: 32,
          ),
          FieldSpec(
            'preferences.preferredFrom',
            'Từ ngày mong muốn',
            kind: InputKind.date,
            pickerOnly: true,
          ),
          FieldSpec(
            'preferences.preferredTo',
            'Đến ngày mong muốn',
            kind: InputKind.date,
            pickerOnly: true,
          ),
          FieldSpec(
            'preferences.participants',
            'Số người dự kiến',
            kind: InputKind.integer,
            min: 1,
            max: 1000,
          ),
          FieldSpec(
            'preferences.notes',
            'Điều cần hỗ trợ (tùy chọn)',
            kind: InputKind.paragraph,
            maxLength: 2000,
          ),
        ],
        validatePayload: (input) {
          final dates = object(input['preferences']);
          final from = dates['preferredFrom'] as String?,
              to = dates['preferredTo'] as String?;
          return from != null && to != null && from.compareTo(to) > 0
              ? 'Ngày kết thúc phải từ ngày bắt đầu trở đi.'
              : null;
        },
        save: (input) => api.request(
          'POST',
          '/schedule-requests',
          body: {
            ...input,
            'householdId': householdId,
            'kind': serviceId == null ? 'PRIVATE_SCHEDULE' : 'SERVICE_INQUIRY',
            'serviceId': ?serviceId,
            'idempotencyKey': key,
          },
        ),
      ),
    ),
  );
  if (result != null && context.mounted) {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => CustomerRequestDetail(
          api: api,
          id: '${object(result['request'])['id']}',
        ),
      ),
    );
  }
}

Future<void> sendCustomerComplaint(
  BuildContext context,
  TourismApi api, {
  required String householdId,
  String? bookingId,
  String? subject,
  bool lockSubject = false,
}) async {
  final key = bookingKey();
  final text = subject?.trim() ?? '';
  final fixedSubject = text.length > 200
      ? '${text.substring(0, 197).trimRight()}…'
      : text;
  final result = await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      settings: const CustomerFocusRoute(),
      builder: (_) => DataForm(
        api: api,
        title: 'Gửi phản ánh',
        action: 'Gửi quản trị viên',
        description: 'Nội dung gửi tới quản trị viên. Gửi phản ánh không tự động hủy đơn hoặc hoàn tiền. Có thể gửi trước khi hoàn thành chuyến đi.',
        initial: {'subject': fixedSubject},
        fields: [
          FieldSpec(
            'subject',
            'Vấn đề cần hỗ trợ',
            required: true,
            maxLength: 200,
            readOnly: lockSubject,
            hint: lockSubject ? 'Gắn với nội dung bạn đang xem.' : null,
          ),
          const FieldSpec(
            'description',
            'Nội dung và cách bạn muốn được hỗ trợ',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 4000,
          ),
        ],
        save: (input) => api.request(
          'POST',
          '/complaints',
          body: {
            ...input,
            if (lockSubject) 'subject': fixedSubject,
            'householdId': householdId,
            'bookingId': ?bookingId,
            'idempotencyKey': key,
          },
        ),
      ),
    ),
  );
  if (result != null && context.mounted) {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => CustomerRequestDetail(
          api: api,
          id: '${object(result['complaint'])['id']}',
          complaint: true,
        ),
      ),
    );
  }
}

class CustomerRequestsPage extends StatefulWidget {
  const CustomerRequestsPage({
    super.key,
    required this.api,
    this.host = false,
    this.initialNeedsReply = false,
    this.initialComplaints = false,
    this.toolbarBottom,
    this.embedded = false,
  });
  final TourismApi api;
  final bool host, embedded;
  final bool initialNeedsReply, initialComplaints;
  final PreferredSizeWidget? toolbarBottom;
  @override
  State<CustomerRequestsPage> createState() => _CustomerRequestsPageState();
}

class _CustomerRequestsPageState extends State<CustomerRequestsPage>
    with RefreshOnChanges<CustomerRequestsPage> {
  late final int epoch = widget.api.epoch;
  int page = 1;
  late bool complaints = widget.initialComplaints;
  late bool needsReply = widget.initialNeedsReply;
  final search = TextEditingController();
  String keyword = '', status = '';
  DateTimeRange? dates;
  late Future<Json> future;
  Timer? refreshTimer;
  bool loading = false;
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'exchanges'}, () async {
      setState(load);
      await future;
    }, ready: () => !loading);
    refreshTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted &&
          !loading &&
          widget.api.signedIn &&
          (!widget.host || widget.api.isHousehold) &&
          widget.api.epoch == epoch &&
          (ModalRoute.of(context)?.isCurrent ?? true)) {
        setState(load);
      }
    });
  }

  @override
  void dispose() {
    search.dispose();
    refreshTimer?.cancel();
    super.dispose();
  }

  void load() {
    loading = true;
    future = widget.api.request(
      'GET',
      complaints
          ? '/complaints'
          : widget.host
          ? '/households/me/schedule-requests'
          : '/schedule-requests',
      query: {
        'page': page,
        'pageSize': 20,
        if (widget.host && needsReply) 'needsReply': 'true',
        if (widget.embedded && widget.host) 'excludeCancellation': 'true',
        if (widget.host && keyword.isNotEmpty) 'q': keyword,
        if (widget.host && status.isNotEmpty && !needsReply) 'status': status,
        if (widget.host)
          if (dates case final range?) ...{
            'from': calendarDay(range.start),
            'to': calendarDay(range.end),
          },
      },
    );
    final current = future;
    current.then<void>(
      (_) {
        if (identical(current, future)) loading = false;
      },
      onError: (Object _, StackTrace _) {
        if (identical(current, future)) loading = false;
      },
    );
  }

  void applyFilters() => setState(() {
    keyword = search.text.trim();
    page = 1;
    load();
  });

  Future<void> chooseDates() async {
    final value = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099),
      initialDateRange: dates,
      helpText: 'Chọn ngày khách gửi yêu cầu',
    );
    if (value == null || !mounted) return;
    if (value.end.difference(value.start).inDays >= 93) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Chọn tối đa 93 ngày.')));
      return;
    }
    dates = value;
    applyFilters();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn ||
          widget.api.epoch != epoch ||
          (widget.host && !widget.api.isHousehold)) {
        return const Scaffold(
          body: Center(
            child: Text('Phiên đã thay đổi. Vui lòng mở lại Yêu cầu.'),
          ),
        );
      }
      return Scaffold(
        appBar: widget.embedded
            ? null
            : AppBar(
                title: Text(
                  widget.host
                      ? (widget.initialNeedsReply
                            ? 'Trao đổi cần trả lời'
                            : 'Yêu cầu của khách')
                      : 'Yêu cầu',
                ),
                bottom: widget.toolbarBottom,
                actions: [
                  if (!widget.host)
                    IconButton(
                      tooltip: 'Kiểm tra thao tác chưa rõ kết quả',
                      onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) =>
                              OperationRecoveryPage(api: widget.api),
                        ),
                      ),
                      icon: const Icon(Icons.restore),
                    ),
                  if (widget.host)
                    TextButton(
                      onPressed: () => setState(load),
                      child: const Text('Tải lại'),
                    )
                  else
                    IconButton(
                      tooltip: 'Tải lại',
                      onPressed: () => setState(load),
                      icon: const Icon(Icons.refresh),
                    ),
                ],
              ),
        body: Center(
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: widget.host ? double.infinity : 760,
            ),
            child: Column(
              children: [
                if (widget.embedded)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: SwitchListTile(
                                contentPadding: EdgeInsets.zero,
                                title: const Text('Chỉ hiện yêu cầu đang chờ'),
                                value: needsReply,
                                onChanged: (value) {
                                  needsReply = value;
                                  applyFilters();
                                },
                              ),
                            ),
                            IconButton(
                              tooltip: 'Tải lại yêu cầu',
                              onPressed: () => setState(load),
                              icon: const Icon(Icons.refresh),
                            ),
                          ],
                        ),
                        TextField(
                          controller: search,
                          textInputAction: TextInputAction.search,
                          onSubmitted: (_) => applyFilters(),
                          maxLength: 100,
                          decoration: InputDecoration(
                            labelText: 'Tên khách hoặc nội dung',
                            counterText: '',
                            suffixIcon: IconButton(
                              onPressed: applyFilters,
                              tooltip: 'Tìm yêu cầu',
                              icon: const Icon(Icons.search),
                            ),
                          ),
                        ),
                        ExpansionTile(
                          tilePadding: EdgeInsets.zero,
                          title: const Text('Ngày gửi và trạng thái'),
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: TextButton.icon(
                                    onPressed: chooseDates,
                                    icon: const Icon(Icons.date_range_outlined),
                                    label: Text(
                                      dates == null
                                          ? 'Chọn ngày gửi'
                                          : '${calendarDay(dates!.start)} đến ${calendarDay(dates!.end)}',
                                    ),
                                  ),
                                ),
                                if (dates != null)
                                  IconButton(
                                    tooltip: 'Bỏ lọc ngày',
                                    onPressed: () {
                                      dates = null;
                                      applyFilters();
                                    },
                                    icon: const Icon(Icons.close),
                                  ),
                              ],
                            ),
                            if (!needsReply)
                              DropdownButtonFormField<String>(
                                initialValue: status,
                                isExpanded: true,
                                items: const [
                                  DropdownMenuItem(
                                    value: '',
                                    child: Text('Tất cả trạng thái'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'OPEN',
                                    child: Text('Đang chờ xử lý'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'PROPOSED',
                                    child: Text('Đã báo giá'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'ANSWERED',
                                    child: Text('Đã trả lời'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'ACCEPTED',
                                    child: Text('Đã chấp nhận'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'DECLINED',
                                    child: Text('Đã từ chối'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'EXPIRED',
                                    child: Text('Đã hết hạn'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'WITHDRAWN',
                                    child: Text('Khách đã rút'),
                                  ),
                                  DropdownMenuItem(
                                    value: 'CLOSED',
                                    child: Text('Đã đóng'),
                                  ),
                                ],
                                onChanged: (value) {
                                  status = value ?? '';
                                  applyFilters();
                                },
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                if (widget.host &&
                    !widget.embedded &&
                    widget.toolbarBottom == null &&
                    !widget.initialNeedsReply)
                  TextButton.icon(
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => BookingListPage(
                          api: widget.api,
                          host: true,
                          initialStatus: 'PENDING',
                        ),
                      ),
                    ),
                    icon: const Icon(Icons.event_available),
                    label: const Text('Xem đơn đặt chờ xác nhận'),
                  ),
                if (!widget.host)
                  Padding(
                    padding: const EdgeInsets.all(12),
                    child: SegmentedButton<bool>(
                      segments: const [
                        ButtonSegment(
                          value: false,
                          label: Text('Trao đổi với hộ'),
                        ),
                        ButtonSegment(value: true, label: Text('Phản ánh')),
                      ],
                      selected: {complaints},
                      onSelectionChanged: (v) => setState(() {
                        complaints = v.first;
                        page = 1;
                        load();
                      }),
                    ),
                  ),
                Expanded(
                  child: FutureBuilder<Json>(
                    future: future,
                    builder: (context, s) {
                      if (s.hasError) {
                        return ErrorPanel(
                          s.error!,
                          retry: () => setState(load),
                        );
                      }
                      if (!s.hasData) {
                        return const Center(child: CircularProgressIndicator());
                      }
                      final rows = records(s.data!['items']);
                      return ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          if (rows.isEmpty)
                            EmptyPanel(
                              widget.host
                                  ? 'Chưa có câu hỏi hoặc đề nghị đổi lịch. Xem đơn mới và yêu cầu hủy ở Danh sách đơn.'
                                  : 'Chưa có yêu cầu. Bạn có thể hỏi dịch vụ từ trang giới thiệu hoặc gửi phản ánh trong booking.',
                            ),
                          for (final r in rows)
                            ListTile(
                              title: Text(
                                complaints
                                    ? '${r['subject']}'
                                    : requestTitle(r),
                              ),
                              subtitle: Text(
                                '${requestStatusLabel(r, host: widget.host)}\n${r[complaints ? 'description' : 'message']}',
                              ),
                              isThreeLine: true,
                              trailing: r['unread'] == true
                                  ? const Tooltip(
                                      message: 'Chưa đọc',
                                      child: Badge(
                                        backgroundColor: Color(0xFFB42431),
                                        smallSize: 10,
                                      ),
                                    )
                                  : const Icon(Icons.chevron_right),
                              onTap: () async {
                                await Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => CustomerRequestDetail(
                                      api: widget.api,
                                      id: '${r['id']}',
                                      host: widget.host,
                                      complaint: complaints,
                                    ),
                                  ),
                                );
                                if (mounted && widget.api.epoch == epoch) {
                                  setState(load);
                                }
                              },
                            ),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              TextButton(
                                onPressed: page > 1
                                    ? () => setState(() {
                                        page--;
                                        load();
                                      })
                                    : null,
                                child: const Text('Trước'),
                              ),
                              Text('Trang $page'),
                              TextButton(
                                onPressed: page * 20 < (s.data!['total'] as num)
                                    ? () => setState(() {
                                        page++;
                                        load();
                                      })
                                    : null,
                                child: const Text('Sau'),
                              ),
                            ],
                          ),
                        ],
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    },
  );
}

class CustomerRequestDetail extends StatefulWidget {
  const CustomerRequestDetail({
    super.key,
    required this.api,
    required this.id,
    this.host = false,
    this.complaint = false,
  });
  final TourismApi api;
  final String id;
  final bool host, complaint;
  @override
  State<CustomerRequestDetail> createState() => _CustomerRequestDetailState();
}

class _CustomerRequestDetailState extends State<CustomerRequestDetail>
    with RefreshOnChanges<CustomerRequestDetail> {
  late final epoch = widget.api.epoch;
  late Future<Json> future;
  bool busy = false;
  Object? error;
  String get base => widget.complaint
      ? '/complaints'
      : widget.host
      ? '/households/me/schedule-requests'
      : '/schedule-requests';
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'exchanges'}, () async {
      setState(() {
        future = loadDetail(markRead: false);
      });
      await future;
    }, ready: () => !busy);
  }

  void load() {
    future = loadDetail();
  }

  Future<Json> loadDetail({bool markRead = true}) async {
    final data = await widget.api.request('GET', '$base/${widget.id}');
    if (markRead &&
        mounted &&
        widget.host &&
        !widget.complaint &&
        object(data['request'])['kind'] != 'BOOKING_CANCEL') {
      try {
        await widget.api.markExchangeRead(widget.id, read: true);
      } on ApiFailure {
        // The request itself is still readable if the status update fails.
      }
    }
    if (widget.host &&
        !widget.complaint &&
        object(data['request'])['kind'] == 'PRIVATE_SCHEDULE') {
      try {
        return {
          ...data,
          'offers': await widget.api.request(
            'GET',
            '$base/${widget.id}/proposals',
          ),
        };
      } on ApiFailure catch (e) {
        return {...data, 'offerError': e};
      }
    }
    return data;
  }

  Future<void> markUnread() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api.markExchangeRead(widget.id, read: false);
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> act(Json request, String action) async {
    if (action == 'propose') {
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) =>
              ProposalBuilderPage(api: widget.api, request: request),
        ),
      );
      if (mounted && widget.api.epoch == epoch) setState(load);
      return;
    }
    final key = bookingKey();
    if (action == 'reply') {
      final result = await Navigator.push<Json>(
        context,
        MaterialPageRoute(
          builder: (_) => DataForm(
            api: widget.api,
            title: 'Phản hồi yêu cầu',
            action: 'Gửi phản hồi',
            description: 'Khách xem được nội dung này. Trả lời chưa xác nhận đơn hoặc giữ chỗ.',
            initial: {
              'decision': request['kind'] == 'BOOKING_CHANGE'
                  ? 'DECLINED'
                  : 'ANSWERED',
            },
            fields: [
              FieldSpec(
                'decision',
                'Kết quả',
                kind: InputKind.choice,
                required: true,
                choices: {
                  if (request['kind'] != 'BOOKING_CHANGE')
                    'ANSWERED': 'Trả lời trao đổi',
                  'DECLINED': 'Từ chối nhu cầu',
                },
              ),
              const FieldSpec(
                'reply',
                'Nội dung gửi khách',
                kind: InputKind.paragraph,
                required: true,
                maxLength: 4000,
              ),
            ],
            save: (input) => widget.api.request(
              'POST',
              '$base/${widget.id}/reply',
              body: {
                ...input,
                'expectedToken': request['token'],
                'idempotencyKey': key,
              },
            ),
          ),
        ),
      );
      if (result != null && mounted && widget.api.epoch == epoch) {
        setState(load);
      }
      return;
    }
    if (action != 'withdraw') return;
    final agreed = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Rút yêu cầu này?'),
        content: const Text(
          'Chỗ giữ cho phương án của yêu cầu sẽ được giải phóng. Booking hiện có vẫn giữ lịch cũ.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Rút yêu cầu'),
          ),
        ],
      ),
    );
    if (agreed != true || !mounted) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api.request(
        'POST',
        '$base/${widget.id}/withdraw',
        body: {'expectedToken': request['token'], 'idempotencyKey': key},
      );
      if (mounted && widget.api.epoch == epoch) setState(load);
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget inquiry(Json data, Json r, Json pref) {
    final contact = object(r['contact']),
        phone = (contact['phone'] ?? '').toString();
    final actions = data['allowedActions'] as List? ?? const [];
    final schedule = r['kind'] == 'PRIVATE_SCHEDULE';
    final proposals = records(at(data, 'offers.items'));
    final proposal =
        proposals
            .where((p) => p['status'] == 'SENT' || p['status'] == 'ACCEPTED')
            .firstOrNull ??
        proposals.firstOrNull;
    final sending =
        proposal?['status'] == 'SENT' &&
        (DateTime.tryParse('${proposal?['expiresAt']}')
                ?.isAfter(DateTime.now()) ??
            false);
    final dates = [pref['preferredFrom'], pref['preferredTo']]
        .whereType<String>()
        .map((d) => d.split('-').reversed.join('/'))
        .join(' – ');
    const green = Color(0xff075b47),
        tint = Color(0xffe8f2ea),
        title = TextStyle(fontSize: 16, fontWeight: FontWeight.w600);
    Widget box(List<Widget> children, {Color color = Colors.white}) =>
        Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: children,
          ),
        );
    Widget stat(IconData icon, String value, String label) => Expanded(
      child: box([
        Icon(icon, color: green, size: 18),
        const SizedBox(height: 6),
        Text(value, style: title),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ], color: const Color(0xffeff4ee)),
    );
    Future<void> view() async {
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => CustomerProposalsPage(
            api: widget.api,
            requestId: widget.id,
            host: true,
          ),
        ),
      );
      if (mounted && widget.api.epoch == epoch) setState(load);
    }

    final buttons = <Widget>[
      if (actions.contains('reply'))
        OutlinedButton(
          onPressed: busy ? null : () => act(r, 'reply'),
          child: const Text('Trả lời khách'),
        ),
      if (schedule && proposals.isNotEmpty)
        OutlinedButton(
          onPressed: busy ? null : view,
          child: const Text('Xem phương án'),
        ),
      if (actions.contains('propose'))
        FilledButton(
          onPressed: busy ? null : () => act(r, 'propose'),
          child: Text(sending ? 'Cập nhật phương án' : 'Lập phương án'),
        ),
      if (actions.contains('withdraw'))
        OutlinedButton(
          onPressed: busy ? null : () => act(r, 'withdraw'),
          child: const Text('Rút yêu cầu'),
        ),
    ];
    return Column(
      children: [
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(12),
            children: [
              box([
                Row(
                  children: [
                    const CircleAvatar(
                      backgroundColor: tint,
                      child: Icon(Icons.person_outline, color: green),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(contact['name'] ?? 'Khách', style: title),
                          Text(
                            'Yêu cầu #${widget.id.padLeft(3, '0')}',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ],
                      ),
                    ),
                    Flexible(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: tint,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Text(
                          requestStatusLabel(r, host: true),
                          style: const TextStyle(color: green, fontSize: 13),
                        ),
                      ),
                    ),
                  ],
                ),
                if (phone.isNotEmpty) ...[
                  const Divider(height: 20),
                  Row(
                    children: [
                      const Icon(Icons.phone_outlined, color: green, size: 18),
                      const SizedBox(width: 6),
                      Expanded(child: SelectableText(phone)),
                      TextButton(
                        onPressed: () async {
                          try {
                            if (await launchUrl(
                              Uri(scheme: 'tel', path: phone),
                            ))
                              return;
                          } catch (_) {}
                          if (mounted)
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(content: Text('Gọi theo số $phone')),
                            );
                        },
                        child: const Text('Gọi khách'),
                      ),
                    ],
                  ),
                ],
              ]),
              box([
                const Text('Nhu cầu của khách', style: title),
                if (r['serviceTitle'] != null) Text(r['serviceTitle']),
                const SizedBox(height: 12),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    stat(
                      Icons.people_outline,
                      pref['participants'] == null
                          ? 'Chưa chốt'
                          : '${pref['participants']} khách',
                      'Số người',
                    ),
                    const SizedBox(width: 8),
                    stat(
                      Icons.calendar_today_outlined,
                      dates.isEmpty ? 'Chưa chốt' : dates,
                      'Ngày đến',
                    ),
                  ],
                ),
                if (pref['location'] != null) Text(pref['location']),
                if (pref['notes'] != null) Text(pref['notes']),
                Text(requestTitle(r), style: const TextStyle(color: green)),
              ]),
              const Text('Trao đổi', style: title),
              const SizedBox(height: 8),
              Padding(
                padding: const EdgeInsets.only(right: 26),
                child: box([
                  const Text('Khách', style: TextStyle(color: green)),
                  SelectableText('${r['message']}'),
                ]),
              ),
              if (r['reply'] != null)
                Padding(
                  padding: const EdgeInsets.only(left: 26),
                  child: box([
                    const Text('Nhà mình', style: TextStyle(color: green)),
                    SelectableText(r['reply']),
                  ], color: tint),
                ),
              if (proposal != null)
                box([
                  const Text('Phương án', style: title),
                  for (final line in records(proposal['items']))
                    Text(
                      [
                        at(line, 'snapshot.title'),
                        if (line['startsAt'] != null)
                          calendarTime(line['startsAt']),
                        if (line['participants'] != null)
                          '${line['participants']} khách',
                      ].whereType<String>().join(' · '),
                    ),
                  if (proposal['totalVnd'] case final num price)
                    Text(money(price.toInt()), style: title),
                  if (sending)
                    Text('Hạn trả lời ${calendarTime(proposal['expiresAt'])}'),
                ]),
              if (data['offerError'] != null)
                ErrorPanel(data['offerError'], retry: () => setState(load))
              else
                box([
                  Row(
                    children: [
                      const Icon(Icons.info_outline, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          proposal?['status'] == 'ACCEPTED'
                              ? 'Khách đã chấp nhận phương án'
                              : sending
                              ? 'Đang giữ chỗ, chờ khách trả lời'
                              : 'Chưa giữ chỗ cho khách',
                        ),
                      ),
                    ],
                  ),
                ], color: const Color(0xfffff3df)),
              if (r['closedReason'] != null) Text(r['closedReason']),
              if (r['bookingId'] != null)
                TextButton(
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => BookingDetailPage(
                        api: widget.api,
                        id: '${r['bookingId']}',
                        host: true,
                      ),
                    ),
                  ),
                  child: const Text('Xem đơn liên quan'),
                ),
              if (error != null) ErrorPanel(error!),
            ],
          ),
        ),
        if (buttons.isNotEmpty)
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child:
                  buttons.length == 2 &&
                      MediaQuery.sizeOf(context).width >= 360 &&
                      MediaQuery.textScalerOf(context).scale(14) <= 16
                  ? Row(
                      children: [
                        Expanded(child: buttons.first),
                        const SizedBox(width: 8),
                        Expanded(child: buttons.last),
                      ],
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        for (final b in buttons)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: b,
                          ),
                      ],
                    ),
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn || widget.api.epoch != epoch) {
        return const Scaffold(
          body: Center(
            child: Text('Phiên đã thay đổi. Vui lòng mở lại yêu cầu.'),
          ),
        );
      }
      return Scaffold(
        appBar: AppBar(
          title: Text(
            widget.complaint
                ? 'Phản ánh #${widget.id}'
                : widget.host
                ? 'Yêu cầu riêng'
                : 'Yêu cầu #${widget.id}',
          ),
          actions: [
            if (widget.host && !widget.complaint)
              IconButton(
                tooltip: 'Đánh dấu chưa đọc',
                onPressed: busy ? null : markUnread,
                icon: const Icon(Icons.mark_email_unread_outlined),
              ),
            IconButton(
              tooltip: 'Tải lại',
              onPressed: busy ? null : () => setState(load),
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: FutureBuilder<Json>(
          future: future,
          builder: (context, s) {
            if (s.hasError) {
              return ErrorPanel(s.error!, retry: () => setState(load));
            }
            if (!s.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final r = object(
                  s.data![widget.complaint ? 'complaint' : 'request'],
                ),
                preferences = object(r['preferences']);
            if (widget.host &&
                !widget.complaint &&
                ['SERVICE_INQUIRY', 'PRIVATE_SCHEDULE'].contains(r['kind']))
              return inquiry(s.data!, r, preferences);
            return Center(
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: widget.host ? double.infinity : 760,
                ),
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (widget.host &&
                        !widget.complaint &&
                        r['kind'] != 'BOOKING_CANCEL')
                      Align(
                        alignment: Alignment.centerRight,
                        child: TextButton.icon(
                          onPressed: busy ? null : markUnread,
                          icon: const Icon(Icons.mark_email_unread_outlined),
                          label: const Text('Đánh dấu chưa đọc'),
                        ),
                      ),
                    Text(
                      requestStatusLabel(r, host: widget.host),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    if (!widget.complaint) Text(requestTitle(r)),
                    if (widget.complaint)
                      Text(
                        '${r['subject']}',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    const SizedBox(height: 16),
                    SelectableText(
                      '${r[widget.complaint ? 'description' : 'message']}',
                    ),
                    if (preferences['preferredFrom'] != null)
                      Text('Từ ngày: ${preferences['preferredFrom']}'),
                    if (preferences['preferredTo'] != null)
                      Text('Đến ngày: ${preferences['preferredTo']}'),
                    if (preferences['participants'] != null)
                      Text('Số người dự kiến: ${preferences['participants']}'),
                    if (preferences['notes'] != null)
                      Text('${preferences['notes']}'),
                    if (widget.host && r['contact'] != null)
                      Text(
                        'Liên hệ: ${object(r['contact'])['name']} · ${object(r['contact'])['phone']}',
                      ),
                    if (r['reply'] != null) ...[
                      const Divider(height: 32),
                      const Text(
                        'Phản hồi của hộ',
                        style: TextStyle(fontWeight: FontWeight.bold),
                      ),
                      SelectableText('${r['reply']}'),
                    ],
                    if (r['resolutionNote'] != null) ...[
                      const Divider(height: 32),
                      const Text(
                        'Kết quả từ quản trị viên',
                        style: TextStyle(fontWeight: FontWeight.bold),
                      ),
                      SelectableText('${r['resolutionNote']}'),
                    ],
                    if (r['closedReason'] != null) Text('${r['closedReason']}'),
                    if (r['bookingId'] != null)
                      TextButton(
                        onPressed: () => Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => BookingDetailPage(
                              api: widget.api,
                              id: '${r['bookingId']}',
                              host: widget.host,
                            ),
                          ),
                        ),
                        child: Text(
                          widget.host
                              ? 'Xem đơn liên quan'
                              : 'Xem booking liên quan',
                        ),
                      ),
                    if (!widget.complaint &&
                        [
                          'SERVICE_INQUIRY',
                          'PRIVATE_SCHEDULE',
                        ].contains(r['kind']))
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 16),
                        child: Text(
                          'Gửi câu hỏi chưa giữ chỗ. Nếu hộ gửi phương án, hãy xem lịch, giá, điều kiện và hạn trả lời trước khi chấp nhận.',
                        ),
                      ),
                    if (!widget.complaint &&
                        [
                          'PRIVATE_SCHEDULE',
                          'BOOKING_CHANGE',
                        ].contains(r['kind']))
                      OutlinedButton(
                        onPressed: busy
                            ? null
                            : () async {
                                await Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => CustomerProposalsPage(
                                      api: widget.api,
                                      requestId: widget.id,
                                      host: widget.host,
                                    ),
                                  ),
                                );
                                if (mounted && widget.api.epoch == epoch) {
                                  setState(load);
                                }
                              },
                        child: const Text('Xem phương án và lịch giữ chỗ'),
                      ),
                    if (error != null) ErrorPanel(error!),
                    for (final action
                        in (s.data!['allowedActions'] as List? ?? []))
                      FilledButton(
                        onPressed: busy ? null : () => act(r, '$action'),
                        child: Text(
                          {
                                'reply': 'Trả lời khách',
                                'propose': 'Lập phương án',
                                'withdraw': 'Rút yêu cầu',
                              }[action] ??
                              '$action',
                        ),
                      ),
                  ],
                ),
              ),
            );
          },
        ),
      );
    },
  );
}
