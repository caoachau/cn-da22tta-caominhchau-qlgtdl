part of 'app.dart';

class _CustomerCartButton extends StatelessWidget {
  const _CustomerCartButton(this.api);
  final TourismApi api;
  @override
  Widget build(BuildContext context) {
    final shell = context.findAncestorStateOfType<_LiveShellState>();
    if (shell == null || shell.showingHost) return const SizedBox.shrink();
    return ListenableBuilder(
      listenable: api,
      builder: (context, _) {
        final count = api.bookingCart.length;
        return _HeaderIcon(
          icon: Icons.shopping_bag_outlined,
          label: count == 0 ? 'Mở giỏ đặt chỗ' : 'Mở giỏ đặt chỗ, $count mục',
          count: count,
          onPressed: () => shell.headerAction(_HeaderAction.cart),
        );
      },
    );
  }
}

enum _HeaderAction {
  search,
  households,
  saved,
  cart,
  notifications,
  requests,
  chat,
  account,
  signIn,
  register,
}

typedef _HeaderLink = (_HeaderAction, IconData, String);

class _LiveHeader extends StatelessWidget implements PreferredSizeWidget {
  const _LiveHeader({
    required this.api,
    required this.host,
    required this.hostTitle,
    required this.hostAvatarUrl,
    required this.onAction,
  });

  final TourismApi api;
  final bool host;
  final String hostTitle;
  final String? hostAvatarUrl;
  final ValueChanged<_HeaderAction> onAction;

  @override
  Size get preferredSize => const Size.fromHeight(58);

  Future<void> showLinks(
    BuildContext context, {
    required String title,
    required List<_HeaderLink> links,
  }) async {
    final epoch = api.epoch;
    final action = await showModalBottomSheet<_HeaderAction>(
      context: context,
      useRootNavigator: true,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      constraints: const BoxConstraints(maxWidth: 430),
      builder: (context) => SafeArea(
        top: false,
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(context).height * .72,
          ),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                  child: Text(
                    title,
                    style: Theme.of(context).textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
                for (final (target, icon, text) in links)
                  ListTile(
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                    leading: Icon(icon, color: uiGreen),
                    title: Text(text),
                    trailing: const Icon(Icons.chevron_right, color: uiMuted),
                    onTap: () => Navigator.pop(context, target),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
    if (action != null && context.mounted && api.epoch == epoch) {
      onAction(action);
    }
  }

  void accountMenu(BuildContext context) {
    final title = api.user?['displayName'];
    showLinks(
      context,
      title: title is String && title.trim().isNotEmpty ? title : 'Tài khoản',
      links: [
        if (!host) ...const [
          (_HeaderAction.saved, Icons.favorite_border, 'Địa điểm đã lưu'),
          (_HeaderAction.households, Icons.cottage_outlined, 'Tìm hộ dân'),
        ],
        if (api.signedIn && !host) ...const [
          (_HeaderAction.requests, Icons.forum_outlined, 'Yêu cầu đã gửi'),
        ],
        if (api.signedIn)
          (
            _HeaderAction.account,
            Icons.manage_accounts_outlined,
            'Hồ sơ của tôi',
          )
        else ...const [
          (_HeaderAction.signIn, Icons.login, 'Đăng nhập'),
          (_HeaderAction.register, Icons.person_add_alt, 'Tạo tài khoản'),
        ],
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final notifications = api.showNotificationBadge
        ? api.unreadNotifications
        : 0;
    final chat = api.showChatBadge ? api.unreadChat : 0;
    final cart = api.bookingCart.length;
    if (host && api.isHousehold) {
      return Material(
        color: Theme.of(context).scaffoldBackgroundColor,
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.only(left: 16, right: 6),
            child: Row(
              children: [
                Expanded(
                  child: Semantics(
                    headingLevel: 1,
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          hostTitle,
                          style: const TextStyle(
                            color: hostInk,
                            fontSize: 22,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                _HeaderIcon(
                  icon: Icons.chat_bubble_outline_rounded,
                  label: chat == 0 ? 'Tin nhắn' : 'Tin nhắn, $chat chưa đọc',
                  count: chat,
                  onPressed: () => onAction(_HeaderAction.chat),
                ),
                IconButton(
                  tooltip: 'Tải lại dữ liệu',
                  onPressed: api.reloadData,
                  icon: const Icon(Icons.refresh_rounded),
                ),
                _HeaderIcon(
                  icon: Icons.notifications_none_rounded,
                  label: notifications == 0
                      ? 'Mở thông báo'
                      : 'Mở thông báo, $notifications chưa đọc',
                  count: notifications,
                  onPressed: () => onAction(_HeaderAction.notifications),
                ),
                IconButton(
                  tooltip: 'Hồ sơ của tôi',
                  onPressed: () => onAction(_HeaderAction.account),
                  icon: hostAvatarUrl == null
                      ? _InitialAvatar(
                          api.user?['displayName']?.toString() ?? '',
                          size: 32,
                        )
                      : ClipOval(
                          child: ApiPhoto(
                            api: api,
                            url: hostAvatarUrl!,
                            width: 32,
                            height: 32,
                            label: 'Ảnh đại diện',
                          ),
                        ),
                ),
              ],
            ),
          ),
        ),
      );
    }
    final shell = context.findAncestorStateOfType<_LiveShellState>();
    return Material(
      color: Colors.white,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: uiBorder)),
        ),
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: MediaQuery.sizeOf(context).width < 360
                ? const EdgeInsets.only(left: 8)
                : const EdgeInsets.fromLTRB(12, 0, 8, 0),
            child: Row(
              children: [
                if (!host && shell != null)
                  Expanded(
                    child: ValueListenableBuilder<String>(
                      valueListenable: shell.provinceLabel,
                      builder: (context, label, _) => TextButton(
                        style: TextButton.styleFrom(
                          alignment: Alignment.centerLeft,
                          padding: const EdgeInsets.symmetric(horizontal: 3),
                        ),
                        onPressed: () =>
                            shell.catalogKey.currentState?.chooseLocality(),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const CircleAvatar(
                              radius: 14,
                              backgroundColor: Color(0xffe9f9f2),
                              child: Icon(
                                Icons.location_on_rounded,
                                size: 18,
                                color: Color(0xff06946d),
                              ),
                            ),
                            const SizedBox(width: 7),
                            Flexible(
                              child: Text(
                                label,
                                overflow: TextOverflow.ellipsis,
                                maxLines: 2,
                                textAlign: TextAlign.left,
                                style: TextStyle(
                                  height: 1.2,
                                  fontSize:
                                      MediaQuery.sizeOf(context).width < 360
                                      ? 14
                                      : 15,
                                  fontWeight: FontWeight.w600,
                                  color: _customerInk,
                                ),
                              ),
                            ),
                            const Icon(
                              Icons.keyboard_arrow_down_rounded,
                              size: 16,
                              color: _customerMuted,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                if (!host) ...[
                  if (shell != null)
                    IconButton(
                      tooltip: 'Bản đồ',
                      icon: const Icon(
                        Icons.map_outlined,
                        color: _customerGreen,
                        size: 22,
                      ),
                      onPressed: () => shell.catalogKey.currentState?.openMap(),
                    ),
                  _HeaderIcon(
                    icon: Icons.shopping_bag_outlined,
                    label: cart == 0
                        ? 'Mở giỏ đặt chỗ'
                        : 'Mở giỏ đặt chỗ, $cart mục',
                    count: cart,
                    onPressed: () => onAction(_HeaderAction.cart),
                  ),
                ],
                if (!host)
                  _HeaderIcon(
                    icon: Icons.notifications_none_rounded,
                    label: notifications == 0
                        ? 'Mở thông báo'
                        : 'Mở thông báo, $notifications chưa đọc',
                    count: notifications,
                    onPressed: () => onAction(_HeaderAction.notifications),
                  ),
                if (host)
                  _HeaderIcon(
                    icon: Icons.account_circle_outlined,
                    label: 'Tài khoản và lối tắt',
                    onPressed: () => accountMenu(context),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _HeaderIcon extends StatelessWidget {
  const _HeaderIcon({
    required this.icon,
    required this.label,
    required this.onPressed,
    this.count = 0,
  });

  final IconData icon;
  final String label;
  final int count;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: label,
    onPressed: onPressed,
    constraints: const BoxConstraints.tightFor(width: 48, height: 48),
    padding: EdgeInsets.zero,
    color: uiGreen,
    icon: Badge(
      isLabelVisible: count > 0,
      backgroundColor: const Color(0xFFB42431),
      offset: const Offset(6, -4),
      label: ExcludeSemantics(child: Text(count > 99 ? '99+' : '$count')),
      child: Icon(icon, size: 23),
    ),
  );
}
