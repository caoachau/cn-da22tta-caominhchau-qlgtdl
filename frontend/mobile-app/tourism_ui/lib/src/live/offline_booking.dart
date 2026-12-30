import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data.dart' show money;
import 'api.dart';
import 'bookings.dart'
    show
        BookingListPage,
        BookingDetailPage,
        bookingItemKey,
        bookingKey,
        pickDirectBookingItem;
import 'host_daybook.dart';
import 'common.dart';

const _offlinePath = '/households/me/bookings/offline';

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
  final _lines = <({String title, Json item, Json listing, String kind})>[];
  late final _epoch = widget.api.epoch;
  late Future<Json> _household;
  bool _busy = false;
  bool _asking = false;
  Json? _availabilityQuote;
  String _mode = 'CASH';
  final _received = TextEditingController();
  final _reference = TextEditingController();
  bool _verified = false;
  int get _amount => int.tryParse(_received.text) ?? 0;
  bool get _bank => _mode == 'BANK_TRANSFER';
  bool get _validReceipt =>
      _amount <= _total &&
      (_amount == 0 ||
          (_verified && (!_bank || _reference.text.trim().isNotEmpty)));
  bool get _dirty =>
      _lines.isNotEmpty ||
      [_name, _phone, _agreement].any((c) => c.text.isNotEmpty);
  void _inputChanged() => setState(() {});

  Object? _error;
  Json? _quote, _pending;

  bool get _authorized =>
      widget.api.signedIn &&
      widget.api.isHousehold &&
      widget.api.epoch == _epoch;

  @override
  void initState() {
    super.initState();
    for (final c in [_name, _phone, _agreement]) {
      c.addListener(_inputChanged);
    }
    _load();
  }

  @override
  void dispose() {
    _received.dispose();
    _reference.dispose();
    _name.dispose();
    _phone.dispose();
    _agreement.dispose();
    super.dispose();
  }

  void _load() {
    _household = _authorized
        ? widget.api.request('GET', '/households/me')
        : Future.value({});
  }

  Future<void> _add(
    String kind,
    String householdId, {
    bool? meals,
    int? edit,
  }) async {
    final listing = edit != null
        ? _lines[edit].listing
        : await Navigator.push<Json>(
            context,
            MaterialPageRoute(
              builder: (_) => _DirectCatalogPicker(
                api: widget.api,
                householdId: householdId,
                kind: kind,
                meals: meals,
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
        _availabilityQuote = null;
        final row = (
          title: titleOf(listing),
          item: item,
          listing: listing,
          kind: kind,
        );
        final index = _lines.indexWhere(
          (line) => bookingItemKey(line.item) == bookingItemKey(item),
        );
        if (edit != null) {
          if (index >= 0 && index != edit) {
            _error = const ApiFailure('AVAILABILITY_CONFLICT');
            return;
          }
          _lines[edit] = row;
        } else if (index < 0) {
          _lines.add(row);
        } else {
          _lines[index] = row;
        }
        _busy = false;
      });
      await _review(next: false);
    } catch (error) {
      if (mounted && _authorized) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _review({bool next = true}) async {
    if (!_authorized ||
        _busy ||
        _lines.isEmpty ||
        (next && _form.currentState?.validate() != true)) {
      return;
    }
    if (next && _availabilityQuote != null) {
      setState(() {
        _quote = _availabilityQuote;
        _error = null;
      });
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
      setState(() {
        _availabilityQuote = quote;
        if (next) _quote = quote;
      });
    } catch (error) {
      if (mounted && _authorized) {
        setState(() {
          _error = error;
          if (error is ApiFailure && error.code == 'AVAILABILITY_CONFLICT') {
            _availabilityQuote = null;
          }
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _record() async {
    if (!_authorized || _busy || _quote == null) return;
    final request = _pending ??= {
      'items': _lines.map((line) => line.item).toList(),
      'contact': {'name': _name.text.trim(), 'phone': _phone.text.trim()},
      if (_agreement.text.trim().isNotEmpty)
        'agreementNote': _agreement.text.trim(),
      'paymentMethod': _mode,
      if (_amount > 0)
        'initialReceipt': {
          'amountVnd': _amount,
          'confirmed': _verified,
          if (_bank) 'externalReference': _reference.text.trim(),
        },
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
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) =>
              BookingDetailPage(api: widget.api, id: id, host: true),
        ),
      );
    } catch (error) {
      if (!mounted || !_authorized) return;
      setState(() {
        _error = error;
        if (error is ApiFailure &&
            const {
              'AVAILABILITY_CONFLICT',
              'QUOTE_CHANGED',
              'VALIDATION_ERROR',
              'FINANCIAL_CONFLICT',
              'INVALID_REQUEST',
              'HOUSEHOLD_NOT_APPROVED',
              'FORBIDDEN',
            }.contains(error.code)) {
          _pending = null;
          _quote = null;
          _availabilityQuote = null;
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
        final reason = error.availability['reason'];
        if (reason == 'EXCLUSIVE_BOOKED' || reason == 'EXCLUSIVE_UNAVAILABLE') {
          final message = reason == 'EXCLUSIVE_BOOKED'
              ? 'Đã được đặt riêng. Hãy chọn buổi khác.'
              : 'Đã có khách đặt ghép. Hãy chọn cách đặt khác hoặc chọn buổi khác.';
          return Notice('${_lines[index].title} · $message', error: true);
        }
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
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _OfflineProgress(review: false),
          const SizedBox(height: 12),
          _issue(),
          const Text('Thông tin khách', style: hostHeading),

          const SizedBox(height: 12),
          TextFormField(
            controller: _name,
            enabled: !_busy,
            maxLength: 150,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(
              labelText: 'Tên khách',
              counterText: '',
            ),
            validator: _required,
          ),
          const SizedBox(height: 10),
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
          TextFormField(
            controller: _agreement,
            enabled: !_busy,
            maxLength: 2000,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: 'Yêu cầu của khách',
              counterText: '',
              hintText: 'Ví dụ giờ đến, số khách, giá đã thống nhất hoặc món cần kiêng.',
            ),
          ),
          const SizedBox(height: 20),
          Text(
            _lines.isEmpty ? 'Thêm dịch vụ' : 'Dịch vụ đã chọn',
            style: hostHeading,
          ),
          const SizedBox(height: 12),
          for (final (index, line) in _lines.indexed)
            ListTile(
              contentPadding: EdgeInsets.zero,
              onTap: _busy
                  ? null
                  : () => _add(line.kind, householdId, edit: index),
              title: Row(
                children: [
                  Expanded(child: Text(line.title)),
                  const Icon(Icons.edit_outlined, size: 18),
                ],
              ),
              subtitle: Text(
                [
                  if (_availabilityQuote != null)
                    money(
                      (records(_availabilityQuote!['items'])[index]['totalVnd']
                              as num)
                          .toInt(),
                    ),
                  if (line.item['slotId'] != null) 'Theo lịch đã mở',
                  "${line.item['participants']} khách",
                  if (line.item['startsAt'] != null)
                    'Lịch phát sinh · ${hostRange(line.item)}',
                  if (line.item['checkInDate'] != null)
                    "${hostDate(line.item['checkInDate'], full: true, time: false)} – ${hostDate(line.item['checkOutDate'], full: true, time: false)}",
                  if (line.item['dietaryNotes'] != null)
                    "${line.item['dietaryNotes']}",
                ].join(' · '),
              ),
              trailing: IconButton(
                tooltip: 'Bỏ ${line.title}',
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() {
                          _lines.removeAt(index);
                          _availabilityQuote = null;
                          _error = null;
                        });
                        await _review(next: false);
                      },
                icon: const Icon(Icons.close),
              ),
            ),
          for (final (icon, label, kind, meals) in const [
            (Icons.restaurant_outlined, 'Ăn uống', 'services', true),
            (Icons.landscape_outlined, 'Trải nghiệm', 'services', false),
            (Icons.bed_outlined, 'Phòng nghỉ', 'rooms', null),
          ])
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                clipBehavior: Clip.antiAlias,
                child: ListTile(
                  leading: Icon(icon, color: hostGreen),
                  title: Text(label),
                  trailing: const Icon(Icons.chevron_right),
                  enabled: !_busy && _lines.length < 20,
                  onTap: () => _add(kind, householdId, meals: meals),
                ),
              ),
            ),
        ],
      ),
    ),
  );

  Widget _confirmation() => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const _OfflineProgress(review: true),
      const SizedBox(height: 12),
      _issue(),
      if (_pending != null && !_busy)
        Notice(
          'Chưa rõ kết quả. Kiểm tra danh sách đơn hoặc thử lại với cùng yêu cầu.',
          action: TextButton(
            onPressed: () => Navigator.push(
              context,
              MaterialPageRoute(
                builder: (_) => BookingListPage(
                  api: widget.api,
                  host: true,
                  initialStatus: 'CONFIRMED',
                ),
              ),
            ),
            child: const Text('Kiểm tra đơn đã ghi'),
          ),
        ),
      ListTile(
        contentPadding: EdgeInsets.zero,
        title: Text(_name.text.trim()),
        subtitle: Text(_phone.text.trim()),
      ),
      if (_agreement.text.trim().isNotEmpty) Text(_agreement.text.trim()),
      const Divider(),
      for (final item in records(_quote!['items']))
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(titleOf(object(item['snapshot'])), style: hostStrong),
              Text(hostRange(item)),
              if (item['participants'] != null)
                Text("${item['participants']} khách"),
              for (final addon in records(item['addons']))
                Text("${addon['quantity']} × ${addon['name']}"),
              Text(money((item['totalVnd'] as num).toInt()), style: hostStrong),
            ],
          ),
        ),
      const Divider(),
      const Text('Phương thức thanh toán', style: hostHeading),
      RadioGroup<String>(
        groupValue: _mode,
        onChanged: (v) {
          if (!_busy && _pending == null && v != null && v != _mode) {
            setState(() {
              _mode = v;
              _verified = false;
              _reference.clear();
            });
          }
        },
        child: Column(
          children: [
            for (final bank in [true, false])
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                enabled: !_busy && _pending == null,
                value: bank ? 'BANK_TRANSFER' : 'CASH',
                title: Text(bank ? 'Chuyển khoản' : 'Thanh toán trực tiếp'),
              ),
          ],
        ),
      ),
      TextField(
        controller: _received,
        enabled: !_busy && _pending == null,
        keyboardType: TextInputType.number,
        inputFormatters: [
          FilteringTextInputFormatter.digitsOnly,
          LengthLimitingTextInputFormatter(15),
        ],
        onChanged: (_) => setState(() => _verified = false),
        decoration: InputDecoration(
          labelText: 'Đã nhận (đ)',
          hintText: 'Để trống nếu chưa thu',
          errorText: _amount > _total ? 'Số tiền vượt tổng giá trị đơn' : null,
        ),
      ),
      if (_amount > 0 && _bank) ...[
        const SizedBox(height: 12),
        TextField(
          controller: _reference,
          enabled: !_busy && _pending == null,
          decoration: const InputDecoration(
            labelText: 'Mã giao dịch ngân hàng',
          ),
          inputFormatters: [LengthLimitingTextInputFormatter(150)],
          onChanged: (_) => setState(() => _verified = false),
        ),
      ],
      if (_amount > 0)
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: _verified,
          controlAffinity: ListTileControlAffinity.leading,
          title: Text(
            _bank
                ? 'Đã kiểm tra tiền vào tài khoản của hộ'
                : 'Đã nhận tiền mặt từ khách',
          ),
          onChanged: _busy || _pending != null
              ? null
              : (v) => setState(() => _verified = v == true),
        )
      else
        const Padding(
          padding: EdgeInsets.symmetric(vertical: 10),
          child: Text(
            'Đơn được xác nhận ngay. Có thể ghi thu sau trong chi tiết đơn.',
            style: hostNote,
          ),
        ),
      const SizedBox(height: 12),
      Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: hostTint,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Tổng giá trị đơn · ${money(_total)}'),
            Text('Đã nhận · ${money(_amount)}'),
            if (_amount <= _total)
              Text(
                'Còn phải thu · ${money(_total - _amount)}',
                style: hostStrong,
              ),
          ],
        ),
      ),
      const SizedBox(height: 12),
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

  int get _total =>
      ((_quote ?? _availabilityQuote)?['totalVnd'] as num?)?.toInt() ?? 0;

  Widget _footer() => HostActionBar(
    child: Row(
      children: [
        if (_quote == null)
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Tạm tính'),
                Text(
                  _availabilityQuote == null ? '—' : money(_total),
                  style: hostStrong,
                ),
              ],
            ),
          ),
        Expanded(
          child: FilledButton(
            onPressed:
                _busy || _lines.isEmpty || (_quote != null && !_validReceipt)
                ? null
                : () => _quote == null ? _review() : _record(),
            child: Text(
              _busy
                  ? 'Đang xử lý…'
                  : _pending != null
                  ? 'Thử lại'
                  : _quote != null
                  ? 'Xác nhận ghi đơn'
                  : 'Tiếp tục',
              textAlign: TextAlign.center,
            ),
          ),
        ),
      ],
    ),
  );
  Widget _screen() {
    if (!_authorized) {
      return Scaffold(
        appBar: AppBar(title: const Text('Ghi đơn khách')),
        body: const EmptyPanel(
          'Phiên đã thay đổi. Hãy đăng nhập và mở lại màn hình.',
        ),
      );
    }
    return PopScope(
      canPop: !_busy && !_dirty,
      onPopInvokedWithResult: (popped, result) async {
        if (popped || _busy || !_dirty || _asking) return;
        if (_quote != null && _pending == null) {
          setState(() {
            _quote = null;
            _error = null;
          });
          return;
        }
        _asking = true;
        final discard = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: Text(
              _pending == null
                  ? 'Bỏ đơn đang nhập?'
                  : 'Đã kiểm tra danh sách đơn?',
            ),
            content: Text(
              _pending == null ? 'Thông tin chưa được lưu.' : 'Đơn có thể đã được ghi. Chỉ đóng khi bạn đã kiểm tra. Tránh ghi lại cùng đơn.',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Tiếp tục nhập'),
              ),
              TextButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: Text(
                  _pending == null ? 'Bỏ đơn' : 'Đã kiểm tra, đóng',
                  style: const TextStyle(color: hostRed),
                ),
              ),
            ],
          ),
        );
        _asking = false;
        if (mounted && discard == true && _authorized) {
          Navigator.of(context).pop();
        }
      },
      child: FutureBuilder<Json>(
        future: _household,
        builder: (context, snapshot) {
          final household = object(snapshot.data?['household']);
          final id = household['id']?.toString();
          final ready = id != null && household['approvalStatus'] == 'APPROVED';
          return Scaffold(
            appBar: AppBar(title: const Text('Ghi đơn khách')),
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

class _OfflineProgress extends StatelessWidget {
  const _OfflineProgress({required this.review});
  final bool review;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text(
        review ? 'Bước 2/2 · Xác nhận ghi đơn' : 'Bước 1/2 · Khách và dịch vụ',
        style: hostNote,
      ),
      const SizedBox(height: 7),
      LinearProgressIndicator(
        value: review ? 1 : 0.5,
        backgroundColor: hostTint,
        borderRadius: BorderRadius.circular(6),
      ),
    ],
  );
}

class _DirectCatalogPicker extends StatefulWidget {
  const _DirectCatalogPicker({
    required this.api,
    required this.householdId,
    required this.kind,
    required this.epoch,
    this.meals,
  });
  final TourismApi api;
  final String householdId, kind;
  final int epoch;
  final bool? meals;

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
          widget.kind == 'rooms'
              ? 'Chọn phòng của hộ'
              : widget.meals == true
              ? 'Chọn dịch vụ ăn uống'
              : 'Chọn trải nghiệm',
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
                final items = records(snapshot.data?['items']).where((item) {
                  if (widget.meals == null) return true;
                  final service = item['service'] is Map
                      ? object(item['service'])
                      : item;
                  final food =
                      object(service['category'])['code'] == 'CUISINE' ||
                      records(service['offers']).any(
                        (offer) => const {
                          'MENU',
                          'HOST_CHOICE',
                        }.contains(offer['mealMode']),
                      );
                  return widget.meals == food;
                }).toList();
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (items.isEmpty)
                      const EmptyPanel('Trang này chưa có mục phù hợp để đặt.'),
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
