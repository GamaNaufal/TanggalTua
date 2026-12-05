import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthContext";
import DashboardPage from "@/app/dashboard/page";
import SuggestPlacePage from "@/app/usul-tempat/page";
import { PinPickerMap } from "@/components/map/PinPickerMap";
import { BestUnderBudget } from "@/components/dashboard/BestUnderBudget";
import { UNDIP_GATE_COORDS } from "@/lib/domain/constants";
import { repositories } from "@/lib/repositories";

const pushMock = vi.fn();
let mockPathname = "/dashboard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: pushMock }),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(""),
}));

interface MockCircleMarkerRecord {
  latlng: [number, number];
  options: Record<string, unknown>;
  addTo: ReturnType<typeof vi.fn>;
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
        addTo: vi.fn().mockReturnThis(),
        bindTooltip: vi.fn().mockReturnThis(),
      };
      markers.push(record);
      return record;
    }),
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

describe("Task 11: Public Analytics Dashboard (/dashboard) & Suggest Place (/usul-tempat)", () => {
  beforeEach(async () => {
    pushMock.mockReset();
    mockPathname = "/dashboard";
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

  test("renders all 4 public analytics widgets and updates Best Under Rp X widget", async () => {
    const user = userEvent.setup();
    await repositories.auth.signOut();

    const { container } = render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByText(/Rata-Rata Harga/i)).toBeInTheDocument());
    expect(screen.getByText(/Heatmap Jam Ramai/i)).toBeInTheDocument();
    expect(screen.getByText(/Tren Kenaikan Harga/i)).toBeInTheDocument();
    expect(screen.getByText(/Makan Terbaik di Bawah Rp 15\.000/i)).toBeInTheDocument();

    expect(screen.getByRole("button", { name: /Rp 10rb/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Rp 12rb/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Rp 15rb/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Rp 20rb/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Rp 12rb/i }));
    await waitFor(() =>
      expect(screen.getByText(/Makan Terbaik di Bawah Rp 12\.000/i)).toBeInTheDocument()
    );

    const budgetList = screen.getByRole("list", {
      name: /Rekomendasi makan terbaik sesuai budget/i,
    });
    const cards = within(budgetList).getAllByRole("listitem");
    expect(cards.length).toBeGreaterThanOrEqual(1);
    for (const card of cards) {
      const priceMatch = card.textContent?.match(/Rp\s*([\d.]+)/);
      expect(priceMatch).not.toBeNull();
      expect(Number(priceMatch![1].replaceAll(".", ""))).toBeLessThanOrEqual(12000);
    }

    expect(container.textContent).not.toContain("\u2014");
  });

  test("supports time-range and zone filtering, custom budget input, SVG trend chart, and error/empty recovery on /dashboard", async () => {
    const user = userEvent.setup();
    const areaSpy = vi.spyOn(repositories.analytics, "getAreaPriceStats");
    const heatmapSpy = vi.spyOn(repositories.analytics, "getGlobalHeatmap");
    const trendsSpy = vi.spyOn(repositories.analytics, "getPriceTrends");
    const budgetSpy = vi.spyOn(repositories.analytics, "getBestUnderBudget");

    render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByText(/Rata-Rata Harga/i)).toBeInTheDocument());

    // SVG trend line chart has viewBox and >= 3:1 contrast #00830F stroke + period list + top risers
    const trendChartSvg = screen.getByRole("img", {
      name: /Grafik garis pergerakan harga menu utama/i,
    });
    expect(trendChartSvg).toHaveAttribute("viewBox");
    expect(trendChartSvg.querySelector("polyline")).toHaveAttribute("stroke", "#00830F");
    expect(
      screen.getByRole("list", { name: /Ringkasan nilai mingguan per periode/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: /Daftar menu dengan kenaikan harga tertinggi/i })
    ).toBeInTheDocument();

    // Filter by 30d period and Banjarsari zone
    await user.click(screen.getByRole("button", { name: /30 Hari/i }));
    await waitFor(() =>
      expect(trendsSpy).toHaveBeenCalledWith("30d", null)
    );
    expect(areaSpy).toHaveBeenCalledWith({ range: "30d", zone: null });
    expect(heatmapSpy).toHaveBeenCalledWith({ range: "30d", zone: null });

    const zoneSelect = screen.getByLabelText(/Kawasan Tembalang/i);
    await user.selectOptions(zoneSelect, "Banjarsari");
    await waitFor(() =>
      expect(trendsSpy).toHaveBeenCalledWith("30d", "Banjarsari")
    );
    expect(areaSpy).toHaveBeenCalledWith({ range: "30d", zone: "Banjarsari" });
    expect(heatmapSpy).toHaveBeenCalledWith({ range: "30d", zone: "Banjarsari" });
    expect(budgetSpy).toHaveBeenCalledWith(15000, { zone: "Banjarsari", limit: 10 });

    // Switch period to all
    await user.click(screen.getByRole("button", { name: /^Semua$/i }));
    await waitFor(() =>
      expect(trendsSpy).toHaveBeenCalledWith("all", "Banjarsari")
    );

    // Custom Rp X budget input
    const customBudgetInput = screen.getByLabelText(/Budget kustom \(Rp\)/i);
    await user.type(customBudgetInput, "9000");
    await waitFor(() =>
      expect(screen.getByText(/Makan Terbaik di Bawah Rp 9\.000/i)).toBeInTheDocument()
    );
    expect(budgetSpy).toHaveBeenCalledWith(9000, { zone: "Banjarsari", limit: 10 });

    // Empty budget recommendations state recovers cleanly
    await user.clear(customBudgetInput);
    await user.type(customBudgetInput, "2000");
    await waitFor(() =>
      expect(screen.getByText(/Belum ada menu utama di bawah Rp 2\.000/i)).toBeInTheDocument()
    );
    await user.click(screen.getByRole("button", { name: /Kembalikan ke Rp 15\.000/i }));
    await waitFor(() =>
      expect(screen.getByText(/Makan Terbaik di Bawah Rp 15\.000/i)).toBeInTheDocument()
    );

    // Error state and retry for area stats
    areaSpy.mockRejectedValueOnce(new Error("Gagal menghitung statistik kawasan."));
    await user.selectOptions(zoneSelect, "Gondang");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/Gagal menghitung statistik kawasan/i)
    );
    await user.click(screen.getByRole("button", { name: /Coba Lagi/i }));
    await waitFor(() =>
      expect(screen.getByRole("list", { name: /Grafik batang rata-rata harga per kawasan/i })).toBeInTheDocument()
    );
  });

  test("prompts login on /usul-tempat when unauthenticated", async () => {
    mockPathname = "/usul-tempat";
    await repositories.auth.signOut();

    render(
      <AuthProvider>
        <SuggestPlacePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("link", { name: /Masuk untuk Mengusulkan/i })).toHaveAttribute(
        "href",
        "/login?redirect=/usul-tempat"
      )
    );
  });

  test("PinPickerMap uses z-0 isolate, centers on default coords, handles map click & GPS, and calls map.remove() on unmount", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { unmount } = render(
      <PinPickerMap
        lat={UNDIP_GATE_COORDS.lat}
        lng={UNDIP_GATE_COORDS.lng}
        onChange={onChange}
      />
    );

    await waitFor(() => {
      expect(leafletSpies.L.map).toHaveBeenCalledTimes(1);
    });

    const canvas = screen.getByTestId("pin-picker-map-canvas");
    expect(canvas).toHaveClass("relative", "z-0", "isolate");

    // Click map moves pin
    expect(leafletSpies.mapHandlers.click).toBeDefined();
    act(() => {
      leafletSpies.mapHandlers.click({
        latlng: { lat: -7.0555, lng: 110.4412 },
      });
    });
    expect(onChange).toHaveBeenCalledWith({ lat: -7.0555, lng: 110.4412 });

    // GPS button updates coordinates
    vi.stubGlobal("navigator", {
      ...window.navigator,
      geolocation: {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: {
              latitude: -7.0568,
              longitude: 110.4395,
              accuracy: 10,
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
    expect(onChange).toHaveBeenCalledWith({ lat: -7.0568, lng: 110.4395 });

    // Unmount cleans up Leaflet map instance
    expect(leafletSpies.mapInstance.remove).not.toHaveBeenCalled();
    unmount();
    expect(leafletSpies.mapInstance.remove).toHaveBeenCalledTimes(1);
  });

  test("validates inline fields and submits atomic suggestPlace on /usul-tempat when authenticated", async () => {
    const user = userEvent.setup();
    mockPathname = "/usul-tempat";

    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });

    const suggestSpy = vi.spyOn(repositories.place, "suggestPlace");

    const { container } = render(
      <AuthProvider>
        <SuggestPlacePage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByLabelText(/Nama Tempat Makan/i)).toBeInTheDocument()
    );
    await waitFor(() => {
      expect(leafletSpies.L.map).toHaveBeenCalledTimes(1);
    });

    // Empty submit shows inline validation errors without calling suggestPlace
    await user.click(screen.getByRole("button", { name: /Kirim Usulan Tempat/i }));
    expect(screen.getByText(/Nama tempat makan wajib diisi/i)).toBeInTheDocument();
    expect(screen.getByText(/Alamat singkat wajib diisi/i)).toBeInTheDocument();
    expect(screen.getByText(/Jam operasional wajib diisi/i)).toBeInTheDocument();
    expect(screen.getByText(/Nama menu awal wajib diisi/i)).toBeInTheDocument();
    expect(suggestSpy).not.toHaveBeenCalled();

    // Fill fields and test invalid price bounds (< 2000)
    await user.type(screen.getByLabelText(/Nama Tempat Makan/i), "Warung Mbak Sri");
    await user.selectOptions(screen.getByLabelText(/Kategori Tempat/i), "Warteg");
    await user.selectOptions(screen.getByLabelText(/Kawasan Tembalang/i), "Baskoro");
    await user.type(screen.getByLabelText(/Alamat Singkat/i), "Jl. Baskoro No. 28");
    await user.type(screen.getByLabelText(/Jam Operasional/i), "07:00 - 21:00");
    await user.type(screen.getByLabelText(/Nama Menu Awal/i), "Nasi Ayam Goreng");
    await user.selectOptions(screen.getByLabelText(/Kategori Menu Awal/i), "main");
    await user.type(screen.getByLabelText(/Harga Menu Awal/i), "1500");

    await user.click(screen.getByRole("button", { name: /Kirim Usulan Tempat/i }));
    expect(
      screen.getByText(/Harga harus bilangan bulat antara Rp 2\.000 sampai Rp 150\.000/i)
    ).toBeInTheDocument();
    expect(suggestSpy).not.toHaveBeenCalled();

    // Invalid manual coordinates block submission inline
    const latInput = screen.getByLabelText(/Lintang \(Latitude\)/i);
    await user.clear(latInput);
    await user.type(latInput, "abc");
    expect(
      screen.getByText(/Masukkan koordinat lintang \(-90 sampai 90\) dan bujur/i)
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Kirim Usulan Tempat/i }));
    expect(screen.getByText(/Koordinat lokasi pada peta tidak valid/i)).toBeInTheDocument();
    expect(suggestSpy).not.toHaveBeenCalled();

    // Click pin on map & fix price to 11000
    act(() => {
      leafletSpies.mapHandlers.click?.({
        latlng: { lat: -7.0541, lng: 110.4449 },
      });
    });

    const priceInput = screen.getByLabelText(/Harga Menu Awal/i);
    await user.clear(priceInput);
    await user.type(priceInput, "11000");

    await user.click(screen.getByRole("button", { name: /Kirim Usulan Tempat/i }));

    await waitFor(() =>
      expect(screen.getByText(/Menunggu verifikasi admin/i)).toBeInTheDocument()
    );

    expect(suggestSpy).toHaveBeenCalledWith({
      name: "Warung Mbak Sri",
      category: "Warteg",
      zone: "Baskoro",
      address: "Jl. Baskoro No. 28",
      lat: -7.0541,
      lng: 110.4449,
      openingHours: "07:00 - 21:00",
      initialMenuName: "Nasi Ayam Goreng",
      initialMenuCategory: "main",
      initialPrice: 11000,
    });

    // Confirmation links to /profil and /
    const profilLink = screen.getByRole("link", { name: /Lihat di Profil/i });
    const homeLink = screen.getByRole("link", { name: /Kembali ke Jelajah/i });
    expect(profilLink).toHaveAttribute("href", "/profil");
    expect(homeLink).toHaveAttribute("href", "/");

    // Verify repository stored pending place in personal contributions, hidden from public list
    const myContrib = await repositories.auth.getMyContributions();
    expect(myContrib.suggestedPlaces.some((p) => p.name === "Warung Mbak Sri")).toBe(true);
    const publicPlaces = await repositories.place.listPlaces({ search: "Warung Mbak Sri" });
    expect(publicPlaces).toHaveLength(0);

    expect(container.textContent).not.toContain("\u2014");
  });

  test("BestUnderBudget renders 'Belum ada harga aktif' instead of 'Baru (X/3 ulasan)' when reviewCount >= 3 and vfmScore is null", () => {
    render(
      <BestUnderBudget
        maxBudget={15000}
        loading={false}
        error={null}
        onMaxBudgetChange={vi.fn()}
        items={[
          {
            placeId: "p-no-vfm",
            placeName: "Warung Tanpa Harga Aktif",
            category: "Warteg",
            zone: "Banjarsari",
            menuItemId: "m-1",
            menuName: "Nasi Sayur",
            price: 10000,
            vfmScore: null,
            reviewCount: 4,
          },
        ]}
      />
    );

    expect(screen.getByText("Belum ada harga aktif")).toBeInTheDocument();
    expect(screen.queryByText(/Baru \(4\/3 ulasan\)/i)).not.toBeInTheDocument();
  });
});
