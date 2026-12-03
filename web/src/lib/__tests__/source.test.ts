import { isArticleId } from '../source';

describe('article sources', () => {
  it('recognises article ids', () => {
    expect(isArticleId('article-6f820581fc13')).toBe(true);
    expect(isArticleId('HFfKdElnvuM')).toBe(false);
    expect(isArticleId(undefined)).toBe(false);
  });
});
