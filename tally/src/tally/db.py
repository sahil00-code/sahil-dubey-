"""SQLite persistence layer.

The schema is versioned with SQLite's ``PRAGMA user_version``: each entry in
``MIGRATIONS`` upgrades the database by one version, so existing user data is
upgraded in place when a new release adds tables or columns.
"""

from __future__ import annotations

import os
import sqlite3
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from datetime import date
from pathlib import Path

from tally import TallyError
from tally.dates import add_months, month_bounds, month_of, months_between
from tally.models import Budget, NewTransaction, RecurringRule, Transaction

MIGRATIONS: list[str] = [
    # v1: core tables
    """
    CREATE TABLE transactions (
        id           INTEGER PRIMARY KEY,
        day          TEXT    NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents != 0),
        category     TEXT    NOT NULL,
        description  TEXT    NOT NULL DEFAULT ''
    );
    CREATE INDEX idx_transactions_day ON transactions(day);
    CREATE INDEX idx_transactions_category ON transactions(category);

    CREATE TABLE budgets (
        category            TEXT PRIMARY KEY,
        monthly_limit_cents INTEGER NOT NULL CHECK (monthly_limit_cents > 0)
    );
    """,
    # v2: recurring transactions
    """
    CREATE TABLE recurring (
        id                 INTEGER PRIMARY KEY,
        name               TEXT    NOT NULL UNIQUE,
        amount_cents       INTEGER NOT NULL CHECK (amount_cents != 0),
        category           TEXT    NOT NULL,
        day_of_month       INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
        start_month        TEXT    NOT NULL,
        last_applied_month TEXT
    );
    """,
]


def default_db_path() -> Path:
    """$TALLY_DB, else $XDG_DATA_HOME/tally/tally.db, else ~/.local/share/tally/tally.db."""
    if env := os.environ.get("TALLY_DB"):
        return Path(env).expanduser()
    base = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(base) / "tally" / "tally.db"


def normalize_category(name: str) -> str:
    cleaned = " ".join(name.strip().lower().split())
    if not cleaned:
        raise TallyError("category cannot be empty")
    return cleaned


def _row_to_transaction(row: sqlite3.Row) -> Transaction:
    return Transaction(
        id=row["id"],
        day=date.fromisoformat(row["day"]),
        amount_cents=row["amount_cents"],
        category=row["category"],
        description=row["description"],
    )


def _row_to_rule(row: sqlite3.Row) -> RecurringRule:
    return RecurringRule(
        id=row["id"],
        name=row["name"],
        amount_cents=row["amount_cents"],
        category=row["category"],
        day_of_month=row["day_of_month"],
        start_month=row["start_month"],
        last_applied_month=row["last_applied_month"],
    )


class Ledger:
    """All reads and writes go through this class; nothing else touches SQL."""

    def __init__(self, path: Path | str) -> None:
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        # Autocommit mode: we manage transactions explicitly with BEGIN/COMMIT.
        self.conn = sqlite3.connect(str(path), isolation_level=None)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON")
        self._migrate()

    def close(self) -> None:
        self.conn.close()

    def __enter__(self) -> Ledger:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    @property
    def schema_version(self) -> int:
        return int(self.conn.execute("PRAGMA user_version").fetchone()[0])

    def _migrate(self) -> None:
        current = self.schema_version
        if current > len(MIGRATIONS):
            raise TallyError(
                f"database schema v{current} is newer than this version of tally supports"
            )
        for version, script in enumerate(MIGRATIONS[current:], start=current + 1):
            with self.transaction():
                for statement in script.split(";"):
                    if statement.strip():
                        self.conn.execute(statement)
                self.conn.execute(f"PRAGMA user_version = {version}")

    @contextmanager
    def transaction(self) -> Iterator[None]:
        """Run a block atomically: commit on success, roll back on any error."""
        self.conn.execute("BEGIN")
        try:
            yield
        except BaseException:
            self.conn.rollback()
            raise
        self.conn.commit()

    # -- transactions -----------------------------------------------------

    def add(self, txn: NewTransaction) -> Transaction:
        if txn.amount_cents == 0:
            raise TallyError("amount cannot be zero")
        with self.transaction():
            return self._insert(txn)

    def add_many(self, txns: Iterable[NewTransaction]) -> int:
        count = 0
        with self.transaction():
            for txn in txns:
                self._insert(txn)
                count += 1
        return count

    def _insert(self, txn: NewTransaction) -> Transaction:
        category = normalize_category(txn.category)
        cursor = self.conn.execute(
            "INSERT INTO transactions (day, amount_cents, category, description)"
            " VALUES (?, ?, ?, ?)",
            (txn.day.isoformat(), txn.amount_cents, category, txn.description.strip()),
        )
        assert cursor.lastrowid is not None
        return Transaction(
            cursor.lastrowid, txn.day, txn.amount_cents, category, txn.description.strip()
        )

    def get(self, txn_id: int) -> Transaction:
        row = self.conn.execute("SELECT * FROM transactions WHERE id = ?", (txn_id,)).fetchone()
        if row is None:
            raise TallyError(f"no transaction with id {txn_id}")
        return _row_to_transaction(row)

    def update(
        self,
        txn_id: int,
        *,
        day: date | None = None,
        amount_cents: int | None = None,
        category: str | None = None,
        description: str | None = None,
    ) -> Transaction:
        current = self.get(txn_id)
        if amount_cents == 0:
            raise TallyError("amount cannot be zero")
        with self.transaction():
            self.conn.execute(
                "UPDATE transactions SET day = ?, amount_cents = ?, category = ?, description = ?"
                " WHERE id = ?",
                (
                    (day or current.day).isoformat(),
                    current.amount_cents if amount_cents is None else amount_cents,
                    current.category if category is None else normalize_category(category),
                    current.description if description is None else description.strip(),
                    txn_id,
                ),
            )
        return self.get(txn_id)

    def delete(self, txn_id: int) -> Transaction:
        txn = self.get(txn_id)
        with self.transaction():
            self.conn.execute("DELETE FROM transactions WHERE id = ?", (txn_id,))
        return txn

    def query(
        self,
        *,
        start: date | None = None,
        end: date | None = None,
        category: str | None = None,
        search: str | None = None,
        limit: int | None = None,
    ) -> list[Transaction]:
        """Filter transactions; results are newest first."""
        clauses: list[str] = []
        params: list[object] = []
        if start is not None:
            clauses.append("day >= ?")
            params.append(start.isoformat())
        if end is not None:
            clauses.append("day <= ?")
            params.append(end.isoformat())
        if category is not None:
            clauses.append("category = ?")
            params.append(normalize_category(category))
        if search:
            clauses.append("description LIKE ? ESCAPE '\\'")
            escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.append(f"%{escaped}%")
        sql = "SELECT * FROM transactions"
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        sql += " ORDER BY day DESC, id DESC"
        if limit is not None:
            sql += " LIMIT ?"
            params.append(limit)
        return [_row_to_transaction(row) for row in self.conn.execute(sql, params)]

    def in_month(self, month: str) -> list[Transaction]:
        start, end = month_bounds(month)
        return self.query(start=start, end=end)

    def categories(self) -> list[str]:
        rows = self.conn.execute("SELECT DISTINCT category FROM transactions ORDER BY category")
        return [row[0] for row in rows]

    def existing_keys(self) -> dict[tuple[str, int, str, str], int]:
        """Count of transactions per identity key; used for idempotent CSV import."""
        rows = self.conn.execute(
            "SELECT day, amount_cents, category, description, COUNT(*) AS n FROM transactions"
            " GROUP BY day, amount_cents, category, description"
        )
        return {
            (r["day"], r["amount_cents"], r["category"], r["description"]): r["n"] for r in rows
        }

    # -- budgets ----------------------------------------------------------

    def set_budget(self, category: str, limit_cents: int) -> Budget:
        if limit_cents <= 0:
            raise TallyError("budget must be greater than zero")
        name = normalize_category(category)
        with self.transaction():
            self.conn.execute(
                "INSERT INTO budgets (category, monthly_limit_cents) VALUES (?, ?)"
                " ON CONFLICT(category) DO UPDATE"
                " SET monthly_limit_cents = excluded.monthly_limit_cents",
                (name, limit_cents),
            )
        return Budget(name, limit_cents)

    def remove_budget(self, category: str) -> None:
        name = normalize_category(category)
        with self.transaction():
            cursor = self.conn.execute("DELETE FROM budgets WHERE category = ?", (name,))
        if cursor.rowcount == 0:
            raise TallyError(f"no budget for category {name!r}")

    def budgets(self) -> list[Budget]:
        rows = self.conn.execute("SELECT * FROM budgets ORDER BY category")
        return [Budget(row["category"], row["monthly_limit_cents"]) for row in rows]

    # -- recurring --------------------------------------------------------

    def add_rule(
        self, name: str, amount_cents: int, category: str, day_of_month: int, start_month: str
    ) -> RecurringRule:
        if amount_cents == 0:
            raise TallyError("amount cannot be zero")
        if not 1 <= day_of_month <= 28:
            raise TallyError("day must be between 1 and 28 so it exists in every month")
        try:
            with self.transaction():
                cursor = self.conn.execute(
                    "INSERT INTO recurring"
                    " (name, amount_cents, category, day_of_month, start_month)"
                    " VALUES (?, ?, ?, ?, ?)",
                    (
                        name.strip(),
                        amount_cents,
                        normalize_category(category),
                        day_of_month,
                        start_month,
                    ),
                )
        except sqlite3.IntegrityError:
            raise TallyError(f"a recurring rule named {name!r} already exists") from None
        assert cursor.lastrowid is not None
        return self.rule(cursor.lastrowid)

    def rule(self, rule_id: int) -> RecurringRule:
        row = self.conn.execute("SELECT * FROM recurring WHERE id = ?", (rule_id,)).fetchone()
        if row is None:
            raise TallyError(f"no recurring rule with id {rule_id}")
        return _row_to_rule(row)

    def rules(self) -> list[RecurringRule]:
        return [_row_to_rule(r) for r in self.conn.execute("SELECT * FROM recurring ORDER BY id")]

    def remove_rule(self, rule_id: int) -> RecurringRule:
        rule = self.rule(rule_id)
        with self.transaction():
            self.conn.execute("DELETE FROM recurring WHERE id = ?", (rule_id,))
        return rule

    def apply_recurring(self, today: date) -> list[Transaction]:
        """Post every recurring transaction that has come due up to ``today``.

        Idempotent: each rule remembers the last month it was posted for, so running
        this any number of times never creates duplicates, and missed months are
        back-filled.
        """
        posted: list[Transaction] = []
        this_month = month_of(today)
        with self.transaction():
            for rule in self.rules():
                first = (
                    add_months(rule.last_applied_month, 1)
                    if rule.last_applied_month
                    else rule.start_month
                )
                last_done = rule.last_applied_month
                for month in months_between(first, this_month):
                    month_start, _ = month_bounds(month)
                    due = month_start.replace(day=rule.day_of_month)
                    if due > today:
                        break
                    posted.append(
                        self._insert(
                            NewTransaction(due, rule.amount_cents, rule.category, rule.name)
                        )
                    )
                    last_done = month
                if last_done != rule.last_applied_month:
                    self.conn.execute(
                        "UPDATE recurring SET last_applied_month = ? WHERE id = ?",
                        (last_done, rule.id),
                    )
        return posted
