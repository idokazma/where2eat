import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatPanel } from '../ChatPanel';
import { ChatEntryButton } from '../ChatEntryButton';
import { LocationFilterProvider } from '@/contexts/location-filter-context';

const ANSWER = {
  reply: 'החדש ביותר באזור: פיצה 194, שטעמו במדברים מהבטן.',
  restaurants: [{ id: 'r1', name: 'פיצה 194', city: 'תל אביב', neighborhood: 'פלורנטין', distance_km: 0.4, url: '/restaurant/r1' }],
};

function renderPanel() {
  return render(
    <LocationFilterProvider>
      <ChatPanel />
    </LocationFilterProvider>,
  );
}

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const fn = jest.fn((url: string, init?: RequestInit) => Promise.resolve(handler(url, init)));
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

beforeEach(() => {
  localStorage.clear();
});

it('asks a suggested question with the picked area and shows the answer and its places', async () => {
  localStorage.setItem('where2eat-location-filter', JSON.stringify({ mode: 'manual', city: 'תל אביב', neighborhood: 'פלורנטין' }));
  const fetchMock = mockFetch(() => ok(ANSWER));
  renderPanel();
  await screen.findByText(/תל אביב · פלורנטין/);
  fireEvent.click(screen.getByRole('button', { name: 'מה חדש באזור שלי?' }));
  expect(await screen.findByText(ANSWER.reply)).toBeInTheDocument();
  const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
  expect(body).toEqual({
    messages: [{ role: 'user', content: 'מה חדש באזור שלי?' }],
    area: { city: 'תל אביב', neighborhood: 'פלורנטין' },
  });
  const card = screen.getByRole('link', { name: /פיצה 194/ });
  expect(card).toHaveAttribute('href', '/restaurant/r1');
  expect(card).toHaveTextContent('0.4 ק״מ');
});

it('sends the earlier turns with a follow-up question', async () => {
  const fetchMock = mockFetch(() => ok({ reply: 'תשובה', restaurants: [] }));
  renderPanel();
  const input = screen.getByRole('textbox', { name: "שאלה לצ'אט" });
  fireEvent.change(input, { target: { value: 'איפה חומוס?' } });
  fireEvent.click(screen.getByRole('button', { name: 'שליחה' }));
  await screen.findByText('תשובה');
  fireEvent.change(input, { target: { value: 'ובחיפה?' } });
  fireEvent.click(screen.getByRole('button', { name: 'שליחה' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  const body = JSON.parse((fetchMock.mock.calls[1][1] as RequestInit).body as string);
  expect(body.messages).toEqual([
    { role: 'user', content: 'איפה חומוס?' },
    { role: 'assistant', content: 'תשובה' },
    { role: 'user', content: 'ובחיפה?' },
  ]);
  expect(body.area).toBeUndefined();
});

it('shows the server message when the chat is unavailable, and keeps the question', async () => {
  mockFetch(() => ({ ok: false, status: 503, json: async () => ({ detail: "הצ'אט הגיע למכסה החודשית שלו." }) }));
  renderPanel();
  fireEvent.change(screen.getByRole('textbox', { name: "שאלה לצ'אט" }), { target: { value: 'מה חדש?' } });
  fireEvent.click(screen.getByRole('button', { name: 'שליחה' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('מכסה');
  expect(screen.getByText('מה חדש?')).toBeInTheDocument();
});

it('does not send an empty question', () => {
  const fetchMock = mockFetch(() => ok(ANSWER));
  renderPanel();
  expect(screen.getByRole('button', { name: 'שליחה' })).toBeDisabled();
  fireEvent.submit(screen.getByRole('textbox', { name: "שאלה לצ'אט" }).closest('form')!);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('blocks a second question while waiting for the answer', async () => {
  let release: (v: unknown) => void = () => {};
  const fetchMock = mockFetch(() => new Promise((r) => { release = r; }));
  renderPanel();
  fireEvent.click(screen.getByRole('button', { name: 'מה חדש באזור שלי?' }));
  expect(await screen.findByText('חושב…')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'שליחה' })).toBeDisabled();
  release(ok({ reply: 'סיימתי', restaurants: [] }));
  await screen.findByText('סיימתי');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

describe('ChatEntryButton', () => {
  it('is hidden when the chat is off', async () => {
    const fetchMock = mockFetch(() => ok({ enabled: false }));
    render(<ChatEntryButton />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('links to the chat when it is on', async () => {
    mockFetch(() => ok({ enabled: true }));
    render(<ChatEntryButton />);
    expect(await screen.findByRole('link', { name: /שאלו את where2eat/ })).toHaveAttribute('href', '/chat');
  });
});
