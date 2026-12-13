"use client";

import { useState } from "react";
import { Check, Info } from "lucide-react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { cn, pluralize } from "@/lib/format";
import { urgencyMeta } from "@/lib/status";
import type { ItemCategory, NewRequestInput, Urgency } from "@/types";

const categories: Array<{ value: ItemCategory; label: string }> = [
  { value: "blanket", label: "Blankets" },
  { value: "jacket", label: "Jackets" },
  { value: "sweater", label: "Sweaters" },
];

const urgencies: Urgency[] = ["low", "medium", "high", "critical"];

interface RequestFormProps {
  shelterName: string;
  onSubmit: (input: NewRequestInput) => Promise<void>;
}

type FieldErrors = Partial<Record<"quantity" | "neededBy", string>>;

export function RequestForm({ shelterName, onSubmit }: RequestFormProps) {
  const [category, setCategory] = useState<ItemCategory>("blanket");
  const [quantity, setQuantity] = useState("40");
  const [urgency, setUrgency] = useState<Urgency>("high");
  const [neededBy, setNeededBy] = useState("2026-12-17");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirmation(null);
    setSubmitError(null);

    const nextErrors: FieldErrors = {};
    const parsed = Number(quantity);
    if (!Number.isInteger(parsed) || parsed < 1) {
      nextErrors.quantity = "Enter a whole number of at least 1.";
    } else if (parsed > 1000) {
      nextErrors.quantity = "Request up to 1,000 items at a time.";
    }
    if (!neededBy) {
      nextErrors.neededBy = "Choose a date.";
    } else if (neededBy < "2026-12-13") {
      nextErrors.neededBy = "Choose a date from today onward.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await onSubmit({ category, quantity: parsed, urgency, neededBy, notes });
      setConfirmation(
        `Request sent for ${parsed} ${pluralize(parsed, category).toLowerCase()}. Coordinators review new requests within one business day.`,
      );
      setNotes("");
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "Could not send the request.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="rounded-lg border border-navy-100 bg-navy-50/60 px-3.5 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-soft">Requesting shelter</p>
        <p className="text-[13px] font-medium text-navy">{shelterName}</p>
      </div>

      <fieldset>
        <legend className="field-label">What do you need?</legend>
        <div className="grid grid-cols-3 gap-2">
          {categories.map((option) => {
            const active = category === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "cursor-pointer rounded-lg border px-3 py-2 text-center text-[12.5px] font-medium transition",
                  active
                    ? "border-winter-500 bg-winter-50/70 text-navy ring-1 ring-winter-500"
                    : "border-navy-200 bg-white text-ink-muted hover:border-navy-300",
                )}
              >
                <input
                  type="radio"
                  name="request-category"
                  value={option.value}
                  checked={active}
                  onChange={() => setCategory(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="request-quantity" className="field-label">
            Quantity
          </label>
          <input
            id="request-quantity"
            type="number"
            min={1}
            max={1000}
            inputMode="numeric"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="field-input"
            aria-invalid={errors.quantity ? true : undefined}
            aria-describedby={errors.quantity ? "request-quantity-error" : undefined}
          />
          {errors.quantity ? (
            <p id="request-quantity-error" className="mt-1.5 text-xs text-danger-700" role="alert">
              {errors.quantity}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="request-needed-by" className="field-label">
            Needed by
          </label>
          <input
            id="request-needed-by"
            type="date"
            min="2026-12-13"
            value={neededBy}
            onChange={(event) => setNeededBy(event.target.value)}
            className="field-input"
            aria-invalid={errors.neededBy ? true : undefined}
            aria-describedby={errors.neededBy ? "request-date-error" : undefined}
          />
          {errors.neededBy ? (
            <p id="request-date-error" className="mt-1.5 text-xs text-danger-700" role="alert">
              {errors.neededBy}
            </p>
          ) : null}
        </div>
      </div>

      <fieldset>
        <legend className="field-label">Urgency</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {urgencies.map((level) => {
            const meta = urgencyMeta[level];
            const active = urgency === level;
            return (
              <label
                key={level}
                className={cn(
                  "cursor-pointer rounded-lg border px-3 py-2 text-center text-[12.5px] font-medium transition",
                  active
                    ? "border-navy bg-navy text-white"
                    : "border-navy-200 bg-white text-ink-muted hover:border-navy-300",
                )}
              >
                <input
                  type="radio"
                  name="request-urgency"
                  value={level}
                  checked={active}
                  onChange={() => setUrgency(level)}
                  className="sr-only"
                />
                {meta.label}
              </label>
            );
          })}
        </div>
        <p className="field-hint flex items-start gap-1.5">
          <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          Critical is for a temperature or safety risk tonight.
        </p>
      </fieldset>

      <div>
        <label htmlFor="request-notes" className="field-label">
          Details for coordinators
        </label>
        <textarea
          id="request-notes"
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Sizes, resident count, where to deliver…"
          className="field-input resize-y"
        />
      </div>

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
        Submit request
      </PrimaryButton>
    </form>
  );
}
