"use client";

import { useEffect, useState } from "react";
import { ImageOff, Loader2, X } from "lucide-react";
import { getDonationImages } from "@/services/donations";
import type { DonationImages } from "@/types";

interface DonationImagesDialogProps {
  donationId: string;
  onClose: () => void;
}

export function DonationImagesDialog({ donationId, onClose }: DonationImagesDialogProps) {
  const [data, setData] = useState<DonationImages | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const result = await getDonationImages(donationId);
        if (!cancelled) setData(result);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load the images.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [donationId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="donation-images-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl2 bg-white shadow-lifted"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-navy-100 px-5 py-3.5">
          <div>
            <h2 id="donation-images-title" className="text-sm font-semibold text-navy">
              Donation photos
            </h2>
            <p className="text-[11.5px] text-ink-soft">{donationId}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-ink-soft transition hover:bg-navy-50 hover:text-navy"
            aria-label="Close photo viewer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-ink-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading photos…
            </div>
          ) : error ? (
            <p className="rounded-lg border border-danger-100 bg-danger-50 px-3 py-2 text-xs text-danger-700" role="alert">
              {error}
            </p>
          ) : !data || data.images.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <ImageOff className="h-6 w-6 text-ink-soft" aria-hidden="true" />
              <p className="mt-2 text-[12.5px] text-ink-muted">No photos are available for this donation.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {data.images.map((image) => (
                <li key={image.key} className="overflow-hidden rounded-lg border border-navy-100 bg-navy-50">
                  {image.url ? (
                    // Signed URLs expire after a few minutes, so this is not a static image.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image.url}
                      alt={`Donation ${donationId} photo`}
                      className="h-32 w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-32 place-items-center text-[11px] text-ink-soft">
                      No preview
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {data && data.missing.length > 0 ? (
            <p className="mt-3 rounded-lg border border-accent-100 bg-accent-50 px-3 py-2 text-[11.5px] text-accent-700">
              {data.missing.length} photo{data.missing.length === 1 ? "" : "s"} could not be loaded.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
