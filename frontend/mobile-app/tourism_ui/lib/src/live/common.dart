import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data.dart' show money;
import '../widgets.dart' show green, gray, Panel;
import 'api.dart';
import 'address_input.dart';
import 'media.dart' show ApiPhoto, DraftImages;
import 'host_daybook.dart'
    show hostGreen, hostTint, hostNote, hostStrong, householdPrice;

// Marker for a task with its own navigation. Does not change deep-link URLs.
class CustomerFocusRoute extends RouteSettings {
  const CustomerFocusRoute();
}

const mealValues = {'MENU', 'HOST_CHOICE'};

String foldSearchText(String value) {
  var result = value.trim().toLowerCase();
  for (final (plain, accents) in const [
    ('a', 'àáảãạăằắẳẵặâầấẩẫậ'),
    ('e', 'èéẻẽẹêềếểễệ'),
    ('i', 'ìíỉĩị'),
    ('o', 'òóỏõọôồốổỗộơờớởỡợ'),
    ('u', 'ùúủũụưừứửữự'),
    ('y', 'ỳýỷỹỵ'),
    ('d', 'đ'),
  ]) {
    result = result.replaceAll(RegExp('[$accents]'), plain);
  }
  return result;
}

const labels = {
  'CUSTOMER': 'Khách thành viên',
  'HOUSEHOLD': 'Chủ hộ',
  'ADMIN': 'Quản trị viên',
  'DRAFT': 'Bản nháp',
  'PENDING': 'Chờ xét duyệt',
  'APPROVED': 'Đã duyệt',
  'REJECTED': 'Cần điều chỉnh',
  'REVOKED': 'Đã thu hồi phê duyệt',
  'AVAILABLE': 'Đang cung cấp',
  'PAUSED': 'Tạm ngừng',
  'RETIRED': 'Ngừng hẳn',
  'COMING_SOON': 'Sắp có',
  'OUT_OF_SEASON': 'Tạm ngưng cung cấp',
  'DISCONTINUED': 'Đã ngừng',
  'VISIBLE': 'Công khai',
  'HIDDEN': 'Đang ẩn',
  'SHARED': 'Bán ghép',
  'EXCLUSIVE': 'Thuê riêng',
  'PER_NIGHT': 'Theo đêm',
  'PER_PERSON': 'Theo người',
  'PER_GROUP': 'Theo nhóm',
  'PER_TRIP': 'Theo chuyến',
  'FIXED_PACKAGE': 'Gói cố định',
  'PER_HOUR': 'Theo giờ',
  'PER_UNIT': 'Theo đơn vị',
  'SERVICE': 'Dịch vụ',
  'PRODUCT': 'Sản phẩm giới thiệu',
  'CONTENT': 'Nội dung',
};
String label(dynamic value) => labels[value] ?? value?.toString() ?? 'Chưa có';
String displayError(Object error) => error is ApiFailure
    ? error.display
    : 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.';
dynamic at(Json data, String key) {
  dynamic result = data;
  for (final part in key.split('.')) {
    result = result is Map ? result[part] : null;
  }
  return result;
}

void put(Json data, String key, dynamic value) {
  final parts = key.split('.');
  Json cursor = data;
  for (final part in parts.take(parts.length - 1)) {
    cursor = cursor.putIfAbsent(part, () => <String, dynamic>{}) as Json;
  }
  cursor[parts.last] = value;
}

String titleOf(Json row) =>
    object(row['profile'])['title'] as String? ??
    row['title'] as String? ??
    row['name'] as String? ??
    'Chưa đặt tên';
String objectId(Json row, String root) =>
    object(row[root])['id']?.toString() ?? row['id'].toString();
String dateLabel(dynamic value) {
  final date = DateTime.tryParse(value?.toString() ?? '');
  if (date == null) return 'Chưa có';
  final local = date.toUtc().add(const Duration(hours: 7));
  return '${local.day.toString().padLeft(2, '0')}/${local.month.toString().padLeft(2, '0')}/${local.year} ${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
}

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key});
  final dynamic status;
  @override
  Widget build(BuildContext context) {
    final (background, foreground) = switch (status) {
      'REJECTED' ||
      'REVOKED' => (const Color(0xFFFCEDE8), const Color(0xFF8D3426)),
      'PENDING' ||
      'PAUSED' => (const Color(0xFFFBF1DB), const Color(0xFF79501C)),
      'DRAFT' ||
      'HIDDEN' ||
      'RETIRED' => (const Color(0xFFEEF1EF), const Color(0xFF485954)),
      _ => (const Color(0xFFE7F4EC), green),
    };
    return Chip(
      label: Text(
        label(status),
        style: TextStyle(
          color: foreground,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
      backgroundColor: background,
      side: BorderSide.none,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
      visualDensity: VisualDensity.compact,
    );
  }
}

class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.error = false, this.action});
  final String text;
  final bool error;
  final Widget? action;
  @override
  Widget build(BuildContext context) {
    final tone = error ? const Color(0xFF8D3426) : green;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(13),
      margin: const EdgeInsets.symmetric(vertical: 8),
      decoration: BoxDecoration(
        color: error ? const Color(0xFFFCEDE8) : const Color(0xFFEDF5EF),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: tone.withValues(alpha: .18)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            error ? Icons.error_outline : Icons.info_outline,
            color: tone,
            size: 19,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Semantics(
                  liveRegion: error,
                  child: Text(text, style: TextStyle(color: tone, height: 1.5)),
                ),
                ?action,
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class ErrorPanel extends StatelessWidget {
  const ErrorPanel(this.error, {super.key, this.retry});
  final Object error;
  final VoidCallback? retry;
  @override
  Widget build(BuildContext context) => Notice(
    displayError(error),
    error: true,
    action: retry == null
        ? null
        : TextButton.icon(
            onPressed: retry,
            icon: const Icon(Icons.refresh),
            label: const Text('Thử lại'),
          ),
  );
}

class EmptyPanel extends StatelessWidget {
  const EmptyPanel(this.text, {super.key, this.action});
  final String text;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 24),
    child: Panel(
      child: Column(
        children: [
          DecoratedBox(
            decoration: BoxDecoration(
              color: const Color(0xFFE7F4EC),
              borderRadius: BorderRadius.circular(15),
            ),
            child: const Padding(
              padding: EdgeInsets.all(12),
              child: Icon(Icons.spa_outlined, size: 28, color: green),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            text,
            textAlign: TextAlign.center,
            style: const TextStyle(height: 1.6, color: gray),
          ),
          if (action != null)
            Padding(padding: const EdgeInsets.only(top: 12), child: action),
        ],
      ),
    ),
  );
}

class PageButtons extends StatelessWidget {
  const PageButtons({
    super.key,
    required this.page,
    required this.total,
    required this.onPage,
    this.pageSize = 20,
    this.busy = false,
  });
  final int page, total, pageSize;
  final bool busy;
  final ValueChanged<int> onPage;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 16),
    child: Row(
      children: [
        IconButton(
          tooltip: 'Trang trước',
          onPressed: !busy && page > 1 ? () => onPage(page - 1) : null,
          icon: const Icon(Icons.chevron_left),
        ),
        Expanded(
          child: Text(
            'Trang $page · $total kết quả',
            textAlign: TextAlign.center,
            style: const TextStyle(color: gray, fontSize: 12),
          ),
        ),
        IconButton(
          tooltip: 'Trang sau',
          onPressed: !busy && page * pageSize < total
              ? () => onPage(page + 1)
              : null,
          icon: const Icon(Icons.chevron_right),
        ),
      ],
    ),
  );
}

Widget hostReasonChips(ValueChanged<String>? select) => Wrap(
  spacing: 6,
  children: [
    for (final reason in [
      'Nhà có việc',
      'Thời tiết không thuận lợi',
      'Điều chỉnh giờ phục vụ',
      'Điều chỉnh số khách',
      'Điều chỉnh giá',
      'Đồ dùng chưa sẵn sàng',
      'Lý do khác',
    ])
      ActionChip(
        label: Text(reason),
        onPressed: select == null
            ? null
            : () => select(reason == 'Lý do khác' ? '' : reason),
      ),
  ],
);
Future<String?> askReason(
  BuildContext context,
  String title, {
  String action = 'Xác nhận',
  bool scrollable = false,
  bool quickReasons = false,
  String? description,
}) async {
  final controller = TextEditingController(), form = GlobalKey<FormState>();
  final result = await showDialog<String>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: Text(title),
      scrollable: scrollable,
      content: Form(
        key: form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (description != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: Text(description),
              ),
            if (quickReasons) hostReasonChips((text) => controller.text = text),
            TextFormField(
              controller: controller,
              autofocus: !quickReasons,
              maxLines: 4,
              maxLength: 2000,
              decoration: const InputDecoration(labelText: 'Lý do'),
              validator: (value) => value == null || value.trim().isEmpty
                  ? 'Vui lòng nhập lý do'
                  : null,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialog),
          child: const Text('Để sau'),
        ),
        FilledButton(
          onPressed: () {
            if (form.currentState!.validate()) {
              Navigator.pop(dialog, controller.text.trim());
            }
          },
          child: Text(action),
        ),
      ],
    ),
  );
  // The dialog owns this controller until its reverse transition completes.
  await Future<void>.delayed(const Duration(milliseconds: 300));
  controller.dispose();
  return result;
}

enum InputKind {
  administrativeArea,
  mapsLink,
  text,
  paragraph,
  integer,
  decimal,
  phone,
  email,
  password,
  date,
  time,
  lines,
  choice,
  reference,
  toggle,
  addons,
  sections,
}

class ReferenceSource {
  const ReferenceSource(
    this.path, {
    this.query = const {},
    this.root = '',
    this.public = false,
    this.readyPlaceOnly = false,
    this.acceptPlaceDraft = false,
    this.subtitle,
  });
  final String path, root;
  final Map<String, dynamic> query;
  final bool public;
  final bool readyPlaceOnly, acceptPlaceDraft;
  final String? Function(Json)? subtitle;

  bool selectable(Json row) {
    if (acceptPlaceDraft) return usablePlaceDraft(row);
    return !readyPlaceOnly || readyPlace(row);
  }
}

class FieldSpec {
  const FieldSpec(
    this.key,
    this.label, {
    this.kind = InputKind.text,
    this.required = false,
    this.min = 0,
    this.max = 999999999999999,
    this.minLength = 0,
    this.maxLength = 2000,
    this.maxItems = 32,
    this.itemLength = 500,
    this.hint,
    this.suggestions = const [],
    this.choices = const {},
    this.source,
    this.mealChoices = false,
    this.pattern,
    this.readOnly = false,
    this.pickerOnly = false,
    this.allowPastPickerDate = false,
    this.advanced = false,
    this.showWhenKey,
    this.showWhenValue,
  });
  final String key, label;
  final InputKind kind;
  final List<String> suggestions;
  final bool required, readOnly, advanced, pickerOnly, allowPastPickerDate;
  final bool mealChoices;
  final num min, max;
  final int minLength, maxLength, maxItems, itemLength;
  final String? hint, pattern;
  final Map<String, String> choices;
  final ReferenceSource? source;
  final String? showWhenKey;
  final Object? showWhenValue;
}

class _DishPhotoSelector extends StatefulWidget {
  const _DishPhotoSelector({
    required this.api,
    required this.path,
    required this.initial,
    required this.onChanged,
  });
  final TourismApi api;
  final String path;
  final String? initial;
  final ValueChanged<String?> onChanged;
  @override
  State<_DishPhotoSelector> createState() => _DishPhotoSelectorState();
}

class _DishPhotoSelectorState extends State<_DishPhotoSelector> {
  late String? selected = widget.initial;
  late Future<Json> gallery = load();
  Future<Json> load() => widget.api.request('GET', '${widget.path}/images');
  void choose(String? value) {
    setState(() => selected = value);
    widget.onChanged(value);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: gallery,
    builder: (context, snapshot) {
      if (snapshot.hasError)
        return ErrorPanel(
          snapshot.error!,
          retry: () => setState(() {
            gallery = load();
          }),
        );
      if (!snapshot.hasData) return const LinearProgressIndicator();
      final images = records(snapshot.data?['images']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            images.isEmpty
                ? 'Chưa có ảnh để chọn lại.'
                : 'Ảnh món · Chọn từ ảnh dịch vụ',
            style: hostNote,
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final (i, row) in images.indexed)
                if (row['url'] case final String url)
                  Semantics(
                    button: true,
                    label: 'Ảnh món ${i + 1}',
                    selected: url == '/media/$selected',
                    child: InkWell(
                      onTap: () => choose(url.split('/').last),
                      child: Stack(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(10),
                            child: ApiPhoto(
                              api: widget.api,
                              url: url,
                              width: 76,
                              height: 76,
                            ),
                          ),
                          if (url == '/media/$selected')
                            const CircleAvatar(
                              radius: 14,
                              backgroundColor: hostGreen,
                              child: Icon(
                                Icons.check,
                                color: Colors.white,
                                size: 18,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
            ],
          ),
          if (selected != null)
            TextButton(
              onPressed: () => choose(null),
              child: const Text('Bỏ chọn ảnh món'),
            ),
        ],
      );
    },
  );
}

class DataForm extends StatefulWidget {
  final bool? mealsOnly;
  const DataForm({
    super.key,
    required this.api,
    required this.title,
    required this.fields,
    required this.save,
    this.initial = const {},
    this.description,
    this.initialReferenceTitles = const {},
    this.beforeActions,
    this.hostIntro,
    this.serviceImagesPath,
    this.dishFiles,
    this.hostNext,
    this.hostSlot,
    this.hostIntroduction,
    this.hostDirty,
    this.hasExtraOffers,
    this.hostSaveDraft = false,
    this.hostTools = false,
    this.emptyReferenceAction,
    this.referenceMetadata = const {},
    this.mealsOnly,
    this.onReferenceChanged,
    this.action = 'Lưu nháp',
    this.validatePayload,
    this.confirm,
    this.memberOnly = true,
  });
  final TourismApi api;
  final String title, action;
  final String? description;
  final List<FieldSpec> fields;
  final Json initial;
  final Map<String, String> initialReferenceTitles;
  final Widget? beforeActions, hostIntro;
  final String? hostNext, hostIntroduction, serviceImagesPath;
  final Map<String, DraftImages>? dishFiles;
  final Widget? hostSlot;
  final bool Function()? hostDirty, hasExtraOffers;
  final bool hostSaveDraft, hostTools;
  final Widget? Function(BuildContext, String)? emptyReferenceAction;
  final Map<String, Json> referenceMetadata;
  final void Function(String, Json)? onReferenceChanged;
  final Future<Json> Function(Json data) save;
  final String? Function(Json)? validatePayload;
  final Future<bool?> Function(BuildContext, Json, Map<String, String>)?
  confirm;
  final bool memberOnly;
  @override
  State<DataForm> createState() => _DataFormState();
}

class _DataFormState extends State<DataForm> {
  late final int sessionEpoch = widget.api.epoch;
  final _form = GlobalKey<FormState>();
  final _controllers = <String, TextEditingController>{};
  final _values = <String, dynamic>{};
  final _referenceTitles = <String, String>{};
  final _referenceMetadata = <String, Json>{};
  bool _busy = false;
  bool _showPassword = false;
  bool _changed = false;
  bool _details = false;
  final _scroll = ScrollController();
  bool get _steps => widget.hostNext != null;
  bool get _intro => _steps && !_details;
  bool inIntro(FieldSpec f) => const {
    'title',
    'body',
    'categoryId',
    'placeId',
    'defaultPlaceId',
    'details.categoryId',
    'defaultDurationMinutes',
    'details.locality',
    'details.contactPhone',
    'details.address',
    'details.initialPlaceName',
  }.contains(f.key);
  void page(bool details) {
    FocusScope.of(context).unfocus();
    setState(() {
      _details = details;
      _validationMessage = null;
      _error = null;
    });
    if (_scroll.hasClients) _scroll.jumpTo(0);
  }

  bool _checkingExit = false;
  bool get _protectDraft =>
      (widget.api.isHousehold || widget.hostTools) &&
      widget.memberOnly &&
      (_changed ||
          widget.hostDirty?.call() == true ||
          widget.fields.any(
            (f) => _values[f.key] != at(widget.initial, f.key),
          ));

  Future<void> _onBack(bool popped, Object? result) async {
    if (popped || _checkingExit || _busy) return;
    if (_steps && _details) {
      page(false);
      return;
    }
    if (!_protectDraft) {
      Navigator.pop(context);
      return;
    }
    _checkingExit = true;
    final leave = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Bỏ thay đổi?'),
        content: const Text('Thông tin vừa nhập chưa được lưu.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Tiếp tục nhập'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Bỏ thay đổi'),
          ),
        ],
      ),
    );
    _checkingExit = false;
    if (mounted &&
        leave == true &&
        !_busy &&
        widget.api.epoch == sessionEpoch) {
      Navigator.of(context).pop();
    }
  }

  Object? _error;
  String? _validationMessage;
  final _fieldErrors = <String, String>{};
  final _advanced = ExpansibleController();
  String? get categoryCode =>
      _referenceMetadata['categoryId']?['code']?.toString();
  final rentalRates = <String, String>{};
  static const periods = {'HOUR': 'giờ', 'DAY': 'ngày', 'TRIP': 'chuyến'};
  bool get rental => categoryCode == 'EQUIPMENT_RENTAL';
  bool get transport => categoryCode == 'TRANSPORT';
  bool get mealCategory =>
      widget.mealsOnly ??
      (_referenceMetadata['categoryId']?['code'] == 'CUISINE');
  @override
  void initState() {
    super.initState();
    _referenceTitles.addAll(widget.initialReferenceTitles);
    _referenceMetadata.addAll(widget.referenceMetadata);
    for (final f in widget.fields) {
      final value = at(widget.initial, f.key);
      _values[f.key] = value;
      if (![
        InputKind.choice,
        InputKind.reference,
        InputKind.toggle,
        InputKind.addons,
        InputKind.sections,
      ].contains(f.kind)) {
        _controllers[f.key] = TextEditingController(
          text:
              widget.hostSlot != null &&
                  f.kind == InputKind.date &&
                  value != null
              ? value.toString().split('-').reversed.join('/')
              : f.kind == InputKind.lines
              ? (value is List ? value.join('\n') : '')
              : value?.toString() ?? '',
        );
      }
      if (f.kind == InputKind.reference &&
          value != null &&
          !_referenceTitles.containsKey(f.key)) {
        resolveReference(f, value.toString());
      }
    }
  }

  Future<void> resolveReference(FieldSpec field, String id) async {
    final source = field.source!;
    try {
      final data = await widget.api.request(
        'GET',
        source.root.isEmpty ? source.path : '${source.path}/$id',
        query: source.root.isEmpty ? {...source.query, 'pageSize': 100} : null,
        authenticated: !source.public,
      );
      final matches = source.root.isEmpty
          ? records(data['items']).where((row) => row['id'].toString() == id)
          : [data];
      if (mounted &&
          matches.isNotEmpty &&
          _values[field.key]?.toString() == id) {
        setState(() {
          _referenceTitles[field.key] = titleOf(matches.first);
          _referenceMetadata[field.key] = matches.first;
        });
      }
    } catch (_) {
      // Retain the existing reference when its display label is unavailable.
    }
  }

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    _scroll.dispose();
    _advanced.dispose();
    super.dispose();
  }

  String? _validate(FieldSpec f, String? input) {
    final value = widget.hostSlot != null && f.kind == InputKind.date
        ? (input ?? '').trim().split('/').reversed.join('-')
        : f.kind == InputKind.password
        ? (input ?? '')
        : (input?.trim() ?? '');
    if (value.isEmpty) {
      return f.required ? 'Vui lòng nhập ${f.label.toLowerCase()}' : null;
    }
    if (f.kind == InputKind.lines) {
      final rows = value
          .split('\n')
          .map((s) => s.trim())
          .where((s) => s.isNotEmpty)
          .toList();
      if (rows.length > f.maxItems ||
          rows.any((s) => s.length > f.itemLength)) {
        return 'Tối đa ${f.maxItems} dòng, mỗi dòng ${f.itemLength} ký tự';
      }
    } else if (value.length < f.minLength || value.length > f.maxLength) {
      return 'Nhập từ ${f.minLength} đến ${f.maxLength} ký tự';
    }
    if (f.kind == InputKind.integer) {
      if (!(f.min < 0 ? RegExp(r'^-?\d+$') : RegExp(r'^\d+$')).hasMatch(
        value,
      )) {
        return 'Nhập số nguyên';
      }
      final number = int.tryParse(value);
      if (number == null || number < f.min || number > f.max) {
        return 'Giá trị từ ${f.min} đến ${f.max}';
      }
    }
    if (f.kind == InputKind.decimal) {
      final number = double.tryParse(value);
      if (number == null ||
          !number.isFinite ||
          number < f.min ||
          number > f.max) {
        return 'Giá trị từ ${f.min} đến ${f.max}';
      }
    }
    if (f.kind == InputKind.time &&
        !RegExp(r'^([01][0-9]|2[0-3]):[0-5][0-9]$').hasMatch(value)) {
      return 'Nhập giờ HH:mm, ví dụ 14:00';
    }
    if (f.kind == InputKind.email &&
        !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value)) {
      return 'Email chưa hợp lệ';
    }
    if (f.kind == InputKind.phone &&
        (value.length < 8 ||
            value.length > 32 ||
            !RegExp(r'^\+?[0-9 ()-]+$').hasMatch(value))) {
      return 'Số điện thoại từ 8 đến 32 ký tự';
    }
    if (f.pattern != null && !RegExp(f.pattern!).hasMatch(value)) {
      return 'Định dạng chưa hợp lệ';
    }
    return _fieldErrors[f.key];
  }

  bool visible(FieldSpec field) {
    if (field.key == 'unitPriceVnd' &&
        _values['mealMode'] == 'MENU' &&
        (widget.initial['unitPriceVnd'] ?? 0) == 0)
      return false;
    if (field.key == 'quickOffer.scopeDescription' && !mealCategory)
      return false;
    if (rental && field.key == 'quickOffer.unitPriceVnd') return false;
    if (field.key == 'quickOffer.scopeDescription' &&
        _values['quickOffer.pricingType'] == 'MENU')
      return false;
    if (field.key == 'mealMode' &&
        !mealCategory &&
        !mealValues.contains(_values[field.key]))
      return false;
    if (field.key == 'addons' &&
        _values['mealMode'] == 'HOST_CHOICE' &&
        records(_values['addons']).isEmpty)
      return false;
    if (mealCategory &&
        field.key == 'details.participationConditions' &&
        at(widget.initial, field.key) == null)
      return false;
    if (widget.hostTools &&
        field.key == 'quickOffer.unitPriceVnd' &&
        _values['quickOffer.pricingType'] == 'MENU') {
      return false;
    }
    if (field.showWhenKey == null) return true;
    final value = _values[field.showWhenKey], expected = field.showWhenValue;
    return expected is Set ? expected.contains(value) : value == expected;
  }

  Json payload() {
    final result = <String, dynamic>{};
    for (final f in widget.fields) {
      if (!visible(f)) continue;
      dynamic value;
      if (_controllers.containsKey(f.key)) {
        final text = _controllers[f.key]!.text;
        final trimmed = f.kind == InputKind.password ? text : text.trim();
        if (trimmed.isEmpty &&
            !f.required &&
            ![
              InputKind.lines,
              InputKind.paragraph,
              InputKind.text,
            ].contains(f.kind)) {
          continue;
        }
        value = switch (f.kind) {
          InputKind.integer => int.tryParse(trimmed),
          InputKind.decimal => double.tryParse(trimmed),
          InputKind.date when f.pickerOnly || widget.hostSlot != null =>
            trimmed.split('/').reversed.join('-'),
          InputKind.lines =>
            trimmed
                .split('\n')
                .map((s) => s.trim())
                .where((s) => s.isNotEmpty)
                .toList(),
          _ => trimmed,
        };
        if (trimmed.isEmpty &&
            !f.required &&
            (f.kind == InputKind.text ||
                (f.kind == InputKind.paragraph && f.key != 'body'))) {
          continue;
        }
      } else {
        value = _values[f.key];
        if (f.kind == InputKind.toggle) value = value == true;
        if ([InputKind.addons, InputKind.sections].contains(f.kind)) {
          value = value ?? [];
        }
      }
      if (value == null && f.kind != InputKind.reference) continue;
      put(result, f.key, value);
    }
    if (_values['mealMode'] == 'MENU' &&
        widget.fields.any((f) => f.key == 'unitPriceVnd'))
      result['unitPriceVnd'] ??= 0;
    if (rental && result['quickOffer'] != null && rentalRates.isNotEmpty) {
      result['quickOffer']['rates'] = {
        for (final e in rentalRates.entries) e.key: int.tryParse(e.value),
      };
      result['quickOffer']['unitPriceVnd'] = int.tryParse(
        rentalRates.values.first,
      );
    }
    return result;
  }

  Future<void> submit({bool draft = false, bool slotDraft = false}) async {
    if (widget.memberOnly && widget.api.epoch != sessionEpoch) {
      return;
    }
    _fieldErrors.clear();
    if (_busy) return;
    final invalid = _form.currentState!.validateGranularly();
    if (invalid.isNotEmpty) {
      if (widget.fields.any(
        (field) =>
            field.advanced &&
            invalid.any(
              (state) => state.widget.key == ValueKey('field-${field.key}'),
            ),
      )) {
        _advanced.expand();
      }
      if (widget.hostTools && invalid.first.mounted) {
        Scrollable.ensureVisible(invalid.first.context, alignment: .2);
      }
      return;
    }
    if (_intro && !draft) {
      page(true);
      return;
    }
    if (draft &&
        (widget.hasExtraOffers?.call() == true ||
            _controllers['quickOffer.scopeDescription']?.text.isNotEmpty ==
                true ||
            _controllers['quickOffer.unitPriceVnd']?.text.isNotEmpty == true ||
            records(_values['quickOffer.addons']).isNotEmpty ||
            _controllers['quickOffer.maxParticipants']?.text.isNotEmpty ==
                true)) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Lưu nháp chưa có giá?'),
          content: const Text(
            'Giá và thực đơn bạn vừa nhập chưa được lưu. Chọn Tiếp tục để giữ các thông tin này.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Quay lại'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Chỉ lưu giới thiệu'),
            ),
          ],
        ),
      );
      if (!mounted || confirmed != true || sessionEpoch != widget.api.epoch) {
        return;
      }
    }
    final data = payload();
    if (draft) data.remove('quickOffer');
    if (slotDraft) data['publishMode'] = 'DRAFT';
    final message = widget.validatePayload?.call(data);
    if (message != null) {
      setState(() {
        _error = null;
        _validationMessage = message;
        if (widget.hostTools && _scroll.hasClients) _scroll.jumpTo(0);
      });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _validationMessage = null;
    });
    try {
      if (widget.confirm != null) {
        final confirmed = await widget.confirm!(
          context,
          data,
          _referenceTitles,
        );
        if (confirmed != true ||
            !mounted ||
            (widget.memberOnly && widget.api.epoch != sessionEpoch)) {
          return;
        }
      }
      final result = await widget.save(data);
      if (mounted) {
        Navigator.pop(
          context,
          draft ? {...result, "_draftOnly": true} : result,
        );
      }
    } catch (error) {
      if (mounted) {
        if (error is ApiFailure) {
          for (final issue in error.issues) {
            final path = issue['path'];
            if (path is List) {
              final key = path
                  .join('.')
                  .replaceFirst('initialOffer.', 'quickOffer.');
              if (_steps &&
                  widget.fields.any((f) => f.key == key && inIntro(f))) {
                _details = false;
              }
              _fieldErrors[key] = 'Vui lòng kiểm tra lại thông tin';
            }
          }
          if (widget.fields.any(
            (f) => f.advanced && _fieldErrors.containsKey(f.key),
          )) {
            _advanced.expand();
          }
        }
        setState(() => _error = error);
        if (widget.hostTools && _scroll.hasClients) _scroll.jumpTo(0);
        _form.currentState?.validate();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> editCollection(FieldSpec field, {int? index}) async {
    final rows = records(_values[field.key]);
    final addon = field.kind == InputKind.addons;
    final menu =
        addon &&
        (field.key == 'quickOffer.addons' ||
            (_values['mealMode'] ?? widget.initial['mealMode']) == 'MENU');
    final fields = addon
        ? [
            if (!menu)
              const FieldSpec(
                'key',
                'Mã phụ phí',
                required: true,
                maxLength: 64,
                pattern: r'^[A-Za-z0-9_-]+$',
              ),
            FieldSpec(
              'name',
              menu ? 'Tên món ăn' : 'Tên phụ phí',

              required: true,
              maxLength: 150,
            ),
            FieldSpec(
              'unitPriceVnd',
              menu ? 'Giá bán (đ)' : 'Giá VND',
              kind: InputKind.integer,
              required: true,
            ),
            if (menu) ...const [
              FieldSpec('description', 'Mô tả món', maxLength: 500),
              FieldSpec('note', 'Lưu ý về nguyên liệu', maxLength: 500),
            ],
            if (!menu || index != null && rows[index]['maxQuantity'] != null)
              FieldSpec(
                'maxQuantity',
                menu ? 'Giới hạn mỗi đơn (nếu cần)' : 'Số lượng tối đa',
                kind: InputKind.integer,
                advanced: menu,

                required: !menu,
                min: 1,
                max: 100000,
              ),
            FieldSpec(
              'isActive',
              menu ? 'Đang bán món này' : 'Đang áp dụng',
              kind: InputKind.toggle,
            ),
          ]
        : const [
            FieldSpec(
              'heading',
              'Tiêu đề đoạn',
              required: true,
              maxLength: 150,
            ),
            FieldSpec(
              'text',
              'Nội dung đoạn',
              kind: InputKind.paragraph,
              required: true,
              maxLength: 4000,
            ),
          ];
    final dishKey = menu
        ? (index == null
              ? 'dish_${DateTime.now().microsecondsSinceEpoch}'
              : rows[index]['key'].toString())
        : '';
    DraftImages? picked = widget.dishFiles?[dishKey];
    Object? pickError;
    bool choosing = false;
    String? photoKey = menu && index != null
        ? rows[index]['photoKey'] as String?
        : null;
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: menu
              ? (index == null ? 'Thêm món ăn' : 'Chỉnh sửa món ăn')
              : addon
              ? 'Khoản phụ phí'
              : 'Phần giới thiệu',
          action: menu ? 'Lưu món' : 'Lưu phần này',
          hostIntro: !menu
              ? null
              : StatefulBuilder(
                  builder: (context, refresh) => Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (widget.dishFiles != null) ...[
                        Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: Row(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(14),
                                child: SizedBox.square(
                                  dimension: 80,
                                  child: picked == null
                                      ? const ColoredBox(
                                          color: hostTint,
                                          child: Icon(
                                            Icons.add_a_photo_outlined,
                                            color: hostGreen,
                                          ),
                                        )
                                      : FutureBuilder(
                                          future: picked!.files.first
                                              .readAsBytes(),
                                          builder: (_, s) => s.hasData
                                              ? Image.memory(
                                                  s.data!,
                                                  fit: BoxFit.cover,
                                                  errorBuilder: (_, _, _) =>
                                                      const Icon(
                                                        Icons
                                                            .image_not_supported_outlined,
                                                      ),
                                                )
                                              : const Center(
                                                  child:
                                                      CircularProgressIndicator(),
                                                ),
                                        ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: TextButton.icon(
                                  icon: const Icon(Icons.camera_alt_outlined),
                                  label: Text(
                                    choosing
                                        ? 'Đang chọn…'
                                        : picked == null
                                        ? 'Thêm ảnh món'
                                        : 'Đổi ảnh',
                                  ),
                                  onPressed: choosing
                                      ? null
                                      : () async {
                                          refresh(() {
                                            choosing = true;
                                            pickError = null;
                                          });
                                          final selection = DraftImages();
                                          await selection.pick(forAvatar: true);
                                          if (!context.mounted) return;
                                          refresh(() {
                                            choosing = false;
                                            pickError = selection.error;
                                            if (selection.avatar != null) {
                                              selection.files.add(
                                                selection.avatar!,
                                              );
                                              selection.avatar = null;
                                              picked = selection;
                                              photoKey = null;
                                            }
                                          });
                                        },
                                ),
                              ),
                              if (picked != null)
                                IconButton(
                                  tooltip: 'Bỏ ảnh',
                                  icon: const Icon(Icons.close),
                                  onPressed: () => refresh(() => picked = null),
                                ),
                            ],
                          ),
                        ),
                        if (pickError != null) ErrorPanel(pickError!),
                      ],
                      if (widget.serviceImagesPath != null && picked == null)
                        _DishPhotoSelector(
                          api: widget.api,
                          path: widget.serviceImagesPath!,
                          initial: photoKey,
                          onChanged: (value) => photoKey = value,
                        ),
                    ],
                  ),
                ),
          fields: fields,
          hostTools: menu,
          initial: {
            if (menu) 'unit': 'phần',
            if (index == null) 'isActive': true else ...rows[index],
          },
          description: addon && !menu
              ? 'Chỉ thêm khoản không cần giữ đồ dùng riêng. Xe đạp, thuyền hoặc thiết bị hữu hạn phải được kiểm tra khả dụng.'
              : null,
          validatePayload: (data) =>
              addon &&
                  !menu &&
                  rows.asMap().entries.any(
                    (entry) =>
                        entry.key != index && entry.value['key'] == data['key'],
                  )
              ? 'Mã phụ phí không được trùng'
              : null,
          save: (data) async => {
            ...data,
            if (menu) ...{
              'key': dishKey,
              'unit': index == null ? 'phần' : rows[index]['unit'] ?? 'phần',
            },
            if (menu && photoKey != null) 'photoKey': photoKey,
            if (addon) 'resourceFree': true,
          },
        ),
      ),
    );
    if (result != null && mounted) {
      setState(() {
        if (menu && widget.dishFiles != null) {
          if (picked != null)
            widget.dishFiles![dishKey] = picked!;
          else
            widget.dishFiles!.remove(dishKey);
        }
        if (index == null) {
          rows.add(result);
        } else {
          rows[index] = result;
        }
        _values[field.key] = rows;
      });
    }
  }

  Future<void> chooseDateOrTime(FieldSpec field) async {
    final controller = _controllers[field.key]!;
    if (field.kind == InputKind.date) {
      final now = DateTime.now().toUtc().add(const Duration(hours: 7));
      final first = field.pickerOnly && !field.allowPastPickerDate
          ? DateTime(now.year, now.month, now.day)
          : DateTime(2000);
      final last = DateTime(2099, 12, 31);
      final initial = DateTime.tryParse(
        field.pickerOnly || widget.hostSlot != null
            ? controller.text.split('/').reversed.join('-')
            : controller.text,
      );
      final picked = await showDatePicker(
        context: context,
        helpText: field.pickerOnly ? field.label : null,
        initialEntryMode: field.pickerOnly
            ? DatePickerEntryMode.calendarOnly
            : DatePickerEntryMode.calendar,
        firstDate: first,
        lastDate: last,
        initialDate:
            initial != null &&
                !initial.isBefore(first) &&
                !initial.isAfter(last)
            ? initial
            : null,
      );
      if (picked != null && mounted) {
        final iso = picked.toIso8601String().substring(0, 10);
        if (widget.hostSlot != null) {
          setState(() {
            controller.text = iso.split('-').reversed.join('/');
            _changed = true;
          });
        } else {
          controller.text = field.pickerOnly
              ? iso.split('-').reversed.join('/')
              : iso;
        }
      }
      return;
    }
    final parts = controller.text.split(':');
    final hour = int.tryParse(parts.first);
    final minute = parts.length == 2 ? int.tryParse(parts.last) : null;
    final picked = await showTimePicker(
      context: context,
      initialTime:
          hour != null &&
              hour >= 0 &&
              hour <= 23 &&
              minute != null &&
              minute >= 0 &&
              minute <= 59
          ? TimeOfDay(hour: hour, minute: minute)
          : TimeOfDay.now(),
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(alwaysUse24HourFormat: true),
        child: child!,
      ),
    );
    if (picked != null && mounted) {
      controller.text =
          '${picked.hour.toString().padLeft(2, '0')}:${picked.minute.toString().padLeft(2, '0')}';
    }
  }

  Widget field(FieldSpec f) {
    if (f.kind == InputKind.administrativeArea) {
      return AdministrativeAreaInput(
        controller: _controllers[f.key]!,
        busy: _busy,
        label: f.label,
        validator: (value) => _validate(f, value),
      );
    }
    if (f.kind == InputKind.mapsLink) {
      return MapsLinkInput(
        controller: _controllers[f.key]!,
        busy: _busy,
        address: () => [
          for (final key in ['details.address', 'details.locality'])
            _controllers[key]?.text ?? '',
        ].where((part) => part.trim().isNotEmpty).join(', '),
      );
    }
    if (f.kind == InputKind.toggle) {
      return SwitchListTile.adaptive(
        contentPadding: EdgeInsets.zero,
        title: Text(f.label),
        value: _values[f.key] == true,
        onChanged: _busy || f.readOnly
            ? null
            : (v) => setState(() => _values[f.key] = v),
      );
    }
    if (f.key == 'quickOffer.pricingType' && widget.hostTools) {
      if (rental)
        return FormField<bool>(
          validator: (_) =>
              rentalRates.isEmpty ? 'Chọn ít nhất một hình thức thuê' : null,
          builder: (state) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Hình thức cho thuê', style: hostStrong),
              const SizedBox(height: 8),
              for (final p in periods.entries)
                Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: Column(
                    children: [
                      CheckboxListTile(
                        controlAffinity: ListTileControlAffinity.leading,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 8,
                        ),
                        title: Text('Thuê theo ${p.value}'),
                        value: rentalRates.containsKey(p.key),
                        onChanged: _busy
                            ? null
                            : (on) => setState(() {
                                if (on == true) {
                                  rentalRates[p.key] = '';
                                } else {
                                  rentalRates.remove(p.key);
                                }
                                state.didChange(true);
                              }),
                      ),
                      if (rentalRates.containsKey(p.key))
                        Padding(
                          padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                          child: TextFormField(
                            key: ValueKey(p.key),
                            initialValue: rentalRates[p.key],
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              labelText: 'Giá mỗi đơn vị / ${p.value}',
                              suffixText: 'đ',
                              helperText: p.key == 'DAY'
                                  ? 'Mỗi 24 giờ, làm tròn lên'
                                  : p.key == 'HOUR'
                                  ? 'Tính theo số phút của buổi'
                                  : null,
                            ),
                            onChanged: (v) => rentalRates[p.key] = v.replaceAll(
                              RegExp(r'[., ]'),
                              '',
                            ),
                            validator: (_) {
                              final n = int.tryParse(rentalRates[p.key] ?? '');
                              return n == null || n < 1 || n > 999999999999999
                                  ? 'Nhập giá hợp lệ'
                                  : null;
                            },
                          ),
                        ),
                    ],
                  ),
                ),
              if (state.hasError)
                Text(
                  state.errorText!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
            ],
          ),
        );
      if (!mealCategory && !rental && !transport)
        return const SizedBox.shrink();
      return FormField<String>(
        key: ValueKey('field-${f.key}'),
        initialValue: _values[f.key],
        validator: (_) =>
            _values[f.key] == null ? 'Chọn cách tính tiền hoặc lưu nháp' : null,
        builder: (state) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              mealCategory ? 'Hình thức phục vụ' : 'Đơn vị tính giá',
              style: hostStrong,
            ),
            const SizedBox(height: 8),
            if (mealCategory) ...[
              pricingChoice(
                state,
                f,
                'HOST_CHOICE',
                'Bữa ăn gia đình',
                Icons.restaurant_outlined,
              ),
              pricingChoice(
                state,
                f,
                'MENU',
                'Gọi món theo thực đơn',
                Icons.restaurant_menu,
              ),
            ] else ...[
              if (transport)
                pricingChoice(
                  state,
                  f,
                  'PER_PERSON',
                  'Theo người',
                  Icons.person_outline,
                ),
              pricingChoice(
                state,
                f,
                'PER_UNIT',
                'Theo xe hoặc dụng cụ',
                Icons.pedal_bike_outlined,
              ),
              if (rental)
                pricingChoice(
                  state,
                  f,
                  'PER_HOUR',
                  'Theo giờ sử dụng',
                  Icons.schedule_outlined,
                ),
              pricingChoice(
                state,
                f,
                'PER_TRIP',
                'Theo chuyến',
                Icons.route_outlined,
              ),
            ],
            if (state.hasError)
              Text(
                state.errorText!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
          ],
        ),
      );
    }
    if (f.kind == InputKind.choice) {
      final value = _values[f.key]?.toString();
      final choices = {
        ...f.choices,
        if (value != null && !f.choices.containsKey(value))
          value: 'Giá trị đã lưu',
      };
      if (f.key == 'priceMode' && choices.containsKey('FIXED')) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(f.label, style: Theme.of(context).textTheme.titleMedium),
            RadioGroup<String>(
              groupValue: value,
              onChanged: (next) => setState(() => _values[f.key] = next),
              child: Column(children: [
                for (final choice in choices.entries)
                  RadioListTile<String>(
                    key: ValueKey('product-price-${choice.key}'),
                    contentPadding: EdgeInsets.zero,
                    visualDensity: VisualDensity.compact,
                    title: Text(choice.value),
                    value: choice.key,
                    enabled: !_busy && !f.readOnly,
                  ),
              ]),
            ),
          ],
        );
      }
      if (f.key == 'pricingType' &&
          widget.fields.any((f) => f.key == 'participationMode')) {
        // Keep an older contract selectable without offering it for new rates.
        final allowed = rental
            ? {'PER_UNIT', 'PER_HOUR', 'PER_TRIP'}
            : transport
            ? {'PER_PERSON', 'PER_UNIT', 'PER_TRIP'}
            : {'PER_PERSON'};
        choices.removeWhere(
          (key, _) => key != widget.initial[f.key] && !allowed.contains(key),
        );
        if (choices.length == 1)
          return Text(
            'Giá ${choices.values.first.toLowerCase()}',
            style: hostNote,
          );
      }
      if (f.key == 'mealMode' && mealCategory && mealValues.contains(value))
        choices.remove('NONE');
      if (f.mealChoices && !mealCategory && !mealValues.contains(value)) {
        choices.removeWhere((key, _) => mealValues.contains(key));
      }
      return DropdownButtonFormField<String>(
        key: ValueKey('field-${f.key}'),
        initialValue: value,
        decoration: InputDecoration(labelText: f.label, helperText: f.hint),
        isExpanded: true,
        items: choices.entries
            .map(
              (e) => DropdownMenuItem(
                value: e.key,
                child: Text(e.value, overflow: TextOverflow.ellipsis),
              ),
            )
            .toList(),
        onChanged: _busy || f.readOnly
            ? null
            : (v) => setState(() => _values[f.key] = v),
        validator: (value) => f.required && value == null
            ? 'Vui lòng chọn ${f.label.toLowerCase()}'
            : _fieldErrors[f.key],
      );
    }
    if (f.kind == InputKind.reference) {
      return FormField<String>(
        initialValue: _values[f.key]?.toString(),
        validator: (value) => f.required && _values[f.key] == null
            ? 'Vui lòng chọn ${f.label.toLowerCase()}'
            : _fieldErrors[f.key],
        builder: (state) => Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            OutlinedButton.icon(
              key: ValueKey('field-${f.key}'),
              onPressed: _busy || f.readOnly
                  ? null
                  : () async {
                      final row = await Navigator.push<Json>(
                        context,
                        MaterialPageRoute(
                          builder: (_) => ReferencePicker(
                            api: widget.api,
                            title: f.label,
                            source: f.source!,
                            mealsOnly: f.key == 'categoryId'
                                ? widget.mealsOnly ??
                                      (widget.hostTools &&
                                              _referenceMetadata.containsKey(
                                                'categoryId',
                                              )
                                          ? mealCategory
                                          : null)
                                : null,
                            nullable: !f.required,
                            emptyAction: widget.emptyReferenceAction?.call(
                              context,
                              f.key,
                            ),
                          ),
                        ),
                      );
                      if (row != null && mounted) {
                        setState(() {
                          _values[f.key] = row['id'];
                          _referenceTitles[f.key] = row['title'];
                          _referenceMetadata[f.key] = row;
                          widget.onReferenceChanged?.call(f.key, row);
                          if (f.key == 'categoryId' &&
                              mealCategory &&
                              !mealValues.contains(
                                _values['quickOffer.pricingType'],
                              )) {
                            _values['quickOffer.pricingType'] = 'HOST_CHOICE';
                          }
                          if (f.key == 'categoryId' && !mealCategory) {
                            _values['quickOffer.pricingType'] = rental
                                ? 'PER_UNIT'
                                : 'PER_PERSON';
                          }
                          state.didChange(row['id']);
                        });
                      }
                    },
              icon: const Icon(Icons.location_on_outlined),
              label: Text(
                '${f.label}: ${_referenceTitles[f.key] ?? (_values[f.key] != null ? 'Đã lưu lựa chọn' : 'Chưa chọn')}',
              ),
            ),
            if (f.hint != null &&
                (widget.hostSlot == null || _values[f.key] == null))
              Text(f.hint!, style: const TextStyle(color: gray, fontSize: 12)),
            if (state.errorText != null)
              Text(
                state.errorText!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
          ],
        ),
      );
    }
    if ([InputKind.addons, InputKind.sections].contains(f.kind)) {
      final rows = records(_values[f.key]);
      final menu =
          f.kind == InputKind.addons &&
          (f.key == 'quickOffer.addons' ||
              (_values['mealMode'] ?? widget.initial['mealMode']) == 'MENU');
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(f.label, style: const TextStyle(fontWeight: FontWeight.bold)),
          for (final (index, row) in rows.indexed)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text((row['name'] ?? row['heading']).toString()),
              subtitle: Text(
                f.kind == InputKind.addons
                    ? [
                        '${money(row['unitPriceVnd'] as int)}${row['unit'] == null ? '' : '/${row['unit']}'}',
                        if (widget.dishFiles?.containsKey(row['key']) == true ||
                            row['photoKey'] != null)
                          '· Có ảnh',
                        if (row['maxQuantity'] != null)
                          '· tối đa ${row['maxQuantity']}',
                        if (row['isActive'] == false) '· Tạm ngưng',
                      ].join(' ')
                    : row['text'].toString(),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
              onTap: _busy ? null : () => editCollection(f, index: index),
              trailing: IconButton(
                tooltip: 'Bỏ phần này',
                onPressed: _busy
                    ? null
                    : () => setState(() {
                        rows.removeAt(index);
                        _values[f.key] = rows;
                      }),
                icon: const Icon(Icons.remove_circle_outline),
              ),
            ),
          if (rows.length < f.maxItems)
            TextButton.icon(
              onPressed: _busy ? null : () => editCollection(f),
              icon: const Icon(Icons.add),
              label: Text(menu ? 'Thêm món' : 'Thêm một phần'),
            ),
        ],
      );
    }
    return TextFormField(
      key: ValueKey('field-${f.key}'),
      controller: _controllers[f.key],
      readOnly: _busy || f.readOnly || f.pickerOnly,
      onTap: f.pickerOnly && !_busy && !f.readOnly
          ? () => chooseDateOrTime(f)
          : null,
      obscureText: f.kind == InputKind.password && !_showPassword,
      autocorrect: f.kind != InputKind.password,
      enableSuggestions: f.kind != InputKind.password,
      maxLines: f.key == 'quickOffer.scopeDescription'
          ? 2
          : [InputKind.paragraph, InputKind.lines].contains(f.kind)
          ? 4
          : 1,
      keyboardType: switch (f.kind) {
        InputKind.integer => TextInputType.numberWithOptions(signed: f.min < 0),
        InputKind.decimal => const TextInputType.numberWithOptions(
          decimal: true,
          signed: true,
        ),
        InputKind.email => TextInputType.emailAddress,
        InputKind.phone => TextInputType.phone,
        _ => TextInputType.text,
      },
      autofillHints: f.kind == InputKind.password
          ? [AutofillHints.password]
          : f.kind == InputKind.email
          ? [AutofillHints.email]
          : null,
      inputFormatters: f.kind == InputKind.integer
          ? [
              f.min < 0
                  ? FilteringTextInputFormatter.allow(RegExp(r'[-0-9]'))
                  : FilteringTextInputFormatter.digitsOnly,
            ]
          : null,
      decoration: InputDecoration(
        labelText:
            widget.hostTools &&
                [
                  'personCapacity',
                  'maxGuests',
                  'maxParticipants',
                  'minParticipants',
                  'totalQuantity',
                  'quantity',
                ].contains(f.key.split('.').last)
            ? (f.required ? 'Số lượng *' : 'Số lượng')
            : switch (f.key) {
                'quickOffer.unitPriceVnd'
                    when [
                      'HOST_CHOICE',
                      'PER_PERSON',
                    ].contains(_values['quickOffer.pricingType']) =>
                  'Giá mỗi khách (đồng) *',
                'quickOffer.unitPriceVnd' =>
                  switch (_values['quickOffer.pricingType']) {
                    'PER_UNIT' => 'Giá mỗi đơn vị thuê (đồng) *',
                    'PER_HOUR' => 'Giá mỗi giờ (đồng) *',
                    _ => 'Giá mỗi chuyến (đồng) *',
                  },
                'quickOffer.scopeDescription' when mealCategory =>
                  'Thực đơn dự kiến',
                'title' when widget.mealsOnly == false => 'Tên trải nghiệm *',
                'details.preparationNotes' when mealCategory =>
                  'Lưu ý về bữa ăn',
                _ => '${f.label}${f.required ? ' *' : ''}',
              },
        helperText: f.hint,
        helperMaxLines: widget.hostTools ? 5 : null,
        contentPadding: widget.hostSlot == null
            ? null
            : const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        suffixIcon: f.kind == InputKind.password
            ? IconButton(
                tooltip: _showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu',
                onPressed: _busy
                    ? null
                    : () => setState(() => _showPassword = !_showPassword),
                icon: Icon(
                  _showPassword
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                ),
              )
            : [InputKind.date, InputKind.time].contains(f.kind)
            ? IconButton(
                tooltip: f.kind == InputKind.date ? 'Chọn ngày' : 'Chọn giờ',
                onPressed: _busy || f.readOnly
                    ? null
                    : () => chooseDateOrTime(f),
                icon: Icon(
                  f.kind == InputKind.date
                      ? Icons.calendar_today_outlined
                      : Icons.schedule_outlined,
                ),
              )
            : null,
      ),
      validator: (value) => _validate(f, value),
    );
  }

  Widget pricingChoice(
    FormFieldState<String> state,
    FieldSpec field,
    String key,
    String title,
    IconData icon,
  ) {
    final selected = _values[field.key] == key;
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Card(
        color: selected ? hostTint : Colors.white,
        child: ListTile(
          leading: Icon(icon, color: hostGreen),
          title: Text(title, style: hostStrong.copyWith(fontSize: 15)),
          subtitle: switch (key) {
            'HOST_CHOICE' => const Text(
              'Nhà mình lên món, tính theo số khách.',
              style: hostNote,
            ),
            'MENU' => const Text(
              'Tính theo món và số lượng khách chọn.',
              style: hostNote,
            ),
            _ => null,
          },
          trailing: selected
              ? const Icon(Icons.check_circle, color: hostGreen)
              : const Icon(Icons.circle_outlined),
          selected: selected,
          onTap: _busy
              ? null
              : () => setState(() {
                  _values[field.key] = key;
                  state.didChange(key);
                }),
        ),
      ),
    );
  }

  bool customSlotLength = false;
  bool otherUnit = false;

  Widget slotDuration(
    FieldSpec fieldSpec,
    TextEditingController controller,
    void Function(String) change,
  ) {
    final minutes = int.tryParse(controller.text);
    final choices = {30: '30 phút', 60: '1 giờ', 90: '90 phút', 120: '2 giờ'};
    final initial = widget.initial['durationMinutes'];
    if (initial is int && !choices.containsKey(initial))
      choices[initial] = '$initial phút';
    final custom = customSlotLength || !choices.containsKey(minutes);
    final date = _controllers['startDay']?.text.split('/').reversed.join('-');
    final time = _controllers['startTime']?.text;
    final start = DateTime.tryParse('${date ?? ''}T${time ?? ''}:00Z');
    final end =
        start == null || minutes == null || minutes < 1 || minutes > 10080
        ? null
        : start.add(Duration(minutes: minutes));
    String two(int n) => n.toString().padLeft(2, '0');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text('Thời lượng', style: hostStrong),
        if (custom) ...[
          const SizedBox(height: 8),
          field(fieldSpec),
          TextButton(
            onPressed: _busy
                ? null
                : () {
                    customSlotLength = false;
                    change('90');
                  },
            child: const Text('Chọn lại thời lượng có sẵn'),
          ),
        ] else
          Wrap(
            spacing: 6,
            runSpacing: 3,
            children: [
              for (final option in choices.entries)
                ChoiceChip(
                  label: Text(option.value),
                  selected: !custom && option.key == minutes,
                  showCheckmark: false,
                  onSelected: _busy
                      ? null
                      : (_) {
                          customSlotLength = false;
                          change('${option.key}');
                        },
                ),
              ChoiceChip(
                label: const Text('Tùy chỉnh'),
                selected: custom,
                showCheckmark: false,
                onSelected: _busy
                    ? null
                    : (_) => setState(() => customSlotLength = true),
              ),
            ],
          ),

        if (end != null)
          Text(
            'Kết thúc lúc ${two(end.hour)}:${two(end.minute)}${end.day == start!.day ? '' : ', ${two(end.day)}/${two(end.month)}'}',
            style: hostNote,
          ),
      ],
    );
  }

  Widget tools(FieldSpec f) {
    final c = _controllers[f.key];
    if (c == null) return field(f);
    void change(String text) {
      c.value = TextEditingValue(
        text: text,
        selection: TextSelection.collapsed(offset: text.length),
      );
      setState(() => _changed = true);
    }

    if (widget.hostSlot != null && f.key == 'durationMinutes') {
      return slotDuration(f, c, change);
    }
    if (['durationMinutes', 'defaultDurationMinutes'].contains(f.key)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 6,
            children: [
              for (final m in [30, 60, 120, 180])
                ActionChip(
                  label: Text(m == 30 ? '30 phút' : '${m ~/ 60} giờ'),
                  onPressed: _busy ? null : () => change('$m'),
                ),
              ActionChip(
                label: const Text('Tùy chỉnh'),
                onPressed: _busy ? null : () => change(''),
              ),
            ],
          ),
          const SizedBox(height: 8),
          field(f),
        ],
      );
    }
    if ([
      'personCapacity',
      'maxGuests',
      'maxParticipants',
      'minParticipants',
      'totalQuantity',
      'quantity',
    ].contains(f.key.split('.').last)) {
      void adjust(int delta) {
        final value = (int.tryParse(c.text) ?? 0) + delta;
        if (value >= f.min && value <= f.max) change('$value');
      }

      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(f.label, style: const TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 10),
          Row(
            children: [
              IconButton(
                tooltip: 'Giảm',
                onPressed: _busy ? null : () => adjust(-1),
                icon: const Icon(Icons.remove_circle_outline),
              ),
              Expanded(child: field(f)),
              IconButton(
                tooltip: 'Tăng',
                onPressed: _busy ? null : () => adjust(1),
                icon: const Icon(Icons.add_circle_outline),
              ),
            ],
          ),
        ],
      );
    }
    if (f.key == 'unit' && widget.title == 'Món trong thực đơn') {
      final custom = otherUnit || !f.suggestions.contains(c.text);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(f.label, style: hostNote),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              for (final value in [...f.suggestions, 'Khác'])
                ChoiceChip(
                  showCheckmark: false,
                  label: Text(value[0].toUpperCase() + value.substring(1)),
                  selected: value == 'Khác'
                      ? custom
                      : !custom && c.text == value,
                  onSelected: _busy
                      ? null
                      : (_) {
                          if (value == 'Khác' && custom) return;
                          otherUnit = value == 'Khác';
                          change(otherUnit ? '' : value);
                        },
                ),
            ],
          ),
          if (custom)
            Padding(padding: const EdgeInsets.only(top: 10), child: field(f)),
        ],
      );
    }
    if (f.suggestions.isNotEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              for (final value in f.suggestions)
                ChoiceChip(
                  label: Text(value),
                  selected: c.text == value,
                  onSelected: _busy ? null : (_) => change(value),
                ),
            ],
          ),
          const SizedBox(height: 8),
          field(f),
        ],
      );
    }
    if (f.key == 'reason') {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          hostReasonChips(_busy ? null : change),
          const SizedBox(height: 8),
          field(f),
        ],
      );
    }
    return field(f);
  }

  Widget paddedField(FieldSpec fieldSpec) => Padding(
    key: ValueKey('row-${fieldSpec.key}'),
    padding: EdgeInsets.only(
      bottom: widget.hostSlot != null
          ? 13
          : widget.hostIntroduction != null
          ? 12
          : widget.hostTools
          ? 16
          : 20,
    ),
    child: widget.hostTools ? tools(fieldSpec) : field(fieldSpec),
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (widget.memberOnly &&
          (!widget.api.signedIn || widget.api.epoch != sessionEpoch)) {
        return const Scaffold(
          body: Center(child: Text('Vui lòng đăng nhập lại.')),
        );
      }
      final visibleFields = widget.fields.where(
        (f) => visible(f) && (!_steps || inIntro(f) == _intro),
      );
      final advanced = visibleFields.where((f) => f.advanced).toList();
      return PopScope(
        canPop: !_busy && !_protectDraft && !_steps && widget.hostDirty == null,
        onPopInvokedWithResult: widget.api.isHousehold || widget.hostTools
            ? _onBack
            : null,
        child: Scaffold(
          appBar: AppBar(
            toolbarHeight:
                widget.hostTools &&
                    (MediaQuery.sizeOf(context).width < 360 ||
                        MediaQuery.textScalerOf(context).scale(16) > 19)
                ? 88
                : null,
            titleSpacing: widget.hostTools ? 4 : null,
            title: Text(widget.title, maxLines: widget.hostTools ? 2 : 1),
            actions: [
              if (_steps && widget.hostIntroduction != null)
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: Center(
                    child: Text(_intro ? '1/2' : '2/2', style: hostNote),
                  ),
                ),
            ],
          ),
          bottomNavigationBar: SafeArea(
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                16,
                8,
                16,
                widget.hostTools
                    ? MediaQuery.viewInsetsOf(context).bottom + 8
                    : 16,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  FilledButton(
                    onPressed: _busy ? null : submit,
                    child: Text(
                      _busy
                          ? 'Đang xử lý…'
                          : _intro
                          ? (widget.hostIntroduction != null
                                ? 'Tiếp tục thiết lập giá'
                                : 'Tiếp tục')
                          : widget.action,
                      textAlign: TextAlign.center,
                    ),
                  ),
                  if (_intro && widget.hostSaveDraft)
                    TextButton(
                      onPressed: _busy ? null : () => submit(draft: true),
                      child: const Text('Lưu nháp, thêm giá sau'),
                    ),
                  if (widget.hostSlot != null &&
                      widget.initial['publishMode'] == 'OPEN')
                    TextButton(
                      onPressed: _busy ? null : () => submit(slotDraft: true),
                      child: const Text('Lưu lịch để mở sau'),
                    ),
                ],
              ),
            ),
          ),
          resizeToAvoidBottomInset: !widget.hostTools,
          body: Form(
            key: _form,
            onChanged:
                (!widget.api.isHousehold && !widget.hostTools) ||
                    (_changed && widget.hostSlot == null)
                ? null
                : () => setState(() => _changed = true),
            child: SingleChildScrollView(
              controller: _scroll,
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_steps) ...[
                    LinearProgressIndicator(value: _intro ? .5 : 1),
                    const SizedBox(height: 12),
                    Text(
                      _intro
                          ? widget.hostIntroduction ?? 'Thông tin giới thiệu'
                          : widget.hostNext!,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 16),
                  ],
                  if (widget.description != null && (!_steps || _intro))
                    Notice(widget.description!),
                  if (widget.hostTools && widget.title == 'Mở hồ sơ hộ dân')
                    const Text(
                      'Thông tin giới thiệu và liên hệ',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 17,
                      ),
                    ),
                  if (_validationMessage != null)
                    Notice(_validationMessage!, error: true),
                  if (_error != null) ErrorPanel(_error!),
                  if (widget.hostSlot != null) ...[
                    Card(
                      color: hostTint,
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            widget.hostSlot!,
                            for (final f in visibleFields.where(
                              (f) => f.key == 'placeId',
                            ))
                              paddedField(f),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    const Text('Ngày và giờ', style: hostStrong),
                    const SizedBox(height: 8),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          children: [
                            for (final f in visibleFields.where(
                              (f) =>
                                  !f.advanced &&
                                  const {
                                    'startDay',
                                    'startTime',
                                    'durationMinutes',
                                  }.contains(f.key),
                            ))
                              paddedField(f),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    for (final f in visibleFields.where(
                      (f) => f.key == 'personCapacity',
                    ))
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: paddedField(f),
                        ),
                      ),
                  ] else if (_intro && widget.hostIntroduction != null) ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            ?widget.hostIntro,
                            for (final f in visibleFields.where(
                              (f) =>
                                  !f.advanced &&
                                  const {'title', 'body'}.contains(f.key),
                            ))
                              paddedField(f),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    for (final f in visibleFields.where(
                      (f) =>
                          !f.advanced &&
                          !const {'title', 'body'}.contains(f.key),
                    ))
                      paddedField(f),
                  ] else ...[
                    if (widget.hostIntro != null && (_intro || !_steps))
                      widget.hostIntro!,
                    for (final f in visibleFields)
                      if (!f.advanced) paddedField(f),

                    if (!_intro && widget.beforeActions != null)
                      widget.beforeActions!,
                  ],

                  if (advanced.isNotEmpty)
                    ExpansionTile(
                      controller: _advanced,
                      title: Text(
                        widget.hostSlot != null
                            ? 'Tùy chọn thêm'
                            : widget.hostTools
                            ? 'Lưu ý dành cho khách'
                            : 'Thêm thông tin tùy chọn',
                      ),
                      maintainState: true,
                      tilePadding: EdgeInsets.zero,
                      children: [
                        if (widget.hostSlot != null)
                          const Padding(
                            padding: EdgeInsets.only(bottom: 8),
                            child: Text(
                              'Cần giá riêng hoặc xếp đồ dùng? Lưu lịch để mở sau, rồi thiết lập trong chi tiết buổi.',
                              style: hostNote,
                            ),
                          ),
                        for (final f in advanced) paddedField(f),
                      ],
                    ),
                ],
              ),
            ),
          ),
        ),
      );
    },
  );
}

class ReferencePicker extends StatefulWidget {
  const ReferencePicker({
    super.key,
    required this.api,
    required this.title,
    required this.source,
    this.nullable = false,
    this.emptyChoiceLabel = 'Không chọn',
    this.emptyAction,
    this.hostServiceCards = false,
    this.mealsOnly,
  });
  final TourismApi api;
  final String title;
  final ReferenceSource source;
  final bool nullable, hostServiceCards;
  final bool? mealsOnly;
  final String emptyChoiceLabel;
  final Widget? emptyAction;
  @override
  State<ReferencePicker> createState() => _ReferencePickerState();
}

class _ReferencePickerState extends State<ReferencePicker> {
  int page = 1;
  String search = '';
  late Future<Json> future;
  bool get searchable => const [
    '/public/categories',
    '/households/me/places',
    '/households/me/services',
  ].contains(widget.source.path);
  @override
  void initState() {
    super.initState();
    load();
  }

  void _choose(Json row) => Navigator.pop(context, {
    'id': objectId(row, widget.source.root),
    'title': titleOf(row),
    'code': row['code'],
    if (widget.api.isHousehold && widget.source.root == 'service')
      'serviceData': row,
  });

  String _serviceSummary(Json row) {
    final service = object(row['service']);
    final approval = object(row['publishedProfile'])['status'];
    final duration = service['defaultDurationMinutes'];
    final prices = records(row['offers'])
        .where((o) => o['isActive'] == true)
        .map(householdPrice)
        .toSet();
    final ready =
        approval == 'APPROVED' &&
        service['supplyStatus'] == 'AVAILABLE' &&
        service['visibility'] == 'VISIBLE' &&
        service['archivedAt'] == null &&
        prices.isNotEmpty;
    return [
      if (prices.isNotEmpty) prices.first,
      if (duration is num) '$duration phút',
      if (ready)
        'Chọn dịch vụ này để thiết lập buổi phục vụ'
      else if (service['archivedAt'] != null)
        'Khôi phục dịch vụ trước khi mở lịch'
      else if (approval != 'APPROVED')
        'Hoàn tất và công khai dịch vụ trước khi mở bán'
      else if (service['supplyStatus'] != 'AVAILABLE' ||
          service['visibility'] != 'VISIBLE')
        'Vào Dịch vụ, bật hiển thị và cung cấp'
      else
        'Thêm cách tính giá trước khi mở bán',
    ].join(' · ');
  }

  Future<Json> fetchPage(int number, int size) => widget.api.request(
    'GET',
    widget.source.path,
    query: {...widget.source.query, 'page': number, 'pageSize': size},
    authenticated: !widget.source.public,
  );
  void load() {
    future = searchable ? allChoices() : fetchPage(page, 20);
  }

  Future<Json> allChoices() async {
    const size = 100;
    final first = await fetchPage(1, size);
    final rows = records(first['items']);
    final total = (first['total'] as num?)?.toInt() ?? rows.length;
    final epoch = widget.api.epoch;
    for (var number = 2; (number - 1) * size < total; number++) {
      if (!mounted || epoch != widget.api.epoch) break;
      rows.addAll(records((await fetchPage(number, size))['items']));
    }
    if (widget.mealsOnly != null)
      rows.removeWhere((r) => (r['code'] == 'CUISINE') != widget.mealsOnly);
    return {...first, 'items': rows, 'total': rows.length};
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.title),
      actions: [
        IconButton(
          tooltip: 'Tải lại lựa chọn',
          onPressed: () => setState(load),
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Padding(
            padding: const EdgeInsets.all(20),
            child: ErrorPanel(snapshot.error!, retry: () => setState(load)),
          );
        }
        if (snapshot.connectionState != ConnectionState.done ||
            !snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final data = snapshot.data!, items = records(data['items']);
        final keyword = foldSearchText(search);
        final rows = searchable
            ? items
                  .where(
                    (row) => foldSearchText(titleOf(row)).contains(keyword),
                  )
                  .toList()
            : items;
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (searchable &&
                items.isNotEmpty &&
                (!widget.hostServiceCards || items.length > 5))
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: TextField(
                  decoration: const InputDecoration(
                    labelText: 'Tìm theo tên',
                    prefixIcon: Icon(Icons.search),
                  ),
                  onChanged: (value) => setState(() => search = value),
                ),
              ),
            if (widget.nullable)
              ListTile(
                title: Text(widget.emptyChoiceLabel),
                onTap: () =>
                    Navigator.pop(context, {'id': null, 'title': 'Chưa chọn'}),
              ),
            if (rows.isEmpty)
              EmptyPanel(
                items.isEmpty && widget.source.path == '/households/me/services'
                    ? 'Bạn chưa có dịch vụ để xếp lịch.'
                    : items.isEmpty
                    ? 'Chưa có lựa chọn. Hãy thêm nội dung hoặc nhờ admin bổ sung danh mục.'
                    : 'Không tìm thấy kết quả. Thử tên khác.',
                action: items.isEmpty ? widget.emptyAction : null,
              ),
            if (widget.hostServiceCards)
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: Text(
                  'Chỉ mở buổi cho ăn uống và trải nghiệm. Để quản lý phòng, vào Thêm → Phòng nghỉ → Lịch phòng. Sản phẩm giới thiệu không cần mở lịch.',
                  style: hostNote,
                ),
              ),
            for (final row in rows)
              if (widget.hostServiceCards)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      leading: HostThumbnail(
                        api: widget.api,
                        url: row['coverUrl'],
                        label: titleOf(row),
                        size: 54,
                      ),
                      title: Text(titleOf(row), style: hostStrong),
                      subtitle: Text(_serviceSummary(row), style: hostNote),
                      trailing: const Icon(
                        Icons.chevron_right,
                        color: hostGreen,
                      ),
                      enabled: widget.source.selectable(row),
                      onTap: !widget.source.selectable(row)
                          ? null
                          : () => _choose(row),
                    ),
                  ),
                )
              else
                ListTile(
                  title: Text(titleOf(row)),
                  subtitle: Text(
                    widget.source.subtitle?.call(row) ??
                        (widget.source.root.isEmpty
                            ? label(row['kind'])
                            : !widget.source.selectable(row)
                            ? (widget.source.acceptPlaceDraft
                                  ? 'Điểm này đã ngừng cung cấp hoặc lưu trữ.'
                                  : 'Chưa đủ điều kiện: cần công khai và đang cung cấp.')
                            : '${label(object(row['publishedProfile'])['status'] ?? object(row['profile'])['status'])} · ${label(object(row[widget.source.root])['supplyStatus'])}'),
                  ),
                  enabled: widget.source.selectable(row),
                  onTap: !widget.source.selectable(row)
                      ? null
                      : () => _choose(row),
                ),
            if (!searchable)
              PageButtons(
                page: page,
                total: data['total'] as int,
                onPage: (value) => setState(() {
                  page = value;
                  load();
                }),
              ),
          ],
        );
      },
    ),
  );
}

bool readyPlace(Json data) {
  final place = object(data['place']);
  return place['publishedRevisionId'] != null &&
      place['archivedAt'] == null &&
      place['supplyStatus'] == 'AVAILABLE' &&
      place['visibility'] == 'VISIBLE' &&
      object(data['publishedProfile'])['status'] == 'APPROVED';
}

bool usablePlaceDraft(Json data) {
  final place = object(data['place']);
  return place.isNotEmpty &&
      place['archivedAt'] == null &&
      place['supplyStatus'] != 'RETIRED';
}

class ContentSummary extends StatelessWidget {
  const ContentSummary({super.key, required this.profile, required this.kind});
  final Json profile;
  final String kind;
  @override
  Widget build(BuildContext context) {
    final details = object(profile['details']),
        terms = object(profile['terms']);
    final entries = <String, dynamic>{
      'Địa chỉ': details['address'],
      'Địa phương': details['locality'],
      'Số liên hệ': details['contactPhone'],
      'Zalo': details['zaloContact'],
      'Dự định kinh doanh': details['businessPlan'],
      'Nơi đón khách đầu tiên': details['initialPlaceName'],
      if (kind == 'product' && details['referencePriceVnd'] is num)
        'Giá tham khảo':
            '${money((details['referencePriceVnd'] as num).toInt())} ${details['priceUnit'] == null ? '' : '/ ${details['priceUnit']}'}'
                .trim(),
      if (kind == 'product' && details['referencePriceVnd'] == null)
        'Giá': 'Liên hệ để biết giá',
      'Nguồn hàng': const {
        'IN_STOCK': 'Đang có sẵn',
        'ASK': 'Cần hỏi trước',
        'SEASONAL': 'Theo mùa',
      }[details['availability']],
      'Nơi nhận': details['pickup'],
      'Khách mỗi buổi': details['sessionCapacity'],
      'Hướng dẫn đến': details['directions'],
      'Số khách tối đa': profile['maxGuests'],
      'Nhận phòng': profile['checkInTime'],
      'Trả phòng': profile['checkOutTime'],
      if (profile['nightlyPriceSnapshotVnd'] != null)
        'Giá lúc gửi duyệt': money(profile['nightlyPriceSnapshotVnd'] as int),
      if (profile['defaultDurationMinutes'] != null)
        'Thời lượng': '${profile['defaultDurationMinutes']} phút',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          profile['title']?.toString() ?? '',
          style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 10),
        Text(
          profile['body']?.toString() ?? '',
          style: const TextStyle(height: 1.65),
        ),
        for (final entry in entries.entries)
          if (entry.value != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(
                '${entry.key}: ${entry.value}',
                style: const TextStyle(height: 1.5),
              ),
            ),
        for (final (heading, value) in [
          ('Tiện nghi', details['amenities']),
          ('Nội quy', details['houseRules']),
          ('Điều kiện tham gia', details['participationConditions']),
          ('Cần chuẩn bị', details['preparationNotes']),
          ('Bao gồm', terms['includedItems']),
          ('Không bao gồm', terms['excludedItems']),
        ])
          if (value is List && value.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    heading,
                    style: const TextStyle(fontWeight: FontWeight.bold),
                  ),
                  for (final text in value)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('• $text'),
                    ),
                ],
              ),
            ),
        for (final section in records(details['introductionSections']))
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  section['heading'].toString(),
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                Text(section['text'].toString()),
              ],
            ),
          ),
        if (profile['reviewNote'] != null)
          Notice('Kết quả xét duyệt: ${profile['reviewNote']}'),
      ],
    );
  }
}

class HostThumbnail extends StatelessWidget {
  const HostThumbnail({
    super.key,
    required this.api,
    required this.url,
    required this.label,
    this.icon = Icons.park_outlined,
    this.size = 76,
  });
  final TourismApi api;
  final Object? url;
  final String label;
  final IconData icon;
  final double size;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(12),
    child: SizedBox.square(
      dimension: size,
      child: url is String && (url as String).isNotEmpty
          ? ApiPhoto(
              api: api,
              url: url as String,
              label: label,
              height: size,
              width: size,
            )
          : ColoredBox(
              color: hostTint,
              child: Icon(icon, color: hostGreen, size: 26),
            ),
    ),
  );
}
