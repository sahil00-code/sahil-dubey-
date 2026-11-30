"""Money handling.

All amounts are stored as integer cents to avoid floating-point rounding errors
(0.1 + 0.2 != 0.3). Parsing goes through Decimal so user input like "12.345" is
rounded half-up exactly once, at the boundary.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from tally import TallyError

_CENT = Decimal("0.01")


def parse_amount(text: str) -> int:
    """Parse a human-entered amount ("12", "12.5", "-1,200.00", "$40") into cents."""
    cleaned = text.strip().replace(",", "").replace("_", "")
    for symbol in ("$", "€", "£", "₹"):
        cleaned = cleaned.replace(symbol, "")
    try:
        value = Decimal(cleaned)
    except InvalidOperation:
        raise TallyError(f"invalid amount: {text!r}") from None
    if not value.is_finite():
        raise TallyError(f"invalid amount: {text!r}")
    return int((value.quantize(_CENT, rounding=ROUND_HALF_UP) * 100).to_integral_value())


def format_cents(cents: int, *, signed: bool = False) -> str:
    """Format cents as a grouped decimal string, e.g. -123456 -> "-1,234.56"."""
    sign = "-" if cents < 0 else ("+" if signed and cents > 0 else "")
    whole, frac = divmod(abs(cents), 100)
    return f"{sign}{whole:,}.{frac:02d}"
