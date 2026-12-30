part of 'app.dart';

class _ProductCheckout extends StatefulWidget {
  const _ProductCheckout({required this.api, required this.product});
  final TourismApi api;
  final Json product;

  @override
  State<_ProductCheckout> createState() => _ProductCheckoutState();
}

class _ProductCheckoutState extends State<_ProductCheckout> {
  final form = GlobalKey<FormState>();
  late final name = TextEditingController(text: widget.api.user?['displayName']?.toString());
  late final phone = TextEditingController(text: widget.api.user?['phone']?.toString());
  final count = TextEditingController(text: '1');
  final note = TextEditingController();
  Json? quote, retry, liveProduct;
  Object? error;
  bool busy = false;
  String method = 'AT_HOUSEHOLD';
  String? changeNotice;
  Object? get unit => widget.product['saleUnit'];
  int get available => (liveProduct?['availableMinor'] ?? quote?['availableMinor'] ?? widget.product['availableMinor']) as int;
  int? get quantity => parseProductQuantity(count.text, unit);
  Json get pickup => object(quote?['pickup'] ?? widget.product['pickupInfo']);

  @override
  void initState() {
    super.initState();
    if (available < 1000 && available > 0) count.text = productQuantity(available);
    WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) refresh(); });
  }

  @override
  void dispose() {
    name.dispose();
    phone.dispose();
    count.dispose();
    note.dispose();
    super.dispose();
  }

  String? countError(String? value) {
    final minor = parseProductQuantity(value ?? '', unit);
    if (minor == null || minor == 0) return 'Nhập số lượng hợp lệ.';
    if (minor > available) return 'Chỉ còn ${productQuantity(available)} ${productUnitLabels[unit]}.';
    return null;
  }

  Future<Json> loadQuote(int minor) async {
    final data = await widget.api.request('POST', '/bookings/products/quote', body: {
      'productId': '${widget.product['id']}',
      'quantityMinor': minor,
    });
    return object(data['quote']);
  }

  Future<void> refresh() async {
    final minor = quantity;
    if (busy || minor == null || minor == 0) return;
    setState(() { busy = true; error = null; });
    try {
      final snapshot = await widget.api.request('GET','/public/products/${widget.product['id']}',authenticated:false);
      if (!mounted) return;
      setState(() => liveProduct = object(snapshot['product']));
      final current = await loadQuote(minor);
      if (!mounted) return;
      setState(() {
        quote = current;
        liveProduct = null;
        if (current['bankTransferAvailable'] != true) method = 'AT_HOUSEHOLD';
      });
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> placeOrder() async {
    if (busy || !form.currentState!.validate()) return;
    setState(() { busy = true; error = null; });
    try {
      if (retry == null) {
        final priced = await loadQuote(quantity!);
        if (!mounted) return;
        final oldPrice = (quote?['unitPriceVnd'] ?? widget.product['fixedPriceVnd']) as int;
        final newPrice = priced['unitPriceVnd'] as int;
        final oldPickup = pickup;
        final changed = oldPrice != newPrice || oldPickup['address'] != object(priced['pickup'])['address'];
        setState(() {
          quote = priced;
          liveProduct = null;
          if (changed) changeNotice = oldPrice != newPrice
            ? 'Giá cập nhật từ ${money(oldPrice)} thành ${money(newPrice)} mỗi ${productUnitLabels[unit]}. Kiểm tra và xác nhận lại.'
            : 'Nơi nhận đã thay đổi. Kiểm tra thông tin và xác nhận lại.';
        });
        if (changed) return;
        if (method == 'BANK_TRANSFER' && priced['bankTransferAvailable'] != true) {
          setState(() {
            method = 'AT_HOUSEHOLD';
            changeNotice = 'VietQR tạm thời chưa khả dụng. Kiểm tra và xác nhận thanh toán với hộ.';
          });
          return;
        }
        retry = {
          'productId': '${widget.product['id']}',
          'quantityMinor': quantity,
          'expectedQuoteToken': priced['token'],
          'idempotencyKey': bookingKey(),
          'paymentMethod': method,
          'contact': {
            'name': name.text.trim(),
            'phone': phone.text.trim(),
            'email': widget.api.user?['email'],
          },
          if (note.text.trim().isNotEmpty) 'note': note.text.trim(),
        };
      }
      final result = await widget.api.request('POST', '/bookings/products', body: retry);
      if (!mounted) return;
      final id = object(result['booking'])['id'];
      await Navigator.of(context).pushReplacement<void, void>(
        MaterialPageRoute(builder: (_) => BookingDetailPage(api: widget.api, id: '$id')),
      );
    } catch (failure) {
      if (!mounted) return;
      setState(() {
        error = failure;
        if (failure is ApiFailure && !{
          'TIMEOUT','NETWORK_ERROR','INVALID_RESPONSE','INTERNAL_ERROR','DATABASE_UNAVAILABLE',
        }.contains(failure.code)) retry = null;
      });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme;
    final fixed = (quote?['unitPriceVnd'] ?? widget.product['fixedPriceVnd']) as int? ?? 0;
    final total = ((BigInt.from(fixed) * BigInt.from(quantity ?? 0) + BigInt.from(500)) ~/ BigInt.from(1000)).toInt();
    final locked = busy || retry != null;
    return Scaffold(
      appBar: AppBar(title: const Text('Đặt mua sản phẩm')),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 620),
          child: Form(
            key: form,
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (quote?['imageUrl'] case final String image)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: ApiPhoto(api:widget.api,url:image,authenticated:false,width:72,height:72),
                    ),
                  ),
                Text(titleOf(widget.product), style: style.titleLarge),
                Text("${money(fixed)}/${productUnitLabels[unit]} · Còn ${productQuantity(available)}"),
                const SizedBox(height: 12),
                TextFormField(
                  controller: count, enabled: !locked,
                  decoration: InputDecoration(
                    labelText: 'Số lượng (${productUnitLabels[unit]})',
                    suffixIcon: Wrap(children: [
                      IconButton(tooltip:'Giảm số lượng',icon:const Icon(Icons.remove_circle_outline),
                        onPressed: locked || (quantity ?? 0) <= 1000 ? null : () => setState(() => count.text = productQuantity(quantity! - 1000))),
                      IconButton(tooltip:'Tăng số lượng',icon:const Icon(Icons.add_circle_outline),
                        onPressed: locked || (quantity ?? 0) + 1000 > available ? null : () => setState(() => count.text = productQuantity((quantity ?? 0) + 1000))),
                    ]),
                  ),
                  keyboardType: TextInputType.numberWithOptions(decimal: fractionalProductUnit(unit)),
                  onChanged: (_) => setState(() {}),
                  validator: countError,
                ),
                const SizedBox(height: 12),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.place_outlined),
                  title: Text(pickup['title']?.toString() ?? 'Nhận tại hộ'),
                  subtitle: Text(pickup['address']?.toString() ?? ''),
                ),
                const SizedBox(height: 10),
                Text('Thông tin nhận sản phẩm', style: style.titleMedium),
                const SizedBox(height: 8),
                TextFormField(controller: name, enabled: !locked, maxLength: 150,
                  decoration: const InputDecoration(labelText: 'Tên khách'),
                  validator: (value) => (value ?? '').trim().isEmpty ? 'Nhập tên khách.' : null),
                const SizedBox(height: 8),
                TextFormField(controller: phone, enabled: !locked, keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(labelText: 'Số điện thoại'),
                  validator: (value) => RegExp(r'^\+?[0-9][0-9 ()-]{6,30}$').hasMatch((value ?? '').trim())
                    ? null : 'Nhập số điện thoại hợp lệ.'),
                const SizedBox(height: 12),
                TextFormField(controller: note, enabled: !locked, maxLength: 1000,
                  decoration: const InputDecoration(labelText: 'Ghi chú giờ nhận (không bắt buộc)')),
                const SizedBox(height: 8),
                Text('Phương thức thanh toán', style: style.titleMedium),
                Wrap(spacing: 8, runSpacing: 4, children: [
                  ChoiceChip(label: const Text('Thanh toán với hộ'),selected: method == 'AT_HOUSEHOLD',
                    onSelected: locked ? null : (_) => setState(() => method = 'AT_HOUSEHOLD')),
                  ChoiceChip(label: const Text('Chuyển khoản VietQR'),selected: method == 'BANK_TRANSFER',
                    onSelected: locked || quote?['bankTransferAvailable'] != true ? null : (_) => setState(() => method = 'BANK_TRANSFER')),
                ]),
                if (quote != null && quote?['bankTransferAvailable'] != true)
                  const Text('VietQR tạm thời chưa khả dụng. Bạn có thể thanh toán với hộ.'),
                if (changeNotice != null) Notice(changeNotice!),
                if (error != null) ErrorPanel(error!, retry: retry == null && !busy ? refresh : null),
              ],
            ),
          ),
        ),
      ),
      bottomNavigationBar: SafeArea(
        minimum: const EdgeInsets.all(16),
        child: Row(children: [
          Expanded(child: Text(money(total), style: style.titleLarge)),
          FilledButton(
            onPressed: busy ? null : placeOrder,
            child: Text(busy ? 'Đang xử lý…' : retry != null ? 'Thử gửi lại'
              : method == 'BANK_TRANSFER' ? 'Thanh toán ngay' : 'Xác nhận đặt mua'),
          ),
        ]),
      ),
    );
  }
}
