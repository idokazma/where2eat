"""Admin reads and edits the same restaurant row without overwriting other fields."""
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'api'), str(ROOT / 'src')]
import database
from routers import admin


@pytest.fixture
def catalog(tmp_path, monkeypatch):
    db = database.Database(str(tmp_path / 'where2eat.db'))
    monkeypatch.setattr(database, '_db_instance', db)
    first = db.create_restaurant('בית בדיקה', city='חיפה', address='הנמל 8', host_comments='מקורי',
                                 latitude=32.7, longitude=35.0, image_url='https://example.org/photo.jpg')
    db.create_restaurant('מקום נוסף', city='נתניה')
    monkeypatch.setattr(admin, 'load_all_restaurants', db.get_all_restaurants)
    app = FastAPI()
    app.include_router(admin.router)
    return app, TestClient(app), first


def test_search_load_edit_reload(catalog):
    app, client, rid = catalog
    app.dependency_overrides[admin.get_current_user] = lambda: {'id': 'a', 'role': 'editor'}
    root = '/api/admin/restaurants'
    for term in ('בית בדיקה', 'חיפה', 'הנמל'):
        search = client.get(root, params={'search': term})
        assert search.status_code == 200
        assert [r['id'] for r in search.json()['restaurants']] == [rid]
    assert client.get(f'{root}/missing').status_code == 404
    assert client.get(f'{root}/{rid}').json()['host_comments'] == 'מקורי'
    save = client.patch(f'{root}/{rid}', json={'host_comments': 'תיאור מעודכן', 'instagram_url': 'https://www.instagram.com/example/'})
    assert save.status_code == 200
    updated = client.get(f'{root}/{rid}').json()
    assert updated['host_comments'] == 'תיאור מעודכן'
    assert updated['instagram_url'] == 'https://www.instagram.com/example/'
    assert updated['location']['address'] == 'הנמל 8'
    assert updated['location']['lat'] == 32.7
    assert updated['image_url'] == 'https://example.org/photo.jpg'


def test_viewer_cannot_save(catalog):
    app, client, rid = catalog
    target = f'/api/admin/restaurants/{rid}'
    assert client.get(target).status_code == 401
    app.dependency_overrides[admin.get_current_user] = lambda: {'id': 'v', 'role': 'viewer'}
    assert client.get(target).status_code == 200
    assert client.patch(target, json={'host_comments': 'לא נשמר'}).status_code == 403


def test_editor_can_mark_a_place_closed_and_reopen_it(catalog):
    app, client, rid = catalog
    app.dependency_overrides[admin.get_current_user] = lambda: {'id': 'a', 'role': 'editor'}
    target = f'/api/admin/restaurants/{rid}'
    assert not client.get(target).json().get('is_closing')
    assert client.patch(target, json={'is_closing': True}).status_code == 200
    assert client.get(target).json()['is_closing']
    assert client.patch(target, json={'is_closing': False}).status_code == 200
    closed = client.get(target).json()
    assert not closed['is_closing']
    assert closed['location']['address'] == 'הנמל 8'
