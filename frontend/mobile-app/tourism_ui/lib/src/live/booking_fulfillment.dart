import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:file_picker/file_picker.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'calendar.dart' show calendarTime;
import 'common.dart';

const fulfillmentLabels = {
  'WAITING_PAYMENT': 'Chờ thanh toán',
  'READY_FOR_ARRIVAL': 'Chuẩn bị đón khách',
  'IN_SERVICE': 'Đang phục vụ',
  'OUTCOMES_RECORDED': 'Đã ghi nhận kết quả',
  'WAITING_CONFIRMATION': 'Chờ xác nhận kết quả',
  'NO_SHOW_REVIEW': 'Đang xác minh khách chưa đến',
  'NEEDS_REVIEW': 'Admin đang xác minh',
  'DISPUTED': 'Đang xử lý phản ánh',
  'AWAITING_SETTLEMENT': 'Đã hoàn thành · Chờ quyết toán',
  'COMPLETED': 'Đã hoàn thành phục vụ',
  'NO_SHOW': 'Đã xác minh khách không đến',
  'CANCELLED': 'Đã hủy đơn',
};

const _outcomes = {
  'SERVED': 'Đã phục vụ',
  'PARTIALLY_SERVED': 'Phục vụ một phần',
  'NOT_SERVED': 'Chưa phục vụ được',
  'UNRESOLVED': 'Chưa ghi nhận',
};

class BookingFulfillmentPanel extends StatefulWidget {
  const BookingFulfillmentPanel({
    super.key,
    required this.api,
    required this.path,
    required this.detail,
    required this.host,
    required this.reload,
    required this.requestKey,
  });
  final TourismApi api;
  final String path;
  final Json detail;
  final bool host;
  final Future<void> Function() reload;
  final String Function() requestKey;

  @override
  State<BookingFulfillmentPanel> createState() =>
      _BookingFulfillmentPanelState();
}

class _BookingFulfillmentPanelState extends State<BookingFulfillmentPanel> {
  bool busy = false;
  Object? error;
  Json? issuedCode;

  Future<void> send(String action, Json body, {bool retryable = false}) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await widget.api.request(
        'POST',
        '${widget.path}/fulfillment/$action',
        body: {...body, if (retryable) 'idempotencyKey': widget.requestKey()},
      );
      if (action == 'issue-code' && mounted) {
        setState(() => issuedCode = result);
      }
      await widget.reload();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<List<String>?> fields(
    String title,
    List<String> labels, {
    bool numeric = false,
  }) async {
    final answers = List<String>.filled(labels.length, '');
    final key = GlobalKey<FormState>();
    final result = await showDialog<List<String>>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Form(
          key: key,
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (var index = 0; index < labels.length; index++)
                  TextFormField(
                    onChanged: (value) => answers[index] = value.trim(),
                    autofocus: index == 0,
                    decoration: InputDecoration(labelText: labels[index]),
                    keyboardType: numeric
                        ? TextInputType.number
                        : TextInputType.text,
                    inputFormatters: numeric
                        ? [FilteringTextInputFormatter.digitsOnly]
                        : null,
                    maxLength: numeric ? 8 : 1000,
                    validator: (value) => numeric
                        ? (value?.length == 8 ? null : 'Nhập đủ 8 chữ số')
                        : ((value?.trim().length ?? 0) >= 5
                              ? null
                              : 'Nhập ít nhất 5 ký tự'),
                  ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () {
              if (key.currentState!.validate()) {
                Navigator.pop(context, answers);
              }
            },
            child: const Text('Gửi'),
          ),
        ],
      ),
    );
    return result;
  }

  Future<void> note(
    String action,
    String label, {
    Json extra = const {},
  }) async {
    final answers = await fields(label, ['Nội dung']);
    if (answers != null) {
      await send(action, {'note': answers.single, ...extra}, retryable: true);
    }
  }

  Future<void> uploadImage() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final file = await FilePicker.pickFile(
        type: FileType.custom,
        allowedExtensions: ['jpg', 'jpeg', 'png', 'webp'],
      );
      if (file == null || !mounted) return;
      const sizeLimit = 8 * 1024 * 1024;
      if (((await file.length()) ?? 0) > sizeLimit) {
        throw const ApiFailure('PAYLOAD_TOO_LARGE');
      }
      final bytes = await file.readAsBytes();
      if (bytes.length > sizeLimit) throw const ApiFailure('PAYLOAD_TOO_LARGE');
      await widget.api.request(
        'POST',
        '${widget.path}/fulfillment/images',
        bytes: bytes,
      );
      await widget.reload();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> openImage(Json entry) async {
    try {
      final result = await widget.api.request(
        'GET',
        '${widget.path}/fulfillment/images/${entry['id']}',
        binary: true,
      );
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Ảnh đính kèm'),
          content: Image.memory(
            result['bytes'] as Uint8List,
            fit: BoxFit.contain,
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Đóng'),
            ),
          ],
        ),
      );
    } catch (e) {
      if (mounted) setState(() => error = e);
    }
  }

  Future<void> recordServed(List<Json> items) async {
    final selected = <String>{};
    final result = await showDialog<List<Json>>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setLocal) => AlertDialog(
          title: const Text('Hạng mục đã phục vụ'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                for (final item in items)
                  CheckboxListTile(
                    value: selected.contains(item['id']),
                    title: Text(object(item['snapshot'])['title'].toString()),
                    onChanged: (value) => setLocal(
                      () => value == true
                          ? selected.add(item['id'].toString())
                          : selected.remove(item['id']),
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Quay lại'),
            ),
            FilledButton(
              onPressed: selected.isEmpty
                  ? null
                  : () => Navigator.pop(context, [
                      for (final id in selected)
                        {'id': id, 'outcome': 'SERVED'},
                    ]),
              child: const Text('Lưu kết quả'),
            ),
          ],
        ),
      ),
    );
    if (result != null) await send('outcomes', {'items': result});
  }

  Future<void> reportPartial(Json item, bool partial) async {
    final answers = await fields(
      partial ? 'Phục vụ một phần' : 'Chưa phục vụ được',
      [
        'Lý do',
        if (partial) 'Phần đã phục vụ',
        'Phần chưa phục vụ và quyền lợi',
      ],
    );
    if (answers == null) return;
    await send('outcomes', {
      'items': [
        {
          'id': item['id'],
          'outcome': partial ? 'PARTIALLY_SERVED' : 'NOT_SERVED',
          'reason': 'OTHER',
          'detail': {
            'reason': answers.first,
            'served': partial ? answers[1] : '',
            'unserved': answers.last,
          },
        },
      ],
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = object(widget.detail['fulfillment']);
    final stage = state['stage'];
    if (state.isEmpty || stage == 'PENDING') return const SizedBox.shrink();
    final actions = (state['actions'] as List?) ?? const [];
    final items = records(widget.detail['items']);
    final decisions = !widget.host && widget.detail['outbound'] != null
        ? <Json>[]
        : records(state['decisions']);
    final count = (state['itemCount'] as int?) ?? 0;
    final handled = (state['handledItems'] as int?) ?? 0;
    final preview = object(state['cancellationPreview']);
    final expires = DateTime.tryParse(
      issuedCode?['expiresAt']?.toString() ?? '',
    );
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Tiến trình phục vụ',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          Text(fulfillmentLabels[stage] ?? 'Theo dõi đơn'),
          if (count > 0) ...[
            const SizedBox(height: 8),
            ExcludeSemantics(child: LinearProgressIndicator(value: handled / count)),
            Text('Đã ghi nhận $handled/$count hạng mục'),
          ],
          if (state['arrivalAt'] != null)
            Text('Đã xác thực lúc ${calendarTime(state['arrivalAt'])}'),
          if (state['responseDue'] != null)
            Text('Phản hồi trước ${calendarTime(state['responseDue'])}'),
          if (state['noShowReplyDue'] != null && stage == 'NO_SHOW_REVIEW')
            Text(
              'Phản hồi việc đến muộn hoặc chưa đến trước ${calendarTime(state['noShowReplyDue'])}',
            ),
          if (error != null) ErrorPanel(error!),
          if (issuedCode != null &&
              state['arrivalAt'] == null &&
              expires != null &&
              expires.isAfter(DateTime.now())) ...[
            SelectableText(
              issuedCode!['code'].toString(),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            Text(
              'Đưa mã cho hộ khi đến. Hạn ${calendarTime(issuedCode!['expiresAt'])}.',
            ),
          ],
          for (final item in items)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(
                (object(item['snapshot'])['title'] ?? 'Hạng mục').toString(),
              ),
              subtitle: Text(_outcomes[item['outcome']] ?? 'Chưa ghi nhận'),
              trailing: actions.contains('outcomes')
                  ? PopupMenuButton<bool>(
                      tooltip: 'Ghi kết quả hạng mục',
                      onSelected: (partial) => reportPartial(item, partial),
                      itemBuilder: (_) => const [
                        PopupMenuItem(
                          value: true,
                          child: Text('Phục vụ một phần'),
                        ),
                        PopupMenuItem(
                          value: false,
                          child: Text('Chưa phục vụ được'),
                        ),
                      ],
                    )
                  : null,
            ),
          for (final decision in decisions)
            Text(
              'Nghĩa vụ hoàn khách ${money(decision['refundVnd'] as int)} · Bồi hoàn hộ ${money(decision['compensationVnd'] as int)}',
            ),
          if (!widget.host && (preview['refundVnd'] as num? ?? 0) > 0)
            Text(
              'Nếu yêu cầu hủy lúc này, dự kiến hoàn ${money(preview['refundVnd'] as int)}.',
            ),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              if (actions.contains('issue-code'))
                FilledButton(
                  onPressed: busy ? null : () => send('issue-code', {}),
                  child: const Text('Lấy mã xác thực'),
                ),
              if (actions.contains('check-in'))
                FilledButton(
                  onPressed: busy
                      ? null
                      : () async {
                          final values = await fields('Xác thực khách đến', [
                            'Mã khách cung cấp',
                          ], numeric: true);
                          if (values != null) {
                            await send('check-in', {'code': values.single});
                          }
                        },
                  child: const Text('Nhập mã khách'),
                ),
              if (actions.contains('outcomes'))
                FilledButton(
                  onPressed: busy ? null : () => recordServed(items),
                  child: const Text('Ghi nhận đã phục vụ'),
                ),
              if (actions.contains('confirm'))
                FilledButton(
                  onPressed: busy
                      ? null
                      : () async {
                          final agree = await showDialog<bool>(
                            context: context,
                            builder: (context) => AlertDialog(
                              title: const Text('Xác nhận kết quả phục vụ'),
                              content: const Text(
                                'Kiểm tra các hạng mục và quyền lợi trước khi xác nhận.',
                              ),
                              actions: [
                                TextButton(
                                  onPressed: () =>
                                      Navigator.pop(context, false),
                                  child: const Text('Xem lại'),
                                ),
                                FilledButton(
                                  onPressed: () => Navigator.pop(context, true),
                                  child: const Text('Xác nhận'),
                                ),
                              ],
                            ),
                          );
                          if (agree == true) await send('confirm', {});
                        },
                  child: const Text('Xác nhận hoàn thành'),
                ),
              if (actions.contains('late'))
                TextButton(
                  onPressed: busy ? null : () => note('late', 'Báo đến trễ'),
                  child: const Text('Báo đến trễ'),
                ),
              if (actions.contains('arrival-exception'))
                TextButton(
                  onPressed: busy
                      ? null
                      : () => note(
                          'arrival-exception',
                          'Yêu cầu xác minh khách đến',
                        ),
                  child: const Text('Không dùng được mã'),
                ),
              if (actions.contains('no-show'))
                TextButton(
                  onPressed: busy
                      ? null
                      : () => note('no-show', 'Báo khách chưa đến'),
                  child: const Text('Báo khách chưa đến'),
                ),
              if (actions.contains('evidence'))
                TextButton(
                  onPressed: busy
                      ? null
                      : () => note('evidence', 'Ghi nhận thông tin'),
                  child: const Text('Thêm ghi chú'),
                ),
              if (actions.contains('evidence') || actions.contains('dispute'))
                TextButton.icon(
                  onPressed: busy ? null : uploadImage,
                  icon: const Icon(Icons.attach_file),
                  label: const Text('Thêm ảnh'),
                ),
              if (actions.contains('dispute'))
                TextButton(
                  onPressed: busy
                      ? null
                      : () async {
                          final values = await fields('Gửi phản ánh về đơn', [
                            'Tiêu đề',
                            'Sự việc',
                            'Đề nghị xử lý',
                          ]);
                          if (values != null) {
                            await send('dispute', {
                              'kind': stage == 'NO_SHOW_REVIEW'
                                  ? 'NO_SHOW'
                                  : 'SERVICE',
                              'subject': values[0],
                              'description': values[1],
                              'requestedResolution': values[2],
                            }, retryable: true);
                          }
                        },
                  child: const Text('Gửi phản ánh'),
                ),
            ],
          ),
          for (final entry in records(
            state['events'],
          ).where((event) => event['type'] == 'IMAGE_EVIDENCE'))
            TextButton.icon(
              onPressed: () => openImage(entry),
              icon: const Icon(Icons.image_outlined),
              label: Text('Ảnh đính kèm · ${calendarTime(entry['at'])}'),
            ),
          for (final dispute in records(state['disputes'])) ...[
            Text(
              dispute['subject'].toString(),
              style: Theme.of(context).textTheme.titleSmall,
            ),
            Text(dispute['description'].toString()),
            if (dispute['response'] != null)
              Text('Phản hồi: ${dispute['response']}'),
            if (dispute['resolutionNote'] != null)
              Text('Kết quả: ${dispute['resolutionNote']}'),
            if (dispute['canReply'] == true)
              TextButton(
                onPressed: busy
                    ? null
                    : () => note(
                        'dispute-reply',
                        'Phản hồi sự việc',
                        extra: {'complaintId': dispute['id']},
                      ),
                child: const Text('Gửi phản hồi'),
              ),
          ],
        ],
      ),
    );
  }
}
