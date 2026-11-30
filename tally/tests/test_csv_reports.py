from __future__ import annotations

import io
from datetime import date
from pathlib import Path

import pytest

from tally import TallyError
from tally.csvio import import_csv, read_csv, write_csv
from tally.db import Ledger
from tally.models import NewTransaction
from tally.render import bar, sparkline, table, visible_width
from tally.reports import month_summary, trend

CSV = """﻿Date,Amount,Category,Description
2026-11-01,3200,Salary,Pay
2026-11-03,-4.50,coffee,Latte
2026-11-03,-4.50,coffee,Latte
2026-11-04,-60.25,groceries,
"""


def write(tmp_path: Path, text: str) -> Path:
    path = tmp_path / "in.csv"
    path.write_text(text, encoding="utf-8")
    return path


def test_import_is_idempotent_but_keeps_genuine_duplicates(ledger: Ledger, tmp_path: Path) -> None:
    path = write(tmp_path, CSV)
    first = import_csv(ledger, path)
    assert (first.read, len(first.to_add)) == (4, 4)  # both lattes kept
    again = import_csv(ledger, path)
    assert (again.read, again.skipped) == (4, 4)
    assert len(ledger.query()) == 4


def test_import_dry_run_writes_nothing(ledger: Ledger, tmp_path: Path) -> None:
    result = import_csv(ledger, write(tmp_path, CSV), dry_run=True)
    assert len(result.to_add) == 4
    assert ledger.query() == []


def test_import_reports_bad_line(tmp_path: Path, ledger: Ledger) -> None:
    bad = "date,amount,category\n2026-11-01,10,food\n2026-11-02,ten,food\n"
    with pytest.raises(TallyError, match="line 3"):
        import_csv(ledger, write(tmp_path, bad))
    assert ledger.query() == []


def test_import_requires_columns() -> None:
    with pytest.raises(TallyError, match="category"):
        read_csv(io.StringIO("date,amount\n2026-01-01,1\n"))


def test_export_round_trip(ledger: Ledger, tmp_path: Path) -> None:
    import_csv(ledger, write(tmp_path, CSV))
    buffer = io.StringIO()
    assert write_csv(buffer, ledger.query()) == 4
    other = Ledger(":memory:")
    rows = read_csv(io.StringIO(buffer.getvalue()))
    other.add_many(rows)
    assert sorted(t.amount_cents for t in other.query()) == sorted(
        t.amount_cents for t in ledger.query()
    )


def test_month_summary(ledger: Ledger) -> None:
    ledger.add_many(
        [
            NewTransaction(date(2026, 11, 1), 400000, "salary"),
            NewTransaction(date(2026, 11, 2), -30000, "food"),
            NewTransaction(date(2026, 11, 9), -15000, "food"),
            NewTransaction(date(2026, 11, 9), -5000, "fun"),
            NewTransaction(date(2026, 10, 9), -99999, "food"),  # other month
        ]
    )
    ledger.set_budget("food", 40000)
    ledger.set_budget("travel", 10000)

    s = month_summary(ledger, "2026-11")
    assert (s.income_cents, s.expense_cents, s.net_cents) == (400000, 50000, 350000)
    assert s.savings_rate == pytest.approx(0.875)
    by_name = {line.category: line for line in s.categories}
    assert by_name["food"].over_budget
    assert by_name["food"].budget_used == pytest.approx(1.125)
    assert by_name["travel"].spent_cents == 0  # budgeted but unused still shown
    assert by_name["fun"].budget_cents is None
    assert next(line.category for line in s.categories) == "food"


def test_trend_covers_empty_months(ledger: Ledger) -> None:
    ledger.add(NewTransaction(date(2026, 9, 3), -100, "food"))
    ledger.add(NewTransaction(date(2026, 11, 3), 500, "salary"))
    points = trend(ledger, "2026-11", 4)
    assert [p.month for p in points] == ["2026-08", "2026-09", "2026-10", "2026-11"]
    assert [p.net_cents for p in points] == [0, -100, 0, 500]


def test_render_helpers() -> None:
    assert bar(0.5, 4) == "██  "
    assert bar(2.0, 3) == "███"
    assert len(bar(0.33, 10)) == 10
    assert sparkline([1, 1]) == "▄▄"
    assert sparkline([0, 7]) == "▁█"
    assert visible_width("\x1b[31mab\x1b[0m") == 2
    assert visible_width("日本") == 4
    out = table(["A", "B"], [["x", "10"], ["long", "2"]], right={1})
    assert out.splitlines()[2] == "x     10"
