import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { AuthProvider } from "@/components/auth/AuthContext";
import { AppShell } from "@/components/shell/AppShell";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import LoginPage from "@/app/login/page";
import ProfilePage from "@/app/profil/page";
import { repositories, type MyContributions } from "@/lib/repositories";

const pushMock = vi.fn();
let mockSearch = "redirect=//evil.com";
let mockPathname = "/login";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: pushMock }),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

describe("Task 8: AuthContext, AppShell, StateFeedback, /login, and /profil", () => {
  beforeEach(async () => {
    pushMock.mockReset();
    mockSearch = "redirect=//evil.com";
    mockPathname = "/login";
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
    await repositories.resetMockDatabase();
  });

  test("blocks open redirect on login and redirects safely to /", async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await user.type(screen.getByLabelText(/Email/i), "mahasiswa@example.com");
    await user.type(screen.getByLabelText(/Kata Sandi/i), "password123");
    await user.click(screen.getByRole("button", { name: /Masuk/i }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/"));
  });

  test("blocks external protocol redirect and preserves safe internal redirect paths", async () => {
    const user = userEvent.setup();
    mockSearch = "redirect=https://evil.com/phishing";

    const { unmount } = render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await user.click(screen.getByRole("button", { name: /Isi Akun Mahasiswa/i }));
    await user.click(screen.getByRole("button", { name: /Masuk/i }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/"));
    unmount();

    pushMock.mockReset();
    await repositories.auth.signOut();
    mockSearch = "redirect=/usul-tempat?zone=Banjarsari";

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    await user.click(screen.getByRole("button", { name: /Isi Akun Admin/i }));
    await user.click(screen.getByRole("button", { name: /Masuk/i }));

    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith("/usul-tempat?zone=Banjarsari")
    );
  });

  test("validates inline fields and supports Daftar (sign up) flow on /login", async () => {
    const user = userEvent.setup();
    mockSearch = "redirect=/profil";

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    );

    // Inline validation blocks submit on empty form
    await user.click(screen.getByRole("button", { name: /Masuk/i }));
    expect(screen.getByText(/Format email tidak valid/i)).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();

    // Switch to Daftar tab and test short password + successful registration
    await user.click(screen.getByRole("tab", { name: /Daftar/i }));
    await user.type(screen.getByLabelText(/Email/i), "baru.undip@example.com");
    await user.type(screen.getByLabelText(/Kata Sandi/i), "123");
    await user.click(screen.getByRole("button", { name: /Daftar Akun/i }));

    expect(screen.getByText(/minimal 6 karakter/i)).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/Kata Sandi/i));
    await user.type(screen.getByLabelText(/Kata Sandi/i), "rahasia123");
    await user.click(screen.getByRole("button", { name: /Daftar Akun/i }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/profil"));
    const session = await repositories.auth.getSession();
    expect(session?.email).toBe("baru.undip@example.com");
    expect(session?.role).toBe("user");
  });

  test("AppShell renders mobile + desktop nav landmarks, active markers, admin guard, and Escape overlay close", async () => {
    const user = userEvent.setup();
    mockPathname = "/peta";

    render(
      <AuthProvider>
        <AppShell>
          <h1>Konten Peta</h1>
        </AppShell>
      </AuthProvider>
    );

    const mobileNav = screen.getByRole("navigation", { name: /Navigasi utama seluler/i });
    const desktopNav = screen.getByRole("navigation", { name: /Navigasi utama desktop/i });

    expect(within(mobileNav).getByRole("link", { name: /Jelajah/i })).toHaveAttribute("href", "/");
    expect(within(mobileNav).getByRole("link", { name: /Peta/i })).toHaveAttribute("href", "/peta");
    expect(within(mobileNav).getByRole("link", { name: /Dashboard/i })).toHaveAttribute(
      "href",
      "/dashboard"
    );
    expect(within(mobileNav).getByRole("link", { name: /Profil/i })).toHaveAttribute(
      "href",
      "/profil"
    );

    // Active route marked with aria-current="page"
    expect(within(mobileNav).getByRole("link", { name: /Peta/i })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(within(desktopNav).getByRole("link", { name: /Peta/i })).toHaveAttribute(
      "aria-current",
      "page"
    );

    // 44px minimum touch target class on nav links
    expect(within(mobileNav).getByRole("link", { name: /Peta/i }).className).toContain("min-h-11");

    // + Usul Tempat and Masuk links present when signed out; Admin link hidden
    expect(screen.getByRole("link", { name: /\+ Usul Tempat/i })).toHaveAttribute(
      "href",
      "/usul-tempat"
    );
    await waitFor(() =>
      expect(screen.getByRole("link", { name: /^Masuk$/i })).toHaveAttribute("href", "/login")
    );
    expect(screen.queryByRole("link", { name: /^Admin$/i })).not.toBeInTheDocument();

    // External sign-in as regular user updates context immediately via subscribe, still no Admin link
    await act(async () => {
      await repositories.auth.signIn({
        email: "mahasiswa@example.com",
        password: "password123",
      });
    });
    await waitFor(() => expect(screen.getByText("mahasiswa@example.com")).toBeInTheDocument());
    expect(screen.queryByRole("link", { name: /^Admin$/i })).not.toBeInTheDocument();

    // External sign-in as admin reveals Admin nav link immediately
    await act(async () => {
      await repositories.auth.signIn({
        email: "admin@tanggaltua.id",
        password: "password123",
      });
    });
    await waitFor(() =>
      expect(screen.getByRole("link", { name: /^Admin$/i })).toHaveAttribute("href", "/admin")
    );

    // Simulation switcher overlay opens and closes with Escape
    const switcherButton = screen.getByRole("button", { name: /Simulasi Fase 1/i });
    await user.click(switcherButton);
    expect(screen.getByRole("button", { name: /Keluar Akun/i })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: /Keluar Akun/i })).not.toBeInTheDocument();

    // Mobile Menu drawer also opens and closes with Escape
    const mobileMenuButton = screen.getByRole("button", { name: /Menu navigasi tambahan/i });
    await user.click(mobileMenuButton);
    expect(screen.getByRole("dialog", { name: /Menu tambahan seluler/i })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Menu tambahan seluler/i })).not.toBeInTheDocument();
  });

  test("/profil shows guest login prompt + mock switcher when logged out, and personal contributions + reset when logged in", async () => {
    const user = userEvent.setup();
    mockPathname = "/profil";

    render(
      <AuthProvider>
        <ProfilePage />
      </AuthProvider>
    );

    // Logged out state
    await waitFor(() =>
      expect(screen.getByRole("link", { name: /Masuk atau Daftar/i })).toHaveAttribute(
        "href",
        "/login?redirect=/profil"
      )
    );
    expect(screen.getByText(/Simulasi Akun \(Fase 1 Mock\)/i)).toBeInTheDocument();

    // Quick login via Simulasi Akun switcher (Mahasiswa)
    await user.click(screen.getByRole("button", { name: /Pakai Akun Mahasiswa/i }));
    await waitFor(() =>
      expect(screen.getAllByText("mahasiswa@example.com").length).toBeGreaterThanOrEqual(1)
    );
    expect(screen.getByText(/Mahasiswa Kontributor/i)).toBeInTheDocument();

    // Empty contributions state explains why and offers next action
    await waitFor(() =>
      expect(screen.getByText(/Belum ada laporan harga/i)).toBeInTheDocument()
    );
    expect(screen.getByRole("link", { name: /Cari Tempat Makan/i })).toHaveAttribute("href", "/");

    // Create personal contributions across prices, reviews, and suggestedPlaces
    await repositories.price.submitPrice({
      placeId: "p01",
      menuName: "Nasi Telur Uji Profil",
      menuCategory: "main",
      price: 11000,
    });
    await repositories.review.upsertReview({
      placeId: "p01",
      portionRating: 5,
      tasteRating: 4,
      cleanlinessRating: 4,
      comment: "Enak dan porsinya pas buat akhir bulan.",
      tags: ["hemat"],
    });
    await repositories.place.suggestPlace({
      name: "Warung Usulan Profil",
      category: "Warteg",
      zone: "Banjarsari",
      address: "Jl. Banjarsari No. 101",
      lat: -7.056,
      lng: 110.439,
      openingHours: "07:00 - 21:00",
      initialMenuName: "Nasi Sayur Profil",
      initialMenuCategory: "main",
      initialPrice: 9000,
    });

    // Switch to Admin and back or trigger reload via button/switcher
    await user.click(screen.getByRole("button", { name: /Pakai Akun Admin/i }));
    await waitFor(() => expect(screen.getByText(/Admin Moderator/i)).toBeInTheDocument());
    expect(screen.getByRole("link", { name: /Buka Panel Admin/i })).toHaveAttribute(
      "href",
      "/admin"
    );

    // Switch back to Mahasiswa to inspect personal contributions across all 3 tabs
    await user.click(screen.getByRole("button", { name: /Pakai Akun Mahasiswa/i }));
    await waitFor(() => expect(screen.getByText(/Nasi Telur Uji Profil/i)).toBeInTheDocument());
    expect(screen.getByText(/Rp 11\.000/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Ulasan Saya/i }));
    expect(screen.getByText(/Enak dan porsinya pas buat akhir bulan/i)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Usulan Tempat/i }));
    expect(screen.getByText(/Warung Usulan Profil/i)).toBeInTheDocument();
    expect(screen.getByText(/Menunggu Verifikasi/i)).toBeInTheDocument();

    // Reset Data Simulasi clears contributions & signs out
    await user.click(screen.getByRole("button", { name: /Reset Data Simulasi/i }));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: /Masuk atau Daftar/i })).toBeInTheDocument()
    );
    expect(await repositories.auth.getSession()).toBeNull();
  });

  test("clears stale contribution counts immediately and avoids redundant getMyContributions reloads on account switch", async () => {
    const user = userEvent.setup();
    mockPathname = "/profil";

    await repositories.auth.signIn({
      email: "mahasiswa@example.com",
      password: "password123",
    });
    await repositories.price.submitPrice({
      placeId: "p01",
      menuName: "Nasi Pecel Regresi",
      menuCategory: "main",
      price: 10000,
    });

    const contribSpy = vi.spyOn(repositories.auth, "getMyContributions");

    try {
      render(
        <AuthProvider>
          <ProfilePage />
        </AuthProvider>
      );

      await waitFor(() =>
        expect(screen.getByText(/Nasi Pecel Regresi/i)).toBeInTheDocument()
      );
      expect(screen.getByRole("tab", { name: /Riwayat Harga \(1\)/i })).toBeInTheDocument();
      expect(contribSpy).toHaveBeenCalledTimes(1);

      let resolveAdminContrib!: (value: MyContributions) => void;
      contribSpy.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveAdminContrib = resolve;
          })
      );

      contribSpy.mockClear();
      await user.click(screen.getByRole("button", { name: /Pakai Akun Admin/i }));

      await waitFor(() =>
        expect(screen.getByText(/Memuat riwayat kontribusi Anda/i)).toBeInTheDocument()
      );
      expect(screen.queryByRole("tab", { name: /Riwayat Harga \(1\)/i })).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /Riwayat Harga \(\.\.\.\)/i })).toBeInTheDocument();
      expect(screen.getAllByText("...")).toHaveLength(3);

      await act(async () => {
        resolveAdminContrib({ prices: [], reviews: [], suggestedPlaces: [] });
      });

      await waitFor(() =>
        expect(screen.getByRole("tab", { name: /Riwayat Harga \(0\)/i })).toBeInTheDocument()
      );
      expect(contribSpy).toHaveBeenCalledTimes(1);

      // External signOut clears user session cleanly without retaining old contribution views
      await act(async () => {
        await repositories.auth.signOut();
      });
      await waitFor(() =>
        expect(screen.getByRole("link", { name: /Masuk atau Daftar/i })).toBeInTheDocument()
      );
    } finally {
      contribSpy.mockRestore();
    }
  });

  test("StateFeedback renders LoadingState, EmptyState, and ErrorState cleanly without em-dashes", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { container } = render(
      <div>
        <LoadingState message="Memuat daftar warung di sekitar Tembalang..." />
        <EmptyState
          title="Belum ada hasil"
          description="Belum ada tempat makan yang sesuai dengan filter ini."
          actionLabel="Reset Filter"
          onAction={onRetry}
        />
        <ErrorState
          message="Gagal memuat data dari penyimpanan lokal. Coba muat ulang."
          onRetry={onRetry}
        />
      </div>
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      /Memuat daftar warung di sekitar Tembalang/i
    );
    expect(screen.getByText(/Belum ada tempat makan yang sesuai/i)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Gagal memuat data dari penyimpanan lokal/i
    );

    await user.click(screen.getByRole("button", { name: /Coba Lagi/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    expect(container.textContent).not.toContain("\u2014");
  });
});
