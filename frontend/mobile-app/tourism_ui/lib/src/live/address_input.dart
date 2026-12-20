import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import 'common.dart' show foldSearchText;

typedef _Area = ({String code, String name});
typedef _Province = ({_Area area, List<_Area> wards});

Future<List<_Province>>? _areaData;

Future<List<_Province>> _provinces() => _areaData ??= rootBundle
    .loadString('packages/tourism_ui/assets/vietnam-addresses.json')
    .then((value) {
      final data = jsonDecode(value) as Map<String, dynamic>;
      return [
        for (final row in data['provinces'] as List)
          (
            area: (code: row['code'] as String, name: row['name'] as String),
            wards: [
              for (final item in row['wards'] as List)
                (code: item[0] as String, name: item[1] as String),
            ],
          ),
      ];
    })
    .catchError((Object error, StackTrace stack) {
      _areaData = null;
      Error.throwWithStackTrace(error, stack);
    });

class AdministrativeAreaInput extends StatelessWidget {
  const AdministrativeAreaInput({
    super.key,
    required this.controller,
    required this.label,
    required this.busy,
    required this.validator,
  });

  final TextEditingController controller;
  final String label;
  final bool busy;
  final FormFieldValidator<String> validator;

  @override
  Widget build(BuildContext context) => TextFormField(
    controller: controller,
    readOnly: true,
    validator: validator,
    decoration: InputDecoration(
      labelText: label,
      hintText: 'Chọn tỉnh/thành và xã/phường',
      suffixIcon: const Icon(Icons.arrow_drop_down),
    ),
    onTap: busy
        ? null
        : () async {
            final result = await Navigator.push<String>(
              context,
              MaterialPageRoute(
                builder: (_) => _AddressPicker(saved: controller.text),
              ),
            );
            if (result != null && context.mounted) controller.text = result;
          },
  );
}

class _AddressPicker extends StatefulWidget {
  const _AddressPicker({required this.saved});

  final String saved;

  @override
  State<_AddressPicker> createState() => _AddressPickerState();
}

class _AddressPickerState extends State<_AddressPicker> {
  late Future<List<_Province>> areas = _provinces();
  _Province? chosenProvince;
  bool initialized = false;
  String search = '';

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Chọn địa chỉ hành chính')),
    body: FutureBuilder<List<_Province>>(
      future: areas,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(
            child: OutlinedButton(
              onPressed: () => setState(() => areas = _provinces()),
              child: const Text('Tải lại danh mục địa chỉ'),
            ),
          );
        }
        final provinces = snapshot.data;
        if (provinces == null) {
          return const Center(child: CircularProgressIndicator());
        }
        if (!initialized) {
          initialized = true;
          final old = widget.saved.split(',').last.trim();
          chosenProvince = provinces
              .where(
                (item) =>
                    old == item.area.name ||
                    old ==
                        item.area.name.replaceFirst(
                          RegExp(r'^(Tỉnh|Thành phố)\s+', caseSensitive: false),
                          '',
                        ),
              )
              .firstOrNull;
        }
        final keyword = foldSearchText(search);
        final matches = (chosenProvince?.wards ?? const <_Area>[])
            .where((ward) => foldSearchText(ward.name).contains(keyword))
            .toList();
        return Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  DropdownButtonFormField<String>(
                    isExpanded: true,
                    initialValue: chosenProvince?.area.code,
                    decoration: const InputDecoration(
                      labelText: 'Tỉnh / Thành phố',
                    ),
                    items: [
                      for (final item in provinces)
                        DropdownMenuItem(
                          value: item.area.code,
                          child: Text(item.area.name),
                        ),
                    ],
                    onChanged: (code) => setState(() {
                      chosenProvince = provinces.firstWhere(
                        (item) => item.area.code == code,
                      );
                    }),
                  ),
                  if (chosenProvince != null) ...[
                    const SizedBox(height: 12),
                    TextField(
                      decoration: const InputDecoration(
                        labelText: 'Tìm xã / phường / đặc khu',
                        prefixIcon: Icon(Icons.search),
                      ),
                      onChanged: (value) => setState(() => search = value),
                    ),
                  ],
                ],
              ),
            ),
            Expanded(
              child: matches.isEmpty
                  ? Center(
                      child: Text(
                        chosenProvince == null
                            ? 'Chọn tỉnh hoặc thành phố trước.'
                            : 'Không tìm thấy địa phương phù hợp.',
                      ),
                    )
                  : ListView.builder(
                      itemCount: matches.length,
                      itemBuilder: (_, index) => ListTile(
                        title: Text(matches[index].name),
                        onTap: () => Navigator.pop(
                          context,
                          '${matches[index].name}, ${chosenProvince!.area.name}',
                        ),
                      ),
                    ),
            ),
            const Padding(
              padding: EdgeInsets.all(10),
              child: Text(
                'Dữ liệu Địa Chỉ Việt · CC BY 4.0',
                style: TextStyle(fontSize: 11),
              ),
            ),
          ],
        );
      },
    ),
  );
}

Uri? googleMapsLink(String value) {
  final uri = Uri.tryParse(value.trim());
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.userInfo.isNotEmpty ||
      uri.hasPort) {
    return null;
  }
  return switch (uri.host) {
    'maps.app.goo.gl' when uri.path.length > 1 => uri,
    'goo.gl' when uri.path.startsWith('/maps/') => uri,
    'www.google.com' || 'google.com' || 'www.google.com.vn' || 'maps.google.com'
        when uri.path == '/maps' || uri.path.startsWith('/maps/') =>
      uri,
    'maps.google.com' when uri.path.isEmpty || uri.path == '/' => uri,
    _ => null,
  };
}

class MapsLinkInput extends StatelessWidget {
  const MapsLinkInput({
    super.key,
    required this.controller,
    required this.busy,
    required this.address,
  });

  final TextEditingController controller;
  final bool busy;
  final String Function() address;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      OutlinedButton.icon(
        icon: const Icon(Icons.map_outlined),
        label: const Text('Tìm địa chỉ trên Google Maps'),
        onPressed: busy
            ? null
            : () async {
                final uri = Uri.https('www.google.com', '/maps/search/', {
                  'api': '1',
                  'query': address().isEmpty ? 'Việt Nam' : address(),
                });
                if (!await launchUrl(
                      uri,
                      mode: LaunchMode.externalApplication,
                    ) &&
                    context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Chưa mở được Google Maps.')),
                  );
                }
              },
      ),
      const SizedBox(height: 8),
      TextFormField(
        controller: controller,
        enabled: !busy,
        keyboardType: TextInputType.url,
        maxLength: 2048,
        decoration: InputDecoration(
          labelText: 'Liên kết vị trí đã chia sẻ',
          helperText:
              'Chọn địa điểm, bấm Chia sẻ → Sao chép liên kết rồi dán vào đây.',
          helperMaxLines: 3,
          counterText: '',
          suffixIcon: IconButton(
            tooltip: 'Dán liên kết Google Maps',
            icon: const Icon(Icons.content_paste_outlined),
            onPressed: busy
                ? null
                : () async {
                    String? copied;
                    try {
                      copied = (await Clipboard.getData(Clipboard.kTextPlain))
                          ?.text;
                    } on PlatformException {
                      // The URL field still accepts a manually pasted Maps link.
                    }
                    if (!context.mounted) return;
                    final link = googleMapsLink(copied ?? '');
                    if (link != null) {
                      controller.text = link.toString();
                    } else {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Hãy bấm Chia sẻ và Sao chép liên kết trên Google Maps.',
                          ),
                        ),
                      );
                    }
                  },
          ),
        ),
        validator: (value) =>
            (value?.trim().isNotEmpty ?? false) &&
                googleMapsLink(value!) == null
            ? 'Dán liên kết từ nút Chia sẻ của Google Maps.'
            : null,
      ),
    ],
  );
}
