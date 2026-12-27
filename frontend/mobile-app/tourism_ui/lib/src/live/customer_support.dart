import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'address_input.dart' show googleMapsLink;

/// Device-local public references only. Never store tokens, contacts or prices.
class SavedCatalog extends ChangeNotifier {
  SavedCatalog({Future<SharedPreferences> Function()? preferences})
    : _preferences = preferences ?? SharedPreferences.getInstance;
  final Future<SharedPreferences> Function() _preferences;
  final List<Map<String, String>> _items = [];
  Future<void>? _loading;
  Future<void> _writes = Future<void>.value();
  bool _disposed = false;
  List<Map<String, String>> get items =>
      List.unmodifiable(_items.map(Map<String, String>.unmodifiable));
  bool contains(String type, String id) =>
      _items.any((r) => r['type'] == type && r['id'] == id);
  Future<void> load() => _loading ??= _read();
  Future<void> _read() async {
    try {
      final raw = (await _preferences()).getString('ctp_public_saved_v1');
      final values = raw == null ? [] : jsonDecode(raw);
      if (values is List) {
        for (final row in values.take(100)) {
          if (row is Map &&
              validPublicReference(row['type'], row['id']) &&
              !contains(row['type'], row['id'])) {
            _items.add({'type': row['type'], 'id': row['id']});
          }
        }
      }
    } catch (_) {
      _loading = null;
      rethrow;
    }
    if (!_disposed) notifyListeners();
  }

  Future<void> toggle(String type, String id) {
    final next = _writes.catchError((Object _) {}).then((_) async {
      if (!validPublicReference(type, id)) {
        throw ArgumentError('Invalid public reference');
      }
      await load();
      final nextItems = _items.map((e) => Map<String, String>.from(e)).toList();
      if (contains(type, id)) {
        nextItems.removeWhere((e) => e['type'] == type && e['id'] == id);
      } else {
        if (nextItems.length >= 100) {
          throw StateError('Chỉ lưu tối đa 100 mục trên thiết bị.');
        }
        nextItems.add({'type': type, 'id': id});
      }
      final written = await (await _preferences()).setString(
        'ctp_public_saved_v1',
        jsonEncode(nextItems),
      );
      if (!written) throw StateError('Chưa lưu được trên thiết bị.');
      _items
        ..clear()
        ..addAll(nextItems);
      if (!_disposed) notifyListeners();
    });
    _writes = next;
    return next;
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

const publicSegments = {
  'households': 'ho',
  'rooms': 'phong',
  'services': 'dich-vu',
  'places': 'diem',
  'products': 'dac-san',
  'articles': 'cau-chuyen',
};
bool validPublicReference(dynamic type, dynamic id) =>
    publicSegments.containsKey(type) &&
    id is String &&
    RegExp(r'^[1-9][0-9]{0,19}$').hasMatch(id) &&
    BigInt.parse(id) <= BigInt.parse('18446744073709551615');
String publicPath(String type, String id) {
  if (!validPublicReference(type, id)) {
    throw ArgumentError('Invalid public reference');
  }
  return '/kham-pha/${publicSegments[type]}/$id';
}

Map<String, String>? parsePublicPath(String path) {
  final uri = Uri.tryParse(path);
  if (uri == null ||
      uri.hasScheme ||
      uri.hasAuthority ||
      uri.hasQuery ||
      uri.hasFragment) {
    return null;
  }
  final parts = uri.pathSegments;
  if (parts.length != 3 || parts[0] != 'kham-pha') return null;
  for (final entry in publicSegments.entries) {
    if (entry.value == parts[1] && validPublicReference(entry.key, parts[2])) {
      return {'type': entry.key, 'id': parts[2]};
    }
  }
  return null;
}

Uri? publicShareUri(
  String type,
  String id, {
  String configured = const String.fromEnvironment('PUBLIC_APP_URL'),
  Uri? browserBase,
}) {
  final base = configured.isNotEmpty ? Uri.tryParse(configured) : browserBase;
  if (base == null ||
      !['https', 'http'].contains(base.scheme) ||
      base.host.isEmpty ||
      base.userInfo.isNotEmpty ||
      base.hasQuery) {
    return null;
  }
  final host = base.host.toLowerCase().replaceFirst(RegExp(r'\.$'), '');
  // Links must be usable outside the local development network.
  if (base.scheme != 'https' ||
      !host.contains('.') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost') ||
      RegExp(r'^\d+(\.\d+){3}$').hasMatch(host) ||
      host.contains(':')) {
    return null;
  }
  return base.replace(fragment: publicPath(type, id), query: null);
}

Uri? phoneUri(String? value) {
  if (value == null ||
      !RegExp(r'^\+?[0-9 ()-]{8,32}$').hasMatch(value.trim())) {
    return null;
  }
  final digits = value.replaceAll(RegExp(r'[^0-9]'), '');
  if (digits.isEmpty || RegExp(r'^0+$').hasMatch(digits)) return null;
  return Uri(scheme: 'tel', path: value.replaceAll(RegExp(r'[ ()-]'), ''));
}

Uri? zaloUri(String? value) {
  if (value == null) return null;
  final telephone = phoneUri(value);
  if (telephone != null) {
    var digits = telephone.path.replaceFirst(RegExp(r'^\+'), '');
    if (digits.startsWith('0')) digits = '84${digits.substring(1)}';
    return Uri.https('zalo.me', '/$digits');
  }
  final uri = Uri.tryParse(value);
  return uri != null &&
          uri.scheme == 'https' &&
          uri.host == 'zalo.me' &&
          uri.userInfo.isEmpty &&
          !uri.hasQuery &&
          !uri.hasFragment
      ? uri
      : null;
}

Uri? directionsUri(Map<String, dynamic> details) {
  final mapLink = googleMapsLink(details['mapUrl']?.toString() ?? '');
  if (mapLink != null) return mapLink;
  final coords = details['coordinates'];
  if (coords is! Map ||
      coords['latitude'] is! num ||
      coords['longitude'] is! num) {
    return null;
  }
  final lat = (coords['latitude'] as num).toDouble(),
      lon = (coords['longitude'] as num).toDouble();
  if (!lat.isFinite || !lon.isFinite || lat.abs() > 90 || lon.abs() > 180) {
    return null;
  }
  return Uri.https('www.google.com', '/maps/dir/', {
    'api': '1',
    'destination': '$lat,$lon',
  });
}
