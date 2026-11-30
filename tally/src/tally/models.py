"""Plain data types shared across the app."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Transaction:
    """A single ledger entry. Expenses have negative amounts, income positive."""

    id: int
    day: date
    amount_cents: int
    category: str
    description: str

    @property
    def is_expense(self) -> bool:
        return self.amount_cents < 0


@dataclass(frozen=True)
class NewTransaction:
    day: date
    amount_cents: int
    category: str
    description: str = ""

    def key(self) -> tuple[str, int, str, str]:
        """Identity used for duplicate detection when importing."""
        return (self.day.isoformat(), self.amount_cents, self.category, self.description)


@dataclass(frozen=True)
class Budget:
    category: str
    monthly_limit_cents: int


@dataclass(frozen=True)
class RecurringRule:
    """A transaction posted automatically on a given day each month."""

    id: int
    name: str
    amount_cents: int
    category: str
    day_of_month: int
    start_month: str
    last_applied_month: str | None
