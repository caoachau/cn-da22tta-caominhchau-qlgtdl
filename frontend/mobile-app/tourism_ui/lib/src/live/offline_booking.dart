import 'package:flutter/material.dart';

import '../data.dart' show money;
import 'api.dart';
import 'bookings.dart'
    show BookingDetailPage, bookingItemKey, bookingKey, pickDirectBookingItem;
import 'calendar.dart' show calendarTime;
import 'common.dart';

const _offlinePath = '/households/me/bookings/offline';
const _channels = {
  'PHONE': 'Qua điện thoại',
  'WALK_IN': 'Gặp trực tiếp',
  'OTHER': 'Kênh khác',
};

class OfflineBookingPage extends StatefulWidget {
  const OfflineBookingPage({super.key, required this.api});
  final TourismApi api;

  @override
  State<OfflineBookingPage> createState() => _OfflineBookingPageState();
}

class _OfflineBookingPageState extends State<OfflineBookingPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _agreement = TextEditingController();
  final _otherChannel = TextEditingController();
  final _lines = <({String title, Json item})>[];
  late final _epoch = widget.api.epoch;
  late Future<Json> _household;
  String _channel = 'PHONE';
  bool _busy = false;
  Object? _error;
  Json? _quote, _pending;
  String? _recordedId;

  bool get _authorized =>
      widget.api.signedIn &&
      widget.api.isHousehold &&
      widget.api.epoch == _epoch;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    _agreement.dispose();
    _otherChannel.dispose();
    super.dispose();
  }

  void _load() {
    _household = _authorized
        ? widget.api.request('GET', '/households/me')
        : Future.value({});
  }

  Future<void> _add(String kind, String householdId) async {
    final listing = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => _DirectCatalogPicker(
          api: widget.api,
          householdId: householdId,
          kind: kind,
          epoch: _epoch,
        ),
      ),
    );
    if (listing == null || !mounted || !_authorized) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.api.request(
        'GET',
        '/public/$kind/${listing['id']}',
        authenticated: false,
      );
      if (!mounted || !_authorized) return;
      final item = await pickDirectBookingItem(
        context,
        widget.api,
        kind,
        object(data[kind == 'rooms' ? 'room' : 'service']),
      );
      if (item == null || !mounted || !_authorized) return;
      setState(() {
        final row = (title: titleOf(listing), item: item);
        final index = _lines.indexWhere(
          (line) => bookingItemKey(line.item) == bookingItemKey(item),
        );
        if (index < 0) {
          _lines.add(row);
        } else {
          _lines[index] = row;
        }
      });
    } catch (error) {
      if (mounted && _authorized) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _review() async {
    if (!_authorized ||
        _busy ||
        _lines.isEmpty ||
        !_form.currentState!.validate()) {
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.api.request(
        'POST',
        '$_offlinePath/quote',
        body: {'items': _lines.map((line) => line.item).toList()},
      );
      if (!mounted || !_authorized) return;
      final quote = object(data['quote']);
      if (quote['token'] is! String) throw const ApiFailure('INVALID_RESPONSE');
      setState(() => _quote = quote);
    } catch (error) {
      if (mounted && _authorized) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _record() async {
    if (!_authorized || _busy || _quote == null) return;
    final request = _pending ??= {
      'items': _lines.map((line) => line.item).toList(),
      'contact': {'name': _name.text.trim(), 'phone': _phone.text.trim()},
      'channel': _channel,
      'agreementNote': _channel == 'OTHER'
          ? 'Kênh đặt: ${_otherChannel.text.trim()}\n${_agreement.text.trim()}'
          : _agreement.text.trim(),
      'expectedQuoteToken': _quote!['token'],
      'idempotencyKey': bookingKey(),
    };
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await widget.api.request(
        'POST',
        _offlinePath,
        body: request,
      );
      if (!mounted || !_authorized) return;
      final id = object(data['booking'])['id']?.toString();
      if (id == null) throw const ApiFailure('INVALID_RESPONSE');
      setState(() {
        _recordedId = id;
        _pending = null;
      });
    } catch (error) {
      if (!mounted || !_authorized) return;
      setState(() {
        _error = error;
        if (error is ApiFailure &&
            const {
              'AVAILABILITY_CONFLICT',
              'QUOTE_CHANGED',
              'VALIDATION_ERROR',
              'INVALID_REQUEST',
              'HOUSEHOLD_NOT_APPROVED',
              'FORBIDDEN',
            }.contains(error.code)) {
          _pending = null;
          _quote = null;
        }
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String? _required(String? value) =>
      (value ?? '').trim().isEmpty ? 'Vui lòng nhập thông tin này.' : null;

  Widget _issue() {
    final error = _error;
    if (error is ApiFailure && error.code == 'AVAILABILITY_CONFLICT') {
      final index = error.availability['itemIndex'];
      if (index is int && index >= 0 && index < _lines.length) {
        final remaining = error.availability['remainingCapacity'];
        return Notice(
          '${_lines[index].title}: ${remaining is num && remaining > 0 ? 'còn $remaining chỗ' : 'không còn phù hợp với lựa chọn này'}. Hãy chọn lại lịch hoặc số khách.',
          error: true,
        );
      }
    }
    return error == null ? const SizedBox.shrink() : ErrorPanel(error);
  }

  Widget _edit(String householdId) => Form(
    key: _form,
    child: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('1/2 · Thông tin khách và lịch'),
        _issue(),
        const SizedBox(height: 12),
        TextFormField(
          controller: _name,
          enabled: !_busy,
          maxLength: 150,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(labelText: 'Tên khách'),
          validator: _required,
        ),
        TextFormField(
          controller: _phone,
          enabled: !_busy,
          keyboardType: TextInputType.phone,
          decoration: const InputDecoration(labelText: 'Số điện thoại'),
          validator: (value) =>
              RegExp(r'^\+?[0-9][0-9 ()-]{6,30}$')
                  .hasMatch((value ?? '').trim())
              ? null
              : 'Nhập số điện thoại của khách.',
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: _channel,
          decoration: const InputDecoration(labelText: 'Khách đặt qua'),
          items: [
            for (final channel in _channels.entries)
              DropdownMenuItem(value: channel.key, child: Text(channel.value)),
          ],
          onChanged: _busy
              ? null
              : (value) => setState(() => _channel = value!),
        ),
        if (_channel == 'OTHER') ...[
          const SizedBox(height: 12),
          TextFormField(
            controller: _otherChannel,
            enabled: !_busy,
            maxLength: 100,
            decoration: const InputDecoration(
              labelText: 'Nhập kênh khách đã dùng',
            ),
            validator: _required,
          ),
        ],
        const SizedBox(height: 12),
        TextFormField(
          controller: _agreement,
          enabled: !_busy,
          maxLength: _channel == 'OTHER' ? 1880 : 2000,
          maxLines: 2,
          decoration: const InputDecoration(
            labelText: 'Yêu cầu của khách',
            hintText: 'Ví dụ giờ đến, số khách, giá đã thống nhất hoặc món cần kiêng.',
          ),
          validator: _required,
        ),
        Text(
          'Phòng và dịch vụ',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        for (final (index, line) in _lines.indexed)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(line.title),
            subtitle: Text('${line.item['participants']} khách'),
            trailing: IconButton(
              tooltip: 'Bỏ ${line.title}',
              onPressed: _busy
                  ? null
                  : () => setState(() {
                      _lines.removeAt(index);
                      _error = null;
                    }),
              icon: const Icon(Icons.close),
            ),
          ),
        Wrap(
          spacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: _busy || _lines.length >= 20
                  ? null
                  : () => _add('rooms', householdId),
              icon: const Icon(Icons.add),
              label: const Text('Thêm phòng'),
            ),
            OutlinedButton.icon(
              onPressed: _busy || _lines.length >= 20
                  ? null
                  : () => _add('services', householdId),
              icon: const Icon(Icons.add),
              label: const Text('Thêm dịch vụ'),
            ),
          ],
        ),
      ],
    ),
  );

  Widget _confirmation() => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const Text('2/2 · Kiểm tra và xác nhận'),
      _issue(),
      if (_pending != null && !_busy)
        const Notice(
          'Chưa nhận được kết quả. Bấm thử lại để kiểm tra cùng một yêu cầu.',
        ),
      ListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(_name.text.trim()),
        subtitle: Text(
          '${_phone.text.trim()} · ${_channel == 'OTHER' ? _otherChannel.text.trim() : _channels[_channel]}',
        ),
      ),
      Text(_agreement.text.trim()),
      const Divider(),
      for (final item in records(_quote!['items']))
        ListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(titleOf(object(item['snapshot']))),
          subtitle: Text(
            '${calendarTime(item['startsAt'])} → ${calendarTime(item['endsAt'])}\n${item['participants']} khách',
          ),
          trailing: Text(money((item['totalVnd'] as num).toInt())),
        ),
      const Divider(),
      Text(
        'Tổng giá ${money((_quote!['totalVnd'] as num).toInt())}',
        style: Theme.of(context).textTheme.titleMedium,
      ),
      const Notice(
        'Xác nhận sẽ ghi đơn và trừ chỗ ngay. Khoản thu được ghi riêng trong đơn.',
      ),
      if (_pending == null)
        OutlinedButton(
          onPressed: _busy
              ? null
              : () => setState(() {
                  _quote = null;
                  _error = null;
                }),
          child: const Text('Sửa thông tin'),
        ),
    ],
  );

  Widget _footer() => SafeArea(
    minimum: const EdgeInsets.fromLTRB(16, 8, 16, 16),
    child: FilledButton(
      onPressed: _busy || _lines.isEmpty
          ? null
          : (_quote == null ? _review : _record),
      child: Text(
        _busy
            ? 'Đang xử lý…'
            : _pending != null
            ? 'Thử lại'
            : _quote == null
            ? 'Kiểm tra lịch và giá'
            : 'Xác nhận ghi đơn',
      ),
    ),
  );

  Widget _screen() {
    if (!_authorized) {
      return Scaffold(
        appBar: AppBar(title: const Text('Ghi đơn trực tiếp')),
        body: const EmptyPanel(
          'Phiên đã thay đổi. Hãy đăng nhập và mở lại màn hình.',
        ),
      );
    }
    if (_recordedId case final String id) {
      return Scaffold(
        appBar: AppBar(title: const Text('Đã ghi đơn')),
        body: EmptyPanel(
          'Đơn đã xác nhận và chỗ đã được cập nhật.',
          action: FilledButton(
            onPressed: () => Navigator.pushReplacement(
              context,
              MaterialPageRoute(
                builder: (_) =>
                    BookingDetailPage(api: widget.api, id: id, host: true),
              ),
            ),
            child: const Text('Xem đơn đặt'),
          ),
        ),
      );
    }
    return PopScope(
      canPop: !_busy,
      child: FutureBuilder<Json>(
        future: _household,
        builder: (context, snapshot) {
          final household = object(snapshot.data?['household']);
          final id = household['id']?.toString();
          final ready = id != null && household['approvalStatus'] == 'APPROVED';
          return Scaffold(
            appBar: AppBar(title: const Text('Ghi đơn trực tiếp')),
            body: snapshot.hasError
                ? ErrorPanel(snapshot.error!, retry: () => setState(_load))
                : !snapshot.hasData
                ? const Center(child: CircularProgressIndicator())
                : !ready
                ? const EmptyPanel(
                    'Hồ sơ hộ cần được duyệt để ghi đơn trực tiếp.',
                  )
                : _quote == null
                ? _edit(id)
                : _confirmation(),
            bottomNavigationBar: ready ? _footer() : null,
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) => _screen(),
  );
}

class _DirectCatalogPicker extends StatefulWidget {
  const _DirectCatalogPicker({
    required this.api,
    required this.householdId,
    required this.kind,
    required this.epoch,
  });
  final TourismApi api;
  final String householdId, kind;
  final int epoch;

  @override
  State<_DirectCatalogPicker> createState() => _DirectCatalogPickerState();
}

class _DirectCatalogPickerState extends State<_DirectCatalogPicker> {
  late Future<Json> _result;
  int _page = 1;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _result = widget.api.request(
      'GET',
      '/public/${widget.kind}',
      authenticated: false,
      query: {'householdId': widget.householdId, 'page': _page, 'pageSize': 20},
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) => Scaffold(
      appBar: AppBar(
        title: Text(
          widget.kind == 'rooms' ? 'Chọn phòng của hộ' : 'Chọn dịch vụ của hộ',
        ),
      ),
      body: !widget.api.isHousehold || widget.api.epoch != widget.epoch
          ? const EmptyPanel('Phiên đã thay đổi. Hãy mở lại màn hình.')
          : FutureBuilder<Json>(
              future: _result,
              builder: (context, snapshot) {
                if (snapshot.connectionState != ConnectionState.done) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (snapshot.hasError) {
                  return ErrorPanel(
                    snapshot.error!,
                    retry: () => setState(_load),
                  );
                }
                final items = records(snapshot.data?['items']);
                if (items.isEmpty) {
                  return const EmptyPanel('Chưa có mục công khai để đặt.');
                }
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    for (final item in items)
                      ListTile(
                        title: Text(titleOf(item)),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => Navigator.pop(context, item),
                      ),
                    PageButtons(
                      page: _page,
                      total: (snapshot.data?['total'] as num?)?.toInt() ?? 0,
                      onPage: (value) => setState(() {
                        _page = value;
                        _load();
                      }),
                    ),
                  ],
                );
              },
            ),
    ),
  );
}
