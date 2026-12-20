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
      builder: (_) => DataForm(
        api: api,
        title: supplement ? 'Bổ sung dịch vụ đang phục vụ' : host ? 'Đề xuất điều chỉnh đơn' : 'Đề nghị đổi ngày / giờ',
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
  });
  final TourismApi api;
  final String requestId;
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
                ? 'Bạn đồng ý lịch, giá và điều kiện đã hiển thị. ${proposal['baseSetId'] == null ? 'Booking sẽ được xác nhận.' : 'Lịch cũ sẽ được thay bằng phương án này.'} Thu/hoàn tiền được ghi nhận riêng.'
                : 'Phần giữ cho phương án sẽ được giải phóng. Booking đã xác nhận trước đó vẫn giữ nguyên.',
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
      if (result['bookingId'] != null) {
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
        body: FutureBuilder<Json>(
          future: future,
          builder: (context, s) {
            if (s.hasError) {
              return ErrorPanel(s.error!, retry: () => setState(load));
            }
            if (!s.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            return ListView(
              padding: const EdgeInsets.all(16),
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
                for (final p in records(s.data!['items']))
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Phiên bản ${p['version']} · ${p['awaitingPayment'] == true ? (widget.host ? 'Chờ khách thanh toán' : 'Cần thanh toán chênh lệch') : p['status'] == 'SENT' ? (widget.host ? 'Chờ khách phản hồi' : 'Chờ bạn trả lời') : const {'ACCEPTED': 'Đã chấp nhận', 'REJECTED': 'Đã từ chối', 'SUPERSEDED': 'Đã có bản thay thế', 'WITHDRAWN': 'Đã rút', 'EXPIRED': 'Hết hạn', 'INVALIDATED': 'Không còn hiệu lực'}[p['status']] ?? p['status']}',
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
                            object(p['terms'])['inServiceSupplement'] != null ? 'Dịch vụ thêm' : 'Phương án đề xuất',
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
                            Text(delta > 0 ? 'Cần thanh toán thêm ${money(delta.toInt())}' :
                              delta < 0 ? 'Khoản giảm dự kiến ${money(-delta.toInt())}' : 'Giá giữ nguyên'),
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
                                  onPressed: busy || pending != null || p['awaitingPayment'] == true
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
                          if ((p['status'] == 'ACCEPTED'||p['awaitingPayment']==true) && p['bookingId'] != null)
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
                              child: Text(p['awaitingPayment']==true?'Mở đơn để xem khoản cần trả':'Xem đơn đã xác nhận'),
                            ),
                        ],
                      ),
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
  bool get change => widget.request['kind'] == 'BOOKING_CHANGE';
  bool get supplement => object(widget.request['preferences'])['scope']=='IN_SERVICE_SUPPLEMENT';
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
    terms.dispose();
    super.dispose();
  }

  void invalidate() {
    if (mounted && quote != null) setState(() => quote = null);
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
      }
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  Json input() => {
    'expectedRequestToken': widget.request['token'],
    'items': selected.map((r) => r['payload']).toList(),
    'terms': terms.text.trim(),
    if (change&&!supplement)
      'sourceItemIds': selected.map((r) => object(r['source'])['id']).toList(),
  };
  Future<void> preview() async {
    setState(() {
      busy = true;
      error = null;
      quote = null;
    });
    try {
      final result = await widget.api.request(
        'POST',
        '$base/quote',
        body: input(),
      );
      if (mounted && widget.api.epoch == epoch) {
        setState(() => quote = object(result['quote']));
      }
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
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
          title: Text(supplement ? 'Thêm dịch vụ trong chuyến' : change ? 'Phương án điều chỉnh' : 'Lập phương án phục vụ'),
        ),
        body: FutureBuilder<void>(
          future: loading,
          builder: (context, s) {
            if (s.hasError) {
              return ErrorPanel(
                s.error!,
                retry: () => setState(() => loading = load()),
              );
            }
            if (s.connectionState == ConnectionState.waiting) {
              return const Center(child: CircularProgressIndicator());
            }
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  supplement ? 'Chọn dịch vụ và khung giờ còn trống. Hạng mục đã đặt và xác thực đến được giữ nguyên.' : change
                      ? flexible
                            ? 'Có thể đổi lịch, số khách hoặc thêm và gỡ hạng mục. Chỗ cũ được giữ đến khi phương án mới có hiệu lực.'
                            : 'Chỉ đổi ngày/giờ. Mọi hạng mục và số lượng giữ nguyên. Lịch cũ vẫn chiếm chỗ tới khi khách đồng ý.'
                      : 'Chọn phòng và khung giờ đã chuẩn bị. Có thể dùng lịch PRIVATE đã xác nhận sẵn sàng trong Quản lý lịch.',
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
                                  : () => setState(() {
                                      selected.removeAt(index);
                                      quote = null;
                                    }),
                              icon: const Icon(Icons.delete_outline),
                            ),
                    ),
                  ),
                if (!change || flexible)
                  Wrap(
                    spacing: 8,
                    children: [
                      if (!supplement) OutlinedButton(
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
                FilledButton(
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
                  Text(
                    'Tổng mới ${money((quote!['totalVnd'] as num).toInt())}',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  if (quote!['additionalVnd'] case final num additional)
                    Text('Khách cần thanh toán thêm ${money(additional.toInt())}'),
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

class ProposalSlotPicker extends StatefulWidget {
  const ProposalSlotPicker({
    super.key,
    required this.api,
    required this.service,
    this.original,
    this.current,
    this.initialDate,
  });
  final TourismApi api;
  final Json service;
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
          action: 'Chọn khung giờ',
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
                max: a['maxQuantity'] as num,
              ),
          ],
          save: (input) async => {
            'kind': 'SERVICE',
            'slotId': slot['id'],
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
  Widget buildPicker(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Chọn lịch đã chuẩn bị')),
    body: Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              TextField(
                controller: from,
                decoration: const InputDecoration(
                  labelText: 'Từ ngày (YYYY-MM-DD)',
                ),
              ),
              TextField(
                controller: to,
                decoration: const InputDecoration(
                  labelText: 'Đến ngày (tối đa 93 ngày)',
                ),
              ),
              TextButton(
                onPressed: () => setState(() {
                  page = 1;
                  load();
                }),
                child: const Text('Tìm khung giờ'),
              ),
            ],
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
                  if (slots.isEmpty)
                    const EmptyPanel(
                      'Không có lịch sẵn sàng trong trang này. Hộ có thể chuẩn bị lịch mới ở mục Lịch và sức chứa.',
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
                                  ? 'Lịch riêng'
                                  : 'Lịch công khai',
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
