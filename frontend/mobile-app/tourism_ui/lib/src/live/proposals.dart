import 'dart:async';

import 'package:flutter/material.dart';

import '../data.dart' show money;
import 'api.dart';
import 'common.dart';
import 'bookings.dart';
import 'calendar.dart';

Future<void> requestBookingChange(
  BuildContext context,
  TourismApi api,
  Json booking, {
  bool host = false,
  bool flexible = false,
  bool supplement = false,
}) async {
  final key = bookingKey();
  final result = await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      settings: host ? null : const CustomerFocusRoute(),
      builder: (_) => DataForm(
        api: api,
        title: supplement
            ? 'Bổ sung dịch vụ đang phục vụ'
            : host
            ? 'Đề xuất điều chỉnh đơn'
            : 'Đề nghị đổi ngày / giờ',
        action: host ? 'Chọn hạng mục điều chỉnh' : 'Gửi đề nghị',
        description: host
            ? 'Chọn lịch và hạng mục ở bước tiếp theo. Khách sẽ xem lại nội dung và giá trước khi đồng ý.'
            : flexible
            ? 'Lịch và giá cũ vẫn có hiệu lực cho tới khi phương án mới được chấp thuận và khoản chênh lệch đã được thanh toán.'
            : 'Lịch cũ có hiệu lực cho tới khi bạn chấp thuận ngày giờ mới. Số khách và hạng mục đã đặt được giữ nguyên.',
        fields: [
          FieldSpec(
            'message',
            host ? 'Nội dung cần điều chỉnh' : 'Ngày/giờ mong muốn và lý do',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 4000,
          ),
        ],
        save: (input) => api.request(
          'POST',
          '${host ? '/households/me' : ''}/bookings/${booking['id']}/change-requests',
          body: {
            ...input,
            'expectedToken': booking['token'],
            'idempotencyKey': key,
            if (supplement) 'scope': 'IN_SERVICE_SUPPLEMENT',
          },
        ),
      ),
    ),
  );
  if (result != null && context.mounted) {
    if (host) {
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) =>
              ProposalBuilderPage(api: api, request: object(result['request'])),
        ),
      );
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          'Đã gửi đề nghị. Theo dõi trong mục Yêu cầu; lịch cũ vẫn giữ nguyên.',
        ),
      ),
    );
  }
}

class CustomerProposalsPage extends StatefulWidget {
  const CustomerProposalsPage({
    super.key,
    required this.api,
    required this.requestId,
    this.host = false,
    this.activeId,
    this.onDecision,
  });
  final TourismApi api;
  final String requestId;
  final String? activeId;
  final VoidCallback? onDecision;
  final bool host;
  @override
  State<CustomerProposalsPage> createState() => _CustomerProposalsPageState();
}

class _CustomerProposalsPageState extends State<CustomerProposalsPage> {
  late final epoch = widget.api.epoch;
  late Future<Json> future;
  bool busy = false;
  Object? error;
  Json? pending;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '${widget.host ? '/households/me' : ''}/schedule-requests/${widget.requestId}/proposals',
    );
  }

  Future<void> decide(Json proposal, String action) async {
    if (busy) return;
    if (pending == null) {
      final agreed = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(
            action == 'accept' ? 'Đồng ý phương án này?' : 'Từ chối phương án?',
          ),
          content: Text(
            action == 'accept'
                ? 'Bạn đồng ý lịch, giá và điều kiện đã hiển thị. ${proposal['baseSetId'] == null ? 'Đơn sẽ được xác nhận.' : (proposal['differenceVnd'] as num? ?? 0)>0 ? 'Lịch cũ vẫn được giữ cho đến khi bạn thanh toán đủ khoản chênh lệch.' : 'Phương án mới sẽ thay cho lịch đã đặt.'}'
                : 'Chỗ giữ cho phương án này sẽ được trả lại. Đơn đã xác nhận trước đó vẫn giữ nguyên.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Xem lại'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Xác nhận'),
            ),
          ],
        ),
      );
      if (agreed != true || !mounted) return;
      pending = {
        'id': proposal['id'],
        'action': action,
        'body': {
          'expectedToken': proposal['token'],
          'idempotencyKey': bookingKey(),
        },
      };
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request(
        'POST',
        '/booking-proposals/${pending!['id']}/${pending!['action']}',
        body: object(pending!['body']),
      );
      if (!mounted || widget.api.epoch != epoch) return;
      setState(() {
        pending = null;
        load();
      });
      if (widget.onDecision != null) {
        widget.onDecision!();
      } else if (result['bookingId'] != null) {
        await Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => BookingDetailPage(
              api: widget.api,
              id: '${result['bookingId']}',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          error = e;
          if (e is ApiFailure &&
              !['NETWORK_ERROR', 'TIMEOUT'].contains(e.code)) {
            pending = null;
            load();
          }
        });
      }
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
            child: Text('Phiên đã thay đổi. Mở lại yêu cầu sau khi đăng nhập.'),
          ),
        );
      }
      final inline = widget.activeId != null;
      final content = FutureBuilder<Json>(
          future: future,
          builder: (context, s) {
            if (s.hasError) {
              return ErrorPanel(s.error!, retry: () => setState(load));
            }
            if (!s.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final proposals = records(s.data!['items']).where((p) =>
                !inline || (p['id'] == widget.activeId && p['status'] == 'SENT'));
            if (inline && proposals.isEmpty) return const SizedBox.shrink();
            return ListView(
              shrinkWrap: inline,
              physics: inline ? const NeverScrollableScrollPhysics() : null,
              primary: !inline,
              padding: EdgeInsets.all(inline ? 0 : 16),
              children: [
                if (error != null) ErrorPanel(error!),
                if (pending != null)
                  FilledButton(
                    onPressed: busy ? null : () => decide({}, ''),
                    child: const Text('Thử lại đúng quyết định vừa gửi'),
                  ),
                if (records(s.data!['items']).isEmpty)
                  const EmptyPanel(
                    'Hộ chưa gửi phương án. Yêu cầu trao đổi chưa giữ chỗ.',
                  ),
                for (final p in proposals)
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Phiên bản ${p['version']} · ${p['awaitingPayment'] == true
                                ? (widget.host ? 'Chờ khách thanh toán' : 'Cần thanh toán chênh lệch')
                                : p['status'] == 'SENT'
                                ? (widget.host ? 'Chờ khách phản hồi' : 'Chờ bạn trả lời')
                                : const {'ACCEPTED': 'Đã chấp nhận', 'REJECTED': 'Đã từ chối', 'SUPERSEDED': 'Đã có bản thay thế', 'WITHDRAWN': 'Đã rút', 'EXPIRED': 'Hết hạn', 'INVALIDATED': 'Không còn hiệu lực'}[p['status']] ?? p['status']}',
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          Text('Hạn phản hồi: ${calendarTime(p['expiresAt'])}'),
                          if (records(p['baseItems']).isNotEmpty) ...[
                            const Divider(),
                            const Text(
                              'Hạng mục đã cam kết',
                              style: TextStyle(fontWeight: FontWeight.bold),
                            ),
                            for (final i in records(p['baseItems']))
                              _ProposalLine(item: i),
                          ],
                          const Divider(),
                          Text(
                            object(p['terms'])['inServiceSupplement'] != null
                                ? 'Dịch vụ thêm'
                                : 'Phương án đề xuất',
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          for (final i in records(p['items']))
                            _ProposalLine(item: i),
                          if (p['previousTotalVnd'] case final num oldTotal)
                            Text('Giá đang cam kết ${money(oldTotal.toInt())}'),
                          Text(
                            'Tổng mới ${money((p['totalVnd'] as num).toInt())}',
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          if (p['differenceVnd'] case final num delta)
                            Text(
                              delta > 0
                                  ? 'Cần thanh toán thêm ${money(delta.toInt())}'
                                  : delta < 0
                                  ? 'Khoản giảm dự kiến ${money(-delta.toInt())}'
                                  : 'Giá giữ nguyên',
                            ),
                          SelectableText(
                            '${object(p['terms'])['proposalTerms'] ?? ''}',
                          ),
                          const Text(
                            'Giá và điều kiện chỉ có hiệu lực theo phiên bản bạn chấp nhận. Thu/hoàn tiền ghi nhận riêng.',
                          ),
                          if (p['status'] == 'SENT' && !widget.host)
                            Wrap(
                              spacing: 8,
                              children: [
                                FilledButton(
                                  onPressed:
                                      busy ||
                                          pending != null ||
                                          p['awaitingPayment'] == true
                                      ? null
                                      : () => decide(p, 'accept'),
                                  child: const Text('Đồng ý phương án'),
                                ),
                                OutlinedButton(
                                  onPressed: busy || pending != null
                                      ? null
                                      : () => decide(p, 'reject'),
                                  child: const Text('Từ chối phương án'),
                                ),
                              ],
                            ),
                          if (!inline && (p['status'] == 'ACCEPTED' ||
                                  p['awaitingPayment'] == true) &&
                              p['bookingId'] != null)
                            TextButton(
                              onPressed: () => Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => BookingDetailPage(
                                    api: widget.api,
                                    id: '${p['bookingId']}',
                                    host: widget.host,
                                  ),
                                ),
                              ),
                              child: Text(
                                p['awaitingPayment'] == true
                                    ? 'Mở đơn để xem khoản cần trả'
                                    : 'Xem đơn đã xác nhận',
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
              ],
            );
          },
        );
      if (inline) return content;
      return Scaffold(
        appBar: AppBar(
          title: const Text('Phương án của hộ'),
          actions: [
            IconButton(
              tooltip: 'Tải lại',
              onPressed: busy ? null : () => setState(load),
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: content,
      );
    },
  );
}

class _ProposalLine extends StatelessWidget {
  const _ProposalLine({required this.item});
  final Json item;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('${object(item['snapshot'])['title']}'),
        Text(
          '${calendarTime(item['startsAt'])} → ${calendarTime(item['endsAt'])}',
        ),
        Text(
          '${item['participants']} người · ${item['quantity']} ${label(item['pricingType'])} · ${money((item['totalVnd'] as num).toInt())}',
        ),
        BookingConditions(snapshot: object(item['snapshot'])),
        for (final addon in records(item['addons']))
          Text(
            '${addon['name']} × ${addon['quantity']} · ${money((addon['amount_vnd'] as num).toInt())}',
          ),
      ],
    ),
  );
}

class ProposalBuilderPage extends StatefulWidget {
  const ProposalBuilderPage({
    super.key,
    required this.api,
    required this.request,
  });
  final TourismApi api;
  final Json request;
  @override
  State<ProposalBuilderPage> createState() => _ProposalBuilderPageState();
}

class _ProposalBuilderPageState extends State<ProposalBuilderPage> {
  late final epoch = widget.api.epoch;
  late Future<void> loading;
  final List<Json> selected = [];
  final terms = TextEditingController(
    text: 'Phục vụ theo lịch và các hạng mục trên phương án. Khách gửi yêu cầu hủy và chờ hộ xác nhận; thu/hoàn tiền ghi riêng.',
  );
  Json? quote, pending;
  Object? error;
  bool busy = false;
  bool flexible = false;
  int? previousTotal;
  Timer? quoteDelay;
  int quoteVersion = 0;
  bool get change => widget.request['kind'] == 'BOOKING_CHANGE';
  bool get supplement =>
      object(widget.request['preferences'])['scope'] == 'IN_SERVICE_SUPPLEMENT';
  bool get locked => busy || pending != null;
  String get base =>
      '/households/me/schedule-requests/${widget.request['id']}/proposals';
  @override
  void initState() {
    super.initState();
    loading = load();
    terms.addListener(invalidate);
  }

  @override
  void dispose() {
    quoteDelay?.cancel();
    terms.dispose();
    super.dispose();
  }

  void invalidate() {
    if (!mounted || pending != null) return;
    quoteDelay?.cancel();
    quoteVersion++;
    setState(() {
      quote = null;
      error = null;
    });
    if (change && selected.isNotEmpty && terms.text.trim().isNotEmpty) {
      quoteDelay = Timer(const Duration(milliseconds: 450), preview);
    }
  }

  Future<void> load() async {
    if (!change) return;
    if (supplement) {
      flexible = true;
      terms.text = 'Khoản bổ sung áp dụng sau khi khách đồng ý và thanh toán đủ. Hạng mục cũ vẫn giữ nguyên.';
      return;
    }
    final detail = await widget.api.request(
      'GET',
      '/households/me/bookings/${widget.request['bookingId']}',
    );
    flexible =
        detail['fulfillment'] != null &&
        object(detail['terms'])['providerPaymentPolicy'] != null;
    previousTotal = (object(detail['booking'])['totalVnd'] as num?)?.toInt();
    selected.clear();
    for (final item in records(detail['items'])) {
      selected.add({
        'title': object(item['snapshot'])['title'],
        'source': item,
        'payload': {
          'kind': item['kind'],
          'participants': item['participants'],
          if (item['kind'] == 'ROOM') ...{
            'roomId': item['roomId'],
            'checkInDate': item['checkInDate'],
            'checkOutDate': item['checkOutDate'],
          } else ...{
            'slotId': item['slotId'],
            'offerId': item['offerId'],
            'units': item['pricingType'] == 'PER_UNIT'
                ? (item['quantity'] as num).toInt()
                : 1,
            'addons': [
              for (final a in records(item['addons']))
                {'key': a['key'], 'quantity': a['quantity']},
            ],
            if (at(item, 'snapshot.meal.dietaryNotes') case final String notes)
              'dietaryNotes': notes,
          },
        },
      });
    }
  }

  Future<void> add(String kind) async {
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: kind == 'rooms' ? 'Chọn phòng' : 'Chọn dịch vụ',
          action: 'Tiếp tục',
          fields: [
            FieldSpec(
              'id',
              kind == 'rooms' ? 'Phòng của hộ' : 'Dịch vụ của hộ',
              kind: InputKind.reference,
              required: true,
              source: ReferenceSource(
                '/households/me/$kind',
                root: kind == 'rooms' ? 'room' : 'service',
              ),
            ),
          ],
          save: (data) async => data,
        ),
      ),
    );
    if (result == null || !mounted) return;
    try {
      final data = await widget.api.request(
        'GET',
        '/public/$kind/${result['id']}',
        authenticated: false,
      );
      if (!mounted) return;
      final item = object(data[kind == 'rooms' ? 'room' : 'service']);
      final payload = await selectItem(kind, item);
      if (payload != null && mounted) {
        setState(() {
          selected.add({
            'title': item['title'],
            'payload': payload,
            'public': item,
          });
          quote = null;
        });
        invalidate();
      }
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  Future<Json?> selectItem(
    String kind,
    Json item, {
    Json? old,
    Json? current,
  }) async {
    if (kind == 'rooms') {
      final next = DateTime.now().toUtc().add(
        const Duration(hours: 7, days: 1),
      );
      final result = await Navigator.push<Json>(
        context,
        MaterialPageRoute(
          builder: (_) => DataForm(
            api: widget.api,
            title: 'Ngày sử dụng phòng',
            action: 'Chọn phòng',
            initial:
                current ??
                {
                  'checkInDate': calendarDay(next),
                  'checkOutDate': calendarDay(
                    next.add(const Duration(days: 1)),
                  ),
                  'participants': 1,
                },
            fields: [
              const FieldSpec(
                'checkInDate',
                'Ngày nhận phòng (YYYY-MM-DD)',
                required: true,
                pattern: r'^\d{4}-\d{2}-\d{2}$',
              ),
              if (!change || flexible)
                const FieldSpec(
                  'checkOutDate',
                  'Ngày trả phòng (YYYY-MM-DD)',
                  required: true,
                  pattern: r'^\d{4}-\d{2}-\d{2}$',
                ),
              if (!change || flexible)
                FieldSpec(
                  'participants',
                  'Số khách',
                  kind: InputKind.integer,
                  required: true,
                  min: 1,
                  max: (item['maxGuests'] as num?) ?? 1000,
                ),
            ],
            save: (data) async => data,
          ),
        ),
      );
      if (result == null) return null;
      if (change && !flexible) {
        final start = DateTime.tryParse('${result['checkInDate']}');
        if (start == null) throw const ApiFailure('INVALID_REQUEST');
        return {
          ...current!,
          'checkInDate': result['checkInDate'],
          'checkOutDate': calendarDay(
            start.add(Duration(days: (old!['quantity'] as num).toInt())),
          ),
        };
      }
      return {'kind': 'ROOM', 'roomId': item['id'], ...result};
    }
    return Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => ProposalSlotPicker(
          api: widget.api,
          service: item,
          allowPrivateTime: widget.request['kind'] == 'PRIVATE_SCHEDULE',
          original: flexible ? null : old,
          current: flexible ? null : current,
          initialDate: object(
            widget.request['preferences'],
          )['preferredFrom']?.toString(),
        ),
      ),
    );
  }

  Future<void> edit(int index) async {
    final row = selected[index],
        payload = object(row['payload']),
        old = object(row['source']);
    try {
      final kind = payload['kind'] == 'ROOM' ? 'rooms' : 'services',
          id =
              payload['roomId'] ??
              old['serviceId'] ??
              object(row['public'])['id'];
      final detail = await widget.api.request(
        'GET',
        '/public/$kind/$id',
        authenticated: false,
      );
      if (!mounted) return;
      final result = await selectItem(
        kind,
        object(detail[kind == 'rooms' ? 'room' : 'service']),
        old: old,
        current: payload,
      );
      if (result != null && mounted) {
        setState(() {
          row['payload'] = result;
          quote = null;
        });
        invalidate();
      }
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  Json input() => {
    'expectedRequestToken': widget.request['token'],
    'items': selected.map((r) => r['payload']).toList(),
    'terms': terms.text.trim(),
    if (change && !supplement)
      'sourceItemIds': selected.map((r) => object(r['source'])['id']).toList(),
  };
  Future<void> preview() async {
    if (!mounted || locked || selected.isEmpty || terms.text.trim().isEmpty) return;
    quoteDelay?.cancel();
    final version = ++quoteVersion;
    setState(() {
      error = null;
      quote = null;
    });
    try {
      final result = await widget.api.request(
        'POST',
        '$base/quote',
        body: input(),
      );
      if (mounted && widget.api.epoch == epoch && version == quoteVersion) {
        setState(() => quote = object(result['quote']));
      }
    } catch (e) {
      if (mounted && widget.api.epoch == epoch && version == quoteVersion) {
        setState(() => error = e);
      }
    }
  }

  Future<void> send() async {
    pending ??= {
      ...input(),
      'expectedQuoteToken': quote!['token'],
      'idempotencyKey': bookingKey(),
    };
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request('POST', base, body: pending);
      if (mounted && widget.api.epoch == epoch) Navigator.pop(context, result);
    } catch (e) {
      if (mounted) {
        setState(() {
          error = e;
          if (e is ApiFailure &&
              !['NETWORK_ERROR', 'TIMEOUT'].contains(e.code)) {
            pending = null;
            quote = null;
          }
        });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn ||
          !widget.api.isHousehold ||
          widget.api.epoch != epoch) {
        return const Scaffold(
          body: Center(child: Text('Phiên đã thay đổi. Mở lại yêu cầu.')),
        );
      }
      return Scaffold(
        appBar: AppBar(
          title: Text(
            supplement
                ? 'Thêm dịch vụ trong chuyến'
                : change
                ? 'Phương án điều chỉnh'
                : 'Lập phương án phục vụ',
          ),
        ),
        body: FutureBuilder<void>(
          future: loading,
          builder: (context, s) {
            if (s.hasError) {
              return ErrorPanel(
                s.error!,
                retry: () => setState(() { loading = load(); }),
              );
            }
            if (s.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  supplement
                      ? 'Chọn dịch vụ và buổi còn chỗ. Đơn đã đặt và kết quả xác thực khách đến được giữ nguyên.'
                      : change
                      ? flexible
                            ? 'Có thể đổi lịch, số khách hoặc thêm và gỡ hạng mục. Chỗ cũ được giữ đến khi phương án mới có hiệu lực.'
                            : 'Chỉ đổi ngày/giờ. Mọi hạng mục và số lượng giữ nguyên. Lịch cũ vẫn chiếm chỗ tới khi khách đồng ý.'
                      : 'Chọn phòng và buổi phục vụ. Có thể dùng buổi riêng đã sẵn sàng trong Lịch khách.',
                ),
                for (final (index, row) in selected.indexed)
                  Card(
                    child: ListTile(
                      title: Text('${row['title']}'),
                      subtitle: Text(
                        object(row['payload'])['kind'] == 'ROOM'
                            ? '${object(row['payload'])['checkInDate']} → ${object(row['payload'])['checkOutDate']}'
                            : '${object(row['payload'])['participants']} người · Chọn lịch cho hoạt động này',
                      ),
                      onTap: locked ? null : () => edit(index),
                      trailing: change && !flexible
                          ? const Icon(Icons.edit_calendar)
                          : IconButton(
                              tooltip: 'Gỡ hạng mục',
                              onPressed: locked
                                  ? null
                                  : () {
                                      selected.removeAt(index);
                                      invalidate();
                                    },
                              icon: const Icon(Icons.delete_outline),
                            ),
                    ),
                  ),
                if (!change || flexible)
                  Wrap(
                    spacing: 8,
                    children: [
                      if (!supplement)
                        OutlinedButton(
                          onPressed: locked || selected.length >= 20
                              ? null
                              : () => add('rooms'),
                          child: const Text('Thêm phòng'),
                        ),
                      OutlinedButton(
                        onPressed: locked || selected.length >= 20
                            ? null
                            : () => add('services'),
                        child: const Text('Thêm dịch vụ'),
                      ),
                    ],
                  ),
                TextField(
                  controller: terms,
                  enabled: !locked,
                  minLines: 3,
                  maxLines: 8,
                  maxLength: 4000,
                  decoration: const InputDecoration(
                    labelText: 'Điều kiện gửi khách',
                    helperText: 'Nêu rõ gồm/không gồm, chuẩn bị, cọc và hoàn theo thỏa thuận.',
                  ),
                ),
                if (error != null) ErrorPanel(error!),
                if (quote == null) OutlinedButton(
                  onPressed:
                      locked || selected.isEmpty || terms.text.trim().isEmpty
                      ? null
                      : preview,
                  child: const Text('Kiểm tra lịch và báo giá'),
                ),
                if (quote != null) ...[
                  const Divider(),
                  for (final item in records(quote!['items']))
                    _ProposalLine(item: item),
                  if (previousTotal != null || quote!['baseTotalVnd'] is num)
                    Text('Đơn hiện tại ${money(previousTotal ?? (quote!['baseTotalVnd'] as num).toInt())}'),
                  Text(
                    'Tổng mới ${money((quote!['totalVnd'] as num).toInt())}',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  if (quote!['additionalVnd'] case final num additional)
                    Text(
                      'Khách cần thanh toán thêm ${money(additional.toInt())}',
                    )
                  else if (previousTotal != null)
                    Text(_differenceLabel((quote!['totalVnd'] as num).toInt() - previousTotal!)),
                  Text(
                    'Hạn phản hồi dự kiến: ${calendarTime(quote!['holdExpiresAt'])}',
                  ),
                  const Text(
                    'Gửi phương án sẽ giữ chỗ. Khách phải chấp nhận trước hạn; trả lời câu hỏi không thay cho chấp nhận phương án.',
                  ),
                  FilledButton(
                    onPressed: busy ? null : send,
                    child: Text(
                      pending != null
                          ? 'Thử lại đúng phương án vừa gửi'
                          : 'Gửi phương án và giữ chỗ',
                    ),
                  ),
                ],
              ],
            );
          },
        ),
      );
    },
  );
}

String _differenceLabel(int delta) => delta == 0
    ? 'Giá giữ nguyên'
    : delta > 0
    ? 'Khách cần thanh toán thêm ${money(delta)}'
    : 'Giá giảm ${money(-delta)}. Khoản hoàn phụ thuộc số tiền đã thu.';

class ProposalSlotPicker extends StatefulWidget {
  const ProposalSlotPicker({
    super.key,
    required this.api,
    required this.service,
    this.allowPrivateTime = false,
    this.original,
    this.current,
    this.initialDate,
  });
  final TourismApi api;
  final Json service;
  final bool allowPrivateTime;
  final Json? original, current;
  final String? initialDate;
  @override
  State<ProposalSlotPicker> createState() => _ProposalSlotPickerState();
}

class _ProposalSlotPickerState extends State<ProposalSlotPicker> {
  late final epoch = widget.api.epoch;
  late final from = TextEditingController(
    text:
        widget.original?['startsAt']?.toString().substring(0, 10) ??
        widget.initialDate ??
        calendarDay(DateTime.now().toUtc().add(const Duration(days: 1))),
  );
  late final to = TextEditingController(
    text: calendarDay(DateTime.parse(from.text).add(const Duration(days: 30))),
  );
  late Future<Json> future;
  int page = 1;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    from.dispose();
    to.dispose();
    super.dispose();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/households/me/calendar/slots',
      query: {
        'serviceId': widget.service['id'],
        'from': '${from.text}T00:00:00+07:00',
        'to': '${to.text}T23:59:59+07:00',
        'page': page,
        'pageSize': 20,
      },
    );
  }

  Future<void> choose(Json slot, Json offer) async {
    if (!widget.api.signedIn || widget.api.epoch != epoch) return;
    if (widget.original != null) {
      Navigator.pop(context, {...widget.current!, 'slotId': slot['id']});
      return;
    }
    final addons = records(offer['addons']);
    final selected = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: '${offer['name']}',
          action: 'Chọn buổi phục vụ',
          description:
              '${calendarTime(slot['startsAt'])} → ${calendarTime(slot['endsAt'])}',
          initial: {'participants': offer['minParticipants'], 'units': 1},
          fields: [
            if (offer['mealMode'] != null)
              const FieldSpec(
                'dietaryNotes',
                'Ghi chú món cần tránh',
                kind: InputKind.paragraph,
                maxLength: 1000,
              ),
            FieldSpec(
              'participants',
              'Số người',
              kind: InputKind.integer,
              required: true,
              min: offer['minParticipants'] as num,
              max: offer['maxParticipants'] as num,
            ),
            if (offer['pricingType'] == 'PER_UNIT')
              FieldSpec(
                'units',
                'Số ${offer['unitLabel']}',
                kind: InputKind.integer,
                required: true,
                min: 1,
                max: offer['maxUnits'] as num,
              ),
            for (final a in addons)
              FieldSpec(
                'extras.${a['key']}',
                '${a['name']} (${money((a['unitPriceVnd'] as num).toInt())})',
                kind: InputKind.integer,
                min: 0,
                max: a['maxQuantity'] as num? ?? 100000,
              ),
          ],
          save: (input) async => {
            'kind': 'SERVICE',
            if (slot['id'] != null) 'slotId': slot['id'] else ...slot,
            'offerId': offer['id'],
            'participants': input['participants'],
            'units': offer['pricingType'] == 'PER_UNIT' ? input['units'] : 1,
            if (input['dietaryNotes'] case final String notes
                when notes.isNotEmpty)
              'dietaryNotes': notes,
            'addons': [
              for (final a in addons)
                if ((object(input['extras'])[a['key']] as num? ?? 0) > 0)
                  {
                    'key': a['key'],
                    'quantity': object(input['extras'])[a['key']],
                  },
            ],
          },
        ),
      ),
    );
    if (selected != null && mounted && widget.api.epoch == epoch) {
      Navigator.pop(context, selected);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn ||
          !widget.api.isHousehold ||
          widget.api.epoch != epoch) {
        return const Scaffold(
          body: Center(
            child: Text('Phiên đã thay đổi. Mở lại yêu cầu sau khi đăng nhập.'),
          ),
        );
      }
      return buildPicker(context);
    },
  );
  Future<void> selectRange() async {
    final current = DateTimeRange(
      start: DateTime.parse(from.text),
      end: DateTime.parse(to.text),
    );
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099, 12, 31),
      initialDateRange: current,
      helpText: 'Chọn tối đa 93 ngày',
    );
    if (!mounted || picked == null) return;
    if (picked.duration.inDays >= 93) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Chọn khoảng thời gian tối đa 93 ngày.')),
      );
      return;
    }
    setState(() {
      from.text = calendarDay(picked.start);
      to.text = calendarDay(picked.end);
      page = 1;
      load();
    });
  }

  Widget buildPicker(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Chọn lịch phục vụ')),
    body: Column(
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          child: OutlinedButton.icon(
            onPressed: selectRange,
            icon: const Icon(Icons.date_range_outlined),
            label: Text(
              '${from.text.split('-').reversed.join('/')} – ${to.text.split('-').reversed.join('/')}',
            ),
          ),
        ),
        Expanded(
          child: FutureBuilder<Json>(
            future: future,
            builder: (context, s) {
              if (s.hasError) {
                return ErrorPanel(s.error!, retry: () => setState(load));
              }
              if (!s.hasData || s.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              final slots = records(s.data!['items'])
                  .where(
                    (slot) =>
                        slot['readinessStatus'] == 'CONFIRMED' &&
                        ((slot['visibility'] == 'PUBLIC' &&
                                slot['salesStatus'] == 'OPEN') ||
                            (slot['visibility'] == 'PRIVATE' &&
                                slot['salesStatus'] == 'CLOSED')),
                  )
                  .toList();
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (widget.allowPrivateTime && widget.original == null)
                    OutlinedButton.icon(
                      icon: const Icon(Icons.more_time),
                      label: const Text('Hẹn giờ riêng cho khách'),
                      onPressed: () async {
                        final draft = await pickPrivateTime(
                          context,
                          widget.service,
                          initial: DateTime.tryParse(from.text),
                        );
                        if (!mounted || draft == null) return;
                        final offer = await showModalBottomSheet<Json>(
                          context: context,
                          useSafeArea: true,
                          builder: (ctx) => ListView(
                            shrinkWrap: true,
                            children: [
                              const ListTile(
                                title: Text('Chọn cách tính tiền'),
                                subtitle: Text(
                                  'Chỉ giữ chỗ khi gửi phương án.',
                                ),
                              ),
                              for (final o in records(widget.service['offers']))
                                ListTile(
                                  title: Text('${o['name']}'),
                                  onTap: () => Navigator.pop(ctx, o),
                                ),
                            ],
                          ),
                        );
                        if (mounted && offer != null)
                          await choose(draft, offer);
                      },
                    ),
                  if (slots.isEmpty)
                    EmptyPanel(
                      widget.allowPrivateTime
                          ? 'Chưa có lịch sẵn. Hãy hẹn giờ riêng hoặc đổi ngày.'
                          : 'Chưa có buổi phù hợp. Hãy chọn khoảng ngày khác.',
                    ),
                  for (final slot in slots)
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${calendarTime(slot['startsAt'])} → ${calendarTime(slot['endsAt'])}',
                            ),
                            Text(
                              slot['visibility'] == 'PRIVATE'
                                  ? 'Lịch phát sinh'
                                  : 'Theo lịch đã mở',
                            ),
                            for (final offer in records(
                              widget.service['offers'],
                            ))
                              if (records(slot['offers']).any(
                                    (s) =>
                                        s['offerId'] == offer['id'] &&
                                        s['isEnabled'] == true,
                                  ) &&
                                  (widget.original == null ||
                                      offer['id'] ==
                                          widget.original!['offerId']))
                                TextButton(
                                  onPressed: () => choose(slot, offer),
                                  child: Text('Chọn ${offer['name']}'),
                                ),
                          ],
                        ),
                      ),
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
}
