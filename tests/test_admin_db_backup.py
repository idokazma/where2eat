"""Admin database backup download: auth, a consistent SQLite copy, cleanup."""
import inspect
import os
import sqlite3
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from routers.admin import router, get_current_user, download_database_backup


@pytest.fixture
def data_dir(monkeypatch):
    with tempfile.TemporaryDirectory() as d:
        monkeypatch.setenv('DATABASE_DIR', d)
        yield Path(d)


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def _make_db(path: Path):
    conn = sqlite3.connect(str(path))
    conn.execute('CREATE TABLE restaurants (id TEXT, name_hebrew TEXT)')
    conn.executemany('INSERT INTO restaurants VALUES (?, ?)', [('a', 'אחת'), ('b', 'שתיים')])
    conn.commit()
    conn.close()


def test_backup_without_login_is_rejected(client, data_dir):
    _make_db(data_dir / 'where2eat.db')
    assert client.get('/api/admin/backup/database').status_code in (401, 403)


def test_backup_as_editor_is_forbidden(client, data_dir):
    _make_db(data_dir / 'where2eat.db')
    client.app.dependency_overrides[get_current_user] = lambda: {'id': 'e', 'role': 'editor'}
    assert client.get('/api/admin/backup/database').status_code == 403


def test_backup_as_admin_returns_readable_copy(client, data_dir):
    _make_db(data_dir / 'where2eat.db')
    client.app.dependency_overrides[get_current_user] = lambda: {'id': 'a', 'role': 'admin'}
    before = set(os.listdir(tempfile.gettempdir()))
    r = client.get('/api/admin/backup/database')
    assert r.status_code == 200
    assert 'where2eat-backup-' in r.headers['content-disposition']
    out = data_dir / 'copy.db'
    out.write_bytes(r.content)
    conn = sqlite3.connect(str(out))
    assert conn.execute('SELECT COUNT(*) FROM restaurants').fetchone()[0] == 2
    conn.close()
    leftover = [f for f in set(os.listdir(tempfile.gettempdir())) - before if f.startswith('where2eat-backup-')]
    assert leftover == []


def test_backup_without_database_is_404(client, data_dir):
    client.app.dependency_overrides[get_current_user] = lambda: {'id': 'a', 'role': 'admin'}
    assert client.get('/api/admin/backup/database').status_code == 404


def test_backup_handler_runs_off_the_event_loop():
    # A sync handler runs in FastAPI's thread pool, so VACUUM INTO does not
    # block other requests while the copy is made.
    assert not inspect.iscoroutinefunction(download_database_backup)
