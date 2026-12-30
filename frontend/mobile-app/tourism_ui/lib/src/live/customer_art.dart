part of 'app.dart';

// Miniatures drawn at a common scale. No network or bitmap decoding in the grid.
enum _Scene { stay, meal, river, basket, family, map, bike, all }

class _CategoryShortcut extends StatefulWidget {
  const _CategoryShortcut(this.title, this.scene, this.open);
  final String title;
  final _Scene scene;
  final VoidCallback open;
  @override
  State<_CategoryShortcut> createState() => _CategoryShortcutState();
}

class _CategoryShortcutState extends State<_CategoryShortcut> {
  bool pressed = false;
  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.title,
    button: true,
    onTap: widget.open,
    excludeSemantics: true,
    child: Listener(
      onPointerDown: (_) => setState(() => pressed = true),
      onPointerUp: (_) => setState(() => pressed = false),
      onPointerCancel: (_) => setState(() => pressed = false),
      child: TextButton(
        style: TextButton.styleFrom(
          padding: EdgeInsets.zero,
          foregroundColor: _customerInk,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
        ),
        onPressed: widget.open,
        onHover: (v) => setState(() => pressed = v),
        child: AnimatedScale(
          scale: pressed ? .94 : 1,
          duration: _motion(context),
          child: Column(
            children: [
              RepaintBoundary(
                child: CustomPaint(
                  size: const Size(68, 56),
                  painter: _DeltaArt(widget.scene),
                ),
              ),
              Text(
                widget.title,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: MediaQuery.sizeOf(context).width < 365 ? 11 : 12,
                  height: 1.32,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

Duration _motion(BuildContext context) =>
    MediaQuery.disableAnimationsOf(context)
    ? Duration.zero
    : const Duration(milliseconds: 200);

class _DeltaArt extends CustomPainter {
  const _DeltaArt(this.scene);
  final _Scene scene;
  @override
  bool shouldRepaint(_DeltaArt old) => old.scene != scene;
  @override
  void paint(Canvas c, Size size) {
    c.scale(size.width / 80, size.height / 68);
    const ink = 0xff164f47,
        leaf = 0xff40a678,
        lime = 0xff97c850,
        sun = 0xffffbd46,
        light = 0xffffe5a1,
        red = 0xffdc6235,
        tile = 0xff994321,
        sea = 0xff43bfc0,
        snow = 0xffffffff,
        sand = 0xffda9844;
    Paint brush(int col) => Paint()..color = Color(col);
    void oval(
      double x,
      double y,
      double w,
      double h,
      int color, [
      double angle = 0,
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.drawOval(
        Rect.fromCenter(center: Offset.zero, width: w, height: h),
        brush(color),
      );
      c.restore();
    }

    void shape(int col, List<double> pts) {
      final p = Path()..moveTo(pts[0], pts[1]);
      for (int i = 2; i < pts.length; i += 2) {
        p.lineTo(pts[i], pts[i + 1]);
      }
      c.drawPath(p..close(), brush(col));
    }

    void line(int col, double w, double x, double y, double a, double b) {
      c.drawLine(
        Offset(x, y),
        Offset(a, b),
        brush(col)
          ..strokeWidth = w
          ..strokeCap = StrokeCap.round,
      );
    }

    void palm(double x, double y) {
      line(tile, 3, x - 3, y + 24, x, y);
      for (final sign in [-1, 1]) {
        oval(x + sign * 7, y - 4, 19, 6, leaf, -sign * .48);
        oval(x + sign * 9, y + 2, 21, 6, ink, sign * .2);
        oval(x + sign * 4, y + 6, 15, 5, lime, sign * .95);
      }
    }

    void house() {
      shape(0xffbe743c, [19, 30, 36, 20, 65, 28, 65, 48, 36, 55, 19, 48]);
      shape(light, [19, 30, 36, 20, 36, 55, 19, 48]);
      shape(tile, [11, 31, 27, 14, 56, 11, 70, 26, 37, 36]);
      shape(red, [27, 14, 56, 11, 70, 24, 37, 32]);
      shape(sun, [11, 31, 27, 14, 37, 32, 33, 32, 26, 22, 16, 32]);
      for (double i = 0; i < 4; i++) {
        line(0xfff69450, 1.7, 32 + i * 6, 16 - i, 40 + i * 6, 29 - i * 1.4);
      }
      shape(ink, [25, 37, 32, 39, 32, 53, 25, 51]);
      shape(ink, [42, 37, 58, 33, 58, 43, 42, 47]);
      line(light, 2, 50, 35, 50, 45);
      line(sand, 3, 38, 49, 67, 42);
      oval(16, 45, 12, 18, leaf, -.6);
      oval(20, 48, 9, 15, lime, .6);
    }

    oval(
      40,
      33,
      56,
      54,
      const [
        0xffffeed1,
        0xffffe8da,
        0xffddf4f0,
        0xfff7e8f1,
        0xffe2f2dc,
        0xffe4eefb,
        0xffffeed4,
        0xffe6f3f0,
      ][scene.index],
    );
    oval(40, 55, 54, 8, 0x2106503f);
    switch (scene) {
      case _Scene.stay:
        palm(19, 21);
        house();
      case _Scene.family:
        c.save();
        c.translate(3, 3);
        c.scale(.81);
        house();
        c.restore();
        oval(56, 45, 21, 24, ink);
        oval(56, 32, 15, 18, 0xffffc588);
        shape(sand, [39, 31, 56, 14, 73, 30, 57, 34]);
        shape(light, [39, 30, 56, 14, 65, 29]);
        line(sun, 6, 63, 46, 71, 35);
        oval(72, 33, 6, 8, light);
      case _Scene.river:
        oval(51, 17, 16, 16, sun);
        palm(27, 19);
        oval(40, 48, 66, 14, sea);
        shape(0xff8a452a, [6, 36, 32, 44, 74, 31, 62, 49, 26, 54]);
        shape(sand, [6, 36, 35, 40, 74, 31, 30, 47]);
        line(ink, 3, 50, 24, 33, 54);
        line(tile, 5, 35, 51, 30, 57);
        line(snow, 1.5, 49, 54, 60, 52);
      case _Scene.meal:
        oval(39, 38, 61, 35, tile);
        oval(39, 34, 61, 35, sand);
        oval(39, 32, 54, 29, light);
        for (final x in [24.0, 47.0, 37.0]) {
          final y = x == 37 ? 40.0 : 25.0;
          oval(x, y, 23, 19, ink);
          oval(x, y - 3, 24, 15, snow);
          oval(x, y - 3, 19, 11, x == 47 ? sun : leaf);
          oval(x - 3, y - 4, 9, 5, x == 24 ? lime : red, .3);
          oval(x + 4, y - 2, 6, 4, light);
        }
        line(tile, 2, 50, 44, 72, 12);
        line(tile, 2, 54, 45, 75, 15);
      case _Scene.basket:
        c.drawCircle(
          const Offset(40, 30),
          19,
          brush(tile)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 4,
        );
        oval(24, 24, 11, 23, leaf, -.72);
        oval(32, 31, 19, 19, red);
        oval(49, 28, 21, 21, sun);
        oval(56, 18, 8, 17, ink, .65);
        oval(58, 31, 13, 15, lime);
        shape(sand, [12, 30, 40, 36, 68, 30, 60, 52, 40, 57, 20, 52]);
        shape(0xffbb6a30, [40, 36, 68, 30, 60, 52, 40, 57]);
        for (double y = 32; y <= 48; y += 7) {
          line(light, 2, 15 + (y - 32) / 3, y, 40, y + 6);
          line(sun, 2, 40, y + 6, 65 - (y - 32) / 3, y);
        }
      case _Scene.map:
        shape(leaf, [
          11,
          23,
          30,
          16,
          49,
          23,
          66,
          17,
          70,
          48,
          51,
          56,
          31,
          49,
          12,
          55,
        ]);
        shape(lime, [30, 16, 49, 23, 51, 56, 31, 49]);
        shape(sea, [
          11,
          36,
          30,
          27,
          48,
          39,
          68,
          29,
          68,
          36,
          48,
          46,
          30,
          35,
          11,
          44,
        ]);
        shape(red, [32, 23, 57, 21, 45, 43]);
        oval(44, 20, 26, 26, red);
        oval(44, 20, 11, 11, snow);
      case _Scene.bike:
        for (final x in [19.0, 60.0]) {
          c.drawCircle(
            Offset(x, 43),
            13,
            brush(ink)
              ..style = PaintingStyle.stroke
              ..strokeWidth = 3.5,
          );
        }
        line(red, 3, 19, 43, 29, 28);
        line(red, 3, 19, 43, 39, 45);
        line(red, 3, 27, 23, 39, 45);
        line(red, 3, 39, 45, 54, 26);
        line(red, 3, 29, 28, 54, 26);
        line(ink, 3, 60, 43, 50, 16);
        line(ink, 3, 49, 16, 56, 14);
        line(tile, 4, 22, 22, 32, 22);
        oval(39, 45, 8, 8, sun);
        shape(sand, [54, 20, 70, 18, 68, 29, 59, 31]);
      case _Scene.all:
        for (final (i, s) in [
          _Scene.stay,
          _Scene.river,
          _Scene.meal,
          _Scene.basket,
        ].indexed) {
          c.save();
          c.translate(5 + 36.0 * (i % 2), 2 + 31.0 * (i ~/ 2));
          _DeltaArt(s).paint(c, const Size(36, 31));
          c.restore();
        }
    }
  }
}
