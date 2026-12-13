"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, MapPin, Upload, X } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import {
  ALLOWED_PHOTO_TYPES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
} from "@/services/donations";
import { cn, pluralize } from "@/lib/format";
import type { CollectionCenter, Condition, ItemCategory, NewDonationInput } from "@/types";

const categories: Array<{ value: ItemCategory; label: string; hint: string }> = [
  { value: "blanket", label: "Blanket", hint: "Wool, fleece or thermal" },
  { value: "jacket", label: "Jacket", hint: "Adults and children" },
  { value: "sweater", label: "Sweater", hint: "Knit or fleece" },
];

const conditions: Array<{ value: Condition; label: string }> = [
  { value: "new", label: "New" },
  { value: "gently_used", label: "Gently used" },
];

interface PhotoItem {
  file: File;
  previewUrl: string;
}

interface DonationFormProps {
  centers: CollectionCenter[];
  onSubmit: (
    input: NewDonationInput,
    files: File[],
    onProgress: (fraction: number) => void,
  ) => Promise<void>;
}

type FieldErrors = Partial<Record<"quantity" | "center", string>>;

function fileExtension(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

function expectedExtensions(contentType: string): string[] {
  if (contentType === "image/jpeg") return ["jpg", "jpeg"];
  if (contentType === "image/png") return ["png"];
  if (contentType === "image/webp") return ["webp"];
  return [];
}

function formatSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DonationForm({ centers, onSubmit }: DonationFormProps) {
  const [category, setCategory] = useState<ItemCategory>("blanket");
  const [quantity, setQuantity] = useState("10");
  const [condition, setCondition] = useState<Condition>("new");
  const [centerId, setCenterId] = useState(centers[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewUrls = useRef<string[]>([]);

  const selectedCenter = centers.find((center) => center.id === centerId);

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  const removePhoto = (index: number) => {
    setPhotos((current) => {
      const target = current[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return current.filter((_, position) => position !== index);
    });
    setPhotoError(null);
  };

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    const incoming = Array.from(files);
    const problems: string[] = [];
    const accepted: PhotoItem[] = [];

    for (const file of incoming) {
      if (photos.length + accepted.length >= MAX_PHOTOS) {
        problems.push(`You can add up to ${MAX_PHOTOS} photos.`);
        break;
      }
      if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(file.type)) {
        problems.push(`${file.name} is not a JPG, PNG or WebP image.`);
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        problems.push(`${file.name} is larger than ${formatSize(MAX_PHOTO_BYTES)}.`);
        continue;
      }
      if (!expectedExtensions(file.type).includes(fileExtension(file.name))) {
        problems.push(`${file.name} does not match its image type.`);
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      previewUrls.current.push(previewUrl);
      accepted.push({ file, previewUrl });
    }

    setPhotos((current) => [...current, ...accepted]);
    setPhotoError(problems[0] ?? null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirmation(null);
    setSubmitError(null);

    const nextErrors: FieldErrors = {};
    const parsedQuantity = Number(quantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      nextErrors.quantity = "Enter a whole number of at least 1.";
    } else if (parsedQuantity > 500) {
      nextErrors.quantity = "For more than 500 items, contact the collection center directly.";
    }
    if (!centerId) {
      nextErrors.center = "Choose a collection center.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const files = photos.map((photo) => photo.file);
    setIsSubmitting(true);
    setUploadProgress(files.length > 0 ? 0 : null);

    try {
      await onSubmit(
        {
          category,
          quantity: parsedQuantity,
          condition,
          collectionCenterId: centerId,
          notes,
        },
        files,
        (fraction) => setUploadProgress(fraction),
      );
      setConfirmation(
        `${parsedQuantity} ${pluralize(parsedQuantity, category).toLowerCase()} registered${
          files.length > 0 ? ` with ${files.length} photo${files.length === 1 ? "" : "s"}` : ""
        }. Drop off at ${selectedCenter?.name ?? "your collection center"}.`,
      );
      setQuantity("10");
      setNotes("");
      photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
      setPhotos([]);
      setPhotoError(null);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "Could not register the donation.");
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  const progressPercent =
    uploadProgress === null ? null : Math.round(Math.min(1, Math.max(0, uploadProgress)) * 100);

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <fieldset>
        <legend className="field-label">Item type</legend>
        <div className="grid grid-cols-3 gap-2">
          {categories.map((option) => {
            const active = category === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "cursor-pointer rounded-lg border p-3 transition",
                  active
                    ? "border-winter-500 bg-winter-50/70 ring-1 ring-winter-500"
                    : "border-navy-200 bg-white hover:border-navy-300",
                )}
              >
                <input
                  type="radio"
                  name="category"
                  value={option.value}
                  checked={active}
                  onChange={() => setCategory(option.value)}
                  className="sr-only"
                />
                <span className="block text-[13px] font-medium text-navy">{option.label}</span>
                <span className="mt-0.5 block text-[10.5px] leading-tight text-ink-soft">{option.hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="donation-quantity" className="field-label">
            Quantity
          </label>
          <input
            id="donation-quantity"
            type="number"
            min={1}
            max={500}
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="field-input"
            aria-invalid={errors.quantity ? true : undefined}
            aria-describedby={errors.quantity ? "quantity-error" : "quantity-hint"}
          />
          {errors.quantity ? (
            <p id="quantity-error" className="mt-1.5 text-xs text-danger-700" role="alert">
              {errors.quantity}
            </p>
          ) : (
            <p id="quantity-hint" className="field-hint">
              Count each item separately.
            </p>
          )}
        </div>

        <div>
          <span className="field-label">Condition</span>
          <div className="flex rounded-lg border border-navy-200 bg-white p-1">
            {conditions.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex-1 cursor-pointer rounded-md px-3 py-1.5 text-center text-[12.5px] font-medium transition",
                  condition === option.value
                    ? "bg-navy text-white"
                    : "text-ink-muted hover:bg-navy-50 hover:text-navy",
                )}
              >
                <input
                  type="radio"
                  name="condition"
                  value={option.value}
                  checked={condition === option.value}
                  onChange={() => setCondition(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="donation-center" className="field-label">
          Collection center
        </label>
        <select
          id="donation-center"
          value={centerId}
          onChange={(event) => setCenterId(event.target.value)}
          className="field-input"
          aria-invalid={errors.center ? true : undefined}
        >
          {centers.map((center) => (
            <option key={center.id} value={center.id}>
              {center.name} — {center.city}
            </option>
          ))}
        </select>
        {errors.center ? (
          <p className="mt-1.5 text-xs text-danger-700" role="alert">
            {errors.center}
          </p>
        ) : selectedCenter ? (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-soft">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {selectedCenter.address}
              <br />
              {selectedCenter.hours} · {selectedCenter.contact}
            </span>
          </p>
        ) : null}
      </div>

      <div>
        <span className="field-label">Photographs (optional)</span>
        <label
          htmlFor="donation-photos"
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-navy-200 bg-navy-50/40 px-4 py-5 text-center transition hover:border-winter-400 hover:bg-winter-50/50"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-winter-600 shadow-sm">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="mt-2 text-[12.5px] font-medium text-navy">Add photos of the items</span>
          <span className="mt-0.5 text-[11px] text-ink-soft">
            JPG, PNG or WebP. Up to {MAX_PHOTOS} files, {formatSize(MAX_PHOTO_BYTES)} each.
          </span>
          <input
            ref={fileRef}
            id="donation-photos"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            onChange={(event) => handleFiles(event.target.files)}
          />
        </label>

        {photoError ? (
          <p className="mt-2 rounded-lg border border-danger-100 bg-danger-50 px-3 py-2 text-xs text-danger-700" role="alert">
            {photoError}
          </p>
        ) : null}

        {photos.length > 0 ? (
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {photos.map((photo, index) => (
              <li
                key={`${photo.file.name}-${index}`}
                className="group relative overflow-hidden rounded-lg border border-navy-100 bg-navy-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.previewUrl}
                  alt={`Preview of ${photo.file.name}`}
                  className="h-24 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  className="absolute right-1 top-1 rounded-md bg-white/90 p-1 text-ink-soft shadow-sm transition hover:bg-white hover:text-danger-600"
                  aria-label={`Remove photo ${photo.file.name}`}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
                <span className="block truncate px-2 py-1 text-[10.5px] text-ink-muted">
                  {photo.file.name}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div>
        <label htmlFor="donation-notes" className="field-label">
          Notes for the collection team
        </label>
        <textarea
          id="donation-notes"
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Sizes, drop-off timing, special instructions…"
          className="field-input resize-y"
        />
      </div>

      {isSubmitting && progressPercent !== null ? (
        <div>
          <div className="flex items-center justify-between text-[11px] text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Upload className="h-3 w-3" aria-hidden="true" />
              Uploading photos…
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-navy-100">
            <div
              className="h-full rounded-full bg-winter-500 transition-all"
              style={{ width: `${progressPercent}%` }}
              role="progressbar"
              aria-label="Photo upload progress"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>
        </div>
      ) : null}

      {submitError ? (
        <p className="rounded-lg border border-danger-100 bg-danger-50 px-3.5 py-2.5 text-xs text-danger-700" role="alert">
          {submitError}
        </p>
      ) : null}

      {confirmation ? (
        <p
          className="flex items-start gap-2 rounded-lg border border-success-100 bg-success-50 px-3.5 py-2.5 text-xs text-success-700"
          role="status"
        >
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {confirmation}
        </p>
      ) : null}

      <PrimaryButton type="submit" fullWidth isLoading={isSubmitting}>
        {isSubmitting ? "Saving donation…" : "Register donation"}
      </PrimaryButton>
    </form>
  );
}
