"use client";

import React from "react";
import { useMoney } from "@/lib/store-currency";

interface StickyMobileCtaProps {
  price: number;
  productTitle: string;
  targetFormId?: string;
  isOutOfStock?: boolean;
  /** Si fourni (mode pop-up), le bouton ouvre le formulaire au lieu de défiler vers la page */
  onOrderClick?: () => void;
}

export function StickyMobileCta({
  price,
  productTitle,
  targetFormId = "cod-order-form",
  isOutOfStock: _isOutOfStock = false,
  onOrderClick,
}: StickyMobileCtaProps) {
  const fmt = useMoney();
  const handleScrollToForm = () => {
    if (onOrderClick) {
      onOrderClick();
      return;
    }
    const el = document.getElementById(targetFormId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      id="sticky-mobile-cta"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-black/[0.08] sf-slide-up p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] block sm:hidden"
    >
      <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
        <div className="flex flex-col min-w-0">
          <span className="text-[13px] text-[#666660] truncate">
            {productTitle}
          </span>
          <span className="text-base font-bold text-[#111111]">
            {fmt(price)}
          </span>
        </div>

        <button
          type="button"
          onClick={handleScrollToForm}
          className="min-h-[48px] shrink-0 cursor-pointer rounded-xl bg-[var(--sf-primary,#C2410C)] px-6 text-[15px] font-bold text-[var(--sf-on-primary,#fff)] transition-transform active:translate-y-px"
        >
          Commander
        </button>
      </div>
    </div>
  );
}
