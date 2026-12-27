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

class HostCooperationEntry extends StatefulWidget {
  const HostCooperationEntry({super.key, required this.api});
  final TourismApi api;

  @override
  State<HostCooperationEntry> createState() => _HostCooperationEntryState();
}

class _HostCooperationEntryState extends State<HostCooperationEntry> {
  late Future<Json> current = widget.api.request('GET', _path);

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: current,
    builder: (context, snapshot) {
      final data = snapshot.data;
      if (data == null) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Panel(child: ListTile(
          contentPadding: EdgeInsets.zero,
          leading: const Icon(Icons.handshake_outlined),
          title: Text(data['source'] == 'PLATFORM_VERIFIED' ? 'Hợp tác và tài khoản nhận tiền' : 'Hợp tác và gia hạn'),
          subtitle: Text(data['source'] == 'PLATFORM_VERIFIED' ? object(data['payout'])['verifiedAt'] != null ? '?? x?c minh t?i kho?n nh?n ti?n' : 'Khai b?o t?i kho?n ?? nh?n gi?i ng?n' : _labels[data['status']] ?? ''),
          trailing: const Icon(Icons.chevron_right),
          onTap: () async {
            await Navigator.of(context).push(MaterialPageRoute<void>(
              builder: (_) => _HostCooperationPage(api: widget.api, initial: data),
            ));
            if (mounted) setState(() => current = widget.api.request('GET', _path));
          },
        )),
      );
    },
  );
}

class _HostCooperationPage extends StatefulWidget {
  const _HostCooperationPage({required this.api, required this.initial});
  final TourismApi api;
  final Json initial;

  @override
  State<_HostCooperationPage> createState() => _HostCooperationPageState();
}

class _HostCooperationPageState extends State<_HostCooperationPage>
    with RefreshOnChanges<_HostCooperationPage> {
  late Json data = widget.initial;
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
    watchChanges(widget.api, {'bookings', 'profiles'}, reload, ready: () => !busy);
  }

  @override
  void dispose() {
    bank.dispose();
    holder.dispose();
    account.dispose();
    super.dispose();
  }

  Future<void> reload() async {
    try {
      final fresh = await widget.api.request('GET', _path);
      if (mounted) setState(() { data = fresh; error = null; });
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  Future<void> submit(String method, String suffix, Json input) async {
    if (busy) return;
    setState(() { busy = true; error = null; });
    try {
      await widget.api.request(method, '$_path/$suffix', body: input);
      if (suffix == 'invoices') invoiceKey = null;
      if (suffix == 'payout-account') editPayout = false;
      await reload();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget section(String title, List<Widget> children) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Panel(child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [Text(title, style: Theme.of(context).textTheme.titleMedium), const SizedBox(height: 8), ...children],
    )),
  );

  @override
  Widget build(BuildContext context) {
    final agreement = object(data['agreement']);
    final terms = object(data['terms']);
    final policy = object(data['policy']);
    final payout = object(data['payout']);
    final invoices = records(data['invoices']);
    final renewalNeeded = agreement.isEmpty ||
        (DateTime.tryParse(agreement['endsAt'].toString())?.isBefore(DateTime.now()) ?? true);
    final price = (policy['monthlyFeeVnd'] as num?)?.toInt() ?? 0;
    return Scaffold(
      appBar: AppBar(title: const Text('Hợp tác và gia hạn'), actions: [
        IconButton(onPressed: busy ? null : reload, tooltip: 'Tải lại', icon: const Icon(Icons.refresh)),
      ]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (error != null) ErrorPanel(error!),
        section(data['source'] == 'PLATFORM_VERIFIED' ? 'Tài khoản nhận giải ngân' : _labels[data['status']] ?? 'Hợp tác', [
          Text(data['acceptsBookings'] == true ? 'Có thể nhận đơn trực tuyến.' : 'Chưa thể nhận đơn trực tuyến mới.'),
          if (data['paidThrough'] != null) Text('Đã đóng phí đến ${calendarTime(data['paidThrough'])}'),
          if (agreement['endsAt'] != null) Text('Thỏa thuận đến ${calendarTime(agreement['endsAt'])}'),
          if (price > 0) Text('${money(price)}/tháng · Phí giao dịch ${(policy['transactionFeeBps'] as num) / 100}%'),
        ]),
        section('Thỏa thuận hợp tác', [
          if (renewalNeeded) ...[
            Text((terms['body'] ?? 'Chưa có điều khoản đang hiệu lực.').toString()),
            if (terms.isNotEmpty) FilledButton(
              onPressed: busy ? null : () => submit('POST', 'agreement', {'termsId': terms['id']}),
              child: const Text('Chấp thuận thỏa thuận'),
            ),
          ] else ...[
            Text('Đã chấp thuận ${calendarTime(agreement['acceptedAt'])}'),
            Text(agreement['body'].toString()),
          ],
        ]),
        if (data['source'] == 'PLATFORM_VERIFIED' || (agreement.isNotEmpty && !renewalNeeded)) section('Tài khoản nhận tiền', [
          if (payout.isNotEmpty) ...[
            Text('${payout['bank']} · •••• ${payout['last4']}'),
            Text(payout['verifiedAt'] == null ? 'Chờ Admin xác minh' : 'Đã xác minh'),
            TextButton(onPressed: busy ? null : () => setState(() => editPayout = !editPayout),
              child: Text(editPayout ? 'Đóng chỉnh sửa' : 'Đổi tài khoản')),
          ],
          if (payout.isEmpty || editPayout) Form(
            key: form,
            child: Column(children: [
              TextFormField(controller: bank, decoration: const InputDecoration(labelText: 'Ngân hàng'),
                validator: (value) => (value?.trim().length ?? 0) < 2 ? 'Nhập tên ngân hàng' : null),
              TextFormField(controller: holder, decoration: const InputDecoration(labelText: 'Tên chủ tài khoản'),
                validator: (value) => (value?.trim().length ?? 0) < 2 ? 'Nhập tên chủ tài khoản' : null),
              TextFormField(controller: account, decoration: const InputDecoration(labelText: 'Số tài khoản'),
                keyboardType: TextInputType.number,
                validator: (value) => RegExp(r'^\d{5,32}$').hasMatch(value?.trim() ?? '') ? null : 'Kiểm tra số tài khoản'),
              FilledButton(onPressed: busy ? null : () {
                if (form.currentState!.validate()) {
                  submit('PUT', 'payout-account', {'bank': bank.text.trim(), 'holder': holder.text.trim(), 'accountNumber': account.text.trim()});
                }
              }, child: const Text('Gửi tài khoản để xác minh')),
            ]),
          ),
        ]),
        if (payout['verifiedAt'] != null && !renewalNeeded && !invoices.any((invoice) => invoice['status'] == 'OPEN'))
          section('Đóng phí định kỳ', [
            DropdownButtonFormField<int>(initialValue: months, decoration: const InputDecoration(labelText: 'Kỳ đóng phí'),
              items: [for (final term in [1, 3, 6, 12]) DropdownMenuItem(value: term, child: Text('$term tháng · ${money(term * price)}'))],
              onChanged: busy ? null : (value) => setState(() { months = value!; invoiceKey = null; })),
            FilledButton(onPressed: busy ? null : () => submit('POST', 'invoices',
              {'months': months, 'idempotencyKey': invoiceKey ??= bookingKey()}), child: const Text('Tạo yêu cầu thanh toán')),
          ]),
        if (invoices.isNotEmpty) section('Lịch sử đóng phí', [
          for (final invoice in invoices) ...[
            Text('${invoice['months']} tháng · ${money(invoice['amountVnd'] as int)}'),
            Text(switch (invoice['status']) {'PAID' => 'Đã đóng phí', 'OPEN' => 'Chờ thanh toán', _ => 'Đã hết hạn'}),
            if (invoice['status'] == 'OPEN') ...[
              if (data['source'] != 'PLATFORM_VERIFIED')
                const Text('Kỳ thử nghiệm. Vui lòng không chuyển tiền.'),
              Text('Hạn thanh toán ${calendarTime(invoice['expiresAt'])}'),
              PaymentInstructions(data: object(invoice['instructions']), reference: invoice['referenceCode'].toString(),
                compact: data['source'] == 'PLATFORM_VERIFIED', paymentQr: invoice['paymentQrPng'] as String?,
                amount: (invoice['amountVnd'] as int) - (invoice['appliedVnd'] as int)),
            ],
            const Divider(),
          ],
        ]),
      ]),
    );
  }
}
