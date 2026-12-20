import 'api.dart';
import 'common.dart';

enum ResourceKind {
  place('places', 'place', 'Điểm phục vụ'),
  room('rooms', 'room', 'Phòng lưu trú'),
  service('services', 'service', 'Dịch vụ / trải nghiệm'),
  product('products', 'product', 'Sản phẩm địa phương');

  const ResourceKind(this.path, this.root, this.title);
  final String path, root, title;
  String get endpoint => '/households/me/$path';
  bool get usesVenue => this == room || this == service;
}

const profileFields = [
  FieldSpec('title', 'Tên giới thiệu', required: true, maxLength: 200),
  FieldSpec(
    'body',
    'Mô tả',
    kind: InputKind.paragraph,
    maxLength: 20000,
    hint: 'Khi gửi duyệt: tên ít nhất 3 ký tự, mô tả ít nhất 20 ký tự.',
  ),
];

List<String> profileSubmissionIssues(
  Json profile, {
  bool location = false,
  bool contact = false,
}) {
  final details = object(profile['details']);
  final requirements = [
    ('Tên giới thiệu', profile['title'], 3),
    ('Mô tả', profile['body'], 20),
    if (location) ('Địa chỉ', details['address'], 5),
    if (location) ('Địa phương', details['locality'], 2),
    if (contact) ('Số liên hệ', details['contactPhone'], 8),
  ];
  return [
    for (final (label, value, minimum) in requirements)
      if ((value?.toString().trim().length ?? 0) < minimum)
        '$label cần ít nhất $minimum ký tự (hiện có ${value?.toString().trim().length ?? 0}).',
  ];
}

List<String> placeSubmissionIssues(Json profile) =>
    profileSubmissionIssues(profile, location: true);

const householdFields = [
  ...profileFields,
  FieldSpec(
    'details.aliases',
    'Tên gọi khác (mỗi dòng một tên)',
    kind: InputKind.lines,
    advanced: true,
    maxItems: 12,
    itemLength: 200,
    maxLength: 2412,
  ),
  FieldSpec(
    'details.locality',
    'Tỉnh/thành và xã/phường',
    kind: InputKind.administrativeArea,
    maxLength: 200,
  ),
  FieldSpec('details.address', 'Địa chỉ cụ thể', maxLength: 500),
  FieldSpec(
    'details.mapUrl',
    'Vị trí trên bản đồ',
    kind: InputKind.mapsLink,
    advanced: true,
    maxLength: 2048,
  ),
  FieldSpec(
    'details.businessPlan',
    'Dịch vụ hoặc sản phẩm dự định cung cấp',
    kind: InputKind.paragraph,
    maxLength: 4000,
    hint: 'Ví dụ bữa cơm nhà vườn, tham quan vườn nhãn, bán mật ong.',
  ),
  FieldSpec(
    'details.contactPhone',
    'Số liên hệ',
    kind: InputKind.phone,
    maxLength: 32,
  ),
  FieldSpec(
    'details.zaloContact',
    'Liên hệ Zalo',
    maxLength: 200,
    advanced: true,
  ),
  FieldSpec(
    'details.introductionSections',
    'Các phần giới thiệu',
    kind: InputKind.sections,
    advanced: true,
    maxItems: 20,
  ),
];
List<FieldSpec> resourceFields(ResourceKind kind, {bool create = false}) => [
  ...profileFields,
  if (kind == ResourceKind.product) ...const [
    FieldSpec(
      'details.categoryId',
      'Danh mục sản phẩm',
      kind: InputKind.reference,
      source: ReferenceSource(
        '/public/categories',
        public: true,
        query: {'kind': 'PRODUCT'},
      ),
    ),
    FieldSpec(
      'details.referencePriceVnd',
      'Giá tham khảo (đồng)',
      kind: InputKind.integer,
      min: 0,
      max: 999999999999999,
    ),
    FieldSpec(
      'details.priceUnit',
      'Đơn vị tính',
      maxLength: 60,
      hint: 'Ví dụ chai, kg, hộp',
    ),
  ],
  if (kind == ResourceKind.place) ...const [
    FieldSpec(
      'details.locality',
      'Tỉnh/thành và xã/phường',
      kind: InputKind.administrativeArea,
      maxLength: 200,
    ),
    FieldSpec(
      'details.address',
      'Địa chỉ cụ thể',
      maxLength: 500,
      hint: 'Khi gửi duyệt: địa chỉ cụ thể, ít nhất 5 ký tự.',
    ),
    FieldSpec(
      'details.contactPhone',
      'Số liên hệ',
      kind: InputKind.phone,
      maxLength: 32,
    ),
    FieldSpec(
      'details.directions',
      'Chỉ dẫn đường đi',
      kind: InputKind.paragraph,
      advanced: true,
      maxLength: 4000,
    ),
    FieldSpec(
      'details.mapUrl',
      'Vị trí trên bản đồ',
      kind: InputKind.mapsLink,
      maxLength: 2048,
    ),
  ],
  if (kind == ResourceKind.room) ...[
    const FieldSpec(
      'placeId',
      'Điểm lưu trú',
      kind: InputKind.reference,
      source: ReferenceSource(
        '/households/me/places',
        root: 'place',
        readyPlaceOnly: true,
      ),
      hint: 'Khi gửi duyệt, điểm phải được duyệt và đang cung cấp.',
    ),
    const FieldSpec(
      'maxGuests',
      'Số khách tối đa mỗi phòng',
      kind: InputKind.integer,
      required: true,
      min: 1,
      max: 1000,
    ),
    if (create)
      const FieldSpec(
        'nightlyPriceVnd',
        'Giá một phòng / một đêm (VND)',
        kind: InputKind.integer,
        required: true,
        hint: 'Nhập 0 nếu phòng miễn phí.',
      ),
    const FieldSpec(
      'checkInTime',
      'Giờ nhận phòng',
      kind: InputKind.time,
      required: true,
      hint: 'Giờ Việt Nam, định dạng HH:mm.',
    ),
    const FieldSpec(
      'checkOutTime',
      'Giờ trả phòng',
      kind: InputKind.time,
      required: true,
    ),
    const FieldSpec(
      'details.amenities',
      'Tiện nghi',
      kind: InputKind.lines,
      advanced: true,
      maxItems: 50,
      hint: 'Mỗi tiện nghi một dòng.',
    ),
    const FieldSpec(
      'details.houseRules',
      'Nội quy',
      kind: InputKind.lines,
      advanced: true,
    ),
    const FieldSpec(
      'terms.includedItems',
      'Đã bao gồm trong giá',
      kind: InputKind.lines,
      advanced: true,
    ),
    const FieldSpec(
      'terms.excludedItems',
      'Chưa bao gồm',
      kind: InputKind.lines,
      advanced: true,
    ),
  ],
  if (kind == ResourceKind.service) ...const [
    FieldSpec(
      'categoryId',
      'Danh mục dịch vụ',
      kind: InputKind.reference,
      required: true,
      source: ReferenceSource(
        '/public/categories',
        query: {'kind': 'SERVICE'},
        public: true,
      ),
    ),
    FieldSpec(
      'defaultPlaceId',
      'Điểm tổ chức',
      kind: InputKind.reference,
      source: ReferenceSource(
        '/households/me/places',
        root: 'place',
        acceptPlaceDraft: true,
      ),
      hint: 'Có thể bổ sung sau. Khi gửi dịch vụ, điểm phải được duyệt và đang cung cấp.',
    ),
    FieldSpec(
      'defaultDurationMinutes',
      'Thời lượng dự kiến (phút)',
      kind: InputKind.integer,
      required: true,
      min: 1,
      max: 10080,
    ),
    FieldSpec(
      'details.participationConditions',
      'Điều kiện tham gia',
      kind: InputKind.lines,
      advanced: true,
      maxItems: 20,
      itemLength: 1000,
    ),
    FieldSpec(
      'details.preparationNotes',
      'Khách cần chuẩn bị',
      kind: InputKind.lines,
      advanced: true,
      maxItems: 20,
      itemLength: 1000,
    ),
  ],
];

const _basicPricingTypes = {
  'PER_PERSON',
  'PER_GROUP',
  'TOUR_GROUP',
  'OTHER',
  'MENU',
  'HOST_CHOICE',
};
const initialServicePricingFields = [
  FieldSpec(
    'quickOffer.pricingType',
    'Cách tính giá',
    kind: InputKind.choice,
    required: true,
    mealChoices: true,
    choices: {
      'PER_PERSON': 'Khách ghép · tính theo người',
      'PER_GROUP': 'Thuê riêng · tính cho cả nhóm',
      'TOUR_GROUP': 'Đoàn khách · giá trọn gói cho đoàn',
      'OTHER': 'Khác · tự nhập tên và giá',
      'MENU': 'Đặt món · khách chọn theo thực đơn',
      'HOST_CHOICE': 'Đặt món · hộ lên món cho cả nhóm',
    },
  ),
  FieldSpec(
    'quickOffer.customName',
    'Tên cách đặt',
    required: true,
    maxLength: 150,
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: 'OTHER',
  ),
  FieldSpec(
    'quickOffer.customBasis',
    'Tính tiền theo',
    kind: InputKind.choice,
    required: true,
    choices: {
      'PER_PERSON': 'Mỗi khách',
      'PER_GROUP': 'Mỗi nhóm',
      'FIXED_PACKAGE': 'Trọn gói',
    },
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: 'OTHER',
  ),
  FieldSpec(
    'quickOffer.unitPriceVnd',
    'Mức giá (VND)',
    kind: InputKind.integer,
    required: true,
    hint: 'Với thực đơn tính tiền theo từng món, nhập 0 nếu không thu thêm theo người.',
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: _basicPricingTypes,
  ),
  FieldSpec(
    'quickOffer.minParticipants',
    'Số khách ít nhất mỗi lượt đặt',
    kind: InputKind.integer,
    required: true,
    min: 1,
    max: 100000,
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: _basicPricingTypes,
  ),
  FieldSpec(
    'quickOffer.maxParticipants',
    'Số khách nhiều nhất mỗi lượt đặt',
    kind: InputKind.integer,
    required: true,
    min: 1,
    max: 100000,
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: _basicPricingTypes,
  ),
  FieldSpec(
    'quickOffer.scopeDescription',
    'Mức giá bao gồm những gì?',
    kind: InputKind.paragraph,
    required: true,
    minLength: 10,
    maxLength: 2000,
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: _basicPricingTypes,
  ),
  FieldSpec(
    'quickOffer.addons',
    'Thực đơn',
    kind: InputKind.addons,
    maxItems: 32,
    showWhenKey: 'quickOffer.pricingType',
    showWhenValue: 'MENU',
  ),
];

Json? initialServiceOffer(Json input) {
  final quick = object(input['quickOffer']), pricing = quick['pricingType'];
  if (!_basicPricingTypes.contains(pricing)) return null;
  final group = pricing == 'PER_GROUP' || pricing == 'TOUR_GROUP';
  final meal = pricing == 'MENU' || pricing == 'HOST_CHOICE';
  return {
    'name': switch (pricing) {
      'MENU' => 'Tự chọn món theo thực đơn',
      'HOST_CHOICE' => 'Hộ lên món cho cả nhóm',
      'PER_GROUP' => 'Thuê riêng theo nhóm',
      'TOUR_GROUP' => 'Đoàn khách trọn gói',
      'OTHER' => quick['customName'],
      _ => 'Khách ghép theo người',
    },
    'participationMode': group ? 'EXCLUSIVE' : 'SHARED',
    'pricingType': meal
        ? 'PER_PERSON'
        : pricing == 'TOUR_GROUP'
        ? 'FIXED_PACKAGE'
        : pricing == 'OTHER'
        ? quick['customBasis']
        : pricing,
    'unitPriceVnd': quick['unitPriceVnd'],
    'minParticipants': quick['minParticipants'],
    'maxParticipants': quick['maxParticipants'],
    'terms': {'scopeDescription': quick['scopeDescription']},
    if (meal) 'mealMode': pricing,
    if (pricing == 'MENU') 'addons': records(quick['addons']),
    'isActive': true,
  };
}

Json profileDefaults(
  ResourceKind kind, {
  Json householdDetails = const {},
  String? placeId,
}) => {
  if (kind == ResourceKind.place)
    'details': {
      for (final key in ['address', 'locality', 'contactPhone'])
        if (householdDetails[key] != null) key: householdDetails[key],
    },
  if (kind == ResourceKind.room) ...{
    'placeId': ?placeId,
    'maxGuests': 2,
    'checkInTime': '14:00',
    'checkOutTime': '12:00',
  },
  if (kind == ResourceKind.service) ...{
    'defaultPlaceId': ?placeId,
    'defaultDurationMinutes': 120,
  },
};
Json profilePayload(
  ResourceKind kind,
  Json input, {
  Json previous = const {},
}) => kind == ResourceKind.place && at(previous, 'details.coordinates') != null
    ? {
        ...input,
        'details': {
          ...object(input['details']),
          'coordinates': at(previous, 'details.coordinates'),
        },
      }
    : input;

const offerFields = [
  FieldSpec('name', 'Tên phương thức bán', required: true, maxLength: 150),
  FieldSpec(
    'mealMode',
    'Cách đặt món',
    kind: InputKind.choice,
    mealChoices: true,
    choices: {
      'NONE': 'Dịch vụ thông thường',
      'MENU': 'Khách chọn món theo thực đơn',
      'HOST_CHOICE': 'Hộ lên món cho cả nhóm',
    },
  ),
  FieldSpec(
    'participationMode',
    'Cách tham gia',
    kind: InputKind.choice,
    required: true,
    choices: {'SHARED': 'Bán ghép', 'EXCLUSIVE': 'Thuê riêng'},
  ),
  FieldSpec(
    'pricingType',
    'Cách tính tiền',
    kind: InputKind.choice,
    required: true,
    choices: {
      'PER_PERSON': 'Theo người',
      'PER_GROUP': 'Theo nhóm',
      'PER_TRIP': 'Theo chuyến',
      'FIXED_PACKAGE': 'Gói cố định',
      'PER_HOUR': 'Theo giờ',
      'PER_UNIT': 'Theo đơn vị',
    },
  ),
  FieldSpec(
    'unitPriceVnd',
    'Đơn giá VND',
    kind: InputKind.integer,
    required: true,
  ),
  FieldSpec(
    'minParticipants',
    'Số người tối thiểu',
    kind: InputKind.integer,
    required: true,
    min: 1,
    max: 100000,
  ),
  FieldSpec(
    'maxParticipants',
    'Số người tối đa',
    kind: InputKind.integer,
    required: true,
    min: 1,
    max: 100000,
  ),
  FieldSpec(
    'unitLabel',
    'Đơn vị tính, ví dụ xe',
    required: true,
    maxLength: 60,
    showWhenKey: 'pricingType',
    showWhenValue: 'PER_UNIT',
  ),
  FieldSpec(
    'maxUnits',
    'Số đơn vị tối đa',
    kind: InputKind.integer,
    required: true,
    min: 1,
    max: 100000,
    showWhenKey: 'pricingType',
    showWhenValue: 'PER_UNIT',
  ),
  FieldSpec(
    'participantsPerUnit',
    'Số người tối đa mỗi đơn vị',
    kind: InputKind.integer,
    required: true,
    min: 1,
    max: 100000,
    showWhenKey: 'pricingType',
    showWhenValue: 'PER_UNIT',
  ),
  FieldSpec(
    'terms.scopeDescription',
    'Phạm vi phục vụ',
    kind: InputKind.paragraph,
    maxLength: 2000,
    hint: 'Nêu rõ giá bao gồm những gì. Cần ít nhất 10 ký tự trước khi gửi dịch vụ để duyệt.',
  ),
  FieldSpec('terms.includedItems', 'Bao gồm', kind: InputKind.lines),
  FieldSpec('terms.excludedItems', 'Không bao gồm', kind: InputKind.lines),
  FieldSpec(
    'addons',
    'Thực đơn hoặc dịch vụ thêm',
    kind: InputKind.addons,
    hint: 'Thêm tên món, giá và số phần khách có thể đặt.',
    maxItems: 32,
  ),
  FieldSpec('isActive', 'Đang mở bán', kind: InputKind.toggle),
];
Json offerPayload(Json input) =>
    {...input}
      ..removeWhere((key, value) => key == 'mealMode' && value == 'NONE');

String? validateOffer(Json input) {
  final addons = records(input['addons']);
  if (input['mealMode'] == 'MENU' && addons.isEmpty) {
    return 'Thêm ít nhất một món vào thực đơn.';
  }
  if (input['mealMode'] == 'HOST_CHOICE' && addons.isNotEmpty) {
    return 'Với bữa do hộ lên món, ghi ví dụ món trong phạm vi phục vụ.';
  }
  if ((input['maxParticipants'] as int) < (input['minParticipants'] as int)) {
    return 'Số người tối đa phải lớn hơn hoặc bằng tối thiểu.';
  }
  if (input['pricingType'] == 'PER_UNIT' &&
      (input['maxParticipants'] as int) >
          (input['maxUnits'] as int) * (input['participantsPerUnit'] as int)) {
    return 'Số người tối đa vượt khả năng phục vụ của số đơn vị đã cấu hình.';
  }
  return null;
}
