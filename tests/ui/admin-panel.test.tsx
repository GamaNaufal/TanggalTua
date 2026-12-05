import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import AdminPage from "@/app/admin/page";
import { AuthProvider } from "@/components/auth/AuthContext";
import { repositories } from "@/lib/repositories";

const pushMock = vi.fn();
let mockPathname = "/admin";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: pushMock }),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(""),
}));

describe("Task 12: Admin Moderation Panel (/admin)", () => {
  beforeEach(async () => {
    pushMock.mockReset();
    mockPathname = "/admin";
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
    await repositories.resetMockDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("prompts unauthenticated guests to sign in as admin without calling admin endpoints", async () => {
    const queueSpy = vi.spyOn(repositories.admin, "getModerationQueue");
    const metricsSpy = vi.spyOn(repositories.admin, "getTrialMetrics");

    await repositories.auth.signOut();

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(
        screen.getByText(/Masuk sebagai Admin untuk membuka panel moderasi/i)
      ).toBeInTheDocument()
    );
    expect(
      screen.getByRole("link", { name: /Masuk sebagai Admin/i })
    ).toHaveAttribute("href", "/login?redirect=/admin");
    expect(queueSpy).not.toHaveBeenCalled();
    expect(metricsSpy).not.toHaveBeenCalled();
  });

  test("blocks non-admin users without calling admin repositories and displays 4 tabs for admin", async () => {
    const user = userEvent.setup();
    const queueSpy = vi.spyOn(repositories.admin, "getModerationQueue");
    const metricsSpy = vi.spyOn(repositories.admin, "getTrialMetrics");

    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });

    const { unmount } = render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/Akses khusus admin/i)).toBeInTheDocument()
    );
    expect(screen.getByRole("link", { name: /Kembali ke Jelajah/i })).toHaveAttribute(
      "href",
      "/"
    );
    expect(queueSpy).not.toHaveBeenCalled();
    expect(metricsSpy).not.toHaveBeenCalled();
    unmount();

    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    const { container } = render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /Metrik Uji Coba/i })).toBeInTheDocument()
    );
    const tabTempat = screen.getByRole("tab", { name: /Tempat Makan/i });
    const tabFlag = screen.getByRole("tab", { name: /Flag Harga & Laporan/i });
    const tabCommunity = screen.getByRole("tab", { name: /Ulasan, Menu & Akun/i });
    const tabMetrics = screen.getByRole("tab", { name: /Metrik Uji Coba/i });

    expect(tabTempat).toHaveAttribute("aria-selected", "true");
    expect(tabTempat.className).toContain("min-h-11");
    expect(tabFlag.className).toContain("min-h-11");
    expect(tabCommunity.className).toContain("min-h-11");
    expect(tabMetrics.className).toContain("min-h-11");

    // Keyboard arrow navigation across tabs
    tabTempat.focus();
    await user.keyboard("{ArrowRight}");
    expect(tabFlag).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowRight}");
    expect(tabCommunity).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowRight}");
    expect(tabMetrics).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowLeft}");
    expect(tabCommunity).toHaveAttribute("aria-selected", "true");

    expect(container.textContent).not.toContain("\u2014");
  });

  test("rejects coordinate inputs when Lintang or Bujur is empty", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByDisplayValue("Warung Tenda Mbok Yem")).toBeInTheDocument()
    );

    const pendingSection = screen.getByRole("region", {
      name: /Usulan Tempat Menunggu Verifikasi/i,
    });
    const latInput = within(pendingSection).getByLabelText(/Lintang \(Lat\)/i);
    await user.clear(latInput);

    await user.click(
      within(pendingSection).getByRole("button", { name: /Setujui & Tayangkan/i })
    );

    await waitFor(() =>
      expect(
        within(pendingSection).getByRole("alert")
      ).toHaveTextContent(/Koordinat lintang dan bujur harus berupa angka geografis yang valid/i)
    );
  });

  test("ActivePlaceCard stays open and preserves input when updateActivePlace rejects", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    const updateSpy = vi
      .spyOn(repositories.admin, "updateActivePlace")
      .mockRejectedValueOnce(new Error("Gagal memperbarui tempat aktif karena kesalahan jaringan."));

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    const activeSection = await screen.findByRole("region", {
      name: /Daftar Tempat Makan Aktif/i,
    });
    const searchInput = within(activeSection).getByLabelText(
      /Cari tempat makan aktif/i
    );
    await user.type(searchInput, "Warteg Bahari Jaya Banjarsari");

    const targetActiveCard = (await within(activeSection).findByText("Warteg Bahari Jaya Banjarsari")).closest("li");
    expect(targetActiveCard).not.toBeNull();

    await user.click(within(targetActiveCard!).getByRole("button", { name: /^Sunting$/i }));
    
    const hoursInput = within(targetActiveCard!).getByLabelText(/Jam Buka/i);
    await user.clear(hoursInput);
    await user.type(hoursInput, "10:00 - 22:00");

    await user.click(
      within(targetActiveCard!).getByRole("button", { name: /Simpan Perubahan/i })
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/Gagal memperbarui tempat aktif/i)
    );

    // Verify editor is still open and input is preserved
    expect(within(targetActiveCard!).getByDisplayValue("10:00 - 22:00")).toBeInTheDocument();
    expect(within(targetActiveCard!).getByRole("button", { name: /Simpan Perubahan/i })).toBeInTheDocument();

    updateSpy.mockRestore();
  });

  test("approves pending place p33 with inline edits and edits/closes an active place", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByDisplayValue("Warung Tenda Mbok Yem")).toBeInTheDocument()
    );

    const pendingSection = screen.getByRole("region", {
      name: /Usulan Tempat Menunggu Verifikasi/i,
    });
    const addressInput = within(pendingSection).getByLabelText(/Alamat/i);
    await user.clear(addressInput);
    await user.type(addressInput, "Jl. Banjarsari Timur No. 27A, Tembalang");

    const zoneSelect = within(pendingSection).getByLabelText(/Kawasan/i);
    await user.selectOptions(zoneSelect, "Gondang");

    await user.click(
      within(pendingSection).getByRole("button", { name: /Setujui & Tayangkan/i })
    );

    await waitFor(() =>
      expect(
        within(pendingSection).getByText(/Tidak ada usulan tempat yang menunggu/i)
      ).toBeInTheDocument()
    );

    const approvedDetail = await repositories.place.getPlaceDetail("p33");
    expect(approvedDetail).not.toBeNull();
    expect(approvedDetail?.zone).toBe("Gondang");
    expect(approvedDetail?.address).toBe("Jl. Banjarsari Timur No. 27A, Tembalang");

    // Search active places, test empty search reset, inline edit openingHours, then close
    const activeSection = screen.getByRole("region", {
      name: /Daftar Tempat Makan Aktif/i,
    });
    const searchInput = within(activeSection).getByLabelText(
      /Cari tempat makan aktif/i
    );
    await user.type(searchInput, "Tempat Tidak Ada XYZ");
    await waitFor(() =>
      expect(
        within(activeSection).getByText(/Tempat makan tidak ditemukan/i)
      ).toBeInTheDocument()
    );
    await user.click(
      within(activeSection).getByRole("button", { name: /Reset Pencarian/i })
    );

    await user.clear(searchInput);
    await user.type(searchInput, "Warung Tenda Mbok Yem");

    await waitFor(() =>
      expect(within(activeSection).getByText("Warung Tenda Mbok Yem")).toBeInTheDocument()
    );
    await user.click(within(activeSection).getByRole("button", { name: /^Sunting$/i }));
    const hoursInput = within(activeSection).getByLabelText(/Jam Buka/i);
    await user.clear(hoursInput);
    await user.type(hoursInput, "18:00 - 23:30");
    await user.click(
      within(activeSection).getByRole("button", { name: /Simpan Perubahan/i })
    );
    await waitFor(async () => {
      const updated = await repositories.place.getPlaceDetail("p33");
      expect(updated?.openingHours).toBe("18:00 - 23:30");
    });

    await user.click(
      within(activeSection).getByRole("button", { name: /Tutup Permanen/i })
    );

    await waitFor(async () => {
      expect(await repositories.place.getPlaceDetail("p33")).toBeNull();
    });
  }, 15_000);

  test("rejects a newly suggested pending place cleanly", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    const suggested = await repositories.place.suggestPlace({
      name: "Warung Uji Tolak",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 99",
      lat: -7.0561,
      lng: 110.4392,
      openingHours: "08:00 - 20:00",
      initialMenuName: "Nasi Tempe",
      initialMenuCategory: "main",
      initialPrice: 8000,
    });

    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    const pendingSection = await screen.findByRole("region", {
      name: /Usulan Tempat Menunggu Verifikasi/i,
    });
    const targetCard = within(pendingSection)
      .getByDisplayValue("Warung Uji Tolak")
      .closest("li");
    expect(targetCard).not.toBeNull();

    await user.click(within(targetCard!).getByRole("button", { name: /^Tolak$/i }));

    await waitFor(() =>
      expect(
        within(pendingSection).queryByDisplayValue("Warung Uji Tolak")
      ).not.toBeInTheDocument()
    );
    expect(await repositories.place.getPlaceDetail(suggested.place.id)).toBeNull();
  });

  test("resolves flagged prices and open community reports in Flag Harga & Laporan tab", async () => {
    const user = userEvent.setup();

    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    const review = await repositories.review.upsertReview({
      placeId: "p01",
      portionRating: 4,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Ulasan untuk uji laporan komunitas.",
      tags: ["murah"],
    });
    await repositories.review.reportContent({
      targetType: "review",
      targetId: review.id,
      reason: "Terindikasi spam uji moderasi.",
    });

    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /Flag Harga & Laporan/i })).toBeInTheDocument()
    );
    await user.click(screen.getByRole("tab", { name: /Flag Harga & Laporan/i }));

    // Seed flagged price on p03 (Rp 45.000) + contributor email visible to admin
    const flaggedSection = await screen.findByRole("region", {
      name: /Antrean Flag Harga Anomali/i,
    });
    expect(within(flaggedSection).getByText(/Rp 45\.000/)).toBeInTheDocument();
    expect(within(flaggedSection).getByText(/kontributor4@seed\.tanggaltua\.id/i)).toBeInTheDocument();

    await user.click(
      within(flaggedSection).getByRole("button", { name: /Tolak & Sembunyikan/i })
    );

    await waitFor(() =>
      expect(
        within(flaggedSection).getByText(/Tidak ada flag harga yang tertunda/i)
      ).toBeInTheDocument()
    );

    // Open community reports include review report and p33 place report
    const reportsSection = screen.getByRole("region", {
      name: /Laporan Komunitas Terbuka/i,
    });
    expect(
      within(reportsSection).getByText(/Terindikasi spam uji moderasi/i)
    ).toBeInTheDocument();
    expect(
      within(reportsSection).getByText(/mahasiswa@example\.com/i)
    ).toBeInTheDocument();

    const reviewReportCard = within(reportsSection)
      .getByText(/Terindikasi spam uji moderasi/i)
      .closest("li");
    expect(reviewReportCard).not.toBeNull();
    await user.click(
      within(reviewReportCard!).getByRole("button", { name: /Sembunyikan Ulasan/i })
    );

    await waitFor(() =>
      expect(
        within(reportsSection).queryByText(/Terindikasi spam uji moderasi/i)
      ).not.toBeInTheDocument()
    );

    const p01After = await repositories.place.getPlaceDetail("p01");
    expect(p01After?.reviews.some((r) => r.id === review.id)).toBe(false);
  });

  test("merges duplicate menu items on the same placeId and bans user with contribution cascade", async () => {
    const user = userEvent.setup();

    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    await repositories.price.submitPrice({
      placeId: "p01",
      menuName: "Nasi Telor Duplikat",
      menuCategory: "main",
      price: 10000,
    });
    await repositories.review.upsertReview({
      placeId: "p01",
      portionRating: 5,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Komentar mahasiswa untuk uji ban cascade.",
      tags: ["hemat"],
    });

    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    const p01Before = await repositories.place.getPlaceDetail("p01");
    const targetMenu = p01Before!.menus[0];
    const duplicateMenu = p01Before!.menus.find((m) => m.name === "Nasi Telor Duplikat")!;
    expect(duplicateMenu).toBeDefined();

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /Ulasan, Menu & Akun/i })).toBeInTheDocument()
    );
    await user.click(screen.getByRole("tab", { name: /Ulasan, Menu & Akun/i }));

    // Merge duplicate menu item on p01
    const menuSection = await screen.findByRole("region", {
      name: /Gabung Menu Duplikat & Kelola Menu/i,
    });
    const placeSelect = within(menuSection).getByLabelText(/Pilih Tempat Makan/i);
    await user.selectOptions(placeSelect, "p01");

    const sourceSelect = within(menuSection).getByLabelText(/Menu Sumber/i);
    const targetSelect = within(menuSection).getByLabelText(/Menu Tujuan/i);

    await user.selectOptions(sourceSelect, duplicateMenu.id);
    await user.selectOptions(targetSelect, targetMenu.id);
    await user.click(
      within(menuSection).getByRole("button", { name: /Gabungkan Menu/i })
    );

    await waitFor(async () => {
      const p01AfterMerge = await repositories.place.getPlaceDetail("p01");
      expect(
        p01AfterMerge?.menus.some((m) => m.id === duplicateMenu.id)
      ).toBe(false);
    });

    // Hide an active menu item cleanly via Sembunyikan
    const menuSearchInput = within(menuSection).getByLabelText(/Cari menu aktif/i);
    await user.type(menuSearchInput, "Tempe Goreng Tepung");
    const tempeRow = await within(menuSection)
      .findByText("Tempe Goreng Tepung")
      .then((el) => el.closest("li"));
    expect(tempeRow).not.toBeNull();
    await user.click(
      within(tempeRow!).getByRole("button", { name: /^Sembunyikan$/i })
    );
    await waitFor(async () => {
      const p01AfterHide = await repositories.place.getPlaceDetail("p01");
      expect(
        p01AfterHide?.menus.some((m) => m.name === "Tempe Goreng Tepung")
      ).toBe(false);
    });

    // Ban mahasiswa@example.com with default-checked "Sembunyikan semua kontribusi aktif"
    const userSection = screen.getByRole("region", {
      name: /Moderasi Akun Pengguna/i,
    });
    const hideContentCheckbox = within(userSection).getByLabelText(
      /Sembunyikan semua kontribusi aktif/i
    );
    expect(hideContentCheckbox).toBeChecked();

    // Guard against self-ban on admin@tanggaltua.id
    const adminRow = within(userSection)
      .getByText("admin@tanggaltua.id")
      .closest("li");
    expect(adminRow).not.toBeNull();
    expect(within(adminRow!).getByText(/Akun Anda/i)).toBeInTheDocument();
    expect(
      within(adminRow!).queryByRole("button", { name: /^Ban Akun$/i })
    ).not.toBeInTheDocument();

    const studentRow = within(userSection)
      .getByText("mahasiswa@example.com")
      .closest("li");
    expect(studentRow).not.toBeNull();
    await user.click(
      within(studentRow!).getByRole("button", { name: /Ban Akun/i })
    );

    await waitFor(() =>
      expect(within(studentRow!).getByText(/Ditangguhkan/i)).toBeInTheDocument()
    );
    expect(
      within(studentRow!).getByRole("button", { name: /Cabut Ban/i })
    ).toBeInTheDocument();

    const p01AfterBan = await repositories.place.getPlaceDetail("p01");
    expect(
      p01AfterBan?.reviews.some(
        (r) => r.comment === "Komentar mahasiswa untuk uji ban cascade."
      )
    ).toBe(false);

    const metricsAfterBan = await repositories.admin.getTrialMetrics();
    expect(metricsAfterBan.nonSeedPriceEntries).toBe(0);
    expect(metricsAfterBan.nonSeedReviews).toBe(0);

    // Unban restores active account state
    await user.click(
      within(studentRow!).getByRole("button", { name: /Cabut Ban/i })
    );
    await waitFor(() =>
      expect(
        within(studentRow!).getByRole("button", { name: /Ban Akun/i })
      ).toBeInTheDocument()
    );
  }, 15_000);

  test("displays trial KPIs against 30/300/100/30 targets and recovers from repository errors", async () => {
    const user = userEvent.setup();
    await repositories.auth.signIn({
      email: "admin@tanggaltua.id",
      password: "password123",
    });

    const metricsSpy = vi
      .spyOn(repositories.admin, "getTrialMetrics")
      .mockRejectedValueOnce(new Error("Gagal memuat metrik uji coba simulasi."));

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /Metrik Uji Coba/i })).toBeInTheDocument()
    );
    await user.click(screen.getByRole("tab", { name: /Metrik Uji Coba/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Gagal memuat metrik uji coba simulasi/i
      )
    );

    metricsSpy.mockRestore();
    await user.click(screen.getByRole("button", { name: /Coba Lagi/i }));

    await waitFor(() =>
      expect(screen.getByText(/^32\s*\/\s*30$/)).toBeInTheDocument()
    );
    expect(screen.getByText(/^0\s*\/\s*300$/)).toBeInTheDocument();
    expect(screen.getByText(/^0\s*\/\s*100$/)).toBeInTheDocument();
    expect(screen.getByText(/^0\s*\/\s*30$/)).toBeInTheDocument();
    expect(screen.getAllByText(/non-seed/i).length).toBeGreaterThanOrEqual(3);
  });
});
