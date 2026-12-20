import 'dart:async';

import 'package:flutter/widgets.dart';

import 'api.dart';

mixin RefreshOnChanges<W extends StatefulWidget> on State<W> {
  StreamSubscription<Set<String>>? _refreshSubscription;
  Timer? _refreshTimer;
  bool _refreshing = false, _refreshPending = false;

  void watchChanges(
    TourismApi api,
    Set<String> topics,
    FutureOr<void> Function() refresh, {
    bool Function()? ready,
  }) {
    void schedule() {
      _refreshTimer ??= Timer(const Duration(milliseconds: 160), () async {
        _refreshTimer = null;
        if (!mounted || _refreshing || !_refreshPending) return;
        if (ready?.call() == false) {
          schedule();
          return;
        }
        _refreshPending = false;
        _refreshing = true;
        try {
          await refresh();
        } catch (_) {
          // The screen's normal error state handles failed reads.
        } finally {
          _refreshing = false;
          if (mounted && _refreshPending) schedule();
        }
      });
    }

    _refreshSubscription = api.changes.listen((changed) {
      if (!changed.contains('*') && !changed.any(topics.contains)) return;
      _refreshPending = true;
      if (!_refreshing) schedule();
    });
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    unawaited(_refreshSubscription?.cancel());
    super.dispose();
  }
}
