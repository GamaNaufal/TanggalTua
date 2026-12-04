import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthContext";
import PlaceDetailPage from "@/app/tempat/[id]/page";
import { CrowdHeatmapGrid } from "@/components/places/CrowdHeatmapGrid";
import { PlaceDetailClient } from "@/components/places/PlaceDetailClient";
import { repositories } from "@/lib/repositories";

const pushMock = vi.fn();
let mockPathname = "/tempat/p01";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: pushMock }),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(""),
}));

describe("Task 10: Place Detail (/tempat/[id]), <30s Quick Price Modal, Heatmap, & Reviews", () => {
  beforeEach(async () => {
    pushMock.mockReset();
    mockPathname = "/tempat/p01";
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
    await repositories.resetMockDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("redirects guest to login on + Update Harga, and submits new price + optional crowd when logged in", async () => {
    const user = userEvent.setup();
    const list = await repositories.place.listPlaces({});
    const targetId = list[0].id;
    await repositories.auth.signOut();

    const { unmount } = render(
      <AuthProvider>
        <PlaceDetailClient placeId={targetId} />
      </AuthProvider>
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /\+ Update Harga/i })).toBeInTheDocument()
    );
    await user.click(screen.getByRole("button", { name: /\+ Update Harga/i }));
    expect(pushMock).toHaveBeenCalledWith(expect.stringMatching(/^\/login\?redirect=/));
    unmount();

    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    render(
      <AuthProvider>
        <PlaceDetailClient placeId={targetId} />
      </AuthProvider>
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /\+ Update Harga/i })).toBeInTheDocument()
    );
    await user.click(screen.getByRole("button", { name: /\+ Update Harga/i }));
    await user.clear(screen.getByLabelText(/Harga/i));
    await user.type(screen.getByLabelText(/Harga/i), "13500");
    await user.click(screen.getByRole("button", { name: /Sepi/i }));
    await user.click(screen.getByRole("button", { name: /Simpan Harga/i }));
    await waitFor(() => expect(screen.getByText(/Rp 13\.500/)).toBeInTheDocument());
  });

  test("redirects guests to login on + Tambah Menu, + Lapor Kepadatan, + Tulis Ulasan, and Laporkan", async () => {
    const user = userEvent.setup();
    await repositories.auth.signOut();

    render(
      <AuthProvider>
        <PlaceDetailClient placeId="p01" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Warteg Bahari Jaya Banjarsari/i })).toBeInTheDocument()
    );

    const expectedRedirect = `/login?redirect=${encodeURIComponent("/tempat/p01")}`;

    await user.click(screen.getByRole("button", { name: /\+ Tambah Menu/i }));
    expect(pushMock).toHaveBeenLastCalledWith(expectedRedirect);

    await user.click(screen.getByRole("button", { name: /\+ Lapor Kepadatan/i }));
    expect(pushMock).toHaveBeenLastCalledWith(expectedRedirect);

    await user.click(screen.getByRole("button", { name: /\+ Tulis Ulasan/i }));
    expect(pushMock).toHaveBeenLastCalledWith(expectedRedirect);

    const reportButtons = screen.getAllByRole("button", { name: /^Laporkan/i });
    await user.click(reportButtons[0]);
    expect(pushMock).toHaveBeenLastCalledWith(expectedRedirect);
    expect(pushMock).toHaveBeenCalledTimes(4);
  });

  test("displays scored VfM (>=3 reviews) vs Baru (X/3 ulasan), 7x18 heatmap grid, and zero em-dashes", async () => {
    const { container, unmount } = render(
      <AuthProvider>
        <PlaceDetailClient placeId="p01" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Warteg Bahari Jaya Banjarsari/i })).toBeInTheDocument()
    );

    // p01 has 3 reviews -> scored VfM
    expect(screen.getByText(/VfM/i)).toBeInTheDocument();
    expect(screen.getByText(/\/100/)).toBeInTheDocument();
    expect(screen.getByText(/Jam Paling Sepi/i)).toBeInTheDocument();

    // 7 days x 18 hours (06..23) = 126 heatmap data cells
    expect(screen.getAllByTestId("heatmap-cell")).toHaveLength(126);
    expect(container.textContent).not.toContain("\u2014");
    unmount();

    // p04 has 2 reviews -> honest "Baru (2/3 ulasan)" instead of numeric VfM
    render(
      <AuthProvider>
        <PlaceDetailClient placeId="p04" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Soto Ayam Lamongan Cak Yono/i })).toBeInTheDocument()
    );
    expect(screen.getByText(/Baru \(2\/3 ulasan\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/\/100/)).not.toBeInTheDocument();
  });

  test("CrowdHeatmapGrid renders empty message cleanly when no samples exist", () => {
    const emptyCells = [];
    for (let day = 0; day < 7; day += 1) {
      for (let hour = 6; hour <= 23; hour += 1) {
        emptyCells.push({ dayOfWeek: day, hour, avgLevel: null, sampleCount: 0 });
      }
    }
    render(<CrowdHeatmapGrid cells={emptyCells} quietestHours={[]} />);
    expect(screen.getAllByTestId("heatmap-cell")).toHaveLength(126);
    expect(screen.getByText(/Belum cukup data kepadatan/i)).toBeInTheDocument();
  });

  test("QuickPriceModal validates 2000..150000 inline, supports presets/autocomplete/Escape, handles flagged anomaly and crowd cooldown", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });

    const submitPriceSpy = vi.spyOn(repositories.price, "submitPrice");

    render(
      <AuthProvider>
        <PlaceDetailClient placeId="p01" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /\+ Update Harga/i })).toBeInTheDocument()
    );

    // 1. Open in update mode -> defaults to first active main/package menu and closes on Escape
    const updateTrigger = screen.getByRole("button", { name: /\+ Update Harga/i });
    await user.click(updateTrigger);

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    const menuSelect = within(dialog).getByLabelText(/Pilih Menu/i) as HTMLSelectElement;
    expect(menuSelect.value).toBeTruthy();

    // Test inline validation: < 2000 and > 150000
    const priceInput = within(dialog).getByLabelText(/Harga/i);
    await user.clear(priceInput);
    await user.type(priceInput, "1500");
    await user.click(within(dialog).getByRole("button", { name: /Simpan Harga/i }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/Rp 2\.000 sampai Rp 150\.000/i);
    expect(submitPriceSpy).not.toHaveBeenCalled();

    await user.clear(priceInput);
    await user.type(priceInput, "200000");
    await user.click(within(dialog).getByRole("button", { name: /Simpan Harga/i }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/Rp 2\.000 sampai Rp 150\.000/i);
    expect(submitPriceSpy).not.toHaveBeenCalled();

    // Quick preset chips (+1.000, 10rb, 12rb, 15rb, 20rb)
    await user.click(within(dialog).getByRole("button", { name: /^12rb$/i }));
    expect((priceInput as HTMLInputElement).value).toBe("12000");
    await user.click(within(dialog).getByRole("button", { name: /^\+1\.000$/i }));
    expect((priceInput as HTMLInputElement).value).toBe("13000");

    // Escape closes modal and returns focus to trigger
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(updateTrigger).toHaveFocus();

    // 2. Submit > 50% anomaly price (e.g., 50000 on 9000 menu) -> transparent flagged notice
    await user.click(updateTrigger);
    const flaggedDialog = screen.getByRole("dialog");
    const flaggedPriceInput = within(flaggedDialog).getByLabelText(/Harga/i);
    await user.clear(flaggedPriceInput);
    await user.type(flaggedPriceInput, "50000");
    await user.click(within(flaggedDialog).getByRole("button", { name: /Sepi/i }));
    await user.click(within(flaggedDialog).getByRole("button", { name: /Simpan Harga/i }));

    await waitFor(() =>
      expect(screen.getByText(/ditinjau|anomali|50%/i)).toBeInTheDocument()
    );

    // 3. Open + Tambah Menu -> autocomplete shows matching existing menus, picking one switches to update mode, new menu adds cleanly, crowd cooldown doesn't fail price save
    await user.click(screen.getByRole("button", { name: /\+ Tambah Menu/i }));
    const newMenuDialog = screen.getByRole("dialog");
    const newMenuInput = within(newMenuDialog).getByLabelText(/Nama Menu/i);
    await user.type(newMenuInput, "Ayam");
    const suggestionBtn = within(newMenuDialog).getByRole("button", {
      name: /Nasi Ayam Goreng Sayur Asem/i,
    });
    expect(suggestionBtn).toBeInTheDocument();

    // Selecting an autocomplete suggestion switches to updating that existing menu
    await user.click(suggestionBtn);
    expect(within(newMenuDialog).getByText(/sudah terdaftar/i)).toBeInTheDocument();
    expect((within(newMenuDialog).getByLabelText(/Pilih Menu/i) as HTMLSelectElement).value).toBeTruthy();

    // Switch back to Tambah Menu Baru and submit a brand new menu
    await user.click(within(newMenuDialog).getByRole("button", { name: /Tambah Menu Baru/i }));
    const freshMenuInput = within(newMenuDialog).getByLabelText(/Nama Menu/i);
    await user.clear(freshMenuInput);
    await user.type(freshMenuInput, "Nasi Lele Bakar");
    await user.click(within(newMenuDialog).getByRole("button", { name: /^15rb$/i }));
    await user.click(within(newMenuDialog).getByRole("button", { name: /Ramai/i }));
    await user.click(within(newMenuDialog).getByRole("button", { name: /Simpan Harga/i }));

    await waitFor(() => expect(screen.getByText(/Nasi Lele Bakar/i)).toBeInTheDocument());
    expect(screen.getByText(/Rp 15\.000/)).toBeInTheDocument();
    // Crowd report within 60-minute cooldown should inform user cleanly without losing price save
    expect(screen.getByText(/60 menit/i)).toBeInTheDocument();
  });

  test("PriceHistoryDrawer loads getPriceHistory and closes on Escape", async () => {
    const user = userEvent.setup();
    const historySpy = vi.spyOn(repositories.price, "getPriceHistory");

    render(
      <AuthProvider>
        <PlaceDetailClient placeId="p01" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/Nasi Telur Dadar Orek Tempe/i)).toBeInTheDocument()
    );

    const historyRow = screen
      .getByRole("heading", { name: /Nasi Telur Dadar Orek Tempe/i })
      .closest("li")!;
    await user.click(within(historyRow).getByRole("button", { name: /Riwayat Harga/i }));

    await waitFor(() => expect(historySpy).toHaveBeenCalledTimes(1));
    const drawer = screen.getByRole("dialog", { name: /Riwayat Harga/i });
    expect(within(drawer).getByText(/Rp 9\.000/)).toBeInTheDocument();
    expect(within(drawer).getByText(/Rp 8\.500/)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Riwayat Harga/i })).not.toBeInTheDocument();
  });

  test("ReviewModal validates comment length, submits new review unlocking VfM on p04, and pre-fills on Edit Ulasan", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });

    render(
      <AuthProvider>
        <PlaceDetailClient placeId="p04" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/Baru \(2\/3 ulasan\)/i)).toBeInTheDocument()
    );

    await user.click(screen.getByRole("button", { name: /\+ Tulis Ulasan/i }));
    const dialog = screen.getByRole("dialog", { name: /Tulis Ulasan/i });

    await user.click(within(dialog).getByRole("button", { name: /Porsi 5/i }));
    await user.click(within(dialog).getByRole("button", { name: /Rasa 4/i }));
    await user.click(within(dialog).getByRole("button", { name: /Kebersihan 4/i }));
    await user.click(within(dialog).getByRole("button", { name: /Hemat/i }));

    // Comment > 500 chars triggers inline validation
    const commentBox = within(dialog).getByLabelText(/Komentar/i);
    await user.click(commentBox);
    await user.paste("a".repeat(505));
    await user.click(within(dialog).getByRole("button", { name: /Kirim Ulasan/i }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/maksimal 500 karakter/i);

    await user.clear(commentBox);
    await user.type(commentBox, "Soto hangat porsi mantap buat tanggal tua.");
    await user.click(within(dialog).getByRole("button", { name: /Kirim Ulasan/i }));

    // 3rd review unlocks numeric VfM score and switches CTA to Edit Ulasan
    await waitFor(() => expect(screen.getByText(/\/100/)).toBeInTheDocument());
    expect(screen.getByText(/Soto hangat porsi mantap buat tanggal tua\./i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit Ulasan/i })).toBeInTheDocument();

    // Edit Ulasan pre-fills existing review values
    await user.click(screen.getByRole("button", { name: /Edit Ulasan/i }));
    const editDialog = screen.getByRole("dialog", { name: /Edit Ulasan/i });
    expect(within(editDialog).getByRole("button", { name: /Porsi 5/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect((within(editDialog).getByLabelText(/Komentar/i) as HTMLTextAreaElement).value).toBe(
      "Soto hangat porsi mantap buat tanggal tua."
    );

    await user.clear(within(editDialog).getByLabelText(/Komentar/i));
    await user.type(within(editDialog).getByLabelText(/Komentar/i), "Soto favorit sebelum kuliah pagi.");
    await user.click(within(editDialog).getByRole("button", { name: /Simpan Perubahan Ulasan/i }));

    await waitFor(() =>
      expect(screen.getByText(/Soto favorit sebelum kuliah pagi\./i)).toBeInTheDocument()
    );
  });

  test("handles community Laporkan submission, standalone + Lapor Kepadatan, null place 404 state, and error retry", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });

    const { unmount } = render(
      <AuthProvider>
        <PlaceDetailClient placeId="p01" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Warteg Bahari Jaya Banjarsari/i })).toBeInTheDocument()
    );

    // Standalone crowd report
    await user.click(screen.getByRole("button", { name: /\+ Lapor Kepadatan/i }));
    const crowdRegion = screen.getByRole("region", { name: /Lapor Kepadatan/i });
    await user.click(within(crowdRegion).getByRole("button", { name: /Sedang/i }));
    await waitFor(() => expect(screen.getByText(/Sedang/i)).toBeInTheDocument());

    // Community report modal
    const reportButtons = screen.getAllByRole("button", { name: /^Laporkan/i });
    await user.click(reportButtons[0]);
    const reportDialog = screen.getByRole("dialog", { name: /Laporkan/i });
    await user.type(within(reportDialog).getByLabelText(/Alasan/i), "Jam tutup berubah menjadi 20:00");
    await user.click(within(reportDialog).getByRole("button", { name: /Kirim Laporan/i }));

    await waitFor(() =>
      expect(screen.getByText(/Laporan berhasil dikirim/i)).toBeInTheDocument()
    );
    unmount();

    // Null place -> EmptyState not-found
    const { unmount: unmountNotFound } = render(
      <AuthProvider>
        <PlaceDetailClient placeId="tidak-ada-999" />
      </AuthProvider>
    );
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Tempat makan tidak ditemukan/i })).toBeInTheDocument()
    );
    expect(screen.getByRole("link", { name: /Kembali ke Jelajah/i })).toHaveAttribute("href", "/");
    unmountNotFound();

    // Repository error -> ErrorState + retry
    const detailSpy = vi
      .spyOn(repositories.place, "getPlaceDetail")
      .mockRejectedValueOnce(new Error("Gagal membaca detail warung."));

    render(
      <AuthProvider>
        <PlaceDetailClient placeId="p01" />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/Gagal membaca detail warung/i)
    );
    detailSpy.mockRestore();
    await user.click(screen.getByRole("button", { name: /Coba Lagi/i }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Warteg Bahari Jaya Banjarsari/i })).toBeInTheDocument()
    );
  });

  test("async Next.js route page /tempat/[id] awaits params and renders PlaceDetailClient", async () => {
    const pageElement = await PlaceDetailPage({
      params: Promise.resolve({ id: "p01" }),
    });

    render(<AuthProvider>{pageElement}</AuthProvider>);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Warteg Bahari Jaya Banjarsari/i })).toBeInTheDocument()
    );
  });
});
