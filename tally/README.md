# tally 💸

**A fast, local-first personal finance tracker for the terminal.**

Track spending, set monthly budgets, automate recurring bills and import bank
exports, all from the command line. Your data stays on your machine in a single
SQLite file. Zero runtime dependencies: just Python's standard library.

```
$ tally report
Report for 2026-11
  Income          4,200.00
  Expenses        1,852.18
  Net            +2,347.82
  Saved              55.9%

CATEGORY          SPENT                    BUDGET / USED
─────────────  ────────  ────────────────  ─────────────
housing        1,200.00  ██████████▍       —
groceries        312.40  ███████████▏      450.00   69%
dining           192.80  ███████████████▍  200.00   96%
fun               89.99  █████████▋        150.00   60%
transport         41.00  ▍                 —
subscriptions     15.99  ▏                 —
```

## Features

- **Quick entry**: `tally spend 12.50 coffee -n "Flat white"`, with dates like `yesterday`
- **Budgets** per category, with warnings at 80% and when you go over
- **Recurring transactions** (rent, salary, subscriptions) that back-fill missed
  months and never double-post
- **Idempotent CSV import**: re-import an overlapping bank export and only new rows are added
- **Reports and trends**: monthly breakdowns, savings rate, multi-month trend with sparkline
- **Search and filter** by month, category or description text
- **Plays well with pipes**: color only on a TTY, honours [`NO_COLOR`](https://no-color.org),
  `tally export -` writes CSV to stdout

## Install

```bash
git clone https://github.com/sahil00-code/sahil-dubey-.git
cd sahil-dubey-/tally
pip install .
```

Requires Python 3.10+. Data is stored at `~/.local/share/tally/tally.db`
(override with `--db PATH` or the `TALLY_DB` environment variable).

## Usage

```bash
# Record transactions
tally earn 4200 salary -n "November pay"
tally spend 42.10 groceries -n "Weekly shop"
tally spend 18 dining -d yesterday

# Browse
tally list --month 2026-11
tally list --category dining --search sushi
tally edit 7 --amount 20          # keeps it an expense
tally delete 7

# Budgets
tally budget set groceries 450
tally budget                      # list budgets

# Recurring
tally recurring add Rent 1200 housing --day 1
tally recurring add Salary 4200 salary --day 25 --income
tally recurring apply             # post everything due (safe to run daily via cron)

# Insights
tally report --month 2026-10
tally trend --months 12

# Data in and out
tally import bank.csv --dry-run
tally import bank.csv
tally export backup.csv
```

CSV files use the columns `date,amount,category,description` (negative amounts
are expenses; `description` is optional; header names are case-insensitive).

## Design notes

| Decision | Why |
| --- | --- |
| Money stored as **integer cents** and parsed via `Decimal` | Floats can't represent 0.10 exactly; rounding happens once, at input |
| **Versioned schema migrations** via `PRAGMA user_version` | Existing databases upgrade in place; a newer DB is refused rather than corrupted |
| **Explicit transactions** (`BEGIN`/`COMMIT`) | A failing CSV import or recurring run leaves the ledger untouched |
| Import de-duplication by **multiset count** of `(date, amount, category, description)` | Re-imports are no-ops, yet two genuine identical coffees on one day are both kept |
| Recurring rules track **last posted month** | `apply` is idempotent and back-fills months you missed |
| Layers: `cli` → `reports` → `db` → `models` | Only `db.py` touches SQL; commands are thin and unit-testable |

```
src/tally/
├── cli.py       argparse commands and output
├── reports.py   monthly summaries and trends (pure aggregation)
├── db.py        SQLite repository, migrations, recurring engine
├── csvio.py     CSV import/export with duplicate detection
├── render.py    tables, bar charts, sparklines, ANSI color
├── money.py     cents parsing and formatting
├── dates.py     month arithmetic
└── models.py    dataclasses
```

## Development

```bash
pip install -e ".[dev]"
pytest            # 46 tests
ruff check .      # lint
mypy src          # strict type checking
```

CI runs all three on Python 3.10–3.13 for every push.

## License

MIT
