from __future__ import annotations

import io
from collections.abc import Iterator
from pathlib import Path

import pytest

from tally.cli import main
from tally.db import Ledger


@pytest.fixture
def ledger() -> Iterator[Ledger]:
    with Ledger(":memory:") as db:
        yield db


class Runner:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path

    def __call__(self, *args: str, today: str = "2026-11-15") -> tuple[int, str]:
        out = io.StringIO()
        code = main(["--db", str(self.db_path), "--today", today, *args], out=out)
        return code, out.getvalue()


@pytest.fixture
def run(tmp_path: Path) -> Runner:
    return Runner(tmp_path / "tally.db")
