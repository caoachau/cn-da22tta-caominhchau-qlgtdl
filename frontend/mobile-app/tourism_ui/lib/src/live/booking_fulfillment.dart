import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:file_picker/file_picker.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel;
import 'api.dart';
import 'calendar.dart' show calendarTime;
import 'common.dart';
import 'host_daybook.dart';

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
    this.hostLayout,
  });
  final TourismApi api;
  final String path;
  final Json detail;
  final bool host;
  final Future<void> Function() reload;
  final String Function() requestKey;
  final Widget Function(Widget?, Widget?, List<Widget>)? hostLayout;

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
      if (widget.host && mounted) await widget.reload();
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
        scrollable: widget.host,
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
      if (widget.host && mounted) await widget.reload();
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
          title: const Text('Dịch vụ đã phục vụ'),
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

    final mainActions = <Widget>[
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
          child: Text(widget.host ? 'Nhập mã khách cung cấp' : 'Nhập mã khách'),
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
                      scrollable: widget.host,
                      content: widget.host
                          ? HostCompletionCheck(detail: widget.detail)
                          : const Text(
                              'Kiểm tra các hạng mục và quyền lợi trước khi xác nhận.',
                            ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(context, false),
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
    ];
    final showNoShow =
        widget.host && widget.hostLayout != null && actions.contains('no-show');
    final panel = Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Tiến trình phục vụ',
            style: Theme.of(context).textTheme.titleLarge,
          ),
          if (widget.host)
            _HostProgress(widget.detail)
          else
            Text(fulfillmentLabels[stage] ?? 'Theo dõi đơn'),
          if (count > 0) ...[
            const SizedBox(height: 8),
            ExcludeSemantics(
              child: LinearProgressIndicator(value: handled / count),
            ),
            Text(
              'Đã ghi nhận $handled/$count ${widget.host ? 'dịch vụ' : 'hạng mục'}',
            ),
          ],
          if (state['arrivalAt'] != null)
            Text(
              'Đã xác thực lúc ${widget.host ? hostDate(state['arrivalAt']) : calendarTime(state['arrivalAt'])}',
            ),
          if (state['responseDue'] != null)
            Text(
              'Phản hồi trước ${widget.host ? hostDate(state['responseDue']) : calendarTime(state['responseDue'])}',
            ),
          if (state['noShowReplyDue'] != null && stage == 'NO_SHOW_REVIEW')
            Text(
              'Phản hồi việc đến muộn hoặc chưa đến trước ${widget.host ? hostDate(state['noShowReplyDue']) : calendarTime(state['noShowReplyDue'])}',
            ),
          if (error != null && widget.hostLayout == null) ErrorPanel(error!),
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
              subtitle: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_outcomes[item['outcome']] ?? 'Chưa ghi nhận'),
                  if (widget.host && actions.contains('outcomes'))
                    TextButton(
                      onPressed: busy ? null : () => reportPartial(item, true),
                      child: const Text('Phục vụ một phần'),
                    ),
                ],
              ),
              trailing: actions.contains('outcomes')
                  ? PopupMenuButton<bool>(
                      tooltip: 'Phục vụ một phần hoặc không phục vụ được',
                      enabled: !busy,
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

              if (!widget.host || widget.hostLayout == null) ...mainActions,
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
              if (!showNoShow && actions.contains('no-show'))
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
              label: Text(
                'Ảnh đính kèm · ${widget.host ? hostDate(entry['at']) : calendarTime(entry['at'])}',
              ),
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
    final layout = widget.hostLayout;
    if (!widget.host || layout == null) return panel;
    final noShow = showNoShow
        ? OutlinedButton.icon(
            style: OutlinedButton.styleFrom(foregroundColor: hostRed),
            onPressed: busy
                ? null
                : () => note('no-show', 'Báo khách chưa đến'),
            icon: const Icon(Icons.person_search_outlined),
            label: const Text('Báo khách chưa đến'),
          )
        : null;
    final primary = mainActions.lastOrNull ?? noShow;
    return layout(primary, panel, [
      if (error != null) ErrorPanel(error!, retry: widget.reload),
      if (noShow != null && mainActions.isNotEmpty) noShow,
      if (showNoShow)
        const Notice(
          'Đơn đã qua thời gian đón khách. Kiểm tra lại tình trạng khách đến trước khi ghi nhận.',
          error: true,
        ),
      if (actions.contains('outcomes') && actions.contains('confirm'))
        OutlinedButton(
          onPressed: busy ? null : () => recordServed(items),
          child: const Text('Xem lại dịch vụ đã phục vụ'),
        ),
    ]);
  }
}

class HostCompletionCheck extends StatelessWidget {
  const HostCompletionCheck({
    super.key,
    required this.detail,
    this.confirming = false,
  });
  final Json detail;
  final bool confirming;
  @override
  Widget build(BuildContext context) {
    final b = object(detail['booking']);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(hostGuest(b), style: hostStrong),
        Text(hostDate(b['firstStartsAt'])),
        for (final item in records(detail['items'])) ...[
          const Divider(),
          Text(titleOf(object(item['snapshot'])), style: hostStrong),
          Text(hostRange(item), style: hostNote),
          Text(
            [
              if (item['participants'] != null) "${item['participants']} khách",
              if (!confirming && object(detail['fulfillment']).isNotEmpty)
                _outcomes[item['outcome']],
            ].nonNulls.join(' · '),
          ),
          for (final a in records(item['addons']))
            Text("${a['quantity']} × ${a['name']}"),
        ],
        const Divider(),
        if (b['totalVnd'] case final num amount)
          Text('Tổng đơn ${money(amount.toInt())}', style: hostStrong),
        for (final decision in records(
          object(detail['fulfillment'])['decisions'],
        ))
          Text(
            "Hoàn khách ${money(decision['refundVnd'] as int)} · Bồi hoàn hộ ${money(decision['compensationVnd'] as int)}",
          ),
        const SizedBox(height: 10),
        Text(
          confirming
              ? 'Đồng ý đón khách theo lịch này và thông báo cho khách?'
              : object(detail['fulfillment']).isEmpty
              ? 'Chỉ xác nhận khi đã phục vụ đầy đủ tất cả dịch vụ.'
              : 'Chỉ xác nhận khi kết quả từng dịch vụ ở trên đã đúng.',
        ),
      ],
    );
  }
}

class _HostProgress extends StatelessWidget {
  const _HostProgress(this.detail);
  final Json detail;
  @override
  Widget build(BuildContext context) {
    final b = object(detail['booking']), f = object(detail['fulfillment']);
    final checked = f['arrivalAt'] != null;
    final done = b['status'] == 'COMPLETED';
    final confirmed = b['status'] == 'CONFIRMED' || done;
    final steps = <String, bool>{
      'Đã nhận đơn': b['confirmedAt'] != null || confirmed,
      'Chuẩn bị đón khách': confirmed && f['stage'] != 'WAITING_PAYMENT',
      'Khách đã đến': checked,
      'Đang phục vụ': checked,
      'Hoàn thành': done,
    };
    final exception = [
      'NO_SHOW_REVIEW',
      'NEEDS_REVIEW',
      'DISPUTED',
    ].contains(f['stage']);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          hostStatus(b),
          style: hostStrong.copyWith(color: exception ? hostRed : hostGreen),
        ),
        if (confirmed && !exception)
          for (final step in steps.entries)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Row(
                children: [
                  Icon(
                    step.value
                        ? Icons.check_circle
                        : Icons.radio_button_unchecked,
                    color: step.value ? hostGreen : hostGray,
                    size: 20,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      step.key,
                      style: step.value ? hostStrong : hostNote,
                    ),
                  ),
                ],
              ),
            ),
        if (!done && f['householdConfirmedAt'] != null)
          const Text('Hộ đã xác nhận kết quả. Đang chờ kết quả cuối cùng.'),
        const SizedBox(height: 8),
      ],
    );
  }
}
