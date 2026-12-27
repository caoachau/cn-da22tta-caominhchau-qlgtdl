import 'package:flutter/material.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'calendar.dart' show calendarTime;
import 'common.dart';
import 'realtime.dart';

const _path = '/households/me/finance/vouchers';

class HostVouchersEntry extends StatefulWidget {
  const HostVouchersEntry({super.key, required this.api});
  final TourismApi api;
  @override
  State<HostVouchersEntry> createState() => _HostVouchersEntryState();
}

class _HostVouchersEntryState extends State<HostVouchersEntry> with RefreshOnChanges {
  late Future<Json> data = widget.api.request('GET', _path);
  @override
  void initState() {
    super.initState();
    watchChanges(widget.api, {'bookings'}, () {
      setState(() => data = widget.api.request('GET', _path));
    });
  }
  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: data,
    builder: (context, snapshot) {
      if (!snapshot.hasData) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Panel(
          child: ListTile(
            leading: const Icon(Icons.local_offer_outlined),
            title: const Text('Mã ưu đãi của hộ'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) =>
                    _HostVouchersPage(api: widget.api, initial: snapshot.data!),
              ),
            ),
          ),
        ),
      );
    },
  );
}

class _HostVouchersPage extends StatefulWidget {
  const _HostVouchersPage({required this.api, required this.initial});
  final TourismApi api;
  final Json initial;
  @override
  State<_HostVouchersPage> createState() => _HostVouchersPageState();
}

class _HostVouchersPageState extends State<_HostVouchersPage> {
  late Json data = widget.initial;
  Object? error;
  bool busy = false;

  Future<void> edit() async {
    final input = await showDialog<Json>(
      context: context,
      builder: (_) => const _VoucherForm(),
    );
    if (input == null || !mounted) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api.request('POST', _path, body: input);
      await reload();
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> reload() async {
    try {
      final fresh = await widget.api.request('GET', _path);
      if (mounted) {
        setState(() {
          data = fresh;
          error = null;
        });
      }
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Mã ưu đãi của hộ')),
    body: RefreshIndicator(
      onRefresh: reload,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (error != null) ErrorPanel(error!),
          FilledButton.icon(
            onPressed: busy ? null : edit,
            icon: const Icon(Icons.add),
            label: const Text('Tạo mã ưu đãi'),
          ),
          const Notice('Hộ chịu phần giảm giá cho khách. Ngân sách là tổng mức giảm tối đa của chương trình. Khách nhập mã trong giỏ trước khi đặt. Lượt sử dụng được tính khi đơn xác nhận; đơn hết hạn trước đó sẽ trả lại lượt.'),
          if (records(data['items']).isEmpty)
            const EmptyPanel('Hộ chưa có mã ưu đãi.'),
          for (final entry in records(data['items']))
            Panel(
              child: ListTile(
                title: SelectableText(entry['code'].toString()),
                subtitle: Text(
                  '${entry['kind'] == 'PERCENT' ? '${entry['value']}%' : money(entry['value'] as int)} · Tối đa ${entry['useLimit']} lượt\n'
                  'Ngân sách ${money(entry['budgetVnd'] as int)} · Hết hạn ${calendarTime(entry['endsAt'])}',
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

class _VoucherForm extends StatefulWidget {
  const _VoucherForm();
  @override
  State<_VoucherForm> createState() => _VoucherFormState();
}

class _VoucherFormState extends State<_VoucherForm> {
  final form = GlobalKey<FormState>();
  final values = <String, dynamic>{};
  String kind = 'FIXED';
  late DateTime from = DateUtils.dateOnly(DateTime.now()),
      to = from.add(const Duration(days: 7));

  Future<void> choose(bool start) async {
    final result = await showDatePicker(
      context: context,
      firstDate: DateUtils.dateOnly(DateTime.now()),
      lastDate: DateTime(DateTime.now().year + 2),
      initialDate: start ? from : to,
    );
    if (result != null && mounted) {
      setState(() {
        if (start) {
          from = result;
          if (to.isBefore(from)) to = from;
        } else {
          if (!result.isBefore(from)) to = result;
        }
      });
    }
  }

  String day(DateTime value) => value.toIso8601String().substring(0, 10);

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Tạo mã hộ tài trợ'),
    content: SingleChildScrollView(
      child: Form(
        key: form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              decoration: const InputDecoration(labelText: 'Mã ưu đãi'),
              maxLength: 32,
              validator: (value) =>
                  RegExp(r'^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$')
                      .hasMatch(value?.trim() ?? '')
                  ? null
                  : 'Nhập mã từ 3 ký tự',
              onSaved: (value) => values['code'] = value!.trim().toUpperCase(),
            ),
            DropdownButtonFormField<String>(
              initialValue: kind,
              decoration: const InputDecoration(labelText: 'Cách giảm'),
              items: const [
                DropdownMenuItem(
                  value: 'FIXED',
                  child: Text('Số tiền cố định'),
                ),
                DropdownMenuItem(value: 'PERCENT', child: Text('Phần trăm')),
              ],
              onChanged: (value) => setState(() => kind = value!),
            ),
            for (final pair in {
              'value': kind == 'PERCENT' ? 'Mức giảm (%)' : 'Mức giảm (đồng)',
              'maxDiscountVnd': 'Giảm tối đa (đồng)',
              'minimumVnd': 'Giá đơn tối thiểu (đồng)',
              'budgetVnd': 'Ngân sách (đồng)',
              'useLimit': 'Số lượt tối đa',
            }.entries)
              TextFormField(
                decoration: InputDecoration(labelText: pair.value),
                keyboardType: TextInputType.number,
                validator: (value) {
                  final amount = int.tryParse(value?.trim() ?? '') ?? 0;
                  final max = pair.key == 'useLimit'
                      ? 100000
                      : kind == 'PERCENT' && pair.key == 'value'
                      ? 100
                      : 999999999999999;
                  return amount > 0 && amount <= max ? null : 'Nhập số hợp lệ';
                },
                onSaved: (value) => values[pair.key] = int.parse(value!.trim()),
              ),
            TextButton.icon(
              onPressed: () => choose(true),
              icon: const Icon(Icons.calendar_today_outlined),
              label: Text('Bắt đầu ${day(from)}'),
            ),
            TextButton.icon(
              onPressed: () => choose(false),
              icon: const Icon(Icons.calendar_today_outlined),
              label: Text('Đến hết ${day(to)}'),
            ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Đóng'),
      ),
      FilledButton(
        onPressed: () {
          if (!form.currentState!.validate()) return;
          form.currentState!.save();
          Navigator.pop(context, {
            ...values,
            'kind': kind,
            'startsAt': '${day(from)}T00:00:00+07:00',
            'endsAt': '${day(to.add(const Duration(days: 1)))}T00:00:00+07:00',
          });
        },
        child: const Text('Lưu mã'),
      ),
    ],
  );
}
