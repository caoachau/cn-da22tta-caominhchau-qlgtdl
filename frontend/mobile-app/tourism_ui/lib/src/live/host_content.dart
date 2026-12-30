import 'package:flutter/material.dart';

import 'api.dart';
import 'common.dart';
import 'realtime.dart';

const _articles = '/households/me/articles';
const _kinds = {
  'CULTURE': 'Văn hóa địa phương',
  'PLACE_STORY': 'Câu chuyện điểm đến',
  'PRODUCT_ORIGIN': 'Nguồn gốc sản phẩm',
  'EXPERIENCE_GUIDE': 'Hướng dẫn trải nghiệm',
};

Future<void> openPasswordChange(BuildContext context, TourismApi api) async {
  final result = await Navigator.of(context).push<Json>(
    MaterialPageRoute(
      builder: (_) => DataForm(
        api: api,
        title: 'Đổi mật khẩu',
        action: 'Đổi mật khẩu',
        fields: const [
          FieldSpec(
            'currentPassword',
            'Mật khẩu hiện tại',
            kind: InputKind.password,
            required: true,
            maxLength: 128,
          ),
          FieldSpec(
            'newPassword',
            'Mật khẩu mới',
            kind: InputKind.password,
            required: true,
            minLength: 15,
            maxLength: 128,
            hint: 'Từ 15 đến 128 ký tự.',
          ),
          FieldSpec(
            'confirmPassword',
            'Nhập lại mật khẩu mới',
            kind: InputKind.password,
            required: true,
            maxLength: 128,
          ),
        ],
        validatePayload: (data) =>
            data['newPassword'] != data['confirmPassword']
            ? 'Hai mật khẩu mới chưa giống nhau.'
            : data['newPassword'] == data['currentPassword']
            ? 'Mật khẩu mới cần khác mật khẩu hiện tại.'
            : null,
        save: (data) => api.request(
          'POST',
          '/auth/me/password',
          body: {
            'currentPassword': data['currentPassword'],
            'newPassword': data['newPassword'],
          },
        ),
      ),
    ),
  );
  if (result != null && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Đã đổi mật khẩu và đăng xuất các phiên khác.'),
      ),
    );
  }
}

class HostSettingsPage extends StatefulWidget {
  const HostSettingsPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<HostSettingsPage> createState() => _HostSettingsPageState();
}

class _HostSettingsPageState extends State<HostSettingsPage> {
  late Future<void> settings = widget.api.loadBadgePreferences();
  bool busy = false;

  Future<void> save({bool? chat, bool? notifications}) async {
    setState(() => busy = true);
    try {
      await widget.api.loadBadgePreferences(
        update: {
          'chatBadge': chat ?? widget.api.showChatBadge,
          'notificationBadge':
              notifications ?? widget.api.showNotificationBadge,
        },
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(displayError(error))));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Cài đặt tài khoản')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            leading: const Icon(Icons.lock_outlined),
            title: const Text('Đổi mật khẩu'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => openPasswordChange(context, widget.api),
          ),
        ),
        const SizedBox(height: 12),
        FutureBuilder<void>(
          future: settings,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return ErrorPanel(
                snapshot.error!,
                retry: () => setState(
                  () => settings = widget.api.loadBadgePreferences(),
                ),
              );
            }
            if (snapshot.connectionState != ConnectionState.done) {
              return const LinearProgressIndicator();
            }
            return Card(
              child: Column(
                children: [
                  SwitchListTile(
                    title: const Text('Số tin nhắn chưa đọc'),
                    subtitle: const Text(
                      'Hiển thị số màu đỏ trên biểu tượng tin nhắn',
                    ),
                    value: widget.api.showChatBadge,
                    onChanged: busy ? null : (value) => save(chat: value),
                  ),
                  const Divider(height: 1),
                  SwitchListTile(
                    title: const Text('Số thông báo chưa đọc'),
                    subtitle: const Text(
                      'Hiển thị số màu đỏ trên biểu tượng chuông',
                    ),
                    value: widget.api.showNotificationBadge,
                    onChanged: busy
                        ? null
                        : (value) => save(notifications: value),
                  ),
                ],
              ),
            );
          },
        ),
      ],
    ),
  );
}

class HostArticlesPage extends StatefulWidget {
  const HostArticlesPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<HostArticlesPage> createState() => _HostArticlesPageState();
}

class _HostArticlesPageState extends State<HostArticlesPage>
    with RefreshOnChanges<HostArticlesPage> {
  int page = 1;
  late Future<Json> future;

  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'articles'}, () async {
      setState(load);
      await future;
    });
  }

  void load() =>
      future = widget.api.request('GET', _articles, query: {'page': page});

  Future<void> create() async {
    final saved = await _editArticle(context, widget.api);
    if (saved == null || !mounted) return;
    await open('${object(saved['article'])['id']}');
  }

  Future<void> open(String id) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => HostArticlePage(api: widget.api, id: id),
      ),
    );
    if (mounted) setState(load);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Bài viết địa phương'),
      actions: [
        IconButton(
          tooltip: 'Tải lại bài viết',
          onPressed: () => setState(load),
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        FilledButton.icon(
          onPressed: create,
          icon: const Icon(Icons.edit_outlined),
          label: const Text('Soạn bài viết'),
        ),
        const SizedBox(height: 12),
        FutureBuilder<Json>(
          future: future,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              return ErrorPanel(snapshot.error!, retry: () => setState(load));
            }
            if (!snapshot.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final data = snapshot.data!, rows = records(data['items']);
            return Column(
              children: [
                if (rows.isEmpty)
                  const EmptyPanel('Hộ chưa soạn bài viết nào.'),
                for (final article in rows)
                  Card(
                    child: ListTile(
                      leading: const Icon(Icons.article_outlined),
                      title: Text('${article['title']}'),
                      subtitle: Text(
                        '${_kinds[article['kind']] ?? 'Bài viết'} · ${label(article['status'])}',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => open('${article['id']}'),
                    ),
                  ),
                PageButtons(
                  page: page,
                  total: (data['total'] as num?)?.toInt() ?? 0,
                  onPage: (value) => setState(() {
                    page = value;
                    load();
                  }),
                ),
              ],
            );
          },
        ),
      ],
    ),
  );
}

class HostArticlePage extends StatefulWidget {
  const HostArticlePage({super.key, required this.api, required this.id});
  final TourismApi api;
  final String id;
  @override
  State<HostArticlePage> createState() => _HostArticlePageState();
}

class _HostArticlePageState extends State<HostArticlePage>
    with RefreshOnChanges<HostArticlePage> {
  late Future<Json> future;
  bool busy = false;
  String get path => '$_articles/${widget.id}';
  @override
  void initState() {
    super.initState();
    load();
    watchChanges(widget.api, {'articles', 'profiles'}, () async {
      setState(load);
      await future;
    });
  }

  void load() => future = widget.api.request('GET', path);

  Future<void> changeVisibility(Json article) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await widget.api.request('PATCH', '$path/visibility', body: {
        'expectedToken': article['token'],
        'visibility': article['visibility'] == 'VISIBLE' ? 'HIDDEN' : 'VISIBLE',
      });
      if (mounted) setState(load);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(displayError(error))),
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> submit(Json article) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Công khai bài viết?'),
        content: Text(
          '${article['title']}\nKhách có thể xem bài viết sau khi công khai.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Công khai'),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted || busy) return;
    setState(() => busy = true);
    try {
      await widget.api.request(
        'POST',
        '$path/submit',
        body: {'expectedToken': article['token']},
      );
      if (mounted) setState(load);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(displayError(error))));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Xem bài viết')),
    body: FutureBuilder<Json>(
      future: future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Padding(
            padding: const EdgeInsets.all(16),
            child: ErrorPanel(snapshot.error!, retry: () => setState(load)),
          );
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final article = object(snapshot.data!['article']);
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Wrap(
              spacing: 8,
              children: [
                StatusBadge(article['status']),
                Text(_kinds[article['kind']] ?? 'Bài viết'),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              '${article['title']}',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 12),
            Text('${article['body']}', style: const TextStyle(height: 1.6)),
            const SizedBox(height: 18),
            if (article['reviewNote'] != null)
              Notice('${article['reviewNote']}'),
            if (article['publishedRevisionId'] != null &&
                article['publishedRevisionId'] != article['revisionId'])
              const Notice(
                'Bản đã duyệt vẫn hiển thị trong khi bản mới được chuẩn bị.',
              ),
            if (article['archivedAt'] == null && article['status'] != 'PENDING')
              OutlinedButton(
                onPressed: busy
                    ? null
                    : () async {
                        if (await _editArticle(context, widget.api, article) !=
                                null &&
                            mounted) {
                          setState(load);
                        }
                      },
                child: const Text('Chỉnh nội dung'),
              ),
            if (article['archivedAt'] == null && ['DRAFT', 'PENDING'].contains(article['status']))
              FilledButton(
                onPressed: busy ? null : () => submit(article),
                child: const Text('Công khai bài viết'),
              ),
            if (article['archivedAt'] == null && article['publishedRevisionId'] != null)
              OutlinedButton(
                onPressed: busy ? null : () => changeVisibility(article),
                child: Text(article['visibility'] == 'VISIBLE' ? 'Ẩn bài viết' : 'Hiện bài viết'),
              ),
          ],
        );
      },
    ),
  );
}

Future<Json?> _editArticle(
  BuildContext context,
  TourismApi api, [
  Json? article,
]) => Navigator.of(context).push<Json>(
  MaterialPageRoute(
    builder: (_) => DataForm(
      api: api,
      title: article == null ? 'Soạn bài viết' : 'Chỉnh bài viết',
      action: 'Tiếp tục',
      initial: article ?? {'kind': 'CULTURE'},
      fields: [
        FieldSpec(
          'kind',
          'Loại bài viết',
          kind: InputKind.choice,
          choices: _kinds,
          required: true,
          readOnly: article?['publishedRevisionId'] != null,
        ),
        const FieldSpec('title', 'Tiêu đề', required: true, maxLength: 200),
        const FieldSpec(
          'body',
          'Nội dung bài viết',
          kind: InputKind.paragraph,
          required: true,
          minLength: 20,
          maxLength: 20000,
        ),
      ],
      save: (data) => article == null
          ? api.request('POST', _articles, body: data)
          : api.request(
              'PATCH',
              '$_articles/${article['id']}',
              body: {...data, 'expectedToken': article['token']},
            ),
    ),
  ),
);
