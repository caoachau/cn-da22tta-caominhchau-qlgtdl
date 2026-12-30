import 'nep_brand.dart';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../widgets.dart' show Photo;
import 'api.dart';
import 'common.dart' show ErrorPanel, CustomerFocusRoute;

const _paper = Color(0xfff8f2e2);
const _mutedInk = Color(0xFF526760);

Future<void> openAuthentication(
  BuildContext context,
  TourismApi api, {
  bool register = false,
  bool householdEntry = false,
}) => Navigator.of(context).push<void>(
  MaterialPageRoute<void>(
    settings: householdEntry ? null : const CustomerFocusRoute(),
    builder: (_) => _AuthenticationPage(
      api: api,
      initiallyRegister: register,
      householdEntry: householdEntry,
    ),
  ),
);

class CustomerSignIn extends StatefulWidget {
  const CustomerSignIn({super.key, required this.api, required this.onBack});

  final TourismApi api;
  final VoidCallback onBack;

  @override
  State<CustomerSignIn> createState() => _CustomerSignInState();
}

class _CustomerSignInState extends State<CustomerSignIn> {
  bool register = false;

  @override
  Widget build(BuildContext context) => _AuthenticationContent(
    api: widget.api,
    householdEntry: false,
    register: register,
    onBack: widget.onBack,
    onSwitch: () => setState(() => register = !register),
  );
}

class HouseholdSignIn extends StatelessWidget {
  const HouseholdSignIn({super.key, required this.api});

  final TourismApi api;

  @override
  Widget build(BuildContext context) => _AuthenticationContent(
    api: api,
    householdEntry: true,
    register: false,
    onSwitch: () =>
        openAuthentication(context, api, register: true, householdEntry: true),
  );
}

class _AuthenticationPage extends StatefulWidget {
  const _AuthenticationPage({
    required this.api,
    required this.initiallyRegister,
    required this.householdEntry,
  });

  final TourismApi api;
  final bool initiallyRegister, householdEntry;

  @override
  State<_AuthenticationPage> createState() => _AuthenticationPageState();
}

class _AuthenticationPageState extends State<_AuthenticationPage> {
  late bool register = widget.initiallyRegister;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: _paper,
    body: SafeArea(
      child: _AuthenticationContent(
        api: widget.api,
        householdEntry: widget.householdEntry,
        register: register,
        onSwitch: () => setState(() => register = !register),
        onBack: () => Navigator.of(context).maybePop(),
        onSuccess: () => Navigator.of(context).pop(),
      ),
    ),
  );
}

class _AuthenticationContent extends StatelessWidget {
  const _AuthenticationContent({
    required this.api,
    required this.householdEntry,
    required this.register,
    required this.onSwitch,
    this.onBack,
    this.onSuccess,
  });

  final TourismApi api;
  final bool householdEntry, register;
  final VoidCallback onSwitch;
  final VoidCallback? onBack, onSuccess;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: _paper,
    child: Center(
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: householdEntry ? double.infinity : 480,
        ),
        child: ListView(
          key: ValueKey(register),
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
          children: [
            Stack(
              alignment: Alignment.center,
              children: [
                const NepBrand(width: 156, tagline: true),
                if (onBack != null)
                  Positioned(
                    left: 0,
                    top: 0,
                    child: BackButton(onPressed: onBack),
                  ),
              ],
            ),
            const SizedBox(height: 14),
            if (!householdEntry)
              ClipRRect(
                borderRadius: BorderRadius.circular(22),
                child: Image.asset(
                  'packages/tourism_ui/assets/images/terraces.jpg',
                  height: register ? 90 : 136,
                  fit: BoxFit.cover,
                  width: double.infinity,
                ),
              )
            else
              Photo(
                'food',
                label: householdEntry
                    ? 'Gia đình quây quần bên mâm cơm'
                    : 'Nhà sàn giữa thung lũng',
                width: double.infinity,
                height: register ? 110 : (householdEntry ? 176 : 150),
                radius: 22,
              ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 13),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFDF8),
                border: Border.all(color: const Color(0xFFE9E3D4)),
                borderRadius: BorderRadius.circular(22),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Semantics(
                    container: true,
                    headingLevel: 1,
                    child: Text(
                      register
                          ? 'Tạo tài khoản Nếp'
                          : householdEntry
                          ? 'Đăng nhập hộ dân'
                          : 'Chào bạn trở lại',
                      style: const TextStyle(
                        fontFamily: 'packages/tourism_ui/Playfair',
                        fontSize: 29,
                        fontWeight: FontWeight.w700,
                        height: 1.18,
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    register
                        ? 'Sau khi tạo tài khoản, bạn có thể đặt chỗ hoặc mở hồ sơ hộ dân trong mục Cá nhân.'
                        : householdEntry
                        ? 'Xem đơn đặt, quản lý lịch và các dịch vụ của gia đình.'
                        : 'Đăng nhập để đặt chỗ và xem các chuyến đi của bạn.',
                    style: const TextStyle(
                      color: _mutedInk,
                      fontSize: 13,
                      height: 1.55,
                    ),
                  ),
                  const SizedBox(height: 22),
                  _CredentialsForm(
                    api: api,
                    register: register,
                    onSwitch: onSwitch,
                    onSuccess: onSuccess,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _CredentialsForm extends StatefulWidget {
  const _CredentialsForm({
    required this.api,
    required this.register,
    required this.onSwitch,
    required this.onSuccess,
  });

  final TourismApi api;
  final bool register;
  final VoidCallback onSwitch;
  final VoidCallback? onSuccess;

  @override
  State<_CredentialsForm> createState() => _CredentialsFormState();
}

class _CredentialsFormState extends State<_CredentialsForm> {
  final form = GlobalKey<FormState>();
  final name = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  final phone = TextEditingController();
  static final emailPattern = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');
  static final phonePattern = RegExp(r'^\+?[0-9 ()-]+$');
  bool busy = false;
  bool showPassword = false;
  Object? failure;

  @override
  void dispose() {
    name.dispose();
    email.dispose();
    password.dispose();
    phone.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (busy || !form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      busy = true;
      failure = null;
    });
    final phoneNumber = phone.text.trim();
    try {
      await widget.api.authenticate({
        'email': email.text.trim(),
        'password': password.text,
        if (widget.register) 'displayName': name.text.trim(),
        if (widget.register && phoneNumber.isNotEmpty) 'phone': phoneNumber,
      }, register: widget.register);
      TextInput.finishAutofillContext();
      if (mounted && ModalRoute.of(context)?.isCurrent == true) {
        widget.onSuccess?.call();
      }
    } catch (error) {
      if (mounted) setState(() => failure = error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final register = widget.register;
    return PopScope(
      canPop: !busy,
      child: AutofillGroup(
        onDisposeAction: AutofillContextAction.cancel,
        child: Form(
          key: form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (failure != null) ...[
                ErrorPanel(failure!),
                const SizedBox(height: 12),
              ],
              if (register) ...[
                TextFormField(
                  key: const ValueKey('field-displayName'),
                  controller: name,
                  readOnly: busy,
                  autofillHints: const [AutofillHints.name],
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    labelText: 'Họ và tên',
                    prefixIcon: Icon(Icons.person_outline),
                  ),
                  validator: (value) {
                    final input = value!.trim();
                    if (input.isEmpty) return 'Vui lòng nhập họ và tên.';
                    return input.length > 150
                        ? 'Họ và tên tối đa 150 ký tự.'
                        : null;
                  },
                ),
                const SizedBox(height: 14),
              ],
              TextFormField(
                key: const ValueKey('field-email'),
                controller: email,
                readOnly: busy,
                autofillHints: const [AutofillHints.email],
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autocorrect: false,
                decoration: const InputDecoration(
                  labelText: 'Email *',
                  prefixIcon: Icon(Icons.mail_outline_rounded),
                ),
                validator: (value) {
                  final input = value!.trim();
                  if (input.isEmpty) return 'Vui lòng nhập email.';
                  return input.length > 254 || !emailPattern.hasMatch(input)
                      ? 'Email chưa hợp lệ.'
                      : null;
                },
              ),
              const SizedBox(height: 14),
              TextFormField(
                key: const ValueKey('field-password'),
                controller: password,
                readOnly: busy,
                autofillHints: [
                  register ? AutofillHints.newPassword : AutofillHints.password,
                ],
                obscureText: !showPassword,
                autocorrect: false,
                enableSuggestions: false,
                textInputAction: register
                    ? TextInputAction.next
                    : TextInputAction.done,
                onFieldSubmitted: register ? null : (_) => submit(),
                decoration: InputDecoration(
                  labelText: 'Mật khẩu',
                  helperText: register ? 'Từ 15 đến 128 ký tự.' : null,
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    tooltip: showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu',
                    onPressed: busy
                        ? null
                        : () => setState(() => showPassword = !showPassword),
                    icon: Icon(
                      showPassword
                          ? Icons.visibility_off_outlined
                          : Icons.visibility_outlined,
                    ),
                  ),
                ),
                validator: (value) {
                  if (value!.isEmpty) return 'Vui lòng nhập mật khẩu.';
                  if (register && value.length < 15) {
                    return 'Mật khẩu cần ít nhất 15 ký tự.';
                  }
                  return value.length > 128
                      ? 'Mật khẩu tối đa 128 ký tự.'
                      : null;
                },
              ),
              if (register) ...[
                const SizedBox(height: 14),
                TextFormField(
                  key: const ValueKey('field-phone'),
                  controller: phone,
                  readOnly: busy,
                  keyboardType: TextInputType.phone,
                  autofillHints: const [AutofillHints.telephoneNumber],
                  textInputAction: TextInputAction.done,
                  onFieldSubmitted: (_) => submit(),
                  decoration: const InputDecoration(
                    labelText: 'Số điện thoại (tùy chọn)',
                    prefixIcon: Icon(Icons.phone_outlined),
                  ),
                  validator: (value) {
                    final input = value!.trim();
                    if (input.isEmpty) return null;
                    return input.length < 8 ||
                            input.length > 32 ||
                            !phonePattern.hasMatch(input)
                        ? 'Số điện thoại chưa hợp lệ.'
                        : null;
                  },
                ),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: busy ? null : submit,
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Flexible(
                      child: Text(register ? 'Tạo tài khoản' : 'Đăng nhập'),
                    ),
                    const SizedBox(width: 10),
                    if (busy)
                      const SizedBox.square(
                        dimension: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          semanticsLabel: 'Đang xử lý',
                        ),
                      )
                    else
                      const Icon(Icons.arrow_forward_rounded, size: 20),
                  ],
                ),
              ),
              const SizedBox(height: 6),
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    register ? 'Đã có tài khoản?' : 'Mới dùng Nếp?',
                    style: const TextStyle(color: _mutedInk, fontSize: 13),
                  ),
                  TextButton(
                    onPressed: busy ? null : widget.onSwitch,
                    child: Text(register ? 'Đăng nhập' : 'Tạo tài khoản'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
