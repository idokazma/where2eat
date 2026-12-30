"""Repointing a podcast episode at its real upload.

A podcast episode seeded under a generated `podcast-<guid>` id gets a dead watch
button and a blank tile, because the site builds both from the video id. The row is
moved to the real id rather than seeded again under it, so the episode keeps its
mentions and its cards.
"""
import pytest
from database import Database
from admin_maintenance import Maintenance, Conflict


@pytest.fixture
def setup(tmp_path):
    db = Database(str(tmp_path / 'test.db'))
    with db.get_connection() as c:
        c.execute('INSERT INTO episodes(id,video_id,video_url,title) VALUES(?,?,?,?)',
                  ('ep184', 'podcast-guid', 'https://podfollow.com/x/view', 'פרק 184'))
        c.execute('INSERT INTO episodes(id,video_id,video_url,title) VALUES(?,?,?,?)',
                  ('other', 'vidOther', 'https://example.invalid/o', 'פרק אחר'))
        c.execute('INSERT INTO restaurants(id,episode_id,video_id,video_url,name_hebrew,city) VALUES(?,?,?,?,?,?)',
                  ('r1', 'ep184', 'podcast-guid', 'https://podfollow.com/x/view', 'מנטנטן', 'תל אביב'))
        c.execute('INSERT INTO episode_mentions(id,episode_id,restaurant_id,video_id,name_hebrew,verdict,timestamp_seconds,host_quotes) '
                  'VALUES(?,?,?,?,?,?,?,?)',
                  ('m1', 'ep184', 'r1', 'podcast-guid', 'מנטנטן', 'add_to_page', 840, '["ציטוט"]'))
    return db, Maintenance(db)


def test_repoint_moves_episode_mentions_and_cards(setup):
    db, s = setup
    preview = s.preview_video_id('ep184', 'LzbCdJXHZyM')
    assert preview['impact']['old_video_id'] == 'podcast-guid'
    assert preview['impact']['mentions_repointed'] == 1
    assert preview['impact']['restaurants_repointed'] == 1
    assert preview['video_url'] == 'https://www.youtube.com/watch?v=LzbCdJXHZyM'

    s.set_video_id('ep184', 'LzbCdJXHZyM', '', preview['revision'], 'admin')
    with db.get_connection() as c:
        assert c.execute("SELECT video_id FROM episodes WHERE id='ep184'").fetchone()[0] == 'LzbCdJXHZyM'
        assert c.execute("SELECT video_url FROM episodes WHERE id='ep184'").fetchone()[0] == 'https://www.youtube.com/watch?v=LzbCdJXHZyM'
        assert c.execute("SELECT video_id FROM episode_mentions WHERE id='m1'").fetchone()[0] == 'LzbCdJXHZyM'
        assert c.execute("SELECT video_id FROM restaurants WHERE id='r1'").fetchone()[0] == 'LzbCdJXHZyM'
        # Mentions and cards survive the move.
        assert c.execute("SELECT COUNT(*) FROM episode_mentions WHERE episode_id='ep184'").fetchone()[0] == 1
        assert c.execute("SELECT COUNT(*) FROM restaurants WHERE id='r1'").fetchone()[0] == 1


def test_repoint_refuses_an_id_another_row_uses(setup):
    _, s = setup
    with pytest.raises(Conflict):
        s.preview_video_id('ep184', 'vidOther')


def test_repoint_refuses_generated_ids_and_no_ops(setup):
    _, s = setup
    with pytest.raises(ValueError):
        s.preview_video_id('ep184', 'podcast-another-guid')
    with pytest.raises(ValueError):
        s.preview_video_id('ep184', 'podcast-guid')


def test_repoint_unknown_row_is_404(setup):
    _, s = setup
    with pytest.raises(LookupError):
        s.preview_video_id('nope', 'LzbCdJXHZyM')


def test_undo_restores_the_generated_id(setup):
    db, s = setup
    preview = s.preview_video_id('ep184', 'LzbCdJXHZyM')
    op = s.set_video_id('ep184', 'LzbCdJXHZyM', '', preview['revision'], 'admin')
    s.undo(op['operation_id'], 'admin')
    with db.get_connection() as c:
        assert c.execute("SELECT video_id FROM episodes WHERE id='ep184'").fetchone()[0] == 'podcast-guid'
        assert c.execute("SELECT video_id FROM episode_mentions WHERE id='m1'").fetchone()[0] == 'podcast-guid'
        assert c.execute("SELECT video_id FROM restaurants WHERE id='r1'").fetchone()[0] == 'podcast-guid'


def test_repoint_leaves_the_published_id_working(setup):
    db, s = setup
    preview = s.preview_video_id('ep184', 'LzbCdJXHZyM')
    s.set_video_id('ep184', 'LzbCdJXHZyM', '', preview['revision'], 'admin')
    with db.get_connection() as c:
        row = c.execute("SELECT episode_id FROM episode_video_aliases WHERE old_video_id='podcast-guid'").fetchone()
    assert row['episode_id'] == 'ep184'


def test_undo_drops_the_alias(setup):
    db, s = setup
    preview = s.preview_video_id('ep184', 'LzbCdJXHZyM')
    op = s.set_video_id('ep184', 'LzbCdJXHZyM', '', preview['revision'], 'admin')
    s.undo(op['operation_id'], 'admin')
    with db.get_connection() as c:
        assert c.execute("SELECT COUNT(*) FROM episode_video_aliases WHERE old_video_id='podcast-guid'").fetchone()[0] == 0
