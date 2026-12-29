"""Seeding a video twice keeps one episode row.

A deployment without a unique index on episodes.video_id used to accept a second
row for the same video, so a re-seed split its mentions across two episodes.
"""
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))


def payload(title):
    return {
        'episode': {'video_id': 'vid1', 'title': title, 'channel_name': 'מדברים מהבטן',
                    'published_at': '2026-12-23'},
        'restaurants': [{'name_hebrew': 'נונה', 'verdict': 'reference_only',
                         'location': {'city': 'אילת'}, 'host_quotes': ['פיצה בסגנון ניו יורק']}],
    }


LEGACY_EPISODES = (
    'CREATE TABLE episodes (id TEXT PRIMARY KEY, video_id TEXT NOT NULL, video_url TEXT NOT NULL, '
    'channel_id TEXT, channel_name TEXT, title TEXT, language TEXT DEFAULT "he", analysis_date TEXT, '
    'published_at TEXT, transcript TEXT, segments TEXT, food_trends TEXT, episode_summary TEXT, '
    'created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)'
)


def _seed_client(tmp_path, monkeypatch, legacy_episodes=False):
    monkeypatch.setenv('DATABASE_DIR', str(tmp_path))
    db_path = tmp_path / 'where2eat.db'
    if legacy_episodes:
        # A deployment whose episodes table predates the UNIQUE(video_id) constraint.
        import sqlite3
        conn = sqlite3.connect(db_path)
        conn.execute(LEGACY_EPISODES)
        conn.commit()
        conn.close()
    import database
    database._db_instance = None
    db = database.Database(str(db_path))
    from routers import episodes
    from routers.admin import get_current_user
    app = FastAPI()
    app.include_router(episodes.router)
    app.dependency_overrides[get_current_user] = lambda: {'id': 'admin', 'role': 'admin'}
    return TestClient(app), db


@pytest.fixture
def seed_client(tmp_path, monkeypatch):
    client, db = _seed_client(tmp_path, monkeypatch)
    yield client, db
    import database
    database._db_instance = None


@pytest.fixture
def legacy_seed_client(tmp_path, monkeypatch):
    client, db = _seed_client(tmp_path, monkeypatch, legacy_episodes=True)
    yield client, db
    import database
    database._db_instance = None


def test_reseeding_updates_the_same_episode_row(seed_client):
    client, db = seed_client
    first = client.post('/api/episodes/seed', json=payload('ראשון'))
    assert first.status_code == 200, first.text
    second = client.post('/api/episodes/seed', json=payload('שני'))
    assert second.status_code == 200, second.text

    with db.get_connection() as conn:
        rows = conn.execute('SELECT id, title FROM episodes WHERE video_id = ?', ('vid1',)).fetchall()
    assert len(rows) == 1
    assert rows[0]['title'] == 'שני'
    assert first.json()['episode_id'] == second.json()['episode_id'] == rows[0]['id']


def test_reseeding_does_not_add_a_row_beside_an_existing_duplicate(legacy_seed_client):
    client, db = legacy_seed_client
    assert client.post('/api/episodes/seed', json=payload('ראשון')).status_code == 200
    with db.get_connection() as conn:
        conn.execute("INSERT INTO episodes(id,video_id,video_url,title) VALUES(?,?,?,?)",
                     ('legacy-dup', 'vid1', 'https://example.invalid/vid1', 'כפול'))
        conn.commit()

    assert client.post('/api/episodes/seed', json=payload('שני')).status_code == 200
    with db.get_connection() as conn:
        rows = conn.execute('SELECT id FROM episodes WHERE video_id = ? ORDER BY created_at, id',
                            ('vid1',)).fetchall()
    assert len(rows) == 2, 're-seeding must not add a third row'
