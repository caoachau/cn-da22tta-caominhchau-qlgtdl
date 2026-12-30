import 'package:flutter/material.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'bookings.dart' show PaymentInstructions, bookingKey;
import 'calendar.dart' show calendarTime;
import 'common.dart';
import 'realtime.dart';

const _path = '/households/me/cooperation';
const _labels = {
  'NOT_ACTIVATED': 'Chưa kích hoạt',
  'ACTIVE': 'Đang hoạt động',
  'EXPIRING': 'Sắp hết hạn',
  'EXPIRED': 'Hết hạn',
  'PAUSED': 'Tạm nghỉ',
  'SUSPENDED': 'Tạm đình chỉ',
  'TERMINATED': 'Đã chấm dứt',
};

class HostCooperationPage extends StatefulWidget {
  const HostCooperationPage({
    super.key,
    required this.api,
    this.accountOnly = false,
  });
  final TourismApi api;
  final bool accountOnly;

  @override
  State<HostCooperationPage> createState() => _HostCooperationPageState();
}

class _HostCooperationPageState extends State<HostCooperationPage>
    with RefreshOnChanges<HostCooperationPage> {
  Json data = {};
  bool loading = false;
  late final epoch = widget.api.epoch;
  final form = GlobalKey<FormState>();
  final bank = TextEditingController();
  final holder = TextEditingController();
  final account = TextEditingController();
  Object? error;
  int months = 1;
  String? invoiceKey;
  bool busy = false;
  bool editPayout = false;

  @override
  void initState() {
    super.initState();
    reload();
    watchChanges(
      widget.api,
      {'bookings', 'profiles'},
      reload,
      ready: () => !busy,
    );
  }

  @override
  void dispose() {
    bank.dispose();
    holder.dispose();
    account.dispose();
    super.dispose();
  }

  Future<void> reload() async {
    if (loading || epoch != widget.api.epoch) return;
    setState(() => loading = true);
    try {
      final fresh = await widget.api.request('GET', _path);
      if (mounted && epoch == widget.api.epoch) {
        setState(() {
          data = fresh;
          error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> submit(String method, String suffix, Json input) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api.request(method, '$_path/$suffix', body: input);
      if (suffix == 'invoices') invoiceKey = null;
      if (suffix == 'payout-account' && mounted) {
        editPayout = false;
        account.clear();
        bank.clear();
        holder.clear();
      }
      await reload();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget section(String title, List<Widget> children) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          ...children,
        ],
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    if (data.isEmpty) {
      return Scaffold(
        appBar: AppBar(
          title: Text(
            widget.accountOnly ? 'Tài khoản nhận tiền' : 'Hợp tác và gia hạn',
          ),
        ),
        body: error == null
            ? const Center(child: CircularProgressIndicator())
            : ErrorPanel(error!, retry: reload),
      );
    }
    final agreement = object(data['agreement']);
    final terms = object(data['terms']);
    final policy = object(data['policy']);
    final payout = object(data['payout']);
    final invoices = records(data['invoices']);
    final renewalNeeded =
        agreement.isEmpty ||
        (DateTime.tryParse(agreement['endsAt'].toString())
                ?.isBefore(DateTime.now()) ??
            true);
    final price = (policy['monthlyFeeVnd'] as num?)?.toInt() ?? 0;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.accountOnly ? 'Tài khoản nhận tiền' : 'Hợp tác và gia hạn',
        ),
        actions: [
          IconButton(
            onPressed: busy ? null : reload,
            tooltip: 'Tải lại',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (error != null) ErrorPanel(error!),
          if (!widget.accountOnly)
            section(
              data['source'] == 'PLATFORM_VERIFIED'
                  ? 'Nhận đặt chỗ qua Nếp.'
                  : _labels[data['status']] ?? 'Hợp tác',
              [
                Text(
                  data['acceptsBookings'] == true
                      ? 'Có thể nhận đơn trực tuyến.'
                      : 'Chưa thể nhận đơn trực tuyến mới.',
                ),
                if (data['paidThrough'] != null)
                  Text('Đã đóng phí đến ${calendarTime(data['paidThrough'])}'),
                if (agreement['endsAt'] != null)
                  Text('Thỏa thuận đến ${calendarTime(agreement['endsAt'])}'),
                if (price > 0)
                  Text(
                    '${money(price)}/tháng · Phí giao dịch ${(policy['transactionFeeBps'] as num) / 100}%',
                  ),
              ],
            ),
          if (!widget.accountOnly)
            section('Thỏa thuận hợp tác', [
              if (renewalNeeded) ...[
                Text(
                  (terms['body'] ?? 'Chưa có điều khoản đang hiệu lực.')
                      .toString(),
                ),
                if (terms.isNotEmpty)
                  FilledButton(
                    onPressed: busy
                        ? null
                        : () => submit('POST', 'agreement', {
                            'termsId': terms['id'],
                          }),
                    child: const Text('Chấp thuận thỏa thuận'),
                  ),
              ] else ...[
                Text('Đã chấp thuận ${calendarTime(agreement['acceptedAt'])}'),
                Text(agreement['body'].toString()),
              ],
            ]),
          if (data['source'] == 'PLATFORM_VERIFIED' ||
              (agreement.isNotEmpty && !renewalNeeded))
            section('Tài khoản nhận tiền', [
              if (payout.isNotEmpty) ...[
                Text('${payout['bank']} · •••• ${payout['last4']}'),
                if (payout['holder'] case final String holder) Text(holder),
                Text(
                  payout['supplementReason'] != null
                      ? 'Cần bổ sung thông tin'
                      : payout['verifiedAt'] == null
                      ? 'Chờ quản trị viên xác minh'
                      : 'Đã xác minh',
                ),
                if (payout['supplementReason'] case final String explanation)
                  Notice(explanation),
                TextButton(
                  onPressed: busy
                      ? null
                      : () => setState(() => editPayout = !editPayout),
                  child: Text(editPayout ? 'Đóng chỉnh sửa' :
                    payout['supplementReason'] != null ? 'Bổ sung thông tin' : 'Đổi tài khoản'),
                ),
              ],
              if (payout.isEmpty) const Text('Chưa thiết lập tài khoản nhận tiền.'),
              if (payout.isEmpty || editPayout)
                Form(
                  key: form,
                  child: Column(
                    children: [
                      TextFormField(
                        controller: bank,
                        decoration: const InputDecoration(
                          labelText: 'Ngân hàng',
                        ),
                        validator: (value) => (value?.trim().length ?? 0) < 2
                            ? 'Nhập tên ngân hàng'
                            : null,
                      ),
                      TextFormField(
                        controller: holder,
                        decoration: const InputDecoration(
                          labelText: 'Tên chủ tài khoản',
                        ),
                        validator: (value) => (value?.trim().length ?? 0) < 2
                            ? 'Nhập tên chủ tài khoản'
                            : null,
                      ),
                      TextFormField(
                        controller: account,
                        decoration: const InputDecoration(
                          labelText: 'Số tài khoản',
                        ),
                        keyboardType: TextInputType.number,
                        validator: (value) =>
                            RegExp(r'^\d{5,32}$').hasMatch(value?.trim() ?? '')
                            ? null
                            : 'Kiểm tra số tài khoản',
                      ),
                      FilledButton(
                        onPressed: busy
                            ? null
                            : () {
                                if (form.currentState!.validate()) {
                                  submit('PUT', 'payout-account', {
                                    'bank': bank.text.trim(),
                                    'holder': holder.text.trim(),
                                    'accountNumber': account.text.trim(),
                                  });
                                }
                              },
                        child: const Text('Gửi tài khoản để xác minh'),
                      ),
                    ],
                  ),
                ),
            ]),
          if (widget.accountOnly &&
              data['source'] != 'PLATFORM_VERIFIED' &&
              renewalNeeded)
            Card(
              child: ListTile(
                title: const Text('Cần chấp thuận thỏa thuận hợp tác'),
                subtitle: const Text(
                  'Hoàn tất hợp tác trước khi khai báo tài khoản nhận tiền.',
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () =>
                    Navigator.push<void>(
                      context,
                      MaterialPageRoute(
                        builder: (_) => HostCooperationPage(api: widget.api),
                      ),
                    ).then((_) {
                      if (mounted) reload();
                    }),
              ),
            ),
          if (!widget.accountOnly &&
              payout['verifiedAt'] != null &&
              !renewalNeeded &&
              !invoices.any((invoice) => invoice['status'] == 'OPEN'))
            section('Đóng phí định kỳ', [
              DropdownButtonFormField<int>(
                initialValue: months,
                decoration: const InputDecoration(labelText: 'Kỳ đóng phí'),
                items: [
                  for (final term in [1, 3, 6, 12])
                    DropdownMenuItem(
                      value: term,
                      child: Text('$term tháng · ${money(term * price)}'),
                    ),
                ],
                onChanged: busy
                    ? null
                    : (value) => setState(() {
                        months = value!;
                        invoiceKey = null;
                      }),
              ),
              FilledButton(
                onPressed: busy
                    ? null
                    : () => submit('POST', 'invoices', {
                        'months': months,
                        'idempotencyKey': invoiceKey ??= bookingKey(),
                      }),
                child: const Text('Tạo yêu cầu thanh toán'),
              ),
            ]),
          if (!widget.accountOnly && invoices.isNotEmpty)
            section('Lịch sử đóng phí', [
              for (final invoice in invoices) ...[
                Text(
                  '${invoice['months']} tháng · ${money(invoice['amountVnd'] as int)}',
                ),
                Text(switch (invoice['status']) {
                  'PAID' => 'Đã đóng phí',
                  'OPEN' => 'Chờ thanh toán',
                  _ => 'Đã hết hạn',
                }),
                if (invoice['status'] == 'OPEN') ...[
                  if (data['source'] != 'PLATFORM_VERIFIED')
                    const Text('Kỳ thử nghiệm. Vui lòng không chuyển tiền.'),
                  Text('Hạn thanh toán ${calendarTime(invoice['expiresAt'])}'),
                  PaymentInstructions(
                    data: object(invoice['instructions']),
                    reference: invoice['referenceCode'].toString(),
                    onRetry: reload,
                    paymentQr: invoice['paymentQrPng'] as String?,
                    amount:
                        (invoice['amountVnd'] as int) -
                        (invoice['appliedVnd'] as int),
                  ),
                ],
                const Divider(),
              ],
            ]),
        ],
      ),
    );
  }
}
