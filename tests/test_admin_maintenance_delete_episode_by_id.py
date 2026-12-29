"""Deleting one episode row by its own id.

Episode deletion is keyed by video id, and a video can carry more than one episode
row. Deleting by row id reaches the intended row without touching its twin.
"""
import pytest
from database import Database
from admin_maintenance import Maintenance


LEGACY_EPISODES = (
    'CREATE TABLE episodes (id TEXT PRIMARY KEY, video_id TEXT NOT NULL, video_url TEXT NOT NULL, '
    'channel_id TEXT, channel_name TEXT, title TEXT, language TEXT DEFAULT "he", analysis_date TEXT, '
    'published_at TEXT, transcript TEXT, segments TEXT, food_trends TEXT, episode_summary TEXT, '
    'created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)'
)


@pytest.fixture
def setup(tmp_path):
    import sqlite3
    db_path = tmp_path / 'test.db'
    # Production carries more than one episode row for a video, so the fixture
    # builds the pre-constraint episodes table the delete-by-id route exists for.
    conn = sqlite3.connect(db_path)
    conn.execute(LEGACY_EPISODES)
    conn.commit()
    conn.close()
    db = Database(str(db_path))
    with db.get_connection() as c:
        # The same video twice: one row holds the review, one is an empty leftover.
        c.execute('INSERT INTO episodes(id,video_id,video_url,title) VALUES(?,?,?,?)',
                  ('good', 'vid1', 'https://example.invalid/vid1', 'פרק 184'))
        c.execute('INSERT INTO episodes(id,video_id,video_url,title) VALUES(?,?,?,?)',
                  ('empty', 'vid1', 'https://example.invalid/vid1', 'פרק 184'))
        c.execute('INSERT INTO restaurants(id,episode_id,name_hebrew,city) VALUES(?,?,?,?)',
                  ('r1', 'good', 'מנטנטן', 'תל אביב'))
        c.execute('INSERT INTO episode_mentions(id,episode_id,restaurant_id,video_id,name_hebrew,verdict,timestamp_seconds,host_quotes) '
                  'VALUES(?,?,?,?,?,?,?,?)',
                  ('m1', 'good', 'r1', 'vid1', 'מנטנטן', 'add_to_page', 840, '["ציטוט"]'))
    return db, Maintenance(db)


def test_delete_by_id_removes_only_that_row(setup):
    db, s = setup
    preview = s.preview_delete_by_id('empty')
    assert preview['impact']['episode_id'] == 'empty'
    assert preview['impact']['mentions_deleted'] == 0

    s.delete_episode_by_id('empty', preview['revision'], 'admin')
    with db.get_connection() as c:
        assert c.execute("SELECT COUNT(*) FROM episodes WHERE id='empty'").fetchone()[0] == 0
        assert c.execute("SELECT COUNT(*) FROM episodes WHERE id='good'").fetchone()[0] == 1
        assert c.execute("SELECT COUNT(*) FROM restaurants WHERE id='r1'").fetchone()[0] == 1
        assert c.execute("SELECT COUNT(*) FROM episode_mentions WHERE id='m1'").fetchone()[0] == 1


def test_delete_by_id_unknown_row_is_404(setup):
    _, s = setup
    with pytest.raises(LookupError):
        s.preview_delete_by_id('nope')


def test_delete_by_id_rejects_stale_revision(setup):
    db, s = setup
    preview = s.preview_delete_by_id('empty')
    with db.get_connection() as c:
        c.execute("UPDATE episodes SET title='changed' WHERE id='empty'")
        c.commit()
    from admin_maintenance import Conflict
    with pytest.raises(Conflict):
        s.delete_episode_by_id('empty', preview['revision'], 'admin')
