import 'package:flutter/material.dart';

import 'api.dart';
import 'common.dart';
import 'management.dart' show OfferSummary;

/// Owner-only confirmation of the exact public payload, including current prices.
class InformationConfirmation extends StatefulWidget {
  const InformationConfirmation({
    super.key,
    required this.api,
    required this.type,
    required this.id,
  });
  final TourismApi api;
  final String type, id;
  @override
  State<InformationConfirmation> createState() =>
      _InformationConfirmationState();
}

class _InformationConfirmationState extends State<InformationConfirmation> {
  bool busy = false;
  Object? error;
  String? notice;
  Future<void> confirm() async {
    final epoch = widget.api.epoch;
    setState(() {
      busy = true;
      error = null;
      notice = null;
    });
    try {
      final public = await widget.api.request(
        'GET',
        '/public/information/${widget.type}/${widget.id}',
        authenticated: false,
      );
      if (!mounted || epoch != widget.api.epoch) return;
      final accepted = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('Xác nhận thông tin đang công khai'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(titleOf(object(public['item']))),
                if (object(public['item'])['body'] != null)
                  SelectableText('${object(public['item'])['body']}'),
                for (final entry in object(
                  object(public['item'])['details'],
                ).entries)
                  if (entry.value != null && '${entry.value}'.isNotEmpty)
                    Text(
                      '${const {'address': 'Địa chỉ', 'locality': 'Địa phương', 'contactPhone': 'Điện thoại', 'zaloContact': 'Zalo', 'aliases': 'Tên gọi khác', 'introductionSections': 'Giới thiệu', 'rules': 'Nội quy', 'included': 'Đã bao gồm', 'excluded': 'Chưa bao gồm'}[entry.key] ?? entry.key}: ${entry.value}',
                    ),
                if (object(public['item'])['nightlyPriceVnd'] != null)
                  Text(
                    'Giá hiện tại: ${object(public['item'])['nightlyPriceVnd']} VND/đêm',
                  ),
                for (final offer in records(object(public['item'])['offers']))
                  OfferSummary(offer: offer),
                const Text(
                  'Tôi đã kiểm tra thông tin, liên hệ, điều kiện và các mức giá công khai ở trên. Khách sẽ thấy thời điểm hộ xác nhận; đây không phải chứng nhận kiểm tra thực địa.',
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Quay lại'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Xác nhận đúng'),
            ),
          ],
        ),
      );
      if (accepted != true || !mounted || epoch != widget.api.epoch) return;
      await widget.api.request(
        'POST',
        '/households/me/information/${widget.type}/${widget.id}/confirm',
        body: {'expectedToken': object(public['information'])['token']},
      );
      if (mounted && epoch == widget.api.epoch) {
        setState(
          () => notice = 'Đã ghi nhận lần xác nhận thông tin công khai.',
        );
      }
    } catch (e) {
      if (mounted && epoch == widget.api.epoch) setState(() => error = e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      OutlinedButton.icon(
        onPressed: busy ? null : confirm,
        icon: const Icon(Icons.fact_check_outlined),
        label: Text(
          busy ? 'Đang kiểm tra…' : 'Kiểm tra và xác nhận thông tin công khai',
        ),
      ),
      if (error != null) ErrorPanel(error!),
      if (notice != null) Text(notice!),
    ],
  );
}
