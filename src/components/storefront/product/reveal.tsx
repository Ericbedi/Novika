import React from "react";
import { cn } from "@/lib/utils";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Conservé pour compatibilité : l'entrée de la page produit est gérée une seule fois par `.sf-enter`. */
  delay?: number;
}

/** Bloc de contenu sans animation propre : la page n'a qu'un seul moment animé, à son ouverture. */
export function Reveal({ children, className }: RevealProps) {
  return <div className={cn(className)}>{children}</div>;
}
