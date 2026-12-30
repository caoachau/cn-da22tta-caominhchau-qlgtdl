import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';

Future<String?> locateProvince(bool request) async {
  final permission = await Geolocator.checkPermission();
  if (!request &&
      permission != LocationPermission.always &&
      permission != LocationPermission.whileInUse)
    return null;
  if (permission == LocationPermission.deniedForever) return null;
  if (permission == LocationPermission.denied && !kIsWeb) {
    final result = await Geolocator.requestPermission();
    if (result != LocationPermission.whileInUse &&
        result != LocationPermission.always)
      return null;
  }
  final position = await Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(
      accuracy: LocationAccuracy.low,
      timeLimit: Duration(seconds: 12),
    ),
  );
  return provinceAt(position.latitude, position.longitude);
}

// Delta-encoded rings in 1e-5 degrees. A polygon's subsequent rings are holes.
Future<String?> provinceAt(double lat, double lng) async {
  final provinces =
      jsonDecode(await rootBundle.loadString('assets/provinces.json')) as List;
  final x = lng * 100000, y = lat * 100000;
  bool inside(List points) {
    var odd = false, a = 0, b = 0;
    for (var i = 0; i < points.length; i += 2) {
      final c = a + (points[i] as int), d = b + (points[i + 1] as int);
      if (i > 0 && (b > y) != (d > y) && x < (c - a) * (y - b) / (d - b) + a)
        odd = !odd;
      a = c;
      b = d;
    }
    return odd;
  }

  for (final row in provinces) {
    final box = row[1] as List;
    if (lng < box[0] || lat < box[1] || lng > box[2] || lat > box[3]) continue;
    for (final polygon in row[2] as List) {
      final rings = (polygon as List).cast<List>();
      if (inside(rings.first) && !rings.skip(1).any(inside))
        return row[0] as String;
    }
  }
  return null;
}
