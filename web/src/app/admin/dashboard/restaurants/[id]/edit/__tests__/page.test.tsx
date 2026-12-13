import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import EditRestaurantPage from '../page';
import { restaurantsApi } from '@/lib/admin/api';

jest.mock('@/lib/admin/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u', role: 'editor' } }),
}));
jest.mock('next/navigation', () => ({
  useParams: () => ({ id: 'r1' }),
}));
jest.mock('@/lib/admin/api', () => ({
  restaurantsApi: { get: jest.fn(), patch: jest.fn() },
}));

const api = restaurantsApi as jest.Mocked<typeof restaurantsApi>;

function renderPage(restaurant: Record<string, unknown>) {
  api.get.mockResolvedValue({ id: 'r1', name_hebrew: 'מקום', location: { city: 'חיפה' }, ...restaurant } as never);
  api.patch.mockResolvedValue({ success: true });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><EditRestaurantPage /></QueryClientProvider>);
}

beforeEach(() => jest.clearAllMocks());

it('marks a place as permanently closed and saves only that change', async () => {
  renderPage({ is_closing: 0 });
  const box = await screen.findByRole('checkbox', { name: /נסגר לצמיתות/ });
  expect(box).not.toBeChecked();
  fireEvent.click(box);
  fireEvent.click(screen.getByRole('button', { name: 'שמירת שינויים' }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('r1', { is_closing: true }));
  expect(await screen.findByRole('status')).toHaveTextContent('השינויים נשמרו');
});

it('shows a closed place as closed and can reopen it', async () => {
  renderPage({ is_closing: 1 });
  const box = await screen.findByRole('checkbox', { name: /נסגר לצמיתות/ });
  expect(box).toBeChecked();
  fireEvent.click(box);
  fireEvent.click(screen.getByRole('button', { name: 'שמירת שינויים' }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('r1', { is_closing: false }));
});

it('saves only the text fields that changed', async () => {
  renderPage({ host_comments: 'ישן' });
  const text = await screen.findByLabelText('תיאור הביקורת בכרטיס');
  fireEvent.change(text, { target: { value: 'חדש' } });
  fireEvent.click(screen.getByRole('button', { name: 'שמירת שינויים' }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('r1', { host_comments: 'חדש' }));
});
