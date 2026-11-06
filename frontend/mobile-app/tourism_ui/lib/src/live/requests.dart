import 'dart:async';

import 'package:flutter/material.dart';

import 'api.dart';
import 'common.dart';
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

Future<void> sendCustomerQuestion(
  BuildContext context,
  TourismApi api, {
  required String householdId,
  String? serviceId,
}) async {
  final key = bookingKey();
  final result = await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      builder: (_) => DataForm(
        api: api,
        title: serviceId == null ? 'Hỏi lịch riêng' : 'Hỏi dịch vụ',
        description: 'Hộ nhận câu hỏi và nhu cầu của bạn. Gửi yêu cầu chưa giữ chỗ, chưa xác nhận booking. Nếu gửi lỗi mạng, giữ nguyên nội dung để thử lại.',
        action: 'Gửi yêu cầu',
        initial: {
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
            'Từ ngày mong muốn (YYYY-MM-DD)',
            maxLength: 10,
            pattern: r'^\d{4}-\d{2}-\d{2}$',
          ),
          FieldSpec(
            'preferences.preferredTo',
            'Đến ngày mong muốn (YYYY-MM-DD)',
            maxLength: 10,
            pattern: r'^\d{4}-\d{2}-\d{2}$',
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
}) async {
  final key = bookingKey();
  final result = await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      builder: (_) => DataForm(
        api: api,
        title: 'Gửi phản ánh',
        action: 'Gửi quản trị viên',
        description: 'Nội dung gửi tới quản trị viên. Phản ánh không tự hủy booking hoặc hoàn tiền. Có thể gửi trước khi hoàn thành chuyến đi.',
        initial: {'subject': subject ?? ''},
        fields: const [
          FieldSpec(
            'subject',
            'Vấn đề cần hỗ trợ',
            required: true,
            maxLength: 200,
          ),
          FieldSpec(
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
  const CustomerRequestsPage({super.key, required this.api, this.host = false});
  final TourismApi api;
  final bool host;
  @override
  State<CustomerRequestsPage> createState() => _CustomerRequestsPageState();
}

class _CustomerRequestsPageState extends State<CustomerRequestsPage> {
  late final int epoch = widget.api.epoch;
  int page = 1;
  bool complaints = false;
  late Future<Json> future;
  Timer? refreshTimer;
  bool loading = false;
  @override
  void initState() {
    super.initState();
    load();
    refreshTimer = Timer.periodic(const Duration(seconds: 10), (_) {
      if (mounted &&
          !loading &&
          widget.api.signedIn &&
          widget.api.epoch == epoch &&
          (ModalRoute.of(context)?.isCurrent ?? true)) {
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
    loading = true;
    future = widget.api.request(
      'GET',
      complaints
          ? '/complaints'
          : widget.host
          ? '/households/me/schedule-requests'
          : '/schedule-requests',
      query: {'page': page, 'pageSize': 20},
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

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn || widget.api.epoch != epoch) {
        return const Scaffold(
          body: Center(
            child: Text('Phiên đã thay đổi. Vui lòng mở lại Yêu cầu.'),
          ),
        );
      }
      return Scaffold(
        appBar: AppBar(
          title: Text(widget.host ? 'Yêu cầu của khách' : 'Yêu cầu'),
          actions: [
            if (!widget.host)
              IconButton(
                tooltip: 'Kiểm tra thao tác chưa rõ kết quả',
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => OperationRecoveryPage(api: widget.api),
                  ),
                ),
                icon: const Icon(Icons.restore),
              ),
            IconButton(
              tooltip: 'Tải lại',
              onPressed: () => setState(load),
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: Column(
          children: [
            if (widget.host)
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
                    ButtonSegment(value: false, label: Text('Trao đổi với hộ')),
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
                    return ErrorPanel(s.error!, retry: () => setState(load));
                  }
                  if (!s.hasData ||
                      s.connectionState == ConnectionState.waiting) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  final rows = records(s.data!['items']);
                  return ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (rows.isEmpty)
                        EmptyPanel(
                          widget.host
                              ? 'Chưa có câu hỏi hoặc đề nghị đổi/hủy. Đơn đặt mới nằm trong mục Đơn đặt.'
                              : 'Chưa có yêu cầu. Bạn có thể hỏi dịch vụ từ trang giới thiệu hoặc gửi phản ánh trong booking.',
                        ),
                      for (final r in rows)
                        ListTile(
                          title: Text(
                            complaints
                                ? '${r['subject']}'
                                : requestLabel(r['kind']),
                          ),
                          subtitle: Text(
                            '${requestLabel(r['status'])}\n${r[complaints ? 'description' : 'message']}',
                          ),
                          isThreeLine: true,
                          trailing: const Icon(Icons.chevron_right),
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

class _CustomerRequestDetailState extends State<CustomerRequestDetail> {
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
  }

  void load() {
    future = widget.api.request('GET', '$base/${widget.id}');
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
            description: 'Khách xem được nội dung này. Trả lời trao đổi chưa xác nhận booking hoặc giữ chỗ.',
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
                : 'Yêu cầu #${widget.id}',
          ),
          actions: [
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
            if (!s.hasData || s.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            final r = object(
                  s.data![widget.complaint ? 'complaint' : 'request'],
                ),
                preferences = object(r['preferences']);
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  requestLabel(r['status']),
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                if (!widget.complaint) Text(requestLabel(r['kind'])),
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
                    child: const Text('Xem booking liên quan'),
                  ),
                if (!widget.complaint &&
                    ['SERVICE_INQUIRY', 'PRIVATE_SCHEDULE'].contains(r['kind']))
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 16),
                    child: Text(
                      'Gửi câu hỏi chưa giữ chỗ. Nếu hộ gửi phương án, hãy xem lịch, giá, điều kiện và hạn trả lời trước khi chấp nhận.',
                    ),
                  ),
                if (!widget.complaint &&
                    ['PRIVATE_SCHEDULE', 'BOOKING_CHANGE'].contains(r['kind']))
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
                for (final action in (s.data!['allowedActions'] as List? ?? []))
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
            );
          },
        ),
      );
    },
  );
}
