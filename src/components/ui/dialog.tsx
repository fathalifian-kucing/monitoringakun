"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = "max-w-xl",
}: DialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-[1px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        className={cn(
          "w-full rounded-t-2xl sm:rounded-2xl border border-[#E4E4E7] bg-white text-[#18181B] max-h-[92vh] sm:max-h-[90vh] flex flex-col",
          maxWidthClass
        )}
      >
        <div className="flex items-start justify-between border-b border-[#E4E4E7] bg-[#FFF7ED] px-4 py-3.5 sm:px-6 sm:py-4 rounded-t-2xl">
          <div>
            <h2 id="dialog-title" className="text-base font-semibold text-[#18181B]">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs text-[#71717A]">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#FFEDD5] hover:text-[#EA580C] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
