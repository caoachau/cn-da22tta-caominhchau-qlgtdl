import 'package:flutter/material.dart';

/// Use only the original wordmark. The tagline in the supplied JPEG is misspelled.
class NepBrand extends StatelessWidget {
  const NepBrand({super.key, this.width = 82, this.tagline = false});
  final double width;
  final bool tagline;

  @override
  Widget build(BuildContext context) => Semantics(
    label: tagline ? 'Nếp. Vị di sản đậm tinh hoa' : 'Nếp',
    excludeSemantics: true,
    child: Container(
      width: width,
      decoration: BoxDecoration(
        color: const Color(0xfff8f2e2),
        borderRadius: BorderRadius.circular(10),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AspectRatio(
            aspectRatio: 560 / 266,
            child: LayoutBuilder(
              builder: (context, box) {
                final scale = box.maxWidth / 560;
                return Stack(
                  clipBehavior: Clip.hardEdge,
                  children: [
                    Positioned(
                      left: -130 * scale,
                      top: -267 * scale,
                      width: 800 * scale,
                      height: 800 * scale,
                      child: Image.asset(
                        'packages/tourism_ui/assets/images/nep.jpg',
                        filterQuality: FilterQuality.medium,
                        color: const Color(0xfff8f2e2),
                        colorBlendMode: BlendMode.darken,
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
          if (tagline)
            const Padding(
              padding: EdgeInsets.fromLTRB(7, 2, 7, 7),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  'Vị di sản đậm tinh hoa',
                  style: TextStyle(
                    color: Color(0xff48552e),
                    fontFamily: 'packages/tourism_ui/Playfair',
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                    letterSpacing: .6,
                  ),
                ),
              ),
            ),
        ],
      ),
    ),
  );
}
