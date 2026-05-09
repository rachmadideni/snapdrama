"use client";

import { useEffect } from "react";

interface LightboxImage {
  url: string;
  label: string;
}

interface Props {
  images: LightboxImage[];
  index: number;
  onClose: () => void;
  onNav: (index: number) => void;
}

export function ImageLightbox({ images, index, onClose, onNav }: Props) {
  const current = images[index];
  const total = images.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onNav((index + 1) % total);
      if (e.key === "ArrowLeft") onNav((index - 1 + total) % total);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, total, onClose, onNav]);

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm"
      onClick={onClose}
    >
      {/* Main container */}
      <div
        className="relative flex flex-col items-center max-h-[90vh] max-w-[90vw]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Image */}
        <img
          src={current.url}
          alt={current.label}
          className="max-h-[78vh] max-w-[80vw] object-contain rounded-lg shadow-2xl"
        />

        {/* Label + counter */}
        <div className="mt-3 flex items-center gap-3">
          <span className="text-sm font-medium text-white">{current.label}</span>
          <span className="text-xs text-white/50">{index + 1} / {total}</span>
        </div>

        {/* Dot nav */}
        {total > 1 && (
          <div className="flex items-center gap-1.5 mt-2">
            {images.map((_, i) => (
              <button
                key={i}
                onClick={() => onNav(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? "w-4 bg-white" : "w-1.5 bg-white/40 hover:bg-white/70"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Prev button */}
      {total > 1 && (
        <button
          className="absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/75 transition-colors flex items-center justify-center text-lg"
          onClick={(e) => { e.stopPropagation(); onNav((index - 1 + total) % total); }}
        >
          ‹
        </button>
      )}

      {/* Next button */}
      {total > 1 && (
        <button
          className="absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/75 transition-colors flex items-center justify-center text-lg"
          onClick={(e) => { e.stopPropagation(); onNav((index + 1) % total); }}
        >
          ›
        </button>
      )}

      {/* Close */}
      <button
        className="absolute top-4 right-4 h-8 w-8 rounded-full bg-black/50 text-white hover:bg-black/75 transition-colors flex items-center justify-center text-sm"
        onClick={onClose}
      >
        ✕
      </button>
    </div>
  );
}
