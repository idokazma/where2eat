"""Article episodes get a cover from a place they review, never from the publisher.

docs/ARTICLE-SOURCES.md: photos must come from the venue's own site or socials;
article photos are not stored or shown. So the cover of an `article-*` episode is
the stored photo of one of its places, our own stored copy first.
"""
import sys
from pathlib import Path
from unittest.mock import Mock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))
from routers import episodes  # noqa: E402

OWN = 'https://where2eat-production.up.railway.app/api/venue-images/abc'
OTHER = 'https://res.cloudinary.com/ontopo/image/upload/x.jpg'


def _ep(video_id, title='כתבה'):
    return {
        'id': f'id-{video_id}', 'video_id': video_id, 'title': title,
        'channel_name': 'mako Eats', 'published_at': '2026-12-01',
        'episode_summary': None, 'video_url': 'https://www.mako.co.il/a.htm',
        'add_to_page_count': 1, 'reference_only_count': 0, 'tasted_count': 1, 'mentioned_count': 0,
    }


def _m(name, image, verdict='add_to_page', level='נטעם'):
    return {'id': f'm-{name}', 'restaurant_id': f'r-{name}', 'name_hebrew': name,
            'verdict': verdict, 'mention_level': level, 'image_url': image}


def _client(monkeypatch, eps, mentions_by_id):
    db = Mock()
    db.get_episodes_with_mention_counts.return_value = eps
    db.get_episode_mentions.side_effect = lambda vid: mentions_by_id.get(vid, [])
    monkeypatch.setattr(episodes, '_get_sqlite_db', lambda: db)
    app = FastAPI()
    app.include_router(episodes.router)
    return TestClient(app), db


def test_article_cover_prefers_our_own_stored_photo(monkeypatch):
    tc, _ = _client(monkeypatch, [_ep('article-a1')], {'article-a1': [_m('א', OTHER), _m('ב', OWN)]})
    assert tc.get('/api/episodes/article-a1').json()['episode']['thumbnail_url'] == OWN
    assert tc.get('/api/episodes').json()['episodes'][0]['thumbnail_url'] == OWN


def test_article_cover_falls_back_to_another_direct_photo(monkeypatch):
    tc, _ = _client(monkeypatch, [_ep('article-a1')], {'article-a1': [_m('א', OTHER)]})
    assert tc.get('/api/episodes/article-a1').json()['episode']['thumbnail_url'] == OTHER


def test_article_cover_skips_mention_only_and_signed_google_links(monkeypatch):
    google = 'https://maps.googleapis.com/maps/api/place/photo?photo_reference=x&key=y'
    tc, _ = _client(monkeypatch, [_ep('article-a1')], {'article-a1': [
        _m('א', OWN, verdict='reference_only', level='הוזכר'),
        _m('ב', google),
        _m('ג', 'http://insecure.example/x.jpg'),
    ]})
    assert tc.get('/api/episodes/article-a1').json()['episode']['thumbnail_url'] is None


def test_article_cover_never_fetches_the_article_page(monkeypatch):
    tc, _ = _client(monkeypatch, [_ep('article-a1')], {'article-a1': []})
    with patch('urllib.request.urlopen') as urlopen:
        assert tc.get('/api/episodes').json()['episodes'][0]['thumbnail_url'] is None
        urlopen.assert_not_called()


def test_youtube_episodes_keep_youtube_thumbnail_without_mention_lookup(monkeypatch):
    tc, db = _client(monkeypatch, [_ep('yzgNbXnB7k0')], {})
    assert tc.get('/api/episodes').json()['episodes'][0]['thumbnail_url'].endswith('yzgNbXnB7k0/hqdefault.jpg')
    db.get_episode_mentions.assert_not_called()
