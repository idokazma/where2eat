"""menu_items / special_features must come back as lists, never as JSON strings."""
import json
import os
import sqlite3
import tempfile

import pytest

from database import Database


@pytest.fixture
def db():
    with tempfile.TemporaryDirectory() as temp_dir:
        yield Database(os.path.join(temp_dir, 'test.db'))


def test_create_restaurant_prejsoned_menu_items_returns_list(db):
    rid = db.create_restaurant(
        name_hebrew='בדיקה',
        menu_items=json.dumps(['חומוס', 'פלאפל'], ensure_ascii=False),
        special_features=json.dumps(['מרפסת'], ensure_ascii=False),
    )
    r = db.get_restaurant(rid)
    assert r['menu_items'] == ['חומוס', 'פלאפל']
    assert r['special_features'] == ['מרפסת']


def test_get_restaurant_double_encoded_row_returns_list(db):
    rid = db.create_restaurant(name_hebrew='בדיקה')
    double = json.dumps(json.dumps(['סשימי'], ensure_ascii=False))
    with sqlite3.connect(db.db_path) as conn:
        conn.execute('UPDATE restaurants SET menu_items=?, special_features=? WHERE id=?',
                     (double, double, rid))
    r = db.get_restaurant(rid)
    assert r['menu_items'] == ['סשימי']
    assert r['special_features'] == ['סשימי']


def test_get_restaurant_null_menu_items_returns_empty_list(db):
    rid = db.create_restaurant(name_hebrew='בדיקה', menu_items=None)
    r = db.get_restaurant(rid)
    assert r['menu_items'] == []


def test_update_restaurant_prejsoned_menu_items_returns_list(db):
    rid = db.create_restaurant(name_hebrew='בדיקה')
    db.update_restaurant(rid, menu_items=json.dumps(['שקשוקה'], ensure_ascii=False))
    assert db.get_restaurant(rid)['menu_items'] == ['שקשוקה']


def test_create_restaurant_list_menu_items_returns_list(db):
    rid = db.create_restaurant(name_hebrew='בדיקה', menu_items=['כבד'])
    assert db.get_restaurant(rid)['menu_items'] == ['כבד']


def test_episode_mentions_double_encoded_special_features_returns_list(db):
    rid = db.create_restaurant(name_hebrew='בדיקה')
    double = json.dumps(json.dumps(['מרפסת'], ensure_ascii=False))
    with sqlite3.connect(db.db_path) as conn:
        conn.execute('UPDATE restaurants SET special_features=? WHERE id=?', (double, rid))
        conn.execute("INSERT INTO episodes (id, video_id, video_url, title) VALUES ('e1', 'vid1', 'u', 't')")
        conn.execute("INSERT INTO episode_mentions (id, episode_id, video_id, restaurant_id, name_hebrew, verdict) "
                     "VALUES ('m1', 'e1', 'vid1', ?, 'בדיקה', 'add_to_page')", (rid,))
    [m] = db.get_episode_mentions('vid1')
    assert m['special_features'] == ['מרפסת']


def test_episode_mentions_carry_the_restaurant_closing_flag(db):
    rid = db.create_restaurant(name_hebrew='נסגר')
    with sqlite3.connect(db.db_path) as conn:
        conn.execute('UPDATE restaurants SET is_closing=1 WHERE id=?', (rid,))
        conn.execute("INSERT INTO episodes (id, video_id, video_url, title) VALUES ('e1', 'vid1', 'u', 't')")
        conn.execute("INSERT INTO episode_mentions (id, episode_id, video_id, restaurant_id, name_hebrew, verdict) "
                     "VALUES ('m1', 'e1', 'vid1', ?, 'נסגר', 'add_to_page')", (rid,))
    [m] = db.get_episode_mentions('vid1')
    assert m['is_closing'] == 1
