import 'package:flutter/material.dart';

DateTime bookingToday() {
  final now = DateTime.now().toUtc().add(const Duration(hours: 7));
  return DateTime(now.year, now.month, now.day);
}

class BookingDateButton extends StatelessWidget {
  const BookingDateButton({
    super.key,
    required this.label,
    required this.onPressed,
  });

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    onPressed: onPressed,
    icon: const Icon(Icons.calendar_month_outlined),
    label: Text(label),
  );
}

class BookingCount extends StatelessWidget {
  const BookingCount({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.animate = false,
    this.min = 1,
    this.max = 1000,
  });

  final String label;
  final bool animate;
  final int value, min, max;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(child: Text(label)),
      IconButton(
        tooltip: 'Giảm ${label.toLowerCase()}',
        onPressed: value <= min || onChanged == null
            ? null
            : () => onChanged!(value - 1),
        icon: const Icon(Icons.remove_circle_outline),
      ),
      Semantics(
        label: label,
        child: animate && !MediaQuery.disableAnimationsOf(context)
            ? AnimatedSwitcher(
                duration: const Duration(milliseconds: 160),
                child: Text(
                  '$value',
                  key: ValueKey(value),
                  textAlign: TextAlign.center,
                ),
              )
            : Text(value.toString(), textAlign: TextAlign.center),
      ),
      IconButton(
        tooltip: 'Tăng ${label.toLowerCase()}',
        onPressed: value >= max || onChanged == null
            ? null
            : () => onChanged!(value + 1),
        icon: const Icon(Icons.add_circle_outline),
      ),
    ],
  );
}
