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


# --- The episode 184 case: the same podcast episode seeded under two different ids ---

PODCAST_URL = 'https://podfollow.com/mdbrym-mhbtn/episode/2c194f4b/view'


def podcast(video_id, **episode):
    body = payload('מטבע לשון | מדברים מהבטן, פרק 184')
    body['episode'] = {**body['episode'], 'video_id': video_id, 'video_url': PODCAST_URL, **episode}
    return body


def episode_count(db):
    with db.get_connection() as conn:
        return conn.execute('SELECT COUNT(*) FROM episodes').fetchone()[0]


def test_same_episode_link_under_another_id_is_refused(seed_client):
    client, db = seed_client
    assert client.post('/api/episodes/seed', json=podcast('podcast-c90e60f2-cefe-11f1')).status_code == 200
    again = client.post('/api/episodes/seed', json=podcast('podcast-c90e60f2-fece-11f1', title='כותרת אחרת'))
    assert again.status_code == 409, again.text
    assert 'podcast-c90e60f2-cefe-11f1' in again.text
    assert episode_count(db) == 1


def test_same_channel_and_title_under_another_id_is_refused(seed_client):
    client, db = seed_client
    assert client.post('/api/episodes/seed', json=podcast('podcast-a')).status_code == 200
    again = client.post('/api/episodes/seed', json=podcast('podcast-b', video_url='https://podfollow.com/other/view'))
    assert again.status_code == 409, again.text
    assert episode_count(db) == 1


def test_reseeding_the_same_id_is_still_allowed(seed_client):
    client, db = seed_client
    assert client.post('/api/episodes/seed', json=podcast('podcast-a')).status_code == 200
    assert client.post('/api/episodes/seed', json=podcast('podcast-a')).status_code == 200
    assert episode_count(db) == 1


@pytest.mark.parametrize('change, blocker', [
    ({'episode': {'video_url': None}}, 'episode_video_url_required'),
    ({'episode': {'published_at': None}}, 'episode_published_at_required'),
    ({'restaurant': {'verdict': 'approved'}}, 'verdict_invalid'),
    ({'restaurant': {'verdict': None}}, 'verdict_invalid'),
    ({'restaurant': {'sub_tag': 'tasted'}}, 'mention_level_invalid'),
])
def test_seed_that_would_publish_broken_records_is_refused_before_any_write(seed_client, change, blocker):
    client, db = seed_client
    body = podcast('podcast-a')
    body['episode'].update(change.get('episode', {}))
    body['restaurants'][0].update(change.get('restaurant', {}))
    res = client.post('/api/episodes/seed', json=body)
    assert res.status_code == 422, res.text
    assert blocker in res.text
    assert episode_count(db) == 0
    with db.get_connection() as conn:
        assert conn.execute('SELECT COUNT(*) FROM restaurants').fetchone()[0] == 0


def test_a_youtube_video_may_leave_out_the_link(seed_client):
    client, db = seed_client
    body = payload('פרק')
    body['episode']['video_id'] = 'dQw4w9WgXcQ'
    assert client.post('/api/episodes/seed', json=body).status_code == 200
    with db.get_connection() as conn:
        assert conn.execute('SELECT video_url FROM episodes').fetchone()[0] == 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
