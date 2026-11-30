"""Terminal rendering: aligned tables, bar charts and optional ANSI color.

Color is used only when stdout is a TTY and NO_COLOR (https://no-color.org) is unset,
so piping output into files or other tools always yields plain text.
"""

from __future__ import annotations

import os
import sys
import unicodedata
from collections.abc import Sequence

_CODES = {"red": "31", "green": "32", "yellow": "33", "dim": "2", "bold": "1"}


def color_enabled() -> bool:
    return sys.stdout.isatty() and "NO_COLOR" not in os.environ


def paint(text: str, style: str, *, enabled: bool | None = None) -> str:
    if enabled is None:
        enabled = color_enabled()
    if not enabled or style not in _CODES:
        return text
    return f"\x1b[{_CODES[style]}m{text}\x1b[0m"


def visible_width(text: str) -> int:
    """Display width ignoring ANSI escapes and counting wide (CJK/emoji) chars as 2."""
    width = 0
    in_escape = False
    for char in text:
        if in_escape:
            in_escape = char != "m"
            continue
        if char == "\x1b":
            in_escape = True
            continue
        width += 2 if unicodedata.east_asian_width(char) in ("W", "F") else 1
    return width


def table(
    headers: Sequence[str], rows: Sequence[Sequence[str]], *, right: set[int] | None = None
) -> str:
    """Render rows as an aligned text table. Columns in ``right`` are right-aligned."""
    right = right or set()
    widths = [visible_width(h) for h in headers]
    for row in rows:
        for i, cell in enumerate(row):
            widths[i] = max(widths[i], visible_width(cell))

    def fmt(cells: Sequence[str]) -> str:
        parts = []
        for i, cell in enumerate(cells):
            pad = " " * (widths[i] - visible_width(cell))
            parts.append(pad + cell if i in right else cell + pad)
        return "  ".join(parts).rstrip()

    lines = [fmt(headers), "  ".join("─" * w for w in widths)]
    lines.extend(fmt(row) for row in rows)
    return "\n".join(lines)


def bar(fraction: float, width: int = 20) -> str:
    """A horizontal bar using eighth-block characters for sub-cell precision."""
    fraction = max(0.0, min(fraction, 1.0))
    eighths = round(fraction * width * 8)
    full, remainder = divmod(eighths, 8)
    partial = " ▏▎▍▌▋▊▉"[remainder] if remainder else ""
    return ("█" * full + partial).ljust(width)


def sparkline(values: Sequence[int]) -> str:
    """Tiny inline chart, e.g. ▁▃▅█▂. Works with negative values."""
    if not values:
        return ""
    ticks = "▁▂▃▄▅▆▇█"
    low, high = min(values), max(values)
    if high == low:
        return ticks[3] * len(values)
    return "".join(ticks[round((v - low) / (high - low) * (len(ticks) - 1))] for v in values)
