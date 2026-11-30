"use client";

import React, { useState } from "react";
import { Check, Copy, MessageCircle, Phone } from "lucide-react";
import { formatNational, telLink, whatsappLink } from "@/lib/phone";
import { cn } from "@/lib/utils";

interface PhoneActionsProps {
  phoneE164: string;
  name?: string;
  orderNumber?: string;
  size?: "sm" | "md" | "lg";
  showNumber?: boolean;
  className?: string;
}

export function PhoneActions({
  phoneE164,
  name,
  orderNumber,
  size = "md",
  showNumber = false,
  className,
}: PhoneActionsProps) {
  const [copied, setCopied] = useState(false);

  const defaultMessage = name
    ? `Bonjour ${name}, je vous contacte depuis notre boutique concernant votre commande${
        orderNumber ? ` #${orderNumber}` : ""
      }. Êtes-vous disponible pour la livraison ?`
    : undefined;

  const waUrl = whatsappLink(phoneE164, defaultMessage);
  const callUrl = telLink(phoneE164);
  const formattedNumber = formatNational(phoneE164);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(phoneE164);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const buttonSizeClasses = {
    sm: "h-9 w-9",
    md: "h-10 w-10",
    lg: "h-12 gap-2 px-3 text-[15px] min-w-0",
  };

  const iconSizes = {
    sm: "h-4 w-4",
    md: "h-[18px] w-[18px]",
    lg: "h-5 w-5",
  };

  const base = "inline-flex items-center justify-center rounded-[10px] font-semibold transition-[background-color,color,border-color,transform] active:translate-y-px";

  return (
    <div className={cn("inline-flex items-center gap-1.5 min-w-0", className)}>
      {showNumber && <span className="num text-sm font-semibold text-[#111111]">{formattedNumber}</span>}

      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Écrire sur WhatsApp"
        aria-label="Écrire au client sur WhatsApp"
        onClick={(e) => e.stopPropagation()}
        className={cn(base, "bg-[#1F3A26] text-[#FAF8F5] hover:bg-[#17301F]", size === "lg" && "flex-1", buttonSizeClasses[size])}
      >
        <MessageCircle className={iconSizes[size]} aria-hidden="true" />
        {size === "lg" && <span>WhatsApp</span>}
      </a>

      <a
        href={callUrl}
        title="Appeler le client"
        aria-label="Appeler le client"
        onClick={(e) => e.stopPropagation()}
        className={cn(base, "border border-[color:var(--nv-line)] bg-white text-[#10261A] hover:border-[#1F3A26]/40", size === "lg" && "flex-1", buttonSizeClasses[size])}
      >
        <Phone className={iconSizes[size]} aria-hidden="true" />
        {size === "lg" && <span>Appeler</span>}
      </a>

      <button
        type="button"
        title={copied ? "Copié" : "Copier le numéro"}
        aria-label={copied ? "Numéro copié" : "Copier le numéro"}
        onClick={handleCopy}
        className={cn(base, "border border-[color:var(--nv-line)] bg-white text-[#4A5A4F] hover:border-[#1F3A26]/40 hover:text-[#10261A]", size === "lg" && "w-12 shrink-0 px-0", buttonSizeClasses[size])}
      >
        {copied ? <Check className={cn(iconSizes[size], "text-[#1F3A26]")} aria-hidden="true" /> : <Copy className={iconSizes[size]} aria-hidden="true" />}
      </button>
    </div>
  );
}
