from __future__ import annotations

import sqlite3
from datetime import date
from pathlib import Path

import pytest

from tally import TallyError
from tally.db import MIGRATIONS, Ledger
from tally.models import NewTransaction


def test_fresh_db_is_fully_migrated(ledger: Ledger) -> None:
    assert ledger.schema_version == len(MIGRATIONS)


def test_migrates_old_database_in_place(tmp_path: Path) -> None:
    path = tmp_path / "old.db"
    conn = sqlite3.connect(path)
    conn.executescript(MIGRATIONS[0] + "PRAGMA user_version = 1;")
    conn.execute(
        "INSERT INTO transactions (day, amount_cents, category) VALUES ('2026-01-01', -500, 'food')"
    )
    conn.commit()
    conn.close()

    with Ledger(path) as ledger:
        assert ledger.schema_version == len(MIGRATIONS)
        assert len(ledger.query()) == 1  # data survived
        assert ledger.rules() == []  # new table exists


def test_refuses_newer_schema(tmp_path: Path) -> None:
    path = tmp_path / "future.db"
    conn = sqlite3.connect(path)
    conn.execute(f"PRAGMA user_version = {len(MIGRATIONS) + 1}")
    conn.close()
    with pytest.raises(TallyError, match="newer"):
        Ledger(path)


def test_add_normalizes_category(ledger: Ledger) -> None:
    txn = ledger.add(NewTransaction(date(2026, 1, 2), -100, "  Eating   Out ", " pizza "))
    assert txn.category == "eating out"
    assert ledger.get(txn.id).description == "pizza"


def test_zero_amount_rejected(ledger: Ledger) -> None:
    with pytest.raises(TallyError):
        ledger.add(NewTransaction(date(2026, 1, 2), 0, "food"))


def test_query_filters_and_orders(ledger: Ledger) -> None:
    ledger.add(NewTransaction(date(2026, 1, 5), -100, "food", "Lunch 50% off"))
    ledger.add(NewTransaction(date(2026, 2, 5), -200, "food", "dinner"))
    ledger.add(NewTransaction(date(2026, 2, 6), 5000, "salary"))

    assert [t.day.month for t in ledger.query()] == [2, 2, 1]
    assert len(ledger.query(category="FOOD")) == 2
    assert len(ledger.in_month("2026-02")) == 2
    # LIKE wildcards in the search term are treated literally
    assert [t.description for t in ledger.query(search="50%")] == ["Lunch 50% off"]
    assert ledger.query(search="5_%") == []
    assert len(ledger.query(limit=1)) == 1


def test_update_and_delete(ledger: Ledger) -> None:
    txn = ledger.add(NewTransaction(date(2026, 1, 5), -100, "food"))
    updated = ledger.update(txn.id, amount_cents=-250, description="brunch")
    assert (updated.amount_cents, updated.description, updated.category) == (-250, "brunch", "food")
    ledger.delete(txn.id)
    with pytest.raises(TallyError):
        ledger.get(txn.id)


def test_add_many_is_atomic(ledger: Ledger) -> None:
    rows = [
        NewTransaction(date(2026, 1, 1), -100, "food"),
        NewTransaction(date(2026, 1, 1), -1, ""),
    ]
    with pytest.raises(TallyError):
        ledger.add_many(rows)
    assert ledger.query() == []


def test_budgets_upsert(ledger: Ledger) -> None:
    ledger.set_budget("Food", 10000)
    ledger.set_budget("food", 20000)
    assert [(b.category, b.monthly_limit_cents) for b in ledger.budgets()] == [("food", 20000)]
    ledger.remove_budget("food")
    with pytest.raises(TallyError):
        ledger.remove_budget("food")


def test_recurring_backfills_and_is_idempotent(ledger: Ledger) -> None:
    ledger.add_rule("Rent", -120000, "housing", 1, "2026-09")
    ledger.add_rule("Gym", -3000, "health", 20, "2026-11")

    posted = ledger.apply_recurring(date(2026, 11, 15))
    assert [(t.description, t.day.isoformat()) for t in posted] == [
        ("Rent", "2026-09-01"),
        ("Rent", "2026-10-01"),
        ("Rent", "2026-11-01"),
    ]  # gym isn't due until the 20th
    assert ledger.apply_recurring(date(2026, 11, 15)) == []

    later = ledger.apply_recurring(date(2026, 12, 1))
    assert sorted((t.day.isoformat(), t.description) for t in later) == [
        ("2026-11-20", "Gym"),
        ("2026-12-01", "Rent"),
    ]
    assert len(ledger.query()) == 5


def test_recurring_validation(ledger: Ledger) -> None:
    with pytest.raises(TallyError, match="between 1 and 28"):
        ledger.add_rule("x", -1, "c", 31, "2026-01")
    ledger.add_rule("x", -1, "c", 1, "2026-01")
    with pytest.raises(TallyError, match="already exists"):
        ledger.add_rule("x", -1, "c", 1, "2026-01")
