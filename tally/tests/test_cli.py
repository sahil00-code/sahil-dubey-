from __future__ import annotations

from pathlib import Path

import pytest

from tests.conftest import Runner


def test_spend_list_and_report(run: Runner) -> None:
    assert run("earn", "3000", "salary", "-n", "November pay", "-d", "2026-11-01")[0] == 0
    code, out = run("spend", "42.10", "Groceries", "-n", "Weekly shop")
    assert code == 0
    assert "Recorded #2: -42.10 groceries on 2026-11-15" in out

    _, out = run("list", "--month", "2026-11")
    assert "Weekly shop" in out and "November pay" in out
    assert "2 transaction(s), net +2,957.90" in out

    _, out = run("report")
    assert "Report for 2026-11" in out
    assert "2,957.90" in out
    assert "98.6%" in out  # savings rate


def test_budget_warnings(run: Runner) -> None:
    run("budget", "set", "food", "100")
    _, out = run("spend", "85", "food")
    assert "85% of food budget used" in out
    _, out = run("spend", "30", "food")
    assert "Over budget for food: 15.00 above 100.00" in out
    _, out = run("budget")
    assert "food" in out and "100.00" in out


def test_edit_keeps_sign_unless_explicit(run: Runner) -> None:
    run("spend", "10", "food")
    _, out = run("edit", "1", "--amount", "12")
    assert "-12.00" in out
    _, out = run("edit", "1", "--amount", "+12", "--category", "refund")
    assert "+12.00" in out and "refund" in out


def test_delete_and_missing_id(run: Runner, capsys: pytest.CaptureFixture[str]) -> None:
    run("spend", "10", "food")
    assert run("delete", "1")[0] == 0
    assert run("delete", "1")[0] == 1
    assert "no transaction with id 1" in capsys.readouterr().err


def test_bad_input_is_a_clean_error(run: Runner, capsys: pytest.CaptureFixture[str]) -> None:
    assert run("spend", "lots", "food")[0] == 1
    assert "invalid amount" in capsys.readouterr().err


def test_recurring_flow(run: Runner) -> None:
    run("recurring", "add", "Rent", "1200", "housing", "--day", "1", "--start", "2026-10")
    run("recurring", "add", "Salary", "4000", "salary", "--day", "25", "--income")
    _, out = run("recurring", "apply")
    assert "Posted 2 recurring transaction(s)" in out  # two rents; salary not due yet
    _, out = run("recurring", "apply")
    assert "Nothing due." in out
    _, out = run("recurring")
    assert "2026-11" in out and "never" in out


def test_import_export_cli(run: Runner, tmp_path: Path) -> None:
    src = tmp_path / "bank.csv"
    src.write_text("date,amount,category,description\n2026-11-02,-9.99,subs,Music\n")
    _, out = run("import", str(src), "--dry-run")
    assert "Would import 1 of 1" in out
    run("import", str(src))
    _, out = run("import", str(src))
    assert "Imported 0 of 1 row(s); 1 already present." in out

    _, out = run("export", "-")
    assert out.splitlines() == ["date,amount,category,description", "2026-11-02,-9.99,subs,Music"]


def test_trend(run: Runner) -> None:
    run("earn", "100", "salary", "-d", "2026-10-01")
    run("spend", "40", "food", "-d", "2026-11-03")
    _, out = run("trend", "-n", "3")
    assert "2026-09" in out and "2026-11" in out
    assert "Net trend:" in out
