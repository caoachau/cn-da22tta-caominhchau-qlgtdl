import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Only reconciliation references are persisted: no credentials, contact,
/// form text, prices or command body. Records are isolated by actor and API.
class OperationJournal {
  Future<void> _writes = Future.value();
  final Map<String, List<Map<String, dynamic>>> _memory = {};
  String _storage(String scope, String actor) =>
      'ctp_operations_v1_${Uri.encodeComponent(scope)}_$actor';
  Future<List<Map<String, dynamic>>> read(String scope, String actor) async {
    await _writes;
    return _read(_storage(scope, actor));
  }

  Future<List<Map<String, dynamic>>> _read(String storage) async {
    try {
      final raw = (await SharedPreferences.getInstance()).getString(storage);
      if (raw != null) {
        final data = jsonDecode(raw);
        if (data is List) {
          _memory[storage] = data
              .whereType<Map>()
              .map((v) => Map<String, dynamic>.from(v))
              .where(
                (v) =>
                    RegExp(r'^[A-Za-z0-9_-]{16,100}$')
                        .hasMatch('${v['key']}') &&
                    const [
                      'HOLD',
                      'INQUIRY',
                      'COMPLAINT',
                      'CHANGE',
                      'ACCEPT',
                      'REJECT',
                      'WITHDRAW',
                      'CANCEL_REQUEST',
                      'CANCEL_WITHDRAW',
                    ].contains(v['operation']) &&
                    (v['targetId'] == null ||
                        RegExp(r'^[1-9][0-9]{0,19}$')
                            .hasMatch('${v['targetId']}')),
              )
              .take(50)
              .toList();
        }
      }
    } catch (_) {
      /* Storage unavailable: retries within this process still work. */
    }
    return [...?_memory[storage]];
  }

  Future<void> update(
    String scope,
    String actor,
    Map<String, dynamic> record, {
    bool remove = false,
  }) {
    final storage = _storage(scope, actor);
    final work = _writes.then((_) async {
      final rows = await _read(storage);
      rows.removeWhere((r) => r['key'] == record['key']);
      if (!remove) rows.insert(0, record);
      _memory[storage] = rows.take(50).toList();
      try {
        await (await SharedPreferences.getInstance()).setString(
          storage,
          jsonEncode(_memory[storage]),
        );
      } catch (_) {}
    });
    _writes = work.catchError((Object _) {});
    return work;
  }

  static Map<String, dynamic>? reference(String path, String key) {
    final simple = {
      '/bookings': 'HOLD',
      '/schedule-requests': 'INQUIRY',
      '/complaints': 'COMPLAINT',
    };
    if (simple.containsKey(path)) {
      return {'key': key, 'operation': simple[path]};
    }
    for (final pair in [
      (r'^/bookings/([1-9][0-9]*)/change-requests$', 'CHANGE'),
      (r'^/booking-proposals/([1-9][0-9]*)/accept$', 'ACCEPT'),
      (r'^/booking-proposals/([1-9][0-9]*)/reject$', 'REJECT'),
      (r'^/schedule-requests/([1-9][0-9]*)/withdraw$', 'WITHDRAW'),
      (r'^/bookings/([1-9][0-9]*)/cancellation-requests$', 'CANCEL_REQUEST'),
      (
        r'^/bookings/([1-9][0-9]*)/cancellation-requests/[1-9][0-9]*/withdraw$',
        'CANCEL_WITHDRAW',
      ),
    ]) {
      final match = RegExp(pair.$1).firstMatch(path);
      if (match != null) {
        return {'key': key, 'operation': pair.$2, 'targetId': match.group(1)};
      }
    }
    return null;
  }
}
