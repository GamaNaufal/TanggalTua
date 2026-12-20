import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import AppLoading from "@/app/loading";
import { NavigationProgressBar } from "@/components/ui/NavigationProgressBar";
import { PageSplash } from "@/components/ui/PageSplash";
import { RevealOnScroll } from "@/components/ui/RevealOnScroll";

let currentPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
}));

describe("Smooth motion & realistic loading screens", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    currentPathname = "/";
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("AppLoading renders an accessible status skeleton matching TanggalTua layout", () => {
    render(<AppLoading />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/TanggalTua/i);
    expect(status).toHaveTextContent(/Memuat halaman/i);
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

  test("NavigationProgressBar triggers on route change", () => {
    const { rerender } = render(<NavigationProgressBar />);
    expect(
      screen.queryByTestId("navigation-progress-bar")
    ).not.toBeInTheDocument();

    currentPathname = "/dashboard";
    rerender(<NavigationProgressBar />);
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(screen.getByTestId("navigation-progress-bar")).toBeInTheDocument();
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
