import 'dart:math' show Random;
import 'dart:typed_data' show BytesBuilder;

import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'api.dart';
import 'common.dart';

const _imageExtensions = ['jpg', 'jpeg', 'png', 'webp'];
const _imageLimit = 12;
const _batchLimit = 24 * 1024 * 1024;
final _batchRandom = Random.secure();
String _newBatchKey() => List.generate(
  16,
  (_) => _batchRandom.nextInt(256).toRadixString(16).padLeft(2, '0'),
).join();

Future<Uint8List> _imageBytes(PlatformFile file) async {
  const limit = 8 * 1024 * 1024;
  if (((await file.length()) ?? 0) > limit) {
    throw const ApiFailure('PAYLOAD_TOO_LARGE');
  }
  final bytes = await file.readAsBytes();
  if (bytes.isEmpty) throw const ApiFailure('INVALID_IMAGE');
  if (bytes.length > limit) throw const ApiFailure('PAYLOAD_TOO_LARGE');
  return bytes;
}

Json _imageReference(Json snapshot) => {
  'revisionId': snapshot['revisionId'],
  'version': snapshot['version'],
  'expectedToken': snapshot['mediaToken'],
};

class DraftImages extends ChangeNotifier {
  final files = <PlatformFile>[];
  final previews = <PlatformFile, Future<Uint8List>>{};
  PlatformFile? avatar, cover;
  String? _batchKey, _keyRevision;
  bool busy = false;
  Object? error;
  int uploaded = 0;
  bool _disposed = false;
  bool get canChange => !busy && _batchKey == null;

  void changed() {
    if (!_disposed) notifyListeners();
  }

  Future<void> pick({bool forAvatar = false}) async {
    if (!canChange) return;
    busy = true;
    error = null;
    changed();
    try {
      if (forAvatar) {
        final selected = await FilePicker.pickFile(
          type: FileType.custom,
          allowedExtensions: _imageExtensions,
        );
        if (selected == null || _disposed) return;
        if (((await selected.length()) ?? 0) > 8 * 1024 * 1024) {
          throw const ApiFailure('PAYLOAD_TOO_LARGE');
        }
        if (_disposed) return;
        if (avatar case final previous?) previews.remove(previous);
        avatar = selected;
        return;
      }
      final picked = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: _imageExtensions,
      );
      if (_disposed) return;
      final remaining = _imageLimit - uploaded - files.length;
      if (picked.length > remaining) {
        throw const ApiFailure('IMAGE_LIMIT');
      }
      for (final file in picked) {
        if (((await file.length()) ?? 0) > 8 * 1024 * 1024) {
          if (_disposed) return;
          error = const ApiFailure('PAYLOAD_TOO_LARGE');
          continue;
        }
        if (_disposed) return;
        files.add(file);
      }
    } catch (failure) {
      error = failure is ApiFailure
          ? failure
          : const ApiFailure('INVALID_IMAGE');
    } finally {
      busy = false;
      changed();
    }
  }

  Future<void> upload(
    TourismApi api,
    String path, {
    Json? initial,
    ValueChanged<Json>? onBatch,
  }) async {
    if (busy) throw const ApiFailure('INVALID_STATE');
    if (files.isEmpty && avatar == null) return;
    busy = true;
    changed();
    final epoch = api.epoch;
    try {
      var snapshot = initial ?? await api.request('GET', '$path/images');
      while (files.isNotEmpty || avatar != null) {
        final headshot = avatar;
        final payload = BytesBuilder(copy: false);
        final sizes = <int>[];
        int? coverIndex;
        var galleryCount = 0;
        if (headshot != null) {
          final bytes = await (previews[headshot] ?? _imageBytes(headshot));
          payload.add(bytes);
          sizes.add(bytes.length);
        }
        for (final file in files) {
          final bytes = await (previews[file] ?? _imageBytes(file));
          if (payload.length + bytes.length > _batchLimit) break;
          payload.add(bytes);
          sizes.add(bytes.length);
          galleryCount++;
          if (identical(file, cover)) coverIndex = galleryCount;
        }
        if (api.epoch != epoch || _disposed) {
          throw const ApiFailure('SESSION_CHANGED');
        }
        final revision = snapshot['revisionId']?.toString();
        if (_keyRevision != revision) {
          _batchKey = null;
          _keyRevision = revision;
        }
        final key = _batchKey ??= _newBatchKey();
        snapshot = await api.request(
          'POST',
          '$path/images/batch',
          query: {
            ..._imageReference(snapshot),
            'sizes': sizes.join(','),
            'batchKey': key,
            'cover': ?coverIndex,
            if (headshot != null) 'avatar': true,
          },
          bytes: payload.takeBytes(),
        );
        _batchKey = null;
        if (headshot != null) {
          previews.remove(headshot);
          avatar = null;
        }
        for (var index = 0; index < galleryCount; index++) {
          previews.remove(files.removeAt(0));
        }
        uploaded += galleryCount;
        onBatch?.call(snapshot);
        changed();
      }
    } on ApiFailure catch (failure) {
      if (!const {
        'TIMEOUT',
        'NETWORK_ERROR',
        'INVALID_RESPONSE',
      }.contains(failure.code)) {
        _batchKey = null;
      }
      rethrow;
    } finally {
      busy = false;
      changed();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

class DraftImagesField extends StatelessWidget {
  const DraftImagesField(
    this.images, {
    super.key,
    this.showAvatar = false,
    this.hostCover = false,
  });
  final DraftImages images;
  final bool showAvatar, hostCover;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: images,
    builder: (context, _) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (showAvatar) ...[
          Text(
            'Ảnh đại diện của hộ',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: _draftPreview(images, images.avatar, circle: true),
            title: Text(images.avatar?.name ?? 'Chọn một ảnh đại diện'),
            trailing: TextButton(
              onPressed: images.canChange
                  ? () => images.pick(forAvatar: true)
                  : null,
              child: Text(images.avatar == null ? 'Chọn ảnh' : 'Đổi ảnh'),
            ),
          ),
        ],
        if (hostCover)
          SizedBox(
            width: double.infinity,
            child: FilledButton.tonal(
              onPressed:
                  !images.canChange ||
                      images.files.length + images.uploaded >= _imageLimit
                  ? null
                  : images.pick,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xffE4EFE5),
                foregroundColor: const Color(0xff075B46),
                minimumSize: const Size(48, 84),
              ),
              child: const Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.add_a_photo_outlined),
                  SizedBox(height: 5),
                  Text('Thêm ảnh từ thiết bị'),
                ],
              ),
            ),
          ),
        if (!hostCover || images.files.isNotEmpty || images.uploaded > 0)
          Text(
            'Hình ảnh · ${images.files.length + images.uploaded}/$_imageLimit',
            style: Theme.of(context).textTheme.titleMedium,
          ),
        const SizedBox(height: 4),
        if (!hostCover || images.files.length > 1)
          const Text(
            'Gạt công tắc ở ảnh muốn làm bìa. Mặc định dùng ảnh số 1.',
          ),
        if (images.busy) const LinearProgressIndicator(),
        if (images.error case final error?) ErrorPanel(error),
        if (images.uploaded > 0) Text('Đã tải ${images.uploaded} ảnh.'),
        for (final (index, file) in images.files.indexed)
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: _draftPreview(images, file),
            title: Text(
              '${images.uploaded + index + 1}. ${file.name}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            subtitle: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Semantics(
                  label:
                      'Chọn ảnh số ${images.uploaded + index + 1} làm ảnh bìa',
                  child: Switch(
                    value: identical(images.cover ?? images.files.first, file),
                    onChanged: !images.canChange
                        ? null
                        : (value) {
                            if (value) images.cover = file;
                            if (!value && identical(images.cover, file)) {
                              images.cover = null;
                            }
                            images.changed();
                          },
                  ),
                ),
                const Flexible(child: Text('Ảnh bìa')),
              ],
            ),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                _ImagePosition(
                  index: index,
                  total: images.files.length,
                  offset: images.uploaded,
                  onSelect: !images.canChange
                      ? null
                      : (target) {
                          images.files.insert(
                            target,
                            images.files.removeAt(index),
                          );
                          images.changed();
                        },
                ),
                IconButton(
                  tooltip: 'Bỏ ảnh đã chọn',
                  onPressed: !images.canChange
                      ? null
                      : () {
                          final removed = images.files.removeAt(index);
                          images.previews.remove(removed);
                          if (identical(images.cover, removed)) {
                            images.cover = null;
                          }
                          images.changed();
                        },
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
          ),
        if (!hostCover)
          OutlinedButton.icon(
            onPressed:
                !images.canChange ||
                    images.files.length + images.uploaded >= _imageLimit
                ? null
                : images.pick,
            icon: const Icon(Icons.add_photo_alternate_outlined),
            label: const Text('Chọn ảnh từ thiết bị'),
          ),
        const SizedBox(height: 16),
      ],
    ),
  );
}

Widget _draftPreview(
  DraftImages images,
  PlatformFile? file, {
  bool circle = false,
}) => SizedBox(
  width: 52,
  height: 52,
  child: ClipRRect(
    borderRadius: BorderRadius.circular(circle ? 26 : 8),
    child: file == null
        ? const Icon(Icons.account_circle_outlined)
        : FutureBuilder<Uint8List>(
            future: images.previews.putIfAbsent(file, () => _imageBytes(file)),
            builder: (context, preview) => preview.hasData
                ? Image.memory(
                    preview.data!,
                    fit: BoxFit.cover,
                    cacheWidth: 160,
                    errorBuilder: (_, _, _) =>
                        const Icon(Icons.broken_image_outlined),
                  )
                : const Icon(Icons.image_outlined),
          ),
  ),
);

class _ImagePosition extends StatelessWidget {
  const _ImagePosition({
    required this.index,
    required this.total,
    required this.onSelect,
    this.offset = 0,
  });
  final int index, total, offset;
  final ValueChanged<int>? onSelect;

  @override
  Widget build(BuildContext context) => PopupMenuButton<int>(
    tooltip: 'Đổi vị trí ảnh',
    enabled: onSelect != null && total > 1,
    initialValue: index,
    onSelected: onSelect,
    itemBuilder: (_) => [
      for (var position = 0; position < total; position++)
        PopupMenuItem(
          value: position,
          child: Text('Ảnh số ${offset + position + 1}'),
        ),
    ],
    icon: const Icon(Icons.swap_vert),
  );
}

class _PublicPhotoCache {
  final entries = <String, ({DateTime expires, Future<Uint8List> future})>{};
  final sizes = <String, int>{};
  void remove(String key) {
    entries.remove(key);
    sizes.remove(key);
  }

  Future<Uint8List> get(TourismApi api, String url, {required bool retry}) {
    final now = DateTime.now();
    final hit = entries[url];
    if (!retry && hit != null && hit.expires.isAfter(now)) return hit.future;
    remove(url);
    while (entries.length >= 20) {
      remove(entries.keys.first);
    }
    final future = api.imageBytes(url, authenticated: false);
    entries[url] = (
      expires: now.add(const Duration(minutes: 2)),
      future: future,
    );
    future.then<void>(
      (bytes) {
        if (!identical(entries[url]?.future, future)) return;
        if (bytes.length > 4 * 1024 * 1024) {
          remove(url);
          return;
        }
        sizes[url] = bytes.length;
        while (sizes.values.fold<int>(0, (sum, size) => sum + size) >
            16 * 1024 * 1024) {
          remove(entries.keys.first);
        }
      },
      onError: (Object _) {
        if (identical(entries[url]?.future, future)) remove(url);
      },
    );
    return future;
  }
}

final _publicPhotoCaches = Expando<_PublicPhotoCache>();

class ApiPhoto extends StatefulWidget {
  const ApiPhoto({
    super.key,
    required this.api,
    required this.url,
    this.authenticated = true,
    this.height = 150,
    this.width,
    this.label = 'Ảnh giới thiệu',
    this.fit = BoxFit.cover,
    this.alignment = Alignment.center,
  });
  final Alignment alignment;
  final TourismApi api;
  final String url, label;
  final bool authenticated;
  final double height;
  final double? width;
  final BoxFit fit;
  @override
  State<ApiPhoto> createState() => _ApiPhotoState();
}

class _ApiPhotoState extends State<ApiPhoto> {
  late Future<Uint8List> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void didUpdateWidget(ApiPhoto old) {
    super.didUpdateWidget(old);
    if (old.url != widget.url ||
        old.api != widget.api ||
        old.authenticated != widget.authenticated) {
      load();
    }
  }

  void load({bool retry = false}) {
    future = widget.authenticated
        ? widget.api.imageBytes(widget.url)
        : (_publicPhotoCaches[widget.api] ??= _PublicPhotoCache()).get(
            widget.api,
            widget.url,
            retry: retry,
          );
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    height: widget.height,
    width: widget.width,
    child: FutureBuilder<Uint8List>(
      future: future,
      builder: (context, snapshot) {
        if (!widget.authenticated &&
            snapshot.connectionState != ConnectionState.done) {
          return _PublicImageLoading(height: widget.height);
        }
        if (snapshot.hasData) {
          return Image.memory(
            snapshot.data!,
            fit: widget.fit,
            alignment: widget.alignment,
            width: widget.width,
            height: widget.height,
            semanticLabel: widget.label,
            errorBuilder: (_, _, _) => widget.authenticated
                ? const Center(child: Icon(Icons.broken_image_outlined))
                : Center(
                    child: IconButton(
                      tooltip: 'Tải lại ảnh',
                      onPressed: () => setState(() => load(retry: true)),
                      icon: const Icon(Icons.refresh),
                    ),
                  ),
          );
        }
        if (snapshot.hasError) {
          return Center(
            child: IconButton(
              tooltip: 'Tải lại ảnh',
              onPressed: () => setState(() => load(retry: true)),
              icon: const Icon(Icons.refresh),
            ),
          );
        }
        return const Center(child: CircularProgressIndicator(strokeWidth: 2));
      },
    ),
  );
}

// Only successful, public image manifests are cached. Never cache private media.
final _publicManifests =
    Expando<Map<String, ({DateTime expires, Future<Json> data})>>();
Future<Json> _publicImages(
  TourismApi api,
  String endpoint, {
  bool retry = false,
  String? revisionKey,
}) {
  var cache = _publicManifests[api];
  if (cache == null) {
    final created = <String, ({DateTime expires, Future<Json> data})>{};
    _publicManifests[api] = created;
    api.changes.listen((tags) {
      if (tags.contains('catalog')) created.clear();
    });
    cache = created;
  }
  final now = DateTime.now();
  final key = '$endpoint|${revisionKey ?? ''}';
  final existing = cache[key];
  if (!retry && existing != null && existing.expires.isAfter(now)) {
    return existing.data;
  }
  if (cache.length >= 48) cache.remove(cache.keys.first);
  final request = api.request('GET', endpoint, authenticated: false);
  final activeCache = cache;
  activeCache[key] = (
    expires: now.add(const Duration(seconds: 30)),
    data: request,
  );
  request.then<void>(
    (_) {},
    onError: (Object _) {
      if (identical(activeCache[key]?.data, request)) activeCache.remove(key);
    },
  );
  return request;
}

class PublicCover extends StatefulWidget {
  const PublicCover({
    super.key,
    required this.api,
    required this.endpoint,
    required this.fallback,
    required this.height,
    this.alignment = Alignment.center,
  });
  final Alignment alignment;
  final TourismApi api;
  final String endpoint;
  final Widget fallback;
  final double height;
  @override
  State<PublicCover> createState() => _PublicCoverState();
}

class _PublicCoverState extends State<PublicCover> {
  late Future<Json> future;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void didUpdateWidget(PublicCover old) {
    super.didUpdateWidget(old);
    if (old.endpoint != widget.endpoint || old.api != widget.api) load();
  }

  void load({bool retry = false}) {
    future = _publicImages(
      widget.api,
      widget.endpoint,
      retry: retry,
      revisionKey: widget.key?.toString(),
    );
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return _PublicImageLoading(height: widget.height);
      }
      if (snapshot.hasError) {
        return SizedBox(
          height: widget.height,
          child: Center(
            child: widget.height <= 80
                ? IconButton(
                    tooltip: 'Tải lại ảnh',
                    onPressed: () => setState(() => load(retry: true)),
                    icon: const Icon(Icons.refresh_rounded, size: 19),
                  )
                : TextButton.icon(
                    onPressed: () => setState(() => load(retry: true)),
                    icon: const Icon(Icons.refresh),
                    label: const Text('Tải lại ảnh'),
                  ),
          ),
        );
      }
      if (!snapshot.hasData) return _PublicImageLoading(height: widget.height);
      final images = records(snapshot.data?['images']);
      if (images.isEmpty) return widget.fallback;
      final cover = images.firstWhere(
        (image) => image['isCover'] == true,
        orElse: () => images.first,
      );
      return ApiPhoto(
        api: widget.api,
        url: cover['url'].toString(),
        authenticated: false,
        height: widget.height,
        width: double.infinity,
        alignment: widget.alignment,
        label: 'Ảnh giới thiệu',
      );
    },
  );
}

class _PublicImageLoading extends StatelessWidget {
  const _PublicImageLoading({required this.height});
  final double height;
  @override
  Widget build(BuildContext context) => Container(
    height: height,
    width: double.infinity,
    color: const Color(0xFFE5EDE6),
    child: const Center(
      child: SizedBox.square(
        dimension: 24,
        child: CircularProgressIndicator(strokeWidth: 2),
      ),
    ),
  );
}

class PublicGallery extends StatefulWidget {
  const PublicGallery({
    super.key,
    required this.api,
    required this.endpoint,
    this.height = 210,
    this.fallback,
    this.thumbnails = false,
  });
  final TourismApi api;
  final String endpoint;
  final double height;
  final bool thumbnails;
  final Widget? fallback;
  @override
  State<PublicGallery> createState() => _PublicGalleryState();
}

class _PublicGalleryState extends State<PublicGallery> {
  late Future<Json> future;
  int index = 0;
  final controller = PageController();
  void load({bool retry = false}) {
    future = _publicImages(
      widget.api,
      widget.endpoint,
      retry: retry,
      revisionKey: widget.key?.toString(),
    );
  }

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void didUpdateWidget(PublicGallery old) {
    super.didUpdateWidget(old);
    if (old.endpoint != widget.endpoint || old.api != widget.api) {
      index = 0;
      if (controller.hasClients) controller.jumpToPage(0);
      load();
    }
  }

  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  void zoom(List<Json> images, int initial) => showDialog<void>(
    context: context,
    builder: (context) {
      var current = initial;
      return Dialog(
        backgroundColor: const Color(0xFF102E24),
        insetPadding: const EdgeInsets.all(12),
        child: StatefulBuilder(
          builder: (context, update) => Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  const SizedBox(width: 16),
                  Expanded(
                    child: Text(
                      '${current + 1} / ${images.length}',
                      style: const TextStyle(color: Colors.white),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Đóng ảnh',
                    color: Colors.white,
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
              SizedBox(
                height: MediaQuery.sizeOf(context).height * .65,
                child: _GalleryPages(
                  api: widget.api,
                  images: images,
                  initial: initial,
                  onChanged: (value) => update(() => current = value),
                ),
              ),
            ],
          ),
        ),
      );
    },
  );

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return _PublicImageLoading(height: widget.height);
      }
      if (snapshot.hasError) {
        return SizedBox(
          height: 80,
          child: Center(
            child: TextButton.icon(
              onPressed: () => setState(() => load(retry: true)),
              icon: const Icon(Icons.refresh),
              label: const Text('Tải lại bộ ảnh'),
            ),
          ),
        );
      }
      if (!snapshot.hasData) return _PublicImageLoading(height: widget.height);
      final images = records(snapshot.data?['images']);
      if (images.isEmpty) {
        return widget.fallback ??
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text('Hộ chưa cung cấp ảnh.'),
            );
      }
      final cover = images.indexWhere((image) => image['isCover'] == true);
      if (cover > 0) images.insert(0, images.removeAt(cover));
      final visible = index.clamp(0, images.length - 1);
      if (widget.thumbnails) {
        if (images.length < 2) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 16),
          child: Row(
            children: [
              for (final (i, image) in images.take(3).indexed)
                Expanded(
                  child: Padding(
                    padding: EdgeInsets.only(
                      right: i < images.length - 1 && i < 2 ? 8 : 0,
                    ),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: GestureDetector(
                        onTap: () => zoom(images, i),
                        child: ApiPhoto(
                          api: widget.api,
                          url: image['url'].toString(),
                          authenticated: false,
                          height: widget.height,
                          width: double.infinity,
                          label: 'Xem ảnh ${i + 1}',
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
      }
      return SizedBox(
        height: widget.height,
        child: Stack(
          fit: StackFit.expand,
          children: [
            PageView.builder(
              controller: controller,
              itemCount: images.length,
              onPageChanged: (value) => setState(() => index = value),
              itemBuilder: (context, i) => GestureDetector(
                onTap: () => zoom(images, i),
                child: ApiPhoto(
                  api: widget.api,
                  url: images[i]['url'].toString(),
                  authenticated: false,
                  height: widget.height,
                  width: double.infinity,
                  label: 'Ảnh ${i + 1} trong ${images.length}',
                ),
              ),
            ),
            Positioned(
              bottom: 10,
              right: 10,
              child: FilledButton.tonalIcon(
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xDD102E24),
                  foregroundColor: Colors.white,
                ),
                onPressed: () => zoom(images, visible),
                icon: const Icon(Icons.photo_library_outlined, size: 17),
                label: Text('${visible + 1}/${images.length}'),
              ),
            ),
            if (images.length > 1)
              Positioned(
                left: 10,
                bottom: 10,
                child: Row(
                  children: [
                    IconButton.filledTonal(
                      tooltip: 'Ảnh trước',
                      onPressed: visible == 0
                          ? null
                          : () => controller.previousPage(
                              duration: const Duration(milliseconds: 220),
                              curve: Curves.easeOut,
                            ),
                      icon: const Icon(Icons.chevron_left),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filledTonal(
                      tooltip: 'Ảnh tiếp theo',
                      onPressed: visible == images.length - 1
                          ? null
                          : () => controller.nextPage(
                              duration: const Duration(milliseconds: 220),
                              curve: Curves.easeOut,
                            ),
                      icon: const Icon(Icons.chevron_right),
                    ),
                  ],
                ),
              ),
          ],
        ),
      );
    },
  );
}

class _GalleryPages extends StatefulWidget {
  const _GalleryPages({
    required this.api,
    required this.images,
    required this.initial,
    required this.onChanged,
  });
  final TourismApi api;
  final List<Json> images;
  final int initial;
  final ValueChanged<int> onChanged;
  @override
  State<_GalleryPages> createState() => _GalleryPagesState();
}

class _GalleryPagesState extends State<_GalleryPages> {
  late final controller = PageController(initialPage: widget.initial);
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PageView.builder(
    controller: controller,
    onPageChanged: widget.onChanged,
    itemCount: widget.images.length,
    itemBuilder: (context, i) => InteractiveViewer(
      minScale: 1,
      maxScale: 4,
      child: ApiPhoto(
        api: widget.api,
        url: widget.images[i]['url'].toString(),
        authenticated: false,
        height: MediaQuery.sizeOf(context).height * .65,
        width: double.infinity,
        fit: BoxFit.contain,
      ),
    ),
  );
}

class HouseholdAvatar extends StatelessWidget {
  const HouseholdAvatar({
    super.key,
    required this.api,
    this.url,
    this.authenticated = true,
  });
  final TourismApi api;
  final String? url;
  final bool authenticated;

  @override
  Widget build(BuildContext context) => url == null
      ? const CircleAvatar(radius: 23, child: Icon(Icons.person_outline))
      : ClipOval(
          child: ApiPhoto(
            api: api,
            url: url!,
            authenticated: authenticated,
            height: 46,
            width: 46,
            label: 'Ảnh đại diện của hộ',
          ),
        );
}

class MediaManager extends StatefulWidget {
  const MediaManager({
    super.key,
    required this.api,
    required this.path,
    required this.profile,
    required this.editable,
    this.prepareDraft,
  });
  final TourismApi api;
  final String path;
  final Json profile;
  final bool editable;
  final Future<Json> Function()? prepareDraft;
  @override
  State<MediaManager> createState() => _MediaManagerState();
}

class _MediaManagerState extends State<MediaManager> {
  Json? data;
  Object? error;
  bool busy = false;
  late final int epoch = widget.api.epoch;
  bool get canEdit =>
      widget.editable &&
      data?['status'] == 'DRAFT' &&
      epoch == widget.api.epoch;
  bool get canPrepare =>
      widget.editable &&
      widget.prepareDraft != null &&
      data != null &&
      data!['status'] != 'PENDING' &&
      epoch == widget.api.epoch;
  Json get reference => {
    'revisionId': data!['revisionId'],
    'version': data!['version'],
    'expectedToken': data!['mediaToken'],
  };
  @override
  void initState() {
    super.initState();
    widget.api.addListener(sessionChanged);
    reload();
  }

  void sessionChanged() {
    if (epoch != widget.api.epoch && mounted) {
      setState(() {
        data = null;
        error = const ApiFailure('SESSION_CHANGED');
      });
    }
  }

  @override
  void dispose() {
    widget.api.removeListener(sessionChanged);
    super.dispose();
  }

  Future<void> reload() async {
    await run(
      () => widget.api.request(
        'GET',
        '${widget.path}/images',
        query: widget.editable
            ? null
            : {'revisionId': widget.profile['revisionId']},
      ),
    );
  }

  Future<void> run(Future<Json> Function() operation) async {
    if (busy || epoch != widget.api.epoch) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final result = await operation();
      if (mounted && epoch == widget.api.epoch) setState(() => data = result);
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> upload({bool forAvatar = false}) => run(() async {
    var snapshot = data!;
    final selection = DraftImages();
    try {
      await selection.pick(forAvatar: forAvatar);
      if (selection.error case final failure?) throw failure;
      if ((selection.files.isEmpty && selection.avatar == null) ||
          !mounted ||
          epoch != widget.api.epoch) {
        return snapshot;
      }
      if (selection.files.length + records(snapshot['images']).length >
          _imageLimit) {
        throw const ApiFailure('IMAGE_LIMIT');
      }
      if (!canEdit && canPrepare) {
        snapshot = await widget.prepareDraft!();
        if (!mounted || epoch != widget.api.epoch) return snapshot;
        setState(() => data = snapshot);
      }
      await selection.upload(
        widget.api,
        widget.path,
        initial: snapshot,
        onBatch: (updated) {
          snapshot = updated;
          if (mounted && canEdit) setState(() => data = updated);
        },
      );
      return snapshot;
    } finally {
      selection.dispose();
    }
  });

  Widget avatarControls(Json avatar) => ListTile(
    contentPadding: EdgeInsets.zero,
    leading: HouseholdAvatar(api: widget.api, url: avatar['url'] as String?),
    title: const Text('Ảnh đại diện của hộ'),
    subtitle: TextButton(
      onPressed: busy || (!canEdit && !canPrepare)
          ? null
          : () => upload(forAvatar: true),
      child: Text(avatar.isEmpty ? 'Tải ảnh đại diện' : 'Đổi ảnh đại diện'),
    ),
    trailing: avatar.isEmpty
        ? null
        : IconButton(
            icon: const Icon(Icons.delete_outline),
            tooltip: 'Gỡ ảnh đại diện',
            onPressed: busy || !canEdit ? null : () => remove(avatar),
          ),
  );

  Future<void> arrange(List<Json> images, String coverId) => run(
    () => widget.api.request(
      'PUT',
      '${widget.path}/images/order',
      body: {
        ...reference,
        'imageIds': images.map((image) => image['id']).toList(),
        'coverImageId': coverId,
      },
    ),
  );
  Future<void> move(int index, int offset) async {
    final images = records(data!['images']), item = images.removeAt(index);
    images.insert(index + offset, item);
    final cover = images.firstWhere((image) => image['isCover'] == true);
    await arrange(images, cover['id'] as String);
  }

  Future<void> remove(Json image) async {
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Gỡ ảnh khỏi bản nháp?'),
        content: const Text(
          'Ảnh trong các phiên bản đã duyệt và lịch sử vẫn được giữ lại.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Hủy'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Gỡ ảnh'),
          ),
        ],
      ),
    );
    if (accepted == true && mounted) {
      await run(
        () => widget.api.request(
          'DELETE',
          '${widget.path}/images/${image['id']}',
          body: reference,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final images = records(data?['images']);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Hình ảnh hồ sơ'),
        actions: [
          IconButton(
            tooltip: 'Tải lại hình ảnh',
            onPressed: busy ? null : reload,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (busy) const LinearProgressIndicator(),
          if (error != null) ErrorPanel(error!, retry: reload),
          if (canPrepare && !canEdit)
            const Notice(
              'Tải ảnh sẽ tạo một bản chỉnh sửa. Khi hoàn tất, quay lại hồ sơ để xác nhận công khai hoặc gửi duyệt lần đầu.',
            )
          else if (!widget.editable || (data != null && !canEdit))
            const Notice('Ảnh của phiên bản này chỉ được xem.'),
          if (!canEdit &&
              canPrepare &&
              (images.isNotEmpty || data?['avatar'] != null))
            OutlinedButton(
              onPressed: busy ? null : () => run(widget.prepareDraft!),
              child: const Text('Sắp xếp hoặc gỡ ảnh hiện có'),
            ),
          if (widget.path == '/households/me')
            avatarControls(object(data?['avatar'])),
          Text('${images.length}/12 ảnh · JPEG, PNG, WebP · Tối đa 8 MB/ảnh'),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: busy || (!canEdit && !canPrepare) || images.length >= 12
                ? null
                : upload,
            icon: const Icon(Icons.add_photo_alternate_outlined),
            label: const Text('Tải ảnh lên'),
          ),
          if (data != null && images.isEmpty)
            const Padding(
              padding: EdgeInsets.all(24),
              child: Text('Chưa có hình ảnh.'),
            ),
          for (final (index, image) in images.indexed)
            Card(
              clipBehavior: Clip.antiAlias,
              margin: const EdgeInsets.only(top: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ApiPhoto(
                    api: widget.api,
                    url: image['url'] as String,
                    height: 190,
                    width: double.infinity,
                    label:
                        'Ảnh ${index + 1}${image['isCover'] == true ? ', ảnh bìa' : ''}',
                  ),
                  Padding(
                    padding: const EdgeInsets.all(8),
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text('Ảnh ${index + 1}'),
                        _ImagePosition(
                          index: index,
                          total: images.length,
                          onSelect: busy || !canEdit
                              ? null
                              : (target) => move(index, target - index),
                        ),
                        Semantics(
                          label: 'Đặt ảnh số ${index + 1} làm ảnh bìa',
                          child: Switch(
                            value: image['isCover'] == true,
                            onChanged: busy || !canEdit
                                ? null
                                : (selected) {
                                    if (selected) {
                                      arrange(images, image['id'] as String);
                                    }
                                  },
                          ),
                        ),
                        const Text('Ảnh bìa'),
                        IconButton(
                          tooltip: 'Đưa ảnh lên trước',
                          onPressed: busy || !canEdit || index == 0
                              ? null
                              : () => move(index, -1),
                          icon: const Icon(Icons.arrow_upward),
                        ),
                        IconButton(
                          tooltip: 'Đưa ảnh ra sau',
                          onPressed:
                              busy || !canEdit || index == images.length - 1
                              ? null
                              : () => move(index, 1),
                          icon: const Icon(Icons.arrow_downward),
                        ),
                        IconButton(
                          tooltip: 'Gỡ ảnh',
                          onPressed: busy || !canEdit
                              ? null
                              : () => remove(image),
                          icon: const Icon(Icons.delete_outline),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class ArchiveAction extends StatefulWidget {
  const ArchiveAction({
    super.key,
    required this.api,
    required this.path,
    required this.profile,
    required this.archived,
    required this.onChanged,
    this.enabled = true,
  });
  final TourismApi api;
  final String path;
  final Json profile;
  final bool archived, enabled;
  final VoidCallback onChanged;
  @override
  State<ArchiveAction> createState() => _ArchiveActionState();
}

class _ArchiveActionState extends State<ArchiveAction> {
  bool busy = false;
  Object? error;
  Future<void> change() async {
    final reason = await askReason(
      context,
      widget.archived ? 'Khôi phục hồ sơ' : 'Lưu trữ hồ sơ',
      description: widget.archived
          ? 'Khôi phục hồ sơ về trạng thái trước khi lưu trữ. Nội dung đủ điều kiện có thể được công khai trở lại.'
          : 'Hồ sơ sẽ ngừng hiển thị công khai. Lịch sử, hình ảnh và các cam kết đã có được giữ lại; bạn có thể khôi phục sau.',
    );
    if (reason == null || !mounted) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.api.request(
        widget.archived ? 'POST' : 'DELETE',
        '${widget.path}${widget.archived ? '/restore' : ''}',
        body: {
          'revisionId': widget.profile['revisionId'],
          'version': widget.profile['version'],
          'reason': reason,
        },
      );
      if (mounted) widget.onChanged();
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      if (error != null) ErrorPanel(error!),
      OutlinedButton.icon(
        onPressed: busy || !widget.enabled ? null : change,
        icon: Icon(widget.archived ? Icons.restore : Icons.archive_outlined),
        label: Text(
          busy
              ? 'Đang xử lý…'
              : widget.archived
              ? 'Khôi phục hồ sơ'
              : 'Lưu trữ',
        ),
      ),
    ],
  );
}
