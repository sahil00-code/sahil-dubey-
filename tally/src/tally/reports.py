"""Aggregations over the ledger. Pure functions of data, no printing."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field

from tally.dates import add_months, month_bounds
from tally.db import Ledger


@dataclass(frozen=True)
class CategoryLine:
    category: str
    spent_cents: int  # positive number: how much went out
    budget_cents: int | None

    @property
    def budget_used(self) -> float | None:
        if not self.budget_cents:
            return None
        return self.spent_cents / self.budget_cents

    @property
    def over_budget(self) -> bool:
        return self.budget_cents is not None and self.spent_cents > self.budget_cents


@dataclass(frozen=True)
class MonthSummary:
    month: str
    income_cents: int
    expense_cents: int  # positive number
    categories: list[CategoryLine] = field(default_factory=list)

    @property
    def net_cents(self) -> int:
        return self.income_cents - self.expense_cents

    @property
    def savings_rate(self) -> float | None:
        if self.income_cents <= 0:
            return None
        return self.net_cents / self.income_cents


def month_summary(ledger: Ledger, month: str) -> MonthSummary:
    income = 0
    spent: dict[str, int] = defaultdict(int)
    for txn in ledger.in_month(month):
        if txn.is_expense:
            spent[txn.category] += -txn.amount_cents
        else:
            income += txn.amount_cents

    budgets = {b.category: b.monthly_limit_cents for b in ledger.budgets()}
    # Budgeted categories with no spending still appear, so you can see headroom.
    names = set(spent) | set(budgets)
    lines = [CategoryLine(name, spent.get(name, 0), budgets.get(name)) for name in names]
    lines.sort(key=lambda line: (-line.spent_cents, line.category))
    return MonthSummary(month, income, sum(spent.values()), lines)


@dataclass(frozen=True)
class TrendPoint:
    month: str
    income_cents: int
    expense_cents: int

    @property
    def net_cents(self) -> int:
        return self.income_cents - self.expense_cents


def trend(ledger: Ledger, end_month: str, months: int) -> list[TrendPoint]:
    """Income/expense totals for ``months`` months ending at ``end_month``, oldest first."""
    start_month = add_months(end_month, -(months - 1))
    start, _ = month_bounds(start_month)
    _, end = month_bounds(end_month)
    totals: dict[str, list[int]] = {add_months(start_month, i): [0, 0] for i in range(months)}
    for txn in ledger.query(start=start, end=end):
        bucket = totals[txn.day.isoformat()[:7]]
        if txn.is_expense:
            bucket[1] += -txn.amount_cents
        else:
            bucket[0] += txn.amount_cents
    return [TrendPoint(month, inc, exp) for month, (inc, exp) in totals.items()]
