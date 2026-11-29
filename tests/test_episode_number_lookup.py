"""Backwards compatibility: /api/episodes/<number> resolves by episode number.

Old site URLs like /episode/176 call /api/episodes/176. Episode numbers come
from the title ("מדברים מהבטן 176", "... | מדברים מהבטן, פרק 136"). Exact
video_id matches always win; a numeric fallback must match exactly one episode.
"""
import sys
from pathlib import Path
from unittest.mock import Mock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))
from routers import episodes  # noqa: E402


def _ep(video_id, title, num=1):
    return {
        'id': f'id-{video_id}', 'video_id': video_id, 'title': title,
        'channel_name': 'מדברים מהבטן - הפודיום', 'published_at': '2026-10-28',
        'episode_summary': None, 'add_to_page_count': 1,
        'reference_only_count': 0, 'tasted_count': 1, 'mentioned_count': 0,
    }


def _mention(video_id):
    return {
        'id': f'm-{video_id}', 'restaurant_id': 'r-1', 'name_hebrew': 'חומוסיה',
        'verdict': 'add_to_page', 'mention_level': 'נטעם', 'video_id': video_id,
    }


@pytest.fixture
def client(monkeypatch):
    db = Mock()
    db.get_episodes_with_mention_counts.return_value = [
        _ep('yzgNbXnB7k0', 'מדברים מהבטן 176'),
        _ep('GNiUaUqPY_Q', 'מדברים מהבטן 175'),
        _ep('aaa111bbb22', 'ביס השבוע | מדברים מהבטן פרק 136'),
        _ep('XMv3j-mnQx0', 'את הפלאפל הזה מוכרים כבר 72 שנה ויש מצב שהוא הכי טוב'),
    ]
    db.get_episode_mentions.side_effect = lambda vid: [_mention(vid)]
    monkeypatch.setattr(episodes, '_get_sqlite_db', lambda: db)
    app = FastAPI()
    app.include_router(episodes.router)
    return TestClient(app), db


def test_numeric_url_resolves_numbered_episode(client):
    tc, db = client
    r = tc.get('/api/episodes/176')
    assert r.status_code == 200
    body = r.json()
    assert body['episode']['video_id'] == 'yzgNbXnB7k0'
    assert body['episode']['thumbnail_url'].endswith('yzgNbXnB7k0/hqdefault.jpg')
    # Mentions must load by the resolved video_id, not by "176".
    db.get_episode_mentions.assert_called_with('yzgNbXnB7k0')
    assert body['mentions']['tasted'][0]['video_id'] == 'yzgNbXnB7k0'


def test_numeric_url_resolves_inline_parak_format(client):
    tc, _ = client
    r = tc.get('/api/episodes/136')
    assert r.status_code == 200
    assert r.json()['episode']['video_id'] == 'aaa111bbb22'


def test_exact_video_id_still_wins(client):
    tc, _ = client
    r = tc.get('/api/episodes/XMv3j-mnQx0')
    assert r.status_code == 200
    assert r.json()['episode']['video_id'] == 'XMv3j-mnQx0'


def test_number_inside_title_does_not_match(client):
    # "72 שנה" is not an episode number; 72 must not resolve to that episode.
    tc, _ = client
    assert tc.get('/api/episodes/72').status_code == 404


def test_unknown_number_404s(client):
    tc, _ = client
    assert tc.get('/api/episodes/999').status_code == 404


def test_ambiguous_number_404s(monkeypatch):
    db = Mock()
    db.get_episodes_with_mention_counts.return_value = [
        _ep('vidA1234567', 'מדברים מהבטן 50'),
        _ep('vidB1234567', 'מדברים מהבטן פרק 50'),
    ]
    monkeypatch.setattr(episodes, '_get_sqlite_db', lambda: db)
    app = FastAPI()
    app.include_router(episodes.router)
    assert TestClient(app).get('/api/episodes/50').status_code == 404
