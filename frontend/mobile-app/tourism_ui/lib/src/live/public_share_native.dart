import 'package:flutter/services.dart';

Future<bool> sharePublicText(String text) async {
  try {
    return await const MethodChannel('nep/customer_share')
            .invokeMethod<bool>('shareText', text) ??
        false;
  } on PlatformException {
    return false;
  } on MissingPluginException {
    return false;
  }
}
