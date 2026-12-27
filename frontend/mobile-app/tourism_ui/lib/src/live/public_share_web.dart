import 'dart:js_interop';
import 'dart:js_interop_unsafe';

@JS('navigator')
external JSObject get _navigator;

Future<bool> sharePublicText(String text) async {
  if (!_navigator.hasProperty('share'.toJS).toDart) return false;
  try {
    final data = <String, Object?>{'text': text}.jsify();
    final promise = _navigator.callMethod<JSPromise<JSAny?>>(
      'share'.toJS,
      data,
    );
    await promise.toDart;
    return true;
  } catch (error) {
    // Browser cancellation is a completed interaction. Other errors fall back.
    return error.toString().contains('AbortError');
  }
}
