# Episode publication quality

Episode processing remains manual. This change does not enable a scheduler, cron, background discovery, or any additional paid lookup. Analysis is a draft, not permission to publish.

## What changes

The same offline validator runs in both `POST /api/episodes/seed` and `BackendService.process_video(save_to_db=True)`. It runs before creating an episode or restaurant and, for seed, before deleting/replacing any existing mentions. It requires source-backed review of every feed candidate (`add_to_page`, or a normal pipeline restaurant with no verdict).

Legacy extraction JSON without review evidence now returns 422 at seed. Automatic processing without evidence returns `needs_review: true` without saving an episode or restaurant. Its extraction, timed segments and blockers are saved under `DATABASE_DIR/publication_reviews/{video_id}-{content_hash}.json` so the paid analysis need not be rerun. The queue treats this as a permanent review hold (`skipped` with the review-required reason), not a transient error to retry. A reviewer corrects the saved draft and submits it through seed. This is an intentional compatibility change, not an unattended ingestion rollout.

Seed also refuses input that would publish records the site cannot show correctly, before any write:

- 422 `Seed input is incomplete` when a restaurant's `verdict` is not `add_to_page`, `reference_only` or `rejected` (any other value saves a mention no page lists), when `sub_tag`/`mention_level` is not `נטעם`, `הוזכר` or empty, when `episode.published_at` is missing (every card would show the upload time), or when a `podcast-`/`article-` id has no `episode.video_url` (no link can be built from it).
- 409 when another episode row already has this episode's `video_url`, or its channel and title, under a different `video_id`. The response names `existing_video_id`: seed that id. This is the episode 184 case (December 2026), where one podcast episode was published under two ids that differed by a mistyped group.

## Review procedure

1. Read the full original timed transcript. Preserve the spelling heard there. Verify the venue using its city/branch/address/chef context and a venue or other authoritative identity source. A similar name, transliteration or search-result title alone is insufficient. Resolve conflicts before enrichment, including every place ID, website, phone and coordinates. Keep unresolved identities out of the feed rather than substituting a familiar name.
2. Find all occurrences and examine their surrounding discussion. A trailer can repeat a name and a short quote. A late occurrence can be a recap or comparison. Neither "first" nor "last" is a selection rule. Select the start of the actual discussion, often before the name is spoken, using a timed segment. Read the nearby quote and, when ambiguous, listen to the clip. Do not invent 00:00 when no timed evidence exists.
3. Search the venue's own site and verified social account and its booking/delivery listings using Hebrew and English spellings, chef, branch and address clues. Prefer food; a real interior is acceptable and should be labelled. Reject logos, posters, curtains, generic placeholders, different branches and editorial/third-party photographer images unless separately authorized. Observe actual reuse restrictions; record source and credit without claiming legal certainty.
4. Inspect actual image pixels. For supported venue imagery, upload a durable copy through the authenticated venue-image route, then use its returned public JPEG URL and hash. Do not store a signed Instagram/CDN link as the final image URL. Do not copy Google Places content into venue-image storage. Google photo fetching and billing remain a separate flow. If no suitable photo can be obtained, record an explicit unavailable reason and leave image fields empty, rather than silently pretending the photo task passed.
5. Run the offline check, then review the extraction/preview. Do not pre-create restaurants through a different endpoint to bypass the seed check. After the separately authorized upload, verify the exact live card and video playback, not just HTTP 200. Preserve existing snapshots for corrections. Timestamp corrections use the audited maintenance path, never a full episode reseed to edit one moment.

## Evidence schema

Each feed restaurant has `publication_review`. The episode extraction also carries `transcript_segments` with the original `start`, `duration`, and `text` values. Both manual `timestamp.seconds` and automatic `mention_timestamp_seconds` shapes are accepted.

```json
{
  "episode": {"video_id": "GNiUaUqPY_Q"},
  "transcript_segments": [
    {"start": 2958, "duration": 8, "text": "Exact original transcript quote here"}
  ],
  "restaurants": [{
    "name_hebrew": "Verified venue name",
    "verdict": "add_to_page",
    "timestamp": {"seconds": 2958},
    "publication_review": {
      "identity": {
        "status": "verified",
        "transcript_name": "Spelling heard in transcript",
        "source_name": "Name on verified source",
        "source_url": "https://venue.example/about",
        "context_clues": {"city": "Herzliya", "chef": "Name from discussion"}
      },
      "discussion": {
        "kind": "discussion",
        "video_id": "GNiUaUqPY_Q",
        "selected_seconds": 2958,
        "all_occurrences_reviewed": true,
        "quote": "Exact original transcript quote here"
      },
      "photo": {
        "status": "unavailable",
        "reason": "Verified owner image found, but durable upload still pending"
      }
    }
  }]
}
```

For an installed photo, replace the photo object with `status: verified`, `source_kind: venue_owned | venue_booking_listing | venue_delivery_listing | creator_owned | editorial | directory`, HTTPS `source_url`, `credit`, `identity_checked: true`, `pixels_checked: true`, `content_kind: food | interior`, and `sha256`. The venue kinds say the image is the venue's own (its site, social account or its booking/delivery listings). The curated kinds record a truthful non-venue source: `creator_owned` is the creator's own published content, `editorial` a press photograph, `directory` a third-party restaurant listing. A curated kind is never relabelled as venue-owned to pass review, and a source always travels with its credit. The restaurant's `image_url` is the full returned `/api/venue-images/{sha256}.jpg` URL on the production API host. The validator checks the filename/hash, verifies local stored bytes and rejects query-signed image URLs. Durable uploads require the separate venue-image storage feature to be deployed first. No upload or network call is performed by this validator.

On a verified photo, seed also stores the provenance on the restaurant record as `image_credit` and `image_source`, and the site shows the credit line with the photo. The admin patch endpoint accepts the same two fields with the same kind list; a recorded source requires a non-empty credit, and clearing `image_url` clears both.

## Linking a review to an existing canonical restaurant

A new episode can review a venue the catalog already has. To attach that review to the existing card instead of creating a duplicate venue, set `canonical_restaurant_id` (the exact restaurant UUID) on the extraction row. The identity evidence above still applies in full: the reviewer verifies that the transcript venue is that canonical venue, with the same context clues. Seed then links the mention to the canonical restaurant and does not create or modify the restaurant row; the review appears on the venue page under "ביקורות נוספות" with its own creator attribution, quote and timestamped link. An unknown id fails that mention (`canonical_lookup`) without writing it, and a malformed id is blocked offline (`canonical_restaurant_id_invalid`). Visibility of a hidden canonical venue stays a separate, explicit admin decision.

## Local check

```bash
PYTHONPATH=src python scripts/check_episode_publication.py extraction.json --data-dir /path/to/data
```

Exit 0 means the declared evidence is complete and local/timed checks passed, not that semantic identity, rights, or a venue's claims were independently authenticated by software. A source-backed reviewer still owns those judgments. Exit 1 lists all blockers. Reference-only/rejected rows do not need feed-photo evidence and are not turned into recommendations.

This is a pipeline quality check, not an API-wide security boundary. Legacy arbitrary restaurant mutation endpoints and existing seed replacement transaction behavior are unchanged. No automated web search, paid model call, transcription, photo fetch or deployment is added.
