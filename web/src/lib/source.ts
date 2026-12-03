/** Sources that are not YouTube videos (news articles) carry an `article-` id. */
export function isArticleId(videoId?: string | null): boolean {
  return !!videoId && videoId.startsWith('article-');
}

/** A source link that is not a YouTube video is a written article. */
export function isArticleUrl(url?: string | null): boolean {
  return !!url && !/youtu\.?be/.test(url);
}
