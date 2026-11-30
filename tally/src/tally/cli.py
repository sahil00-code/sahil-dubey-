"""Command-line interface.

Every command is a small function ``cmd_<name>(ledger, args, out) -> int`` so it can be
tested by calling ``main([...])`` with an in-memory or temporary database.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable, Sequence
from datetime import date
from pathlib import Path
from typing import TextIO

from tally import TallyError, __version__
from tally.csvio import import_csv, write_csv
from tally.dates import month_bounds, month_of, parse_date, parse_month
from tally.db import Ledger, default_db_path
from tally.models import NewTransaction, Transaction
from tally.money import format_cents, parse_amount
from tally.render import bar, paint, sparkline, table
from tally.reports import month_summary, trend

Handler = Callable[[Ledger, argparse.Namespace, TextIO], int]


def _money(cents: int, *, signed: bool = False) -> str:
    text = format_cents(cents, signed=signed)
    if cents < 0:
        return paint(text, "red")
    if signed and cents > 0:
        return paint(text, "green")
    return text


def _txn_rows(txns: Sequence[Transaction]) -> list[list[str]]:
    return [
        [
            str(t.id),
            t.day.isoformat(),
            _money(t.amount_cents, signed=True),
            t.category,
            t.description,
        ]
        for t in txns
    ]


def _print_txns(out: TextIO, txns: Sequence[Transaction]) -> None:
    if not txns:
        print("No transactions found.", file=out)
        return
    print(
        table(["ID", "DATE", "AMOUNT", "CATEGORY", "DESCRIPTION"], _txn_rows(txns), right={0, 2}),
        file=out,
    )


def _today(args: argparse.Namespace) -> date:
    # --today exists so tests and demos are deterministic.
    return parse_date(args.today) if args.today else date.today()


# -- commands ---------------------------------------------------------------


def cmd_spend(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    return _record(ledger, args, out, sign=-1)


def cmd_earn(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    return _record(ledger, args, out, sign=1)


def _record(ledger: Ledger, args: argparse.Namespace, out: TextIO, *, sign: int) -> int:
    cents = abs(parse_amount(args.amount)) * sign
    day = parse_date(args.date) if args.date else _today(args)
    txn = ledger.add(NewTransaction(day, cents, args.category, args.note or ""))
    print(
        f"Recorded #{txn.id}: {_money(txn.amount_cents, signed=True)} {txn.category} on {txn.day}",
        file=out,
    )

    if txn.is_expense:
        summary = month_summary(ledger, month_of(txn.day))
        line = next(line for line in summary.categories if line.category == txn.category)
        if line.budget_cents and line.over_budget:
            over = format_cents(line.spent_cents - line.budget_cents)
            print(
                paint(
                    f"⚠ Over budget for {line.category}: {over} above "
                    f"{format_cents(line.budget_cents)}",
                    "red",
                ),
                file=out,
            )
        elif line.budget_used is not None and line.budget_used >= 0.8:
            print(
                paint(f"⚠ {line.budget_used:.0%} of {line.category} budget used", "yellow"),
                file=out,
            )
    return 0


def cmd_list(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    start = end = None
    if args.month:
        start, end = month_bounds(parse_month(args.month))
    txns = ledger.query(
        start=start, end=end, category=args.category, search=args.search, limit=args.limit
    )
    _print_txns(out, txns)
    if txns and not args.limit:
        total = sum(t.amount_cents for t in txns)
        print(f"\n{len(txns)} transaction(s), net {_money(total, signed=True)}", file=out)
    return 0


def cmd_edit(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    amount = None
    if args.amount is not None:
        # Keep the expense/income direction unless the user typed an explicit sign.
        parsed = parse_amount(args.amount)
        explicit = args.amount.strip().startswith(("-", "+"))
        amount = parsed if explicit else abs(parsed) * (-1 if ledger.get(args.id).is_expense else 1)
    txn = ledger.update(
        args.id,
        day=parse_date(args.date) if args.date else None,
        amount_cents=amount,
        category=args.category,
        description=args.note,
    )
    print("Updated:", file=out)
    _print_txns(out, [txn])
    return 0


def cmd_delete(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    txn = ledger.delete(args.id)
    print(
        f"Deleted #{txn.id} ({format_cents(txn.amount_cents, signed=True)} {txn.category} "
        f"on {txn.day})",
        file=out,
    )
    return 0


def cmd_report(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    month = parse_month(args.month) if args.month else month_of(_today(args))
    s = month_summary(ledger, month)
    print(paint(f"Report for {month}", "bold"), file=out)
    print(f"  Income    {_money(s.income_cents):>14}", file=out)
    print(f"  Expenses  {format_cents(s.expense_cents):>14}", file=out)
    print(f"  Net       {_money(s.net_cents, signed=True):>14}", file=out)
    if s.savings_rate is not None:
        print(f"  Saved     {s.savings_rate:>14.1%}", file=out)
    if not s.categories:
        return 0

    print(file=out)
    rows = []
    for line in s.categories:
        if line.budget_cents:
            used = line.budget_used or 0.0
            style = "red" if used > 1 else "yellow" if used >= 0.8 else "green"
            meter = paint(bar(used, 16), style)
            budget = f"{format_cents(line.budget_cents)}  {used:>4.0%}"
        else:
            share = line.spent_cents / s.expense_cents if s.expense_cents else 0.0
            meter = paint(bar(share, 16), "dim")
            budget = "—"
        rows.append([line.category, format_cents(line.spent_cents), meter, budget])
    print(table(["CATEGORY", "SPENT", "", "BUDGET / USED"], rows, right={1}), file=out)
    return 0


def cmd_trend(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    end = parse_month(args.month) if args.month else month_of(_today(args))
    points = trend(ledger, end, args.months)
    peak = max([max(p.income_cents, p.expense_cents) for p in points] + [1])
    rows = [
        [
            p.month,
            format_cents(p.income_cents),
            format_cents(p.expense_cents),
            _money(p.net_cents, signed=True),
            paint(bar(p.expense_cents / peak, 20), "red"),
        ]
        for p in points
    ]
    print(
        table(["MONTH", "INCOME", "EXPENSES", "NET", "SPENDING"], rows, right={1, 2, 3}), file=out
    )
    print(f"\nNet trend: {sparkline([p.net_cents for p in points])}", file=out)
    return 0


def cmd_budget_set(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    budget = ledger.set_budget(args.category, abs(parse_amount(args.limit)))
    print(
        f"Budget for {budget.category}: {format_cents(budget.monthly_limit_cents)}/month", file=out
    )
    return 0


def cmd_budget_list(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    budgets = ledger.budgets()
    if not budgets:
        print("No budgets set. Try: tally budget set groceries 400", file=out)
        return 0
    rows = [[b.category, format_cents(b.monthly_limit_cents)] for b in budgets]
    print(table(["CATEGORY", "MONTHLY LIMIT"], rows, right={1}), file=out)
    return 0


def cmd_budget_rm(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    ledger.remove_budget(args.category)
    print(f"Removed budget for {args.category}", file=out)
    return 0


def cmd_recurring_add(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    cents = abs(parse_amount(args.amount)) * (1 if args.income else -1)
    start = parse_month(args.start) if args.start else month_of(_today(args))
    rule = ledger.add_rule(args.name, cents, args.category, args.day, start)
    print(
        f"Added recurring #{rule.id} {rule.name!r}: {format_cents(cents, signed=True)} "
        f"on day {rule.day_of_month} from {rule.start_month}",
        file=out,
    )
    return 0


def cmd_recurring_list(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    rules = ledger.rules()
    if not rules:
        print("No recurring transactions.", file=out)
        return 0
    rows = [
        [
            str(r.id),
            r.name,
            _money(r.amount_cents, signed=True),
            r.category,
            str(r.day_of_month),
            r.last_applied_month or "never",
        ]
        for r in rules
    ]
    print(
        table(["ID", "NAME", "AMOUNT", "CATEGORY", "DAY", "LAST POSTED"], rows, right={0, 2, 4}),
        file=out,
    )
    return 0


def cmd_recurring_rm(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    rule = ledger.remove_rule(args.id)
    print(f"Removed recurring #{rule.id} {rule.name!r}", file=out)
    return 0


def cmd_recurring_apply(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    posted = ledger.apply_recurring(_today(args))
    if not posted:
        print("Nothing due.", file=out)
        return 0
    print(f"Posted {len(posted)} recurring transaction(s):", file=out)
    _print_txns(out, posted)
    return 0


def cmd_import(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    result = import_csv(ledger, Path(args.file), dry_run=args.dry_run)
    verb = "Would import" if args.dry_run else "Imported"
    print(
        f"{verb} {len(result.to_add)} of {result.read} row(s); {result.skipped} already present.",
        file=out,
    )
    return 0


def cmd_export(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    start = end = None
    if args.month:
        start, end = month_bounds(parse_month(args.month))
    txns = ledger.query(start=start, end=end)
    if args.file == "-":
        write_csv(out, txns)
        return 0
    with open(args.file, "w", newline="", encoding="utf-8") as stream:
        count = write_csv(stream, txns)
    print(f"Exported {count} transaction(s) to {args.file}", file=out)
    return 0


def cmd_categories(ledger: Ledger, args: argparse.Namespace, out: TextIO) -> int:
    for name in ledger.categories():
        print(name, file=out)
    return 0


# -- parser -----------------------------------------------------------------


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="tally",
        description="Local-first personal finance tracker. Data lives in a single SQLite file.",
    )
    parser.add_argument("--version", action="version", version=f"tally {__version__}")
    parser.add_argument(
        "--db",
        type=Path,
        help="database file (default: $TALLY_DB or ~/.local/share/tally/tally.db)",
    )
    parser.add_argument("--today", help=argparse.SUPPRESS)
    sub = parser.add_subparsers(dest="command", required=True, metavar="COMMAND")

    def command(
        name: str,
        handler: Handler,
        help_text: str,
        parent: argparse._SubParsersAction[argparse.ArgumentParser] = sub,
    ) -> argparse.ArgumentParser:
        p = parent.add_parser(name, help=help_text, description=help_text)
        p.set_defaults(handler=handler)
        return p

    for name, handler, text in (
        ("spend", cmd_spend, "record an expense"),
        ("earn", cmd_earn, "record income"),
    ):
        p = command(name, handler, text)
        p.add_argument("amount", help="e.g. 12.50")
        p.add_argument("category", help="e.g. groceries")
        p.add_argument("-n", "--note", help="description")
        p.add_argument("-d", "--date", help="YYYY-MM-DD, 'today' or 'yesterday'")

    p = command("list", cmd_list, "list transactions")
    p.add_argument("-m", "--month", help="YYYY-MM")
    p.add_argument("-c", "--category")
    p.add_argument("-s", "--search", help="text to find in descriptions")
    p.add_argument("-l", "--limit", type=int)

    p = command("edit", cmd_edit, "change a transaction")
    p.add_argument("id", type=int)
    p.add_argument("-a", "--amount", help="new amount; keeps expense/income unless signed")
    p.add_argument("-c", "--category")
    p.add_argument("-n", "--note")
    p.add_argument("-d", "--date")

    p = command("delete", cmd_delete, "delete a transaction")
    p.add_argument("id", type=int)

    p = command("report", cmd_report, "monthly summary with budget usage")
    p.add_argument("-m", "--month", help="YYYY-MM (default: this month)")

    p = command("trend", cmd_trend, "income and spending over recent months")
    p.add_argument("-m", "--month", help="last month to show (default: this month)")
    p.add_argument("-n", "--months", type=int, default=6)

    budget = command("budget", cmd_budget_list, "manage monthly budgets")
    bsub = budget.add_subparsers(dest="budget_command", metavar="ACTION")
    p = command("set", cmd_budget_set, "set a category's monthly limit", bsub)
    p.add_argument("category")
    p.add_argument("limit")
    command("list", cmd_budget_list, "show budgets", bsub)
    p = command("rm", cmd_budget_rm, "remove a budget", bsub)
    p.add_argument("category")

    recurring = command("recurring", cmd_recurring_list, "manage recurring transactions")
    rsub = recurring.add_subparsers(dest="recurring_command", metavar="ACTION")
    p = command("add", cmd_recurring_add, "add a monthly recurring transaction", rsub)
    p.add_argument("name")
    p.add_argument("amount")
    p.add_argument("category")
    p.add_argument("--day", type=int, default=1, help="day of month, 1-28 (default 1)")
    p.add_argument("--start", help="first month, YYYY-MM (default: this month)")
    p.add_argument("--income", action="store_true", help="money in rather than out")
    command("list", cmd_recurring_list, "show recurring transactions", rsub)
    p = command("rm", cmd_recurring_rm, "remove a recurring transaction", rsub)
    p.add_argument("id", type=int)
    command("apply", cmd_recurring_apply, "post everything that has come due", rsub)

    p = command("import", cmd_import, "import transactions from CSV (idempotent)")
    p.add_argument("file")
    p.add_argument("--dry-run", action="store_true", help="show what would be imported")

    p = command("export", cmd_export, "export transactions to CSV")
    p.add_argument("file", help="output path, or - for stdout")
    p.add_argument("-m", "--month")

    command("categories", cmd_categories, "list categories in use")
    return parser


def main(argv: Sequence[str] | None = None, out: TextIO | None = None) -> int:
    out = out or sys.stdout
    args = build_parser().parse_args(argv)
    try:
        with Ledger(args.db or default_db_path()) as ledger:
            handler: Handler = args.handler
            return handler(ledger, args, out)
    except TallyError as exc:
        print(f"tally: error: {exc}", file=sys.stderr)
        return 1
