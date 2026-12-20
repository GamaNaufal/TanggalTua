import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import AppLoading from "@/app/loading";
import { AppShell, PersistentAppChrome } from "@/components/shell/AppShell";
import { PageSplash } from "@/components/ui/PageSplash";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";

let currentPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
}));

describe("Smooth motion, sliding dark nav pill, & loading screens", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    currentPathname = "/";
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("AppLoading renders a calm subtle loading pill without flashing a dark hero block", () => {
    render(<AppLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/Memuat halaman/i);
    expect(status.tagName).toBe("MAIN");
    expect(status.className).toContain("flex-1");
  });

  test("PersistentAppChrome keeps a single header mounted while AppShell swaps only page content", () => {
    const { rerender } = render(
      <PersistentAppChrome>
        <AppShell>
          <p>Halaman Jelajah</p>
        </AppShell>
      </PersistentAppChrome>
    );

    const headersBefore = screen.getAllByRole("banner");
    expect(headersBefore).toHaveLength(1);
    const headerNode = headersBefore[0];
    expect(screen.getByText("Halaman Jelajah")).toBeInTheDocument();

    rerender(
      <PersistentAppChrome>
        <AppLoading />
      </PersistentAppChrome>
    );
    expect(screen.getByRole("banner")).toBe(headerNode);
    expect(screen.getByText(/Memuat halaman/i)).toBeInTheDocument();

    rerender(
      <PersistentAppChrome>
        <AppShell>
          <p>Halaman Peta</p>
        </AppShell>
      </PersistentAppChrome>
    );
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getByRole("banner")).toBe(headerNode);
    expect(screen.getByText("Halaman Peta")).toBeInTheDocument();
  });

  test("PageSplash shows once per session, stays non-blocking, and exits smoothly", () => {
    const { unmount } = render(<PageSplash />);

    act(() => {
      vi.advanceTimersByTime(10);
    });
    const splash = screen.getByTestId("page-splash");
    expect(splash).toHaveAttribute("aria-hidden", "true");
    expect(splash.className).toContain("pointer-events-none");
    expect(window.sessionStorage.getItem("tanggaltua_splash_seen")).toBe("1");

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(screen.queryByTestId("page-splash")).not.toBeInTheDocument();
    unmount();

    // Second mount in the same session skips the splash completely
    render(<PageSplash />);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByTestId("page-splash")).not.toBeInTheDocument();
  });

  test("AppShell desktop nav shifts visual active state smoothly when clicking another tab", async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    render(
      <AppShell>
        <p>Isi Halaman</p>
      </AppShell>
    );

    const desktopNav = screen.getByRole("navigation", {
      name: /Navigasi utama desktop/i,
    });
    const jelajahLink = desktopNav.querySelector('a[href="/"]');
    const petaLink = desktopNav.querySelector('a[href="/peta"]');
    expect(jelajahLink).toHaveAttribute("aria-current", "page");
    expect(petaLink).not.toHaveAttribute("aria-current");

    // Prevent jsdom navigation warning on anchor click
    petaLink?.addEventListener("click", (e) => e.preventDefault());
    await user.click(petaLink!);

    // Pending visual state shifts immediately while keeping aria-current accurate to the route
    expect(petaLink?.className).toContain("bg-forest-depths");
    expect(jelajahLink).toHaveAttribute("aria-current", "page");
  });

  test("RevealOnScroll fails open visibly when IntersectionObserver is unavailable", () => {
    render(
      <RevealOnScroll>
        <p>Seksi Analitik</p>
      </RevealOnScroll>
    );
    const content = screen.getByText("Seksi Analitik");
    expect(content.parentElement).toHaveAttribute("data-visible", "true");
  });
});
