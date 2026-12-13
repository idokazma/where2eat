import { areaFromLocation, historyForApi, sendChat, ChatError, type ChatTurn } from '../chat';

describe('areaFromLocation', () => {
  it('uses the coordinates in near-me mode', () => {
    expect(areaFromLocation({ mode: 'nearby', userCoords: { lat: 32.07, lng: 34.77 }, city: null, neighborhood: null }))
      .toEqual({ lat: 32.07, lng: 34.77 });
  });
  it('uses the picked city and neighborhood', () => {
    expect(areaFromLocation({ mode: 'manual', userCoords: null, city: 'תל אביב', neighborhood: 'פלורנטין' }))
      .toEqual({ city: 'תל אביב', neighborhood: 'פלורנטין' });
    expect(areaFromLocation({ mode: 'manual', userCoords: null, city: 'חיפה', neighborhood: null }))
      .toEqual({ city: 'חיפה' });
  });
  it('is undefined when no area is picked', () => {
    expect(areaFromLocation({ mode: null, userCoords: null, city: null, neighborhood: null })).toBeUndefined();
  });
});

describe('historyForApi', () => {
  const turn = (role: 'user' | 'assistant', content: string): ChatTurn => ({ role, content });

  it('keeps the last turns and starts with a visitor message', () => {
    const turns = Array.from({ length: 30 }, (_, i) => turn(i % 2 === 0 ? 'user' : 'assistant', `m${i}`));
    turns.push(turn('user', 'last'));
    const out = historyForApi(turns);
    expect(out.length).toBeLessThanOrEqual(20);
    expect(out[0].role).toBe('user');
    expect(out[out.length - 1]).toEqual(turn('user', 'last'));
  });

  it('drops old turns when the conversation is too long', () => {
    const long = 'א'.repeat(3000);
    const turns = [turn('user', 'q1'), turn('assistant', long), turn('user', 'q2'), turn('assistant', long),
      turn('user', 'q3'), turn('assistant', long), turn('user', 'q4'), turn('assistant', long), turn('user', 'now')];
    const out = historyForApi(turns);
    expect(out.reduce((n, t) => n + t.content.length, 0)).toBeLessThanOrEqual(10000);
    expect(out[0].role).toBe('user');
    expect(out[out.length - 1].content).toBe('now');
  });
});

describe('sendChat', () => {
  afterEach(() => jest.restoreAllMocks());

  it('posts the history and area and returns the answer', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true, json: async () => ({ reply: 'יש', restaurants: [] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    const out = await sendChat([{ role: 'user', content: 'מה חדש?' }], { city: 'חיפה' });
    expect(out.reply).toBe('יש');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/chat$/);
    expect(JSON.parse(init.body)).toEqual({ messages: [{ role: 'user', content: 'מה חדש?' }], area: { city: 'חיפה' } });
  });

  it('throws the server message on an error', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false, status: 503, json: async () => ({ detail: 'הצ\'אט הגיע למכסה' }),
    }) as unknown as typeof fetch;
    await expect(sendChat([{ role: 'user', content: 'x' }])).rejects.toEqual(new ChatError('הצ\'אט הגיע למכסה'));
  });

  it('throws a generic Hebrew message when the network fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    await expect(sendChat([{ role: 'user', content: 'x' }])).rejects.toBeInstanceOf(ChatError);
  });
});
