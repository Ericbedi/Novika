import React from "react";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  /** Conservés pour compatibilité : l'entrée des pages est gérée une seule fois par `.nv-settle`. */
  delay?: number;
  threshold?: number;
}

/** Plus d'animation par section : le contenu s'affiche tel quel. */
export function ScrollReveal({ children, className }: ScrollRevealProps) {
  return className ? <div className={className}>{children}</div> : <>{children}</>;
}
