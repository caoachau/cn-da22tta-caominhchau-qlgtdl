import 'dart:async';

import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart' show PointerDeviceKind;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data.dart' show money, dateText;
import '../motion.dart';
import '../theme.dart';
import '../widgets.dart' show Photo;
import 'api.dart';
import 'authentication.dart' show CustomerSignIn;
import 'common.dart';
import 'definitions.dart';
import 'host_chat.dart';
import 'host_business.dart';
import 'host_daybook.dart';
import 'host_cooperation.dart';
import 'host_vouchers.dart';
import 'host_content.dart';
import 'management.dart';
import 'media.dart';
import 'calendar.dart';
import 'bookings.dart';
import 'customer_support.dart';
import 'public_share_native.dart'
    if (dart.library.js_interop) 'public_share_web.dart';
import 'requests.dart';
import 'offline_booking.dart';
import 'realtime.dart';

import 'package:url_launcher/url_launcher.dart';

part 'reference_widgets.dart';
part 'customer_art.dart';
part 'discovery_pages.dart';
part 'detail_booking_pages.dart';
part 'account_pages.dart';
part 'map_page.dart';
part 'customer_pages.dart';
part 'product_checkout.dart';
part 'live_header.dart';
part 'host_workspace.dart';
part 'host_start_guide.dart';
part 'customer_workspace.dart';

class ProvinceLocator extends InheritedWidget {
  const ProvinceLocator({
    super.key,
    required this.locate,
    required super.child,
  });
  final Future<String?> Function(bool request) locate;
  @override
  bool updateShouldNotify(ProvinceLocator oldWidget) =>
      locate != oldWidget.locate;
}

class ConnectedTourismApp extends StatefulWidget {
  const ConnectedTourismApp({super.key, this.initialHost = false, this.api});
  final bool initialHost;
  final TourismApi? api;
  @override
  State<ConnectedTourismApp> createState() => _ConnectedTourismAppState();
}

class _ConnectedTourismAppState extends State<ConnectedTourismApp> {
  late final TourismApi api = widget.api ?? TourismApi();
  @override
  void initState() {
    super.initState();
    if (api.restoring) api.restore();
    api.saved.load().catchError((Object _) {});
  }

  @override
  void dispose() {
    if (widget.api == null) api.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'nếp. | Du lịch cộng đồng',
    debugShowCheckedModeBanner: false,
    theme: referenceTheme(),
    onGenerateRoute: publicRoute,
    onGenerateInitialRoutes: (name) => [
      publicRoute(RouteSettings(name: name)) ??
          MaterialPageRoute<void>(
            settings: const RouteSettings(name: '/'),
            builder: (_) => shell(),
          ),
    ],
    locale: const Locale('vi'),
    supportedLocales: const [Locale('vi')],
    localizationsDelegates: const [
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    builder: (context, child) => ListenableBuilder(
      listenable: api,
      child: child,
      builder: (context, child) {
        final host = api.signedIn ? api.isHousehold : widget.initialHost;
        final width = MediaQuery.sizeOf(context).width;
        final contentWidth = math.min(width, host ? 430.0 : 1180.0);
        final theme = host
            ? Theme.of(context)
            : _customerTheme(Theme.of(context));
        return ColoredBox(
          color: host ? const Color(0xFFE7ECEB) : _customerCanvas,
          child: Align(
            alignment: Alignment.topCenter,
            child: SizedBox(
              width: contentWidth,
              child: Theme(
                data: theme,
                child: MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    size: Size(contentWidth, MediaQuery.sizeOf(context).height),
                  ),
                  child: !host && const bool.fromEnvironment('DEMO_CATALOG')
                      ? Column(
                          children: [
                            const Material(
                              color: Color(0xFFF8EDD8),
                              child: SafeArea(
                                bottom: false,
                                child: Padding(
                                  padding: EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 5,
                                  ),
                                  child: SizedBox(
                                    width: double.infinity,
                                    child: Text(
                                      'Bản trình diễn · Hồ sơ, giá và thanh toán Mock',
                                      textAlign: TextAlign.center,
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: Color(0xFF6E431E),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            Expanded(child: child!),
                          ],
                        )
                      : child!,
                ),
              ),
            ),
          ),
        );
      },
    ),
    routes: {'/': (_) => shell()},
  );

  Route<void>? publicRoute(RouteSettings settings) {
    final target = parsePublicPath(settings.name ?? '');
    if (target == null) return null;
    return MaterialPageRoute<void>(
      settings: settings,
      builder: (_) => shell(publicTarget: target),
    );
  }

  Widget shell({Map<String, String>? publicTarget}) => ListenableBuilder(
    listenable: api,
    builder: (context, _) {
      if (api.restoring) {
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      }
      return LiveShell(
        api: api,
        initialHost: publicTarget == null && widget.initialHost,
        publicTarget: publicTarget,
      );
    },
  );
}

class LiveShell extends StatefulWidget {
  const LiveShell({
    super.key,
    required this.api,
    this.initialHost = false,
    this.publicTarget,
  });
  final TourismApi api;
  final bool initialHost;
  final Map<String, String>? publicTarget;
  @override
  State<LiveShell> createState() => _LiveShellState();
}

class _LiveShellState extends State<LiveShell>
    with WidgetsBindingObserver, RefreshOnChanges<LiveShell> {
  final catalogKey = GlobalKey<_PublicCatalogState>();
  final provinceLabel = ValueNotifier<String>('Vị trí của bạn');
  final hostTab = ValueNotifier<int>(0);
  final hostOrdersFocus = ValueNotifier<String?>(null);
  int hostActionCount = 0;
  final customerTab = ValueNotifier<int>(0);
  final customerTrips = GlobalKey<_CustomerTripsState>();

  Future<void> openTrips(_TripGroup group) async {
    await select(2);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && customerTab.value == 2)
        customerTrips.currentState?.openGroup(group);
    });
  }

  final hostNavigator = GlobalKey<NavigatorState>();
  late final hostRoutes = _HostRouteObserver((inDetail) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && hostDetailOpen != inDetail) {
        setState(() => hostDetailOpen = inDetail);
      }
    });
  }, pagesOnly: true);
  bool hostDetailOpen = false;
  String? hostAvatarUrl;
  int? hostAvatarEpoch;
  final customerNavigator = GlobalKey<NavigatorState>();
  late final _HostRouteObserver customerRoutes = _HostRouteObserver((inDetail) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) {
        setState(() {
          customerDetailOpen = inDetail;
          customerFocus =
              inDetail &&
              customerRoutes.topRoute?.settings is CustomerFocusRoute;
        });
      }
    });
  }, pagesOnly: true);
  bool customerDetailOpen = false;
  bool customerFocus = false;
  final headerRoutes = <_HeaderAction, Route<void>>{};
  Timer? unreadTimer, notificationTimer;
  late final StreamSubscription<Set<String>> identityChanges;
  int? changesSession;
  bool changesSignedIn = false;
  int? unreadSession, notificationSession;
  bool openedPublicTarget = false;

  // Once authenticated, the backend role is the only source of truth. The
  // URL/application used to sign in must never override account permissions.
  bool get showingHost =>
      widget.api.signedIn ? widget.api.isHousehold : widget.initialHost;
  NavigatorState? get activeNavigator =>
      (showingHost ? hostNavigator : customerNavigator).currentState;

  bool allowNavigation() {
    final route = (showingHost ? hostRoutes : customerRoutes).topRoute;
    if (route == null ||
        route.isFirst ||
        route.popDisposition != RoutePopDisposition.doNotPop) {
      return true;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          showingHost
              ? 'Hãy hoàn tất thao tác hoặc bấm quay lại trước khi chuyển mục.'
              : 'Vui lòng chờ thao tác hiện tại hoàn tất.',
        ),
      ),
    );
    return false;
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.api.addListener(apiChanged);
    connectChanges();
    identityChanges = widget.api.changes.listen((topics) {
      if (widget.api.isHousehold &&
          (topics.contains('profiles') || topics.contains('*'))) {
        unawaited(refreshHostAvatar());
      }
      if (widget.api.signedIn &&
          (topics.contains('identity') || topics.contains('*'))) {
        unawaited(widget.api.currentUser().catchError((Object _) {}));
      }
    });
    watchChanges(widget.api, {'notifications', 'exchanges', 'chat'}, () async {
      if (!widget.api.signedIn) return;
      await Future.wait([
        widget.api.refreshUnreadExchanges(),
        widget.api.refreshUnreadNotifications(),
        widget.api.refreshUnreadChat(),
      ]);
    });
    refreshUnreadOnSignIn();
    unreadTimer = Timer.periodic(const Duration(seconds: 8), (_) {
      unawaited(widget.api.refreshUnreadExchanges());
    });
    notificationTimer = Timer.periodic(const Duration(seconds: 24), (_) {
      unawaited(widget.api.refreshUnreadNotifications());
      unawaited(widget.api.refreshUnreadChat());
    });
  }

  void apiChanged() {
    connectChanges();
    if (notificationSession != null && !widget.api.signedIn) {
      final epoch = widget.api.epoch;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || widget.api.epoch != epoch || widget.api.signedIn) {
          return;
        }
        hostNavigator.currentState?.popUntil((route) => route.isFirst);
        customerNavigator.currentState?.popUntil((route) => route.isFirst);
        setState(() {
          hostTab.value = 0;
          hostOrdersFocus.value = null;
          hostActionCount = 0;
          customerTab.value = 0;
        });
      });
    }
    setState(() {});
    refreshUnreadOnSignIn();
  }

  void connectChanges() {
    final api = widget.api;
    if (changesSession != api.epoch || changesSignedIn != api.signedIn) {
      changesSession = api.epoch;
      changesSignedIn = api.signedIn;
      api.stopChanges();
    }
    api.startChanges();
  }

  void refreshUnreadOnSignIn() {
    final memberSession = widget.api.signedIn ? widget.api.epoch : null;
    if (memberSession != notificationSession) {
      notificationSession = memberSession;
      if (memberSession != null) {
        unawaited(widget.api.refreshUnreadNotifications());
        unawaited(widget.api.refreshUnreadChat());
      }
    }
    final session = widget.api.isHousehold ? widget.api.epoch : null;
    if (session == unreadSession) return;
    unreadSession = session;
    if (session != null) {
      unawaited(widget.api.refreshUnreadExchanges());
      unawaited(widget.api.loadBadgePreferences().catchError((Object _) {}));
      unawaited(refreshHostAvatar());
    }
  }

  Future<void> refreshHostAvatar() async {
    final epoch = widget.api.epoch;
    try {
      final data = await widget.api.request('GET', '/households/me');
      if (!mounted || widget.api.epoch != epoch || !widget.api.isHousehold) {
        return;
      }
      final url =
          (object(data['profile'])['avatarUrl'] ??
                  object(data['publishedProfile'])['avatarUrl'])
              as String?;
      if (url != hostAvatarUrl || hostAvatarEpoch != epoch) {
        setState(() {
          hostAvatarUrl = url;
          hostAvatarEpoch = epoch;
        });
      }
    } on ApiFailure {
      // The header can show initials if the household picture is unavailable.
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    widget.api.removeListener(apiChanged);
    widget.api.stopChanges();
    unawaited(identityChanges.cancel());
    unreadTimer?.cancel();
    notificationTimer?.cancel();
    hostTab.dispose();
    hostOrdersFocus.dispose();
    provinceLabel.dispose();
    customerTab.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      widget.api.stopChanges();
      connectChanges();
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.hidden) {
      widget.api.stopChanges();
    }
    if (state == AppLifecycleState.resumed && widget.api.signedIn) {
      widget.api.currentUser().catchError((Object _) {});
      unawaited(widget.api.refreshUnreadExchanges());
      unawaited(widget.api.refreshUnreadNotifications());
    }
  }

  Future<void> select(int value) async {
    if (!allowNavigation()) return;
    final host = showingHost;
    if (!widget.api.signedIn && host) {
      final navigator = activeNavigator;
      if (navigator == null) return;
      await openAuthentication(navigator.context, widget.api);
      if (!widget.api.signedIn || showingHost != host) return;
    }
    if (!mounted) return;
    final stack = (host ? hostNavigator : customerNavigator).currentState;
    stack?.popUntil(
      (route) =>
          route.isFirst ||
          (host && route.popDisposition == RoutePopDisposition.doNotPop),
    );
    if (host && !allowNavigation()) return;
    setState(() {
      (host ? hostTab : customerTab).value = value;
    });
  }

  void openHostOrders(String filter) {
    hostOrdersFocus.value = null;
    hostOrdersFocus.value = filter;
    select(_HostTab.orders.index);
  }

  void updateHostActionCount(int count) {
    if (mounted && widget.api.isHousehold && hostActionCount != count) {
      setState(() => hostActionCount = count);
    }
  }

  Future<void> headerAction(_HeaderAction action) async {
    if (!allowNavigation()) return;
    final api = widget.api;
    final navigator = activeNavigator;
    if (navigator == null) return;
    if (action == _HeaderAction.signIn || action == _HeaderAction.register) {
      if (!api.signedIn) {
        await openAuthentication(
          navigator.context,
          api,
          register: action == _HeaderAction.register,
          householdEntry: showingHost,
        );
      }
      return;
    }
    final host = showingHost;
    if (!host &&
        !api.signedIn &&
        (action == _HeaderAction.cart ||
            action == _HeaderAction.notifications)) {
      await openAuthentication(navigator.context, api);
    }
    if (!mounted || !navigator.mounted || showingHost != host) return;
    final page = switch (action) {
      _HeaderAction.search when !host => SearchResults(
        api: api,
        autofocus: true,
      ),
      _HeaderAction.households when !host => PublicHouseholdsPage(api: api),
      _HeaderAction.saved when !host => SavedCatalogPage(api: api),
      _HeaderAction.cart when !host && api.signedIn => BookingCheckoutPage(
        api: api,
        onBrowse: () => select(0),
      ),
      _HeaderAction.notifications when api.signedIn => BookingNotificationsPage(
        api: api,
      ),
      _HeaderAction.requests when !host && api.signedIn => CustomerRequestsPage(
        api: api,
      ),
      _HeaderAction.chat when api.signedIn => ChatInboxPage(api: api),
      _HeaderAction.account when api.signedIn => Scaffold(
        appBar: AppBar(title: const Text('Hồ sơ của tôi')),
        body: LiveAccount(api: api),
      ),
      _ => null,
    };
    if (page == null || headerRoutes[action]?.isCurrent == true) return;
    final route = MaterialPageRoute<void>(
      settings:
          !host && (action != _HeaderAction.cart || api.bookingCart.isNotEmpty)
          ? const CustomerFocusRoute()
          : null,
      builder: (_) => page,
    );
    headerRoutes[action] = route;
    try {
      await navigator.push(route);
    } finally {
      if (identical(headerRoutes[action], route)) headerRoutes.remove(action);
    }
  }

  Widget hostPage(int tab) {
    if (!widget.api.isHousehold) return HouseholdSignIn(api: widget.api);
    return _HostWorkspace(
      key: ValueKey(widget.api.epoch),
      api: widget.api,
      index: tab,
      ordersFocus: hostOrdersFocus,
      onActionCount: updateHostActionCount,
      onOrders: openHostOrders,
      onTab: select,
      onHeaderAction: headerAction,
    );
  }

  Widget customerPage(int tab) => _CustomerWorkspace(
    key: ValueKey((widget.api.epoch, widget.api.signedIn)),
    api: widget.api,
    tab: tab,
    onSelect: select,
  );

  Route<void> shellHome(RouteSettings settings, bool host) =>
      MaterialPageRoute<void>(
        settings: settings,
        builder: (_) => ListenableBuilder(
          listenable: Listenable.merge([
            widget.api,
            host ? hostTab : customerTab,
          ]),
          builder: (_, _) =>
              host ? hostPage(hostTab.value) : customerPage(customerTab.value),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final host = showingHost, target = widget.publicTarget;
    final hostDetail = host && widget.api.isHousehold && hostDetailOpen;
    final detail = host ? hostDetail : customerDetailOpen;
    final authScreen = host
        ? !widget.api.isHousehold
        : !widget.api.signedIn && customerTab.value == 4 && !detail;
    final customerTabBack = !host && !detail && customerTab.value != 0;
    Widget navigation() => _BottomNavigation(
      selected: host ? hostTab.value : customerTab.value,
      host: host,
      chatCount: widget.api.showChatBadge ? widget.api.unreadChat : 0,
      actionCount: hostActionCount,
      onSelect: select,
    );
    final shell = PopScope(
      canPop: !customerTabBack,
      onPopInvokedWithResult: (popped, _) {
        if (!popped && customerTabBack) select(0);
      },
      child: Scaffold(
        appBar:
            hostDetail ||
                authScreen ||
                (!host && customerFocus) ||
                (!host && !detail && customerTab.value != 0)
            ? null
            : _LiveHeader(
                api: widget.api,
                host: host,
                hostTitle: _hostDestinations[hostTab.value].$2,
                hostAvatarUrl: widget.api.epoch == hostAvatarEpoch
                    ? hostAvatarUrl
                    : null,
                onAction: headerAction,
              ),
        body: SafeArea(
          bottom: detail,
          child: Column(
            children: [
              Expanded(
                child: NavigatorPopHandler<Object?>(
                  onPopWithResult: (result) {
                    final navigator = activeNavigator;
                    if (navigator != null && navigator.canPop()) {
                      if (host) {
                        navigator.maybePop(result);
                      } else {
                        navigator.pop(result);
                      }
                    }
                  },
                  child: Navigator(
                    key: host ? hostNavigator : customerNavigator,
                    observers: host ? [hostRoutes] : [customerRoutes],
                    reportsRouteUpdateToEngine: true,
                    onGenerateRoute: (settings) => shellHome(settings, host),
                    onGenerateInitialRoutes: (_, name) {
                      final root = shellHome(RouteSettings(name: name), host);
                      if (target == null || openedPublicTarget) return [root];
                      openedPublicTarget = true;
                      return [
                        root,
                        MaterialPageRoute<void>(
                          settings: const CustomerFocusRoute(),
                          builder: (_) => _publicTargetPage(
                            widget.api,
                            target['type']!,
                            target['id']!,
                          ),
                        ),
                      ];
                    },
                  ),
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar:
            hostDetail ||
                authScreen ||
                (!host &&
                    (customerFocus ||
                        (!detail &&
                            MediaQuery.viewInsetsOf(context).bottom > 0)))
            ? null
            : Padding(
                padding: EdgeInsets.only(
                  bottom: MediaQuery.viewInsetsOf(context).bottom,
                ),
                child: navigation(),
              ),
      ),
    );
    return host
        ? Theme(data: hostTheme(Theme.of(context)), child: shell)
        : shell;
  }
}

class _HostRouteObserver extends NavigatorObserver {
  _HostRouteObserver(this.changed, {this.pagesOnly = false});
  final bool pagesOnly;
  final ValueChanged<bool> changed;
  Route<dynamic>? topRoute;

  @override
  void didChangeTop(Route<dynamic> topRoute, Route<dynamic>? previousTopRoute) {
    this.topRoute = topRoute;
    if (!pagesOnly || topRoute is PageRoute<dynamic>) {
      changed(!topRoute.isFirst);
    }
  }
}
