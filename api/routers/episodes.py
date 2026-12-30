"""Episode API endpoints.

Serves episode data with mention-level grouping (נטעם/הוזכר/reference_only).
"""

import logging
import os
import json
import re
import uuid
from pathlib import Path
from typing import Optional, Dict, Any, List

from fastapi import APIRouter, HTTPException, Query, Body, Depends
from routers.admin import require_role

logger = logging.getLogger(__name__)

from models.episode import (
    EpisodeMention,
    EpisodeSummary,
    EpisodeSummaryList,
    EpisodeDetail,
)

router = APIRouter(prefix="/api/episodes", tags=["Episodes"])


def _get_data_directory() -> Path:
    """Get the data directory, respecting DATABASE_DIR env var for Railway volumes."""
    db_dir = os.getenv('DATABASE_DIR')
    if db_dir:
        return Path(db_dir)
    default_dir = Path(__file__).parent.parent.parent / "data"
    if default_dir.exists():
        return default_dir
    railway_dir = Path("/app/data")
    if railway_dir.exists():
        return railway_dir
    return default_dir


def _get_sqlite_db():
    """Get a native SQLite Database instance."""
    try:
        from database import Database
        db_path = _get_data_directory() / "where2eat.db"
        if db_path.exists():
            return Database(str(db_path))
    except Exception as e:
        print(f"Warning: Could not open SQLite database: {e}")
    return None


# The podcast's numbered titles: "מדברים מהבטן 176", "מדברים מהבטן 148 - ...",
# "... | מדברים מהבטן, פרק 136" and "פרק 149 - מדברים מהבטן: ...".
PODCAST_NAME = "מדברים מהבטן"
_PARAK_NUMBER = re.compile(r"(?<!\w)פרק[\s:#.-]*(\d+)(?!\d)")
_PODCAST_NUMBER = re.compile(r"מדברים מהבטן[\s,:#.-]*(\d+)(?!\d)")


def _episode_number_from_title(title: Optional[str]) -> Optional[int]:
    """Podcast episode number: "פרק N" or "מדברים מהבטן N" anywhere in the title.

    Other numbers do not count ("חלק 2", "#2", "בוגרשוב 41", "דצמבר 2026",
    "מוכרים כבר 72 שנה").
    """
    if not title:
        return None
    match = _PARAK_NUMBER.search(title) or _PODCAST_NUMBER.search(title)
    return int(match.group(1)) if match else None


def _is_numbered_podcast(ep: Dict[str, Any]) -> bool:
    """Old numbered URLs belong to "מדברים מהבטן"; other channels' series parts do not count."""
    return PODCAST_NAME in (ep.get('channel_name') or '') or PODCAST_NAME in (ep.get('title') or '')


_SIGNED_PHOTO_HOSTS = ('maps.googleapis.com', 'googleusercontent.com')


def _article_cover(mentions: List[Dict[str, Any]]) -> Optional[str]:
    """Cover for an article episode: a stored photo of a place it reviews.

    Article photos are never used (docs/ARTICLE-SOURCES.md). Places on the page
    only (not mention-only rows), our own stored copies first, then other direct
    https links. Signed Google photo links expire and are skipped.
    """
    candidates = []
    for m in mentions:
        url = m.get('image_url') or ''
        if m.get('verdict') == 'reference_only' or not url.startswith('https://'):
            continue
        if any(host in url for host in _SIGNED_PHOTO_HOSTS):
            continue
        candidates.append(url)
    own = [u for u in candidates if '/api/venue-images/' in u]
    return (own or candidates or [None])[0]


def _youtube_thumbnail(video_id: str):
    """Get YouTube video thumbnail URL (articles have no video cover)."""
    if video_id.startswith('article-'):
        return None
    return f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg"


@router.get(
    "",
    response_model=EpisodeSummaryList,
    summary="List episodes with mention counts",
    description="Returns all episodes that have restaurant mentions, with count summaries.",
)
async def list_episodes(
    limit: int = Query(50, ge=1, le=200, description="Max episodes to return"),
):
    """Get episodes with mention count summaries."""
    db = _get_sqlite_db()
    if not db:
        return EpisodeSummaryList(episodes=[], count=0)

    episodes = db.get_episodes_with_mention_counts()

    result = []
    for ep in episodes[:limit]:
        result.append(EpisodeSummary(
            id=ep['id'],
            video_id=ep['video_id'],
            title=ep.get('title'),
            channel_name=ep.get('channel_name'),
            published_at=ep.get('published_at'),
            episode_summary=ep.get('episode_summary'),
            thumbnail_url=(
                _article_cover(db.get_episode_mentions(ep['video_id']))
                if ep['video_id'].startswith('article-') else _youtube_thumbnail(ep['video_id'])
            ),
            video_url=ep.get('video_url'),
            add_to_page_count=ep.get('add_to_page_count', 0),
            reference_only_count=ep.get('reference_only_count', 0),
            tasted_count=ep.get('tasted_count', 0),
            mentioned_count=ep.get('mentioned_count', 0),
        ))

    return EpisodeSummaryList(episodes=result, count=len(result))


@router.get(
    "/{video_id}",
    response_model=EpisodeDetail,
    summary="Get episode detail with grouped mentions",
    description="Returns full episode info with mentions grouped by level: tasted, mentioned, reference_only.",
)
async def get_episode_detail(video_id: str):
    """Get episode detail with all mentions grouped by level."""
    db = _get_sqlite_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    # Get episode info
    episodes = db.get_episodes_with_mention_counts()
    episode_data = next((ep for ep in episodes if ep['video_id'] == video_id), None)

    # Backwards compatibility: /api/episodes/176 (and the matching
    # /episode/176 site URLs) resolve by the episode number in the title.
    # Exact video_id match above always wins; a number is only a fallback
    # and must match exactly one episode.
    if not episode_data and video_id.isascii() and video_id.isdigit():
        wanted = int(video_id)
        matches = [
            ep for ep in episodes
            if _is_numbered_podcast(ep) and _episode_number_from_title(ep.get('title')) == wanted
        ]
        if len(matches) == 1:
            episode_data = matches[0]

    # An episode repointed at its real upload keeps answering on the id it was
    # first published under, so a link already shared keeps working.
    if not episode_data:
        try:
            with db.get_connection() as conn:
                alias = conn.execute(
                    "SELECT episode_id FROM episode_video_aliases WHERE old_video_id = ?",
                    (video_id,),
                ).fetchone()
        except Exception:
            alias = None
        if alias:
            episode_data = next((ep for ep in episodes if ep['id'] == alias['episode_id']), None)

    if not episode_data:
        raise HTTPException(status_code=404, detail=f"Episode {video_id} not found")

    resolved_video_id = episode_data['video_id']

    # Get all mentions for this episode
    mentions = db.get_episode_mentions(resolved_video_id)

    episode_summary = EpisodeSummary(
        id=episode_data['id'],
        video_id=episode_data['video_id'],
        title=episode_data.get('title'),
        channel_name=episode_data.get('channel_name'),
        published_at=episode_data.get('published_at'),
        episode_summary=episode_data.get('episode_summary'),
        thumbnail_url=(
            _article_cover(mentions)
            if resolved_video_id.startswith('article-') else _youtube_thumbnail(resolved_video_id)
        ),
        video_url=episode_data.get('video_url'),
        add_to_page_count=episode_data.get('add_to_page_count', 0),
        reference_only_count=episode_data.get('reference_only_count', 0),
        tasted_count=episode_data.get('tasted_count', 0),
        mentioned_count=episode_data.get('mentioned_count', 0),
    )

    # Group by mention level
    tasted = []
    mentioned = []
    reference_only = []

    for m in mentions:
        if m['verdict'] == 'add_to_page':
            if m.get('mention_level') == 'נטעם':
                tasted.append(m)
            else:
                mentioned.append(m)
        elif m['verdict'] == 'reference_only':
            reference_only.append(m)
        # Skip rejected

    return EpisodeDetail(
        episode=episode_summary,
        mentions={
            "tasted": tasted,
            "mentioned": mentioned,
            "reference_only": reference_only,
        },
    )


@router.delete(
    "/{video_id}/mentions",
    summary="Delete all mentions for a specific episode",
    description="Clears episode_mentions rows for the given video_id. Use before re-seeding to eliminate duplicates.",
)
async def delete_episode_mentions(video_id: str, user: dict = Depends(require_role(["admin", "super_admin"]))):
    """Delete all episode_mentions for a specific video_id."""
    db = _get_sqlite_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")
    with db.get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM episode_mentions WHERE video_id = ?", (video_id,))
        deleted = cursor.rowcount
        conn.commit()
    return {"status": "ok", "video_id": video_id, "deleted": deleted}


@router.delete(
    "/reset",
    summary="Reset all episode data",
    description="Deletes all episodes, mentions, and restaurants. Use with caution.",
)
async def reset_all_data(user: dict = Depends(require_role(["super_admin"]))):
    """Delete all episodes, mentions, and restaurants."""
    db = _get_sqlite_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")
    with db.get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM episode_mentions")
        cursor.execute("DELETE FROM restaurants")
        cursor.execute("DELETE FROM episodes")
        conn.commit()
        r_count = cursor.execute("SELECT COUNT(*) FROM restaurants").fetchone()[0]
        e_count = cursor.execute("SELECT COUNT(*) FROM episodes").fetchone()[0]
        m_count = cursor.execute("SELECT COUNT(*) FROM episode_mentions").fetchone()[0]
    return {"status": "reset", "restaurants": r_count, "episodes": e_count, "mentions": m_count}


def _same_episode_other_id(db, video_id: str, ep: Dict[str, Any]):
    """An episode row with this episode's link, or its channel and title, under another id."""
    url = (ep.get('video_url') or '').strip()
    channel = (ep.get('channel_name') or '').strip()
    title = (ep.get('title') or '').strip()
    with db.get_connection() as conn:
        row = conn.execute(
            "SELECT id, video_id FROM episodes WHERE video_id != ? AND ("
            " (? != '' AND TRIM(COALESCE(video_url, '')) = ?)"
            " OR (? != '' AND ? != '' AND TRIM(COALESCE(channel_name, '')) = ? AND TRIM(COALESCE(title, '')) = ?)"
            ") ORDER BY created_at, id LIMIT 1",
            (video_id, url, url, channel, title, channel, title),
        ).fetchone()
    return dict(row) if row else None


@router.post(
    "/seed",
    summary="Seed an episode extraction",
    description="Accepts a full extraction JSON and creates episode + mentions in DB.",
)
async def seed_extraction(extraction: Dict[str, Any] = Body(...), user: dict = Depends(require_role(["admin", "super_admin"]))):
    """Seed episode data from an extraction JSON."""
    db = _get_sqlite_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database unavailable")

    ep = extraction.get('episode', {})
    video_id = ep.get('video_id')
    if not video_id:
        raise HTTPException(status_code=400, detail="Missing episode.video_id")

    from publication_quality import is_article_source
    if is_article_source(video_id):
        url = ep.get('video_url') or ''
        if (not url.startswith('https://') or 'youtu' in url
                or not isinstance(extraction.get('article_text'), str)):
            raise HTTPException(status_code=400, detail="Article source needs an https episode.video_url and article_text")
        extraction.setdefault('transcript_segments', [])

    # Fail before create_episode or the destructive replacement of old mentions.
    from publication_quality import publication_issues, seed_input_issues
    input_blockers = seed_input_issues(ep, extraction.get('restaurants', []))
    if input_blockers:
        raise HTTPException(status_code=422, detail={'message': 'Seed input is incomplete', 'blockers': input_blockers})

    blockers = publication_issues(
        extraction.get('restaurants', []), extraction.get('transcript_segments', []),
        video_id, _get_data_directory() / 'venue_images',
        article_text=extraction.get('article_text'),
    )
    if blockers:
        raise HTTPException(status_code=422, detail={'message': 'Publication review required', 'blockers': blockers})

    # The same episode under a second id (a mistyped podcast id, say) would publish it
    # twice and split its restaurants. Refuse it and name the episode that exists.
    duplicate = _same_episode_other_id(db, video_id, ep)
    if duplicate:
        raise HTTPException(status_code=409, detail={
            'message': 'This episode is already published under another video id; seed that id instead',
            'existing_video_id': duplicate['video_id'], 'existing_episode_id': duplicate['id'],
        })

    from publication_quality import save_review_draft
    try:
        save_review_draft(video_id, extraction.get('restaurants', []),
                          extraction.get('transcript_segments', []),
                          {'passed': True, 'blockers': [], 'review_actor': user['id']}, _get_data_directory())
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=503, detail='Cannot preserve publication review') from exc

    # One episode row per video id. create_episode relies on a unique index on
    # video_id, and a deployment without that index would add a second row for a
    # video that is seeded twice, splitting its mentions across both rows. Look the
    # episode up first and update that row in place, so re-seeding stays idempotent
    # and the id we hand back is always the id that exists in the database.
    existing_episode_id = None
    with db.get_connection() as conn:
        row = conn.execute(
            "SELECT id FROM episodes WHERE video_id = ? ORDER BY created_at, id LIMIT 1",
            (video_id,),
        ).fetchone()
        if row:
            existing_episode_id = row['id']

    if existing_episode_id:
        episode_id = existing_episode_id
        with db.get_connection() as conn:
            conn.execute(
                '''UPDATE episodes SET
                       video_url = COALESCE(NULLIF(?, ''), video_url),
                       title = COALESCE(NULLIF(?, ''), title),
                       channel_name = COALESCE(NULLIF(?, ''), channel_name),
                       published_at = COALESCE(?, published_at),
                       episode_summary = COALESCE(NULLIF(?, ''), episode_summary),
                       updated_at = CURRENT_TIMESTAMP
                   WHERE id = ?''',
                (ep.get('video_url'), ep.get('title'), ep.get('channel_name'),
                 ep.get('published_at'), ep.get('summary'), episode_id),
            )
            conn.commit()
    else:
        episode_id = ep.get('episode_id') or str(uuid.uuid4())
        try:
            episode_id = db.create_episode(
                video_id=video_id,
                video_url=ep.get('video_url', f'https://www.youtube.com/watch?v={video_id}'),
                title=ep.get('title', ''),
                channel_name=ep.get('channel_name', ''),
                published_at=ep.get('published_at'),
                episode_summary=ep.get('summary', ''),
                id=episode_id,
            )
        except Exception:
            # Fallback: look up existing episode if create raised unexpectedly
            with db.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT id FROM episodes WHERE video_id = ?", (video_id,))
                row = cursor.fetchone()
                if row:
                    episode_id = row['id']
                else:
                    # An episodes table without UNIQUE(video_id) cannot satisfy
                    # ON CONFLICT; insert plainly so the episode still lands.
                    try:
                        conn.execute(
                            '''INSERT INTO episodes (id, video_id, video_url, title, channel_name,
                                                     published_at, episode_summary)
                               VALUES (?, ?, ?, ?, ?, ?, ?)''',
                            (episode_id, video_id,
                             ep.get('video_url', f'https://www.youtube.com/watch?v={video_id}'),
                             ep.get('title', ''), ep.get('channel_name', ''),
                             ep.get('published_at'), ep.get('summary', '')),
                        )
                        conn.commit()
                    except Exception:
                        raise HTTPException(status_code=500, detail="Could not create or find episode")

    # Clear existing mentions for this episode before inserting fresh ones
    # This ensures re-seeding is idempotent and removes any old duplicate records
    with db.get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM episode_mentions WHERE video_id = ?", (video_id,))
        conn.commit()

    # Save mentions
    mentions_added = 0
    failed_mentions: List[Dict[str, str]] = []
    restaurants = extraction.get('restaurants', [])
    for r in restaurants:
        verdict = r.get('verdict', '')
        if verdict == 'rejected':
            continue

        location = r.get('location', {}) or {}
        gp = r.get('google_places', {}) or {}
        production_db = r.get('production_db', {}) or {}
        timestamp = r.get('timestamp', {}) or {}

        # Ignore production_db.id — always look up fresh to avoid stale references
        restaurant_id = None

        # Canonical mention link: an explicit, reviewer-verified restaurant id
        # attaches this review to the existing canonical card instead of
        # creating a duplicate venue. The canonical row itself is not modified.
        canonical_id = r.get('canonical_restaurant_id')
        if canonical_id:
            with db.get_connection() as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT id FROM restaurants WHERE id = ?", (canonical_id,))
                row = cursor.fetchone()
            if row:
                restaurant_id = row['id']
            else:
                failed_mentions.append({
                    'name_hebrew': r.get('name_hebrew', '?'),
                    'stage': 'canonical_lookup',
                    'canonical_restaurant_id': str(canonical_id),
                    'error': 'Canonical restaurant not found',
                })
                continue

        # Find or create the restaurant (for both add_to_page and reference_only).
        # Lookup excludes is_hidden rows: when duplicates exist (same place_id, one
        # visible + one hidden orphan), the hidden one would otherwise win at random.
        if not restaurant_id:
            with db.get_connection() as conn:
                cursor = conn.cursor()
                if gp.get('place_id'):
                    cursor.execute(
                        "SELECT id FROM restaurants WHERE google_place_id = ? "
                        "AND (is_hidden = 0 OR is_hidden IS NULL)",
                        (gp['place_id'],),
                    )
                else:
                    cursor.execute(
                        "SELECT id FROM restaurants WHERE name_hebrew = ? AND video_id = ? "
                        "AND (is_hidden = 0 OR is_hidden IS NULL)",
                        (r.get('name_hebrew', ''), video_id),
                    )
                row = cursor.fetchone()
                if row:
                    restaurant_id = row['id']

        # Create restaurant if not found
        if not restaurant_id:
            try:
                def _map_price(p):
                    return {'$':'זול','$$':'בינוני','$$$':'יקר','$$$$':'יקר מאוד'}.get(p, p)
                def _map_opinion(o):
                    return {'very_positive':'חיובית מאוד','positive':'חיובית','negative':'שלילית','mixed':'מעורבת','neutral':'ניטרלית'}.get(o, o)
                def _map_status(s):
                    return {'open':'פתוח','new':'חדש','closed':'נסגר'}.get(s, s)

                is_hidden = verdict == 'reference_only'
                # Truthful photo provenance travels with the curated image, so
                # the site can label who the photo actually belongs to.
                photo_review = (r.get('publication_review') or {}).get('photo') or {}
                photo_verified = isinstance(photo_review, dict) and photo_review.get('status') == 'verified'
                restaurant_id = db.create_restaurant(
                    name_hebrew=r.get('name_hebrew', ''),
                    episode_id=episode_id,
                    name_english=r.get('name_english'),
                    city=location.get('city'),
                    neighborhood=location.get('neighborhood'),
                    address=location.get('address'),
                    region=location.get('region'),
                    cuisine_type=r.get('cuisine_type'),
                    status=_map_status(r.get('status', 'open')),
                    price_range=_map_price(r.get('price_range', '')),
                    host_opinion=_map_opinion(r.get('host_opinion', '')),
                    host_comments=r.get('host_comments'),
                    menu_items=r.get('dishes_mentioned') or [],
                    special_features=r.get('special_features') or [],
                    mention_context=r.get('mention_context'),
                    mention_timestamp=timestamp.get('seconds'),
                    google_place_id=gp.get('place_id'),
                    google_name=r.get('google_name'),
                    google_rating=gp.get('rating'),
                    google_user_ratings_total=gp.get('review_count'),
                    google_url=gp.get('google_url'),
                    latitude=location.get('latitude'),
                    longitude=location.get('longitude'),
                    image_url=r.get('image_url') or gp.get('photo_url'),
                    video_url=ep.get('video_url', f'https://www.youtube.com/watch?v={video_id}'),
                    video_id=video_id,
                    channel_name=ep.get('channel_name'),
                    country=(r.get('country') or location.get('country') or 'Israel'),
                    engaging_quote=(r.get('host_quotes', []) or [None])[0],
                    contact_phone=gp.get('phone'),
                    contact_website=gp.get('website'),
                    instagram_url=gp.get('instagram_url'),
                    mention_level=r.get('sub_tag'),
                    published_at=ep.get('published_at'),
                    is_hidden=is_hidden,
                    image_credit=photo_review.get('credit') if photo_verified else None,
                    image_source=photo_review.get('source_kind') if photo_verified else None,
                )
            except Exception as e:
                logger.exception(
                    "[SEED] Failed to create restaurant %s for video %s",
                    r.get('name_hebrew', '?'),
                    video_id,
                )
                failed_mentions.append({
                    'name_hebrew': r.get('name_hebrew', '?'),
                    'stage': 'create_restaurant',
                    'error': f'{type(e).__name__}: {e}',
                })

        try:
            db.save_episode_mention({
                'episode_id': episode_id,
                'restaurant_id': restaurant_id,
                'video_id': video_id,
                'name_hebrew': r.get('name_hebrew', ''),
                'name_english': r.get('name_english'),
                'verdict': verdict,
                'mention_level': r.get('sub_tag') or r.get('mention_level'),
                'status': r.get('status'),
                'timestamp_seconds': timestamp.get('seconds'),
                'timestamp_display': timestamp.get('display'),
                'speaker': r.get('speaker'),
                'host_quotes': r.get('host_quotes'),
                'host_comments': r.get('host_comments'),
                'dishes_mentioned': r.get('dishes_mentioned'),
                'mention_context': r.get('mention_context'),
                'skip_reason': r.get('skip_reason'),
                'city': location.get('city'),
                'cuisine_type': r.get('cuisine_type'),
                'host_opinion': r.get('host_opinion'),
                'google_place_id': gp.get('place_id'),
                'latitude': location.get('latitude'),
                'longitude': location.get('longitude'),
            })
            mentions_added += 1
        except Exception as e:
            logger.exception(
                "[SEED] Failed to save mention %s for video %s (restaurant_id=%s, place_id=%s)",
                r.get('name_hebrew', '?'),
                video_id,
                restaurant_id,
                gp.get('place_id'),
            )
            failed_mentions.append({
                'name_hebrew': r.get('name_hebrew', '?'),
                'stage': 'save_episode_mention',
                'restaurant_id': restaurant_id,
                'google_place_id': gp.get('place_id'),
                'error': f'{type(e).__name__}: {e}',
            })
            continue

    # Backfill mention_level on restaurants
    with db.get_connection() as conn:
        cursor = conn.cursor()
        cursor.execute('''
            UPDATE restaurants SET mention_level = (
                SELECT em.mention_level FROM episode_mentions em
                WHERE em.restaurant_id = restaurants.id
                AND em.mention_level IS NOT NULL
                ORDER BY em.created_at DESC LIMIT 1
            )
            WHERE id IN (
                SELECT DISTINCT restaurant_id FROM episode_mentions
                WHERE restaurant_id IS NOT NULL AND mention_level IS NOT NULL
            )
        ''')
        conn.commit()

    response: Dict[str, Any] = {
        "status": "ok",
        "episode_id": episode_id,
        "mentions_added": mentions_added,
    }
    if failed_mentions:
        response["status"] = "partial"
        response["failed_mentions"] = failed_mentions
    return response
