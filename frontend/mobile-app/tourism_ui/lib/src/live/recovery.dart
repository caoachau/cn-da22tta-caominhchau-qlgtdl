import 'package:flutter/material.dart';

import 'api.dart';
import 'common.dart';
import 'bookings.dart';
import 'requests.dart';

class OperationRecoveryPage extends StatefulWidget {
  const OperationRecoveryPage({super.key, required this.api});
  final TourismApi api;
  @override
  State<OperationRecoveryPage> createState() => _OperationRecoveryPageState();
}

class _OperationRecoveryPageState extends State<OperationRecoveryPage> {
  late final epoch = widget.api.epoch, actor = '${widget.api.user?['id']}';
  late Future<List<Json>> future;
  bool busy = false;
  Object? error;
  String? notice;
  @override
  void initState() {
    super.initState();
    load();
  }

  void load() {
    future = widget.api.operations.read(widget.api.baseUrl, actor);
  }

  Future<void> check(Json record) async {
    setState(() {
      busy = true;
      error = null;
      notice = null;
    });
    try {
      final result = await widget.api.request(
        'GET',
        '/me/operations/${record['key']}',
        query: {
          'operation': record['operation'],
          'targetId': ?record['targetId'],
        },
      );
      if (!mounted || epoch != widget.api.epoch) return;
      if (result['status'] == 'UNKNOWN') {
        setState(
          () => notice = 'Chưa tìm thấy kết quả. Chưa thể kết luận thao tác thất bại. Hãy kiểm tra lại hoặc mở danh sách chuyến đi/yêu cầu trước khi gửi mới.',
        );
        return;
      }
      final navigation = object(result['navigation']),
          id = '${navigation['id']}';
      if (!RegExp(r'^[1-9][0-9]*$').hasMatch(id)) {
        throw const ApiFailure('INVALID_RESPONSE');
      }
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => navigation['screen'] == 'booking'
              ? BookingDetailPage(api: widget.api, id: id)
              : CustomerRequestDetail(
                  api: widget.api,
                  id: id,
                  complaint: navigation['screen'] == 'complaint',
                ),
        ),
      );
      if (!mounted || epoch != widget.api.epoch) return;
      await widget.api.operations.update(
        widget.api.baseUrl,
        actor,
        record,
        remove: true,
      );
      if (mounted) setState(load);
    } catch (e) {
      if (mounted) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.api,
    builder: (context, _) {
      if (!widget.api.signedIn || epoch != widget.api.epoch) {
        return const Scaffold(
          body: Center(
            child: Text(
              'Phiên đã thay đổi. Đăng nhập đúng tài khoản để tra cứu.',
            ),
          ),
        );
      }
      return Scaffold(
        appBar: AppBar(
          title: const Text('Kiểm tra thao tác chưa rõ kết quả'),
          actions: [
            IconButton(
              tooltip: 'Tải lại',
              onPressed: busy ? null : () => setState(load),
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: FutureBuilder<List<Json>>(
          future: future,
          builder: (context, s) {
            if (s.hasError) return ErrorPanel(s.error!);
            if (!s.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const Text(
                  'Tra cứu thao tác đã gửi từ thiết bị này. Không tự gửi lại booking, hủy hay chấp nhận phương án. Không lưu nội dung liên hệ hoặc mật khẩu trong danh sách này.',
                ),
                if (notice != null)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    child: Text(notice!),
                  ),
                if (error != null) ErrorPanel(error!),
                if (s.data!.isEmpty)
                  const EmptyPanel(
                    'Không có thao tác cần đối chiếu trên thiết bị này.',
                  ),
                for (final record in s.data!)
                  ListTile(
                    title: Text(
                      const {
                            'HOLD': 'Gửi yêu cầu giữ chỗ',
                            'INQUIRY': 'Gửi câu hỏi',
                            'COMPLAINT': 'Gửi phản ánh',
                            'CHANGE': 'Đề nghị đổi lịch',
                            'ACCEPT': 'Đồng ý phương án',
                            'REJECT': 'Từ chối phương án',
                            'WITHDRAW': 'Rút yêu cầu',
                            'CANCEL_REQUEST': 'Yêu cầu hủy',
                            'CANCEL_WITHDRAW': 'Rút yêu cầu hủy',
                          }[record['operation']] ??
                          'Thao tác',
                    ),
                    subtitle: const Text('Chưa nhận được kết quả xác định'),
                    trailing: TextButton(
                      onPressed: busy ? null : () => check(record),
                      child: const Text('Kiểm tra'),
                    ),
                  ),
              ],
            );
          },
        ),
      );
    },
  );
}
