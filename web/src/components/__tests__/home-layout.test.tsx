import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HomePageNew } from "../HomePageNew";
import { LocationFilterProvider } from "@/contexts/location-filter-context";
import { FavoritesProvider } from "@/contexts/favorites-context";
import { SettingsProvider } from "@/contexts/settings-context";
import { LanguageProvider } from "@/contexts/LanguageContext";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const place = (id: string, video: string) => ({
  id, name_hebrew: `מקום ${id}`, image_url: `https://x.test/api/venue-images/${id}.jpg`,
  location: { city: "תל אביב", lat: 32.08, lng: 34.78 },
  episode_info: { video_id: video, video_url: "", channel_name: "ערוץ", title: `פרק ${video}`, published_at: "2026-11-20" },
});

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: async () => ({ restaurants: [place("a", "e1"), place("b", "e1")], total: 2 }) }),
  ) as jest.Mock;
});

function renderHome() {
  return render(
    <LanguageProvider>
    <SettingsProvider>
      <FavoritesProvider>
        <LocationFilterProvider>
          <HomePageNew />
        </LocationFilterProvider>
      </FavoritesProvider>
    </SettingsProvider>
    </LanguageProvider>,
  );
}

it("puts the episode circles at the top of the home page, above the heading", async () => {
  renderHome();
  const circles = await screen.findByRole("navigation", { name: "סטוריז לפי פרק" });
  const heading = screen.getByRole("heading", { level: 1 });
  expect(circles.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("has no scrolling slogan strip", async () => {
  renderHome();
  await screen.findByRole("navigation", { name: "סטוריז לפי פרק" });
  await waitFor(() => expect(document.querySelector(".marquee-strip")).toBeNull());
  expect(screen.queryByText(/אפס פספוסים/)).toBeNull();
});

it("the last-added toggle orders the feed by created_at, newest first", async () => {
  const older = { ...place("old", "e1"), created_at: "2026-04-24 10:00:00" };
  const newer = { ...place("new", "e1"), created_at: "2026-12-08 09:00:00" };
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: async () => ({ restaurants: [older, newer], total: 2 }) }),
  ) as jest.Mock;
  renderHome();
  const names = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
  await screen.findByText("מקום old");
  fireEvent.click(screen.getByRole("button", { name: "מיין לפי נוספו לאחרונה" }));
  await waitFor(() => expect(names().indexOf("מקום new")).toBeLessThan(names().indexOf("מקום old")));
  expect(screen.getByText("נוסף לאחרונה")).toBeInTheDocument();
});

describe("two-stage feed load", () => {
  const card = (id: string, created: string) => ({ ...place(id, "e1"), created_at: created });
  const firstPage = [card("first1", "2026-06-01 10:00:00"), card("first2", "2026-06-02 10:00:00")];
  // Much newer places arrive with the full list; on their own weights they
  // would usually jump above the cards already on screen.
  const rest = Array.from({ length: 8 }, (_, i) => card(`late${i}`, "2026-12-08 10:00:00"));

  function mockFeed(full: () => Promise<unknown>) {
    global.fetch = jest.fn((url: string) =>
      url.includes("limit=30")
        ? Promise.resolve({ ok: true, json: async () => ({ restaurants: firstPage, total: 10 }) })
        : full(),
    ) as jest.Mock;
  }

  const names = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);

  it("keeps the first-page cards at the top when the full list arrives", async () => {
    mockFeed(() => Promise.resolve({ ok: true, json: async () => ({ restaurants: [...firstPage, ...rest], total: 10 }) }));
    renderHome();
    await screen.findByText("מקום late0");
    expect(names().slice(0, 2).sort()).toEqual(["מקום first1", "מקום first2"]);
  });

  it("shows the full total in the count from the first page on", async () => {
    let release: () => void = () => {};
    mockFeed(() => new Promise((r) => { release = () => r({ ok: true, json: async () => ({ restaurants: [...firstPage, ...rest], total: 10 }) }); }));
    renderHome();
    await screen.findByText("מקום first1");
    expect(screen.getByLabelText("מספר מסעדות")).toHaveTextContent("10");
    release();
  });

  it("keeps the first page on screen when the full list fails", async () => {
    mockFeed(() => Promise.reject(new Error("network")));
    renderHome();
    await screen.findByText("מקום first1");
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByText("מקום first1")).toBeInTheDocument();
    expect(screen.queryByText("לא ניתן לטעון מסעדות")).toBeNull();
  });
});

it("falls back to the search endpoint when the feed endpoint is not available", async () => {
  global.fetch = jest.fn((url: string) =>
    url.includes("/api/restaurants/feed")
      ? Promise.resolve({ ok: false, status: 404, json: async () => ({ detail: "Not Found" }) })
      : Promise.resolve({ ok: true, json: async () => ({ restaurants: [place("fallback", "e1")], total: 1 }) }),
  ) as jest.Mock;
  renderHome();
  expect(await screen.findByText("מקום fallback")).toBeInTheDocument();
  expect(screen.queryByText("לא ניתן לטעון מסעדות")).toBeNull();
});
