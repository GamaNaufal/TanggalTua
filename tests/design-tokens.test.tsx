import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/font/google", () => ({
  Plus_Jakarta_Sans: () => ({ variable: "--font-plus-jakarta-sans" }),
  Instrument_Serif: () => ({ variable: "--font-instrument-serif" }),
  JetBrains_Mono: () => ({ variable: "--font-jetbrains-mono" }),
}));

import RootLayout, { metadata } from "@/app/layout";

describe("Task 2: Design System & CSS Theme Tokens", () => {
  test("design.md documents verified green palette, dials, typography, and zero em-dashes", () => {
    const designMd = fs.readFileSync(path.resolve("design.md"), "utf8");

    expect(designMd).toContain("ENERGY 2");
    expect(designMd).toContain("RHYTHM 2");
    expect(designMd).toContain("MOTION 2");
    expect(designMd).toContain("#122314");
    expect(designMd).toContain("#273f2b");
    expect(designMd).toContain("#68ef3f");
    expect(designMd).toContain("#26a200");
    expect(designMd).toContain("#1e7e00");
    expect(designMd).toContain("#e7f9dd");
    expect(designMd).toContain("#f2f5eb");
    expect(designMd).toContain("#d9deca");
    expect(designMd).toContain("#7e8371");
    expect(designMd).toContain("#525849");
    expect(designMd).toContain("#c25e00");
    expect(designMd).toContain("#1b7600");
    expect(designMd).toContain("#9a5b00");
    expect(designMd).toContain("#b42318");
    expect(designMd).toContain("Plus Jakarta Sans");
    expect(designMd).toContain("Instrument Serif");
    expect(designMd).toContain("JetBrains Mono");
    expect(designMd).toContain("44px");
    expect(designMd).toMatch(/gradien dekoratif/i);
    expect(designMd).toMatch(/biru-ungu/i);
    expect(designMd).not.toContain("\u2014");
  });

  test("globals.css defines all theme tokens, pointer/focus rules, reduced-motion, and Leaflet overrides", () => {
    const globalsCss = fs.readFileSync(path.resolve("src/app/globals.css"), "utf8");

    const requiredTokens = [
      "--color-brand",
      "--color-brand-ink",
      "--color-surface",
      "--color-surface-muted",
      "--color-ink",
      "--color-ink-muted",
      "--color-status-sepi",
      "--color-status-sedang",
      "--color-status-ramai",
      "--color-accent-warm",
    ];

    for (const token of requiredTokens) {
      expect(globalsCss).toContain(token);
    }

    expect(globalsCss).toContain("--color-forest-depths: #122314");
    expect(globalsCss).toContain("--color-electric-sprout: #68ef3f");
    expect(globalsCss).toContain("--color-deep-verdant: #26a200");
    expect(globalsCss).toContain("--color-bone-white: #f2f5eb");
    expect(globalsCss).toContain("#1e7e00");

    const pointerRuleMatch = globalsCss.match(
      /:where\(([\s\S]*?)\)\s*\{\s*cursor:\s*pointer;\s*\}/
    );
    expect(pointerRuleMatch).not.toBeNull();
    expect(globalsCss.match(/cursor:\s*pointer/g)).toHaveLength(1);

    const pointerSelector = pointerRuleMatch![1];
    expect(pointerSelector).toContain('a[href]:not([aria-disabled="true"])');
    expect(pointerSelector).toContain('button:not(:disabled):not([aria-disabled="true"])');
    expect(pointerSelector).toContain(
      'label:has(> input[type="checkbox"]:not(:disabled), > input[type="radio"]:not(:disabled))'
    );
    expect(pointerSelector).toContain('input[type="checkbox"]:not(:disabled)');
    expect(pointerSelector).not.toMatch(/^\s*a\[href\]\s*,/m);

    const disabledRuleMatch = globalsCss.match(
      /:disabled,\s*\[aria-disabled="true"\][\s\S]*?\{\s*cursor:\s*not-allowed;\s*\}/
    );
    expect(disabledRuleMatch).not.toBeNull();
    expect(disabledRuleMatch![0]).toContain(
      'label:has(> input[type="checkbox"]:disabled, > input[type="radio"]:disabled)'
    );

    expect(globalsCss).toContain("focus-visible");
    expect(globalsCss).toContain("prefers-reduced-motion: reduce");
    expect(globalsCss).toContain(".leaflet-container");
    expect(globalsCss).not.toContain("prefers-color-scheme: dark");
  });

  test("layout.tsx sets lang='id', Indonesian metadata title, and Plus Jakarta Sans + JetBrains Mono variables", () => {
    expect(metadata.title).toBe("TanggalTua | Cari Makan Murah & Sepi di Undip Tembalang");

    const layoutSource = fs.readFileSync(path.resolve("src/app/layout.tsx"), "utf8");
    expect(layoutSource).toContain("Plus_Jakarta_Sans");
    expect(layoutSource).toContain("Instrument_Serif");
    expect(layoutSource).toContain("JetBrains_Mono");

    const html = renderToStaticMarkup(
      <RootLayout>
        <main>Konten</main>
      </RootLayout>
    );

    expect(html).toContain('lang="id"');
    expect(html).toContain("--font-plus-jakarta-sans");
    expect(html).toContain("--font-instrument-serif");
    expect(html).toContain("--font-jetbrains-mono");
    expect(html).toContain("Konten");
  });
});
