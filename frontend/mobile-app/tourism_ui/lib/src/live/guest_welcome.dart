part of 'app.dart';

class ReferenceWelcome extends StatelessWidget {
  const ReferenceWelcome({
    super.key,
    required this.api,
    required this.onExplore,
  });

  final TourismApi api;
  final VoidCallback onExplore;

  void browse(BuildContext context, PublicKind kind) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => SearchResults(api: api, initialKind: kind),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: const Color(0xFFF8F5EC),
    child: LayoutBuilder(
      builder: (context, bounds) => ListView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 18),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(26),
            child: Stack(
              children: [
                const Positioned.fill(
                  child: ColoredBox(
                    color: Color(0xFF213A2A),
                    child: Photo(
                      'pao_landscape',
                      label: 'Nhà sàn giữa thung lũng',
                    ),
                  ),
                ),
                const Positioned.fill(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [
                          Color(0x00203227),
                          Color(0x9912291F),
                          Color(0xED12291F),
                        ],
                        stops: [.22, .53, 1],
                      ),
                    ),
                  ),
                ),
                Container(
                  constraints: BoxConstraints(
                    minHeight: (bounds.maxHeight * .51).clamp(300.0, 432.0),
                  ),
                  alignment: Alignment.bottomLeft,
                  padding: const EdgeInsets.fromLTRB(23, 86, 21, 25),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Semantics(
                        container: true,
                        headingLevel: 1,
                        child: Text(
                          'Đi một chuyến,\nthương một miền.',
                          style: TextStyle(
                            color: Color(0xFFFFF7E5),
                            fontFamily: 'packages/tourism_ui/Playfair',
                            fontSize: (bounds.maxWidth * .09).clamp(26.0, 38.0),
                            height: 1.12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'Tìm chỗ nghỉ, thưởng thức món địa phương và trải nghiệm cùng người dân.',
                        style: TextStyle(
                          color: Color(0xFFF8F5EC),
                          fontSize: 13,
                          height: 1.55,
                        ),
                      ),
                      const SizedBox(height: 18),
                      FilledButton.icon(
                        onPressed: onExplore,
                        iconAlignment: IconAlignment.end,
                        icon: const Icon(Icons.arrow_forward_rounded, size: 21),
                        label: const Text('Khám phá ngay'),
                        style: FilledButton.styleFrom(
                          foregroundColor: uiInk,
                          backgroundColor: const Color(0xFFFFE4A8),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 5),
            child: Text(
              'Bạn muốn tìm gì?',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: _WelcomeShortcut(
                  image: 'bedroom',
                  label: 'Lưu trú',
                  onTap: () => browse(context, PublicKind.room),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _WelcomeShortcut(
                  image: 'craft',
                  label: 'Trải nghiệm',
                  onTap: () => browse(context, PublicKind.service),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _WelcomeShortcut(
                  image: 'woodhouse',
                  label: 'Điểm phục vụ',
                  onTap: () => browse(context, PublicKind.place),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 7,
            children: [
              TextButton.icon(
                onPressed: () => openAuthentication(context, api),
                icon: const Icon(Icons.person_outline_rounded, size: 18),
                label: const Text('Đăng nhập'),
              ),
              const Text('·', style: TextStyle(color: uiMuted)),
              TextButton(
                onPressed: () =>
                    openAuthentication(context, api, register: true),
                child: const Text('Đăng ký'),
              ),
            ],
          ),
        ],
      ),
    ),
  );
}

class _WelcomeShortcut extends StatelessWidget {
  const _WelcomeShortcut({
    required this.image,
    required this.label,
    required this.onTap,
  });

  final String image, label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: const Color(0xFFFFFDF7),
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(15),
      side: const BorderSide(color: Color(0xFFE9E3D4)),
    ),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(5),
        child: Column(
          children: [
            Photo(image, width: double.infinity, height: 55, radius: 10),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 2),
              child: Text(
                label,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
