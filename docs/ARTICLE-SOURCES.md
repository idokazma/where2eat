# Article sources

A written review (for example a newspaper restaurant review) can be seeded the same way as a video, through `POST /api/episodes/seed`.

- `episode.video_id` must start with `article-`. `episode.video_url` is the article link (https, not YouTube). `episode.channel_name` is the outlet.
- Send the article text as `article_text`. There is no transcript and no timestamps.
- For every `add_to_page` row, `publication_review.discussion` must be `{kind: "article", video_id: <same id>, all_occurrences_reviewed: true, quote: <sentence>}`. The quote must appear in `article_text` (whitespace is ignored). Identity and photo review rules are unchanged.
- `reference_only` rows (mentions only, hidden venue) need no review, as for video.
- Photos must come from the venue's own site or socials. Article photos are not stored.
- Article mentions show a link "כתבה · <outlet>" on the venue card and page, and have no play button. They are not part of the stories feed, which plays video moments.
