"""CSV import and export.

The format is deliberately simple so bank exports can be massaged into it:

    date,amount,category,description
    2026-11-03,-42.10,groceries,Weekly shop
    2026-11-01,3200,salary,November pay

Imports are idempotent: re-importing the same file (or an overlapping export from
your bank) only adds rows that are not already in the ledger. Matching is done on
the full (date, amount, category, description) key and *counts* duplicates, so two
genuine identical coffees on the same day are both kept.
"""

from __future__ import annotations

import csv
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import TextIO

from tally import TallyError
from tally.dates import parse_date
from tally.db import Ledger, normalize_category
from tally.models import NewTransaction, Transaction
from tally.money import format_cents, parse_amount

FIELDS = ("date", "amount", "category", "description")


@dataclass(frozen=True)
class ImportResult:
    read: int
    to_add: list[NewTransaction]

    @property
    def skipped(self) -> int:
        return self.read - len(self.to_add)


def read_csv(stream: TextIO) -> list[NewTransaction]:
    reader = csv.DictReader(stream)
    if reader.fieldnames is None:
        raise TallyError("CSV file is empty")
    header = {name.strip().lower(): name for name in reader.fieldnames}
    missing = [f for f in FIELDS[:3] if f not in header]
    if missing:
        raise TallyError(f"CSV is missing required column(s): {', '.join(missing)}")

    rows: list[NewTransaction] = []
    for line_no, raw in enumerate(reader, start=2):
        try:
            amount = parse_amount(raw[header["amount"]] or "")
            if amount == 0:
                raise TallyError("amount cannot be zero")
            rows.append(
                NewTransaction(
                    day=parse_date(raw[header["date"]] or ""),
                    amount_cents=amount,
                    category=normalize_category(raw[header["category"]] or ""),
                    description=(raw.get(header.get("description", ""), "") or "").strip(),
                )
            )
        except TallyError as exc:
            raise TallyError(f"line {line_no}: {exc}") from None
    return rows


def plan_import(ledger: Ledger, rows: Iterable[NewTransaction]) -> ImportResult:
    """Work out which rows are new, without writing anything."""
    rows = list(rows)
    existing = Counter(ledger.existing_keys())
    seen: Counter[tuple[str, int, str, str]] = Counter()
    to_add: list[NewTransaction] = []
    for row in rows:
        key = row.key()
        seen[key] += 1
        if seen[key] > existing[key]:
            to_add.append(row)
    return ImportResult(read=len(rows), to_add=to_add)


def import_csv(ledger: Ledger, path: Path, *, dry_run: bool = False) -> ImportResult:
    try:
        with path.open(newline="", encoding="utf-8-sig") as stream:
            rows = read_csv(stream)
    except FileNotFoundError:
        raise TallyError(f"file not found: {path}") from None
    result = plan_import(ledger, rows)
    if not dry_run:
        ledger.add_many(result.to_add)
    return result


def write_csv(stream: TextIO, txns: Iterable[Transaction]) -> int:
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(FIELDS)
    count = 0
    for txn in sorted(txns, key=lambda t: (t.day, t.id)):
        writer.writerow(
            [
                txn.day.isoformat(),
                format_cents(txn.amount_cents).replace(",", ""),
                txn.category,
                txn.description,
            ]
        )
        count += 1
    return count
