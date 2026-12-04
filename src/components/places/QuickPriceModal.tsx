"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { formatRupiah } from "@/components/places/placePresentation";
import {
  AlertIcon,
  CloseIcon,
  CrowdIcon,
  PriceTagIcon,
} from "@/components/ui/Icons";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  MENU_CATEGORIES,
  MENU_CATEGORY_LABELS,
  PRICE_BOUNDS,
} from "@/lib/domain/constants";
import type {
  CrowdLevel,
  MenuCategory,
  PublicMenuItem,
} from "@/lib/domain/types";
import { repositories, type SubmitPriceResult } from "@/lib/repositories";

export type QuickPriceModalMode = "update" | "new-menu";

export interface QuickPriceSubmitOutcome {
  result: SubmitPriceResult;
  crowdUpdated: boolean;
  crowdWarning: string | null;
}

export interface QuickPriceModalProps {
  open: boolean;
  placeId: string;
  placeName: string;
  menus: PublicMenuItem[];
  initialMode: QuickPriceModalMode;
  initialMenuId?: string | null;
  onClose: () => void;
  onSuccess: (outcome: QuickPriceSubmitOutcome) => Promise<void> | void;
}

const PRICE_PRESETS: readonly { label: string; value: number }[] = [
  { label: "10rb", value: 10000 },
  { label: "12rb", value: 12000 },
  { label: "15rb", value: 15000 },
  { label: "20rb", value: 20000 },
] as const;

const CROWD_OPTIONS: readonly { level: CrowdLevel; label: string }[] = [
  { level: 1, label: "Sepi" },
  { level: 2, label: "Sedang" },
  { level: 3, label: "Ramai" },
] as const;

function pickDefaultMenu(
  menus: PublicMenuItem[],
  initialMenuId?: string | null
): PublicMenuItem | null {
  if (menus.length === 0) {
    return null;
  }
  if (initialMenuId) {
    const exact = menus.find((menu) => menu.id === initialMenuId);
    if (exact) {
      return exact;
    }
  }
  const mainOrPackage = menus.find(
    (menu) => menu.category === "main" || menu.category === "package"
  );
  return mainOrPackage ?? menus[0];
}

function parseIntegerPrice(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return Number.NaN;
  }
  return Number(trimmed);
}

interface QuickPriceDialogContentProps {
  placeId: string;
  placeName: string;
  menus: PublicMenuItem[];
  initialMode: QuickPriceModalMode;
  initialMenuId?: string | null;
  onClose: () => void;
  onSuccess: (outcome: QuickPriceSubmitOutcome) => Promise<void> | void;
}

function QuickPriceDialogContent({
  placeId,
  placeName,
  menus,
  initialMode,
  initialMenuId,
  onClose,
  onSuccess,
}: QuickPriceDialogContentProps) {
  const defaultMenu = pickDefaultMenu(menus, initialMenuId);
  const startInUpdate = initialMode === "update" && defaultMenu !== null;

  const [entryMode, setEntryMode] = useState<QuickPriceModalMode>(
    startInUpdate ? "update" : "new-menu"
  );
  const [selectedMenuId, setSelectedMenuId] = useState<string>(
    defaultMenu?.id ?? ""
  );
  const [newMenuName, setNewMenuName] = useState("");
  const [newMenuCategory, setNewMenuCategory] = useState<MenuCategory>("main");
  const [priceText, setPriceText] = useState<string>(
    startInUpdate && defaultMenu ? String(defaultMenu.latestPrice) : ""
  );
  const [selectedCrowd, setSelectedCrowd] = useState<CrowdLevel | null>(null);
  const [matchedNotice, setMatchedNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const priceInputRef = useRef<HTMLInputElement | null>(null);
  const newMenuInputRef = useRef<HTMLInputElement | null>(null);

  const autocompleteMatches = useMemo(() => {
    const query = newMenuName.trim().toLowerCase();
    if (!query) {
      return menus.slice(0, 4);
    }
    return menus
      .filter((menu) => menu.name.toLowerCase().includes(query))
      .slice(0, 5);
  }, [menus, newMenuName]);

  function handleSelectExistingMenu(menuId: string) {
    setSelectedMenuId(menuId);
    setFormError(null);
    setMatchedNotice(null);
    const matched = menus.find((item) => item.id === menuId);
    if (matched) {
      setPriceText(String(matched.latestPrice));
    }
  }

  function handlePickAutocomplete(menu: PublicMenuItem) {
    setEntryMode("update");
    setSelectedMenuId(menu.id);
    if (!priceText.trim()) {
      setPriceText(String(menu.latestPrice));
    }
    setMatchedNotice(
      `Menu "${menu.name}" sudah terdaftar. Nominal baru akan memperbarui menu ini.`
    );
    setFormError(null);
  }

  function handleAddThousand() {
    setFormError(null);
    const current = parseIntegerPrice(priceText);
    const next = Number.isFinite(current) ? current + 1000 : PRICE_BOUNDS.min;
    setPriceText(String(next));
  }

  function handleSelectPreset(value: number) {
    setFormError(null);
    setPriceText(String(value));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (entryMode === "update" && !selectedMenuId) {
      setFormError("Pilih menu yang ingin diperbarui.");
      return;
    }

    if (entryMode === "new-menu" && newMenuName.trim().length === 0) {
      setFormError("Nama menu baru wajib diisi.");
      return;
    }

    const parsedPrice = parseIntegerPrice(priceText);
    if (
      !Number.isFinite(parsedPrice) ||
      !Number.isInteger(parsedPrice) ||
      parsedPrice < PRICE_BOUNDS.min ||
      parsedPrice > PRICE_BOUNDS.max
    ) {
      setFormError("Harga harus bilangan bulat antara Rp 2.000 sampai Rp 150.000.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await repositories.price.submitPrice(
        entryMode === "update"
          ? {
              placeId,
              menuItemId: selectedMenuId,
              price: parsedPrice,
            }
          : {
              placeId,
              menuName: newMenuName.trim(),
              menuCategory: newMenuCategory,
              price: parsedPrice,
            }
      );

      let crowdUpdated = false;
      let crowdWarning: string | null = null;

      if (selectedCrowd !== null) {
        try {
          await repositories.crowd.submitCrowdReport({
            placeId,
            level: selectedCrowd,
          });
          crowdUpdated = true;
        } catch (crowdErr) {
          crowdWarning =
            crowdErr instanceof Error
              ? crowdErr.message
              : "Laporan keramaian belum bisa dikirim saat ini.";
        }
      }

      await onSuccess({
        result,
        crowdUpdated,
        crowdWarning,
      });
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pembaruan harga. Coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const parsedCurrent = parseIntegerPrice(priceText);

  return (
    <ModalDialog
      ariaLabel={`Form pembaruan menu di ${placeName}`}
      closeDisabled={submitting}
      initialFocusRef={startInUpdate ? priceInputRef : newMenuInputRef}
      onClose={onClose}
    >
      <div className="overflow-y-auto">
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border">
          <div className="space-y-1 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-sepi">
              <PriceTagIcon size={14} />
              <span>Input Harga Cepat (&lt; 30 Detik)</span>
            </p>
            <h2 className="text-base sm:text-lg font-bold text-ink">
              {entryMode === "update"
                ? `Update Harga di ${placeName}`
                : `Tambah Menu Baru di ${placeName}`}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Tutup dialog"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-1 -mt-1 rounded-lg border border-border-strong bg-surface text-ink hover:bg-surface-muted transition-colors shrink-0"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="p-4 sm:p-5 space-y-4">
          {menus.length > 0 ? (
            <div
              role="group"
              aria-label="Jenis entri menu"
              className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-surface-muted border border-border"
            >
              <button
                type="button"
                aria-pressed={entryMode === "update"}
                onClick={() => {
                  setEntryMode("update");
                  setMatchedNotice(null);
                  setFormError(null);
                  const currentMenu =
                    menus.find((m) => m.id === selectedMenuId) ?? defaultMenu;
                  if (currentMenu) {
                    setSelectedMenuId(currentMenu.id);
                    if (!priceText.trim()) {
                      setPriceText(String(currentMenu.latestPrice));
                    }
                  }
                }}
                className={`min-h-11 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors ${
                  entryMode === "update"
                    ? "bg-surface text-ink border border-border shadow-card-hover"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Pilih Menu Ada
              </button>
              <button
                type="button"
                aria-pressed={entryMode === "new-menu"}
                onClick={() => {
                  setEntryMode("new-menu");
                  setMatchedNotice(null);
                  setFormError(null);
                }}
                className={`min-h-11 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors ${
                  entryMode === "new-menu"
                    ? "bg-surface text-ink border border-border shadow-card-hover"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Tambah Menu Baru
              </button>
            </div>
          ) : null}

          {matchedNotice ? (
            <p className="rounded-lg border border-brand-ink/30 bg-brand-soft px-3 py-2 text-xs font-medium text-status-sepi">
              {matchedNotice}
            </p>
          ) : null}

          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3.5 py-2.5 flex items-start gap-2 text-xs sm:text-sm font-medium text-status-ramai"
            >
              <AlertIcon size={17} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          {entryMode === "update" && menus.length > 0 ? (
            <div className="space-y-1.5">
              <label
                htmlFor="quick-price-menu-select"
                className="block text-sm font-semibold text-ink"
              >
                Pilih Menu
              </label>
              <select
                id="quick-price-menu-select"
                value={selectedMenuId}
                onChange={(e) => handleSelectExistingMenu(e.target.value)}
                className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
              >
                {menus.map((menu) => (
                  <option key={menu.id} value={menu.id}>
                    {menu.name} ({formatRupiah(menu.latestPrice)})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="quick-price-menu-name"
                  className="block text-sm font-semibold text-ink"
                >
                  Nama Menu Baru
                </label>
                <input
                  ref={newMenuInputRef}
                  id="quick-price-menu-name"
                  type="text"
                  value={newMenuName}
                  onChange={(e) => {
                    setNewMenuName(e.target.value);
                    if (formError) {
                      setFormError(null);
                    }
                  }}
                  placeholder="Contoh: Nasi Ayam Penyet Sambal Hijau"
                  className="w-full min-h-11 px-3.5 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                />
              </div>

              {autocompleteMatches.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-ink-muted">
                    Menu serupa yang sudah ada (ketuk untuk memperbarui):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {autocompleteMatches.map((menu) => (
                      <button
                        key={menu.id}
                        type="button"
                        onClick={() => handlePickAutocomplete(menu)}
                        className="min-h-11 px-3 py-1.5 rounded-lg border border-border-strong bg-surface-muted text-xs font-medium text-ink hover:bg-brand-soft hover:border-brand-ink hover:text-status-sepi transition-colors text-left"
                      >
                        {menu.name} ({formatRupiah(menu.latestPrice)})
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="quick-price-menu-category"
                  className="block text-sm font-semibold text-ink"
                >
                  Kategori Menu
                </label>
                <select
                  id="quick-price-menu-category"
                  value={newMenuCategory}
                  onChange={(e) => setNewMenuCategory(e.target.value as MenuCategory)}
                  className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
                >
                  {MENU_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {MENU_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="quick-price-amount"
              className="block text-sm font-semibold text-ink"
            >
              Harga (Rp)
            </label>
            <input
              ref={priceInputRef}
              id="quick-price-amount"
              type="text"
              inputMode="numeric"
              value={priceText}
              onChange={(e) => {
                setPriceText(e.target.value);
                if (formError) {
                  setFormError(null);
                }
              }}
              placeholder="Contoh: 12000"
              aria-invalid={formError ? "true" : "false"}
              className="w-full min-h-11 px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-base font-mono tabular-nums font-semibold text-ink placeholder:text-ink-muted placeholder:font-sans"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAddThousand}
                className="min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface-muted text-xs font-mono tabular-nums font-semibold text-ink hover:bg-brand-soft hover:border-brand-ink hover:text-status-sepi transition-colors"
              >
                +1.000
              </button>
              {PRICE_PRESETS.map((preset) => {
                const active = parsedCurrent === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectPreset(preset.value)}
                    className={`min-h-11 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums font-semibold transition-colors ${
                      active
                        ? "bg-brand-soft border-brand-ink text-status-sepi"
                        : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <fieldset className="space-y-2 pt-1 border-t border-border">
            <legend className="text-xs font-semibold text-ink flex items-center gap-1.5 pt-2">
              <CrowdIcon size={15} className="text-brand-ink" />
              <span>Kondisi Keramaian Saat Ini (Opsional)</span>
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {CROWD_OPTIONS.map((opt) => {
                const active = selectedCrowd === opt.level;
                return (
                  <button
                    key={opt.level}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setSelectedCrowd((prev) =>
                        prev === opt.level ? null : opt.level
                      )
                    }
                    className={`min-h-11 px-3 py-2 rounded-lg border text-xs sm:text-sm font-semibold transition-colors ${
                      active
                        ? "bg-brand-soft border-brand-ink text-status-sepi"
                        : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="min-h-11 px-4 py-2 rounded-lg border border-border-strong bg-surface text-sm font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-5 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
            >
              {submitting ? "Menyimpan..." : "Simpan Harga"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}

export function QuickPriceModal(props: QuickPriceModalProps) {
  if (!props.open) {
    return null;
  }

  return (
    <QuickPriceDialogContent
      placeId={props.placeId}
      placeName={props.placeName}
      menus={props.menus}
      initialMode={props.initialMode}
      initialMenuId={props.initialMenuId}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
    />
  );
}
