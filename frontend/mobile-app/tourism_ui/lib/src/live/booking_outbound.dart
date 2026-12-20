import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'calendar.dart' show calendarTime;
import 'common.dart';
import 'realtime.dart';

int number(dynamic value) =>
    value is num ? value.toInt() : int.tryParse('$value') ?? 0;

const outboundLabels = {
  'READY': 'Chờ xử lý',
  'EXECUTING': 'Đang xử lý',
  'RECONCILING': 'Chờ đối soát',
  'BLOCKED': 'Tạm khóa',
  'UNKNOWN': 'Đang xác minh kết quả',
  'MISMATCH': 'Đang kiểm tra sai lệch',
  'FAILED': 'Chưa chuyển được',
  'CANCELLED': 'Đã hủy lệnh',
  'COMPLETED': 'Đã đối soát mô phỏng',
};

const _refundReasons = {
  'CUSTOMER': 'Hủy theo yêu cầu của khách',
  'HOUSEHOLD': 'Hộ dân hủy đơn',
  'NO_SHOW': 'Kết quả xác minh khách vắng mặt',
  'HOLD_EXPIRED': 'Đơn hết hạn giữ chỗ',
  'DISPUTE': 'Kết quả xử lý phản ánh',
  'SERVICE_OUTCOME': 'Kết quả phục vụ từng hạng mục',
  'ADJUSTMENT': 'Chênh lệch do thay đổi đơn',
  'UNALLOCATED': 'Khoản chuyển thừa hoặc đến muộn',
  'BALANCE_EXPIRED': 'Hết hạn trả phần còn lại',
  'PLATFORM_REFUND': 'Kết quả xác minh trách nhiệm nền tảng',
};

class BookingOutboundPanel extends StatefulWidget {
  const BookingOutboundPanel({
    super.key,
    required this.api,
    required this.bookingId,
    required this.data,
    required this.host,
    required this.reload,
  });

  final TourismApi api;
  final String bookingId;
  final Json data;
  final bool host;
  final Future<void> Function() reload;

  @override
  State<BookingOutboundPanel> createState() => _BookingOutboundPanelState();
}

class _BookingOutboundPanelState extends State<BookingOutboundPanel> {
  bool busy = false;
  Object? error;
  Json? debtClaim;

  String get offsetPath => '/households/me/bookings/${widget.bookingId}/debt/offset-consent';

  Future<void> offsetDecision(String action, {String? earningId}) async {
    final labels = {'DECLINE':'Từ chối bù trừ','REVOKE':'Thu hồi chấp thuận','REPORT':'Báo sai lệch công nợ'};
    final title = labels[action]!;
    final form = await Navigator.of(context).push<Json>(MaterialPageRoute(builder: (_) => DataForm(
      api: widget.api,
      title: title,
      action: title,
      description: 'Hệ thống chỉ thay đổi quyền sử dụng chấp thuận chưa thực hiện. Lịch sử bù trừ đã ghi được giữ nguyên.',
      fields: [
        if(earningId==null&&action!='REPORT')
          const FieldSpec('earningBookingId','Mã đơn được đề nghị bù trừ',required:true),
        const FieldSpec('reason','Lý do',kind:InputKind.paragraph,required:true,maxLength:2000),
      ],
      save:(input) {
        final raw=(earningId??input['earningBookingId'])?.toString().trim().toUpperCase();
        final normalized=raw?.replaceFirst(RegExp(r'^DC-'),'').replaceFirst(RegExp(r'^0+'),'');
        return widget.api.request('POST','$offsetPath/action',body:{
          'action':action,'reason':input['reason'],
          if(normalized!=null&&normalized.isNotEmpty) 'earningBookingId':normalized,
        });
      },
    )));
    if(mounted&&form!=null)await widget.reload();
  }

  Future<void> manageOffsets() async {
    try {
      final data=await widget.api.request('GET',offsetPath);
      if(!mounted)return;
      final choice=await showDialog<String>(context:context,builder:(dialog)=>SimpleDialog(
        title:const Text('Chấp thuận bù trừ đã gửi'),
        children:[
          if(records(data['items']).isEmpty)
            const Padding(padding:EdgeInsets.all(16),child:Text('Chưa có chấp thuận bù trừ.')),
          for (final item in records(data['items']))
            ListTile(
              title:Text('Đơn DC-${item['earningBookingId'].toString().padLeft(6,'0')} · ${money(number(item['amountVnd']))}'),
              subtitle:Text(const {'ACTIVE':'Đã đồng ý','USED':'Đã thực hiện','REVOKED':'Đã thu hồi','DECLINED':'Đã từ chối','REPORTED':'Đang kiểm tra sai lệch'}[item['status']]??''),
              trailing: ['ACTIVE','REPORTED'].contains(item['status'])
                ? TextButton(onPressed:()=>Navigator.pop(dialog,item['earningBookingId'].toString()),child:const Text('Thu hồi'))
                : null,
            ),
          TextButton(onPressed:()=>Navigator.pop(dialog),child:const Text('Đóng')),
        ],
      ));
      if(mounted&&choice!=null)await offsetDecision('REVOKE',earningId:choice);
    } catch(failure) {
      if(mounted)setState(()=>error=failure);
    }
  }

  Future<void> send(
    String method,
    String path,
    Json body, {
    bool debt = false,
  }) async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request(method, path, body: body);
      if (mounted && debt) setState(() => debtClaim = result);
      await widget.reload();
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> submitRecipient() async {
    final result = await showDialog<Json>(
      context: context,
      builder: (_) => const _RefundRecipientDialog(),
    );
    if (!mounted || result == null) return;
    await send('PUT', '/bookings/${widget.bookingId}/refund-recipient', result);
  }

  Future<void> showStatement() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final base = widget.host ? '/households/me/bookings' : '/bookings';
      final data = await widget.api.request(
        'GET',
        '$base/${widget.bookingId}/finance-statement',
      );
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (_) => _StatementDialog(data),
      );
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> consentOffset(int debt) async {
    final form = GlobalKey<FormState>();
    final agreement = <String, dynamic>{};
    String cleanId(String value) => value
        .trim()
        .toUpperCase()
        .replaceFirst(RegExp(r'^DC-'), '')
        .replaceFirst(RegExp(r'^0+'), '');
    final result = await showDialog<Json>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Đồng ý bù trừ công nợ'),
        content: SingleChildScrollView(
          child: Form(
            key: form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  decoration: const InputDecoration(
                    labelText: 'Mã đơn có tiền được hưởng',
                    hintText: 'DC-000123',
                  ),
                  validator: (value) =>
                      RegExp(r'^[1-9][0-9]{0,19}$')
                          .hasMatch(cleanId(value ?? ''))
                      ? null
                      : 'Nhập mã đơn hợp lệ',
                  onSaved: (value) =>
                      agreement['earningBookingId'] = cleanId(value!),
                ),
                TextFormField(
                  decoration: const InputDecoration(
                    labelText: 'Số tiền đồng ý bù trừ (đồng)',
                  ),
                  keyboardType: TextInputType.number,
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  validator: (value) =>
                      number(value) > 0 && number(value) <= debt
                      ? null
                      : 'Nhập số tiền trong phạm vi công nợ',
                  onSaved: (value) => agreement['amountVnd'] = number(value),
                ),
                TextFormField(
                  decoration: const InputDecoration(labelText: 'Căn cứ đồng ý'),
                  maxLength: 2000,
                  validator: (value) => (value?.trim().length ?? 0) >= 5
                      ? null
                      : 'Nhập ít nhất 5 ký tự',
                  onSaved: (value) => agreement['reason'] = value!.trim(),
                ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Đóng'),
          ),
          FilledButton(
            onPressed: () {
              if (!form.currentState!.validate()) return;
              form.currentState!.save();
              Navigator.of(context).pop(agreement);
            },
            child: const Text('Tôi đồng ý bù trừ'),
          ),
        ],
      ),
    );
    if (!mounted || result == null) return;
    await send(
      'POST',
      '/households/me/bookings/${widget.bookingId}/debt/offset-consent',
      result,
    );
    if (mounted && error == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Đã ghi nhận đồng ý bù trừ')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final view = widget.data, target = object(view['refundRecipient']);
    final settlement = object(view['settlement']);
    final orders = records(view['orders']);
    final refund = number(view['refundVnd']),
        refundPaid = number(view['refundPaidVnd']);
    final debt = number(view['debtVnd']);
    final activeRefunds = orders.where(
      (order) =>
          order['kind'] == 'REFUND' &&
          !['COMPLETED', 'CANCELLED', 'FAILED'].contains(order['status']),
    );
    final awaitingReconciliation = activeRefunds.any(
      (order) =>
          ['RECONCILING', 'UNKNOWN', 'MISMATCH'].contains(order['status']),
    );
    final refundStep = refundPaid >= refund
        ? 6
        : awaitingReconciliation
        ? 5
        : target['verifiedAt'] != null
        ? 4
        : 3;
    if (!widget.host && refund == 0) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (error != null) ErrorPanel(error!),
          OutlinedButton.icon(
            onPressed: busy ? null : showStatement,
            icon: const Icon(Icons.receipt_long_outlined),
            label: const Text('Chứng từ của đơn'),
          ),
        ],
      );
    }
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            widget.host ? 'Quyết toán của đơn' : 'Khoản hoàn của bạn',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 8),
          const Text('Số liệu mô phỏng'),
          if (widget.host) ...[
            _AmountLine(
              'Chờ hoàn thành hoặc quyết toán',
              number(view['pendingVnd']),
            ),
            _AmountLine('Đủ điều kiện giải ngân', number(view['payoutDueVnd'])),
            _AmountLine(
              'Đã dành để giải ngân',
              number(view['payoutReservedVnd']),
            ),
            _AmountLine('Đã giải ngân mô phỏng', number(view['payoutSentVnd'])),
            if (settlement.isNotEmpty) ...[
              _AmountLine(
                'Giá trị dịch vụ trước phí',
                number(settlement['serviceVnd']),
              ),
              _AmountLine('Phí giao dịch', number(settlement['feeVnd'])),
            ],
            if (number(view['disputedVnd']) > 0)
              _AmountLine('Đang tranh chấp', number(view['disputedVnd'])),
            if (debt > 0) ...[
              _AmountLine('Công nợ phải hoàn trả', debt),
              OutlinedButton(
                onPressed: busy
                    ? null
                    : () => send(
                        'POST',
                        '/households/me/bookings/${widget.bookingId}/debt/payment-claim',
                        {},
                        debt: true,
                      ),
                child: const Text('Lấy mã thanh toán thử'),
              ),
              TextButton(
                onPressed: busy ? null : () => consentOffset(debt),
                child: const Text('Đồng ý bù vào một đơn khác'),
              ),
              Wrap(spacing:8,children:[
                TextButton(onPressed:busy?null:manageOffsets,child:const Text('Chấp thuận đã gửi')),
                TextButton(onPressed:busy?null:()=>offsetDecision('DECLINE'),child:const Text('Từ chối bù trừ')),
                TextButton(onPressed:busy?null:()=>offsetDecision('REPORT'),child:const Text('Báo sai lệch')),
              ]),
            ],
            if (debtClaim case final claim? when debt > 0) ...[
              SelectableText('Mã thanh toán thử ${claim['referenceCode']}'),
              Text('Hạn ${calendarTime(claim['expiresAt'])}'),
              TextButton.icon(
                onPressed: () => Clipboard.setData(
                  ClipboardData(text: claim['referenceCode'].toString()),
                ),
                icon: const Icon(Icons.copy),
                label: const Text('Sao chép mã'),
              ),
            ],
          ],
          if (refund > 0) ...[
            _AmountLine('Khoản được hoàn', refund),
            _AmountLine('Đã hoàn mô phỏng', refundPaid),
            if (!widget.host) _RefundProgress(refundStep),
            if (!widget.host &&
                activeRefunds.any(
                  (order) => [
                    'UNKNOWN',
                    'MISMATCH',
                    'BLOCKED',
                  ].contains(order['status']),
                ))
              const Text(
                'Nếp đang xác minh kết quả. Khoản này chưa được xác nhận đã hoàn.',
              ),
            if (!widget.host)
              for (final cause in (view['refundReasons'] as List? ?? const []))
                if (_refundReasons[cause] case final label?) Text(label),
            if (number(view['refundUnfundedVnd']) > 0)
              Text(
                widget.host
                    ? 'Đang bổ sung nguồn hoàn'
                    : 'Nếp đang xử lý khoản hoàn còn lại.',
              ),
            if (!widget.host && refund > refundPaid) ...[
              if (target.isNotEmpty)
                Text(
                  'Tài khoản kết thúc bằng ${target['last4']} · '
                  '${target['verifiedAt'] == null ? 'Chờ xác minh' : 'Đã xác minh'}',
                ),
              if (!orders.any(
                (order) => [
                  'EXECUTING',
                  'RECONCILING',
                  'UNKNOWN',
                  'MISMATCH',
                ].contains(order['status']),
              ))
                OutlinedButton(
                  onPressed: busy ? null : submitRecipient,
                  child: Text(
                    target.isEmpty
                        ? 'Gửi tài khoản nhận hoàn'
                        : 'Cập nhật tài khoản nhận hoàn',
                  ),
                ),
            ],
          ],
          for (final order in orders) ...[
            const Divider(),
            Text(
              '${order['kind'] == 'PAYOUT' ? 'Giải ngân' : 'Hoàn tiền'} · ${money(number(order['amountVnd']))}',
            ),
            Text(outboundLabels[order['status']] ?? 'Đang xử lý'),
            if (!['COMPLETED', 'CANCELLED', 'FAILED'].contains(order['status']))
              Text('Hạn dự kiến ${calendarTime(order['dueAt'])}'),
            SelectableText(order['code'].toString()),
          ],
          if (error != null) ErrorPanel(error!),
          OutlinedButton.icon(
            onPressed: busy ? null : showStatement,
            icon: const Icon(Icons.receipt_long_outlined),
            label: const Text('Chứng từ của đơn'),
          ),
        ],
      ),
    );
  }
}

class _RefundProgress extends StatelessWidget {
  const _RefundProgress(this.step);
  final int step;
  static const steps = [
    'Tiếp nhận',
    'Xác định khoản hoàn',
    'Xác minh người nhận',
    'Chờ thực hiện',
    'Chờ đối soát',
    'Hoàn tất',
  ];

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      LinearProgressIndicator(
        value: step / steps.length,
        semanticsLabel: 'Bước $step trên ${steps.length}',
      ),
      for (final (index, label) in steps.indexed)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Row(
            children: [
              Icon(
                index + 1 < step || step == steps.length
                    ? Icons.check_circle_outline
                    : index + 1 == step
                    ? Icons.radio_button_checked
                    : Icons.radio_button_off,
                size: 17,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label,
                  style: index + 1 == step
                      ? const TextStyle(fontWeight: FontWeight.w700)
                      : null,
                ),
              ),
            ],
          ),
        ),
    ],
  );
}

class _StatementDialog extends StatefulWidget {
  const _StatementDialog(this.data);
  final Json data;
  @override
  State<_StatementDialog> createState() => _StatementDialogState();
}

class _StatementDialogState extends State<_StatementDialog> {
  Object? error;
  bool saving = false;
  String csvTime(dynamic value) {
    final utc = DateTime.tryParse(value?.toString() ?? '')?.toUtc();
    return utc == null ? '' : utc.add(const Duration(hours: 7))
        .toIso8601String().replaceFirst('Z', '+07:00');
  }
  String cell(dynamic value) {
    var text = '${value ?? ''}';
    if (RegExp(r'^\s*[+=@-]').hasMatch(text) &&
        !RegExp(r'^-?\d+$').hasMatch(text)) {
      text = "'$text";
    }
    return '"${text.replaceAll('"', '""')}"';
  }

  Future<void> save() async {
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final data = widget.data;
      final rows = <List<dynamic>>[
        [
          'booking',
          'source',
          'statement',
          'subject',
          'kind',
          'kindLabel',
          'reference',
          'at',
          'timeLabel',
          'basisAt',
          'reconciledAt',
          'status',
          'amountVnd',
          'appliedVnd',
        ],
        for (final row in records(data['rows']))
          [
            data['reference'],
            data['source'],
            data['label'],
            data['subject'],
            row['kind'],
            row['kindLabel'],
            row['reference'],
            csvTime(row['at']),
            row['timeLabel'],
            csvTime(row['basisAt']),
            csvTime(row['reconciledAt']),
            row['status'],
            row['amountVnd'],
            row['appliedVnd'],
          ],
      ];
      await FilePicker.saveFile(
        fileName: 'nep-${data['reference']}.csv',
        bytes: Uint8List.fromList(
          utf8.encode(
            '\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n',
          ),
        ),
      );
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text('Chứng từ ${widget.data['reference']}'),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(widget.data['label'].toString()),
          if (records(widget.data['rows']).isEmpty)
            const Text('Chưa có khoản tài chính được ghi nhận.'),
          for (final row in records(widget.data['rows'])) ...[
            const Divider(),
            Text('${row['kindLabel'] ?? row['kind']} · ${money(number(row['amountVnd']))}'),
            Text('${row['reference']} · ${row['timeLabel'] ?? 'Thời điểm'} ${calendarTime(row['at'])}'),
            if(row['basisAt']!=null) Text('Căn cứ tính hoàn ${calendarTime(row['basisAt'])}'),
            if(row['reconciledAt']!=null) Text('Đã đối soát lúc ${calendarTime(row['reconciledAt'])}'),
          ],
          if (error != null) ErrorPanel(error!),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.of(context).pop(),
        child: const Text('Đóng'),
      ),
      FilledButton(
        onPressed: saving ? null : save,
        child: const Text('Tải bảng kê CSV'),
      ),
    ],
  );
}

class _AmountLine extends StatelessWidget {
  const _AmountLine(this.label, this.amount);
  final String label;
  final int amount;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      children: [
        Expanded(child: Text(label)),
        Text(
          money(amount),
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ],
    ),
  );
}

class HostOutboundEntry extends StatefulWidget {
  const HostOutboundEntry({
    super.key,
    required this.api,
    required this.openBooking,
  });
  final TourismApi api;
  final Widget Function(String) openBooking;

  @override
  State<HostOutboundEntry> createState() => _HostOutboundEntryState();
}

class _HostOutboundEntryState extends State<HostOutboundEntry> {
  static const path = '/households/me/finance/outbound';
  late Future<Json> current = widget.api.request('GET', path);

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: current,
    builder: (context, snapshot) {
      if (snapshot.data case final data?) {
        return Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Panel(
            child: ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.account_balance_wallet_outlined),
              title: const Text('Tài chính và giải ngân'),
              subtitle: Text(
                'Chờ giải ngân ${money(number(data['payoutDueVnd']))}',
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () async {
                await Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => _HostOutboundPage(
                      api: widget.api,
                      initial: data,
                      openBooking: widget.openBooking,
                    ),
                  ),
                );
                if (mounted) {
                  setState(() => current = widget.api.request('GET', path));
                }
              },
            ),
          ),
        );
      }
      return const SizedBox.shrink();
    },
  );
}

class _HostOutboundPage extends StatefulWidget {
  const _HostOutboundPage({
    required this.api,
    required this.initial,
    required this.openBooking,
  });
  final TourismApi api;
  final Json initial;
  final Widget Function(String) openBooking;
  @override
  State<_HostOutboundPage> createState() => _HostOutboundPageState();
}

class _HostOutboundPageState extends State<_HostOutboundPage>
    with RefreshOnChanges<_HostOutboundPage> {
  late Json data = widget.initial;
  Object? error;
  DateTimeRange? orderRange;
  final List<String> previous = [];
  bool loading = false;
  @override
  void initState() {
    super.initState();
    watchChanges(widget.api, {'bookings'}, reload);
  }

  Future<void> reload() async {
    if (loading) return;
    setState(() => loading = true);
    try {
      final cursor = previous.lastOrNull;
      final range = orderRange;
      final refreshed = await widget.api.request(
        'GET',
        _HostOutboundEntryState.path,
        query: {
          'before': ?cursor,
          if (range != null) 'from': dateKey(range.start),
          if (range != null) 'to': dateKey(range.end),
        },
      );
      if (mounted) {
        setState(() {
          data = refreshed;
          error = null;
        });
      }
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> filterOrders() async {
    final now = DateTime.now().toUtc().add(const Duration(hours: 7));
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2020),
      lastDate: DateTime(now.year, now.month, now.day),
      initialDateRange: orderRange,
      helpText: 'Chọn khoảng ngày lập lệnh',
    );
    if (mounted && picked != null) {
      setState(() {orderRange = picked;previous.clear();});
      await reload();
    }
  }

  String orderDate(DateTime date) => '${date.day}/${date.month}/${date.year}';
  String dateKey(DateTime date) => date.toIso8601String().substring(0, 10);

  @override
  Widget build(BuildContext context) {
    final orders = records(data['orders']);
    return Scaffold(
      appBar: AppBar(title: const Text('Tài chính và giải ngân')),
      body: RefreshIndicator(
        onRefresh: reload,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text('Số dư trên Nếp. tại ${calendarTime(data['asOf'])} · Mô phỏng'),
            if (error != null) ErrorPanel(error!),
            Panel(
              child: Column(
                children: [
                  for (final entry in const {
                    'pendingServiceVnd': 'Chờ phục vụ xong',
                    'pendingSettlementVnd': 'Chờ quyết toán',
                    'payoutDueVnd': 'Đủ điều kiện giải ngân',
                    'payoutReservedVnd': 'Đã dành để giải ngân',
                    'payoutSentVnd': 'Đã nhận mô phỏng',
                    'disputedVnd': 'Đang tranh chấp',
                    'feeVnd': 'Phí giao dịch',
                    'debtVnd': 'Công nợ cần hoàn trả',
                  }.entries)
                    _AmountLine(entry.value, number(data[entry.key])),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Text(
              'Bảng kê giải ngân',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const Text(
              'Lọc theo ngày lập lệnh. Giờ Việt Nam.',
            ),
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: loading?null:filterOrders,
                  icon: const Icon(Icons.date_range_outlined),
                  label: Text(switch (orderRange) {
                    final range? =>
                      '${orderDate(range.start)} – ${orderDate(range.end)}',
                    null => 'Chọn khoảng ngày',
                  }),
                ),
                if (orderRange != null)
                  TextButton(
                    onPressed: loading?null:() {
                      setState(() {orderRange = null;previous.clear();});
                      reload();
                    },
                    child: const Text('Bỏ lọc'),
                  ),
              ],
            ),
            if (loading) const LinearProgressIndicator(),
            if (!loading && orders.isEmpty)
              Text(
                orderRange == null
                    ? 'Chưa có lệnh giải ngân.'
                    : 'Khoảng ngày này chưa có lệnh giải ngân.',
              ),
            for (final order in loading?const <Json>[]:orders)
              Panel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      '${money(number(order['amountVnd']))} · ${outboundLabels[order['status']] ?? 'Đang xử lý'}',
                    ),
                    Text(order['code'].toString()),
                    Text('Lập ngày ${calendarTime(order['createdAt'])}'),
                    if (![
                      'COMPLETED',
                      'CANCELLED',
                      'FAILED',
                    ].contains(order['status']))
                      Text('Hạn ${calendarTime(order['dueAt'])}'),
                    for (final line in records(order['lines']))
                      ExpansionTile(
                        tilePadding: EdgeInsets.zero,
                        title: Text('Đơn DC-${line['bookingId'].toString().padLeft(6, '0')}'),
                        subtitle: Text('Trong lệnh ${money(number(line['amountVnd']))}'),
                        children: [
                          _AmountLine('Giá trị trước phí',number(line['grossVnd'])),
                          _AmountLine('Phí giao dịch',number(line['feeVnd'])),
                          _AmountLine('Thay đổi so với quyết toán đầu',number(line['adjustmentVnd'])),
                          _AmountLine('Đã bù trừ trước khi lập lệnh',number(line['offsetVnd'])),
                          _AmountLine('Thực nhận mô phỏng',number(line['receivedVnd'])),
                          TextButton(onPressed:()=>Navigator.of(context).push(MaterialPageRoute<void>(
                            builder:(_)=>widget.openBooking('${line['bookingId']}'))),child:const Text('Mở chi tiết đơn')),
                        ],
                      ),
                  ],
                ),
              ),
            if(previous.isNotEmpty||data['nextBefore']!=null)
              Wrap(spacing:8,children:[
                if(previous.isNotEmpty)
                  OutlinedButton(onPressed:loading?null:(){
                    setState(previous.removeLast);
                    reload();
                  },child:const Text('Trang trước')),
                if(data['nextBefore']!=null)
                  OutlinedButton(onPressed:loading?null:(){
                    setState(()=>previous.add(data['nextBefore'].toString()));
                    reload();
                  },child:const Text('Trang sau')),
              ]),
          ],
        ),
      ),
    );
  }
}

class _RefundRecipientDialog extends StatefulWidget {
  const _RefundRecipientDialog();
  @override
  State<_RefundRecipientDialog> createState() => _RefundRecipientDialogState();
}

class _RefundRecipientDialogState extends State<_RefundRecipientDialog> {
  final form = GlobalKey<FormState>();
  final details = <String, String>{};

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Tài khoản nhận hoàn'),
    content: SingleChildScrollView(
      child: Form(
        key: form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final entry in const {
              'bank': 'Ngân hàng',
              'holder': 'Tên chủ tài khoản',
              'accountNumber': 'Số tài khoản',
            }.entries)
              TextFormField(
                decoration: InputDecoration(labelText: entry.value),
                maxLength: {
                  'bank': 60,
                  'holder': 100,
                  'accountNumber': 32,
                }[entry.key],
                keyboardType: entry.key == 'accountNumber'
                    ? TextInputType.number
                    : TextInputType.text,
                inputFormatters: entry.key == 'accountNumber'
                    ? [FilteringTextInputFormatter.digitsOnly]
                    : null,
                validator: (value) =>
                    (value?.trim().length ?? 0) <
                        (entry.key == 'accountNumber' ? 5 : 2)
                    ? 'Điền ${entry.value.toLowerCase()}'
                    : null,
                onSaved: (value) => details[entry.key] = value!.trim(),
              ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.of(context).pop(),
        child: const Text('Đóng'),
      ),
      FilledButton(
        onPressed: () {
          if (!form.currentState!.validate()) return;
          form.currentState!.save();
          Navigator.of(context).pop(details);
        },
        child: const Text('Gửi để xác minh'),
      ),
    ],
  );
}
