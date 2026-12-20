import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthContext";
import HomePage from "@/app/page";
import PetaPage from "@/app/peta/page";
import { TembalangMap } from "@/components/map/TembalangMap";
import { InteractiveMapClient } from "@/components/map/InteractiveMapClient";
import { PlaceCard } from "@/components/places/PlaceCard";
import { UNDIP_GATE_COORDS } from "@/lib/domain/constants";
import type { PublicPlaceSummary } from "@/lib/domain/types";
import { repositories } from "@/lib/repositories";

let mockPathname = "/";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(""),
}));

interface MockCircleMarkerRecord {
  latlng: [number, number];
  options: Record<string, unknown>;
  handlers: Record<string, (event?: unknown) => void>;
  addTo: ReturnType<typeof vi.fn>;
  on: (event: string, handler: (event?: unknown) => void) => MockCircleMarkerRecord;
  bindTooltip: ReturnType<typeof vi.fn>;
}

const leafletSpies = vi.hoisted(() => {
  const markers: MockCircleMarkerRecord[] = [];
  const mapHandlers: Record<string, (event?: unknown) => void> = {};

  const mapInstance = {
    setView: vi.fn().mockReturnThis(),
    panTo: vi.fn().mockReturnThis(),
    on: vi.fn((event: string, handler: (event?: unknown) => void) => {
      mapHandlers[event] = handler;
      return mapInstance;
    }),
    remove: vi.fn(),
  };

  const layerGroupInstance = {
    addTo: vi.fn().mockReturnThis(),
    clearLayers: vi.fn(() => {
      markers.length = 0;
    }),
  };

  const tileLayerInstance = {
    addTo: vi.fn().mockReturnThis(),
  };

  const L = {
    map: vi.fn(() => mapInstance),
    tileLayer: vi.fn(() => tileLayerInstance),
    layerGroup: vi.fn(() => layerGroupInstance),
    circleMarker: vi.fn((latlng: [number, number], options: Record<string, unknown>) => {
      const record: MockCircleMarkerRecord = {
        latlng,
        options,
        handlers: {},
        addTo: vi.fn().mockReturnThis(),
        on(event: string, handler: (event?: unknown) => void) {
          record.handlers[event] = handler;
          return record;
        },
        bindTooltip: vi.fn().mockReturnThis(),
      };
      markers.push(record);
      return record;
    }),
    DomEvent: {
      stopPropagation: vi.fn(),
    },
  };

  return {
    L,
    markers,
    mapHandlers,
    mapInstance,
    layerGroupInstance,
    tileLayerInstance,
    reset() {
      markers.length = 0;
      for (const key of Object.keys(mapHandlers)) {
        delete mapHandlers[key];
      }
      L.map.mockClear();
      L.tileLayer.mockClear();
      L.layerGroup.mockClear();
      L.circleMarker.mockClear();
      L.DomEvent.stopPropagation.mockClear();
      mapInstance.setView.mockClear();
      mapInstance.panTo.mockClear();
      mapInstance.on.mockClear();
      mapInstance.remove.mockClear();
      layerGroupInstance.addTo.mockClear();
      layerGroupInstance.clearLayers.mockClear();
      tileLayerInstance.addTo.mockClear();
    },
  };
});

vi.mock("leaflet", () => ({
  default: leafletSpies.L,
  ...leafletSpies.L,
}));

function makePlace(overrides: Partial<PublicPlaceSummary> = {}): PublicPlaceSummary {
  return {
    id: "p-test-1",
    name: "Warung Hemat Test",
    category: "Warteg",
    zone: "Banjarsari",
    address: "Jl. Banjarsari No. 1",
    lat: -7.056,
    lng: 110.439,
    openingHours: "07:00 - 21:00",
    status: "active",
    distanceMeters: 450,
    vfmScore: 86,
    reviewCount: 4,
    avgPortion: 4.5,
    avgTaste: 4.2,
    avgCleanliness: 4.0,
    cheapestMainPrice: 10000,
    representativePrice: 12000,
    currentCrowd: {
      level: "sepi",
      source: "live",
      lastReportedAt: new Date(Date.now() - 12 * 60_000).toISOString(),
      sampleCount: 2,
    },
    ...overrides,
  };
}

describe("Task 9: Home Directory (/) and Interactive Tembalang Map (/peta)", () => {
  beforeEach(async () => {
    mockPathname = "/";
    leafletSpies.reset();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
    await repositories.resetMockDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("filters directory by budget preset and Sepi Sekarang toggle", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getAllByTestId("place-card").length).toBeGreaterThanOrEqual(5)
    );

    const budgetBtn = screen.getByRole("button", { name: /<= Rp 10rb/i });
    const quietBtn = screen.getByRole("button", { name: /Sepi Sekarang/i });

    await user.click(budgetBtn);
    await user.click(quietBtn);

    expect(budgetBtn).toHaveAttribute("aria-pressed", "true");
    expect(quietBtn).toHaveAttribute("aria-pressed", "true");

    await waitFor(() => {
      const cards = screen.queryAllByTestId("place-card");
      expect(cards.length).toBeGreaterThanOrEqual(1);
      for (const card of cards) {
        expect(card.textContent).toMatch(/Sepi/i);
      }
    });
  });

  test("supports search query, custom Rp X budget, sort switching, and honest VfM/crowd badges", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getAllByTestId("place-card").length).toBeGreaterThanOrEqual(30)
    );

    // Search by place/menu/zone
    const searchInput = screen.getByLabelText(/Cari tempat atau menu/i);
    await user.type(searchInput, "Warteg Bahari");

    await waitFor(() => {
      const cards = screen.getAllByTestId("place-card");
      expect(cards.length).toBeGreaterThanOrEqual(1);
      expect(cards[0]).toHaveTextContent(/Warteg Bahari Jaya Banjarsari/i);
      expect(within(cards[0]).getByRole("link", { name: /Lihat Detail/i })).toHaveAttribute(
        "href",
        "/tempat/p01"
      );
    });

    // Advanced filters stay collapsed by default for a clean Gojek/Grab-style listing
    const filterToggleBtn = screen.getByRole("button", { name: /^Filter$/i });
    expect(filterToggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText(/Urutkan/i)).not.toBeInTheDocument();

    await user.click(filterToggleBtn);
    expect(filterToggleBtn).toHaveAttribute("aria-expanded", "true");

    // Clear search and test sort switching to cheapest
    await user.clear(searchInput);
    const sortSelect = screen.getByLabelText(/Urutkan/i);
    await user.selectOptions(sortSelect, "cheapest");

    await waitFor(() => {
      const cards = screen.getAllByTestId("place-card");
      expect(cards.length).toBeGreaterThanOrEqual(5);
      // Extract numeric Rp amounts from first two cards to confirm ascending cheapest order
      const extractPrice = (el: HTMLElement): number => {
        const match = el.textContent?.match(/Rp\s*([\d.]+)/);
        return match ? Number(match[1].replaceAll(".", "")) : Number.POSITIVE_INFINITY;
      };
      expect(extractPrice(cards[0])).toBeLessThanOrEqual(extractPrice(cards[1]));
    });

    // Custom Rp budget input filters down to <= 9000
    const customBudgetInput = screen.getByLabelText(/Budget kustom/i);
    await user.type(customBudgetInput, "9000");

    // Active advanced filter count badge displays 2 (sort + custom budget)
    expect(screen.getByRole("button", { name: /Filter\s*2/i })).toBeInTheDocument();

    await waitFor(() => {
      const cards = screen.getAllByTestId("place-card");
      expect(cards.length).toBeGreaterThanOrEqual(1);
      for (const card of cards) {
        const match = card.textContent?.match(/Mulai\s*Rp\s*([\d.]+)/i);
        expect(match).not.toBeNull();
        expect(Number(match![1].replaceAll(".", ""))).toBeLessThanOrEqual(9000);
      }
    });

    // Pressing Escape closes the advanced filter drawer and returns focus
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText(/Urutkan/i)).not.toBeInTheDocument();
    expect(filterToggleBtn).toHaveFocus();

    // Reopen to clear custom budget & verify "< 3 reviews" place displays "Baru (X/3 ulasan)" instead of numeric VfM
    await user.click(filterToggleBtn);
    await user.clear(screen.getByLabelText(/Budget kustom/i));
    await user.type(searchInput, "Cak Yono");
    await waitFor(() => {
      const cards = screen.getAllByTestId("place-card");
      expect(cards).toHaveLength(1);
      expect(cards[0]).toHaveTextContent(/Baru \(\d\/3 ulasan\)/i);
    });
  });

  test("handles empty filtered state with Reset Filter, GPS fallback to Bundaran Undip, and repository errors", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getAllByTestId("place-card").length).toBeGreaterThanOrEqual(5)
    );

    // Zero em-dashes on directory page
    expect(container.textContent).not.toContain("\u2014");

    // GPS success recalculates distances and shows reset-to-Undip control
    vi.stubGlobal("navigator", {
      ...window.navigator,
      geolocation: {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: {
              latitude: -7.0562,
              longitude: 110.4391,
              accuracy: 15,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
            toJSON: () => ({}),
          } as GeolocationPosition);
        },
      },
    });

    await user.click(screen.getByRole("button", { name: /Gunakan GPS/i }));
    await waitFor(() =>
      expect(
        screen.getByText(/Jarak dihitung dari lokasi GPS Anda saat ini/i)
      ).toBeInTheDocument()
    );
    await user.click(
      screen.getByRole("button", { name: /Pakai Bundaran Undip/i })
    );

    // GPS denial falls back gracefully to Bundaran Undip
    vi.stubGlobal("navigator", {
      ...window.navigator,
      geolocation: {
        getCurrentPosition: (_success: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: "Permission denied",
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError);
        },
      },
    });

    await user.click(screen.getByRole("button", { name: /Gunakan GPS/i }));
    expect(screen.getByText(/Bundaran Undip/i)).toBeInTheDocument();

    // Empty state on impossible search
    const searchInput = screen.getByLabelText(/Cari tempat atau menu/i);
    await user.type(searchInput, "warung tidak mungkin ada 99999");

    await waitFor(() => {
      expect(screen.queryAllByTestId("place-card")).toHaveLength(0);
      expect(
        screen.getByRole("heading", { name: /Belum ada tempat makan yang sesuai/i })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Reset Filter/i }));
    await waitFor(() =>
      expect(screen.getAllByTestId("place-card").length).toBeGreaterThanOrEqual(5)
    );

    // Error state and retry
    const listSpy = vi
      .spyOn(repositories.place, "listPlaces")
      .mockRejectedValueOnce(new Error("Penyimpanan lokal bermasalah."));

    await user.click(screen.getByRole("button", { name: /^Filter/i }));
    await user.selectOptions(screen.getByLabelText(/Kawasan/i), "Gondang");
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Penyimpanan lokal bermasalah/i);
    });

    listSpy.mockRestore();
    await user.click(screen.getByRole("button", { name: /Coba Lagi/i }));
    await waitFor(() =>
      expect(screen.getAllByTestId("place-card").length).toBeGreaterThanOrEqual(1)
    );
  });

  test("/peta filters by zone chips and Sepi Sekarang toggle, shows EmptyState, and loads dynamic map", async () => {
    const user = userEvent.setup();
    mockPathname = "/peta";

    const { container } = render(
      <AuthProvider>
        <PetaPage />
      </AuthProvider>
    );

    expect(
      screen.getByRole("heading", { name: /Peta Tempat Makan/i })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(leafletSpies.L.map).toHaveBeenCalledTimes(1);
    });

    expect(leafletSpies.markers.length).toBeGreaterThanOrEqual(30);
    expect(screen.getByText(/<= Rp 15\.000/i)).toBeInTheDocument();
    expect(screen.getByText(/Rp 15\.001 - Rp 25\.000/i)).toBeInTheDocument();
    expect(screen.getByText(/> Rp 25\.000/i)).toBeInTheDocument();

    // Filter by Banjarsari chip + Sepi Sekarang toggle
    await user.click(screen.getByRole("button", { name: "Banjarsari" }));
    await user.click(screen.getByRole("button", { name: /Sepi Sekarang/i }));

    await waitFor(() => {
      expect(leafletSpies.markers.length).toBeGreaterThanOrEqual(1);
      expect(leafletSpies.markers.length).toBeLessThan(10);
    });

    // Tap a pin on the map to reveal bottom preview card
    const firstMarker = leafletSpies.markers[0];
    expect(firstMarker.handlers.click).toBeDefined();
    act(() => {
      firstMarker.handlers.click({ originalEvent: {} });
    });

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /Lihat Detail/i })).toHaveAttribute(
        "href",
        expect.stringMatching(/^\/tempat\//)
      );
      expect(screen.getByRole("link", { name: /Buka di Google Maps/i })).toHaveAttribute(
        "href",
        expect.stringContaining("https://www.google.com/maps/search/?api=1&query=")
      );
    });

    // Empty filtered state on /peta when repository returns []
    const emptySpy = vi.spyOn(repositories.place, "listPlaces").mockResolvedValueOnce([]);
    await user.click(screen.getByRole("button", { name: "Timoho" }));

    await waitFor(() => {
      expect(
        screen.getByText(/Belum ada pin tempat makan untuk filter ini/i)
      ).toBeInTheDocument();
    });

    emptySpy.mockRestore();
    await user.click(screen.getByRole("button", { name: /Reset Filter Peta/i }));
    await waitFor(() => {
      expect(leafletSpies.markers.length).toBeGreaterThanOrEqual(30);
    });

    expect(container.textContent).not.toContain("\u2014");
  });

  test("InteractiveMapClient centers on UNDIP_GATE_COORDS, color-codes tiers, cleans up map.remove(), and toggles preview card", async () => {
    const user = userEvent.setup();
    const places = [
      makePlace({ id: "p-cheap", name: "Warung Murah", cheapestMainPrice: 12000 }),
      makePlace({ id: "p-mid", name: "Warung Sedang", cheapestMainPrice: 20000 }),
      makePlace({ id: "p-pricy", name: "Kafe Mahal", cheapestMainPrice: 30000 }),
      makePlace({
        id: "p-unknown",
        name: "Warung Baru",
        cheapestMainPrice: null,
        representativePrice: null,
        vfmScore: null,
        reviewCount: 1,
        currentCrowd: { level: "unknown", source: "none", sampleCount: 0 },
      }),
    ];

    const onSelect = vi.fn();
    const { rerender, unmount } = render(
      <InteractiveMapClient
        places={places}
        selectedPlaceId={null}
        onSelectPlace={onSelect}
      />
    );

    expect(leafletSpies.L.map).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        center: [UNDIP_GATE_COORDS.lat, UNDIP_GATE_COORDS.lng],
      })
    );
    expect(leafletSpies.L.tileLayer).toHaveBeenCalledWith(
      expect.stringContaining("openstreetmap.org"),
      expect.any(Object)
    );
    expect(leafletSpies.markers).toHaveLength(4);
    expect(leafletSpies.markers[0].options.fillColor).toBe("#1E7E00");
    expect(leafletSpies.markers[1].options.fillColor).toBe("#C25E00");
    expect(leafletSpies.markers[2].options.fillColor).toBe("#525849");
    expect(leafletSpies.markers[3].options.fillColor).toBe("#7E8371");

    act(() => {
      leafletSpies.markers[1].handlers.click?.({});
    });
    expect(onSelect).toHaveBeenCalledWith("p-mid");

    rerender(
      <InteractiveMapClient
        places={places}
        selectedPlaceId="p-unknown"
        onSelectPlace={onSelect}
      />
    );

    expect(screen.getByText("Warung Baru")).toBeInTheDocument();
    expect(screen.getByText(/Baru \(1\/3 ulasan\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Belum cukup data/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Lihat Detail/i })).toHaveAttribute(
      "href",
      "/tempat/p-unknown"
    );

    await user.click(screen.getByRole("button", { name: /Tutup pratinjau/i }));
    expect(onSelect).toHaveBeenCalledWith(null);

    // Ensure unmount removes Leaflet map cleanly (StrictMode safety)
    expect(leafletSpies.mapInstance.remove).not.toHaveBeenCalled();
    unmount();
    expect(leafletSpies.mapInstance.remove).toHaveBeenCalledTimes(1);
  });

  test("TembalangMap reserves fixed height container (h-[65vh] min-h-[360px]) for dynamic map", async () => {
    render(
      <TembalangMap
        places={[makePlace()]}
        selectedPlaceId={null}
        onSelectPlace={vi.fn()}
      />
    );

    const frame = screen.getByTestId("tembalang-map-frame");
    expect(frame.className).toContain("h-[65vh]");
    expect(frame.className).toContain("min-h-[360px]");

    await waitFor(() => {
      expect(leafletSpies.L.map).toHaveBeenCalled();
    });
  });

  test("isolates Leaflet map canvas stacking context (z-0 isolate) below z-10 legend and preview overlays", () => {
    const place = makePlace({ id: "p-stack", name: "Warung Stacking Test" });

    render(
      <InteractiveMapClient
        places={[place]}
        selectedPlaceId="p-stack"
        onSelectPlace={vi.fn()}
      />
    );

    const canvas = screen.getByTestId("leaflet-map-canvas");
    expect(canvas).toHaveClass("relative", "z-0", "isolate");

    const legend = screen.getByRole("complementary", {
      name: /Legenda warna harga peta/i,
    });
    const previewCard = screen.getByRole("region", {
      name: /Pratinjau Warung Stacking Test/i,
    });

    expect(legend).toHaveClass("z-10");
    expect(previewCard).toHaveClass("z-10");
    expect(canvas).not.toContainElement(legend);
    expect(canvas).not.toContainElement(previewCard);
  });

  test("escapes place name safely in Leaflet bindTooltip using an HTMLElement with textContent", () => {
    const xssPlace = makePlace({
      id: "p-xss",
      name: "Warung <img src=x onerror=alert(1)>",
      cheapestMainPrice: 10000,
    });

    render(
      <InteractiveMapClient
        places={[xssPlace]}
        selectedPlaceId={null}
        onSelectPlace={vi.fn()}
      />
    );

    expect(leafletSpies.markers).toHaveLength(1);
    const bindCalls = leafletSpies.markers[0].bindTooltip.mock.calls;
    expect(bindCalls).toHaveLength(1);

    const tooltipContent = bindCalls[0][0];
    expect(tooltipContent).toBeInstanceOf(HTMLElement);
    expect(typeof tooltipContent).not.toBe("string");

    const tooltipEl = tooltipContent as HTMLElement;
    expect(tooltipEl.textContent).toBe("Warung <img src=x onerror=alert(1)> - Rp 10.000");
    expect(tooltipEl.querySelector("img")).toBeNull();
    expect(tooltipEl.innerHTML).not.toContain("<img");
  });

  test("renders 'Belum ada harga aktif' instead of 'Baru (X/3 ulasan)' when reviewCount >= 3 and vfmScore is null", () => {
    const placeWithoutActivePrice = makePlace({
      id: "p-no-active-price",
      name: "Warung Belum Ada Harga",
      reviewCount: 4,
      vfmScore: null,
      cheapestMainPrice: null,
      representativePrice: null,
    });

    const { unmount } = render(<PlaceCard place={placeWithoutActivePrice} />);
    expect(screen.getByText("Belum ada harga aktif")).toBeInTheDocument();
    expect(screen.queryByText(/Baru \(4\/3 ulasan\)/i)).not.toBeInTheDocument();
    unmount();

    render(
      <InteractiveMapClient
        places={[placeWithoutActivePrice]}
        selectedPlaceId="p-no-active-price"
        onSelectPlace={vi.fn()}
      />
    );
    expect(screen.getByText("Belum ada harga aktif")).toBeInTheDocument();
    expect(screen.queryByText(/Baru \(4\/3 ulasan\)/i)).not.toBeInTheDocument();
  });
});
