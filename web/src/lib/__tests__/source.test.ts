import { isArticleId, isArticleUrl } from '../source';

describe('article sources', () => {
  it('recognises article ids', () => {
    expect(isArticleId('article-6f820581fc13')).toBe(true);
    expect(isArticleId('HFfKdElnvuM')).toBe(false);
    expect(isArticleId(undefined)).toBe(false);
  });
  it('treats non-YouTube links as articles', () => {
    expect(isArticleUrl('https://www.mako.co.il/x.htm')).toBe(true);
    expect(isArticleUrl('https://www.youtube.com/watch?v=abc')).toBe(false);
    expect(isArticleUrl('https://youtu.be/abc')).toBe(false);
    expect(isArticleUrl(null)).toBe(false);
  });
});
