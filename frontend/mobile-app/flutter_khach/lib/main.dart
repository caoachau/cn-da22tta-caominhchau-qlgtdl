import 'package:flutter/material.dart';
import 'package:tourism_ui/tourism_ui.dart';

import 'province_lookup.dart';

void main() => runApp(const MyApp());

class MyApp extends StatelessWidget {
  const MyApp({super.key, this.api});
  final TourismApi? api;
  @override
  Widget build(BuildContext context) => ProvinceLocator(
    locate: locateProvince,
    child: TourismApp(initialHost: false, api: api),
  );
}
