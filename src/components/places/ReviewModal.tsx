"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { AlertIcon, BowlIcon, CloseIcon } from "@/components/ui/Icons";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { RATE_LIMITS } from "@/lib/domain/constants";
import type { PublicReview } from "@/lib/domain/types";
import { repositories } from "@/lib/repositories";

export interface ReviewModalProps {
  open: boolean;
  placeId: string;
  placeName: string;
  existingReview: PublicReview | null;
  onClose: () => void;
  onSuccess: (review: PublicReview, isEdit: boolean) => Promise<void> | void;
}

const RATING_SCALE = [1, 2, 3, 4, 5] as const;

const REVIEW_TAG_PRESETS = [
  "Porsi banyak",
  "Hemat",
  "Bersih",
  "Cepat saji",
  "Enak",
  "Cocok nugas",
  "Sambal mantap",
  "Buka malam",
] as const;

interface RatingFieldsetProps {
  label: string;
  value: number | null;
  onChange: (nextValue: number) => void;
}

function RatingFieldset({ label, value, onChange }: RatingFieldsetProps) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-semibold text-ink">
        {label}{" "}
        <span className="text-xs font-mono tabular-nums font-medium text-ink-muted">
          {value !== null ? `(${value}/5)` : "(pilih 1 - 5)"}
        </span>
      </legend>
      <div className="grid grid-cols-5 gap-2">
        {RATING_SCALE.map((score) => {
          const active = value === score;
          return (
            <button
              key={score}
              type="button"
              aria-label={`${label} ${score} dari 5`}
              aria-pressed={active}
              onClick={() => onChange(score)}
              className={`min-h-11 rounded-lg border text-sm font-mono tabular-nums font-bold transition-colors ${
                active
                  ? "bg-brand-ink border-brand-ink text-white"
                  : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
              }`}
            >
              {score}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

interface ReviewDialogContentProps {
  placeId: string;
  placeName: string;
  existingReview: PublicReview | null;
  onClose: () => void;
  onSuccess: (review: PublicReview, isEdit: boolean) => Promise<void> | void;
}

function ReviewDialogContent({
  placeId,
  placeName,
  existingReview,
  onClose,
  onSuccess,
}: ReviewDialogContentProps) {
  const isEdit = existingReview !== null;

  const [portionRating, setPortionRating] = useState<number | null>(
    existingReview?.portionRating ?? null
  );
  const [tasteRating, setTasteRating] = useState<number | null>(
    existingReview?.tasteRating ?? null
  );
  const [cleanlinessRating, setCleanlinessRating] = useState<number | null>(
    existingReview?.cleanlinessRating ?? null
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(
    existingReview ? [...existingReview.tags] : []
  );
  const [comment, setComment] = useState(existingReview?.comment ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const availableTags = useMemo(() => {
    const combined = [...REVIEW_TAG_PRESETS, ...(existingReview?.tags ?? [])];
    return Array.from(new Set(combined));
  }, [existingReview]);

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (
      portionRating === null ||
      tasteRating === null ||
      cleanlinessRating === null
    ) {
      setFormError(
        "Pilih rating 1 sampai 5 untuk porsi, rasa, dan kebersihan."
      );
      return;
    }

    const trimmedComment = comment.trim();
    if (trimmedComment.length > RATE_LIMITS.reviewMaxCommentLength) {
      setFormError("Komentar ulasan maksimal 500 karakter.");
      return;
    }

    setSubmitting(true);

    try {
      const saved = await repositories.review.upsertReview({
        placeId,
        portionRating,
        tasteRating,
        cleanlinessRating,
        comment: trimmedComment.length > 0 ? trimmedComment : undefined,
        tags: selectedTags,
      });
      await onSuccess(saved, isEdit);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan ulasan. Coba lagi."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const trimmedLength = comment.trim().length;
  const overLimit = trimmedLength > RATE_LIMITS.reviewMaxCommentLength;

  return (
    <ModalDialog
      ariaLabelledBy="review-modal-title"
      closeDisabled={submitting}
      initialFocusRef={closeButtonRef}
      onClose={onClose}
    >
      <div className="overflow-y-auto">
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-border">
          <div className="space-y-1 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-sepi">
              <BowlIcon size={14} />
              <span>Ulasan Anonim Mahasiswa Undip</span>
            </p>
            <h2
              id="review-modal-title"
              className="text-base sm:text-lg font-bold text-ink"
            >
              {isEdit ? `Edit Ulasan untuk ${placeName}` : `Tulis Ulasan untuk ${placeName}`}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Tutup dialog ulasan"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex items-center justify-center min-h-11 min-w-11 -mr-1 -mt-1 rounded-lg border border-border-strong bg-surface text-ink hover:bg-surface-muted transition-colors shrink-0"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="p-4 sm:p-5 space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-status-ramai/30 bg-status-ramai-bg px-3.5 py-2.5 flex items-start gap-2 text-xs sm:text-sm font-medium text-status-ramai"
            >
              <AlertIcon size={17} className="mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <RatingFieldset
            label="Porsi"
            value={portionRating}
            onChange={(val) => {
              setPortionRating(val);
              if (formError) {
                setFormError(null);
              }
            }}
          />

          <RatingFieldset
            label="Rasa"
            value={tasteRating}
            onChange={(val) => {
              setTasteRating(val);
              if (formError) {
                setFormError(null);
              }
            }}
          />

          <RatingFieldset
            label="Kebersihan"
            value={cleanlinessRating}
            onChange={(val) => {
              setCleanlinessRating(val);
              if (formError) {
                setFormError(null);
              }
            }}
          />

          <div className="space-y-2">
            <p className="text-sm font-semibold text-ink">
              Tag Singkat (Opsional)
            </p>
            <div className="flex flex-wrap gap-2">
              {availableTags.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag)}
                    className={`min-h-11 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                      active
                        ? "bg-brand-soft border-brand-ink text-status-sepi font-semibold"
                        : "bg-surface border-border-strong text-ink hover:bg-surface-muted"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="review-comment"
                className="block text-sm font-semibold text-ink"
              >
                Komentar Ulasan (Opsional)
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  overLimit ? "text-status-ramai font-semibold" : "text-ink-muted"
                }`}
              >
                {comment.length}/{RATE_LIMITS.reviewMaxCommentLength}
              </span>
            </div>
            <textarea
              id="review-comment"
              rows={3}
              value={comment}
              onChange={(e) => {
                setComment(e.target.value);
                if (formError) {
                  setFormError(null);
                }
              }}
              placeholder="Ceritakan porsi, rasa sambal, atau kenyamanan tempat untuk mahasiswa lain."
              className="w-full px-3.5 py-2.5 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
            />
          </div>

          <p className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-ink-muted">
            Identitas Anda tidak ditampilkan. Ulasan muncul secara publik sebagai{" "}
            <strong className="font-semibold text-ink">Mahasiswa Undip</strong>.
          </p>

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
              {submitting
                ? "Menyimpan..."
                : isEdit
                  ? "Simpan Perubahan Ulasan"
                  : "Kirim Ulasan"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}

export function ReviewModal(props: ReviewModalProps) {
  if (!props.open) {
    return null;
  }

  return (
    <ReviewDialogContent
      placeId={props.placeId}
      placeName={props.placeName}
      existingReview={props.existingReview}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
    />
  );
}
