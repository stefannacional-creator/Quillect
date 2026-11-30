import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "migrate_storage_paths.py"
spec = importlib.util.spec_from_file_location("migrate_storage_paths", SCRIPT)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

B = "documents"


def seed(db):
    db.storage.from_(B).upload("old1.md", b"one")
    db.storage.from_(B).upload("old2.md", b"two")
    db.storage.from_(B).upload("done.md", b"x")  # unused placeholder to prove untouched files stay
    db.seed("documents",
            {"id": "1", "user_id": "u1", "file_name": "old1.md"},
            {"id": "2", "user_id": None, "file_name": "old2.md"},
            {"id": "3", "user_id": "u1", "file_name": "new.md", "storage_path": "u1/new.md"})


def test_dry_run_changes_nothing(db):
    seed(db)
    assert mod.migrate(db, B) == {"moved": 1, "orphans": 1, "failed": 0}
    assert "old1.md" in db.storage.buckets[B] and len(db.tables["documents"]) == 3


def test_apply_moves_the_file_and_records_the_path(db):
    seed(db)
    assert mod.migrate(db, B, apply=True)["moved"] == 1
    assert db.storage.buckets[B]["u1/old1.md"] == b"one" and "old1.md" not in db.storage.buckets[B]
    assert db.tables["documents"][0]["storage_path"] == "u1/old1.md"


def test_orphans_are_kept_unless_asked(db):
    seed(db)
    mod.migrate(db, B, apply=True)
    assert "old2.md" in db.storage.buckets[B]
    mod.migrate(db, B, apply=True, delete_orphans=True)
    assert "old2.md" not in db.storage.buckets[B]
    assert [r["id"] for r in db.tables["documents"]] == ["1", "3"]


def test_second_run_is_a_no_op(db):
    seed(db)
    mod.migrate(db, B, apply=True)
    assert mod.migrate(db, B, apply=True)["moved"] == 0


def test_a_failed_move_is_counted_and_the_row_stays_readable(db):
    seed(db)
    db.storage.fail.add("move")
    assert mod.migrate(db, B, apply=True)["failed"] == 1
    assert db.tables["documents"][0].get("storage_path") is None
