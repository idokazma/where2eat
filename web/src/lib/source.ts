/** Sources that are not YouTube videos (news articles) carry an `article-` id. */
export function isArticleId(videoId?: string | null): boolean {
  return !!videoId && videoId.startsWith('article-');
}
