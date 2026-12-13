"""Slim discovery feed endpoint and the mtime-keyed restaurant cache."""
import os
import sys
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import routers.restaurants as rr


def _place(i, published, hidden=False):
    return {
        'id': f'r{i}', 'name_hebrew': f'מקום {i}', 'is_hidden': hidden,
        'published_at': published, 'created_at': '2026-12-01 10:00:00',
        'location': {'city': 'תל אביב'}, 'rating': {'google_rating': 4.5},
        'menu_items': ['חומוס'], 'special_features': ['מרפסת'],
        'episode_info': {'video_id': 'v1', 'title': 'פרק', 'published_at': published, 'transcript': 'x' * 100},
        'photos': [{'photo_url': 'https://x/p.jpg', 'width': 10, 'height': 10, 'html_attributions': ['a']}],
    }


PLACES = [
    _place(1, '2026-11-01'), _place(2, '2026-12-01'), _place(3, '2026-10-01'),
    _place(4, '2026-12-05', hidden=True), _place(5, '2026-09-01'),
]


@pytest.fixture(autouse=True)
def reset_cache():
    rr._restaurants_cache.update({'key': None, 'data': None})
    yield
    rr._restaurants_cache.update({'key': None, 'data': None})


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(rr.router)
    with patch.object(rr, 'load_all_restaurants', return_value=PLACES):
        yield TestClient(app)


def test_feed_excludes_hidden_and_sorts_newest_review_first(client):
    body = client.get('/api/restaurants/feed?page=1&limit=10').json()
    assert [r['id'] for r in body['restaurants']] == ['r2', 'r1', 'r3', 'r5']
    assert body['total'] == 4


def test_feed_paginates(client):
    body = client.get('/api/restaurants/feed?page=2&limit=3').json()
    assert [r['id'] for r in body['restaurants']] == ['r5']
    assert body['total_pages'] == 2


def test_feed_returns_only_card_fields(client):
    card = client.get('/api/restaurants/feed?limit=1').json()['restaurants'][0]
    assert 'menu_items' not in card and 'special_features' not in card
    assert 'transcript' not in card['episode_info']
    assert card['photos'] == [{'photo_url': 'https://x/p.jpg', 'width': 10, 'height': 10}]
    assert card['rating'] == {'google_rating': 4.5}


def test_feed_revalidates_with_etag(client):
    first = client.get('/api/restaurants/feed?limit=2')
    etag = first.headers['etag']
    assert first.headers['cache-control'] == 'no-cache'
    again = client.get('/api/restaurants/feed?limit=2', headers={'If-None-Match': etag})
    assert again.status_code == 304


def test_feed_route_is_not_taken_as_a_restaurant_id(client):
    assert client.get('/api/restaurants/feed').status_code == 200


def test_cache_reloads_only_when_the_database_file_changes(monkeypatch):
    with tempfile.TemporaryDirectory() as d:
        monkeypatch.setenv('DATABASE_DIR', d)
        db = Path(d) / 'where2eat.db'
        db.write_bytes(b'one')
        with patch.object(rr, 'load_all_restaurants', side_effect=[['v1'], ['v2']]) as load:
            assert rr.load_all_restaurants_cached() == ['v1']
            assert rr.load_all_restaurants_cached() == ['v1']
            assert load.call_count == 1
            db.write_bytes(b'changed')
            os.utime(db, ns=(time.time_ns() + 10**9, time.time_ns() + 10**9))
            assert rr.load_all_restaurants_cached() == ['v2']
            assert load.call_count == 2


def test_cache_is_bypassed_without_a_database_file(monkeypatch):
    with tempfile.TemporaryDirectory() as d:
        monkeypatch.setenv('DATABASE_DIR', d)
        with patch.object(rr, 'load_all_restaurants', side_effect=[['a'], ['b']]):
            assert rr.load_all_restaurants_cached() == ['a']
            assert rr.load_all_restaurants_cached() == ['b']
