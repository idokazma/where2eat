"""Article sources: a written review seeded as an `article-` episode.

An article has no timeline, so the publication check requires the reviewer's
quote to appear in the article text itself instead of a timed transcript.
"""
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))

ARTICLE_URL = 'https://www.mako.co.il/food-restaurants/example.htm'
ARTICLE_TEXT = 'הקינוחים כאן הם   אחת הסיבות\nהמרכזיות להגיע הנה. פנקוטה מופתית.'
QUOTE = 'הקינוחים כאן הם אחת הסיבות המרכזיות להגיע הנה'
CANONICAL_ID = 'dbe58419-7e3a-4343-a609-6e8b6a48b128'


def article_row(**overrides):
    row = {
        'name_hebrew': 'פסאז׳',
        'verdict': 'add_to_page',
        'sub_tag': 'נטעם',
        'publication_review': {
            'identity': {
                'status': 'verified', 'source_url': 'https://venue.example/about',
                'source_name': 'Passage', 'transcript_name': 'פסאז׳',
                'context_clues': {'city': 'תל אביב', 'address': 'צהלה'},
            },
            'discussion': {
                'kind': 'article', 'video_id': 'article-test1',
                'all_occurrences_reviewed': True, 'quote': QUOTE,
            },
            'photo': {'status': 'unavailable', 'reason': 'Canonical venue photo handled separately'},
        },
        'host_quotes': [QUOTE],
    }
    row.update(overrides)
    return row


def payload(restaurants, **episode):
    ep = {'video_id': 'article-test1', 'video_url': ARTICLE_URL,
          'title': 'פסאז׳: ביקורת', 'channel_name': 'mako Eats', 'published_at': '2026-11-26'}
    ep.update(episode)
    return {'episode': ep, 'restaurants': restaurants, 'article_text': ARTICLE_TEXT}


@pytest.fixture
def seed_client(tmp_path, monkeypatch):
    monkeypatch.setenv('DATABASE_DIR', str(tmp_path))
    import database
    database._db_instance = None
    db = database.Database(str(tmp_path / 'where2eat.db'))
    from routers import episodes
    from routers.admin import get_current_user
    app = FastAPI()
    app.include_router(episodes.router)
    app.dependency_overrides[get_current_user] = lambda: {'id': 'admin', 'role': 'admin'}
    yield TestClient(app), db
    database._db_instance = None


def test_article_review_attaches_to_canonical_without_video_fields(seed_client):
    client, db = seed_client
    canonical_id = db.create_restaurant(name_hebrew='פסאז׳', city='תל אביב', host_comments='podcast review')
    response = client.post('/api/episodes/seed', json=payload([article_row(canonical_restaurant_id=canonical_id)]))
    assert response.status_code == 200, response.text
    assert response.json()['mentions_added'] == 1
    reviews = db.get_restaurant_reviews(canonical_id)
    assert len(reviews) == 1
    assert reviews[0]['video_id'] == 'article-test1'
    assert reviews[0]['youtube_url'] == ARTICLE_URL  # no &t= suffix on an article link
    assert reviews[0]['channel_name'] == 'mako Eats'
    assert db.get_restaurant(canonical_id)['host_comments'] == 'podcast review'


def test_episode_detail_has_article_link_and_no_youtube_cover(seed_client):
    client, db = seed_client
    canonical_id = db.create_restaurant(name_hebrew='פסאז׳', city='תל אביב')
    client.post('/api/episodes/seed', json=payload([article_row(canonical_restaurant_id=canonical_id)]))
    detail = client.get('/api/episodes/article-test1').json()['episode']
    assert detail['video_url'] == ARTICLE_URL
    assert detail['thumbnail_url'] is None


def test_quote_must_be_in_article_text(seed_client):
    client, db = seed_client
    row = article_row()
    row['publication_review']['discussion']['quote'] = 'a sentence the article never contained'
    response = client.post('/api/episodes/seed', json=payload([row]))
    assert response.status_code == 422
    assert 'discussion_quote_not_in_article' in response.json()['detail']['blockers'][0]['issues']
    with db.get_connection() as conn:
        assert conn.execute('SELECT COUNT(*) FROM episodes').fetchone()[0] == 0


def test_article_discussion_kind_and_id_must_match(seed_client):
    client, _ = seed_client
    row = article_row()
    row['publication_review']['discussion']['video_id'] = 'article-other'
    response = client.post('/api/episodes/seed', json=payload([row]))
    assert response.status_code == 422
    assert 'discussion_not_reviewed' in response.json()['detail']['blockers'][0]['issues']


@pytest.mark.parametrize('episode', [
    {'video_url': 'https://www.youtube.com/watch?v=abc'},
    {'video_url': 'http://www.mako.co.il/x.htm'},
    {'video_url': ''},
])
def test_article_needs_https_non_youtube_link(seed_client, episode):
    client, _ = seed_client
    response = client.post('/api/episodes/seed', json=payload([article_row()], **episode))
    assert response.status_code == 400


def test_article_needs_article_text(seed_client):
    client, _ = seed_client
    body = payload([article_row()])
    del body['article_text']
    assert client.post('/api/episodes/seed', json=body).status_code == 400


def test_reference_only_mentions_need_no_review(seed_client):
    client, db = seed_client
    row = {'name_hebrew': 'נונה', 'verdict': 'reference_only', 'sub_tag': 'הוזכר',
           'location': {'city': 'אילת'}, 'host_quotes': ['פיצה בסגנון ניו יורק']}
    response = client.post('/api/episodes/seed', json=payload([row]))
    assert response.status_code == 200, response.text
    detail = client.get('/api/episodes/article-test1').json()
    assert [m['name_hebrew'] for m in detail['mentions']['reference_only']] == ['נונה']


def test_youtube_episodes_unchanged(seed_client):
    client, _ = seed_client
    response = client.post('/api/episodes/seed', json={
        'episode': {'video_id': 'abc123'}, 'restaurants': [{'name_hebrew': 'x', 'verdict': 'add_to_page'}]})
    assert response.status_code == 422
