import 'package:flutter/material.dart';

class HostVouchersEntry extends StatelessWidget {
  const HostVouchersEntry({super.key});

  @override
  Widget build(BuildContext context) => Card(
    child: ListTile(
      leading: const Icon(Icons.local_offer_outlined),
      title: const Text('Mã ưu đãi của hộ'),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => showDialog<void>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Chức năng chưa khả dụng'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: const Text('Đóng'),
            ),
          ],
        ),
      ),
    ),
  );
}
