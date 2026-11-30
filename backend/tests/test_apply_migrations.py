import importlib.util
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "apply_migrations.py"
spec = importlib.util.spec_from_file_location("apply_migrations", SCRIPT)
am = importlib.util.module_from_spec(spec)
spec.loader.exec_module(am)


class FakeDatabase:
    """Records the versions inserted into schema_migrations, like the real table would."""

    def __init__(self, fail_on: str | None = None) -> None:
        self.applied: set[str] = set()
        self.statements: list[str] = []
        self.fail_on = fail_on

    def __call__(self, sql: str) -> list[dict]:
        self.statements.append(sql)
        if sql.startswith("select version"):
            return [{"version": v} for v in self.applied]
        if self.fail_on and self.fail_on in sql:
            raise am.MigrationError("syntax error")
        if "insert into schema_migrations" in sql:
            self.applied.add(sql.rsplit("values ('", 1)[1].split("'", 1)[0])
        return []


@pytest.fixture
def folder(tmp_path):
    for name, sql in (("0002_b.sql", "select 2;"), ("0001_a.sql", "select 1;"),
                      ("0003_c.sql", "select 3;")):
        (tmp_path / name).write_text(sql)
    return tmp_path


def test_applies_files_in_name_order_and_records_them(folder):
    db = FakeDatabase()
    assert am.apply_pending(db, folder) == ["0001_a.sql", "0002_b.sql", "0003_c.sql"]
    assert db.applied == {"0001_a.sql", "0002_b.sql", "0003_c.sql"}


def test_second_run_changes_nothing(folder):
    db = FakeDatabase()
    am.apply_pending(db, folder)
    before = len(db.statements)
    assert am.apply_pending(db, folder) == []
    # only the bookkeeping statements ran: ensure-table and the select
    assert len(db.statements) - before == 2


def test_only_new_files_run(folder):
    db = FakeDatabase()
    db.applied = {"0001_a.sql", "0002_b.sql"}
    assert am.apply_pending(db, folder) == ["0003_c.sql"]


def test_a_failing_file_stops_the_run_and_is_not_recorded(folder):
    (folder / "0002_b.sql").write_text("boom")
    db = FakeDatabase(fail_on="boom")
    with pytest.raises(am.MigrationError):
        am.apply_pending(db, folder)
    assert db.applied == {"0001_a.sql"}  # 0002 failed, 0003 never ran


def test_each_file_is_sent_with_its_bookkeeping_insert_in_one_query(folder):
    db = FakeDatabase()
    am.apply_pending(db, folder)
    sent = [s for s in db.statements if s.startswith("select 1;")]
    assert len(sent) == 1 and "insert into schema_migrations (version) values ('0001_a.sql')" in sent[0]


def test_badly_named_files_are_rejected(tmp_path):
    (tmp_path / "add users.sql").write_text("select 1;")
    with pytest.raises(am.MigrationError):
        am.apply_pending(FakeDatabase(), tmp_path)


def test_the_repository_migrations_are_all_well_named():
    names = [p.name for p in am.MIGRATIONS_DIR.glob("*.sql")]
    assert names and am.pending_files(names, set()) == sorted(names)
