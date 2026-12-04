"use client";

import { useMemo, useState, type FormEvent } from "react";
import { formatRupiah } from "@/components/places/placePresentation";
import {
  AlertIcon,
  BowlIcon,
  CheckIcon,
  SearchIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/ui/Icons";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import { MENU_CATEGORY_LABELS } from "@/lib/domain/constants";
import type { Profile } from "@/lib/domain/types";
import type { AdminMenuItem, AdminReviewItem } from "@/lib/repositories";
import { formatAdminDate } from "./adminShared";

export interface AdminCommunityTabProps {
  currentUserId: string;
  activeReviews: AdminReviewItem[];
  activeMenus: AdminMenuItem[];
  users: Profile[];
  loading: boolean;
  error: string | null;
  busyKey: string | null;
  onRetry: () => void;
  onHideReview: (reviewId: string) => Promise<void>;
  onMergeMenus: (sourceId: string, targetId: string) => Promise<void>;
  onHideMenu: (menuId: string) => Promise<void>;
  onToggleUserBan: (
    userId: string,
    banned: boolean,
    hideExistingContent: boolean
  ) => Promise<void>;
}

export function AdminCommunityTab({
  currentUserId,
  activeReviews,
  activeMenus,
  users,
  loading,
  error,
  busyKey,
  onRetry,
  onHideReview,
  onMergeMenus,
  onHideMenu,
  onToggleUserBan,
}: AdminCommunityTabProps) {
  const [reviewSearch, setReviewSearch] = useState("");
  const [menuSearch, setMenuSearch] = useState("");

  const [selectedPlaceId, setSelectedPlaceId] = useState("");
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [mergeValidationError, setMergeValidationError] = useState<string | null>(
    null
  );

  const [hideExistingContent, setHideExistingContent] = useState(true);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    if (!q) {
      return activeReviews;
    }
    return activeReviews.filter(
      (item) =>
        item.placeName.toLowerCase().includes(q) ||
        item.userEmail.toLowerCase().includes(q) ||
        (item.review.comment ?? "").toLowerCase().includes(q) ||
        item.review.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [activeReviews, reviewSearch]);

  const placeMenuGroups = useMemo(() => {
    const map = new Map<
      string,
      { placeId: string; placeName: string; menus: AdminMenuItem[] }
    >();
    for (const item of activeMenus) {
      const existing = map.get(item.menu.placeId);
      if (existing) {
        existing.menus.push(item);
      } else {
        map.set(item.menu.placeId, {
          placeId: item.menu.placeId,
          placeName: item.placeName,
          menus: [item],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.placeName.localeCompare(b.placeName, "id-ID")
    );
  }, [activeMenus]);

  const effectivePlaceId = useMemo(() => {
    if (
      selectedPlaceId &&
      placeMenuGroups.some((group) => group.placeId === selectedPlaceId)
    ) {
      return selectedPlaceId;
    }
    const multiMenuGroup = placeMenuGroups.find((group) => group.menus.length >= 2);
    return multiMenuGroup?.placeId ?? placeMenuGroups[0]?.placeId ?? "";
  }, [placeMenuGroups, selectedPlaceId]);

  const menusInSelectedPlace = useMemo(() => {
    return (
      placeMenuGroups.find((group) => group.placeId === effectivePlaceId)?.menus ??
      []
    );
  }, [placeMenuGroups, effectivePlaceId]);

  const effectiveSourceId = useMemo(() => {
    if (
      selectedSourceId &&
      menusInSelectedPlace.some((item) => item.menu.id === selectedSourceId)
    ) {
      return selectedSourceId;
    }
    return menusInSelectedPlace[0]?.menu.id ?? "";
  }, [menusInSelectedPlace, selectedSourceId]);

  const targetMenuOptions = useMemo(() => {
    return menusInSelectedPlace.filter(
      (item) => item.menu.id !== effectiveSourceId
    );
  }, [menusInSelectedPlace, effectiveSourceId]);

  const effectiveTargetId = useMemo(() => {
    if (
      selectedTargetId &&
      targetMenuOptions.some((item) => item.menu.id === selectedTargetId)
    ) {
      return selectedTargetId;
    }
    return targetMenuOptions[0]?.menu.id ?? "";
  }, [targetMenuOptions, selectedTargetId]);

  const filteredMenus = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) {
      return activeMenus;
    }
    return activeMenus.filter(
      (item) =>
        item.menu.name.toLowerCase().includes(q) ||
        item.placeName.toLowerCase().includes(q)
    );
  }, [activeMenus, menuSearch]);

  async function handleMergeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!effectiveSourceId || !effectiveTargetId) {
      setMergeValidationError(
        "Pilih menu sumber dan menu tujuan yang berbeda dari tempat makan yang sama."
      );
      return;
    }
    if (effectiveSourceId === effectiveTargetId) {
      setMergeValidationError(
        "Menu sumber dan menu tujuan tidak boleh sama."
      );
      return;
    }
    setMergeValidationError(null);
    await onMergeMenus(effectiveSourceId, effectiveTargetId);
  }

  if (loading) {
    return (
      <LoadingState
        message="Memuat ulasan, daftar menu, dan akun pengguna..."
        description="Mengambil ulasan aktif, menu terdaftar, dan daftar akun komunitas."
      />
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  return (
    <div className="space-y-6">
      <section aria-label="Moderasi Ulasan Aktif" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">Moderasi Ulasan Aktif</h2>
            <p className="text-xs text-ink-muted">
              Sembunyikan ulasan yang melanggar ketentuan komunitas atau tidak relevan.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-ink-muted">
            Menampilkan {filteredReviews.length} dari {activeReviews.length} ulasan
          </span>
        </div>

        <div className="bg-surface border border-border rounded-xl p-4 space-y-1.5">
          <label
            htmlFor="admin-reviews-search"
            className="block text-xs font-semibold text-ink"
          >
            Cari ulasan aktif
          </label>
          <div className="relative">
            <SearchIcon
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              id="admin-reviews-search"
              type="search"
              value={reviewSearch}
              onChange={(e) => setReviewSearch(e.target.value)}
              placeholder="Cari nama warung, komentar, tag, atau email pengulas..."
              className="w-full min-h-11 pl-9 pr-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
        </div>

        {activeReviews.length === 0 ? (
          <EmptyState
            title="Belum ada ulasan aktif"
            description="Ulasan yang dikirim oleh mahasiswa akan muncul di daftar ini."
            icon={<BowlIcon size={22} />}
          />
        ) : filteredReviews.length === 0 ? (
          <EmptyState
            title="Ulasan tidak ditemukan"
            description={`Tidak ada ulasan aktif yang cocok dengan pencarian "${reviewSearch}".`}
            actionLabel="Reset Pencarian"
            onAction={() => setReviewSearch("")}
            icon={<SearchIcon size={22} />}
          />
        ) : (
          <ul className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {filteredReviews.map((item) => {
              const busy = busyKey !== null;
              return (
                <li
                  key={item.review.id}
                  className="bg-surface border border-border rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-bold text-ink">{item.placeName}</h3>
                      <p className="text-xs text-ink-muted">
                        Pengulas (khusus admin):{" "}
                        <span className="font-medium text-ink">{item.userEmail}</span> ·{" "}
                        {formatAdminDate(item.review.updatedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onHideReview(item.review.id)}
                      className="min-h-11 px-3.5 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                    >
                      Sembunyikan Ulasan
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs font-mono tabular-nums">
                    <span className="rounded-md bg-surface-muted border border-border px-2.5 py-1 text-ink">
                      Porsi {item.review.portionRating}/5
                    </span>
                    <span className="rounded-md bg-surface-muted border border-border px-2.5 py-1 text-ink">
                      Rasa {item.review.tasteRating}/5
                    </span>
                    <span className="rounded-md bg-surface-muted border border-border px-2.5 py-1 text-ink">
                      Kebersihan {item.review.cleanlinessRating}/5
                    </span>
                  </div>

                  {item.review.comment ? (
                    <p className="text-sm text-ink leading-relaxed">
                      {item.review.comment}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        aria-label="Gabung Menu Duplikat & Kelola Menu"
        className="space-y-4"
      >
        <div>
          <h2 className="text-base font-bold text-ink">
            Gabung Menu Duplikat &amp; Kelola Menu
          </h2>
          <p className="text-xs text-ink-muted">
            Gabungkan dua nama menu duplikat dari tempat makan yang sama agar riwayat harga terkumpul di menu utama, atau sembunyikan menu tidak valid.
          </p>
        </div>

        {activeMenus.length === 0 ? (
          <EmptyState
            title="Belum ada menu aktif"
            description="Menu dari tempat makan aktif akan tersedia di sini untuk penggabungan duplikat."
            icon={<BowlIcon size={22} />}
          />
        ) : (
          <>
            <form
              onSubmit={(e) => void handleMergeSubmit(e)}
              noValidate
              className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-ink">
                Gabungkan Menu Duplikat (Satu Tempat Makan)
              </h3>

              {mergeValidationError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3 py-2 flex items-start gap-2 text-xs font-medium text-status-ramai"
                >
                  <AlertIcon size={15} className="mt-0.5 shrink-0" />
                  <span>{mergeValidationError}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="admin-merge-place"
                    className="block text-xs font-semibold text-ink"
                  >
                    Pilih Tempat Makan
                  </label>
                  <select
                    id="admin-merge-place"
                    value={effectivePlaceId}
                    onChange={(e) => {
                      setSelectedPlaceId(e.target.value);
                      setSelectedSourceId("");
                      setSelectedTargetId("");
                      setMergeValidationError(null);
                    }}
                    className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink"
                  >
                    {placeMenuGroups.map((group) => (
                      <option key={group.placeId} value={group.placeId}>
                        {group.placeName} ({group.menus.length} menu)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="admin-merge-source"
                    className="block text-xs font-semibold text-ink"
                  >
                    Menu Sumber (Duplikat)
                  </label>
                  <select
                    id="admin-merge-source"
                    disabled={menusInSelectedPlace.length < 2}
                    value={effectiveSourceId}
                    onChange={(e) => {
                      setSelectedSourceId(e.target.value);
                      setMergeValidationError(null);
                    }}
                    className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
                  >
                    {menusInSelectedPlace.map((item) => (
                      <option key={item.menu.id} value={item.menu.id}>
                        {item.menu.name} ({item.priceCount} harga)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="admin-merge-target"
                    className="block text-xs font-semibold text-ink"
                  >
                    Menu Tujuan (Kanonik)
                  </label>
                  <select
                    id="admin-merge-target"
                    disabled={targetMenuOptions.length === 0}
                    value={effectiveTargetId}
                    onChange={(e) => {
                      setSelectedTargetId(e.target.value);
                      setMergeValidationError(null);
                    }}
                    className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
                  >
                    {targetMenuOptions.length === 0 ? (
                      <option value="">Butuh minimal 2 menu di tempat ini</option>
                    ) : (
                      targetMenuOptions.map((item) => (
                        <option key={item.menu.id} value={item.menu.id}>
                          {item.menu.name} ({item.priceCount} harga)
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {menusInSelectedPlace.length < 2 ? (
                <p className="text-xs text-ink-muted">
                  Tempat makan ini hanya memiliki 1 menu aktif. Pilih tempat makan dengan minimal 2 menu untuk melakukan penggabungan.
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-xs text-ink-muted">
                  Seluruh riwayat harga dari Menu Sumber akan dipindahkan ke Menu Tujuan.
                </p>
                <button
                  type="submit"
                  disabled={
                    busyKey !== null ||
                    menusInSelectedPlace.length < 2 ||
                    !effectiveSourceId ||
                    !effectiveTargetId ||
                    effectiveSourceId === effectiveTargetId
                  }
                  className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
                >
                  {busyKey === "merge-menu" ? "Menggabungkan..." : "Gabungkan Menu"}
                </button>
              </div>
            </form>

            <div className="space-y-3">
              <div className="bg-surface border border-border rounded-xl p-4 space-y-1.5">
                <label
                  htmlFor="admin-menu-search"
                  className="block text-xs font-semibold text-ink"
                >
                  Cari menu aktif untuk disembunyikan
                </label>
                <div className="relative">
                  <SearchIcon
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  />
                  <input
                    id="admin-menu-search"
                    type="search"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Cari nama menu atau tempat makan..."
                    className="w-full min-h-11 pl-9 pr-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                  />
                </div>
              </div>

              {filteredMenus.length === 0 ? (
                <EmptyState
                  title="Menu tidak ditemukan"
                  description={`Tidak ada menu aktif yang cocok dengan pencarian "${menuSearch}".`}
                  actionLabel="Reset Pencarian"
                  onAction={() => setMenuSearch("")}
                  icon={<SearchIcon size={22} />}
                />
              ) : (
                <ul className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                  {filteredMenus.map((item) => {
                    const busy = busyKey !== null;
                    return (
                      <li
                        key={item.menu.id}
                        className="bg-surface border border-border rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-sm font-semibold text-ink">
                            {item.menu.name}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {item.placeName} · {MENU_CATEGORY_LABELS[item.menu.category]} ·{" "}
                            <span className="font-mono tabular-nums">
                              {item.priceCount} harga
                            </span>{" "}
                            {item.latestPrice !== null ? (
                              <>
                                · Terbaru{" "}
                                <span className="font-mono tabular-nums font-semibold text-ink">
                                  {formatRupiah(item.latestPrice)}
                                </span>
                              </>
                            ) : null}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onHideMenu(item.menu.id)}
                          className="min-h-11 px-3.5 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
                        >
                          Sembunyikan
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </section>

      <section aria-label="Moderasi Akun Pengguna" className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">Moderasi Akun Pengguna</h2>
            <p className="text-xs text-ink-muted">
              Tangguhkan akun yang mengirim spam atau harga palsu. Akun yang diban tidak dapat mengirim kontribusi baru.
            </p>
          </div>
          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-ink">
            {users.length} akun
          </span>
        </div>

        <div className="bg-surface border border-border rounded-xl p-4 space-y-2">
          <label
            htmlFor="admin-ban-hide-content"
            className="inline-flex items-center gap-2.5 min-h-11 px-3 py-2 rounded-lg border border-border-strong bg-surface-muted text-sm font-semibold text-ink"
          >
            <input
              id="admin-ban-hide-content"
              type="checkbox"
              checked={hideExistingContent}
              onChange={(e) => setHideExistingContent(e.target.checked)}
              className="h-4 w-4 accent-brand-ink"
            />
            <span>Sembunyikan semua kontribusi aktif</span>
          </label>
          <p className="text-xs text-ink-muted">
            Jika dicentang, saat menekan Ban Akun seluruh entri harga dan ulasan aktif milik pengguna tersebut langsung disembunyikan dari halaman publik.
          </p>
        </div>

        {users.length === 0 ? (
          <EmptyState
            title="Belum ada akun terdaftar"
            description="Akun pengguna yang terdaftar akan tampil di daftar ini."
            icon={<UserIcon size={22} />}
          />
        ) : (
          <ul className="space-y-2.5">
            {users.map((account) => {
              const isSelf = account.id === currentUserId;
              const busy = busyKey !== null;

              return (
                <li
                  key={account.id}
                  className="bg-surface border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink break-all">
                        {account.email}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-surface-muted border border-border px-2 py-0.5 text-xs font-semibold text-ink">
                        {account.role === "admin" ? (
                          <ShieldIcon size={12} />
                        ) : (
                          <UserIcon size={12} />
                        )}
                        <span>{account.role === "admin" ? "Admin" : "Kontributor"}</span>
                      </span>

                      {account.isBanned ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-status-ramai-bg text-status-ramai px-2 py-0.5 text-xs font-semibold">
                          <AlertIcon size={12} />
                          <span>Ditangguhkan</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-status-sepi-bg text-status-sepi px-2 py-0.5 text-xs font-semibold">
                          <CheckIcon size={12} />
                          <span>Aktif</span>
                        </span>
                      )}

                      {isSelf ? (
                        <span className="inline-flex items-center rounded-md bg-brand-soft text-status-sepi px-2 py-0.5 text-xs font-semibold">
                          Akun Anda
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Terdaftar {formatAdminDate(account.createdAt)}
                    </p>
                  </div>

                  {isSelf ? (
                    <span className="text-xs font-medium text-ink-muted">
                      Tidak dapat menangguhkan akun sendiri
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onToggleUserBan(
                          account.id,
                          !account.isBanned,
                          !account.isBanned ? hideExistingContent : false
                        )
                      }
                      className={`min-h-11 px-4 py-2 rounded-lg text-xs font-semibold transition-colors disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border ${
                        account.isBanned
                          ? "bg-brand-ink text-white hover:bg-brand-ink-hover"
                          : "border border-status-ramai/40 bg-status-ramai-bg text-status-ramai hover:bg-surface-muted"
                      }`}
                    >
                      {account.isBanned ? "Cabut Ban" : "Ban Akun"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
