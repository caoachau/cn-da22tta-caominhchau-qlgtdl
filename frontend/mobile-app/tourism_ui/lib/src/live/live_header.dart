part of 'app.dart';

enum _HeaderAction {
  search,
  households,
  saved,
  cart,
  notifications,
  trips,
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
    required this.onHome,
    required this.onAction,
  });

  final TourismApi api;
  final bool host;
  final String hostTitle;
  final String? hostAvatarUrl;
  final VoidCallback onHome;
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
          (
            _HeaderAction.trips,
            Icons.event_available_outlined,
            'Chuyến đi của tôi',
          ),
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
        color: Colors.white,
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.only(left: 16, right: 6),
            child: Row(
              children: [
                Expanded(
                  child: Semantics(
                    headingLevel: 1,
                    child: Text(
                      hostTitle,
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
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
    final showBrandIcon = MediaQuery.sizeOf(context).width >= 305;
    return Material(
      color: Colors.white,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          border: Border(bottom: BorderSide(color: uiBorder)),
        ),
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 8, 0),
            child: Row(
              children: [
                Expanded(
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: Tooltip(
                      message: host ? 'Về Việc cần làm' : 'Về trang Khám phá',
                      child: InkWell(
                        onTap: onHome,
                        borderRadius: BorderRadius.circular(12),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (showBrandIcon) ...[
                                DecoratedBox(
                                  decoration: BoxDecoration(
                                    color: uiMint,
                                    borderRadius: BorderRadius.circular(11),
                                  ),
                                  child: Padding(
                                    padding: const EdgeInsets.all(7),
                                    child: Icon(
                                      Icons.eco_outlined,
                                      color: uiGreen,
                                      size: 21,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                              ],
                              Flexible(
                                child: Text(
                                  'nếp.',
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: uiGreen,
                                    fontSize: 23,
                                    letterSpacing: -1,
                                    height: 1.15,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                if (!host) ...[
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
