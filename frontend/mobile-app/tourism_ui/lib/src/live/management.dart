import 'dart:convert';

import 'package:flutter/material.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel, Photo, green, gray;
import 'api.dart';
import 'authentication.dart';
import 'app.dart' show PublicDetail, PublicKind, PublicProductPage;
import 'realtime.dart';
import 'requests.dart';
import 'information.dart';
import 'common.dart';
import 'definitions.dart';
import 'media.dart';
import 'calendar.dart';
import 'bookings.dart';
import 'host_daybook.dart';
import 'host_business.dart' show HostAgendaPage;

export 'authentication.dart' show HouseholdSignIn, openAuthentication;
part 'host_catalog.dart';

Future<void> _openServiceCalendar(
  BuildContext context,
  TourismApi api,
  String id,
  Json published, {
  bool create = false,
}) async {
  final placeId = published['defaultPlaceId']?.toString();
  String? placeTitle;
  if (placeId != null) {
    try {
      placeTitle = titleOf(
        await api.request('GET', '/households/me/places/$placeId'),
      );
    } on ApiFailure {
      // The calendar can still use its saved venue ID.
    }
  }
  if (!context.mounted) return;
  await Navigator.push<void>(
    context,
    MaterialPageRoute(
      builder: (_) => CalendarPage(
        api: api,
        serviceId: id,
        startCreatingSlot: create,
        onlyTab: true,
        preferDraft: published['status'] != 'APPROVED',
        serviceTitle: published['title']?.toString(),
        initialPlaceId: placeId,
        initialPlaceTitle: placeTitle,
        defaultDurationMinutes:
            published['defaultDurationMinutes'] as int? ?? 120,
      ),
    ),
  );
}

String? _validateForReview(Json input, ResourceKind? kind) {
  if (kind == ResourceKind.product && input['priceMode'] == 'FIXED' && input['pickupMode'] == 'OTHER') {
    return 'Chọn địa chỉ hộ hoặc một nơi đón khách đã thiết lập để nhận sản phẩm.';
  }
  if (kind == ResourceKind.product && input['priceMode'] == 'FIXED' &&
      parseProductQuantity(input['physicalCount']?.toString() ?? '', at(input,'details.saleUnit')) == null) {
    return 'Nhập số lượng hợp lệ. Chỉ kg và lít được nhập số lẻ.';
  }
  final issues = profileSubmissionIssues(
    input,
    location: kind == null || kind == ResourceKind.place,
    contact: kind == null,
  );
  if (kind != null) {
    if (kind == ResourceKind.room && input['placeId'] == null) {
      issues.add('Chọn điểm lưu trú đã công khai.');
    }
  }
  final firstPlace = object(input['details'])['initialPlaceName'];
  if (kind == null && firstPlace is String && firstPlace.trim().length < 3) {
    issues.add('Tên nơi đón khách cần ít nhất 3 ký tự.');
  }
  return issues.isEmpty ? null : issues.join('\n');
}

const _firstPlaceField = FieldSpec(
  'details.initialPlaceName',
  'Tên nơi đón khách đầu tiên',
  maxLength: 200,
  hint: 'Bỏ trống để dùng tên hộ. Điểm dùng chung địa chỉ và ảnh giới thiệu của hồ sơ.',
);

Json _householdInput(Json input, {required bool includePlace}) {
  if (!includePlace) return input;
  final details = object(input['details']);
  return {
    ...input,
    'details': {
      ...details,
      'initialPlaceName': details['initialPlaceName'] ?? input['title'],
    },
  };
}

DataForm _editContentForReview({
  required TourismApi api,
  required String path,
  required Json profile,
  ResourceKind? kind,
  bool fromReview = false,
  Json inventory = const {},
}) {
  final includesPlace =
      kind == null &&
      profile['status'] != 'APPROVED' &&
      object(profile['details'])['initialPlaceName'] != null;
  return DataForm(
    api: api,
    hostTools: true,
    title: kind == null
        ? 'Chỉnh sửa hồ sơ hộ'
        : 'Chỉnh sửa ${kind.title.toLowerCase()}',
    action: kind == ResourceKind.product ? 'Lưu thay đổi' : fromReview ? 'Tiếp tục xác nhận' : 'Tiếp tục',
    description: kind == ResourceKind.product ? null : 'Bước 1/2 · Nhập hoặc sửa thông tin sẽ hiển thị cho khách.',
    fields: kind == null
        ? [...householdFields, if (includesPlace) _firstPlaceField]
        : [
            ...resourceFields(kind),
            if (kind == ResourceKind.service)
              FieldSpec(
                'details.sessionCapacity',
                'Số khách tối đa mỗi buổi',
                required: at(profile, 'details.sessionCapacity') != null,
                kind: InputKind.integer,
                min: 1,
                max: 100000,
                hint: 'Giới hạn cho các buổi phục vụ. Đơn đã nhận được giữ nguyên.',
              ),
          ],
    mealsOnly: at(profile, 'details.serviceGroup') == null
        ? null
        : at(profile, 'details.serviceGroup') == 'MEAL',
    initial: {
      ...profile,
      if (kind == ResourceKind.product) ...{
        'pickupMode': at(profile,'details.pickupPlaceId') != null ? 'PLACE'
          : at(profile,'details.pickup') == null ? 'HOME' : 'OTHER',
        'priceMode': at(profile,'details.pricingMode') ??
          (at(profile,'details.referencePriceVnd') == null ? 'CONTACT' : 'REFERENCE'),
        if (inventory['physicalMinor'] != null) 'physicalCount': productQuantity(inventory['physicalMinor']),
      },
    },
    validatePayload: (input) =>
        kind == ResourceKind.service || kind == ResourceKind.room
        ? null
        : _validateForReview(input, kind),
    save: (input) async {
      final result = await api.request('PUT', '$path/profile', body: {
        ...(kind == null
          ? _householdInput(input, includePlace: includesPlace)
          : profilePayload(kind, input, previous: {...profile,'inventory':inventory})),
        'revisionId': profile['revisionId'],
        'version': profile['version'],
      });
      if (kind != ResourceKind.product || fromReview) return result;
      final latest = object(result['profile']);
      return api.request('POST', '$path/submissions', body: {
        'revisionId':latest['revisionId'], 'version':latest['version'],
      });
    },
  );
}

Future<Json> _prepareImageDraft(
  TourismApi api,
  String path,
  Json profile,
) async {
  final saved = await api.request(
    'PUT',
    '$path/profile',
    body: {
      for (final key in [
        'title',
        'body',
        'details',
        'categoryId',
        'defaultPlaceId',
        'defaultDurationMinutes',
        'placeId',
        'maxGuests',
        'checkInTime',
        'checkOutTime',
        'terms',
        'revisionId',
        'version',
      ])
        if (profile.containsKey(key)) key: profile[key],
    },
  );
  final revisionId = object(saved['profile'])['revisionId'];
  return api.request('GET', '$path/images', query: {'revisionId': revisionId});
}

DataForm _newOfferForm(TourismApi api, String path, Json category) => DataForm(
  api: api,
  title: 'Thêm cách đặt và tính tiền',
  serviceImagesPath: path,
  action: 'Lưu cách đặt',
  hostTools: true,
  fields: offerFields,
  referenceMetadata: {'categoryId': category},
  initial: {
    if (category['code'] == 'CUISINE') 'mealMode': 'HOST_CHOICE',
    'participationMode': 'SHARED',
    'pricingType': category['code'] == 'EQUIPMENT_RENTAL'
        ? 'PER_UNIT'
        : 'PER_PERSON',
    'minParticipants': 1,
    'isActive': true,
  },
  validatePayload: validateOffer,
  save: (input) =>
      api.request('POST', '$path/offers', body: offerPayload(input)),
);

Json rentalOffers(Json input, Json offer) {
  final rates = object(at(input, 'quickOffer.rates'));
  if (rates.isEmpty) return {'initialOffer': offer};
  final choices = [
    for (final entry in rates.entries)
      {
        ...offer,
        'name': switch (entry.key) {
          'HOUR' => 'Thuê theo giờ',
          'DAY' => 'Thuê theo ngày',
          _ => 'Thuê theo chuyến',
        },
        'unitPriceVnd': entry.value,
        'rentalPeriod': entry.key,
      },
  ];
  return {
    'initialOffer': choices.first,
    if (choices.length > 1) 'extraOffers': choices.skip(1).toList(),
  };
}

Future<void> _reviewSubmission(
  BuildContext context,
  TourismApi api,
  String path,
  Json draft, {
  ResourceKind? kind,
}) async {
  await Navigator.push<void>(
    context,
    MaterialPageRoute(
      builder: (_) =>
          _SubmissionReview(api: api, path: path, draft: draft, kind: kind),
    ),
  );
}

bool _canSelfPublish(Json data, ResourceKind? kind) {
  if (kind != null) return true;
  final root = object(data[kind?.root ?? 'household']);
  return root['publishedRevisionId'] != null &&
      root['approvalStatus'] == 'APPROVED';
}

// Keep selected files local until the household actually saves the menu.
Future<List<Json>> _uploadDishFiles(
  TourismApi api,
  String path,
  List<Json> dishes,
  Map<String, DraftImages> files,
  Map<String, String> uploaded,
) async {
  final result = <Json>[];
  Json? gallery;
  for (final dish in dishes) {
    final key = dish['key'].toString(), batch = files[key];
    if (batch == null) {
      result.add(dish);
      continue;
    }
    if (batch.files.isNotEmpty) {
      if (gallery == null) {
        final profile = object((await api.request('GET', path))['profile']);
        gallery = profile['status'] == 'DRAFT'
            ? await api.request('GET', '$path/images')
            : await _prepareImageDraft(api, path, profile);
      }
      final before = records(gallery?['images']).map((r) => r['url']).toSet();
      if (before.length >= 12) throw const ApiFailure('IMAGE_LIMIT');
      await batch.upload(
        api,
        path,
        initial: gallery,
        onBatch: (data) {
          gallery = data;
          final url = records(data['images'])
              .map((r) => r['url'])
              .whereType<String>()
              .where((url) => !before.contains(url))
              .single;
          uploaded[key] = url.split('/').last;
        },
      );
    }
    if (uploaded[key] == null) throw const ApiFailure('INVALID_IMAGE');
    result.add({...dish, 'photoKey': uploaded[key]});
  }
  return result;
}

DataForm _menuEditor(TourismApi api, String path, Json row) {
  final files = <String, DraftImages>{};
  final uploaded = <String, String>{};
  return DataForm(
    dishFiles: files,
    api: api,
    hostTools: true,
    title: 'Quản lý thực đơn',
    serviceImagesPath: path,
    action: 'Lưu thực đơn',
    description: 'Thêm, sửa hoặc bỏ món. Thực đơn mới áp dụng cho lượt đặt tiếp theo; khách đã đặt giữ thông tin đã chốt.',
    initial: row,
    fields: const [
      FieldSpec('addons', 'Thực đơn', kind: InputKind.addons, maxItems: 32),
    ],
    validatePayload: (input) => records(input['addons']).isEmpty
        ? 'Thêm ít nhất một món vào thực đơn hoặc tạm ngừng mở bán.'
        : null,
    save: (input) async => _saveMenu(
      api,
      path,
      row,
      await _uploadDishFiles(
        api,
        path,
        records(input['addons']),
        files,
        uploaded,
      ),
    ),
  );
}

Future<Json> _saveMenu(
  TourismApi api,
  String path,
  Json row,
  List<Json> dishes,
) => api.request(
  'PUT',
  '$path/offers/${row['id']}',
  body: {
    'expectedToken': row['token'],
    'reason': 'Cập nhật thực đơn',
    'configuration': {
      for (final key in [
        'name',
        'participationMode',
        'pricingType',
        'unitPriceVnd',
        'unitLabel',
        'minParticipants',
        'maxParticipants',
        'maxUnits',
        'participantsPerUnit',
        'terms',
        'isActive',
        'mealMode',
      ])
        if (row.containsKey(key)) key: row[key],
      'addons': dishes,
    },
  },
);

class _SubmissionReview extends StatefulWidget {
  const _SubmissionReview({
    required this.api,
    required this.path,
    required this.draft,
    this.kind,
  });
  final TourismApi api;
  final String path;
  final Json draft;
  final ResourceKind? kind;

  @override
  State<_SubmissionReview> createState() => _SubmissionReviewState();
}

class _SubmissionReviewState extends State<_SubmissionReview> {
  late final epoch = widget.api.epoch;
  late Json draft = widget.draft;
  late Future<Json> review;
  bool sending = false;
  Object? error;

  @override
  void initState() {
    super.initState();
    review = widget.kind == null ? Future.value(draft) : fetch();
  }

  Future<Json> fetch() async {
    final data = await widget.api.request('GET', widget.path);
    final profile = object(data['profile']);
    final expected = object(draft['profile']);
    if ((profile['status'] != 'DRAFT' &&
            !(profile['status'] == 'PENDING' &&
                _canSelfPublish(data, widget.kind))) ||
        profile['revisionId'] != expected['revisionId'] ||
        profile['version'] != expected['version']) {
      throw const ApiFailure('STALE_VERSION');
    }
    final placeId = switch (widget.kind) {
      ResourceKind.room => profile['placeId'],
      ResourceKind.service => profile['defaultPlaceId'],
      _ => null,
    };
    if (widget.kind == ResourceKind.service ||
        widget.kind == ResourceKind.product) {
      data['categoryTitle'] = await _categoryTitle(widget.api, profile);
    }
    if (placeId == null) return data;
    final place = await widget.api.request(
      'GET',
      '/households/me/places/$placeId',
    );
    return {...data, 'reviewPlace': place};
  }

  Future<void> send(Json data) async {
    if (sending || epoch != widget.api.epoch) return;
    setState(() {
      sending = true;
      error = null;
    });
    final profile = object(data['profile']);
    try {
      await widget.api.request(
        'POST',
        '${widget.path}/submissions',
        body: {
          'revisionId': profile['revisionId'],
          'version': profile['version'],
          if (widget.kind == ResourceKind.room)
            'pricingToken': object(data['room'])['pricingToken'],
          if (widget.kind == ResourceKind.service)
            'offersToken': data['offersToken'],
        },
      );
      if (mounted && epoch == widget.api.epoch) Navigator.pop(context);
    } catch (failure) {
      if (mounted && epoch == widget.api.epoch) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  Future<void> prepare(Widget page) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(builder: (_) => page),
    );
    if (mounted && epoch == widget.api.epoch) {
      setState(() {
        review = fetch();
      });
    }
  }

  Future<void> edit(Json profile) async {
    final saved = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => _editContentForReview(
          api: widget.api,
          path: widget.path,
          profile: profile,
          kind: widget.kind,
          fromReview: true,
        ),
      ),
    );
    if (saved == null || !mounted || epoch != widget.api.epoch) return;
    setState(() {
      draft = saved;
      error = null;
      review = fetch();
    });
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) => PopScope(
      canPop: !sending,
      child: Scaffold(
        appBar: AppBar(
          title: Text(
            _canSelfPublish(draft, widget.kind)
                ? 'Xác nhận công khai'
                : 'Xác nhận gửi xét duyệt',
          ),
        ),
        body: epoch != widget.api.epoch
            ? const EmptyPanel('Phiên đã thay đổi. Vui lòng mở lại hồ sơ.')
            : FutureBuilder<Json>(
                future: review,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (snapshot.hasError) {
                    return Padding(
                      padding: const EdgeInsets.all(16),
                      child: ErrorPanel(
                        snapshot.error!,
                        retry: () {
                          setState(() {
                            review = fetch();
                          });
                        },
                      ),
                    );
                  }
                  final data = snapshot.data!;
                  final profile = object(data['profile']);
                  final selfPublish = _canSelfPublish(data, widget.kind);
                  final pending = profile['status'] == 'PENDING';
                  final place = object(data['reviewPlace']);
                  final offers = records(data['offers'])
                      .where((offer) => offer['isActive'] == true)
                      .toList();
                  final service = widget.kind == ResourceKind.service;
                  final requiresPlace =
                      service || widget.kind == ResourceKind.room;
                  final issues = [
                    ...profileSubmissionIssues(
                      profile,
                      location:
                          widget.kind == null ||
                          widget.kind == ResourceKind.place,
                      contact: widget.kind == null,
                    ),
                    if (requiresPlace && !readyPlace(place))
                      'Nơi đón khách cần đang cung cấp và hiển thị công khai.',
                    if (service &&
                        offers.isEmpty &&
                        data['publishedProfile'] == null)
                      'Thêm ít nhất một cách đặt và tính tiền đang bật.',
                    if (service)
                      for (final offer in offers)
                        if ((object(offer['terms'])['scopeDescription']
                                    ?.toString()
                                    .trim()
                                    .length ??
                                0) <
                            10)
                          'Phương thức “${offer['name']}” cần phạm vi phục vụ từ 10 ký tự.',
                  ];
                  final details = ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      if (widget.kind == null ||
                          widget.kind == ResourceKind.place ||
                          service && !readyPlace(place))
                        Notice(
                          service && !readyPlace(place)
                              ? 'Đã lưu nháp. Bổ sung nơi đón khách đủ điều kiện để công khai.'
                              : object(
                                          profile['details'],
                                        )['initialPlaceName'] !=
                                        null &&
                                    data['publishedProfile'] == null
                              ? 'Bước 2/2 · Hồ sơ hộ và nơi đón khách đầu tiên cùng được gửi duyệt.'
                              : selfPublish
                              ? 'Đã lưu nháp. Kiểm tra thông tin và ảnh trước khi công khai.'
                              : 'Kiểm tra nội dung và ảnh trước khi gửi xét duyệt.',
                        ),
                      if (service)
                        Card(
                          margin: EdgeInsets.zero,
                          clipBehavior: Clip.antiAlias,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              _ReviewPhotos(
                                key: ObjectKey(data),
                                api: widget.api,
                                path: widget.path,
                                revision: profile['revisionId'],
                              ),
                              Padding(
                                padding: const EdgeInsets.all(16),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(titleOf(data), style: hostHeading),
                                    const SizedBox(height: 6),
                                    for (final rate in records(
                                      data['offers'],
                                    ).where((o) => o['isActive'] == true))
                                      Text(
                                        '${householdPrice(rate)} · ${rate['name']}',
                                        style: hostStrong.copyWith(
                                          color: hostGreen,
                                        ),
                                      ),
                                    if (data['categoryTitle'] != null)
                                      Text(
                                        data['categoryTitle'],
                                        style: hostNote,
                                      ),
                                    const Divider(height: 24),
                                    if (place.isNotEmpty)
                                      Row(
                                        children: [
                                          const Icon(
                                            Icons.place_outlined,
                                            size: 18,
                                          ),
                                          const SizedBox(width: 6),
                                          Expanded(child: Text(titleOf(place))),
                                        ],
                                      ),
                                    const SizedBox(height: 8),
                                    Text(
                                      [
                                        if (profile['defaultDurationMinutes'] !=
                                            null)
                                          '${profile['defaultDurationMinutes']} phút',
                                        if (at(
                                              profile,
                                              'details.sessionCapacity',
                                            ) !=
                                            null)
                                          'Tối đa ${at(profile, 'details.sessionCapacity')} khách',
                                      ].join(' · '),
                                      style: hostNote,
                                    ),
                                    const SizedBox(height: 12),
                                    Text(profile['body'] ?? ''),
                                    for (final note in [
                                      ...?at(
                                        profile,
                                        'details.participationConditions',
                                      ) as List?,
                                      ...?at(
                                        profile,
                                        'details.preparationNotes',
                                      ) as List?,
                                    ])
                                      Text('• $note', style: hostNote),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        )
                      else ...[
                        _ReviewPhotos(
                          key: ObjectKey(data),
                          api: widget.api,
                          path: widget.path,
                          revision: profile['revisionId'],
                        ),
                        if (widget.kind != null &&
                            widget.kind != ResourceKind.place) ...[
                          const SizedBox(height: 12),
                          if (data['categoryTitle'] case final String category)
                            Text(category, style: hostNote),
                          if (widget.kind != ResourceKind.product)
                            Text(
                              catalogPrice(widget.kind!, data),
                              style: hostStrong.copyWith(color: hostGreen),
                            ),
                          if (requiresPlace && place.isNotEmpty)
                            Text(titleOf(place), style: hostNote),
                          const SizedBox(height: 8),
                        ],
                        Panel(
                          child: ContentSummary(
                            profile: profile,
                            kind: widget.kind?.root ?? 'HOUSEHOLD',
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),
                      Row(
                        children: [
                          Icon(
                            issues.isEmpty
                                ? Icons.check_circle_outline
                                : Icons.info_outline,
                            color: issues.isEmpty ? hostGreen : hostAmber,
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              issues.isEmpty
                                  ? 'Đã đủ thông tin'
                                  : 'Cần bổ sung thông tin',
                              style: hostStrong,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      TextButton.icon(
                        style: TextButton.styleFrom(
                          alignment: Alignment.centerLeft,
                        ),
                        onPressed: sending || pending
                            ? null
                            : () => edit(profile),
                        icon: const Icon(Icons.edit_outlined),
                        label: const Text('Sửa thông tin'),
                      ),

                      if (requiresPlace && !readyPlace(place))
                        TextButton.icon(
                          icon: const Icon(Icons.location_on_outlined),
                          label: const Text('Mở nơi đón khách'),
                          onPressed: sending
                              ? null
                              : () => prepare(
                                  place.isEmpty
                                      ? ResourceList(
                                          api: widget.api,
                                          kind: ResourceKind.place,
                                        )
                                      : ResourceDetail(
                                          api: widget.api,
                                          kind: ResourceKind.place,
                                          id: object(
                                            place['place'],
                                          )['id'].toString(),
                                        ),
                                ),
                        ),

                      TextButton.icon(
                        style: TextButton.styleFrom(
                          alignment: Alignment.centerLeft,
                        ),
                        icon: const Icon(Icons.photo_library_outlined),
                        onPressed: sending
                            ? null
                            : () => prepare(
                                MediaManager(
                                  api: widget.api,
                                  path: widget.path,
                                  profile: profile,
                                  editable: !pending,
                                ),
                              ),
                        label: const Text('Xem hoặc bổ sung ảnh'),
                      ),
                      if (service) ...[
                        for (final offer in offers)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            title: Text(
                              offer['mealMode'] == 'MENU'
                                  ? 'Thực đơn và giá món'
                                  : offer['name'].toString(),
                              style: hostStrong,
                            ),
                            subtitle: Text(
                              [
                                if (offers.length > 1) householdPrice(offer),
                                if (offer['mealMode'] == 'MENU' &&
                                    data['publishedProfile'] == null)
                                  'Có thể sửa món và ảnh trước khi công khai.',
                                if (offer['mealMode'] != 'MENU' &&
                                    at(offer, 'terms.scopeDescription') !=
                                        profile['body'])
                                  at(offer, 'terms.scopeDescription'),
                                for (final dish in records(offer['addons']))
                                  '${dish['name']} · ${money(dish['unitPriceVnd'])}/${dish['unit'] ?? 'phần'}${dish['isActive'] == false ? ' · Tạm ngưng' : ''}',
                              ].join('\n'),
                            ),
                            trailing: data['publishedProfile'] == null
                                ? IconButton(
                                    tooltip: offer['mealMode'] == 'MENU'
                                        ? 'Sửa món và chọn ảnh'
                                        : 'Sửa giá và điều kiện',
                                    icon: const Icon(Icons.edit_outlined),
                                    onPressed: sending
                                        ? null
                                        : () => prepare(
                                            offer['mealMode'] == 'MENU'
                                                ? _menuEditor(
                                                    widget.api,
                                                    widget.path,
                                                    offer,
                                                  )
                                                : DataForm(
                                                    api: widget.api,
                                                    title:
                                                        'Sửa giá và điều kiện',
                                                    serviceImagesPath:
                                                        widget.path,
                                                    action:
                                                        'Lưu giá và điều kiện',
                                                    fields: offerFields,
                                                    initial: offer,
                                                    validatePayload:
                                                        validateOffer,
                                                    save: (configuration) =>
                                                        widget.api.request(
                                                          'PUT',
                                                          '${widget.path}/offers/${offer['id']}',
                                                          body: {
                                                            'expectedToken':
                                                                offer['token'],
                                                            'reason': 'Điều chỉnh phương thức trong bản nháp trước khi gửi',
                                                            'configuration': {
                                                              ...offerPayload(
                                                                configuration,
                                                              ),
                                                              if (offer['rentalPeriod'] !=
                                                                  null)
                                                                'rentalPeriod':
                                                                    offer['rentalPeriod'],
                                                            },
                                                          },
                                                        ),
                                                  ),
                                          ),
                                  )
                                : null,
                          ),
                      ],
                      if (issues.isNotEmpty) ...[
                        Notice(issues.join('\n'), error: true),
                        if (!pending)
                          TextButton(
                            onPressed: sending ? null : () => edit(profile),
                            child: const Text('Bổ sung thông tin'),
                          ),
                        if (service && offers.isEmpty && !pending)
                          FilledButton.tonal(
                            onPressed: sending
                                ? null
                                : () async {
                                    final category = await _categoryFor(
                                      widget.api,
                                      profile['categoryId'],
                                    );
                                    if (context.mounted &&
                                        widget.api.epoch == epoch) {
                                      await prepare(
                                        _newOfferForm(
                                          widget.api,
                                          widget.path,
                                          category,
                                        ),
                                      );
                                    }
                                  },
                            child: const Text('Bổ sung cách tính tiền'),
                          ),
                      ],
                      if (error != null) ErrorPanel(error!),
                    ],
                  );
                  return Column(
                    children: [
                      Expanded(child: details),
                      SafeArea(
                        top: false,
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                          child: Row(
                            children: [
                              TextButton(
                                onPressed: sending
                                    ? null
                                    : () => Navigator.pop(context),
                                child: Text(
                                  widget.kind == null
                                      ? 'Để sau'
                                      : 'Giữ bản nháp',
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: FilledButton(
                                  onPressed:
                                      sending ||
                                          (pending && !selfPublish) ||
                                          issues.isNotEmpty
                                      ? null
                                      : () => send(data),
                                  child: Text(
                                    sending
                                        ? 'Đang xử lý…'
                                        : selfPublish
                                        ? 'Công khai'
                                        : 'Gửi xét duyệt',
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
      ),
    ),
  );
}

class SignInRequired extends StatelessWidget {
  const SignInRequired({super.key, required this.api});
  final TourismApi api;
  @override
  Widget build(BuildContext context) => EmptyPanel(
    'Đăng nhập để mở hồ sơ hộ dân và quản lý hoạt động của gia đình.',
    action: Wrap(
      spacing: 12,
      children: [
        FilledButton(
          onPressed: () => openAuthentication(context, api),
          child: const Text('Đăng nhập'),
        ),
        TextButton(
          onPressed: () => openAuthentication(context, api, register: true),
          child: const Text('Tạo tài khoản'),
        ),
      ],
    ),
  );
}

class HouseholdHome extends StatefulWidget {
  const HouseholdHome({
    super.key,
    required this.api,
    this.activitiesOnly = false,
    this.showActivities = true,
  });
  final TourismApi api;
  final bool activitiesOnly, showActivities;
  @override
  State<HouseholdHome> createState() => _HouseholdHomeState();
}

class _HouseholdHomeState extends State<HouseholdHome>
    with RefreshOnChanges<HouseholdHome> {
  late Future<Json?> future;
  late int epoch;
  bool busy = false;
  Object? error;
  @override
  void initState() {
    super.initState();
    epoch = widget.api.epoch;
    load();
    watchChanges(widget.api, {'profiles'}, () async {
      setState(load);
      await future;
    });
    widget.api.addListener(changed);
  }

  @override
  void dispose() {
    widget.api.removeListener(changed);
    super.dispose();
  }

  void changed() {
    if (epoch != widget.api.epoch && mounted) {
      setState(() {
        epoch = widget.api.epoch;
        load();
      });
    }
  }

  Future<Json?> fetch() async {
    if (!widget.api.signedIn || widget.api.user?['role'] == 'ADMIN') {
      return null;
    }
    await widget.api.currentUser();
    try {
      return await widget.api.request('GET', '/households/me');
    } on ApiFailure catch (error) {
      if (error.code == 'NOT_FOUND') return null;
      rethrow;
    }
  }

  void load() {
    future = fetch();
    error = null;
  }

  Future<void> edit(Json? data) async {
    final profile = object(data?['profile']);
    final images = DraftImages();
    Json? draft;
    String? savedInput;
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => data != null
            ? _editContentForReview(
                api: widget.api,
                path: '/households/me',
                profile: profile,
              )
            : DataForm(
                api: widget.api,
                title: 'Mở hồ sơ hộ dân',
                action: 'Tiếp tục',
                fields: [...householdFields, _firstPlaceField],
                beforeActions: DraftImagesField(images, showAvatar: true),
                initial: {
                  ...profile,
                  'title': profile['title'] ?? widget.api.user?['displayName'],
                  'details': {
                    ...object(profile['details']),
                    'contactPhone':
                        object(profile['details'])['contactPhone'] ??
                        widget.api.user?['phone'],
                  },
                },
                hostTools: true,
                hostDirty: () =>
                    images.files.isNotEmpty || images.avatar != null,
                description: 'Dùng địa chỉ của hộ làm nơi đón khách đầu tiên. Có thể đổi tên địa điểm bên dưới. Xác minh nhận tiền trong Hợp tác sau khi hồ sơ được duyệt.',
                validatePayload: (input) => _validateForReview(input, null),
                save: (input) async {
                  final body = _householdInput(input, includePlace: true);
                  final signature = jsonEncode(body);
                  if (draft case final previous?) {
                    await images.upload(widget.api, '/households/me');
                    if (savedInput != signature) {
                      final revision = object(previous['profile']);
                      draft = await widget.api.request(
                        'PUT',
                        '/households/me/profile',
                        body: {
                          ...body,
                          'revisionId': revision['revisionId'],
                          'version': revision['version'],
                        },
                      );
                    }
                  } else {
                    draft = await widget.api.request(
                      'POST',
                      '/households',
                      body: body,
                    );
                  }
                  savedInput = signature;
                  await images.upload(
                    widget.api,
                    '/households/me',
                    onBatch: (media) {
                      final avatarUrl = object(media['avatar'])['url'];
                      if (avatarUrl != null) {
                        draft = {
                          ...draft!,
                          'profile': {
                            ...object(draft!['profile']),
                            'avatarUrl': avatarUrl,
                          },
                        };
                      }
                    },
                  );
                  return draft!;
                },
              ),
      ),
    );
    images.dispose();
    if (result != null && mounted) {
      await submit(result);
    }
  }

  Future<void> submit(Json data) async {
    if (busy) return;
    await _reviewSubmission(context, widget.api, '/households/me', data);
    if (mounted) setState(load);
  }

  Widget activityCard(ResourceKind kind) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Panel(
      padding: const EdgeInsets.all(4),
      child: ListTile(
        leading: Icon(switch (kind) {
          ResourceKind.place => Icons.location_on_outlined,
          ResourceKind.room => Icons.bed_outlined,
          ResourceKind.service => Icons.explore_outlined,
          ResourceKind.product => Icons.storefront_outlined,
        }, color: green),
        title: Text(kind.title),
        subtitle: Text(switch (kind) {
          ResourceKind.place => 'Nơi khách đến nghỉ hoặc tham gia hoạt động',
          ResourceKind.room => 'Phòng qua đêm và giá của từng phòng',
          ResourceKind.service => 'Hoạt động, giá và lịch nhận đặt của khách',
          ResourceKind.product =>
            'Đặc sản, thủ công và sản phẩm hộ đang cung cấp',
        }),
        trailing: const Icon(Icons.chevron_right),
        onTap: () async {
          await Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => ResourceList(api: widget.api, kind: kind),
            ),
          );
          if (mounted) setState(load);
        },
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn) return SignInRequired(api: widget.api);
      if (widget.api.user?['role'] == 'ADMIN') {
        return const EmptyPanel(
          'Tài khoản quản trị sử dụng trang Admin web để xét duyệt và quản lý nền tảng.',
        );
      }
      return FutureBuilder<Json?>(
        future: future,
        builder: (context, snapshot) {
          if (snapshot.hasError) {
            return ErrorPanel(snapshot.error!, retry: () => setState(load));
          }
          if (snapshot.connectionState != ConnectionState.done &&
              !snapshot.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final data = snapshot.data;
          if (data == null) {
            return EmptyPanel(
              'Bạn chưa mở hồ sơ hộ dân. Không cần có phòng nghỉ để đăng ký cung cấp trải nghiệm.',
              action: FilledButton.icon(
                onPressed: () => edit(null),
                icon: const Icon(Icons.add_home_outlined),
                label: const Text('Mở hồ sơ hộ dân'),
              ),
            );
          }
          final household = object(data['household']),
              profile = object(data['profile']),
              published = object(data['publishedProfile']);
          final pending = profile['status'] == 'PENDING',
              archived = household['archivedAt'] != null,
              approved = household['approvalStatus'] == 'APPROVED';
          if (widget.activitiesOnly) {
            return RefreshIndicator(
              onRefresh: () async {
                setState(load);
                await future;
              },
              child: ListView(
                padding: const EdgeInsets.all(20),
                physics: const AlwaysScrollableScrollPhysics(),
                children: widget.api.isHousehold
                    ? [
                        if (!approved || archived)
                          const Notice(
                            'Hồ sơ hộ cần được duyệt và đang hoạt động để thêm nội dung mới.',
                          )
                        else
                          const Notice(
                            'Mở Nơi đón khách để xem và chỉnh nơi đón khách. Tạo phòng, dịch vụ hoặc sản phẩm ở các mục bên dưới.',
                          ),
                        const SizedBox(height: 12),
                        for (final kind in [
                          ResourceKind.place,
                          ResourceKind.service,
                          ResourceKind.room,
                          ResourceKind.product,
                        ])
                          activityCard(kind),
                      ]
                    : [
                        EmptyPanel(
                          pending ? 'Hồ sơ hộ đang chờ quản trị viên duyệt.' : 'Hoàn thiện hồ sơ hộ để bắt đầu cung cấp dịch vụ.',
                          action: FilledButton(
                            onPressed: () async {
                              await Navigator.push<void>(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => Scaffold(
                                    appBar: AppBar(
                                      title: const Text('Hồ sơ hộ dân'),
                                    ),
                                    body: HouseholdHome(api: widget.api),
                                  ),
                                ),
                              );
                              if (mounted) setState(load);
                            },
                            child: const Text('Xem hồ sơ hộ'),
                          ),
                        ),
                      ],
              ),
            );
          }
          final issues = profile['status'] == 'DRAFT'
              ? profileSubmissionIssues(profile, location: true, contact: true)
              : <String>[];
          return RefreshIndicator(
            onRefresh: () async {
              setState(load);
              await future;
            },
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const ClipRRect(
                  borderRadius: BorderRadius.all(Radius.circular(24)),
                  child: Photo(
                    'pao_landscape',
                    height: 150,
                    width: double.infinity,
                    label: 'Phong cảnh du lịch cộng đồng',
                  ),
                ),
                const SizedBox(height: 20),
                Row(
                  children: [
                    HouseholdAvatar(
                      api: widget.api,
                      url: profile['avatarUrl'] as String?,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        profile['title']?.toString() ?? 'Hồ sơ hộ dân',
                        style: const TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Tải lại hồ sơ và quyền',
                      onPressed: () => setState(load),
                      icon: const Icon(Icons.refresh),
                    ),
                  ],
                ),
                Wrap(
                  spacing: 8,
                  children: [
                    StatusBadge(household['approvalStatus']),
                    StatusBadge(profile['status']),
                    if (archived) const Chip(label: Text('Đã lưu trữ')),
                  ],
                ),
                if (archived)
                  const Notice(
                    'Hồ sơ đã lưu trữ. Các nội dung của hộ được ẩn khỏi danh mục công khai. Khôi phục để tiếp tục quản lý.',
                  ),
                if (!approved)
                  Notice(
                    household['approvalStatus'] == 'REVOKED'
                        ? 'Hộ đã ngừng nhận cam kết mới. Bạn vẫn được xem lịch sử, ẩn hoặc ngừng cung cấp các nội dung cũ; có thể bổ sung hồ sơ để xin duyệt lại.'
                        : 'Hoàn thiện hồ sơ và gửi xét duyệt. Tài khoản vẫn dùng được các chức năng dành cho khách.',
                  ),
                if (issues.isNotEmpty)
                  Notice(
                    'Cần bổ sung trước khi công khai:\n${issues.map((issue) => '• $issue').join('\n')}',
                    error: true,
                    action: TextButton(
                      onPressed: busy || pending || archived
                          ? null
                          : () => edit(data),
                      child: const Text('Bổ sung hồ sơ'),
                    ),
                  ),
                if (profile['status'] == 'PENDING')
                  Notice(
                    _canSelfPublish(data, null)
                        ? 'Hồ sơ đã duyệt trước đây. Bạn có thể tự công khai bản cập nhật này.'
                        : 'Đã gửi xét duyệt thành công. Hồ sơ đang chờ quản trị viên xử lý.',
                  ),
                if (error != null) ErrorPanel(error!),
                if (busy) const LinearProgressIndicator(),
                const SizedBox(height: 14),
                ContentSummary(profile: profile, kind: 'HOUSEHOLD'),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: busy
                      ? null
                      : () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => MediaManager(
                                api: widget.api,
                                path: '/households/me',
                                profile: profile,
                                editable: !archived && !pending,
                                prepareDraft:
                                    !archived &&
                                        !pending &&
                                        profile['status'] != 'DRAFT'
                                    ? () => _prepareImageDraft(
                                        widget.api,
                                        '/households/me',
                                        profile,
                                      )
                                    : null,
                              ),
                            ),
                          );
                          if (mounted) setState(load);
                        },
                  icon: const Icon(Icons.photo_library_outlined),
                  label: const Text('Hình ảnh hồ sơ'),
                ),
                const SizedBox(height: 16),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: [
                    FilledButton.icon(
                      onPressed: busy || pending || archived
                          ? null
                          : () => edit(data),
                      icon: const Icon(Icons.edit_outlined),
                      label: const Text('Sửa hồ sơ'),
                    ),
                    if (profile['status'] == 'DRAFT' ||
                        (pending && _canSelfPublish(data, null)))
                      OutlinedButton.icon(
                        onPressed: busy || archived || issues.isNotEmpty
                            ? null
                            : () => submit(data),
                        icon: const Icon(Icons.send_outlined),
                        label: Text(
                          _canSelfPublish(data, null)
                              ? 'Công khai'
                              : 'Tiếp tục',
                        ),
                      ),
                    TextButton(
                      onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => RevisionHistory(
                            api: widget.api,
                            path: '/households/me/revisions',
                            kind: 'HOUSEHOLD',
                          ),
                        ),
                      ),
                      child: const Text('Lịch sử phiên bản'),
                    ),
                  ],
                ),
                if (published.isNotEmpty &&
                    published['revisionId'] != profile['revisionId'])
                  ExpansionTile(
                    title: const Text('Bản đang công khai'),
                    children: [
                      Padding(
                        padding: const EdgeInsets.all(12),
                        child: ContentSummary(
                          profile: published,
                          kind: 'HOUSEHOLD',
                        ),
                      ),
                    ],
                  ),
                const SizedBox(height: 16),
                ArchiveAction(
                  api: widget.api,
                  path: '/households/me',
                  profile: profile,
                  archived: archived,
                  enabled: !busy,
                  onChanged: () => setState(load),
                ),
                if (widget.api.isHousehold) ...[
                  if (!archived && data['publishedProfile'] != null)
                    InformationConfirmation(
                      api: widget.api,
                      type: 'HOUSEHOLD',
                      id: '${object(data['household'])['id']}',
                    ),
                  ListTile(
                    leading: const Icon(Icons.inbox_outlined),
                    title: const Text('Yêu cầu của khách'),
                    subtitle: const Text(
                      'Hỏi dịch vụ, hỏi lịch riêng và yêu cầu liên quan booking',
                    ),
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) =>
                            CustomerRequestsPage(api: widget.api, host: true),
                      ),
                    ),
                  ),
                  const Divider(height: 36),
                  const Text(
                    'Quản lý hoạt động',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  ListTile(
                    leading: const Icon(Icons.receipt_long_outlined),
                    title: const Text('Đơn khách và sổ tiền'),
                    subtitle: const Text(
                      'Xác nhận, từ chối, hoàn thành và thu/hoàn tiền',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) =>
                            BookingListPage(api: widget.api, host: true),
                      ),
                    ),
                  ),
                  ListTile(
                    leading: const Icon(Icons.calendar_month_outlined),
                    title: const Text('Lịch phục vụ'),
                    subtitle: const Text('Buổi phục vụ, đồ dùng và ngày nghỉ'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => CalendarPage(api: widget.api),
                      ),
                    ),
                  ),
                  if (widget.showActivities)
                    for (final kind in ResourceKind.values) activityCard(kind),
                ],
              ],
            ),
          );
        },
      );
    },
  );
}

Future<void> _createContent(
  BuildContext context,
  TourismApi api,
  ResourceKind kind,
  Json data, {
  Json? selected,
  bool? mealsOnly,
}) async {
  final sessionEpoch = api.epoch;
  Future<Json?> findDefaultPlace() async {
    try {
      final data = await api.request(
        'GET',
        ResourceKind.place.endpoint,
        query: {'page': 1, 'pageSize': 100},
      );
      final rows = records(data['items']);
      if (rows.length != data['total']) return null;
      final ready = rows.where(readyPlace).toList();
      if (ready.length == 1) return ready.single;
      if (ready.isEmpty) {
        if (kind == ResourceKind.room) return null;
        final drafts = rows.where(usablePlaceDraft).toList();
        if (drafts.length == 1) return drafts.single;
      }
    } on ApiFailure {
      // Let the household choose a place manually if prefill is unavailable.
    }
    return null;
  }

  final place = kind.usesVenue ? await findDefaultPlace() : null;
  if (!context.mounted || api.epoch != sessionEpoch) return;
  final placeId = object(place?['place'])['id']?.toString();
  final householdDetails = object(data['householdDetails']);
  final service = kind == ResourceKind.service;
  var draftKey = service ? bookingKey() : null;
  Json? unresolvedServiceCreate;
  Json? savedDraft;
  final images = DraftImages();
  final dishFiles = <String, DraftImages>{};
  final uploaded = <String, String>{};
  Future<Json> finish(Json draft) async {
    final path = '${kind.endpoint}/${object(draft[kind.root])['id']}';
    await images.upload(api, path);
    if (kind == ResourceKind.product) {
      final profile = object(draft['profile']);
      return api.request('POST', '$path/submissions', body: {
        'revisionId':profile['revisionId'], 'version':profile['version'],
      });
    }
    final menu = records(draft['offers'])
        .where((o) => o['mealMode'] == 'MENU')
        .firstOrNull;
    if (menu != null && dishFiles.isNotEmpty) {
      final dishes = await _uploadDishFiles(
        api,
        path,
        records(menu['addons']),
        dishFiles,
        uploaded,
      );
      await _saveMenu(api, path, menu, dishes);
    }
    return draft;
  }

  final category = ValueNotifier<Json>(selected ?? {});
  final steps = kind != ResourceKind.place && kind != ResourceKind.product;
  final result = await Navigator.push<Json>(
    context,
    MaterialPageRoute(
      builder: (_) => DataForm(
        api: api,
        mealsOnly: mealsOnly,
        title: switch (kind) {
          ResourceKind.room => 'Thêm phòng',
          ResourceKind.product => 'Thêm sản phẩm',
          ResourceKind.service =>
            mealsOnly == true
                ? 'Thêm dịch vụ ăn uống'
                : mealsOnly == false
                ? 'Thêm trải nghiệm'
                : 'Thêm dịch vụ',
          _ => 'Thêm ${kind.title.toLowerCase()}',
        },
        hostTools: true,
        hostIntroduction: !steps
            ? null
            : switch (kind) {
                ResourceKind.room => 'Giới thiệu phòng',
                ResourceKind.product => 'Giới thiệu sản phẩm',
                _ =>
                  selected?['code'] == 'CUISINE'
                      ? 'Giới thiệu bữa ăn'
                      : 'Giới thiệu dịch vụ',
              },
        hostNext: !steps
            ? null
            : switch (kind) {
                ResourceKind.room => 'Giá đêm và giờ nhận phòng',
                ResourceKind.product => 'Giá tham khảo',
                _ => 'Giá và số khách',
              },
        hostSaveDraft: service,
        dishFiles: dishFiles,
        hostDirty: () => images.files.isNotEmpty,
        hostIntro: DraftImagesField(images, hostCover: true),
        action: kind == ResourceKind.product ? 'Lưu sản phẩm' : steps ? 'Lưu và xem lại' : 'Tiếp tục',
        beforeActions: kind == ResourceKind.place ? DraftImagesField(images) : null,
        onReferenceChanged: (key, row) {
          if (key == 'categoryId') category.value = row;
        },
        fields: [
          ...resourceFields(kind, create: true),
          if (service) ...initialServicePricingFields,
        ],
        referenceMetadata: {'categoryId': ?selected},
        initial: {
          if (selected != null) 'categoryId': selected['id'],
          ...profileDefaults(
            kind,
            householdDetails: householdDetails,
            placeId: placeId,
          ),
          if (service)
            'quickOffer': {
              'pricingType': selected?['code'] == 'CUISINE'
                  ? 'HOST_CHOICE'
                  : selected?['code'] == 'EQUIPMENT_RENTAL'
                  ? 'PER_UNIT'
                  : 'PER_PERSON',
            },
        },
        initialReferenceTitles: {
          if (selected != null) 'categoryId': titleOf(selected),
          if (placeId != null)
            (kind == ResourceKind.room ? 'placeId' : 'defaultPlaceId'): titleOf(
              place!,
            ),
        },
        description: switch (kind) {
          ResourceKind.place when householdDetails['address'] != null => 'Bước 1/2 · Địa chỉ và liên hệ được điền từ hồ sơ hộ. Sửa lại nếu khách sẽ đến địa chỉ khác.',
          ResourceKind.place =>
            'Bước 1/2 · Nhập địa chỉ và cách khách tìm đến nơi đón khách.',
          ResourceKind.room => 'Mỗi phòng được đặt riêng, tính giá theo đêm.',
          ResourceKind.service => null,
          ResourceKind.product =>
            'Chọn giá cố định để khách đặt mua và nhận trực tiếp tại hộ.',
        },
        validatePayload: (input) {
          final profileError = service || kind == ResourceKind.room
              ? null
              : _validateForReview(input, kind);
          if (profileError != null || !service) return profileError;
          if (images.files.length +
                  records(at(input, 'quickOffer.addons'))
                      .where((dish) => dishFiles.containsKey(dish['key']))
                      .length >
              12)
            return 'Tối đa 12 ảnh gồm ảnh dịch vụ và từng món.';
          final offer = initialServiceOffer(input);
          return offer == null ? null : validateOffer(offer);
        },
        confirm: (context, _, _) async {
          if (images.busy) return false;
          if (unresolvedServiceCreate == null || savedDraft != null) {
            return true;
          }
          if (!service) {
            await showDialog<void>(
              context: context,
              builder: (c) => AlertDialog(
                title: const Text('Kiểm tra danh sách trước khi tạo lại'),
                content: const Text(
                  'Chưa nhận được kết quả lần lưu trước. Hãy quay lại danh sách để kiểm tra, tránh tạo trùng.',
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.pop(c),
                    child: const Text('Đã hiểu'),
                  ),
                ],
              ),
            );
            return false;
          }
          return showDialog<bool>(
            context: context,
            builder: (context) => AlertDialog(
              title: const Text('Kiểm tra lần lưu trước'),
              content: const Text(
                'Lần lưu trước chưa có phản hồi. Hệ thống sẽ kiểm tra bằng thông tin của lần đó để tránh tạo trùng. Bạn có thể sửa nội dung và giá ở bước xem lại.',
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(context, false),
                  child: const Text('Quay lại'),
                ),
                FilledButton(
                  onPressed: () => Navigator.pop(context, true),
                  child: const Text('Kiểm tra bản đã lưu'),
                ),
              ],
            ),
          );
        },
        save: (input) async {
          if (savedDraft case final previous?) {
            return finish(previous);
          }
          final offer = initialServiceOffer(input);
          final submitted = !service
              ? profilePayload(kind, input)
              : unresolvedServiceCreate ??
                    {
                      ...({...input}..remove('quickOffer')),
                      'details': {
                        ...object(input['details']),
                        'serviceGroup': category.value['code'] == 'CUISINE'
                            ? 'MEAL'
                            : 'ACTIVITY',
                        if (offer != null)
                          'sessionCapacity': offer['maxParticipants'],
                      },

                      if (offer != null) ...rentalOffers(input, offer),
                      'idempotencyKey': draftKey,
                    };
          try {
            savedDraft = await api.request(
              'POST',
              kind.endpoint,
              body: submitted,
            );
          } on ApiFailure catch (failure) {
            if (const {
              'TIMEOUT',
              'NETWORK_ERROR',
              'INVALID_RESPONSE',
              'INTERNAL_ERROR',
              'DATABASE_UNAVAILABLE',
            }.contains(failure.code)) {
              unresolvedServiceCreate = submitted;
            } else if (failure.code != 'IDEMPOTENCY_CONFLICT') {
              unresolvedServiceCreate = null;
              draftKey = bookingKey();
            }
            rethrow;
          }
          return finish(savedDraft!);
        },
      ),
    ),
  );
  images.dispose();
  category.dispose();
  if (result != null && context.mounted) {
    if (api.epoch != sessionEpoch) return;
    final id = object(result[kind.root])['id'];
    if (result['_draftOnly'] != true && kind != ResourceKind.product) {
      await _reviewSubmission(
        context,
        api,
        '${kind.endpoint}/$id',
        result,
        kind: kind,
      );
    }
    if (!context.mounted) return;
    if (api.epoch == sessionEpoch) {
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) => ResourceDetail(api: api, kind: kind, id: '$id'),
        ),
      );
    }
  }
}

class ResourceList extends StatefulWidget {
  const ResourceList({super.key, required this.api, required this.kind});
  final TourismApi api;
  final ResourceKind kind;
  @override
  State<ResourceList> createState() => _ResourceListState();
}

class _ResourceListState extends State<ResourceList>
    with RefreshOnChanges<ResourceList> {
  int page = 1;
  bool preparing = false;
  final search = TextEditingController();
  String keyword = '', stateFilter = '';
  Json? category;
  bool get supportsFilters => widget.kind != ResourceKind.place;

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  void updateFilters() {
    setState(() {
      keyword = search.text.trim();
      page = 1;
      load();
    });
  }

  Future<void> filterCategory() async {
    final value = await Navigator.of(context).push<Json>(
      MaterialPageRoute(
        builder: (_) => ReferencePicker(
          api: widget.api,
          title: 'Chọn danh mục',
          source: ReferenceSource(
            '/public/categories',
            root: '',
            query: {
              'kind': widget.kind == ResourceKind.service
                  ? 'SERVICE'
                  : 'PRODUCT',
            },
            public: true,
          ),
          nullable: true,
          emptyChoiceLabel: 'Tất cả danh mục',
        ),
      ),
    );
    if (value == null || !mounted) return;
    category = value['id'] == null ? null : value;
    updateFilters();
  }

  Widget? thumbnail(Json row) {
    if (!supportsFilters) return null;
    final cover = row['coverUrl'];
    return SizedBox.square(
      dimension: 52,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(10),
        child: cover is String
            ? ApiPhoto(api: widget.api, url: cover, height: 52, width: 52)
            : ColoredBox(
                color: const Color(0xFFE7F4EC),
                child: Icon(switch (widget.kind) {
                  ResourceKind.room => Icons.bed_outlined,
                  ResourceKind.service => Icons.explore_outlined,
                  _ => Icons.shopping_basket_outlined,
                }, color: green),
              ),
      ),
    );
  }

  String? showPrice(Json row) =>
      widget.kind == ResourceKind.place ? null : catalogPrice(widget.kind, row);
  late Future<Json> future;
  late final int sessionEpoch;
  @override
  void initState() {
    super.initState();
    sessionEpoch = widget.api.epoch;
    load();
    watchChanges(widget.api, {'profiles'}, () async {
      setState(load);
      await future;
    });
  }

  Future<Json> fetch() async {
    await widget.api.currentUser();
    final h = await widget.api.request('GET', '/households/me');
    final rows = await widget.api.request(
      'GET',
      widget.kind.endpoint,
      query: {
        'page': page,
        'pageSize': 20,
        if (supportsFilters && keyword.isNotEmpty) 'q': keyword,
        if (supportsFilters && stateFilter.isNotEmpty) 'state': stateFilter,
        if (category != null) 'categoryId': category!['id'],
      },
    );
    final profile = h['publishedProfile'] ?? h['profile'];
    return {
      ...rows,
      'household': h['household'],
      'householdDetails': object(object(profile)['details']),
    };
  }

  void load() {
    future = fetch();
  }

  Future<void> create(Json data) async {
    if (preparing) return;
    setState(() => preparing = true);
    try {
      await _createContent(context, widget.api, widget.kind, data);
    } finally {
      if (mounted) {
        setState(() {
          preparing = false;
          page = 1;
          load();
        });
      }
    }
  }

  Future<void> open(Json data) async {
    await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => ResourceDetail(
          api: widget.api,
          kind: widget.kind,
          id: object(data[widget.kind.root])['id'].toString(),
        ),
      ),
    );
    if (mounted) setState(load);
  }

  Widget resourceAction(Json row, bool approved) {
    final service = object(row['service']);
    final published = object(row['publishedProfile']);
    if (widget.kind != ResourceKind.service ||
        !approved ||
        published.isEmpty ||
        service['archivedAt'] != null ||
        service['supplyStatus'] == 'RETIRED') {
      return const Icon(Icons.chevron_right);
    }
    return TextButton.icon(
      icon: const Icon(Icons.calendar_today_outlined, size: 18),
      label: const Text('Lịch'),
      onPressed: () => _openServiceCalendar(
        context,
        widget.api,
        service['id'].toString(),
        published,
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) => Scaffold(
      appBar: AppBar(
        title: Text(widget.kind.title),
        actions: [
          IconButton(
            tooltip: 'Tải lại',
            onPressed: () => setState(load),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: widget.api.epoch != sessionEpoch
          ? const EmptyPanel(
              'Phiên đăng nhập đã thay đổi. Hãy quay lại và mở lại màn hình này.',
            )
          : !widget.api.signedIn
          ? SignInRequired(api: widget.api)
          : FutureBuilder<Json>(
              future: future,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Padding(
                    padding: const EdgeInsets.all(20),
                    child: ErrorPanel(
                      snapshot.error!,
                      retry: () => setState(load),
                    ),
                  );
                }
                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                final data = snapshot.data!,
                    rows = records(data['items']),
                    household = object(data['household']),
                    approved =
                        household['approvalStatus'] == 'APPROVED' &&
                        household['archivedAt'] == null;
                return RefreshIndicator(
                  onRefresh: () async {
                    setState(load);
                    await future;
                  },
                  child: ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      if (approved)
                        FilledButton.icon(
                          onPressed: preparing ? null : () => create(data),
                          icon: const Icon(Icons.add),
                          label: Text(
                            preparing
                                ? 'Đang kiểm tra nơi đón khách…'
                                : 'Thêm ${widget.kind.title.toLowerCase()}',
                          ),
                        )
                      else
                        const Notice(
                          'Hộ chưa được nhận cam kết mới. Bạn vẫn xem được nội dung và lịch sử đã có.',
                        ),
                      const SizedBox(height: 16),
                      if (supportsFilters) ...[
                        TextField(
                          controller: search,
                          maxLength: 100,
                          textInputAction: TextInputAction.search,
                          onSubmitted: (_) => updateFilters(),
                          decoration: InputDecoration(
                            counterText: '',
                            labelText: 'Tìm theo tên',
                            suffixIcon: IconButton(
                              tooltip: 'Tìm nội dung',
                              onPressed: updateFilters,
                              icon: const Icon(Icons.search),
                            ),
                          ),
                        ),
                        const SizedBox(height: 8),
                        DropdownButtonFormField<String>(
                          initialValue: stateFilter,
                          isExpanded: true,
                          decoration: const InputDecoration(
                            labelText: 'Trạng thái',
                          ),
                          items: const [
                            DropdownMenuItem(
                              value: '',
                              child: Text('Tất cả trạng thái'),
                            ),
                            DropdownMenuItem(
                              value: 'ACTIVE',
                              child: Text('Đang cung cấp'),
                            ),
                            DropdownMenuItem(
                              value: 'PAUSED',
                              child: Text('Đã ngừng hoặc tạm ngưng'),
                            ),
                            DropdownMenuItem(
                              value: 'REVIEW',
                              child: Text('Chờ xét duyệt'),
                            ),
                            DropdownMenuItem(
                              value: 'HIDDEN',
                              child: Text('Đã ẩn'),
                            ),
                            DropdownMenuItem(
                              value: 'ARCHIVED',
                              child: Text('Đã lưu trữ'),
                            ),
                          ],
                          onChanged: (value) {
                            stateFilter = value ?? '';
                            updateFilters();
                          },
                        ),
                        if (widget.kind != ResourceKind.room)
                          TextButton.icon(
                            onPressed: filterCategory,
                            icon: const Icon(Icons.filter_list),
                            label: Text(
                              category?['title']?.toString() ??
                                  'Lọc theo danh mục',
                            ),
                          ),
                        const SizedBox(height: 10),
                      ],
                      if (rows.isEmpty)
                        EmptyPanel(
                          keyword.isNotEmpty ||
                                  stateFilter.isNotEmpty ||
                                  category != null
                              ? 'Không tìm thấy nội dung phù hợp.'
                              : 'Chưa có nội dung. Khi hồ sơ hộ được duyệt, bạn có thể thêm nội dung tại đây.',
                        ),
                      for (final row in rows)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Panel(
                            padding: const EdgeInsets.all(4),
                            child: ListTile(
                              leading: thumbnail(row),
                              title: Text(titleOf(row)),
                              subtitle: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Wrap(
                                    spacing: 6,
                                    children: [
                                      StatusBadge(
                                        object(row['profile'])['status'],
                                      ),
                                      if (object(
                                            row[widget.kind.root],
                                          )['archivedAt'] !=
                                          null)
                                        const Chip(label: Text('Đã lưu trữ')),
                                      StatusBadge(
                                        object(
                                          row[widget.kind.root],
                                        )['supplyStatus'],
                                      ),
                                    ],
                                  ),
                                  if (showPrice(row) case final price?)
                                    Text(price),
                                ],
                              ),
                              trailing: resourceAction(row, approved),
                              onTap: () => open(row),
                            ),
                          ),
                        ),
                      PageButtons(
                        page: page,
                        total: data['total'] as int,
                        onPage: (value) => setState(() {
                          page = value;
                          load();
                        }),
                      ),
                    ],
                  ),
                );
              },
            ),
    ),
  );
}

class ResourceDetail extends StatefulWidget {
  const ResourceDetail({
    super.key,
    required this.api,
    required this.kind,
    required this.id,
    this.editOnOpen = false,
  });
  final bool editOnOpen;
  final TourismApi api;
  final ResourceKind kind;
  final String id;
  @override
  State<ResourceDetail> createState() => _ResourceDetailState();
}

class _ResourceDetailState extends State<ResourceDetail>
    with RefreshOnChanges<ResourceDetail> {
  late Future<Json> future;
  late final int sessionEpoch;
  bool busy = false;
  Object? error;
  String get path => '${widget.kind.endpoint}/${widget.id}';
  @override
  void initState() {
    super.initState();
    sessionEpoch = widget.api.epoch;
    load();
    if (widget.editOnOpen) {
      future.then((data) {
        final h = object(data['household']),
            root = object(data[widget.kind.root]);
        if (mounted &&
            widget.api.epoch == sessionEpoch &&
            ModalRoute.of(context)?.isCurrent == true &&
            h['approvalStatus'] == 'APPROVED' &&
            h['archivedAt'] == null &&
            root['archivedAt'] == null &&
            root['supplyStatus'] != 'RETIRED' &&
            object(data['profile'])['status'] != 'PENDING') {
          edit(data);
        }
      }, onError: (Object _) {});
    }
    watchChanges(widget.api, {'profiles'}, () async {
      setState(load);
      await future;
    }, ready: () => !busy);
  }

  Future<Json> fetch() async {
    await widget.api.currentUser();
    final result = await Future.wait([
      widget.api.request('GET', path),
      widget.api.request('GET', '/households/me'),
    ]);
    final data = {...result[0], 'household': result[1]['household']};
    if (widget.kind == ResourceKind.service ||
        widget.kind == ResourceKind.product) {
      data['categoryTitle'] = await _categoryTitle(
        widget.api,
        object(data['profile']),
      );
      data['ownerDetails'] = at(result[1], 'profile.details');
    }
    if (widget.kind.usesVenue) {
      final profile = object(data['profile']);
      final placeId =
          profile[widget.kind == ResourceKind.room
              ? 'placeId'
              : 'defaultPlaceId'];
      if (placeId != null) {
        try {
          data['submissionPlace'] = await widget.api.request(
            'GET',
            '/households/me/places/$placeId',
          );
        } on ApiFailure {
          data['submissionPlace'] = <String, dynamic>{};
        }
      }
    }
    return data;
  }

  List<String> submissionIssues(Json data) {
    final profile = object(data['profile']);
    if (profile['status'] != 'DRAFT') return [];
    final issues = profileSubmissionIssues(
      profile,
      location: widget.kind == ResourceKind.place,
    );
    if (widget.kind.usesVenue) {
      final placeId =
          profile[widget.kind == ResourceKind.room
              ? 'placeId'
              : 'defaultPlaceId'];
      if (placeId == null) {
        issues.add('Chọn nơi đón khách đã công khai.');
      } else if (!readyPlace(object(data['submissionPlace']))) {
        issues.add(
          'Nơi đón khách đang chọn cần đang cung cấp và bật hiển thị.',
        );
      }
    }
    if (widget.kind == ResourceKind.service) {
      final offers = records(data['offers'])
          .where((offer) => offer['isActive'] == true)
          .toList();
      if (offers.isEmpty && data['publishedProfile'] == null) {
        issues.add(
          'Thêm ít nhất một cách đặt và tính tiền đang bật, có giá và phạm vi phục vụ.',
        );
      }
      for (final offer in offers) {
        if ((object(
                  offer['terms'],
                )['scopeDescription']?.toString().trim().length ??
                0) <
            10) {
          issues.add(
            'Phương thức “${offer['name']}”: phạm vi phục vụ cần ít nhất 10 ký tự.',
          );
        }
      }
    }
    return issues;
  }

  void load() {
    future = fetch();
    error = null;
  }

  Future<void> command(Future<Json> Function() work) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await work();
      if (mounted) setState(load);
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> form(Widget screen) async {
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(builder: (_) => screen),
    );
    if (result != null && mounted) {
      setState(load);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Đã lưu thay đổi thành công.')),
      );
    }
  }

  Future<void> edit(Json data) async {
    final saved = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => _editContentForReview(
          api: widget.api,
          path: path,
          profile: object(data['profile']),
          kind: widget.kind,
          inventory: object(data['inventory']),
        ),
      ),
    );
    if (saved != null && mounted && widget.api.epoch == sessionEpoch) {
      if (widget.kind == ResourceKind.product) {
        setState(load);
      } else {
        await submit(saved);
      }
    }
  }

  Future<void> submit(Json data) async {
    if (busy || widget.api.epoch != sessionEpoch) return;
    await _reviewSubmission(context, widget.api, path, data, kind: widget.kind);
    if (mounted) setState(load);
  }

  Future<void> updateProductInventory(Json inventory) async {
    await form(DataForm(
      api: widget.api,
      title: 'Cập nhật số lượng',
      action: 'Lưu số lượng',
      hostTools: true,
      description: 'Giữ đủ số lượng đã dành cho các đơn hiện có.',
      initial: {'quantity':productQuantity(inventory['physicalMinor'])},
      fields: [FieldSpec('quantity','Số lượng đang có (${productUnitLabels[inventory['unit']]})',required:true)],
      validatePayload: (input) => parseProductQuantity('${input['quantity']}', inventory['unit']) == null
        ? 'Nhập số lượng hợp lệ.' : null,
      save: (input) => widget.api.request('PUT','$path/inventory',body: {
        'unit':inventory['unit'],
        'physicalMinor':parseProductQuantity('${input['quantity']}',inventory['unit']),
        'expectedPhysicalMinor':inventory['physicalMinor'],
      }),
    ));
  }

  Future<void> price(Json data) async {
    final room = object(data['room']);
    await form(
      DataForm(
        api: widget.api,
        hostTools: true,
        title: 'Giá phòng theo đêm',
        action: 'Cập nhật giá',
        initial: room,
        description: 'Giá mới áp dụng cho yêu cầu mới. Giá và điều kiện đã chốt trong giao dịch cũ được giữ nguyên.',
        fields: const [
          FieldSpec(
            'nightlyPriceVnd',
            'Giá một phòng / một đêm (VND)',
            kind: InputKind.integer,
            required: true,
          ),
          FieldSpec(
            'reason',
            'Lý do thay đổi',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 2000,
          ),
        ],
        save: (input) => widget.api.request(
          'PATCH',
          '$path/pricing',
          body: {...input, 'expectedToken': room['pricingToken']},
        ),
      ),
    );
  }

  Future<void> discard(Json data, bool approved) async {
    final profile = object(data['profile']);
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final response = await widget.api.request(
        'GET',
        '$path/booking-commitments',
      );
      if (!mounted) return;
      final commitments = records(response['items']);
      if (commitments.isNotEmpty ||
          profile['status'] != 'DRAFT' ||
          data['publishedProfile'] != null) {
        final pause = await showDialog<bool>(
          context: context,
          builder: (dialogContext) => AlertDialog(
            title: Text(
              commitments.isEmpty
                  ? 'Nội dung đã được sử dụng'
                  : 'Còn khách đã đặt',
            ),
            content: SizedBox(
              width: 390,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      commitments.isEmpty
                          ? 'Bạn có thể tạm ngưng nhận khách hoặc lưu trữ nội dung để giữ lịch sử.'
                          : 'Hãy tạm ngưng nhận đơn mới. Những đơn dưới đây vẫn được phục vụ theo lịch đã hẹn.',
                    ),
                    for (final booking in commitments)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(booking['guestName'].toString()),
                        subtitle: Text(
                          'DC-${booking['bookingId'].toString().padLeft(6, '0')} · ${calendarTime(booking['startsAt'])} → ${calendarTime(booking['endsAt'])}',
                        ),
                      ),
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext),
                child: const Text('Đóng'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(dialogContext, true),
                child: const Text('Tình trạng cung cấp'),
              ),
            ],
          ),
        );
        if (pause == true && mounted) {
          await status(data, approved, suggestPause: true);
        }
        return;
      }
      final message = await askReason(
        context,
        'Xóa bản nháp?',
        description: 'Bản nháp và ảnh trong đó sẽ bị gỡ khỏi hệ thống.',
      );
      if (message == null || !mounted) return;
      await widget.api.request(
        'POST',
        '$path/discard',
        body: {
          'revisionId': profile['revisionId'],
          'version': profile['version'],
          'reason': message,
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> status(
    Json data,
    bool approved, {
    bool suggestPause = false,
  }) async {
    final isProduct = widget.kind == ResourceKind.product;
    final root = object(data[widget.kind.root]),
        retired = root['supplyStatus'] == 'RETIRED';
    final paused = isProduct ? 'OUT_OF_SEASON' : 'PAUSED';
    await form(
      DataForm(
        api: widget.api,
        hostTools: true,
        title: 'Tình trạng cung cấp',
        action: 'Lưu tình trạng',
        initial: {
          ...root,
          if ((suggestPause || !approved) && !retired) 'supplyStatus': paused,
          if (!approved) 'visibility': 'HIDDEN',
        },
        description: 'Ẩn hoặc ngừng nhận đặt không hủy các cam kết cũ. Ngừng hẳn là trạng thái kết thúc, không mở lại.',
        fields: [
          FieldSpec(
            'supplyStatus',
            'Khả năng cung cấp',
            kind: InputKind.choice,
            required: true,
            choices: isProduct
                ? const {
                    'AVAILABLE': 'Đang cung cấp',
                    'COMING_SOON': 'Sắp có',
                    'OUT_OF_SEASON': 'Tạm ngưng cung cấp',
                    'DISCONTINUED': 'Đã ngừng',
                  }
                : retired
                ? {'RETIRED': label('RETIRED')}
                : approved
                ? {
                    for (final key in ['AVAILABLE', 'PAUSED', 'RETIRED'])
                      key: label(key),
                  }
                : {
                    for (final key in ['PAUSED', 'RETIRED']) key: label(key),
                  },
          ),
          FieldSpec(
            'visibility',
            'Hiển thị',
            kind: InputKind.choice,
            required: true,
            choices: approved
                ? {
                    for (final key in ['VISIBLE', 'HIDDEN']) key: label(key),
                  }
                : {'HIDDEN': label('HIDDEN')},
          ),
          const FieldSpec(
            'reason',
            'Lý do thay đổi',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 2000,
          ),
        ],
        save: (input) => widget.api.request(
          'PATCH',
          '$path/status',
          body: {
            ...input,
            'expectedState': {
              'supplyStatus': root['supplyStatus'],
              'visibility': root['visibility'],
            },
          },
        ),
      ),
    );
  }

  Future<void> offer(Json data, {Json? row}) async {
    final categoryId = object(data['profile'])['categoryId'];
    Json category = {};
    try {
      for (var page = 1; categoryId != null; page++) {
        final response = await widget.api.request(
          'GET',
          '/public/categories',
          query: {'kind': 'SERVICE', 'page': page, 'pageSize': 100},
          authenticated: false,
        );
        final found = records(response['items'])
            .where((item) => item['id'] == categoryId)
            .firstOrNull;
        if (found != null) {
          category = found;
          break;
        }
        if (!mounted || (response['total'] as num? ?? 0) <= page * 100) break;
      }
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => error = failure);
      return;
    }
    if (!mounted) return;
    if (row == null) {
      await form(_newOfferForm(widget.api, path, category));
      return;
    }
    final reason = await askReason(
      context,
      'Lý do chỉnh sửa cách đặt và tính tiền',
      scrollable: true,
      quickReasons: true,
    );
    if (reason == null || !mounted) return;
    await form(
      DataForm(
        api: widget.api,
        hostTools: true,
        title: 'Sửa cách đặt và tính tiền',
        serviceImagesPath: path,
        action: 'Lưu cách đặt',
        fields: offerFields,
        referenceMetadata: {'categoryId': category},
        initial: row,
        validatePayload: validateOffer,
        description: 'Bạn tự cập nhật cách đặt và tính tiền. Khi cách tính giá hoặc cách tham gia đã gắn lịch, hãy tạo phương thức thay thế để bảo toàn lịch hiện tại.',
        save: (input) => widget.api.request(
          'PUT',
          '$path/offers/${row['id']}',
          body: {
            'configuration': {
              ...offerPayload(input),
              if (row['rentalPeriod'] != null)
                'rentalPeriod': row['rentalPeriod'],
            },
            'expectedToken': row['token'],
            'reason': reason,
          },
        ),
      ),
    );
  }

  Future<void> editMenu(Json row) => form(_menuEditor(widget.api, path, row));

  Future<void> offerPrice(Json row, bool approved) async {
    if (!approved) {
      final reason = await askReason(context, 'Ngừng mở bán phương thức này');
      if (reason != null && mounted) {
        await command(
          () => widget.api.request(
            'PATCH',
            '$path/offers/${row['id']}/pricing',
            body: {
              'expectedToken': row['token'],
              'isActive': false,
              'reason': reason,
            },
          ),
        );
      }
      return;
    }
    final addons = records(row['addons']);
    await form(
      DataForm(
        api: widget.api,
        hostTools: true,
        title: 'Giá và tình trạng bán',
        action: 'Cập nhật giá',
        initial: {
          ...row,
          'addonPrices': {for (final a in addons) a['key']: a},
        },
        description: row['mealMode'] == 'MENU'
            ? 'Giá mới áp dụng cho lượt đặt tiếp theo. Các đơn đã đặt vẫn giữ giá cũ.'
            : 'Cập nhật giá hoặc bật/tắt phương thức và phụ phí. Đơn cũ không đổi.',
        fields: [
          if (row['mealMode'] != 'MENU' || row['unitPriceVnd'] != 0)
            const FieldSpec(
              'unitPriceVnd',
              'Đơn giá VND',
              kind: InputKind.integer,
              required: true,
            ),
          const FieldSpec('isActive', 'Đang mở bán', kind: InputKind.toggle),
          for (final a in addons) ...[
            FieldSpec(
              'addonPrices.${a['key']}.unitPriceVnd',
              row['mealMode'] == 'MENU'
                  ? 'Giá ${a['name']} (${a['unit'] ?? 'phần'})'
                  : 'Giá phụ phí ${a['name']}',
              kind: InputKind.integer,
              required: true,
            ),
            FieldSpec(
              'addonPrices.${a['key']}.isActive',
              'Áp dụng ${a['name']}',
              kind: InputKind.toggle,
            ),
          ],
          const FieldSpec(
            'reason',
            'Lý do thay đổi',
            kind: InputKind.paragraph,
            required: true,
            maxLength: 2000,
          ),
        ],
        save: (input) {
          final prices = object(input.remove('addonPrices'));
          return widget.api.request(
            'PATCH',
            '$path/offers/${row['id']}/pricing',
            body: {
              ...input,
              'expectedToken': row['token'],
              if (addons.isNotEmpty)
                'addonPrices': [
                  for (final a in addons)
                    {'key': a['key'], ...object(prices[a['key']])},
                ],
            },
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) => Scaffold(
      appBar: AppBar(
        title: Text(
          widget.kind == ResourceKind.product
              ? 'Chi tiết sản phẩm'
              : widget.kind.title,
        ),
        actions: [
          IconButton(
            tooltip: 'Tải lại',
            onPressed: busy ? null : () => setState(load),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: widget.api.epoch != sessionEpoch
          ? const EmptyPanel(
              'Phiên đăng nhập đã thay đổi. Hãy quay lại và mở lại màn hình này.',
            )
          : !widget.api.signedIn
          ? SignInRequired(api: widget.api)
          : FutureBuilder<Json>(
              future: future,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Padding(
                    padding: const EdgeInsets.all(20),
                    child: ErrorPanel(
                      snapshot.error!,
                      retry: () => setState(load),
                    ),
                  );
                }
                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                final data = snapshot.data!,
                    root = object(data[widget.kind.root]),
                    profile = object(data['profile']),
                    published = object(data['publishedProfile']),
                    h = object(data['household']);
                final approved = h['approvalStatus'] == 'APPROVED',
                    archived =
                        root['archivedAt'] != null || h['archivedAt'] != null,
                    retired = root['supplyStatus'] == 'RETIRED';
                final editable = approved && !archived && !retired,
                    mutable = editable && profile['status'] != 'PENDING';
                final selfPublish = _canSelfPublish(data, widget.kind);
                final canManageOffers =
                    editable &&
                    (mutable || root['publishedRevisionId'] != null);
                final issues = submissionIssues(data);
                final service = widget.kind == ResourceKind.service,
                    product = widget.kind == ResourceKind.product;
                final inventory = object(data['inventory']);
                final isVisible =
                    published.isNotEmpty &&
                    root['visibility'] == 'VISIBLE' &&
                    !archived &&
                    h['visibility'] != 'HIDDEN';
                Future<void> openSchedule(bool create) async {
                  await _openServiceCalendar(
                    context,
                    widget.api,
                    widget.id,
                    published.isEmpty ? profile : published,
                    create: create,
                  );
                  if (mounted) setState(load);
                }

                Widget action(IconData icon, String label, VoidCallback? run) =>
                    ListTile(
                      leading: Icon(icon, color: hostGreen, size: 21),
                      title: Text(
                        label,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w400,
                        ),
                      ),
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 12,
                      ),
                      trailing: const Icon(Icons.chevron_right, size: 18),
                      enabled: run != null,
                      onTap: run,
                    );

                Future<void> manageImages() async {
                  await Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => MediaManager(
                        api: widget.api,
                        path: path,
                        profile: profile,
                        editable: mutable,
                        prepareDraft: mutable && profile['status'] != 'DRAFT'
                            ? () =>
                                  _prepareImageDraft(widget.api, path, profile)
                            : null,
                      ),
                    ),
                  );
                  if (mounted) setState(load);
                }

                return RefreshIndicator(
                  onRefresh: () async {
                    setState(load);
                    await future;
                  },
                  child: ListView(
                    padding: const EdgeInsets.all(12),
                    children: [
                      if (product) ...[
                        Card(
                          clipBehavior: Clip.antiAlias,
                          margin: EdgeInsets.zero,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              _ReviewPhotos(
                                api: widget.api,
                                path: path,
                                revision: profile['revisionId'],
                                onAdd: busy || !mutable ? null : manageImages,
                              ),
                              Padding(
                                padding: const EdgeInsets.all(16),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            data['categoryTitle']?.toString() ??
                                                'Sản phẩm địa phương',
                                            style: hostNote,
                                          ),
                                        ),
                                        _CatalogBadge(
                                          isVisible
                                              ? 'Công khai'
                                              : 'Chưa hiển thị',
                                          public: isVisible,
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 8),
                                    Text(titleOf(data), style: hostHeading),
                                    const SizedBox(height: 6),
                                    Text(
                                      catalogPrice(widget.kind, data),
                                      style: hostStrong.copyWith(
                                        color: hostGreen,
                                        fontSize: 18,
                                      ),
                                    ),
                                    const SizedBox(height: 12),
                                    Container(
                                      padding: const EdgeInsets.all(10),
                                      decoration: BoxDecoration(
                                        color: const Color(0xfffff4df),
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: Row(
                                        children: [
                                          const Icon(
                                            Icons.info_outline,
                                            size: 18,
                                            color: hostAmber,
                                          ),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Text(
                                              productSupply[at(
                                                    profile,
                                                    'details.availability',
                                                  )] ??
                                                  'Cần hỏi trước',
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    if (inventory.isNotEmpty) ...[
                                      const SizedBox(height: 10),
                                      Text("Còn ${productQuantity(inventory['availableMinor'])} ${productUnitLabels[inventory['unit']]} · Đang giữ ${productQuantity(inventory['heldMinor'])} · Đã cam kết ${productQuantity(inventory['committedMinor'])}"),
                                      if (at(published.isEmpty ? profile : published,'details.pricingMode') == 'FIXED')
                                        TextButton(
                                          onPressed: busy || !mutable ? null : () => updateProductInventory(inventory),
                                          child: const Text('Cập nhật số lượng'),
                                        ),
                                    ],
                                    if (profile['status'] != 'APPROVED' ||
                                        root['supplyStatus'] != 'AVAILABLE')
                                      Wrap(
                                        children: [
                                          StatusBadge(profile['status']),
                                          StatusBadge(root['supplyStatus']),
                                        ],
                                      ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: FilledButton.icon(
                                onPressed: busy || !mutable
                                    ? null
                                    : () => edit(data),
                                icon: const Icon(Icons.edit_outlined),
                                label: const Text('Chỉnh sửa'),
                              ),
                            ),
                            if (isVisible &&
                                root['supplyStatus'] == 'AVAILABLE') ...[
                              const SizedBox(width: 8),
                              Expanded(
                                child: OutlinedButton.icon(
                                  onPressed: () => Navigator.push(
                                    context,
                                    MaterialPageRoute(
                                      builder: (_) => PublicProductPage(
                                        api: widget.api,
                                        id: widget.id,
                                      ),
                                    ),
                                  ),
                                  icon: const Icon(Icons.visibility_outlined),
                                  label: const Text('Xem công khai'),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 12),
                        Panel(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text('Giới thiệu', style: hostStrong),
                              const SizedBox(height: 8),
                              Text(profile['body'] ?? ''),
                              const Divider(height: 24),
                              for (final entry in [
                                (
                                  Icons.location_on_outlined,
                                  'Nơi nhận',
                                  at(profile, 'details.pickup') ??
                                      at(data, 'ownerDetails.address'),
                                ),
                                (
                                  Icons.phone_outlined,
                                  'Liên hệ',
                                  at(data, 'ownerDetails.contactPhone'),
                                ),
                              ])
                                if (entry.$3 != null)
                                  ListTile(
                                    dense: true,
                                    contentPadding: EdgeInsets.zero,
                                    leading: Icon(entry.$1, color: hostGreen),
                                    title: Text(entry.$2, style: hostNote),
                                    subtitle: Text(entry.$3.toString()),
                                  ),
                            ],
                          ),
                        ),
                      ] else ...[
                        if (widget.kind != ResourceKind.place)
                          _ReviewPhotos(
                            api: widget.api,
                            path: path,
                            revision: profile['revisionId'],
                            onAdd: busy || !mutable ? null : manageImages,
                          ),
                        const SizedBox(height: 8),
                        if (data['categoryTitle'] case final String name)
                          Text(name, style: hostNote),
                        Text(titleOf(data), style: hostHeading),
                        const SizedBox(height: 8),
                        if (widget.kind != ResourceKind.place)
                          Text(
                            catalogPrice(widget.kind, data),
                            style: hostStrong.copyWith(color: hostGreen),
                          ),
                        if (service)
                          Text(
                            [
                              if (profile['defaultDurationMinutes'] != null)
                                '${profile['defaultDurationMinutes']} phút',
                              if (at(profile, 'details.sessionCapacity')
                                  case final int cap)
                                'Tối đa $cap khách mỗi buổi',
                            ].join(' · '),
                            style: hostNote,
                          ),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          children: [
                            StatusBadge(profile['status']),
                            _CatalogBadge(
                              isVisible ? 'Đã công khai' : 'Chưa hiển thị',
                              public: isVisible,
                            ),
                            StatusBadge(root['supplyStatus']),
                          ],
                        ),
                      ],
                      if (service && editable) ...[
                        const SizedBox(height: 12),
                        if (isVisible && root['supplyStatus'] == 'AVAILABLE')
                          _PublicSchedule(
                            key: ObjectKey(data),
                            api: widget.api,
                            id: widget.id,
                            detailed: true,
                          )
                        else
                          const Text(
                            'Cần công khai và bật cung cấp để nhận khách.',
                            style: hostNote,
                          ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            FilledButton.icon(
                              onPressed: busy ? null : () => openSchedule(true),
                              icon: const Icon(Icons.add),
                              label: Text(
                                published.isEmpty
                                    ? 'Chuẩn bị lịch nháp'
                                    : 'Mở lịch',
                              ),
                            ),
                            OutlinedButton(
                              onPressed: busy
                                  ? null
                                  : () => openSchedule(false),
                              child: const Text('Xem lịch'),
                            ),
                          ],
                        ),
                      ],
                      if (widget.kind == ResourceKind.room &&
                          published.isNotEmpty)
                        FilledButton.icon(
                          icon: const Icon(Icons.calendar_month),
                          label: const Text('Quản lý lịch phòng'),
                          onPressed: () => Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => Scaffold(
                                appBar: AppBar(title: Text(titleOf(data))),
                                body: HostAgendaPage(
                                  api: widget.api,
                                  roomId: widget.id,
                                  roomTitle: titleOf(data),
                                ),
                              ),
                            ),
                          ),
                        ),
                      if (error != null) ErrorPanel(error!),
                      if (busy) const LinearProgressIndicator(),
                      const SizedBox(height: 16),
                      if (profile['status'] == 'DRAFT' ||
                          profile['status'] == 'PENDING' && selfPublish)
                        FilledButton.tonalIcon(
                          onPressed: busy || !editable
                              ? null
                              : () => submit(data),
                          icon: const Icon(Icons.visibility_outlined),
                          label: const Text('Xem lại để công khai'),
                        ),
                      const SizedBox(height: 12),
                      const Text('Quản lý', style: hostStrong),
                      Card(
                        child: Column(
                          children: [
                            if (product) ...[
                              action(
                                Icons.inventory_2_outlined,
                                'Khả năng cung cấp',
                                busy || !mutable ? null : () => edit(data),
                              ),
                              action(
                                Icons.photo_library_outlined,
                                'Quản lý hình ảnh',
                                busy ? null : manageImages,
                              ),
                            ] else
                              action(
                                Icons.edit_outlined,
                                product
                                    ? 'Sửa sản phẩm và giá'
                                    : 'Sửa thông tin',
                                busy || !mutable ? null : () => edit(data),
                              ),
                            if (service && records(data['offers']).length == 1)
                              if (records(data['offers']).single['mealMode'] ==
                                  'MENU')
                                action(
                                  Icons.restaurant_menu,
                                  'Quản lý thực đơn',
                                  !editable || busy
                                      ? null
                                      : () => editMenu(
                                          records(data['offers']).single,
                                        ),
                                )
                              else
                                action(
                                  Icons.payments_outlined,
                                  'Xem và sửa giá',
                                  busy || archived
                                      ? null
                                      : () => offerPrice(
                                          records(data['offers']).single,
                                          editable,
                                        ),
                                ),
                            if (widget.kind == ResourceKind.room)
                              action(
                                Icons.payments_outlined,
                                'Đổi giá theo đêm',
                                busy || !editable ? null : () => price(data),
                              ),
                            action(
                              Icons.tune,
                              'Hiển thị và tạm ngưng',
                              busy || archived
                                  ? null
                                  : () => status(data, approved),
                            ),
                          ],
                        ),
                      ),
                      if (!product)
                        ExpansionTile(
                          tilePadding: EdgeInsets.zero,
                          title: const Text('Thông tin giới thiệu'),
                          children: [
                            ContentSummary(
                              profile: profile,
                              kind: widget.kind.root,
                            ),
                          ],
                        ),
                      if (!product &&
                          !archived &&
                          published.isNotEmpty &&
                          root['visibility'] == 'VISIBLE' &&
                          root['supplyStatus'] == 'AVAILABLE')
                        TextButton.icon(
                          icon: const Icon(Icons.visibility_outlined),
                          label: const Text('Xem trang đang công khai'),
                          onPressed: () {
                            final kind = widget.kind;
                            final page = switch (kind) {
                              ResourceKind.product => PublicProductPage(
                                api: widget.api,
                                id: widget.id,
                              ),
                              _ => PublicDetail(
                                api: widget.api,
                                id: widget.id,
                                kind: switch (kind) {
                                  ResourceKind.room => PublicKind.room,
                                  ResourceKind.service => PublicKind.service,
                                  _ => PublicKind.place,
                                },
                              ),
                            };
                            Navigator.of(context).push<void>(
                              MaterialPageRoute(builder: (_) => page),
                            );
                          },
                        ),
                      if (widget.kind == ResourceKind.place && editable)
                        OutlinedButton.icon(
                          onPressed: () => Navigator.push<void>(
                            context,
                            MaterialPageRoute(
                              builder: (_) => CalendarPage(
                                api: widget.api,
                                initialPlaceId: widget.id,
                                initialPlaceTitle: profile['title']?.toString(),
                                startCreatingSlot: true,
                              ),
                            ),
                          ),
                          icon: const Icon(Icons.calendar_month_outlined),
                          label: const Text('Tạo lịch tại điểm này'),
                        ),
                      if (!archived &&
                          published.isNotEmpty &&
                          widget.kind.usesVenue)
                        ExpansionTile(
                          title: const Text('Xác nhận thông tin còn đúng'),
                          children: [
                            InformationConfirmation(
                              api: widget.api,
                              type: widget.kind == ResourceKind.room
                                  ? 'ROOM'
                                  : 'SERVICE',
                              id: '${root['id']}',
                            ),
                          ],
                        ),
                      ...[
                        const SizedBox(height: 12),
                        if (!product)
                          OutlinedButton.icon(
                            onPressed: busy
                                ? null
                                : () async {
                                    await manageImages();
                                  },
                            icon: const Icon(Icons.photo_library_outlined),
                            label: const Text('Quản lý hình ảnh'),
                          ),
                        if (root['archivedAt'] != null)
                          const Notice(
                            'Hồ sơ đã lưu trữ và không hiển thị công khai.',
                          ),
                        ExpansionTile(
                          tilePadding: EdgeInsets.zero,
                          title: const Text('Lịch sử, lưu trữ và xóa'),
                          children: [
                            action(
                              Icons.history,
                              'Lịch sử phiên bản',
                              () => Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => RevisionHistory(
                                    api: widget.api,
                                    path: '$path/revisions',
                                    kind: widget.kind.root,
                                  ),
                                ),
                              ),
                            ),
                            ArchiveAction(
                              api: widget.api,
                              path: path,
                              profile: profile,
                              archived: root['archivedAt'] != null,
                              enabled: !busy && h['archivedAt'] == null,
                              onChanged: () => setState(load),
                            ),
                            if (!archived)
                              OutlinedButton.icon(
                                onPressed: busy || h['archivedAt'] != null
                                    ? null
                                    : () => discard(data, approved),
                                icon: const Icon(Icons.delete_outline),
                                label: const Text('Xóa'),
                              ),
                          ],
                        ),
                      ],
                      if (widget.kind == ResourceKind.room)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          child: Text(
                            'Giá hiện hành: ${money(root['nightlyPriceVnd'] as int)} / phòng / đêm',
                            style: const TextStyle(
                              fontSize: 19,
                              color: green,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                      if (!approved)
                        const Notice(
                          'Hộ không nhận cam kết mới. Các bản đã xác nhận và lịch sử được giữ nguyên.',
                        ),
                      if (issues.isNotEmpty)
                        Notice(
                          'Cần bổ sung trước khi công khai:\n${issues.map((issue) => '• $issue').join('\n')}',
                          error: true,
                          action: Wrap(
                            spacing: 8,
                            children: [
                              TextButton(
                                onPressed: busy || !mutable
                                    ? null
                                    : () => edit(data),
                                child: const Text('Bổ sung thông tin'),
                              ),
                              if (widget.kind.usesVenue &&
                                  (profile['placeId'] ??
                                          profile['defaultPlaceId']) !=
                                      null)
                                TextButton(
                                  onPressed: busy
                                      ? null
                                      : () async {
                                          await Navigator.push(
                                            context,
                                            MaterialPageRoute(
                                              builder: (_) => ResourceDetail(
                                                api: widget.api,
                                                kind: ResourceKind.place,
                                                id: '${profile['placeId'] ?? profile['defaultPlaceId']}',
                                              ),
                                            ),
                                          );
                                          if (mounted) setState(load);
                                        },
                                  child: const Text('Mở nơi đón khách'),
                                ),
                              if (widget.kind == ResourceKind.service)
                                TextButton(
                                  onPressed: busy || !mutable
                                      ? null
                                      : () => offer(data),
                                  child: const Text(
                                    'Thêm cách đặt và tính tiền',
                                  ),
                                ),
                            ],
                          ),
                        ),
                      if (profile['status'] == 'PENDING')
                        Notice(
                          selfPublish ? 'Bạn có thể công khai nội dung này.' : 'Đã gửi xét duyệt thành công. Hồ sơ đang chờ quản trị viên xử lý.',
                        ),
                      if (profile['status'] == 'PENDING' && !selfPublish)
                        const Notice(
                          'Bản này đang chờ quản trị viên duyệt. Nội dung đã gửi không sửa trực tiếp; giá hiện hành vẫn cập nhật được khi hộ đủ điều kiện.',
                        ),
                      if (published.isNotEmpty &&
                          published['revisionId'] != profile['revisionId'])
                        ExpansionTile(
                          title: const Text('Bản đang công khai'),
                          children: [
                            Padding(
                              padding: const EdgeInsets.all(12),
                              child: ContentSummary(
                                profile: published,
                                kind: widget.kind.root,
                              ),
                            ),
                          ],
                        ),
                      if (widget.kind == ResourceKind.service) ...[
                        const Divider(height: 16),
                        Row(
                          children: [
                            const Expanded(
                              child: Text(
                                'Giá và điều kiện phục vụ',
                                style: TextStyle(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            IconButton(
                              tooltip: 'Thêm cách đặt và tính tiền',
                              onPressed: busy || !canManageOffers
                                  ? null
                                  : () => offer(data),
                              icon: const Icon(Icons.add),
                            ),
                          ],
                        ),
                        if (records(data['offers']).isEmpty)
                          const EmptyPanel(
                            'Tạo ít nhất một cách đặt và tính tiền đang bật trước khi công khai dịch vụ.',
                          ),
                        for (final row in records(data['offers']))
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Panel(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  OfferSummary(offer: row),
                                  const SizedBox(height: 12),
                                  Wrap(
                                    spacing: 8,
                                    runSpacing: 8,
                                    children: [
                                      if (row['mealMode'] == 'MENU' &&
                                          records(data['offers']).length > 1)
                                        FilledButton.tonalIcon(
                                          onPressed: busy || !editable
                                              ? null
                                              : () => editMenu(row),
                                          icon: const Icon(
                                            Icons.restaurant_menu,
                                          ),
                                          label: const Text('Quản lý thực đơn'),
                                        ),
                                      OutlinedButton(
                                        onPressed: busy || !canManageOffers
                                            ? null
                                            : () => offer(data, row: row),
                                        child: const Text(
                                          'Điều kiện và cách đặt',
                                        ),
                                      ),
                                      TextButton(
                                        onPressed: busy || archived
                                            ? null
                                            : () => offerPrice(row, editable),
                                        child: Text(
                                          editable
                                              ? 'Giá và mở bán'
                                              : 'Ngừng mở bán',
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ],
                  ),
                );
              },
            ),
    ),
  );
}

class OfferSummary extends StatelessWidget {
  const OfferSummary({super.key, required this.offer});
  final Json offer;
  @override
  Widget build(BuildContext context) {
    final terms = object(offer['terms']);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          offer['name']?.toString() ?? '',
          style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            StatusBadge(offer['participationMode']),
            if (offer['mealMode'] != 'MENU') StatusBadge(offer['pricingType']),
            if (offer.containsKey('isActive'))
              Chip(
                label: Text(
                  offer['isActive'] == true ? 'Đang mở bán' : 'Đã tắt',
                ),
              ),
          ],
        ),
        Text(
          householdPrice(offer),
          style: const TextStyle(
            fontSize: 19,
            color: green,
            fontWeight: FontWeight.w700,
          ),
        ),
        Text(
          '${offer['minParticipants']}–${offer['maxParticipants']} khách mỗi đơn',
          style: const TextStyle(color: gray, height: 1.7),
        ),
        if (offer['pricingType'] == 'PER_UNIT')
          Text(
            'Tối đa ${offer['maxUnits']} ${offer['unitLabel']}, ${offer['participantsPerUnit']} người / đơn vị',
          ),
        if (offer['pricingType'] == 'PER_HOUR')
          const Text(
            'Số giờ được tính từ thời lượng lịch đã chọn.',
            style: TextStyle(color: gray, fontSize: 12),
          ),
        if (terms['scopeDescription'] != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Text(
              terms['scopeDescription'].toString(),
              style: const TextStyle(height: 1.6),
            ),
          ),
        for (final (heading, items) in [
          ('Bao gồm', terms['includedItems']),
          ('Không bao gồm', terms['excludedItems']),
        ])
          if (items is List && items.isNotEmpty)
            Text(
              '$heading: ${items.join(', ')}',
              style: const TextStyle(height: 1.6),
            ),
        for (final addon in records(offer['addons']))
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              '${addon['name']}: ${money(addon['unitPriceVnd'] as int)}${addon['unit'] == null ? '' : ' / ${addon['unit']}'}${addon['maxQuantity'] == null ? '' : ' · tối đa ${addon['maxQuantity']}'}${addon['isActive'] == false ? ' · Đã tắt' : ''}',
            ),
          ),
      ],
    );
  }
}

class RevisionHistory extends StatefulWidget {
  const RevisionHistory({
    super.key,
    required this.api,
    required this.path,
    required this.kind,
  });
  final TourismApi api;
  final String path, kind;
  @override
  State<RevisionHistory> createState() => _RevisionHistoryState();
}

class _RevisionHistoryState extends State<RevisionHistory> {
  int page = 1;
  late Future<Json> future;
  late final int sessionEpoch;
  @override
  void initState() {
    super.initState();
    sessionEpoch = widget.api.epoch;
    load();
  }

  void load() {
    future = widget.api.request(
      'GET',
      widget.path,
      query: {'page': page, 'pageSize': 20},
    );
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) => Scaffold(
      appBar: AppBar(title: const Text('Lịch sử phiên bản')),
      body: widget.api.epoch != sessionEpoch
          ? const EmptyPanel(
              'Phiên đăng nhập đã thay đổi. Hãy quay lại và mở lại màn hình này.',
            )
          : !widget.api.signedIn
          ? SignInRequired(api: widget.api)
          : FutureBuilder<Json>(
              future: future,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Padding(
                    padding: const EdgeInsets.all(20),
                    child: ErrorPanel(
                      snapshot.error!,
                      retry: () => setState(load),
                    ),
                  );
                }
                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                final data = snapshot.data!;
                return ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    for (final row in records(data['items']))
                      ExpansionTile(
                        title: Text(
                          'Phiên bản ${row['version']} · ${label(row['status'])}',
                        ),
                        subtitle: Text(
                          'Tạo lúc ${dateLabel(row['createdAt'])}',
                        ),
                        children: [
                          Padding(
                            padding: const EdgeInsets.all(12),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                ContentSummary(profile: row, kind: widget.kind),
                                if (row['submittedAt'] != null)
                                  Text(
                                    'Gửi lúc ${dateLabel(row['submittedAt'])}',
                                  ),
                                if (row['reviewedAt'] != null)
                                  Text(
                                    'Xét duyệt lúc ${dateLabel(row['reviewedAt'])}',
                                  ),
                                for (final offer in records(
                                  row['offerSnapshots'],
                                ))
                                  Padding(
                                    padding: const EdgeInsets.only(top: 14),
                                    child: OfferSummary(offer: offer),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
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
    ),
  );
}
