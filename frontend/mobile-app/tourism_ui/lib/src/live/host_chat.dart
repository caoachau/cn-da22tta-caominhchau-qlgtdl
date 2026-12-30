import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'media.dart' show PublicCover;
import 'app.dart' show PublicDetail, PublicKind, PublicHouseholdPage;
import 'bookings.dart' show BookingDetailPage, bookingKey;
import 'calendar.dart' show calendarTime;
import 'common.dart';
import 'management.dart' show ResourceDetail, openAuthentication;
import 'definitions.dart';
import 'realtime.dart';
import 'requests.dart' show CustomerRequestDetail;

Future<void> openChat(
  BuildContext context,
  TourismApi api,
  String kind,
  String id, {
  String? initialMessage,
}) async {
  if (!api.signedIn) await openAuthentication(context, api);
  if (!context.mounted || !api.signedIn) return;
  final epoch = api.epoch;
  try {
    final data = await api.request(
      'POST',
      '/chat/threads',
      body: {'kind': kind, 'id': id},
    );
    if (!context.mounted || api.epoch != epoch) return;
    final thread = object(data['thread']);
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        settings: const CustomerFocusRoute(),
        builder: (_) => ChatThreadPage(
          api: api,
          id: '${thread['id']}',
          initialMessage: initialMessage,
        ),
      ),
    );
  } catch (error) {
    if (!context.mounted || api.epoch != epoch) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(displayError(error))));
  }
}

class ChatInboxPage extends StatefulWidget {
  const ChatInboxPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<ChatInboxPage> createState() => _ChatInboxPageState();
}

class _ChatInboxPageState extends State<ChatInboxPage>
    with RefreshOnChanges<ChatInboxPage> {
  final search = TextEditingController();
  late final int epoch = widget.api.epoch;
  late Future<Json> future;
  String query = '';
  bool unreadOnly = false;
  int page = 1;
  bool showHidden = false;
  Future<SharedPreferences> get preferences => SharedPreferences.getInstance();
  final hidden = <String>{};
  final unread = <String>{};
  late final String hiddenKey = 'nep.chat.hidden.${widget.api.user?['id']}';
  late final String unreadKey = 'nep.chat.unread.${widget.api.user?['id']}';

  Future<void> restoreView() async {
    final prefs = await preferences;
    final savedHidden = prefs.getStringList(hiddenKey);
    final savedUnread = prefs.getStringList(unreadKey);
    if (!mounted || widget.api.epoch != epoch) return;
    setState(() {
      hidden.addAll(savedHidden ?? const []);
      unread.addAll(savedUnread ?? const []);
    });
  }

  Future<void> setFlag(String key, Set<String> flags, String id) async {
    final next = {...flags};
    if (!next.remove(id)) next.add(id);
    await (await preferences).setStringList(key, next.toList());
    if (mounted && widget.api.epoch == epoch)
      setState(
        () => flags
          ..clear()
          ..addAll(next),
      );
  }

  List<Json> visibleThreads(Json data) =>
      records(data['items']).where((thread) {
        final id = '${thread['id']}';
        return hidden.contains(id) == showHidden &&
            (!unreadOnly ||
                unread.contains(id) ||
                (thread['unreadCount'] as num? ?? 0) > 0);
      }).toList();

  @override
  void initState() {
    super.initState();
    load();
    unawaited(restoreView());
    watchChanges(widget.api, {'chat'}, () async {
      setState(load);
      await future;
    });
  }

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  void load() {
    future = widget.api.request(
      'GET',
      '/chat/threads',
      query: {'page': page, if (query.isNotEmpty) 'q': query},
    );
  }

  void applySearch() => setState(() {
    query = search.text.trim();
    page = 1;
    load();
  });

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Tin nhắn'),
      actions: [
        IconButton(
          tooltip: 'Tải lại tin nhắn',
          icon: const Icon(Icons.refresh),
          onPressed: () => setState(load),
        ),
      ],
    ),
    body: ListenableBuilder(
      listenable: widget.api,
      builder: (context, _) {
        if (!widget.api.signedIn || widget.api.epoch != epoch) {
          return const Center(child: Text('Vui lòng đăng nhập lại.'));
        }
        return FutureBuilder<Json>(
          future: future,
          builder: (context, snapshot) => Center(
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: widget.api.isHousehold ? double.infinity : 760,
              ),
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  TextField(
                    controller: search,
                    textInputAction: TextInputAction.search,
                    onSubmitted: (_) => applySearch(),
                    maxLength: 100,
                    decoration: InputDecoration(
                      labelText: widget.api.isHousehold
                          ? 'Tên khách, hộ hoặc nội dung'
                          : 'Tìm hộ hoặc tin nhắn',
                      counterText: '',
                      suffixIcon: IconButton(
                        onPressed: applySearch,
                        icon: const Icon(Icons.search),
                        tooltip: 'Tìm cuộc trò chuyện',
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: [
                      FilterChip(
                        label: const Text('Chưa đọc'),
                        selected: unreadOnly,
                        onSelected: (selected) =>
                            setState(() => unreadOnly = selected),
                      ),
                      FilterChip(
                        label: const Text('Đã ẩn'),
                        selected: showHidden,
                        onSelected: (selected) =>
                            setState(() => showHidden = selected),
                      ),
                    ],
                  ),
                  if (snapshot.hasError)
                    ErrorPanel(snapshot.error!, retry: () => setState(load))
                  else if (!snapshot.hasData)
                    const Center(child: CircularProgressIndicator())
                  else ...[
                    if (visibleThreads(snapshot.data!).isEmpty)
                      EmptyPanel(
                        showHidden
                            ? 'Không có hội thoại đã ẩn trên trang này.'
                            : unreadOnly
                            ? 'Không có hội thoại chưa đọc trên trang này.'
                            : 'Không có hội thoại phù hợp trên trang này.',
                      ),
                    for (final thread in visibleThreads(snapshot.data!))
                      _conversation(thread),
                    if (widget.api.isHousehold ||
                        page > 1 ||
                        (snapshot.data!['total'] as num? ?? 0) > 20)
                      PageButtons(
                        page: page,
                        total: (snapshot.data!['total'] as num?)?.toInt() ?? 0,
                        onPage: (index) => setState(() {
                          page = index;
                          load();
                        }),
                      ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    ),
  );

  Widget _conversation(Json thread) {
    final last = object(thread['lastMessage']),
        target = object(thread['context']);
    final count = (thread['unreadCount'] as num?)?.toInt() ?? 0;
    final id = '${thread['id']}';
    final marked = unread.contains(id);
    return Card(
      color: count > 0 || marked ? const Color(0xFFE7F4EC) : null,
      child: ListTile(
        leading: !widget.api.isHousehold && thread['householdId'] != null
            ? _ChatPortrait(widget.api, thread)
            : const CircleAvatar(
                child: Icon(Icons.chat_bubble_outline_rounded, size: 18),
              ),
        title: Text(
          '${thread['counterpart']}',
          style: TextStyle(
            fontWeight: count > 0 ? FontWeight.w800 : FontWeight.w600,
          ),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (widget.api.isHousehold ||
                (target['title'] != null &&
                    target['title'] != thread['counterpart']))
              Text(
                '${target['title']}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            Text(
              last['hasImage'] == true
                  ? 'Hình ảnh'
                  : (last['text']?.toString() ?? ''),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            Text(
              calendarTime(last['createdAt']),
              style: Theme.of(context).textTheme.labelSmall,
            ),
          ],
        ),
        trailing: PopupMenuButton<String>(
          tooltip: 'Quản lý hội thoại',
          icon: Badge(
            isLabelVisible: count > 0 || marked,
            label: Text(
              marked && count == 0
                  ? '!'
                  : count > 99
                  ? '99+'
                  : '$count',
            ),
            child: const Icon(Icons.more_vert),
          ),
          onSelected: (action) async {
            if (action == 'hide') {
              await setFlag(hiddenKey, hidden, id);
            } else {
              await setFlag(unreadKey, unread, id);
            }
          },
          itemBuilder: (_) => [
            PopupMenuItem(
              value: 'unread',
              child: Text(
                marked ? 'Bỏ đánh dấu chưa đọc' : 'Đánh dấu chưa đọc',
              ),
            ),
            PopupMenuItem(
              value: 'hide',
              child: Text(showHidden ? 'Hiện lại hội thoại' : 'Ẩn hội thoại'),
            ),
          ],
        ),
        onTap: () async {
          if (unread.contains(id)) await setFlag(unreadKey, unread, id);
          if (!mounted || widget.api.epoch != epoch) return;
          await Navigator.of(context).push(
            MaterialPageRoute<void>(
              settings: const CustomerFocusRoute(),
              builder: (_) => ChatThreadPage(api: widget.api, id: id),
            ),
          );
          if (mounted && widget.api.epoch == epoch) setState(load);
        },
      ),
    );
  }
}

class _ChatPortrait extends StatelessWidget {
  const _ChatPortrait(this.api, this.data);
  final TourismApi api;
  final Json data;
  @override
  Widget build(BuildContext context) => ClipOval(
    child: SizedBox.square(
      dimension: 40,
      child: PublicCover(
        api: api,
        endpoint: '/public/households/${data['householdId']}/images',
        height: 40,
        fallback: const CircleAvatar(child: Icon(Icons.cottage_outlined)),
      ),
    ),
  );
}

class ChatThreadPage extends StatefulWidget {
  const ChatThreadPage({
    super.key,
    required this.api,
    required this.id,
    this.initialMessage,
  });
  final String? initialMessage;
  final TourismApi api;
  final String id;
  @override
  State<ChatThreadPage> createState() => _ChatThreadPageState();
}

class _ChatThreadPageState extends State<ChatThreadPage>
    with RefreshOnChanges<ChatThreadPage> {
  late final int epoch = widget.api.epoch;
  final input = TextEditingController();
  final scroll = ScrollController();
  final images = <String, Future<Json>>{};
  final messages = <String, Json>{};
  Json? thread;
  (String, String)? pendingText;
  (String, Uint8List)? pendingImage;
  String? readThrough;
  bool loading = false, sending = false, picking = false, hasOlder = false;
  Object? failure, sendFailure;
  String get path => '/chat/threads/${widget.id}';
  bool get current =>
      mounted && widget.api.epoch == epoch && widget.api.signedIn;
  List<Json> get ordered => messages.values.toList()
    ..sort(
      (a, b) =>
          BigInt.parse('${b['id']}').compareTo(BigInt.parse('${a['id']}')),
    );

  @override
  void initState() {
    super.initState();
    input.text = widget.initialMessage ?? '';
    scroll.addListener(checkRead);
    unawaited(load());
    watchChanges(widget.api, {'chat'}, load, ready: () => !loading);
  }

  @override
  void dispose() {
    scroll.dispose();
    input.dispose();
    super.dispose();
  }

  Future<void> load({bool older = false}) async {
    if (!current || loading) return;
    setState(() {
      loading = true;
      failure = null;
    });
    try {
      final data = await widget.api.request(
        'GET',
        path,
        query: {if (older && messages.isNotEmpty) 'before': ordered.last['id']},
      );
      if (!current) return;
      final rows = records(data['messages']);
      setState(() {
        thread = object(data['thread']);
        if (older || messages.isEmpty) hasOlder = data['hasOlder'] == true;
        for (final m in rows) {
          messages['${m['id']}'] = m;
        }
      });
      WidgetsBinding.instance.addPostFrameCallback((_) => checkRead());
    } catch (error) {
      if (current) setState(() => failure = error);
    } finally {
      if (current) setState(() => loading = false);
    }
  }

  void checkRead() {
    if (!current ||
        messages.isEmpty ||
        ModalRoute.of(context)?.isCurrent != true ||
        (scroll.hasClients && scroll.offset > 64)) {
      return;
    }
    final through = '${ordered.first['id']}';
    if (readThrough == through) return;
    readThrough = through;
    unawaited(markRead(through));
  }

  Future<void> markRead(String through) async {
    try {
      await widget.api.request(
        'POST',
        '$path/read',
        body: {'through': through},
      );
      await widget.api.refreshUnreadChat();
    } catch (_) {
      if (readThrough == through) readThrough = null;
    }
  }

  Future<void> choosePhoto() async {
    if (!current || sending || picking) return;
    setState(() {
      picking = true;
      sendFailure = null;
    });
    try {
      final file = await FilePicker.pickFile(
        type: FileType.custom,
        allowedExtensions: ['jpg', 'jpeg', 'png', 'webp'],
      );
      if (file == null || !current) return;
      const limit = 8 * 1024 * 1024;
      if (((await file.length()) ?? 0) > limit) {
        throw const ApiFailure('PAYLOAD_TOO_LARGE');
      }
      final bytes = await file.readAsBytes();
      if (!current) return;
      if (bytes.isEmpty) throw const ApiFailure('INVALID_IMAGE');
      if (bytes.length > limit) throw const ApiFailure('PAYLOAD_TOO_LARGE');
      setState(() => pendingImage = (bookingKey(bytes: 16), bytes));
    } catch (error) {
      if (current) setState(() => sendFailure = error);
    } finally {
      if (current) setState(() => picking = false);
    }
  }

  Future<void> send({bool photo = false}) async {
    if (!current || sending || picking) return;
    final text = input.text.trim();
    if (photo ? pendingImage == null : text.isEmpty) return;
    setState(() {
      sending = true;
      sendFailure = null;
    });
    try {
      Json data;
      if (photo) {
        final (key, bytes) = pendingImage!;
        data = await widget.api.request(
          'POST',
          '$path/images',
          query: {'key': key},
          bytes: bytes,
        );
      } else {
        if (pendingText?.$2 != text) {
          pendingText = (bookingKey(bytes: 16), text);
        }
        data = await widget.api.request(
          'POST',
          '$path/messages',
          body: {'key': pendingText!.$1, 'text': text},
        );
      }
      if (!current) return;
      final message = object(data['message']);
      setState(() {
        messages['${message['id']}'] = message;
        if (photo) {
          pendingImage = null;
        } else {
          pendingText = null;
          input.clear();
        }
      });
      if (scroll.hasClients) scroll.jumpTo(0);
      WidgetsBinding.instance.addPostFrameCallback((_) => checkRead());
    } catch (error) {
      if (current) setState(() => sendFailure = error);
    } finally {
      if (current) setState(() => sending = false);
    }
  }

  Future<void> openContext(Json target) async {
    final id = '${target['id']}';
    final host = thread?['perspective'] == 'HOUSEHOLD';
    final room = target['kind'] == 'ROOM';
    final page = switch (target['kind']) {
      'BOOKING' => BookingDetailPage(api: widget.api, id: id, host: host),
      'REQUEST' => CustomerRequestDetail(api: widget.api, id: id, host: host),
      'HOUSEHOLD' => PublicHouseholdPage(api: widget.api, id: id),
      'ROOM' || 'SERVICE' =>
        host
            ? ResourceDetail(
                api: widget.api,
                kind: room ? ResourceKind.room : ResourceKind.service,
                id: id,
              )
            : PublicDetail(
                api: widget.api,
                kind: room ? PublicKind.room : PublicKind.service,
                id: id,
              ),
      _ => null,
    };
    if (page == null) return;
    await Navigator.of(context)
        .push(MaterialPageRoute<void>(builder: (_) => page));
    if (current) await load();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      final target = object(thread?['context']);
      final rows = ordered;
      return Scaffold(
        backgroundColor: const Color(0xffeef4f1),
        appBar: AppBar(
          backgroundColor: Colors.white,
          surfaceTintColor: Colors.transparent,
          titleSpacing: 4,
          title: !widget.api.isHousehold && thread?['householdId'] != null
              ? InkWell(
                  onTap: () => Navigator.push(
                    context,
                    MaterialPageRoute(
                      settings: const CustomerFocusRoute(),
                      builder: (_) => PublicHouseholdPage(
                        api: widget.api,
                        id: thread!['householdId'].toString(),
                      ),
                    ),
                  ),
                  child: Row(
                    children: [
                      _ChatPortrait(widget.api, thread!),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          thread!['counterpart'].toString(),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                )
              : Text(thread?['counterpart']?.toString() ?? 'Tin nhắn'),
          actions: [
            IconButton(
              tooltip: 'Tải lại',
              onPressed: loading ? null : load,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: !current
            ? const Center(child: Text('Vui lòng đăng nhập lại.'))
            : SafeArea(
                child: Center(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: 760),
                    child: Column(
                      children: [
                        if (target.isNotEmpty &&
                            (widget.api.isHousehold ||
                                target['kind'] != 'HOUSEHOLD' ||
                                thread?['householdId'] == null ||
                                '${target['id']}' !=
                                    '${thread?['householdId']}'))
                          ListTile(
                            title: Text(
                              '${target['title']}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            leading: const Icon(Icons.link_outlined),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () => openContext(target),
                          ),
                        if (failure != null)
                          ErrorPanel(failure!, retry: () => load()),
                        if (thread == null && loading)
                          const LinearProgressIndicator(),
                        Expanded(
                          child: rows.isEmpty && thread != null
                              ? Center(
                                  child: Padding(
                                    padding: const EdgeInsets.all(20),
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          Icons.forum_outlined,
                                          size: 32,
                                          color: Theme.of(context)
                                              .colorScheme
                                              .primary,
                                        ),
                                        const SizedBox(height: 12),
                                        const Text(
                                          'Hãy gửi tin nhắn đầu tiên.',
                                        ),
                                      ],
                                    ),
                                  ),
                                )
                              : ListView.builder(
                                  controller: scroll,
                                  reverse: true,
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 8,
                                  ),
                                  itemCount: rows.length + (hasOlder ? 1 : 0),
                                  itemBuilder: (context, index) =>
                                      index == rows.length
                                      ? TextButton(
                                          onPressed: loading
                                              ? null
                                              : () => load(older: true),
                                          child: const Text('Xem tin cũ hơn'),
                                        )
                                      : _messageItem(rows, index),
                                ),
                        ),
                        if (sendFailure != null) ErrorPanel(sendFailure!),
                        if (pendingImage case final attachment?)
                          Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 5,
                            ),
                            child: Row(
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(8),
                                  child: Image.memory(
                                    attachment.$2,
                                    height: 44,
                                    width: 44,
                                    fit: BoxFit.cover,
                                    semanticLabel: 'Ảnh đã chọn',
                                    errorBuilder: (_, _, _) =>
                                        const SizedBox.square(
                                          dimension: 44,
                                          child: Icon(
                                            Icons.image_not_supported_outlined,
                                          ),
                                        ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    sendFailure == null
                                        ? 'Ảnh sẵn sàng để gửi'
                                        : 'Ảnh chưa gửi được',
                                  ),
                                ),
                                TextButton(
                                  onPressed: sending || picking
                                      ? null
                                      : () => send(photo: true),
                                  child: Text(
                                    sendFailure == null
                                        ? 'Gửi ảnh'
                                        : 'Gửi lại ảnh',
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Bỏ ảnh',
                                  onPressed: sending || picking
                                      ? null
                                      : () => setState(() {
                                          pendingImage = null;
                                          sendFailure = null;
                                        }),
                                  icon: const Icon(Icons.close),
                                ),
                              ],
                            ),
                          ),
                        if (thread != null)
                          Material(
                            color: Colors.white,
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                border: Border(
                                  top: BorderSide(
                                    color: Theme.of(context)
                                        .colorScheme
                                        .outlineVariant,
                                  ),
                                ),
                              ),
                              child: Padding(
                                padding: const EdgeInsets.fromLTRB(8, 9, 12, 9),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    IconButton(
                                      tooltip: 'Chọn ảnh',
                                      onPressed: sending || picking
                                          ? null
                                          : choosePhoto,
                                      icon: const Icon(
                                        Icons.add_photo_alternate_outlined,
                                      ),
                                    ),
                                    Expanded(
                                      child: TextField(
                                        controller: input,
                                        minLines: 1,
                                        maxLines: 4,
                                        maxLength: 4000,
                                        readOnly: sending,
                                        decoration: const InputDecoration(
                                          hintText: 'Viết tin nhắn',
                                          counterText: '',
                                          filled: true,
                                          fillColor: Color(0xfff1f5f3),
                                          contentPadding: EdgeInsets.symmetric(
                                            horizontal: 15,
                                            vertical: 12,
                                          ),
                                          border: OutlineInputBorder(
                                            borderRadius: BorderRadius.all(
                                              Radius.circular(18),
                                            ),
                                            borderSide: BorderSide.none,
                                          ),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    ListenableBuilder(
                                      listenable: input,
                                      builder: (context, _) => IconButton.filled(
                                        tooltip: 'Gửi tin nhắn',
                                        onPressed:
                                            sending ||
                                                picking ||
                                                input.text.trim().isEmpty
                                            ? null
                                            : () => send(),
                                        icon: sending
                                            ? const SizedBox.square(
                                                dimension: 19,
                                                child:
                                                    CircularProgressIndicator(
                                                      strokeWidth: 2,
                                                    ),
                                              )
                                            : const Icon(
                                                Icons.send_rounded,
                                                size: 20,
                                              ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
      );
    },
  );

  String _messageDate(Json message) {
    if (message['createdAt'] == null) return '';
    return calendarTime(message['createdAt']).split(' ').first;
  }

  Widget _messageItem(List<Json> rows, int index) {
    final message = rows[index];
    final day = _messageDate(message);
    final showDate =
        day.isNotEmpty &&
        (index == rows.length - 1 || _messageDate(rows[index + 1]) != day);
    return Column(
      children: [
        if (showDate)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Center(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: const Color(0xffe0ebe5),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 5,
                  ),
                  child: Text(
                    day,
                    style: Theme.of(context).textTheme.labelMedium,
                  ),
                ),
              ),
            ),
          ),
        _bubble(message),
      ],
    );
  }

  Widget _bubble(Json message) {
    final own = '${message['senderId']}' == '${widget.api.user?['id']}';
    final time = message['createdAt'] == null
        ? ''
        : calendarTime(message['createdAt']).split(' ').last;
    final colors = Theme.of(context).colorScheme;
    return Align(
      alignment: own ? Alignment.centerRight : Alignment.centerLeft,
      child: LayoutBuilder(
        builder: (context, constraints) => Container(
          margin: const EdgeInsets.only(bottom: 8),
          constraints: BoxConstraints(maxWidth: constraints.maxWidth * .83),
          padding: const EdgeInsets.fromLTRB(13, 10, 13, 7),
          decoration: BoxDecoration(
            color: own ? colors.primaryContainer : Colors.white,
            border: Border.all(
              color: own ? Colors.transparent : colors.outlineVariant,
            ),
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(17),
              topRight: const Radius.circular(17),
              bottomLeft: Radius.circular(own ? 17 : 5),
              bottomRight: Radius.circular(own ? 5 : 17),
            ),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (message['hasImage'] == true)
                _photo('${message['id']}')
              else
                SelectionArea(
                  child: Text(
                    message['text']?.toString() ?? '',
                    style: TextStyle(
                      color: own ? colors.onPrimaryContainer : colors.onSurface,
                    ),
                  ),
                ),
              if (time.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    time,
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: own
                          ? colors.onPrimaryContainer
                          : colors.onSurfaceVariant,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _photo(String messageId) => FutureBuilder<Json>(
    future: images.putIfAbsent(
      messageId,
      () => widget.api.request('GET', '$path/images/$messageId', binary: true),
    ),
    builder: (context, snapshot) {
      if (snapshot.hasError) {
        return TextButton(
          onPressed: () => setState(() => images.remove(messageId)),
          child: const Text('Tải lại ảnh'),
        );
      }
      final bytes = snapshot.data?['bytes'];
      return bytes is Uint8List
          ? Image.memory(
              bytes,
              height: 144,
              fit: BoxFit.contain,
              semanticLabel: 'Ảnh trong tin nhắn',
            )
          : const SizedBox(
              width: 144,
              height: 100,
              child: Center(child: CircularProgressIndicator()),
            );
    },
  );
}
