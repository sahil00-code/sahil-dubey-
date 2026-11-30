from __future__ import annotations

from datetime import date

import pytest

from tally import TallyError
from tally.dates import add_months, month_bounds, months_between, parse_month
from tally.money import format_cents, parse_amount


@pytest.mark.parametrize(
    ("text", "cents"),
    [
        ("12", 1200),
        ("12.5", 1250),
        ("0.1", 10),
        ("-1,200.00", -120000),
        ("$40", 4000),
        ("₹1_000", 100000),
        ("2.345", 235),  # rounds half up
        ("-2.345", -235),
    ],
)
def test_parse_amount(text: str, cents: int) -> None:
    assert parse_amount(text) == cents


@pytest.mark.parametrize("text", ["", "abc", "1.2.3", "nan", "inf"])
def test_parse_amount_rejects_garbage(text: str) -> None:
    with pytest.raises(TallyError):
        parse_amount(text)


def test_format_cents() -> None:
    assert format_cents(123456) == "1,234.56"
    assert format_cents(-5) == "-0.05"
    assert format_cents(100, signed=True) == "+1.00"
    assert format_cents(0, signed=True) == "0.00"


def test_month_arithmetic() -> None:
    assert add_months("2026-11", 2) == "2027-01"
    assert add_months("2026-01", -1) == "2025-12"
    assert months_between("2026-11", "2027-02") == ["2026-11", "2026-12", "2027-01", "2027-02"]
    assert months_between("2026-03", "2026-01") == []
    assert month_bounds("2028-02") == (date(2028, 2, 1), date(2028, 2, 29))


@pytest.mark.parametrize("text", ["2026-13", "2026-1", "26-01", "nope"])
def test_parse_month_rejects_invalid(text: str) -> None:
    with pytest.raises(TallyError):
        parse_month(text)
