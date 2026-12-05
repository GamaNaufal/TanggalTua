"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  SearchIcon,
} from "@/components/ui/Icons";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/StateFeedback";
import { PLACE_CATEGORIES, TEMBALANG_ZONES } from "@/lib/domain/constants";
import type { Place, PlaceCategory, TembalangZone } from "@/lib/domain/types";
import type { UpdateActivePlacePatch, UpdatePlacePatch } from "@/lib/repositories";
import {
  formatAdminDate,
  placeToDraftFields,
  validatePlaceDraft,
  type PlaceDraftFields,
} from "./adminShared";

export interface AdminPlacesTabProps {
  pendingPlaces: Place[];
  activePlaces: Place[];
  loading: boolean;
  error: string | null;
  busyKey: string | null;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onRetry: () => void;
  onApprovePlace: (id: string, patch: UpdatePlacePatch) => Promise<void>;
  onRejectPlace: (id: string) => Promise<void>;
  onUpdateActivePlace: (
    id: string,
    patch: UpdateActivePlacePatch
  ) => Promise<boolean>;
}

interface PlaceFieldsEditorProps {
  idPrefix: string;
  fields: PlaceDraftFields;
  disabled: boolean;
  onChange: (next: PlaceDraftFields) => void;
}

function PlaceFieldsEditor({
  idPrefix,
  fields,
  disabled,
  onChange,
}: PlaceFieldsEditorProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div className="space-y-1 sm:col-span-2">
        <label
          htmlFor={`${idPrefix}-name`}
          className="block text-xs font-semibold text-ink"
        >
          Nama Tempat
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          disabled={disabled}
          value={fields.name}
          onChange={(e) => onChange({ ...fields, name: e.target.value })}
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-zone`}
          className="block text-xs font-semibold text-ink"
        >
          Kawasan
        </label>
        <select
          id={`${idPrefix}-zone`}
          disabled={disabled}
          value={fields.zone}
          onChange={(e) =>
            onChange({ ...fields, zone: e.target.value as TembalangZone })
          }
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        >
          {TEMBALANG_ZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-category`}
          className="block text-xs font-semibold text-ink"
        >
          Kategori
        </label>
        <select
          id={`${idPrefix}-category`}
          disabled={disabled}
          value={fields.category}
          onChange={(e) =>
            onChange({ ...fields, category: e.target.value as PlaceCategory })
          }
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        >
          {PLACE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1 sm:col-span-2">
        <label
          htmlFor={`${idPrefix}-address`}
          className="block text-xs font-semibold text-ink"
        >
          Alamat
        </label>
        <input
          id={`${idPrefix}-address`}
          type="text"
          disabled={disabled}
          value={fields.address}
          onChange={(e) => onChange({ ...fields, address: e.target.value })}
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        />
      </div>

      <div className="space-y-1 sm:col-span-2">
        <label
          htmlFor={`${idPrefix}-hours`}
          className="block text-xs font-semibold text-ink"
        >
          Jam Buka
        </label>
        <input
          id={`${idPrefix}-hours`}
          type="text"
          disabled={disabled}
          value={fields.openingHours}
          onChange={(e) => onChange({ ...fields, openingHours: e.target.value })}
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-lat`}
          className="block text-xs font-semibold text-ink"
        >
          Lintang (Lat)
        </label>
        <input
          id={`${idPrefix}-lat`}
          type="number"
          step="any"
          inputMode="decimal"
          disabled={disabled}
          value={fields.latText}
          onChange={(e) => onChange({ ...fields, latText: e.target.value })}
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm font-mono tabular-nums text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-lng`}
          className="block text-xs font-semibold text-ink"
        >
          Bujur (Lng)
        </label>
        <input
          id={`${idPrefix}-lng`}
          type="number"
          step="any"
          inputMode="decimal"
          disabled={disabled}
          value={fields.lngText}
          onChange={(e) => onChange({ ...fields, lngText: e.target.value })}
          className="w-full min-h-11 px-3 py-2 rounded-md border border-border-strong bg-surface text-sm font-mono tabular-nums text-ink disabled:bg-surface-muted disabled:text-ink-muted"
        />
      </div>
    </div>
  );
}

interface PendingPlaceCardProps {
  place: Place;
  busyKey: string | null;
  onApprove: (id: string, patch: UpdatePlacePatch) => Promise<void>;
  onReject: (id: string) => Promise<void>;
}

function PendingPlaceCard({
  place,
  busyKey,
  onApprove,
  onReject,
}: PendingPlaceCardProps) {
  const isSubmitting = busyKey === `place-${place.id}`;
  const anyBusy = busyKey !== null;
  const [fields, setFields] = useState<PlaceDraftFields>(() =>
    placeToDraftFields(place)
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validatePlaceDraft(fields);
    if (!result.ok) {
      setValidationError(result.message);
      return;
    }
    setValidationError(null);
    await onApprove(place.id, result.patch);
  }

  return (
    <li className="bg-surface border border-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-md bg-status-sedang-bg text-status-sedang px-2.5 py-0.5 text-xs font-semibold">
            <ClockIcon size={13} />
            <span>Menunggu Verifikasi</span>
          </span>
          <p className="text-xs text-ink-muted">
            ID: <span className="font-mono">{place.id}</span> · Diusulkan{" "}
            {formatAdminDate(place.createdAt)}
          </p>
        </div>
      </div>

      {validationError ? (
        <div
          role="alert"
          className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3 py-2 flex items-start gap-2 text-xs font-medium text-status-ramai"
        >
          <AlertIcon size={15} className="mt-0.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        <PlaceFieldsEditor
          idPrefix={`pending-${place.id}`}
          fields={fields}
          disabled={anyBusy}
          onChange={(next) => {
            setFields(next);
            if (validationError) {
              setValidationError(null);
            }
          }}
        />

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
          <button
            type="submit"
            disabled={anyBusy}
            className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-sm font-semibold hover:bg-brand-ink-hover active:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors inline-flex items-center gap-1.5"
          >
            <CheckIcon size={16} />
            <span>{isSubmitting ? "Memproses..." : "Setujui & Tayangkan"}</span>
          </button>

          <button
            type="button"
            disabled={anyBusy}
            onClick={() => void onReject(place.id)}
            className="min-h-11 px-4 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-sm font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
          >
            Tolak
          </button>
        </div>
      </form>
    </li>
  );
}

interface ActivePlaceCardProps {
  place: Place;
  busyKey: string | null;
  onUpdate: (id: string, patch: UpdateActivePlacePatch) => Promise<boolean>;
}

function ActivePlaceCard({ place, busyKey, onUpdate }: ActivePlaceCardProps) {
  const isSubmitting = busyKey === `active-place-${place.id}`;
  const anyBusy = busyKey !== null;
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState<PlaceDraftFields>(() =>
    placeToDraftFields(place)
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  function openEditor() {
    setFields(placeToDraftFields(place));
    setValidationError(null);
    setEditing(true);
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validatePlaceDraft(fields);
    if (!result.ok) {
      setValidationError(result.message);
      return;
    }
    setValidationError(null);
    const ok = await onUpdate(place.id, result.patch);
    if (ok) {
      setEditing(false);
    }
  }

  return (
    <li className="bg-surface border border-border rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-ink">{place.name}</h3>
            <span className="inline-flex items-center gap-1 rounded-md bg-status-sepi-bg text-status-sepi px-2 py-0.5 text-xs font-semibold">
              <CheckIcon size={12} />
              <span>Aktif</span>
            </span>
          </div>
          <p className="text-xs text-ink-muted">
            {place.category} · {place.zone} · Jam buka {place.openingHours}
          </p>
          <p className="text-xs text-ink-muted">{place.address}</p>
          <p className="text-xs font-mono tabular-nums text-ink-muted">
            Koordinat: {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={anyBusy}
            aria-expanded={editing}
            onClick={() => {
              if (editing) {
                setEditing(false);
              } else {
                openEditor();
              }
            }}
            className="min-h-11 px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-ink text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
          >
            {editing ? "Tutup Editor" : "Sunting"}
          </button>

          <button
            type="button"
            disabled={anyBusy}
            onClick={() => void onUpdate(place.id, { status: "closed" })}
            className="min-h-11 px-3.5 py-2 rounded-lg border border-status-ramai/40 bg-status-ramai-bg text-status-ramai text-xs font-semibold hover:bg-surface-muted disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border transition-colors"
          >
            Tutup Permanen
          </button>
        </div>
      </div>

      {editing ? (
        <form
          onSubmit={(e) => void handleSaveEdit(e)}
          noValidate
          className="pt-3 border-t border-border space-y-3"
        >
          {validationError ? (
            <div
              role="alert"
              className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3 py-2 flex items-start gap-2 text-xs font-medium text-status-ramai"
            >
              <AlertIcon size={15} className="mt-0.5 shrink-0" />
              <span>{validationError}</span>
            </div>
          ) : null}

          <PlaceFieldsEditor
            idPrefix={`active-${place.id}`}
            fields={fields}
            disabled={anyBusy}
            onChange={(next) => {
              setFields(next);
              if (validationError) {
                setValidationError(null);
              }
            }}
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={anyBusy}
              className="min-h-11 px-4 py-2 rounded-lg bg-brand-ink text-white text-xs font-semibold hover:bg-brand-ink-hover disabled:bg-surface-muted disabled:text-ink-muted disabled:border disabled:border-border transition-colors"
            >
              {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
            <button
              type="button"
              disabled={anyBusy}
              onClick={() => {
                setEditing(false);
                setValidationError(null);
              }}
              className="min-h-11 px-3.5 py-2 rounded-lg border border-border-strong bg-surface text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}
    </li>
  );
}

export function AdminPlacesTab({
  pendingPlaces,
  activePlaces,
  loading,
  error,
  busyKey,
  searchQuery,
  onSearchQueryChange,
  onRetry,
  onApprovePlace,
  onRejectPlace,
  onUpdateActivePlace,
}: AdminPlacesTabProps) {
  const filteredActivePlaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return activePlaces;
    }
    return activePlaces.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.zone.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
    );
  }, [activePlaces, searchQuery]);

  if (loading) {
    return (
      <LoadingState
        message="Memuat antrean tempat makan..."
        description="Mengambil usulan menunggu verifikasi dan daftar tempat makan aktif."
      />
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />;
  }

  return (
    <div className="space-y-6">
      <section aria-label="Usulan Tempat Menunggu Verifikasi" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">
              Usulan Tempat Menunggu Verifikasi
            </h2>
            <p className="text-xs text-ink-muted">
              Periksa koordinat, kawasan, dan alamat sebelum menayangkan tempat baru ke publik.
            </p>
          </div>
          <span className="rounded-md bg-surface border border-border px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-ink">
            {pendingPlaces.length} menunggu
          </span>
        </div>

        {pendingPlaces.length === 0 ? (
          <EmptyState
            title="Tidak ada usulan tempat yang menunggu"
            description="Semua usulan tempat makan dari komunitas sudah diverifikasi. Usulan baru dari halaman /usul-tempat akan muncul di sini."
            icon={<MapPinIcon size={22} />}
          />
        ) : (
          <ul className="space-y-3">
            {pendingPlaces.map((place) => (
              <PendingPlaceCard
                key={place.id}
                place={place}
                busyKey={busyKey}
                onApprove={onApprovePlace}
                onReject={onRejectPlace}
              />
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Daftar Tempat Makan Aktif" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-ink">
              Daftar Tempat Makan Aktif
            </h2>
            <p className="text-xs text-ink-muted">
              Sunting informasi lokasi atau tandai tempat makan tutup permanen jika sudah tidak beroperasi.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-ink-muted">
            Menampilkan {filteredActivePlaces.length} dari {activePlaces.length} tempat
          </span>
        </div>

        <div className="bg-surface border border-border rounded-xl p-4 space-y-1.5">
          <label
            htmlFor="admin-active-places-search"
            className="block text-xs font-semibold text-ink"
          >
            Cari tempat makan aktif
          </label>
          <div className="relative">
            <SearchIcon
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
            />
            <input
              id="admin-active-places-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Cari nama warung, kawasan, atau alamat..."
              className="w-full min-h-11 pl-9 pr-3 py-2 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
        </div>

        {activePlaces.length === 0 ? (
          <EmptyState
            title="Belum ada tempat makan aktif"
            description="Setujui usulan tempat makan terlebih dahulu agar muncul di direktori publik."
            icon={<MapPinIcon size={22} />}
          />
        ) : filteredActivePlaces.length === 0 ? (
          <EmptyState
            title="Tempat makan tidak ditemukan"
            description={`Tidak ada tempat makan aktif yang cocok dengan pencarian "${searchQuery}".`}
            actionLabel="Reset Pencarian"
            onAction={() => onSearchQueryChange("")}
            icon={<SearchIcon size={22} />}
          />
        ) : (
          <ul className="space-y-3">
            {filteredActivePlaces.map((place) => (
              <ActivePlaceCard
                key={place.id}
                place={place}
                busyKey={busyKey}
                onUpdate={onUpdateActivePlace}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
