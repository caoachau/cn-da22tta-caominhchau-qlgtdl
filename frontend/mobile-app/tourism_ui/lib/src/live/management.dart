import 'dart:convert';

import 'package:flutter/material.dart';

import '../data.dart' show money;
import '../widgets.dart' show Panel, Photo, green, gray;
import 'api.dart';
import 'authentication.dart';
import 'app.dart' show PublicDetail, PublicKind, PublicHouseholdPage;
import 'realtime.dart';
import 'requests.dart';
import 'information.dart';
import 'common.dart';
import 'definitions.dart';
import 'media.dart';
import 'calendar.dart';
import 'bookings.dart';

export 'authentication.dart' show HouseholdSignIn, openAuthentication;

Future<void> _openServiceCalendar(
  BuildContext context,
  TourismApi api,
  String id,
  Json published,
) async {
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
    issues.add('Tên điểm phục vụ cần ít nhất 3 ký tự.');
  }
  return issues.isEmpty ? null : issues.join('\n');
}

const _firstPlaceField = FieldSpec(
  'details.initialPlaceName',
  'Tên điểm phục vụ đầu tiên',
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
}) {
  final includesPlace =
      kind == null &&
      profile['status'] != 'APPROVED' &&
      object(profile['details'])['initialPlaceName'] != null;
  return DataForm(
    api: api,
    title: kind == null
        ? 'Chỉnh sửa hồ sơ hộ'
        : 'Chỉnh sửa ${kind.title.toLowerCase()}',
    action: fromReview ? 'Tiếp tục xác nhận' : 'Tiếp tục',
    description: 'Bước 1/2 · Nhập hoặc sửa thông tin sẽ hiển thị cho khách.',
    fields: kind == null
        ? [...householdFields, if (includesPlace) _firstPlaceField]
        : resourceFields(kind),
    initial: profile,
    validatePayload: (input) => _validateForReview(input, kind),
    save: (input) => api.request(
      'PUT',
      '$path/profile',
      body: {
        ...(kind == null
            ? _householdInput(input, includePlace: includesPlace)
            : profilePayload(kind, input, previous: profile)),
        'revisionId': profile['revisionId'],
        'version': profile['version'],
      },
    ),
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
  title: 'Thêm phương thức bán',
  action: 'Lưu phương thức',
  fields: offerFields,
  referenceMetadata: {'categoryId': category},
  initial: const {
    'participationMode': 'SHARED',
    'pricingType': 'PER_PERSON',
    'minParticipants': 1,
    'maxParticipants': 10,
    'unitPriceVnd': 0,
    'isActive': true,
  },
  validatePayload: validateOffer,
  save: (input) =>
      api.request('POST', '$path/offers', body: offerPayload(input)),
);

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
            !(profile['status'] == 'PENDING' && _canSelfPublish(data, widget.kind))) ||
        profile['revisionId'] != expected['revisionId'] ||
        profile['version'] != expected['version']) {
      throw const ApiFailure('STALE_VERSION');
    }
    final placeId = switch (widget.kind) {
      ResourceKind.room => profile['placeId'],
      ResourceKind.service => profile['defaultPlaceId'],
      _ => null,
    };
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
      setState(() => review = fetch());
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
        appBar: AppBar(title: Text(_canSelfPublish(draft, widget.kind)
            ? 'Xác nhận công khai' : 'Xác nhận gửi xét duyệt')),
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
                      child: ErrorPanel(snapshot.error!),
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
                    if (requiresPlace && !readyPlace(place)) 'Điểm phục vụ cần đang cung cấp và hiển thị công khai.',
                    if (service && offers.isEmpty && data['publishedProfile'] == null)
                      'Thêm ít nhất một phương thức bán đang bật.',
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
                      Notice(
                        service && !readyPlace(place)
                            ? 'Bước 2/2 · Dịch vụ đã lưu. Bạn có thể công khai khi điểm tổ chức đang cung cấp công khai.'
                            : object(profile['details'])['initialPlaceName'] !=
                                      null &&
                                  data['publishedProfile'] == null
                            ? 'Bước 2/2 · Hồ sơ hộ và điểm phục vụ đầu tiên cùng được gửi duyệt.'
                            : selfPublish
                            ? 'Bước 2/2 · Kiểm tra thông tin và ảnh, sau đó công khai nội dung.'
                            : 'Bước 2/2 · Kiểm tra nội dung và ảnh. Khi sẵn sàng, bấm Gửi Admin duyệt.',
                      ),
                      const SizedBox(height: 12),
                      Panel(
                        child: ContentSummary(
                          profile: profile,
                          kind: widget.kind?.root ?? 'HOUSEHOLD',
                        ),
                      ),
                      TextButton.icon(
                        onPressed: sending || pending ? null : () => edit(profile),
                        icon: const Icon(Icons.edit_outlined),
                        label: const Text('Sửa thông tin'),
                      ),
                      if (requiresPlace && place.isNotEmpty)
                        Text('Điểm phục vụ: ${titleOf(place)}'),
                      if (service && !readyPlace(place))
                        TextButton.icon(
                          icon: const Icon(Icons.location_on_outlined),
                          label: const Text('Mở điểm phục vụ'),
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
                      if (widget.kind == ResourceKind.room)
                        if (object(data['room'])['nightlyPriceVnd']
                            case final int price)
                          Text('Giá theo đêm: ${money(price)}'),
                      OutlinedButton(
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
                        child: const Text('Xem hoặc bổ sung ảnh'),
                      ),
                      if (service) ...[
                        for (final offer in offers)
                          ListTile(
                            title: Text(
                              '${offer['name']} · ${money(offer['unitPriceVnd'] as int)}',
                            ),
                            subtitle: Text(
                              '${object(offer['terms'])['scopeDescription'] ?? ''}',
                            ),
                            trailing: data['publishedProfile'] == null
                                ? IconButton(
                                    tooltip: 'Sửa giá và điều kiện',
                                    icon: const Icon(Icons.edit_outlined),
                                    onPressed: sending
                                        ? null
                                        : () => prepare(
                                            DataForm(
                                              api: widget.api,
                                              title: 'Sửa giá và điều kiện',
                                              action: 'Lưu giá và điều kiện',
                                              fields: offerFields,
                                              initial: offer,
                                              validatePayload: validateOffer,
                                              save: (configuration) =>
                                                  widget.api.request(
                                                    'PUT',
                                                    '${widget.path}/offers/${offer['id']}',
                                                    body: {
                                                      'expectedToken':
                                                          offer['token'],
                                                      'reason': 'Điều chỉnh phương thức trong bản nháp trước khi gửi',
                                                      'configuration':
                                                          offerPayload(
                                                            configuration,
                                                          ),
                                                    },
                                                  ),
                                            ),
                                          ),
                                  )
                                : null,
                          ),
                      ],
                      if (issues.isNotEmpty)
                        Notice(issues.join('\n'), error: true),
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
                                child: const Text('Để sau'),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: FilledButton(
                                  onPressed: sending || issues.isNotEmpty
                                      ? null
                                      : () => send(data),
                                  child: Text(
                                    sending ? 'Đang xử lý…' : selfPublish ? 'Công khai' : 'Gửi Admin duyệt',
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
                initial: profile,
                description: 'Bước 1/2 · Nhập thông tin hộ và địa chỉ đón khách. Điểm phục vụ đầu tiên sẽ được duyệt cùng hồ sơ.',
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
                            'Mở Điểm phục vụ để xem và chỉnh nơi đón khách. Tạo phòng, dịch vụ hoặc sản phẩm ở các mục bên dưới.',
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
                          pending ? 'Hồ sơ hộ đang chờ Admin duyệt.' : 'Hoàn thiện hồ sơ hộ để bắt đầu cung cấp dịch vụ.',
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
                        : 'Hoàn thiện hồ sơ và gửi Admin duyệt. Tài khoản vẫn dùng được các chức năng dành cho khách.',
                  ),
                if (issues.isNotEmpty)
                  Notice(
                    'Cần bổ sung trước khi gửi duyệt:\n${issues.map((issue) => '• $issue').join('\n')}',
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
                    _canSelfPublish(data, null) ? 'Hồ sơ đã duyệt trước đây. Bạn có thể tự công khai bản cập nhật này.' : 'Đã gửi xét duyệt thành công. Hồ sơ đang chờ Admin xử lý.',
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
                    if (profile['status'] == 'DRAFT' || (pending && _canSelfPublish(data, null)))
                      OutlinedButton.icon(
                        onPressed: busy || archived || issues.isNotEmpty
                            ? null
                            : () => submit(data),
                        icon: const Icon(Icons.send_outlined),
                        label: Text(_canSelfPublish(data, null) ? 'Công khai' : 'Tiếp tục'),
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
                    title: const Text('Đơn đặt và sổ tiền'),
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
                    subtitle: const Text('Khung giờ, tài nguyên và lịch chặn'),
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

  String? showPrice(Json row) {
    final root = object(row[widget.kind.root]);
    if (widget.kind == ResourceKind.room && root['nightlyPriceVnd'] is int) {
      return '${money(root['nightlyPriceVnd'] as int)} / đêm';
    }
    if (widget.kind == ResourceKind.product &&
        root['referencePriceVnd'] is int) {
      return '${money(root['referencePriceVnd'] as int)} · Giá tham khảo';
    }
    if (widget.kind == ResourceKind.service) {
      final prices =
          records(row['offers'])
              .where((offer) => offer['isActive'] == true)
              .map((offer) => offer['unitPriceVnd'])
              .whereType<int>()
              .toList()
            ..sort();
      if (prices.isNotEmpty) return 'T? ${money(prices.first)}';
    }
    return null;
  }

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

  Future<Json?> findDefaultPlace() async {
    try {
      final data = await widget.api.request(
        'GET',
        ResourceKind.place.endpoint,
        query: {'page': 1, 'pageSize': 100},
      );
      final rows = records(data['items']);
      if (rows.length != data['total']) return null;
      final ready = rows.where(readyPlace).toList();
      if (ready.length == 1) return ready.single;
      if (ready.isEmpty) {
        if (widget.kind == ResourceKind.room) return const {};
        final drafts = rows.where(usablePlaceDraft).toList();
        if (drafts.length == 1) return drafts.single;
      }
    } on ApiFailure {
      // Let the household choose a place manually if prefill is unavailable.
    }
    return null;
  }

  Future<void> create(Json data) async {
    if (preparing || widget.api.epoch != sessionEpoch) return;
    final kind = widget.kind;
    Json? place;
    if (kind.usesVenue) {
      setState(() => preparing = true);
      place = await findDefaultPlace();
      if (!mounted) return;
      setState(() => preparing = false);
      if (widget.api.epoch != sessionEpoch) return;
      if (place?.isEmpty == true) {
        final openPlaces = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
            title: const Text('Cần có điểm phục vụ trước'),
            content: const Text(
              'Hãy thêm địa điểm khách sẽ đến. Khi điểm đang cung cấp công khai, bạn có thể thêm phòng tại đó.',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Quay lại'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(context, true),
                child: const Text('Mở điểm phục vụ'),
              ),
            ],
          ),
        );
        if (openPlaces == true && mounted && widget.api.epoch == sessionEpoch) {
          await Navigator.push<void>(
            context,
            MaterialPageRoute(
              builder: (_) =>
                  ResourceList(api: widget.api, kind: ResourceKind.place),
            ),
          );
          if (mounted) setState(load);
        }
        return;
      }
    }
    final placeId = object(place?['place'])['id']?.toString();
    final householdDetails = object(data['householdDetails']);
    final service = kind == ResourceKind.service;
    var draftKey = service ? bookingKey() : null;
    Json? unresolvedServiceCreate;
    Json? savedDraft;
    final images = DraftImages();
    final extraOffers = ValueNotifier<List<Json>>([]);
    final category = ValueNotifier<Json>({});
    final result = await Navigator.push<Json>(
      context,
      MaterialPageRoute(
        builder: (_) => DataForm(
          api: widget.api,
          title: 'Thêm ${kind.title.toLowerCase()}',
          action: 'Tiếp tục',
          beforeActions: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (service)
                ValueListenableBuilder<List<Json>>(
                  valueListenable: extraOffers,
                  builder: (context, offers, _) => Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (final offer in offers)
                        ListTile(
                          title: Text(
                            '${offer['name']} · ${money(offer['unitPriceVnd'] as int)}',
                          ),
                          trailing: IconButton(
                            tooltip: 'Bỏ cách đặt này',
                            onPressed: () => extraOffers.value = offers
                                .where((item) => item != offer)
                                .toList(),
                            icon: const Icon(Icons.close),
                          ),
                        ),
                      if (offers.length < 31)
                        OutlinedButton.icon(
                          icon: const Icon(Icons.add),
                          label: const Text('Thêm cách đặt khác'),
                          onPressed: () async {
                            final added = await Navigator.push<Json>(
                              context,
                              MaterialPageRoute(
                                builder: (_) => DataForm(
                                  api: widget.api,
                                  title: 'Thêm cách đặt',
                                  action: 'Dùng cách đặt này',
                                  fields: offerFields,
                                  referenceMetadata: {
                                    'categoryId': category.value,
                                  },
                                  initial: const {
                                    'participationMode': 'SHARED',
                                    'pricingType': 'PER_PERSON',
                                    'minParticipants': 1,
                                    'maxParticipants': 10,
                                    'unitPriceVnd': 0,
                                    'isActive': true,
                                  },
                                  validatePayload: validateOffer,
                                  save: (input) async => offerPayload(input),
                                ),
                              ),
                            );
                            if (added != null && context.mounted) {
                              extraOffers.value = [...offers, added];
                            }
                          },
                        ),
                    ],
                  ),
                ),
              DraftImagesField(images),
            ],
          ),
          onReferenceChanged: (key, row) {
            if (key == 'categoryId') category.value = row;
          },
          fields: [
            ...resourceFields(kind, create: true),
            if (service) ...initialServicePricingFields,
          ],
          initial: {
            ...profileDefaults(
              kind,
              householdDetails: householdDetails,
              placeId: placeId,
            ),
            if (service)
              'quickOffer': const {
                'pricingType': 'PER_PERSON',
                'minParticipants': 1,
                'maxParticipants': 10,
              },
          },
          initialReferenceTitles: {
            if (placeId != null)
              (kind == ResourceKind.room ? 'placeId' : 'defaultPlaceId'):
                  titleOf(place!),
          },
          description: switch (kind) {
            ResourceKind.place when householdDetails['address'] != null => 'Bước 1/2 · Địa chỉ và liên hệ được điền từ hồ sơ hộ. Sửa lại nếu khách sẽ đến địa chỉ khác.',
            ResourceKind.place =>
              'Bước 1/2 · Nhập địa chỉ và cách khách tìm đến điểm phục vụ.',
            ResourceKind.room => 'Bước 1/2 · Thêm một phòng cụ thể. Giá tính cho một phòng mỗi đêm.',
            ResourceKind.service => 'Bước 1/2 · Giới thiệu hoạt động và nhập mức giá. Có thể chuẩn bị dịch vụ khi điểm tổ chức chưa công khai.',
            ResourceKind.product =>
              'Bước 1/2 · Mô tả sản phẩm, giá tham khảo và thêm ảnh thực tế.',
          },
          validatePayload: (input) {
            final profileError = _validateForReview(input, kind);
            if (profileError != null || !service) return profileError;
            if (category.value['code'] != 'CUISINE' &&
                extraOffers.value.any((offer) => offer['mealMode'] != null)) {
              return 'Bỏ cách đặt món đã thêm hoặc chọn lại danh mục ẩm thực.';
            }
            final offer = initialServiceOffer(input);
            return offer == null ? null : validateOffer(offer);
          },
          confirm: (context, _, _) async {
            if (unresolvedServiceCreate == null) return true;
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
              final id = object(previous[kind.root])['id'];
              await images.upload(widget.api, '${kind.endpoint}/$id');
              return previous;
            }
            final offer = initialServiceOffer(input);
            final submitted = !service
                ? profilePayload(kind, input)
                : unresolvedServiceCreate ??
                      {
                        ...({...input}..remove('quickOffer')),
                        'initialOffer': ?offer,
                        if (extraOffers.value.isNotEmpty)
                          'extraOffers': extraOffers.value,
                        'idempotencyKey': draftKey,
                      };
            try {
              savedDraft = await widget.api.request(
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
            final id = object(savedDraft?[kind.root])['id'];
            await images.upload(widget.api, '${kind.endpoint}/$id');
            return savedDraft!;
          },
        ),
      ),
    );
    images.dispose();
    extraOffers.dispose();
    category.dispose();
    if (result != null && mounted) {
      setState(() => page = 1);
      final id = object(result[widget.kind.root])['id'];
      await _reviewSubmission(
        context,
        widget.api,
        '${widget.kind.endpoint}/$id',
        result,
        kind: widget.kind,
      );
      if (!mounted) return;
      await open(result);
    } else if (mounted && unresolvedServiceCreate != null) {
      setState(load);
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
                                ? 'Đang kiểm tra điểm phục vụ…'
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
  });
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
        issues.add('Chọn điểm phục vụ đã công khai.');
      } else if (!readyPlace(object(data['submissionPlace']))) {
        issues.add(
          'Điểm phục vụ đang chọn cần đang cung cấp và bật hiển thị.',
        );
      }
    }
    if (widget.kind == ResourceKind.service) {
      final offers = records(data['offers'])
          .where((offer) => offer['isActive'] == true)
          .toList();
      if (offers.isEmpty && data['publishedProfile'] == null) {
        issues.add(
          'Thêm ít nhất một phương thức bán đang bật, có giá và phạm vi phục vụ.',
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
        ),
      ),
    );
    if (saved != null && mounted && widget.api.epoch == sessionEpoch) {
      await submit(saved);
    }
  }

  Future<void> submit(Json data) async {
    if (busy || widget.api.epoch != sessionEpoch) return;
    await _reviewSubmission(context, widget.api, path, data, kind: widget.kind);
    if (mounted) setState(load);
  }

  Future<void> price(Json data) async {
    final room = object(data['room']);
    await form(
      DataForm(
        api: widget.api,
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
    final reason = await askReason(context, 'Lý do chỉnh sửa phương thức bán');
    if (reason == null || !mounted) return;
    await form(
      DataForm(
        api: widget.api,
        title: 'Sửa phương thức bán',
        action: 'Lưu phương thức',
        fields: offerFields,
        referenceMetadata: {'categoryId': category},
        initial: row,
        validatePayload: validateOffer,
        description: 'Bạn tự cập nhật phương thức bán. Khi cách tính giá hoặc cách tham gia đã gắn lịch, hãy tạo phương thức thay thế để bảo toàn lịch hiện tại.',
        save: (input) => widget.api.request(
          'PUT',
          '$path/offers/${row['id']}',
          body: {
            'configuration': offerPayload(input),
            'expectedToken': row['token'],
            'reason': reason,
          },
        ),
      ),
    );
  }

  Future<void> editMenu(Json row) async {
    await form(
      DataForm(
        api: widget.api,
        title: 'Quản lý thực đơn',
        action: 'Lưu thực đơn',
        description: 'Thêm, sửa hoặc bỏ món. Thực đơn mới áp dụng cho lượt đặt tiếp theo; khách đã đặt giữ thông tin đã chốt.',
        initial: row,
        fields: const [
          FieldSpec('addons', 'Thực đơn', kind: InputKind.addons, maxItems: 32),
        ],
        validatePayload: (input) => records(input['addons']).isEmpty
            ? 'Thêm ít nhất một món vào thực đơn hoặc tạm ngừng mở bán.'
            : null,
        save: (input) => widget.api.request(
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
              'addons': input['addons'],
            },
          },
        ),
      ),
    );
  }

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
        title: 'Giá và tình trạng bán',
        action: 'Cập nhật giá',
        initial: {
          ...row,
          'addonPrices': {for (final a in addons) a['key']: a},
        },
        description: 'Chỉ cập nhật giá hoặc bật/tắt phương thức và phụ phí đã có. Lịch sử đã gửi, phương án và booking cũ không đổi.',
        fields: [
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
              'Giá phụ phí ${a['name']}',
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
        title: Text(widget.kind.title),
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
                final canManageOffers = editable && (mutable || root['publishedRevisionId'] != null);
                final issues = submissionIssues(data);
                return RefreshIndicator(
                  onRefresh: () async {
                    setState(load);
                    await future;
                  },
                  child: ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      Wrap(
                        spacing: 6,
                        children: [
                          StatusBadge(profile['status']),
                          StatusBadge(root['supplyStatus']),
                          StatusBadge(root['visibility']),
                        ],
                      ),
                      if (error != null) ErrorPanel(error!),
                      if (busy) const LinearProgressIndicator(),
                      const SizedBox(height: 12),
                      ContentSummary(profile: profile, kind: widget.kind.root),
                      if (!archived &&
                          published.isNotEmpty &&
                          root['visibility'] == 'VISIBLE' &&
                          root['supplyStatus'] == 'AVAILABLE')
                        TextButton.icon(
                          icon: const Icon(Icons.visibility_outlined),
                          label: const Text('Xem trang đang công khai'),
                          onPressed: () {
                            final kind = widget.kind;
                            final page = switch (kind) {
                              ResourceKind.product => PublicHouseholdPage(
                                api: widget.api,
                                id: '${root['householdId']}',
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
                      if (widget.kind == ResourceKind.service &&
                          editable &&
                          published.isNotEmpty)
                        FilledButton.icon(
                          onPressed: busy
                              ? null
                              : () => _openServiceCalendar(
                                  context,
                                  widget.api,
                                  widget.id,
                                  published,
                                ),
                          icon: const Icon(Icons.calendar_month_outlined),
                          label: const Text('Lịch của dịch vụ này'),
                        ),
                      if (!archived &&
                          published.isNotEmpty &&
                          widget.kind.usesVenue)
                        InformationConfirmation(
                          api: widget.api,
                          type: widget.kind == ResourceKind.room
                              ? 'ROOM'
                              : 'SERVICE',
                          id: '${root['id']}',
                        ),
                      ...[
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
                                        path: path,
                                        profile: profile,
                                        editable: mutable,
                                        prepareDraft:
                                            mutable &&
                                                profile['status'] != 'DRAFT'
                                            ? () => _prepareImageDraft(
                                                widget.api,
                                                path,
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
                        if (root['archivedAt'] != null)
                          const Notice(
                            'Hồ sơ đã lưu trữ và không hiển thị công khai.',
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
                          'Cần bổ sung trước khi gửi duyệt:\n${issues.map((issue) => '• $issue').join('\n')}',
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
                                  child: const Text('Mở điểm phục vụ'),
                                ),
                              if (widget.kind == ResourceKind.service)
                                TextButton(
                                  onPressed: busy || !mutable
                                      ? null
                                      : () => offer(data),
                                  child: const Text('Thêm phương thức bán'),
                                ),
                            ],
                          ),
                        ),
                      if (profile['status'] == 'PENDING')
                        Notice(
                          selfPublish ? 'Bạn có thể công khai nội dung này.' : 'Đã gửi xét duyệt thành công. Hồ sơ đang chờ Admin xử lý.',
                        ),
                      const SizedBox(height: 18),
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          FilledButton.icon(
                            onPressed: busy || !mutable
                                ? null
                                : () => edit(data),
                            icon: const Icon(Icons.edit_outlined),
                            label: const Text('Sửa nội dung'),
                          ),
                          if (profile['status'] == 'DRAFT' || (profile['status'] == 'PENDING' && selfPublish))
                            OutlinedButton.icon(
                              onPressed:
                                  busy ||
                                      !editable ||
                                      (issues.isNotEmpty &&
                                          widget.kind != ResourceKind.service)
                                  ? null
                                  : () => submit(data),
                              icon: const Icon(Icons.send_outlined),
                              label: Text(selfPublish ? 'Công khai' : 'Tiếp tục'),
                            ),
                          if (widget.kind == ResourceKind.room)
                            OutlinedButton(
                              onPressed: busy || !editable
                                  ? null
                                  : () => price(data),
                              child: const Text('Đổi giá theo đêm'),
                            ),
                          OutlinedButton(
                            onPressed: busy || archived
                                ? null
                                : () => status(data, approved),
                            child: const Text('Tình trạng cung cấp'),
                          ),
                          TextButton(
                            onPressed: () => Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => RevisionHistory(
                                  api: widget.api,
                                  path: '$path/revisions',
                                  kind: widget.kind.root,
                                ),
                              ),
                            ),
                            child: const Text('Lịch sử phiên bản'),
                          ),
                        ],
                      ),
                      if (profile['status'] == 'PENDING' && !selfPublish)
                        const Notice(
                          'Bản này đang chờ Admin duyệt. Nội dung đã gửi không sửa trực tiếp; giá hiện hành vẫn cập nhật được khi hộ đủ điều kiện.',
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
                        const Divider(height: 36),
                        Row(
                          children: [
                            const Expanded(
                              child: Text(
                                'Phương thức bán',
                                style: TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                            IconButton(
                              tooltip: 'Thêm phương thức bán',
                              onPressed: busy || !canManageOffers
                                  ? null
                                  : () => offer(data),
                              icon: const Icon(Icons.add),
                            ),
                          ],
                        ),
                        if (records(data['offers']).isEmpty)
                          const EmptyPanel(
                            'Tạo ít nhất một phương thức bán đang bật trước khi công khai dịch vụ.',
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
                                      if (row['mealMode'] == 'MENU')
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
                                        child: const Text('Sửa cấu trúc'),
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
            StatusBadge(offer['pricingType']),
            if (offer.containsKey('isActive'))
              Chip(
                label: Text(
                  offer['isActive'] == true ? 'Đang mở bán' : 'Đã tắt',
                ),
              ),
          ],
        ),
        Text(
          '${money(offer['unitPriceVnd'] as int)} / ${offer['unitLabel']}',
          style: const TextStyle(
            fontSize: 19,
            color: green,
            fontWeight: FontWeight.w700,
          ),
        ),
        Text(
          '${offer['minParticipants']}–${offer['maxParticipants']} người / hạng mục',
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
              '${addon['name']}: ${money(addon['unitPriceVnd'] as int)}, tối đa ${addon['maxQuantity']}${addon['isActive'] == false ? ' · Đã tắt' : ''}',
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
